// src/main/core/pluginWorker.js - Secure plugin execution worker
const { parentPort, workerData } = require('worker_threads')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

// Worker state
let pluginModule = null
let pluginManifest = null
let securityConfig = null

// Plugin API implementation
const pluginAPI = {
  log: (level, message) => {
    console.log(`[Plugin:${pluginManifest?.id}] [${level.toUpperCase()}] ${message}`)
  },
  
  storage: {
    data: new Map(),
    
    async get(key) {
      return this.data.get(key)
    },
    
    async set(key, value) {
      // Check storage limits
      const currentSize = JSON.stringify(Array.from(this.data.entries())).length
      const newSize = JSON.stringify([key, value]).length
      
      if (currentSize + newSize > (securityConfig?.maxStorageSize || 10 * 1024 * 1024)) {
        throw new Error('Storage quota exceeded')
      }
      
      this.data.set(key, value)
    },
    
    async delete(key) {
      return this.data.delete(key)
    }
  },
  
  events: {
    listeners: new Map(),
    
    emit(event, data) {
      const listeners = this.listeners.get(event) || []
      listeners.forEach(callback => {
        try {
          callback(data)
        } catch (error) {
          console.error(`[Plugin:${pluginManifest?.id}] Event listener error:`, error)
        }
      })
    },
    
    on(event, callback) {
      if (typeof callback !== 'function') {
        throw new Error('Event callback must be a function')
      }
      
      if (!this.listeners.has(event)) {
        this.listeners.set(event, [])
      }
      this.listeners.get(event).push(callback)
    }
  },
  
  http: {
    async request(options) {
      // Security check: validate allowed domains
      if (securityConfig?.allowedDomains) {
        const url = new URL(options.url)
        const isAllowed = securityConfig.allowedDomains.some(domain => 
          url.hostname === domain || url.hostname.endsWith('.' + domain)
        )
        
        if (!isAllowed) {
          throw new Error(`HTTP request to ${url.hostname} not allowed`)
        }
      }
      
      // Rate limiting check
      if (securityConfig?.rateLimits) {
        // Simple rate limiting implementation
        // In production, this would be more sophisticated
        const now = Date.now()
        const window = securityConfig.rateLimits.period || 3600000 // 1 hour
        const limit = securityConfig.rateLimits.requests || 100
        
        // This is a simplified implementation
        // Real implementation would track requests over time
      }
      
      // Size limit check
      if (options.data && securityConfig?.maxRequestSize) {
        const dataSize = JSON.stringify(options.data).length
        if (dataSize > securityConfig.maxRequestSize) {
          throw new Error('Request size exceeds limit')
        }
      }
      
      // Make the request (using a simplified implementation)
      const axios = require('axios')
      return await axios(options)
    }
  },
  
  crypto: {
    hash(algorithm, data) {
      const validAlgorithms = ['sha256', 'sha512', 'md5']
      if (!validAlgorithms.includes(algorithm)) {
        throw new Error(`Hash algorithm ${algorithm} not allowed`)
      }
      
      return crypto.createHash(algorithm).update(data).digest('hex')
    }
  }
}

// Message handler for plugin execution
parentPort.on('message', async (context) => {
  try {
    const { method, params, requestId } = context
    
    if (!pluginModule) {
      throw new Error('Plugin not loaded')
    }
    
    // Check if method exists
    if (typeof pluginModule[method] !== 'function') {
      throw new Error(`Method ${method} not found in plugin`)
    }
    
    // Execute the plugin method with API context
    const startTime = Date.now()
    const result = await pluginModule[method](params, pluginAPI)
    const executionTime = Date.now() - startTime
    
    // Send successful result back
    parentPort.postMessage({
      requestId,
      success: true,
      data: result,
      executionTime
    })
    
  } catch (error) {
    // Send error back
    parentPort.postMessage({
      requestId: context.requestId,
      success: false,
      error: error.message,
      stack: error.stack
    })
  }
})

// Initialize plugin on worker startup
async function initializePlugin() {
  try {
    const { pluginPath, manifest, security } = workerData
    
    pluginManifest = manifest
    securityConfig = security
    
    // Security: Validate plugin path is within allowed directory
    const allowedDir = path.resolve(process.cwd(), 'plugins')
    const resolvedPath = path.resolve(pluginPath)
    
    if (!resolvedPath.startsWith(allowedDir)) {
      throw new Error('Plugin path not allowed')
    }
    
    // Load the plugin module
    if (fs.existsSync(pluginPath)) {
      // Clear require cache to ensure fresh load
      delete require.cache[require.resolve(pluginPath)]
      
      // Load the plugin
      pluginModule = require(pluginPath)
      
      // Validate plugin exports
      if (typeof pluginModule !== 'object') {
        throw new Error('Plugin must export an object')
      }
      
      // Call plugin initialization if available
      if (typeof pluginModule.initialize === 'function') {
        await pluginModule.initialize(pluginAPI)
      }
      
      console.log(`[PluginWorker] Plugin ${manifest.id} loaded successfully`)
      
    } else {
      throw new Error(`Plugin file not found: ${pluginPath}`)
    }
    
  } catch (error) {
    console.error('[PluginWorker] Plugin initialization failed:', error)
    
    // Send initialization error to parent
    parentPort.postMessage({
      type: 'initialization-error',
      error: error.message
    })
    
    // Exit worker on initialization failure
    process.exit(1)
  }
}

// Handle worker errors
process.on('uncaughtException', (error) => {
  console.error('[PluginWorker] Uncaught exception:', error)
  
  parentPort.postMessage({
    type: 'worker-error',
    error: error.message
  })
  
  process.exit(1)
})

process.on('unhandledRejection', (reason, promise) => {
  console.error('[PluginWorker] Unhandled rejection at:', promise, 'reason:', reason)
  
  parentPort.postMessage({
    type: 'worker-error',
    error: reason?.message || 'Unhandled promise rejection'
  })
  
  process.exit(1)
})

// Resource monitoring (memory usage)
setInterval(() => {
  const memUsage = process.memoryUsage()
  const maxMemory = securityConfig?.resourceLimits?.memory || 50 * 1024 * 1024 // 50MB default
  
  if (memUsage.heapUsed > maxMemory) {
    console.warn(`[PluginWorker] Memory usage (${Math.round(memUsage.heapUsed / 1024 / 1024)}MB) exceeds limit (${Math.round(maxMemory / 1024 / 1024)}MB)`)
    
    parentPort.postMessage({
      type: 'resource-warning',
      resource: 'memory',
      usage: memUsage.heapUsed,
      limit: maxMemory
    })
  }
}, 10000) // Check every 10 seconds

// Initialize the plugin
initializePlugin()
