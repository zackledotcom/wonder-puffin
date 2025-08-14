// src/main/core/service-pools.ts - Specific connection pools for ChromaDB and Ollama
import { ConnectionPool } from './connection-pool'
import { ChromaClient } from 'chromadb'
import axios, { AxiosInstance } from 'axios'
import { log } from '../utils/safeLogger'

/**
 * ChromaDB Connection Pool
 */
export class ChromaConnectionPool extends ConnectionPool<ChromaClient> {
  private readonly chromaUrl: string

  constructor(chromaUrl: string = 'http://localhost:8000') {
    super('ChromaDB', {
      minConnections: 2,
      maxConnections: 8,
      acquireTimeoutMs: 15000,
      idleTimeoutMs: 600000, // 10 minutes for ChromaDB
      connectionTimeoutMs: 10000,
      maxRetries: 3,
      healthCheckIntervalMs: 45000 // 45 seconds
    })
    
    this.chromaUrl = chromaUrl
  }

  protected async createConnectionInstance(): Promise<ChromaClient> {
    try {
      log.info('Component', `[ChromaPool] Creating new ChromaDB connection to ${this.chromaUrl}`)
      
      const client = new ChromaClient({
        path: this.chromaUrl
      })
      
      // Test the connection immediately
      await client.heartbeat()
      
      log.info('Component', `[ChromaPool] ✅ ChromaDB connection established`)
      return client
    } catch (error) {
      log.error('[ChromaPool] ❌ Failed to create ChromaDB connection:', '[ChromaPool] ❌ Failed to create ChromaDB connection:', error)
      throw new Error(`ChromaDB connection failed: ${(error as Error).message}`)
    }
  }

  protected async validateConnection(client: ChromaClient): Promise<boolean> {
    try {
      await client.heartbeat()
      return true
    } catch (error) {
      log.warn('[ChromaPool] Connection validation failed:', '[ChromaPool] Connection validation failed:', error)
      return false
    }
  }

  protected async destroyConnectionInstance(client: ChromaClient): Promise<void> {
    try {
      // ChromaDB client doesn't have explicit close method
      // Just let it be garbage collected
      log.info('Component', `[ChromaPool] Connection destroyed`)
    } catch (error) {
      log.warn('[ChromaPool] Error destroying connection:', '[ChromaPool] Error destroying connection:', error)
    }
  }

  /**
   * Execute ChromaDB operation with automatic retry and pooling
   */
  async executeChromaOperation<R>(operation: (client: ChromaClient) => Promise<R>): Promise<R> {
    return this.execute(operation)
  }
}

/**
 * Ollama Connection Pool using HTTP clients
 */
export class OllamaConnectionPool extends ConnectionPool<AxiosInstance> {
  private readonly ollamaUrl: string

  constructor(ollamaUrl: string = 'http://127.0.0.1:11434') {
    super('Ollama', {
      minConnections: 3,
      maxConnections: 12,
      acquireTimeoutMs: 30000, // Longer for model operations
      idleTimeoutMs: 300000, // 5 minutes
      connectionTimeoutMs: 5000,
      maxRetries: 3,
      healthCheckIntervalMs: 30000
    })
    
    this.ollamaUrl = ollamaUrl
  }

  protected async createConnectionInstance(): Promise<AxiosInstance> {
    try {
      log.info('Component', `[OllamaPool] Creating new Ollama connection to ${this.ollamaUrl}`)
      
      const client = axios.create({
        baseURL: this.ollamaUrl,
        timeout: 60000, // 60 second timeout for model operations
        headers: {
          'Content-Type': 'application/json'
        }
      })
      
      // Test the connection immediately
      await client.get('/api/tags', { timeout: 5000 })
      
      log.info('Component', `[OllamaPool] ✅ Ollama connection established`)
      return client
    } catch (error) {
      log.error('[OllamaPool] ❌ Failed to create Ollama connection:', '[OllamaPool] ❌ Failed to create Ollama connection:', error)
      throw new Error(`Ollama connection failed: ${(error as Error).message}`)
    }
  }

  protected async validateConnection(client: AxiosInstance): Promise<boolean> {
    try {
      const response = await client.get('/api/tags', { timeout: 5000 })
      return response.status === 200
    } catch (error) {
      log.warn('[OllamaPool] Connection validation failed:', '[OllamaPool] Connection validation failed:', error)
      return false
    }
  }

