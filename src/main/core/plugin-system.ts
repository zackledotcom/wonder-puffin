// src/main/core/plugin-system.ts - Extensible and secure plugin architecture
import { EventEmitter } from 'events'
import { join } from 'path'
import { promises as fs } from 'fs'
import { app } from 'electron'
import { Worker } from 'worker_threads'
import { telemetry } from './telemetry'
import { createHash } from 'crypto'

interface PluginManifest {
  id: string
  name: string
  version: string
  description: string
  author: string
  license: string
  main: string
  permissions: string[]
  dependencies?: Record<string, string>
  engines: {
    puffin: string
  }
  categories: string[]
  keywords: string[]
  repository?: string
  homepage?: string
}

interface PluginInstance {
  manifest: PluginManifest
  worker?: Worker
  isEnabled: boolean
  isLoaded: boolean
  loadedAt?: number
  config: Record<string, any>
  stats: {
    executions: number
    errors: number
    lastExecution?: number
    averageExecutionTime: number
  }
  security: {
    sandboxed: boolean
    permissionsGranted: string[]
    resourceLimits: {
      memory: number
      cpu: number
    }
  }
}

interface PluginExecutionContext {
  pluginId: string
  method: string
  params: any
  timestamp: number
  requestId: string
}

interface PluginAPI {
  // Core APIs available to plugins
  log: (level: 'info' | 'warn' | 'error', message: string) => void
  storage: {
    get: (key: string) => Promise<any>
    set: (key: string, value: any) => Promise<void>
    delete: (key: string) => Promise<void>
  }
  events: {
    emit: (event: string, data: any) => void
    on: (event: string, callback: (data: any) => void) => void
  }
  http: {
    request: (options: any) => Promise<any>
  }
  crypto: {
    hash: (algorithm: string, data: string) => string
  }
}

export class PluginSystem extends EventEmitter {
  private pluginsDir: string
  private registryFile: string
  private plugins: Map<string, PluginInstance> = new Map()
  private securityPolicies: Map<string, any> = new Map()
  private initialized: boolean = false

  constructor() {
    super()
    // Initialize pluginsDir with fallback if app is not available yet
    try {
      this.pluginsDir = join(app.getPath('userData'), 'plugins')
    } catch (error) {
      // Fallback to a default location if app is not initialized
      this.pluginsDir = join(process.cwd(), 'plugins')
    }
    this.registryFile = join(this.pluginsDir, 'registry.json')
    this.setupSecurityPolicies()
  }

  /**
   * Initialize the plugin system
   */
  async initialize(): Promise<void> {
    if (this.initialized) return

    console.log('[PluginSystem] Initializing plugin system...')
    
    try {
      await this.ensureDirectories()
      await this.loadRegistry()
      await this.loadInstalledPlugins()
      
      this.initialized = true
      
      telemetry.trackEvent({
        type: 'system_event',
        category: 'plugin_system',
        action: 'initialize_success',
        value: this.plugins.size
      })
      
      console.log(`[PluginSystem] ✅ Initialized with ${this.plugins.size} plugins`)
    } catch (error) {
      console.error('[PluginSystem] ❌ Initialization failed:', error)
      
      telemetry.trackEvent({
        type: 'error',
        category: 'plugin_system',
        action: 'initialize_failed',
        metadata: { error: (error as Error).message }
      })
      
      throw error
    }
  }

  /**
   * Install a plugin from a package
   */
  async installPlugin(packagePath: string): Promise<PluginInstance> {
    console.log(`[PluginSystem] Installing plugin from ${packagePath}`)
    
    try {
      // Extract and validate manifest
      const manifest = await this.extractManifest(packagePath)
      await this.validateManifest(manifest)
      
      // Check for conflicts
      if (this.plugins.has(manifest.id)) {
        throw new Error(`Plugin ${manifest.id} is already installed`)
      }
      
      // Create plugin directory
      const pluginDir = join(this.pluginsDir, manifest.id)
      await fs.mkdir(pluginDir, { recursive: true })
      
      // Extract plugin files
      await this.extractPlugin(packagePath, pluginDir)
      
      // Create plugin instance
      const plugin: PluginInstance = {
        manifest,
        isEnabled: false,
        isLoaded: false,
        config: {},
        stats: {
          executions: 0,
          errors: 0,
          averageExecutionTime: 0
        },
        security: {
          sandboxed: true,
          permissionsGranted: [],
          resourceLimits: {
            memory: 50 * 1024 * 1024, // 50MB
            cpu: 10 // 10% CPU
          }
        }
      }
      
      this.plugins.set(manifest.id, plugin)
      await this.saveRegistry()
      
      telemetry.trackEvent({
        type: 'operation',
        category: 'plugin_system',
        action: 'plugin_installed',
        label: manifest.id,
        metadata: { manifest }
      })
      
      console.log(`[PluginSystem] ✅ Plugin ${manifest.id} installed successfully`)
      this.emit('plugin-installed', plugin)
      
      return plugin
    } catch (error) {
      console.error(`[PluginSystem] ❌ Failed to install plugin:`, error)
      
      telemetry.trackEvent({
        type: 'error',
        category: 'plugin_system',
        action: 'plugin_install_failed',
        metadata: { error: (error as Error).message }
      })
      
      throw error
    }
  }

