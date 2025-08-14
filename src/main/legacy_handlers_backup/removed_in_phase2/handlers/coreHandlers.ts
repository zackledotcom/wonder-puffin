import { ipcMain } from 'electron'
import { UnifiedMemoryManager } from '../../core/unifiedMemory'
import { chromaService } from '../../services/chromaService'
import { safeLog, safeError, safeInfo } from '../../utils/safeLogger'

// Initialize unified memory manager
let unifiedMemoryManager: UnifiedMemoryManager | null = null

async function getMemoryManager(): Promise<UnifiedMemoryManager> {
  if (!unifiedMemoryManager) {
    unifiedMemoryManager = new UnifiedMemoryManager(chromaService)
    await unifiedMemoryManager.initialize()
  }
  return unifiedMemoryManager
}

export function registerCoreHandlers() {
  safeInfo('Registering core IPC handlers...')

  // Search memory with unified memory manager
  ipcMain.handle('search-memory', async (_, query: string, limit?: number) => {
    try {
      const memoryManager = await getMemoryManager()
      const result = await memoryManager.semanticSearch(query, { limit: limit || 10 })
      
      return {
        success: true,
        results: result.items,
        totalFound: result.totalFound,
        searchTime: result.searchTime,
        cacheHit: result.cacheHit
      }
    } catch (error) {
      safeError('Search memory failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Memory search failed'
      }
    }
  })

  // Store memory with unified memory manager
  ipcMain.handle('umsl-store-memory', async (_, content: string, type: string, metadata?: any) => {
    try {
      if (!content || typeof content !== 'string') {
        return { success: false, error: 'Invalid content provided' }
      }

      const memoryManager = await getMemoryManager()
      const memoryId = `${type}_${Date.now()}_${Math.random().toString(36).substring(7)}`
      
      const memoryItem = {
        id: memoryId,
        type: type as any,
        content,
        metadata: metadata || {},
        timestamp: Date.now(),
        tags: metadata?.tags || []
      }

      await memoryManager.storeMemory(memoryItem)
      
      return {
        success: true,
        memoryId
      }
    } catch (error) {
      safeError('Store memory failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Memory storage failed'
      }
    }
  })
  // Advanced memory search with options
  ipcMain.handle('umsl-advanced-search', async (_, query: string, options?: any) => {
    try {
      const memoryManager = await getMemoryManager()
      const searchOptions = {
        limit: options?.limit || 20,
        threshold: options?.threshold || 0.7,
        type: options?.type,
        tags: options?.tags,
        timeRange: options?.timeRange,
        includeEmbeddings: options?.includeEmbeddings || false
      }
      
      const result = await memoryManager.semanticSearch(query, searchOptions)
      
      return {
        success: true,
        results: result.items,
        analytics: {
          totalFound: result.totalFound,
          searchTime: result.searchTime,
          cacheHit: result.cacheHit,
          queryOptions: searchOptions
        }
      }
    } catch (error) {
      safeError('Advanced search failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Advanced search failed'
      }
    }
  })

  // Retrieve specific memory by ID
  ipcMain.handle('umsl-retrieve-memory', async (_, memoryId: string) => {
    try {
      if (!memoryId || typeof memoryId !== 'string') {
        return { success: false, error: 'Invalid memory ID provided' }
      }

      const memoryManager = await getMemoryManager()
      const memoryItem = await memoryManager.retrieveMemory(memoryId)
      
      return {
        success: true,
        memoryItem,
        found: memoryItem !== null
      }
    } catch (error) {
      safeError('Retrieve memory failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Memory retrieval failed'
      }
    }
  })
  // Get memory analytics and performance metrics
  ipcMain.handle('umsl-get-memory-analytics', async () => {
    try {
      const memoryManager = await getMemoryManager()
      const stats = await memoryManager.getStats()
      
      return {
        success: true,
        stats,
        chromaAnalytics: {
          collections: await chromaService.getCollections(),
          healthStatus: await chromaService.healthCheck()
        }
      }
    } catch (error) {
      safeError('Get memory analytics failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Memory analytics failed'
      }
    }
  })

  // Get performance metrics
  ipcMain.handle('umsl-get-performance-metrics', async () => {
    try {
      const memoryManager = await getMemoryManager()
      const stats = await memoryManager.getStats()
      
      return {
        success: true,
        metrics: {
          cacheHitRate: chromaService.getCacheHitRate(),
          avgLatency: chromaService.getAverageLatency(),
          storageStats: stats
        }
      }
    } catch (error) {
      safeError('Get performance metrics failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Performance metrics failed'
      }
    }
  })

  // Clear memory cache
  ipcMain.handle('umsl-clear-cache', async () => {
    try {
      await chromaService.clearCache()
      return {
        success: true,
        message: 'Memory cache cleared successfully'
      }
    } catch (error) {
      safeError('Clear memory cache failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Cache clear failed'
      }
    }
  })

  safeLog('✅ Core IPC handlers registered successfully')
}

export const coreHandlers = { registerCoreHandlers }