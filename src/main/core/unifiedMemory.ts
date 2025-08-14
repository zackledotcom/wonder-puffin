import { z } from 'zod'
import { join } from 'path'
import { app } from 'electron'
import { promises as fs } from 'fs'
import { createHash } from 'crypto'

// Storage interface definitions
export interface StorageProvider {
  name: string
  get(key: string): Promise<any>
  set(key: string, value: any, ttl?: number): Promise<void>
  delete(key: string): Promise<boolean>
  exists(key: string): Promise<boolean>
  clear(): Promise<void>
  getStats(): Promise<StorageStats>
}

export interface StorageStats {
  size: number
  itemCount: number
  hitRate?: number
  memoryUsage?: number
}

// Memory item schema
export const MemoryItemSchema = z.object({
  id: z.string(),
  type: z.enum(['conversation', 'document', 'code', 'task', 'agent_state']),
  content: z.string(),
  metadata: z.record(z.any()),
  embeddings: z.array(z.number()).optional(),
  timestamp: z.number(), // Standardized to number (milliseconds since epoch)
  ttl: z.number().optional(),
  tags: z.array(z.string()).default([]),
  similarity: z.number().optional(),
  source: z.string().optional()
})

export type MemoryItem = z.infer<typeof MemoryItemSchema>

// Search and retrieval options
export interface SearchOptions {
  limit?: number
  threshold?: number
  type?: MemoryItem['type']
  tags?: string[]
  timeRange?: {
    start?: number // Changed to number for consistency
    end?: number   // Changed to number for consistency
  }
  includeEmbeddings?: boolean
}

export interface SemanticSearchResult {
  items: MemoryItem[]
  totalFound: number
  searchTime: number
  cacheHit: boolean
}

/**
 * In-Memory Cache Provider
 * Fast access for frequently used items
 */
class MemoryCacheProvider implements StorageProvider {
  name = 'memory-cache'
  private cache = new Map<string, { value: any; expiry?: number; accessed: number }>()
  private hitCount = 0
  private missCount = 0

  async get(key: string): Promise<any> {
    const item = this.cache.get(key)
    if (!item) {
      this.missCount++
      return null
    }

    if (item.expiry && Date.now() > item.expiry) {
      this.cache.delete(key)
      this.missCount++
      return null
    }

    item.accessed = Date.now()
    this.hitCount++
    return item.value
  }

  async set(key: string, value: any, ttl?: number): Promise<void> {
    const expiry = ttl ? Date.now() + (ttl * 1000) : undefined
    this.cache.set(key, { value, expiry: expiry, accessed: Date.now() })
  }

  async delete(key: string): Promise<boolean> {
    return this.cache.delete(key)
  }

  async exists(key: string): Promise<boolean> {
    const item = this.cache.get(key)
    if (!item) return false
    
    if (item.expiry && Date.now() > item.expiry) {
      this.cache.delete(key)
      return false
    }
    
    return true
  }

  async clear(): Promise<void> {
    this.cache.clear()
  }

  async getStats(): Promise<StorageStats> {
    return {
      size: this.cache.size * 1000, // Rough estimate
      itemCount: this.cache.size,
      hitRate: this.hitCount / (this.hitCount + this.missCount),
      memoryUsage: this.cache.size * 1000
    }
  }

  cleanup(): void {
    const now = Date.now()
    for (const [key, item] of this.cache.entries()) {
      if (item.expiry && now > item.expiry) {
        this.cache.delete(key)
      }
    }
  }
}

/**
 * ChromaDB Vector Storage Provider
 * Semantic search and vector operations
 */
class VectorStorageProvider implements StorageProvider {
  name = 'vector-storage'
  public chromaService: any

  constructor(chromaServiceInstance: any) {
    this.chromaService = chromaServiceInstance
  }

  async get(key: string): Promise<any> {
    try {
      const results = await this.chromaService.searchMemory(key, 1)
      return results?.results?.[0] || null
    } catch {
      return null
    }
  }

  async set(key: string, value: any, ttl?: number): Promise<void> {
    if (typeof value === 'string') {
      await this.chromaService.storeChatConversation('query', value)
    } else {
      await this.chromaService.storeChatConversation('query', JSON.stringify(value))
    }
  }

  async delete(key: string): Promise<boolean> {
    // ChromaDB doesn't have direct delete by key
    // This would need to be implemented based on metadata
    return false
  }

  async exists(key: string): Promise<boolean> {
    const result = await this.get(key)
    return result !== null
  }

  async clear(): Promise<void> {
    // Would need to delete entire collection
    // Implement based on ChromaDB API
  }

  async getStats(): Promise<StorageStats> {
    // Would need to query ChromaDB for collection stats
    return { size: 0, itemCount: 0 }
  }
}

/**
 * Unified Memory Manager
 * Orchestrates all storage providers with intelligent caching
 */
export class UnifiedMemoryManager {
  private cache: MemoryCacheProvider
  private vectorStorage: VectorStorageProvider
  private initialized = false

  constructor(chromaServiceInstance: any) {
    this.cache = new MemoryCacheProvider()
    this.vectorStorage = new VectorStorageProvider(chromaServiceInstance)
  }

