// src/main/handlers/models-handler.ts - Models domain with real Ollama integration
import { BaseHandler } from './base-handler'
import { ModelSchema } from '../../types/api'
import { z } from 'zod'
import axios from 'axios'
import { log } from '../utils/safeLogger'

interface OllamaModel {
  name: string
  model: string
  size: number
  digest: string
  details: {
    format: string
    family: string
    families: string[]
    parameter_size: string
    quantization_level: string
  }
}

export class ModelsHandler extends BaseHandler {
  private activeModel: string = 'llama3.2:latest'
  private ollamaBaseUrl = 'http://127.0.0.1:11434'

  constructor() {
    super('models')
  }

  register(): void {
    // Get Ollama models
    this.registerHandler(
      'get-ollama',
      null,
      z.array(ModelSchema),
      async () => {
        log.info('Component', `[Models] Fetching Ollama models from ${this.ollamaBaseUrl}`)
        
        try {
          const response = await axios.get(`${this.ollamaBaseUrl}/api/tags`, {
            timeout: 10000
          })
          
          if (response.status === 200 && response.data?.models) {
            const models: OllamaModel[] = response.data.models.map((model: any) => ({
              name: model.name,
              model: model.model,
              size: model.size || 0,
              digest: model.digest || '',
              details: {
                format: model.details?.format || 'gguf',
                family: model.details?.family || 'unknown',
                families: model.details?.families || [],
                parameter_size: model.details?.parameter_size || 'unknown',
                quantization_level: model.details?.quantization_level || 'unknown'
              }
            }))
            
            log.info('Component', `[Models] Found ${models.length} Ollama models`)
            return models
            
          } else {
            throw new Error('Invalid response from Ollama API')
          }
          
        } catch (error: any) {
          log.error('[Models] Failed to fetch Ollama models:', '[Models] Failed to fetch Ollama models:', error.message)
          
          if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
            throw new Error('Ollama service is not running. Please start Ollama first.')
          }
          
          if (error.code === 'ECONNABORTED') {
            throw new Error('Request timed out. Ollama may be starting up.')
          }
          
          throw new Error(`Failed to fetch models: ${error.message}`)
        }
      }
    )

    // Set active model
    this.registerHandler(
      'set-active',
      z.string(),
      z.object({}),
      async (modelName) => {
        log.info('Component', `[Models] Setting active model to: ${modelName}`)
        
        try {
          // Verify model exists by trying to use it
          const testResponse = await axios.post(`${this.ollamaBaseUrl}/api/generate`, {
            model: modelName,
            prompt: 'test',
            stream: false
          }, {
            timeout: 10000
          })
          
          if (testResponse.status === 200) {
            this.activeModel = modelName
            log.info('Component', `[Models] ✅ Active model set to ${modelName}`)
            return {}
          } else {
            throw new Error(`Model validation failed`)
          }
          
        } catch (error: any) {
          log.error('[Models] Failed to set active model:', '[Models] Failed to set active model:', error.message)
          
          if (error.response?.status === 404) {
            throw new Error(`Model "${modelName}" not found. Please pull the model first.`)
          }
          
          throw new Error(`Failed to set active model: ${error.message}`)
        }
      }
    )

    // Check Ollama status
    this.registerHandler(
      'check-ollama-status',
      null,
      z.object({
        connected: z.boolean(),
        version: z.string().optional()
      }),
      async () => {
        log.info('Component', `[Models] Checking Ollama status`)
        
        try {
          const response = await axios.get(`${this.ollamaBaseUrl}/api/version`, {
            timeout: 5000
          })
          
          if (response.status === 200) {
            log.info('Component', `[Models] ✅ Ollama is running`)
            return {
              connected: true,
              version: response.data?.version || 'unknown'
            }
          } else {
            throw new Error('Unexpected response')
          }
          
        } catch (error: any) {
          log.error('[Models] ❌ Ollama status check failed:', '[Models] ❌ Ollama status check failed:', error.message)
          return {
            connected: false
          }
        }
      }
    )

