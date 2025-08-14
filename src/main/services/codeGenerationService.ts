import axios from 'axios'
import { z } from 'zod'
import { safeLog, safeError, safeInfo } from '../utils/safeLogger'

// Force IPv4 to avoid IPv6 connection issues
const OLLAMA_BASE_URL = 'http://127.0.0.1:11434'

// Create axios instance with IPv4 preference  
const ollamaAxios = axios.create({
  baseURL: OLLAMA_BASE_URL,
  timeout: 45000, // Longer timeout for code generation
  family: 4 // Force IPv4
})

// Code generation request schema
const CodeGenerationRequestSchema = z.object({
  prompt: z.string().min(1),
  language: z.string().optional(),
  model: z.string().optional(),
  context: z.string().optional(),
  options: z.object({
    temperature: z.number().min(0).max(2).optional(),
    top_p: z.number().min(0).max(1).optional(),
    top_k: z.number().int().positive().optional(),
    max_tokens: z.number().int().positive().optional()
  }).optional()
})

// Code completion request schema
const CodeCompletionRequestSchema = z.object({
  prefix: z.string(),
  suffix: z.string().optional(),
  language: z.string().optional(),
  model: z.string().optional(),
  options: z.object({
    temperature: z.number().min(0).max(2).optional(),
    top_p: z.number().min(0).max(1).optional(),
    max_tokens: z.number().int().positive().optional()
  }).optional()
})

type CodeGenerationRequest = z.infer<typeof CodeGenerationRequestSchema>
type CodeCompletionRequest = z.infer<typeof CodeCompletionRequestSchema>

// Model capability definitions
interface ModelCapability {
  name: string
  isCodeModel: boolean
  languages: string[]
  completionQuality: number // 1-10 scale
  generationQuality: number // 1-10 scale
  speed: number // 1-10 scale, 10 = fastest
}

// Known code models with their capabilities
const KNOWN_CODE_MODELS: ModelCapability[] = [
  {
    name: 'codellama:latest',
    isCodeModel: true,
    languages: ['python', 'javascript', 'typescript', 'cpp', 'java', 'rust', 'go'],
    completionQuality: 9,
    generationQuality: 8,
    speed: 7
  },
  {
    name: 'codellama:7b',
    isCodeModel: true, 
    languages: ['python', 'javascript', 'typescript', 'cpp', 'java'],
    completionQuality: 8,
    generationQuality: 8,
    speed: 9
  },
  {
    name: 'codegemma:latest',
    isCodeModel: true,
    languages: ['python', 'javascript', 'typescript', 'java', 'cpp'],
    completionQuality: 8,
    generationQuality: 9,
    speed: 8
  }
]
// Code Generation Service Implementation
class CodeGenerationService {
  private availableModels: string[] = []
  private modelsLastChecked = 0
  private readonly MODEL_CACHE_DURATION = 60000 // 1 minute

  async getAvailableModels(): Promise<string[]> {
    const now = Date.now()
    
    // Return cached models if recent
    if (this.availableModels.length > 0 && (now - this.modelsLastChecked) < this.MODEL_CACHE_DURATION) {
      return this.availableModels
    }

    try {
      const response = await ollamaAxios.get('/api/tags')
      
      if (Array.isArray(response.data.models)) {
        this.availableModels = response.data.models
          .map((m: any) => (m && typeof m.name === 'string' ? m.name : null))
          .filter((name: string | null): name is string => name !== null)
        
        this.modelsLastChecked = now
        return this.availableModels
      }
      
      return []
    } catch (error) {
      safeError('Failed to fetch available models:', error)
      return []
    }
  }

