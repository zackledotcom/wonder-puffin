import { EventEmitter } from 'events'
import { z } from 'zod'
import { ollamaService } from '@services/ollamaService'

// Validated streaming request schema
const StreamingRequestSchema = z.object({
  id: z.string().min(1),
  model: z.string().min(1),
  prompt: z.string().min(1),
  system: z.string().optional(),
  options: z.object({
    temperature: z.number().min(0).max(2).optional(),
    top_p: z.number().min(0).max(1).optional(),
    top_k: z.number().int().positive().optional()
  }).optional()
})

interface StreamingRequest {
  id: string
  model: string
  prompt: string
  system?: string
  options?: {
    temperature?: number
    top_p?: number
    top_k?: number
  }
}

type ValidatedStreamingRequest = z.infer<typeof StreamingRequestSchema>

interface StreamingResponse {
  id: string
  chunk: string
  done: boolean
  error?: string
}

class StreamingService extends EventEmitter {
  private activeStreams = new Map<string, boolean>()

  async startStream(request: StreamingRequest): Promise<void> {
    try {
      // Validate the request with explicit system property support
      const validation = StreamingRequestSchema.safeParse(request)
      if (!validation.success) {
        this.emit('stream-error', {
          id: request.id,
          chunk: '',
          done: true,
          error: `Invalid request: ${validation.error.message}`
        } as StreamingResponse)
        return
      }

      const validatedRequest = validation.data
      this.activeStreams.set(validatedRequest.id, true)

      const streamGenerator = ollamaService.streamGenerate({
        model: validatedRequest.model,
        prompt: validatedRequest.prompt,
        system: validatedRequest.system, // Explicitly pass system property
        options: validatedRequest.options,
        stream: true
      })

      for await (const chunk of streamGenerator) {
        // Check if stream was cancelled
        if (!this.activeStreams.get(validatedRequest.id)) {
          break
        }

        this.emit('stream-chunk', {
          id: validatedRequest.id,
          chunk,
          done: false
        } as StreamingResponse)
      }

      // Stream completed
      this.emit('stream-complete', {
        id: validatedRequest.id,
        chunk: '',
        done: true
      } as StreamingResponse)
    } catch (error: any) {
      this.emit('stream-error', {
        id: request.id,
        chunk: '',
        done: true,
        error: error.message
      } as StreamingResponse)
    } finally {
      this.activeStreams.delete(request.id)
    }
  }

  stopStream(streamId: string): void {
    this.activeStreams.set(streamId, false)
  }

  isStreamActive(streamId: string): boolean {
    return this.activeStreams.has(streamId)
  }

  getActiveStreamCount(): number {
    return this.activeStreams.size
  }

  stopAllStreams(): void {
    for (const streamId of this.activeStreams.keys()) {
      this.activeStreams.set(streamId, false)
    }
    this.activeStreams.clear()
  }
}

// Export singleton instance
export const streamingService = new StreamingService()
export default streamingService