    // Pull model
    this.registerHandler(
      'pull',
      z.string(),
      z.object({}),
      async (modelName) => {
        log.info('Component', `[Models] Pulling model: ${modelName}`)
        
        try {
          const response = await axios.post(`${this.ollamaBaseUrl}/api/pull`, {
            name: modelName
          }, {
            timeout: 600000 // 10 minute timeout for model pulling
          })
          
          if (response.status === 200) {
            log.info('Component', `[Models] ✅ Successfully pulled ${modelName}`)
            return {}
          } else {
            throw new Error(`Pull request failed with status ${response.status}`)
          }
          
        } catch (error: any) {
          log.error('[Models] ❌ Failed to pull model ${modelName}:', '[Models] ❌ Failed to pull model ${modelName}:', error.message)
          
          if (error.code === 'ECONNABORTED') {
            throw new Error('Pull request timed out. Large models may take longer to download.')
          }
          
          if (error.response?.status === 400) {
            throw new Error(`Invalid model name: ${modelName}`)
          }
          
          throw new Error(`Failed to pull model: ${error.message}`)
        }
      }
    )

    // Delete model
    this.registerHandler(
      'delete',
      z.string(),
      z.object({}),
      async (modelName) => {
        log.info('Component', `[Models] Deleting model: ${modelName}`)
        
        try {
          const response = await axios.delete(`${this.ollamaBaseUrl}/api/delete`, {
            data: { name: modelName },
            headers: { 'Content-Type': 'application/json' },
            timeout: 30000
          })
          
          if (response.status === 200) {
            // Reset active model if it was deleted
            if (this.activeModel === modelName) {
              this.activeModel = 'llama3.2:latest'
            }
            
            log.info('Component', `[Models] ✅ Successfully deleted ${modelName}`)
            return {}
          } else {
            throw new Error(`Delete request failed with status ${response.status}`)
          }
          
        } catch (error: any) {
          log.error('[Models] ❌ Failed to delete model ${modelName}:', '[Models] ❌ Failed to delete model ${modelName}:', error.message)
          
          if (error.response?.status === 404) {
            throw new Error(`Model "${modelName}" not found`)
          }
          
          throw new Error(`Failed to delete model: ${error.message}`)
        }
      }
    )

    // Start Ollama service
    this.registerHandler(
      'start-ollama',
      null,
      z.object({}),
      async () => {
        log.info('Component', `[Models] Starting Ollama service`)
        
        try {
          // Check if already running
          const statusCheck = await axios.get(`${this.ollamaBaseUrl}/api/version`, {
            timeout: 3000
          })
          
          if (statusCheck.status === 200) {
            log.info('Component', `[Models] ✅ Ollama is already running`)
            return {}
          }
          
        } catch {
          // Ollama not running, try to start it
          log.info('Component', `[Models] Ollama not running, attempting to start...`)
          
          // NOTE: Starting Ollama from Node.js depends on the installation method
          // This is a basic implementation - you may need to adjust based on your setup
          const { spawn } = require('child_process')
          
          try {
            // Try common Ollama installation paths
            const ollamaPaths = [
              '/usr/local/bin/ollama',
              '/opt/homebrew/bin/ollama',
              'ollama'
            ]
            
            for (const path of ollamaPaths) {
              try {
                const ollamaProcess = spawn(path, ['serve'], {
                  detached: true,
                  stdio: 'ignore'
                })
                
                ollamaProcess.unref()
                
                // Wait a few seconds for startup
                await new Promise(resolve => setTimeout(resolve, 3000))
                
                // Check if it started successfully
                const startupCheck = await axios.get(`${this.ollamaBaseUrl}/api/version`, {
                  timeout: 5000
                })
                
                if (startupCheck.status === 200) {
                  log.info('Component', `[Models] ✅ Ollama started successfully from ${path}`)
                  return {}
                }
                
              } catch (pathError) {
                log.info('[Models] Failed to start from ${path}:', '[Models] Failed to start from ${path}:', pathError)
                continue
              }
            }
            
            throw new Error('Could not start Ollama from any known path')
            
          } catch (error: any) {
            log.error('[Models] ❌ Failed to start Ollama:', '[Models] ❌ Failed to start Ollama:', error.message)
            throw new Error(`Failed to start Ollama: ${error.message}. Please start Ollama manually.`)
          }
        }
        
        return {}
      }
    )
  }

  // Getter for current active model (for other handlers)
  getActiveModel(): string {
    return this.activeModel
  }

  // Check if Ollama is available
  async isOllamaAvailable(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.ollamaBaseUrl}/api/version`, { timeout: 3000 })
      return response.status === 200
    } catch {
      return false
    }
  }
}