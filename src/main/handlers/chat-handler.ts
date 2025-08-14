// src/main/handlers/chat-handler.ts - Chat & streaming domain with enhanced retry logic
import { EnhancedBaseHandler } from './enhanced-base-handler'
import { ChatRequestSchema } from '../../types/api'
import { z } from 'zod'
import axios from 'axios'
import { log } from '../utils/safeLogger'

interface OllamaResponse {
  model: string
  created_at: string
  response: string
  done: boolean
  context?: number[]
  total_duration?: number
  load_duration?: number
  prompt_eval_count?: number
  prompt_eval_duration?: number
  eval_count?: number
  eval_duration?: number
}

export class ChatHandler extends EnhancedBaseHandler {
  private activeStreams = new Map<string, any>()
  private ollamaBaseUrl = 'http://127.0.0.1:11434'

  constructor() {
    super('chat')
  }

  register(): void {
    // Chat with AI (single response) - Enhanced with retry logic
    this.registerEnhancedHandler(
      'with-ai',
      ChatRequestSchema,
      z.object({
        response: z.string(),
        tokens: z.number().optional()
      }),
      async (request) => {
        log.throttled('Chat', `Processing AI request for model ${request.model}`, { preview: request.message.substring(0, 100) })
        
        // Make real Ollama API call with automatic retry
        const ollamaResponse = await axios.post(`${this.ollamaBaseUrl}/api/generate`, {
          model: request.model,
          prompt: request.message,
          system: request.systemPrompt,
          stream: false,
          options: {
            temperature: request.temperature || 0.7,
            num_predict: request.maxTokens || 2000
          }
        }, {
          timeout: 60000 // 60 second timeout
        })

        if (ollamaResponse.status === 200 && ollamaResponse.data) {
          const response: OllamaResponse = ollamaResponse.data
          
          log.throttled('Chat', 'Ollama response received', { responseLength: response.response.length })
          
          return {
            response: response.response,
            tokens: response.eval_count || Math.floor(request.message.length / 4)
          }
        } else {
          throw new Error(`Ollama API returned status ${ollamaResponse.status}`)
        }
      },
      {
        // Custom retry options for Ollama requests
        maxAttempts: 3,
        baseDelay: 2000,
        retryCondition: (error: any) => {
          // Retry on network errors and timeouts, but not on model not found
          return (error.code === 'ECONNREFUSED' || 
                  error.code === 'ECONNABORTED') &&
                 !error.message?.includes('not found')
        }
      }
    )

    // Start streaming chat - Enhanced with retry and monitoring
    this.registerEnhancedHandler(
      'start-stream',
      ChatRequestSchema,
      z.object({
        streamId: z.string()
      }),
      async (request) => {
        const streamId = `stream_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
        
        log.info('Component', `[Chat] Starting stream ${streamId} for model ${request.model}`)
        
        // Start real Ollama streaming
        const stream = {
          id: streamId,
          request,
          active: true,
          abortController: new AbortController()
        }
        
        this.activeStreams.set(streamId, stream)
        
        // Start streaming in background
        this.startOllamaStream(streamId, request)
        
        return { streamId }
      },
      {
        // No retry for streaming operations
        maxAttempts: 1
      }
    )

    // Stop streaming chat - Enhanced with telemetry
    this.registerEnhancedHandler(
      'stop-stream',
      z.string(),
      z.object({}),
      async (streamId) => {
        log.info('Component', `[Chat] Stopping stream ${streamId}`)
        
        const stream = this.activeStreams.get(streamId)
        if (stream) {
          stream.active = false
          stream.abortController?.abort()
          this.activeStreams.delete(streamId)
        }
        
        return {}
      }
    )
  }

  private async startOllamaStream(streamId: string, request: any): Promise<void> {
    const stream = this.activeStreams.get(streamId)
    if (!stream) return

    try {
      log.info('Component', `[Chat] Starting Ollama stream for ${request.model}`)
      
      const response = await axios.post(`${this.ollamaBaseUrl}/api/generate`, {
        model: request.model,
        prompt: request.message,
        system: request.systemPrompt,
        stream: true,
        options: {
          temperature: request.temperature || 0.7,
          num_predict: request.maxTokens || 2000
        }
      }, {
        responseType: 'stream',
        timeout: 120000, // 2 minute timeout for streaming
        signal: stream.abortController.signal
      })

      // Process streaming response
      for await (const chunk of response.data) {
        if (!stream.active) break

        const lines = chunk.toString().split('\n').filter(Boolean)
        
        for (const line of lines) {
          if (!stream.active) break
          
          try {
            const parsed: OllamaResponse = JSON.parse(line)
            
            if (parsed.response) {
              // Send chunk to renderer
              log.info('Component', `[Chat] Stream chunk: "${parsed.response}"`)
              this.sendToRenderer('chat:stream:chunk', {
                streamId,
                chunk: parsed.response,
                metadata: {
                  model: parsed.model,
                  created_at: parsed.created_at
                }
              })
            }
            
            if (parsed.done) {
              log.info('Component', `[Chat] Stream ${streamId} completed`)
              this.activeStreams.delete(streamId)
              
              // Send completion event to renderer
              this.sendToRenderer('chat:stream:complete', {
                streamId,
                totalDuration: parsed.total_duration,
                tokenCount: parsed.eval_count,
                metadata: {
                  load_duration: parsed.load_duration,
                  prompt_eval_count: parsed.prompt_eval_count,
                  prompt_eval_duration: parsed.prompt_eval_duration,
                  eval_count: parsed.eval_count,
                  eval_duration: parsed.eval_duration
                }
              })
              return
            }
          } catch (parseError) {
            log.warn('[Chat] Failed to parse stream chunk:', '[Chat] Failed to parse stream chunk:', parseError)
          }
        }
      }

    } catch (error: any) {
      log.error('[Chat] Stream ${streamId} error:', '[Chat] Stream ${streamId} error:', error.message)
      
      if (stream.active) {
        stream.active = false
        this.activeStreams.delete(streamId)
        
        // Send error event to renderer
        this.sendToRenderer('chat:stream:error', {
          streamId,
          error: error.message,
          code: error.code || 'STREAM_ERROR'
        })
      }
    }
  }

  // Helper method to check if Ollama is available
  async isOllamaAvailable(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.ollamaBaseUrl}/api/tags`, { timeout: 5000 })
      return response.status === 200
    } catch {
      return false
    }
  }

  // Get available models from Ollama
  async getAvailableModels(): Promise<string[]> {
    try {
      const response = await axios.get(`${this.ollamaBaseUrl}/api/tags`, { timeout: 10000 })
      return response.data.models?.map((model: any) => model.name) || []
    } catch {
      return []
    }
  }
}