  async initialize(): Promise<void> {
    if (this.initialized) return
    this.initialized = true

    // Start cache cleanup interval
    setInterval(() => this.cache.cleanup(), 60000) // Every minute
  }

  async storeMemory(memory: MemoryItem): Promise<void> {
    // Validate memory item
    const validatedMemory = MemoryItemSchema.parse(memory)
    
    // Store in cache for fast access
    await this.cache.set(validatedMemory.id, validatedMemory, validatedMemory.ttl)
    
    // Store in vector storage for semantic search
    try {
      await this.vectorStorage.chromaService.addDocuments(
        'memory_collection',
        [validatedMemory.content],
        [{ 
          id: validatedMemory.id,
          type: validatedMemory.type,
          timestamp: validatedMemory.timestamp,
          tags: validatedMemory.tags,
          source: validatedMemory.source,
          ...validatedMemory.metadata 
        }],
        [validatedMemory.id]
      )
    } catch (error) {
      console.error('Failed to store in vector storage:', error)
      // Continue - cache storage succeeded
    }
  }

  async retrieveMemory(id: string): Promise<MemoryItem | null> {
    if (!id || typeof id !== 'string') return null
    
    // Try cache first
    let result = await this.cache.get(id)
    if (result) {
      return MemoryItemSchema.parse(result)
    }

    // Fallback to vector storage search by ID
    try {
      const searchResults = await this.vectorStorage.chromaService.queryCollection(
        'memory_collection',
        [id],
        1
      )
      
      if (searchResults?.documents?.[0]?.[0]) {
        result = {
          id,
          content: searchResults.documents[0][0],
          metadata: searchResults.metadatas[0][0] || {},
          type: searchResults.metadatas[0][0]?.type || 'document',
          timestamp: searchResults.metadatas[0][0]?.timestamp || Date.now(),
          tags: searchResults.metadatas[0][0]?.tags || [],
          source: searchResults.metadatas[0][0]?.source
        }
        
        // Cache the result
        await this.cache.set(id, result)
        return MemoryItemSchema.parse(result)
      }
    } catch (error) {
      console.error('Failed to retrieve from vector storage:', error)
    }
    
    return null
  }

  async semanticSearch(query: string, options: SearchOptions = {}): Promise<SemanticSearchResult> {
    const startTime = Date.now()
    
    if (!query || typeof query !== 'string') {
      return {
        items: [],
        totalFound: 0,
        searchTime: Date.now() - startTime,
        cacheHit: false
      }
    }
    
    try {
      // Check cache for this exact query first
      const cacheKey = `search:${createHash('md5').update(query + JSON.stringify(options)).digest('hex')}`
      const cachedResult = await this.cache.get(cacheKey)
      
      if (cachedResult) {
        return {
          ...cachedResult,
          searchTime: Date.now() - startTime,
          cacheHit: true
        }
      }
      
      // Perform vector search
      const searchResults = await this.vectorStorage.chromaService.queryCollection(
        'memory_collection',
        [query],
        options.limit || 10
      )
      
      const items: MemoryItem[] = []
      
      if (searchResults?.documents?.[0]) {
        for (let i = 0; i < searchResults.documents[0].length; i++) {
          const document = searchResults.documents[0][i]
          const metadata = searchResults.metadatas[0][i] || {}
          const distance = searchResults.distances?.[0]?.[i] || 0
          
          // Apply filters
          const itemType = metadata.type
          if (options.type && itemType !== options.type) continue
          
          if (options.tags && options.tags.length > 0) {
            const itemTags = metadata.tags || []
            if (!options.tags.some(tag => itemTags.includes(tag))) continue
          }
          
          if (options.timeRange) {
            const itemTime = metadata.timestamp || 0
            if (options.timeRange.start && itemTime < options.timeRange.start) continue
            if (options.timeRange.end && itemTime > options.timeRange.end) continue
          }
          
          if (options.threshold && (1 - distance) < options.threshold) continue
          
          const memoryItem: MemoryItem = {
            id: searchResults.ids[0][i],
            content: document,
            type: itemType || 'document',
            metadata,
            timestamp: metadata.timestamp || Date.now(),
            tags: metadata.tags || [],
            source: metadata.source,
            similarity: 1 - distance, // Convert distance to similarity
            embeddings: options.includeEmbeddings ? searchResults.embeddings?.[0]?.[i] : undefined
          }
          
          items.push(memoryItem)
        }
      }
      
      const result = {
        items,
        totalFound: items.length,
        searchTime: Date.now() - startTime,
        cacheHit: false
      }
      
      // Cache successful results for 5 minutes
      await this.cache.set(cacheKey, result, 300)
      
      return result
    } catch (error) {
      console.error('Semantic search failed:', error)
      return {
        items: [],
        totalFound: 0,
        searchTime: Date.now() - startTime,
        cacheHit: false
      }
    }
  }

  async getStats(): Promise<{
    cache: StorageStats
    vector: StorageStats
    total: StorageStats
  }> {
    const cacheStats = await this.cache.getStats()
    const vectorStats = await this.vectorStorage.getStats()
    
    return {
      cache: cacheStats,
      vector: vectorStats,
      total: {
        size: cacheStats.size + vectorStats.size,
        itemCount: cacheStats.itemCount + vectorStats.itemCount,
        hitRate: cacheStats.hitRate
      }
    }
  }
}