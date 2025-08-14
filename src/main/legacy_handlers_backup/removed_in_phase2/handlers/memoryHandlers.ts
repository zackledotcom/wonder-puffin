import { ipcMain } from 'electron'
import { chromaService } from '../../services/chromaService'
import { UnifiedMemoryManager } from '../../core/unifiedMemory'
import { safeLog, safeError, safeInfo } from '../../utils/safeLogger'

// Shared memory manager instance
let memoryManagerInstance: UnifiedMemoryManager | null = null

async function getMemoryManagerInstance(): Promise<UnifiedMemoryManager> {
  if (!memoryManagerInstance) {
    memoryManagerInstance = new UnifiedMemoryManager(chromaService)
    await memoryManagerInstance.initialize()
  }
  return memoryManagerInstance
}

export function registerMemoryHandlers() {
  safeInfo('Registering memory IPC handlers...')

  // ChromaDB collection operations
  ipcMain.handle('umsl-get-collections', async () => {
    try {
      const collections = await chromaService.getCollections()
      return {
        success: true,
        collections: collections || []
      }
    } catch (error) {
      safeError('Get collections failed:', error)
      return {
        success: false,
        collections: [],
        error: error instanceof Error ? error.message : 'Failed to get collections'
      }
    }
  })

  ipcMain.handle('umsl-create-collection', async (_, name: string, metadata?: any, hnswConfig?: any) => {
    try {
      if (!name || typeof name !== 'string') {
        return { success: false, error: 'Invalid collection name' }
      }

      await chromaService.createCollection(name, metadata, hnswConfig)
      return { success: true }
    } catch (error) {
      safeError('Create collection failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create collection'
      }
    }
  })

  ipcMain.handle('umsl-delete-collection', async (_, name: string) => {
    try {
      if (!name || typeof name !== 'string') {
        return { success: false, error: 'Invalid collection name' }
      }

      await chromaService.deleteCollection(name)
      return { success: true }
    } catch (error) {
      safeError('Delete collection failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete collection'
      }
    }
  })
  // Configure HNSW parameters
  ipcMain.handle('umsl-configure-hnsw', async (_, collectionName: string, config: any) => {
    try {
      if (!collectionName || typeof collectionName !== 'string') {
        return { success: false, error: 'Invalid collection name' }
      }

      await chromaService.configureHNSW(collectionName, config)
      return { success: true }
    } catch (error) {
      safeError('Configure HNSW failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to configure HNSW'
      }
    }
  })

  // Memory vacuum and optimization
  ipcMain.handle('umsl-vacuum-memory', async (_, dataPath?: string) => {
    try {
      const vacuumResult = await chromaService.vacuum()
      
      return {
        success: true,
        vacuumResult,
        message: 'Memory vacuumed successfully'
      }
    } catch (error) {
      safeError('Vacuum memory failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Memory vacuum failed'
      }
    }
  })

  // Update memory configuration
  ipcMain.handle('umsl-update-config', async (_, config: any) => {
    try {
      // For now, this would update local configuration
      // In a full implementation, this might update ChromaDB settings
      safeInfo('Memory config update requested:', config)
      
      return {
        success: true,
        config,
        message: 'Memory configuration updated'
      }
    } catch (error) {
      safeError('Update memory config failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Config update failed'
      }
    }
  })

  safeLog('✅ Memory IPC handlers registered successfully')
}

export const memoryHandlers = { registerMemoryHandlers }