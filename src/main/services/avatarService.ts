import { app } from 'electron'
import { join } from 'path'
import { readFile, writeFile, mkdir, unlink, copyFile } from 'fs/promises'
import { existsSync } from 'fs'
import { createHash } from 'crypto'
import { z } from 'zod'
import type { ModelAvatar, AvatarUploadResponse, AvatarRemoveResponse } from '../../types/avatar'
import { safeLog, safeError, safeInfo, safeWarn } from '../utils/safeLogger'

const AVATAR_STORAGE_VERSION = '1.0.0'
const AVATARS_FILE = 'avatars.json'
const AVATARS_DIR = 'avatars'
const MAX_AVATAR_SIZE = 5 * 1024 * 1024 // 5MB
const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp']

// Avatar storage schema
const AvatarStorageSchema = z.object({
  version: z.string(),
  avatars: z.record(z.object({
    modelName: z.string(),
    avatarPath: z.string().optional(),
    initials: z.string(),
    uploadedAt: z.string().optional()
  }))
})

type AvatarStorage = z.infer<typeof AvatarStorageSchema>

// Get avatar storage paths
function getAvatarDataPath(): string {
  return join(app.getPath('userData'), AVATARS_DIR)
}

function getAvatarStoragePath(): string {
  return join(app.getPath('userData'), AVATARS_FILE)
}

function getAvatarFilePath(filename: string): string {
  return join(getAvatarDataPath(), filename)
}
// Ensure avatar directories exist
async function ensureAvatarDirectories(): Promise<void> {
  const avatarDir = getAvatarDataPath()
  if (!existsSync(avatarDir)) {
    await mkdir(avatarDir, { recursive: true })
  }
}

// Get default avatar storage
function getDefaultAvatarStorage(): AvatarStorage {
  return {
    version: AVATAR_STORAGE_VERSION,
    avatars: {}
  }
}

// Load avatar storage from disk
async function loadAvatarStorage(): Promise<AvatarStorage> {
  try {
    await ensureAvatarDirectories()
    const storagePath = getAvatarStoragePath()

    if (!existsSync(storagePath)) {
      safeInfo('Avatar storage not found, creating default')
      const defaultStorage = getDefaultAvatarStorage()
      await saveAvatarStorage(defaultStorage)
      return defaultStorage
    }

    const fileContent = await readFile(storagePath, 'utf-8')
    const parsedData = JSON.parse(fileContent)

    const validation = AvatarStorageSchema.safeParse(parsedData)
    if (!validation.success) {
      safeError('Invalid avatar storage format, resetting:', validation.error.message)
      const defaultStorage = getDefaultAvatarStorage()
      await saveAvatarStorage(defaultStorage)
      return defaultStorage
    }

    return validation.data
  } catch (error) {
    safeError('Failed to load avatar storage:', error)
    const defaultStorage = getDefaultAvatarStorage()
    await saveAvatarStorage(defaultStorage)
    return defaultStorage
  }
}
// Save avatar storage to disk
async function saveAvatarStorage(storage: AvatarStorage): Promise<void> {
  try {
    const validation = AvatarStorageSchema.safeParse(storage)
    if (!validation.success) {
      throw new Error(`Invalid avatar storage schema: ${validation.error.message}`)
    }

    await ensureAvatarDirectories()
    const storagePath = getAvatarStoragePath()
    await writeFile(storagePath, JSON.stringify(storage, null, 2), 'utf-8')
    safeLog('Avatar storage saved successfully')
  } catch (error) {
    safeError('Failed to save avatar storage:', error)
    throw error
  }
}

// Generate model initials from model name
function generateModelInitials(modelName: string): string {
  if (!modelName || typeof modelName !== 'string') return 'M'
  
  // Clean model name and extract meaningful parts
  const cleanName = modelName.replace(/[^a-zA-Z0-9]/g, ' ').trim()
  const words = cleanName.split(/\s+/).filter(word => word.length > 0)
  
  if (words.length === 0) return 'M'
  if (words.length === 1) {
    const word = words[0]
    return word.length >= 2 ? word.substring(0, 2).toUpperCase() : word.toUpperCase()
  }
  
  // Take first letter of first two words
  return (words[0][0] + words[1][0]).toUpperCase()
}

// Validate avatar file
async function validateAvatarFile(filePath: string): Promise<{ valid: boolean; error?: string }> {
  try {
    // Check if file exists
    if (!existsSync(filePath)) {
      return { valid: false, error: 'File does not exist' }
    }

    // Check file extension
    const ext = filePath.toLowerCase().substring(filePath.lastIndexOf('.'))
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return { valid: false, error: `Invalid file type. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}` }
    }

    // Check file size
    const stats = await readFile(filePath)
    if (stats.length > MAX_AVATAR_SIZE) {
      return { valid: false, error: `File too large. Maximum size: ${MAX_AVATAR_SIZE / 1024 / 1024}MB` }
    }

    return { valid: true }
  } catch (error) {
    return { valid: false, error: error instanceof Error ? error.message : 'Unknown validation error' }
  }
}
// Avatar Service Implementation
class AvatarService {
  private initialized = false

  async initialize(): Promise<void> {
    if (this.initialized) return
    
    try {
      await ensureAvatarDirectories()
      this.initialized = true
      safeInfo('AvatarService initialized successfully')
    } catch (error) {
      safeError('AvatarService initialization failed:', error)
      throw error
    }
  }