  /**
   * Enable a plugin
   */
  async enablePlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId)
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`)
    }

    if (plugin.isEnabled) {
      console.log(`[PluginSystem] Plugin ${pluginId} is already enabled`)
      return
    }

    try {
      console.log(`[PluginSystem] Enabling plugin ${pluginId}`)
      
      // Load the plugin if not already loaded
      if (!plugin.isLoaded) {
        await this.loadPlugin(plugin)
      }
      
      plugin.isEnabled = true
      await this.saveRegistry()
      
      telemetry.trackEvent({
        type: 'operation',
        category: 'plugin_system',
        action: 'plugin_enabled',
        label: pluginId
      })
      
      console.log(`[PluginSystem] ✅ Plugin ${pluginId} enabled`)
      this.emit('plugin-enabled', plugin)
    } catch (error) {
      console.error(`[PluginSystem] ❌ Failed to enable plugin ${pluginId}:`, error)
      
      telemetry.trackEvent({
        type: 'error',
        category: 'plugin_system',
        action: 'plugin_enable_failed',
        label: pluginId,
        metadata: { error: (error as Error).message }
      })
      
      throw error
    }
  }

  /**
   * Disable a plugin
   */
  async disablePlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId)
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`)
    }

    if (!plugin.isEnabled) {
      console.log(`[PluginSystem] Plugin ${pluginId} is already disabled`)
      return
    }

    try {
      console.log(`[PluginSystem] Disabling plugin ${pluginId}`)
      
      plugin.isEnabled = false
      
      // Terminate worker if running
      if (plugin.worker) {
        await plugin.worker.terminate()
        plugin.worker = undefined
        plugin.isLoaded = false
      }
      
      await this.saveRegistry()
      
      telemetry.trackEvent({
        type: 'operation',
        category: 'plugin_system',
        action: 'plugin_disabled',
        label: pluginId
      })
      
      console.log(`[PluginSystem] ✅ Plugin ${pluginId} disabled`)
      this.emit('plugin-disabled', plugin)
    } catch (error) {
      console.error(`[PluginSystem] ❌ Failed to disable plugin ${pluginId}:`, error)
      throw error
    }
  }

  /**
   * Execute a plugin method
   */
  async executePlugin(
    pluginId: string,
    method: string,
    params: any = {}
  ): Promise<any> {
    const plugin = this.plugins.get(pluginId)
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`)
    }

    if (!plugin.isEnabled) {
      throw new Error(`Plugin ${pluginId} is not enabled`)
    }

    const context: PluginExecutionContext = {
      pluginId,
      method,
      params,
      timestamp: Date.now(),
      requestId: this.generateRequestId()
    }

    const startTime = Date.now()
    
    try {
      console.log(`[PluginSystem] Executing ${pluginId}.${method}`)
      
      // Ensure plugin is loaded
      if (!plugin.isLoaded || !plugin.worker) {
        await this.loadPlugin(plugin)
      }

      // Execute in worker thread
      const result = await this.executeInWorker(plugin, context)
      
      const executionTime = Date.now() - startTime
      
      // Update stats
      plugin.stats.executions++
      plugin.stats.lastExecution = Date.now()
      plugin.stats.averageExecutionTime = 
        (plugin.stats.averageExecutionTime * (plugin.stats.executions - 1) + executionTime) / 
        plugin.stats.executions
      
      telemetry.trackEvent({
        type: 'performance',
        category: 'plugin_system',
        action: 'plugin_execution',
        label: `${pluginId}.${method}`,
        value: executionTime,
        metadata: { context, resultSize: JSON.stringify(result).length }
      })
      
      console.log(`[PluginSystem] ✅ Plugin execution completed in ${executionTime}ms`)
      return result
    } catch (error) {
      const executionTime = Date.now() - startTime
      plugin.stats.errors++
      
      console.error(`[PluginSystem] ❌ Plugin execution failed:`, error)
      
      telemetry.trackEvent({
        type: 'error',
        category: 'plugin_system',
        action: 'plugin_execution_failed',
        label: `${pluginId}.${method}`,
        metadata: { 
          context, 
          error: (error as Error).message,
          executionTime
        }
      })
      
      throw error
    }
  }

  /**
   * Get all installed plugins
   */
  getInstalledPlugins(): PluginInstance[] {
    return Array.from(this.plugins.values())
  }

  /**
   * Get plugin by ID
   */
  getPlugin(pluginId: string): PluginInstance | undefined {
    return this.plugins.get(pluginId)
  }

  /**
   * Uninstall a plugin
   */
  async uninstallPlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId)
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`)
    }

    try {
      console.log(`[PluginSystem] Uninstalling plugin ${pluginId}`)
      
      // Disable first
      if (plugin.isEnabled) {
        await this.disablePlugin(pluginId)
      }
      
      // Remove plugin directory
      const pluginDir = join(this.pluginsDir, pluginId)
      await fs.rm(pluginDir, { recursive: true, force: true })
      
      // Remove from registry
      this.plugins.delete(pluginId)
      await this.saveRegistry()
      
      telemetry.trackEvent({
        type: 'operation',
        category: 'plugin_system',
        action: 'plugin_uninstalled',
        label: pluginId
      })
      
      console.log(`[PluginSystem] ✅ Plugin ${pluginId} uninstalled`)
      this.emit('plugin-uninstalled', pluginId)
    } catch (error) {
      console.error(`[PluginSystem] ❌ Failed to uninstall plugin ${pluginId}:`, error)
      throw error
    }
  }

  /**
   * Update plugin configuration
   */
  async updatePluginConfig(pluginId: string, config: Record<string, any>): Promise<void> {
    const plugin = this.plugins.get(pluginId)
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`)
    }

    plugin.config = { ...plugin.config, ...config }
    await this.saveRegistry()
    
    telemetry.trackEvent({
      type: 'operation',
      category: 'plugin_system',
      action: 'plugin_config_updated',
      label: pluginId,
      metadata: { config }
    })
    
    this.emit('plugin-config-updated', plugin)
  }

  /**
   * Get system stats
   */
  getSystemStats(): any {
    const enabledPlugins = Array.from(this.plugins.values()).filter(p => p.isEnabled)
    const totalExecutions = Array.from(this.plugins.values())
      .reduce((sum, p) => sum + p.stats.executions, 0)
    
    return {
      totalPlugins: this.plugins.size,
      enabledPlugins: enabledPlugins.length,
      totalExecutions,
      averageExecutionTime: enabledPlugins.length > 0 
        ? enabledPlugins.reduce((sum, p) => sum + p.stats.averageExecutionTime, 0) / enabledPlugins.length
        : 0,
      memoryUsage: process.memoryUsage(),
      initialized: this.initialized
    }
  }

  // Private methods
  private async ensureDirectories(): Promise<void> {
    await fs.mkdir(this.pluginsDir, { recursive: true })
  }

  private async loadRegistry(): Promise<void> {
    try {
      const registryData = await fs.readFile(this.registryFile, 'utf8')
      const registry = JSON.parse(registryData)
      
      for (const [id, data] of Object.entries(registry.plugins || {})) {
        this.plugins.set(id, data as PluginInstance)
      }
    } catch (error) {
      // Registry doesn't exist yet, that's fine
      console.log('[PluginSystem] No existing registry found, starting fresh')
    }
  }

  private async saveRegistry(): Promise<void> {
    const registry = {
      version: '1.0.0',
      timestamp: Date.now(),
      plugins: Object.fromEntries(
        Array.from(this.plugins.entries()).map(([id, plugin]) => [
          id,
          {
            ...plugin,
            worker: undefined // Don't serialize worker
          }
        ])
      )
    }
    
    await fs.writeFile(this.registryFile, JSON.stringify(registry, null, 2))
  }

  private async loadInstalledPlugins(): Promise<void> {
    for (const [id, plugin] of this.plugins.entries()) {
      if (plugin.isEnabled) {
        try {
          await this.loadPlugin(plugin)
        } catch (error) {
          console.error(`[PluginSystem] Failed to load plugin ${id}:`, error)
          plugin.isEnabled = false
        }
      }
    }
  }

  private async loadPlugin(plugin: PluginInstance): Promise<void> {
    if (plugin.isLoaded && plugin.worker) return

    const pluginDir = join(this.pluginsDir, plugin.manifest.id)
    const mainFile = join(pluginDir, plugin.manifest.main)
    
    // Create worker thread with security constraints
    plugin.worker = new Worker(join(__dirname, 'pluginWorker.js'), {
      workerData: {
        pluginPath: mainFile,
        manifest: plugin.manifest,
        security: plugin.security
      }
    })
    
    plugin.worker.on('error', (error) => {
      console.error(`[PluginSystem] Worker error for ${plugin.manifest.id}:`, error)
      plugin.stats.errors++
    })
    
    plugin.isLoaded = true
    plugin.loadedAt = Date.now()
  }

  private async executeInWorker(plugin: PluginInstance, context: PluginExecutionContext): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!plugin.worker) {
        reject(new Error('Plugin worker not available'))
        return
      }

      const timeout = setTimeout(() => {
        reject(new Error('Plugin execution timeout'))
      }, 30000) // 30 second timeout

      plugin.worker.once('message', (result) => {
        clearTimeout(timeout)
        if (result.error) {
          reject(new Error(result.error))
        } else {
          resolve(result.data)
        }
      })

      plugin.worker.postMessage(context)
    })
  }

  private async extractManifest(packagePath: string): Promise<PluginManifest> {
    // Simplified manifest extraction - in real implementation, would extract from zip/tar
    const manifestPath = join(packagePath, 'manifest.json')
    const manifestData = await fs.readFile(manifestPath, 'utf8')
    return JSON.parse(manifestData)
  }

  private async validateManifest(manifest: PluginManifest): Promise<void> {
    const required = ['id', 'name', 'version', 'main', 'permissions']
    
    for (const field of required) {
      if (!manifest[field as keyof PluginManifest]) {
        throw new Error(`Missing required field: ${field}`)
      }
    }
    
    // Validate permissions
    const allowedPermissions = ['storage', 'network', 'filesystem', 'events']
    for (const permission of manifest.permissions) {
      if (!allowedPermissions.includes(permission)) {
        throw new Error(`Invalid permission: ${permission}`)
      }
    }
  }

  private async extractPlugin(packagePath: string, targetDir: string): Promise<void> {
    // Simplified extraction - in real implementation, would extract from archive
    const files = await fs.readdir(packagePath)
    
    for (const file of files) {
      const sourcePath = join(packagePath, file)
      const targetPath = join(targetDir, file)
      const stat = await fs.stat(sourcePath)
      
      if (stat.isDirectory()) {
        await fs.mkdir(targetPath, { recursive: true })
        await this.extractPlugin(sourcePath, targetPath)
      } else {
        await fs.copyFile(sourcePath, targetPath)
      }
    }
  }

  private setupSecurityPolicies(): void {
    // Define security policies for different permission levels
    this.securityPolicies.set('storage', {
      allowedOperations: ['get', 'set', 'delete'],
      maxStorageSize: 10 * 1024 * 1024 // 10MB
    })
    
    this.securityPolicies.set('network', {
      allowedDomains: ['api.openai.com', 'api.anthropic.com'],
      maxRequestSize: 1024 * 1024, // 1MB
      rateLimits: { requests: 100, period: 3600000 } // 100 req/hour
    })
  }

  private generateRequestId(): string {
    return createHash('sha256')
      .update(`${Date.now()}_${Math.random()}`)
      .digest('hex')
      .substring(0, 16)
  }

  /**
   * Shutdown the plugin system
   */
  async shutdown(): Promise<void> {
    console.log('[PluginSystem] Shutting down plugin system...')
    
    const shutdownPromises = Array.from(this.plugins.values())
      .filter(plugin => plugin.worker)
      .map(plugin => plugin.worker!.terminate())
    
    await Promise.all(shutdownPromises)
    await this.saveRegistry()
    
    this.plugins.clear()
    this.initialized = false
    
    console.log('[PluginSystem] ✅ Plugin system shut down')
  }
}

// Export singleton instance
export const pluginSystem = new PluginSystem()
