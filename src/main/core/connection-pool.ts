// src/main/core/connection-pool.ts - Production-grade connection pooling for services
import { EventEmitter } from 'events'
import { telemetry } from './telemetry'

interface PoolConfig {
  minConnections: number
  maxConnections: number
  acquireTimeoutMs: number
  idleTimeoutMs: number
  connectionTimeoutMs: number
  maxRetries: number
  healthCheckIntervalMs: number
}

interface Connection<T> {
  id: string
  instance: T
  isAvailable: boolean
  createdAt: number
  lastUsed: number
  healthy: boolean
  retryCount: number
}

interface PoolStats {
  totalConnections: number
  availableConnections: number
  activeConnections: number
  waitingRequests: number
  totalAcquired: number
  totalReleased: number
  totalCreated: number
  totalDestroyed: number
  averageAcquireTime: number
  lastHealthCheck: number
}

export abstract class ConnectionPool<T> extends EventEmitter {
  protected readonly poolName: string
  protected readonly config: PoolConfig
  protected readonly connections: Map<string, Connection<T>> = new Map()
  protected readonly waitingQueue: Array<{
    resolve: (connection: Connection<T>) => void
    reject: (error: Error) => void
    timestamp: number
  }> = []
  
  private healthCheckTimer?: NodeJS.Timeout
  private cleanupTimer?: NodeJS.Timeout
  private stats: PoolStats = {
    totalConnections: 0,
    availableConnections: 0,
    activeConnections: 0,
    waitingRequests: 0,
    totalAcquired: 0,
    totalReleased: 0,
    totalCreated: 0,
    totalDestroyed: 0,
    averageAcquireTime: 0,
    lastHealthCheck: 0
  }
  private acquireTimes: number[] = []

  constructor(poolName: string, config: Partial<PoolConfig> = {}) {
    super()
    this.poolName = poolName
    this.config = {
      minConnections: 2,
      maxConnections: 10,
      acquireTimeoutMs: 10000,
      idleTimeoutMs: 300000, // 5 minutes
      connectionTimeoutMs: 5000,
      maxRetries: 3,
      healthCheckIntervalMs: 30000, // 30 seconds
      ...config
    }

    this.startBackgroundTasks()
    this.setupEventHandlers()
  }

  /**
   * Initialize the pool with minimum connections
   */
  async initialize(): Promise<void> {
    console.log(`[ConnectionPool:${this.poolName}] Initializing with ${this.config.minConnections} connections...`)
    
    telemetry.trackEvent({
      type: 'system_event',
      category: 'connection_pool',
      action: 'initialize_start',
      label: this.poolName,
      metadata: { config: this.config }
    })

    try {
      const initPromises = Array.from({ length: this.config.minConnections }, () => 
        this.createConnection()
      )
      
      await Promise.all(initPromises)
      
      console.log(`[ConnectionPool:${this.poolName}] ✅ Initialized successfully`)
      telemetry.trackEvent({
        type: 'system_event',
        category: 'connection_pool',
        action: 'initialize_success',
        label: this.poolName,
        value: this.connections.size
      })
    } catch (error) {
      console.error(`[ConnectionPool:${this.poolName}] ❌ Initialization failed:`, error)
      telemetry.trackEvent({
        type: 'error',
        category: 'connection_pool',
        action: 'initialize_failed',
        label: this.poolName,
        metadata: { error: (error as Error).message }
      })
      throw error
    }
  }