  async getModelAvatar(modelName: string): Promise<ModelAvatar | null> {
    if (!modelName || typeof modelName !== 'string') return null

    try {
      const storage = await loadAvatarStorage()
      const avatarData = storage.avatars[modelName]

      if (!avatarData) {
        // Return default avatar with generated initials
        return {
          modelName,
          initials: generateModelInitials(modelName)
        }
      }

      // Check if avatar file still exists
      if (avatarData.avatarPath && !existsSync(avatarData.avatarPath)) {
        safeWarn(`Avatar file missing for ${modelName}, removing reference`)
        delete storage.avatars[modelName]
        await saveAvatarStorage(storage)
        return {
          modelName,
          initials: generateModelInitials(modelName)
        }
      }

      return {
        modelName: avatarData.modelName,
        avatarPath: avatarData.avatarPath,
        initials: avatarData.initials,
        uploadedAt: avatarData.uploadedAt ? new Date(avatarData.uploadedAt) : undefined
      }
    } catch (error) {
      safeError('Failed to get model avatar:', error)
      return {
        modelName,
        initials: generateModelInitials(modelName)
      }
    }
  }
  async uploadAvatar(modelName: string, sourceFilePath: string): Promise<AvatarUploadResponse> {
    if (!this.initialized) await this.initialize()

    if (!modelName || typeof modelName !== 'string') {
      return { success: false, avatarPath: '' }
    }

    try {
      // Validate the source file
      const validation = await validateAvatarFile(sourceFilePath)
      if (!validation.valid) {
        safeError('Avatar validation failed:', validation.error)
        return { success: false, avatarPath: '' }
      }

      // Generate unique filename using hash of model name and timestamp
      const ext = sourceFilePath.toLowerCase().substring(sourceFilePath.lastIndexOf('.'))
      const hash = createHash('md5').update(modelName + Date.now()).digest('hex').substring(0, 8)
      const filename = `${modelName.replace(/[^a-zA-Z0-9]/g, '_')}_${hash}${ext}`
      const destinationPath = getAvatarFilePath(filename)

      // Copy file to avatar directory
      await copyFile(sourceFilePath, destinationPath)

      // Update storage
      const storage = await loadAvatarStorage()
      
      // Remove old avatar file if it exists
      if (storage.avatars[modelName]?.avatarPath) {
        try {
          await unlink(storage.avatars[modelName].avatarPath!)
        } catch (error) {
          safeWarn('Failed to remove old avatar file:', error)
        }
      }

      storage.avatars[modelName] = {
        modelName,
        avatarPath: destinationPath,
        initials: generateModelInitials(modelName),
        uploadedAt: new Date().toISOString()
      }

      await saveAvatarStorage(storage)
      
      safeInfo(`Avatar uploaded successfully for ${modelName}`)
      return { success: true, avatarPath: destinationPath }
    } catch (error) {
      safeError('Failed to upload avatar:', error)
      return { success: false, avatarPath: '' }
    }
  }
  async removeAvatar(modelName: string): Promise<AvatarRemoveResponse> {
    if (!this.initialized) await this.initialize()

    if (!modelName || typeof modelName !== 'string') {
      return { success: false }
    }

    try {
      const storage = await loadAvatarStorage()
      const avatarData = storage.avatars[modelName]

      if (!avatarData) {
        safeWarn(`No avatar found for model: ${modelName}`)
        return { success: true } // Consider this successful since the goal is achieved
      }

      // Remove avatar file if it exists
      if (avatarData.avatarPath && existsSync(avatarData.avatarPath)) {
        try {
          await unlink(avatarData.avatarPath)
        } catch (error) {
          safeWarn('Failed to remove avatar file:', error)
        }
      }

      // Remove from storage
      delete storage.avatars[modelName]
      await saveAvatarStorage(storage)

      safeInfo(`Avatar removed successfully for ${modelName}`)
      return { success: true }
    } catch (error) {
      safeError('Failed to remove avatar:', error)
      return { success: false }
    }
  }

  async getAllAvatars(): Promise<ModelAvatar[]> {
    if (!this.initialized) await this.initialize()

    try {
      const storage = await loadAvatarStorage()
      const avatars: ModelAvatar[] = []

      for (const [modelName, avatarData] of Object.entries(storage.avatars)) {
        // Verify avatar file still exists
        if (avatarData.avatarPath && !existsSync(avatarData.avatarPath)) {
          safeWarn(`Avatar file missing for ${modelName}, will be removed`)
          delete storage.avatars[modelName]
          continue
        }

        avatars.push({
          modelName: avatarData.modelName,
          avatarPath: avatarData.avatarPath,
          initials: avatarData.initials,
          uploadedAt: avatarData.uploadedAt ? new Date(avatarData.uploadedAt) : undefined
        })
      }

      // Save cleaned storage if any files were missing
      await saveAvatarStorage(storage)

      return avatars
    } catch (error) {
      safeError('Failed to get all avatars:', error)
      return []
    }
  }
}

// Export singleton instance
export const avatarService = new AvatarService()

// Export individual methods for direct use
export const getModelAvatar = (modelName: string) => avatarService.getModelAvatar(modelName)
export const uploadAvatar = (modelName: string, sourceFilePath: string) => avatarService.uploadAvatar(modelName, sourceFilePath)
export const removeAvatar = (modelName: string) => avatarService.removeAvatar(modelName)
export const getAllAvatars = () => avatarService.getAllAvatars()

// Export types
export type { ModelAvatar, AvatarUploadResponse, AvatarRemoveResponse }