  protected async destroyConnectionInstance(client: AxiosInstance): Promise<void> {
    try {
      // Axios doesn't require explicit cleanup for HTTP clients
      log.info('Component', `[OllamaPool] Connection destroyed`)
    } catch (error) {
      log.warn('[OllamaPool] Error destroying connection:', '[OllamaPool] Error destroying connection:', error)
    }
  }

  /**
   * Execute Ollama operation with automatic retry and pooling
   */
  async executeOllamaOperation<R>(operation: (client: AxiosInstance) => Promise<R>): Promise<R> {
    return this.execute(operation)
  }

  /**
   * Specialized method for model operations (longer timeout)
   */
  async executeModelOperation<R>(operation: (client: AxiosInstance) => Promise<R>): Promise<R> {
    const connection = await this.acquire()
    
    try {
      // Set longer timeout for model operations
      connection.instance.defaults.timeout = 120000 // 2 minutes
      const result = await operation(connection.instance)
      return result
    } finally {
      // Reset timeout
      connection.instance.defaults.timeout = 60000
      await this.release(connection)
    }
  }
}

/**
 * Service Pool Manager - Singleton to manage all connection pools
 */
class ServicePoolManager {
  private chromaPool?: ChromaConnectionPool
  private ollamaPool?: OllamaConnectionPool
  private initialized: boolean = false

  async initialize(config: {
    chromaUrl?: string
    ollamaUrl?: string
    enableChroma?: boolean
    enableOllama?: boolean
  } = {}): Promise<void> {
    if (this.initialized) return

    log.info('Component', '[ServicePools] Initializing service connection pools...')

    try {
      // Initialize ChromaDB pool if enabled
      if (config.enableChroma !== false) {
        try {
          this.chromaPool = new ChromaConnectionPool(config.chromaUrl)
          await this.chromaPool.initialize()
          log.info('Component', '[ServicePools] ✅ ChromaDB pool initialized')
        } catch (error) {
          log.warn('[ServicePools] ⚠️ ChromaDB pool initialization failed:', '[ServicePools] ⚠️ ChromaDB pool initialization failed:', error)
          // Don't fail entire initialization if ChromaDB is unavailable
        }
      }

      // Initialize Ollama pool if enabled  
      if (config.enableOllama !== false) {
        try {
          this.ollamaPool = new OllamaConnectionPool(config.ollamaUrl)
          await this.ollamaPool.initialize()
          log.info('Component', '[ServicePools] ✅ Ollama pool initialized')
        } catch (error) {
          log.warn('[ServicePools] ⚠️ Ollama pool initialization failed:', '[ServicePools] ⚠️ Ollama pool initialization failed:', error)
          // Don't fail entire initialization if Ollama is unavailable
        }
      }

      this.initialized = true
      log.info('Component', '[ServicePools] ✅ Service pools initialization complete')
    } catch (error) {
      log.error('[ServicePools] ❌ Failed to initialize service pools:', '[ServicePools] ❌ Failed to initialize service pools:', error)
      throw error
    }
  }

  getChromaPool(): ChromaConnectionPool | undefined {
    return this.chromaPool
  }

  getOllamaPool(): OllamaConnectionPool | undefined {
    return this.ollamaPool
  }

  async getPoolStats(): Promise<{
    chroma?: any
    ollama?: any
    initialized: boolean
  }> {
    return {
      chroma: this.chromaPool?.getStats(),
      ollama: this.ollamaPool?.getStats(),
      initialized: this.initialized
    }
  }

  async shutdown(): Promise<void> {
    log.info('Component', '[ServicePools] Shutting down service pools...')

    const shutdownPromises = []

    if (this.chromaPool) {
      shutdownPromises.push(this.chromaPool.drain())
    }

    if (this.ollamaPool) {
      shutdownPromises.push(this.ollamaPool.drain())
    }

    await Promise.all(shutdownPromises)
    this.initialized = false
    
    log.info('Component', '[ServicePools] ✅ All service pools shut down')
  }

  isInitialized(): boolean {
    return this.initialized
  }
}

// Export singleton instance
export const servicePoolManager = new ServicePoolManager()