  /**
   * Acquire a connection from the pool
   */
  async acquire(): Promise<Connection<T>> {
    const startTime = Date.now()
    
    telemetry.trackEvent({
      type: 'operation',
      category: 'connection_pool',
      action: 'acquire_start',
      label: this.poolName
    })

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        const queueIndex = this.waitingQueue.findIndex(req => req.resolve === resolve)
        if (queueIndex >= 0) {
          this.waitingQueue.splice(queueIndex, 1)
          this.stats.waitingRequests--
        }
        
        const error = new Error(`Connection acquire timeout after ${this.config.acquireTimeoutMs}ms`)
        telemetry.trackEvent({
          type: 'error',
          category: 'connection_pool',
          action: 'acquire_timeout',
          label: this.poolName,
          value: Date.now() - startTime
        })
        reject(error)
      }, this.config.acquireTimeoutMs)

      const attemptAcquire = async () => {
        try {
          // Try to find available connection
          const availableConnection = this.findAvailableConnection()
          
          if (availableConnection) {
            clearTimeout(timeout)
            availableConnection.isAvailable = false
            availableConnection.lastUsed = Date.now()
            
            const acquireTime = Date.now() - startTime
            this.trackAcquireTime(acquireTime)
            this.stats.totalAcquired++
            this.updateStats()
            
            telemetry.trackEvent({
              type: 'performance',
              category: 'connection_pool',
              action: 'acquire_success',
              label: this.poolName,
              value: acquireTime,
              metadata: { connectionId: availableConnection.id }
            })
            
            resolve(availableConnection)
            return
          }

          // Try to create new connection if under limit
          if (this.connections.size < this.config.maxConnections) {
            try {
              const newConnection = await this.createConnection()
              clearTimeout(timeout)
              newConnection.isAvailable = false
              newConnection.lastUsed = Date.now()
              
              const acquireTime = Date.now() - startTime
              this.trackAcquireTime(acquireTime)
              this.stats.totalAcquired++
              this.updateStats()
              
              telemetry.trackEvent({
                type: 'performance',
                category: 'connection_pool',
                action: 'acquire_new_connection',
                label: this.poolName,
                value: acquireTime,
                metadata: { connectionId: newConnection.id }
              })
              
              resolve(newConnection)
              return
            } catch (error) {
              console.error(`[ConnectionPool:${this.poolName}] Failed to create new connection:`, error)
            }
          }

          // Add to waiting queue
          this.waitingQueue.push({
            resolve,
            reject,
            timestamp: Date.now()
          })
          this.stats.waitingRequests++
          
        } catch (error) {
          clearTimeout(timeout)
          telemetry.trackEvent({
            type: 'error',
            category: 'connection_pool',
            action: 'acquire_failed',
            label: this.poolName,
            metadata: { error: (error as Error).message }
          })
          reject(error as Error)
        }
      }

      attemptAcquire()
    })
  }

  /**
   * Release a connection back to the pool
   */
  async release(connection: Connection<T>): Promise<void> {
    telemetry.trackEvent({
      type: 'operation',
      category: 'connection_pool',
      action: 'release',
      label: this.poolName,
      metadata: { connectionId: connection.id }
    })

    connection.isAvailable = true
    connection.lastUsed = Date.now()
    this.stats.totalReleased++
    this.updateStats()

    // Process waiting queue
    if (this.waitingQueue.length > 0) {
      const waiter = this.waitingQueue.shift()!
      this.stats.waitingRequests--
      waiter.resolve(connection)
      connection.isAvailable = false
    }
  }

  /**
   * Execute operation with automatic connection management
   */
  async execute<R>(operation: (connection: T) => Promise<R>): Promise<R> {
    const poolConnection = await this.acquire()
    
    try {
      const result = await operation(poolConnection.instance)
      return result
    } finally {
      await this.release(poolConnection)
    }
  }

  /**
   * Get pool statistics
   */
  getStats(): PoolStats {
    this.updateStats()
    return { ...this.stats }
  }

  /**
   * Drain the pool (close all connections)
   */
  async drain(): Promise<void> {
    console.log(`[ConnectionPool:${this.poolName}] Draining pool...`)
    
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer)
    }
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
    }

    // Reject all waiting requests
    while (this.waitingQueue.length > 0) {
      const waiter = this.waitingQueue.shift()!
      waiter.reject(new Error('Pool is being drained'))
    }

    // Close all connections
    const closePromises = Array.from(this.connections.values()).map(conn => 
      this.destroyConnection(conn)
    )
    
    await Promise.all(closePromises)
    this.connections.clear()
    
    telemetry.trackEvent({
      type: 'system_event',
      category: 'connection_pool',
      action: 'drain_complete',
      label: this.poolName
    })
    
    console.log(`[ConnectionPool:${this.poolName}] ✅ Pool drained`)
  }

  // Abstract methods that must be implemented by concrete pools
  protected abstract createConnectionInstance(): Promise<T>
  protected abstract validateConnection(instance: T): Promise<boolean>
  protected abstract destroyConnectionInstance(instance: T): Promise<void>

  /**
   * Create a new connection
   */
  private async createConnection(): Promise<Connection<T>> {
    const connectionId = `${this.poolName}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    
    try {
      const instance = await this.createConnectionInstance()
      
      const connection: Connection<T> = {
        id: connectionId,
        instance,
        isAvailable: true,
        createdAt: Date.now(),
        lastUsed: Date.now(),
        healthy: true,
        retryCount: 0
      }
      
      this.connections.set(connectionId, connection)
      this.stats.totalCreated++
      
      console.log(`[ConnectionPool:${this.poolName}] ✅ Created connection ${connectionId}`)
      return connection
    } catch (error) {
      console.error(`[ConnectionPool:${this.poolName}] ❌ Failed to create connection:`, error)
      throw error
    }
  }

  /**
   * Find an available healthy connection
   */
  private findAvailableConnection(): Connection<T> | null {
    for (const connection of this.connections.values()) {
      if (connection.isAvailable && connection.healthy) {
        return connection
      }
    }
    return null
  }

  /**
   * Destroy a connection
   */
  private async destroyConnection(connection: Connection<T>): Promise<void> {
    try {
      await this.destroyConnectionInstance(connection.instance)
      this.connections.delete(connection.id)
      this.stats.totalDestroyed++
      console.log(`[ConnectionPool:${this.poolName}] ✅ Destroyed connection ${connection.id}`)
    } catch (error) {
      console.error(`[ConnectionPool:${this.poolName}] ❌ Failed to destroy connection ${connection.id}:`, error)
    }
  }

  /**
   * Start background maintenance tasks
   */
  private startBackgroundTasks(): void {
    // Health check timer
    this.healthCheckTimer = setInterval(() => {
      this.performHealthCheck()
    }, this.config.healthCheckIntervalMs)

    // Cleanup timer
    this.cleanupTimer = setInterval(() => {
      this.cleanupIdleConnections()
    }, this.config.idleTimeoutMs / 2)
  }

  /**
   * Perform health check on all connections
   */
  private async performHealthCheck(): Promise<void> {
    const now = Date.now()
    this.stats.lastHealthCheck = now
    
    telemetry.trackEvent({
      type: 'system_event',
      category: 'connection_pool',
      action: 'health_check_start',
      label: this.poolName
    })

    let healthyCount = 0
    let unhealthyCount = 0

    for (const connection of this.connections.values()) {
      if (!connection.isAvailable) continue // Skip connections in use
      
      try {
        const isHealthy = await this.validateConnection(connection.instance)
        connection.healthy = isHealthy
        connection.retryCount = isHealthy ? 0 : connection.retryCount + 1
        
        if (isHealthy) {
          healthyCount++
        } else {
          unhealthyCount++
          // Destroy unhealthy connections that exceed retry limit
          if (connection.retryCount >= this.config.maxRetries) {
            await this.destroyConnection(connection)
          }
        }
      } catch (error) {
        connection.healthy = false
        connection.retryCount++
        unhealthyCount++
        
        if (connection.retryCount >= this.config.maxRetries) {
          await this.destroyConnection(connection)
        }
      }
    }

    telemetry.trackEvent({
      type: 'system_event',
      category: 'connection_pool',
      action: 'health_check_complete',
      label: this.poolName,
      metadata: { healthyCount, unhealthyCount }
    })
  }

  /**
   * Clean up idle connections
   */
  private async cleanupIdleConnections(): Promise<void> {
    const now = Date.now()
    const connectionsToDestroy: Connection<T>[] = []

    for (const connection of this.connections.values()) {
      const idleTime = now - connection.lastUsed
      
      if (connection.isAvailable && 
          idleTime > this.config.idleTimeoutMs && 
          this.connections.size > this.config.minConnections) {
        connectionsToDestroy.push(connection)
      }
    }

    for (const connection of connectionsToDestroy) {
      await this.destroyConnection(connection)
    }

    if (connectionsToDestroy.length > 0) {
      telemetry.trackEvent({
        type: 'system_event',
        category: 'connection_pool',
        action: 'cleanup_idle_connections',
        label: this.poolName,
        value: connectionsToDestroy.length
      })
    }
  }

  /**
   * Track connection acquire time for performance metrics
   */
  private trackAcquireTime(time: number): void {
    this.acquireTimes.push(time)
    if (this.acquireTimes.length > 1000) {
      this.acquireTimes = this.acquireTimes.slice(-500) // Keep last 500 measurements
    }
    
    this.stats.averageAcquireTime = this.acquireTimes.reduce((a, b) => a + b, 0) / this.acquireTimes.length
  }

  /**
   * Update pool statistics
   */
  private updateStats(): void {
    this.stats.totalConnections = this.connections.size
    this.stats.availableConnections = Array.from(this.connections.values())
      .filter(conn => conn.isAvailable && conn.healthy).length
    this.stats.activeConnections = Array.from(this.connections.values())
      .filter(conn => !conn.isAvailable).length
  }

  /**
   * Setup event handlers
   */
  private setupEventHandlers(): void {
    this.on('error', (error) => {
      console.error(`[ConnectionPool:${this.poolName}] Pool error:`, error)
      telemetry.trackEvent({
        type: 'error',
        category: 'connection_pool',
        action: 'pool_error',
        label: this.poolName,
        metadata: { error: error.message }
      })
    })
  }
}
