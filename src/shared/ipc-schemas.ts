// src/shared/ipc-schemas.ts - Centralized IPC validation schemas
import { z } from 'zod'

// Chat schemas
export const ChatRequestSchema = z.object({
  message: z.string().min(1).max(10000),
  model: z.string().min(1),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant', 'system']),
    content: z.string(),
    timestamp: z.date().optional()
  })).optional(),
  memoryOptions: z.object({
    enabled: z.boolean(),
    contextLength: z.number().optional(),
    smartFilter: z.boolean().optional()
  }).optional(),
  options: z.object({
    temperature: z.number().min(0).max(2).optional(),
    maxTokens: z.number().min(1).max(100000).optional()
  }).optional()
})

export const ChatResponseSchema = z.object({
  success: z.literal(true),
  message: z.string(),
  model: z.string().optional(),
  memoryContext: z.array(z.string()).optional()
}).or(z.object({
  success: z.literal(false),
  error: z.string()
}))

// File system schemas
export const FilePathSchema = z.string().min(1).max(2048)
export const DirectoryPathSchema = z.string().min(1).max(2048)

export const FileReadResponseSchema = z.object({
  success: z.literal(true),
  content: z.string()
}).or(z.object({
  success: z.literal(false),
  error: z.string()
}))

export const DirectoryListResponseSchema = z.object({
  success: z.literal(true),
  files: z.array(z.object({
    name: z.string(),
    isDirectory: z.boolean(),
    isFile: z.boolean(),
    path: z.string()
  }))
}).or(z.object({
  success: z.literal(false),
  error: z.string()
}))

// Model schemas
export const ModelNameSchema = z.string().min(1).max(200)

export const ModelsResponseSchema = z.object({
  success: z.literal(true),
  models: z.array(z.string())
}).or(z.object({
  success: z.literal(false),
  models: z.array(z.string()),
  error: z.string()
}))

// System health schemas
export const SystemHealthResponseSchema = z.object({
  success: z.literal(true),
  health: z.object({
    status: z.string(),
    services: z.array(z.object({
      name: z.string(),
      status: z.string()
    }))
  })
}).or(z.object({
  success: z.literal(false),
  health: z.object({
    status: z.literal('unknown'),
    services: z.array(z.never())
  }),
  error: z.string()
}))

// Memory schemas
export const MemoryStatsResponseSchema = z.object({
  success: z.literal(true),
  stats: z.object({
    totalItems: z.number(),
    totalSize: z.number(),
    lastAccess: z.string(),
    health: z.enum(['good', 'warning', 'full', 'unknown'])
  })
}).or(z.object({
  success: z.literal(false),
  error: z.string()
}))

// Channel definitions - only these channels are allowed
export const ALLOWED_CHANNELS = [
  'chat-with-ai',
  'get-ollama-models',
  'set-active-model',
  'check-ollama-status',
  'check-chroma-status',
  'get-memory-stats',
  'set-memory-enabled',
  'reset-memory',
  'get-system-health',
  'fs-read-file',
  'fs-list-directory',
  'fs-open-file-dialog',
  'fs-get-file-info'
] as const

export type AllowedChannel = typeof ALLOWED_CHANNELS[number]

// Channel schema mapping
export const CHANNEL_SCHEMAS = {
  'chat-with-ai': {
    request: ChatRequestSchema,
    response: ChatResponseSchema
  },
  'get-ollama-models': {
    request: z.void(),
    response: ModelsResponseSchema
  },
  'set-active-model': {
    request: ModelNameSchema,
    response: z.object({ success: z.boolean(), error: z.string().optional() })
  },
  'check-ollama-status': {
    request: z.void(),
    response: z.object({ success: z.boolean(), status: z.string(), error: z.string().optional() })
  },
  'check-chroma-status': {
    request: z.void(),
    response: z.object({ success: z.boolean(), status: z.string(), error: z.string().optional() })
  },
  'get-memory-stats': {
    request: z.void(),
    response: MemoryStatsResponseSchema
  },
  'set-memory-enabled': {
    request: z.boolean(),
    response: z.object({ success: z.boolean(), error: z.string().optional() })
  },
  'reset-memory': {
    request: z.void(),
    response: z.object({ success: z.boolean(), error: z.string().optional() })
  },
  'get-system-health': {
    request: z.void(),
    response: SystemHealthResponseSchema
  },
  'fs-read-file': {
    request: FilePathSchema,
    response: FileReadResponseSchema
  },
  'fs-list-directory': {
    request: DirectoryPathSchema,
    response: DirectoryListResponseSchema
  },
  'fs-open-file-dialog': {
    request: z.void(),
    response: z.object({ success: z.boolean(), filePath: z.string().optional(), error: z.string().optional() })
  },
  'fs-get-file-info': {
    request: FilePathSchema,
    response: z.object({
      success: z.boolean(),
      info: z.object({
        size: z.number(),
        isFile: z.boolean(),
        isDirectory: z.boolean(),
        created: z.date(),
        modified: z.date(),
        path: z.string(),
        name: z.string(),
        extension: z.string()
      }).optional(),
      error: z.string().optional()
    })
  }
} as const