  async selectBestCodeModel(language?: string, task: 'generation' | 'completion' = 'generation'): Promise<string | null> {
    try {
      const availableModels = await this.getAvailableModels()
      
      if (availableModels.length === 0) {
        return null
      }

      // Find models that are available and are known code models
      const availableCodeModels = KNOWN_CODE_MODELS.filter(model => 
        availableModels.includes(model.name)
      )

      if (availableCodeModels.length === 0) {
        // Fallback to any model with 'code' in the name
        const codeNamedModels = availableModels.filter(name => 
          name.toLowerCase().includes('code') || 
          name.toLowerCase().includes('llama') ||
          name.toLowerCase().includes('gemma')
        )
        return codeNamedModels[0] || availableModels[0]
      }

      // Score models based on language support and task
      let bestModel: ModelCapability | null = null
      let bestScore = 0

      for (const model of availableCodeModels) {
        let score = 0

        // Language-specific bonus
        if (language && model.languages.includes(language.toLowerCase())) {
          score += 3
        }

        // Task-specific scoring
        if (task === 'generation') {
          score += model.generationQuality * 0.7 + model.speed * 0.3
        } else {
          score += model.completionQuality * 0.8 + model.speed * 0.2
        }

        if (score > bestScore) {
          bestScore = score
          bestModel = model
        }
      }

      return bestModel?.name || availableCodeModels[0].name
    } catch (error) {
      safeError('Failed to select best code model:', error)
      return null
    }
  }
  async generateCode(request: CodeGenerationRequest): Promise<{ success: boolean; code?: string; error?: string; model?: string }> {
    try {
      // Validate request
      const validation = CodeGenerationRequestSchema.safeParse(request)
      if (!validation.success) {
        return { success: false, error: `Invalid request: ${validation.error.message}` }
      }

      const validRequest = validation.data

      // Select best model if not specified
      const modelToUse = validRequest.model || await this.selectBestCodeModel(validRequest.language, 'generation')
      
      if (!modelToUse) {
        return { success: false, error: 'No suitable code generation model available' }
      }

      // Construct code generation prompt
      let prompt = validRequest.prompt
      
      if (validRequest.language) {
        prompt = `Generate ${validRequest.language} code for the following request:\n\n${prompt}`
      }
      
      if (validRequest.context) {
        prompt = `Context:\n${validRequest.context}\n\nRequest:\n${prompt}`
      }

      prompt += '\n\nProvide only the code, no explanations or markdown formatting.'

      // Make request to Ollama
      const response = await ollamaAxios.post('/api/generate', {
        model: modelToUse,
        prompt,
        stream: false,
        options: {
          temperature: validRequest.options?.temperature || 0.2,
          top_p: validRequest.options?.top_p || 0.9,
          top_k: validRequest.options?.top_k || 40,
          num_predict: validRequest.options?.max_tokens || 2000
        }
      })

      if (!response.data?.response) {
        return { success: false, error: 'No response from code generation model' }
      }

      const generatedCode = response.data.response.trim()
      
      safeInfo(`Code generated successfully using ${modelToUse}`)
      return {
        success: true,
        code: generatedCode,
        model: modelToUse
      }
    } catch (error) {
      safeError('Code generation failed:', error)
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown code generation error' 
      }
    }
  }
  async completeCode(request: CodeCompletionRequest): Promise<{ success: boolean; completion?: string; error?: string; model?: string }> {
    try {
      // Validate request
      const validation = CodeCompletionRequestSchema.safeParse(request)
      if (!validation.success) {
        return { success: false, error: `Invalid request: ${validation.error.message}` }
      }

      const validRequest = validation.data

      // Select best model if not specified
      const modelToUse = validRequest.model || await this.selectBestCodeModel(validRequest.language, 'completion')
      
      if (!modelToUse) {
        return { success: false, error: 'No suitable code completion model available' }
      }

      // Construct code completion prompt
      let prompt = `Complete the following ${validRequest.language || 'code'}:\n\n`
      prompt += `${validRequest.prefix}`
      
      if (validRequest.suffix) {
        prompt += `\n\n[CURSOR]\n\n${validRequest.suffix}`
        prompt += '\n\nComplete the code at [CURSOR]. Provide only the missing code, no explanations.'
      } else {
        prompt += '\n\nComplete this code. Provide only the completion, no explanations or markdown formatting.'
      }

      // Make request to Ollama
      const response = await ollamaAxios.post('/api/generate', {
        model: modelToUse,
        prompt,
        stream: false,
        options: {
          temperature: validRequest.options?.temperature || 0.1, // Lower temp for completion
          top_p: validRequest.options?.top_p || 0.95,
          num_predict: validRequest.options?.max_tokens || 500
        }
      })

      if (!response.data?.response) {
        return { success: false, error: 'No response from code completion model' }
      }

      const completion = response.data.response.trim()
      
      safeInfo(`Code completion generated successfully using ${modelToUse}`)
      return {
        success: true,
        completion,
        model: modelToUse
      }
    } catch (error) {
      safeError('Code completion failed:', error)
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown code completion error' 
      }
    }
  }
}

// Export singleton instance
export const codeGenerationService = new CodeGenerationService()

// Export individual methods for direct use
export const getAvailableModels = () => codeGenerationService.getAvailableModels()
export const selectBestCodeModel = (language?: string, task: 'generation' | 'completion' = 'generation') => 
  codeGenerationService.selectBestCodeModel(language, task)
export const generateCode = (request: CodeGenerationRequest) => 
  codeGenerationService.generateCode(request)
export const completeCode = (request: CodeCompletionRequest) => 
  codeGenerationService.completeCode(request)

// Export types
export type { CodeGenerationRequest, CodeCompletionRequest, ModelCapability }