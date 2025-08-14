import { ipcMain } from 'electron'
import { chromaService } from '../../services/chromaService'
import { avatarService } from '../../services/avatarService'
import { codeGenerationService } from '../../services/codeGenerationService'
import { safeLog, safeError, safeInfo } from '../../utils/safeLogger'

export function registerServiceHandlers() {
  safeInfo('Registering service IPC handlers...')

  // Avatar service handlers
  ipcMain.handle('avatar-get-model-avatar', async (_, modelName: string) => {
    try {
      const avatar = await avatarService.getModelAvatar(modelName)
      return {
        success: true,
        avatar
      }
    } catch (error) {
      safeError('Get model avatar failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get model avatar'
      }
    }
  })

  ipcMain.handle('avatar-upload', async (_, modelName: string, sourceFilePath: string) => {
    try {
      const result = await avatarService.uploadAvatar(modelName, sourceFilePath)
      return result
    } catch (error) {
      safeError('Upload avatar failed:', error)
      return {
        success: false,
        avatarPath: '',
        error: error instanceof Error ? error.message : 'Failed to upload avatar'
      }
    }
  })

  ipcMain.handle('avatar-remove', async (_, modelName: string) => {
    try {
      const result = await avatarService.removeAvatar(modelName)
      return result
    } catch (error) {
      safeError('Remove avatar failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to remove avatar'
      }
    }
  })
  ipcMain.handle('avatar-get-all', async () => {
    try {
      const avatars = await avatarService.getAllAvatars()
      return {
        success: true,
        avatars
      }
    } catch (error) {
      safeError('Get all avatars failed:', error)
      return {
        success: false,
        avatars: [],
        error: error instanceof Error ? error.message : 'Failed to get avatars'
      }
    }
  })

  // Code generation service handlers
  ipcMain.handle('code-get-available-models', async () => {
    try {
      const models = await codeGenerationService.getAvailableModels()
      return {
        success: true,
        models
      }
    } catch (error) {
      safeError('Get available code models failed:', error)
      return {
        success: false,
        models: [],
        error: error instanceof Error ? error.message : 'Failed to get available models'
      }
    }
  })

  ipcMain.handle('code-select-best-model', async (_, language?: string, task: 'generation' | 'completion' = 'generation') => {
    try {
      const model = await codeGenerationService.selectBestCodeModel(language, task)
      return {
        success: true,
        model
      }
    } catch (error) {
      safeError('Select best code model failed:', error)
      return {
        success: false,
        model: null,
        error: error instanceof Error ? error.message : 'Failed to select best model'
      }
    }
  })
  ipcMain.handle('code-generate', async (_, request: any) => {
    try {
      const result = await codeGenerationService.generateCode(request)
      return result
    } catch (error) {
      safeError('Code generation failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Code generation failed'
      }
    }
  })

  ipcMain.handle('code-complete', async (_, request: any) => {
    try {
      const result = await codeGenerationService.completeCode(request)
      return result
    } catch (error) {
      safeError('Code completion failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Code completion failed'
      }
    }
  })

  safeLog('✅ Service IPC handlers registered successfully')
}

export const serviceHandlers = { registerServiceHandlers }