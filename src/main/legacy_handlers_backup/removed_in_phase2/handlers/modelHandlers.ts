import { ipcMain } from 'electron'
import { codeGenerationService } from '../../services/codeGenerationService'
import { avatarService } from '../../services/avatarService'
import axios from 'axios'
import { safeLog, safeError, safeInfo, safeWarn } from '../../utils/safeLogger'

const OLLAMA_BASE_URL = 'http://127.0.0.1:11434'

// Create axios instance for model operations
const ollamaAxios = axios.create({
  baseURL: OLLAMA_BASE_URL,
  timeout: 60000, // Longer timeout for model operations
  family: 4
})

export function registerModelHandlers() {
  safeInfo('Registering model IPC handlers...')

  // Get all available models from Ollama
  ipcMain.handle('models-get-available', async () => {
    try {
      const response = await ollamaAxios.get('/api/tags')
      
      if (Array.isArray(response.data.models)) {
        const models = response.data.models.map((model: any) => ({
          name: model.name,
          size: model.size,
          digest: model.digest,
          modified_at: model.modified_at,
          details: model.details
        }))
        
        return {
          success: true,
          models
        }
      }
      
      return {
        success: true,
        models: []
      }
    } catch (error) {
      safeError('Get available models failed:', error)
      return {
        success: false,
        models: [],
        error: error instanceof Error ? error.message : 'Failed to get available models'
      }
    }
  })

  // Pull/download a model
  ipcMain.handle('models-pull', async (_, modelName: string) => {
    try {
      if (!modelName || typeof modelName !== 'string') {
        return { success: false, error: 'Invalid model name' }
      }

      const response = await ollamaAxios.post('/api/pull', {
        name: modelName,
        stream: false
      })

      return {
        success: true,
        model: modelName,
        status: response.data?.status || 'pulled'
      }
    } catch (error) {
      safeError('Pull model failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to pull model'
      }
    }
  })
  // Delete a model
  ipcMain.handle('models-delete', async (_, modelName: string) => {
    try {
      if (!modelName || typeof modelName !== 'string') {
        return { success: false, error: 'Invalid model name' }
      }

      await ollamaAxios.delete('/api/delete', {
        data: { name: modelName }
      })

      // Also remove any associated avatar
      try {
        await avatarService.removeAvatar(modelName)
      } catch (avatarError) {
        safeWarn('Failed to remove avatar for deleted model:', avatarError)
      }

      return {
        success: true,
        model: modelName
      }
    } catch (error) {
      safeError('Delete model failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete model'
      }
    }
  })

  // Get model info/details
  ipcMain.handle('models-get-info', async (_, modelName: string) => {
    try {
      if (!modelName || typeof modelName !== 'string') {
        return { success: false, error: 'Invalid model name' }
      }

      const response = await ollamaAxios.post('/api/show', {
        name: modelName
      })

      // Get associated avatar
      const avatar = await avatarService.getModelAvatar(modelName)

      return {
        success: true,
        model: {
          name: modelName,
          details: response.data,
          avatar
        }
      }
    } catch (error) {
      safeError('Get model info failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get model info'
      }
    }
  })

  // Get code-specific models
  ipcMain.handle('models-get-code-models', async () => {
    try {
      const allModels = await codeGenerationService.getAvailableModels()
      const codeModels = allModels.filter(model => 
        model.toLowerCase().includes('code') ||
        model.toLowerCase().includes('llama') ||
        model.toLowerCase().includes('gemma')
      )

      return {
        success: true,
        models: codeModels
      }
    } catch (error) {
      safeError('Get code models failed:', error)
      return {
        success: false,
        models: [],
        error: error instanceof Error ? error.message : 'Failed to get code models'
      }
    }
  })

  safeLog('✅ Model IPC handlers registered successfully')
}

export const modelHandlers = { registerModelHandlers }