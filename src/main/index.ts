// src/main/index.ts - SECURE MAIN PROCESS with Phase 3 production systems

console.log('[DEBUG] Starting main process')

// ULTRA-CRITICAL: Activate EPIPE shield FIRST - before ANY other imports
import { activateEPIPEShield } from './epipe-shield'
activateEPIPEShield()

// CRITICAL: Install EPIPE protection FIRST, before any other code
import { installMainLogger } from './log'
// Install immediately, before any console.log calls can happen
installMainLogger()

// NOW safe to import modules that use logging
import * as electron from 'electron'
console.log('[DEBUG] After electron import, electron.app is:', typeof electron.app)
import { BrowserWindow, ipcMain, shell } from 'electron'
import { join } from 'path'
// Import with error handling for compatibility issues
let electronApp, is;
try {
  const utils = require('@electron-toolkit/utils');
  electronApp = utils.electronApp;
  is = utils.is;
} catch (error) {
  console.warn('Failed to import @electron-toolkit/utils:', error);
  // Fallback implementations
  electronApp = {
    setAppUserModelId: () => {},
    optimizer: {
      watchWindowShortcuts: () => {}
    }
  };
  is = {
    dev: process.env.NODE_ENV !== 'production'
  };
}
import { 
  validateSecurityConfig, 
  getSecurityConfig, 
  applySecurityHeaders 
} from './security'
import { handlerRegistry } from './handlers'
import { systemManager } from './core/system-manager'
import { registerChromaHandlers } from './ipc/chromaHandlers'
import { log } from './utils/safeLogger'

// Additional EPIPE protection - catch any that slip through
process.on('uncaughtException', (err: any) => {
  console.log('[DEBUG] uncaughtException handler called')
  console.log('[DEBUG] Error details:', err)
  console.log('[DEBUG] Error stack:', err.stack)
  
  if (err && err.code === 'EPIPE') {
    // Silently ignore EPIPE errors - they're harmless in Electron
    console.log('[DEBUG] EPIPE error ignored')
    return
  }
  
  // For other errors, try to log safely and exit
  try {
    console.error('Uncaught exception:', err)
  } catch (logError) {
    console.log('[DEBUG] Error logging failed:', logError)
    // If console fails, write directly to stderr as last resort
    try {
      process.stderr.write(`\nUncaught exception: ${err}\n`)
    } catch (writeError) {
      console.log('[DEBUG] Error writing to stderr failed:', writeError)
    }
  }
  
  process.exit(1)
})

/**
 * SECURE MAIN PROCESS WITH PHASE 3 PRODUCTION SYSTEMS
 * - Sandbox enabled
 * - CSP headers  
 * - Validated security configuration
 * - Secure preload script
 * - Typed IPC handler registry with streaming support
 * - Production-grade telemetry and monitoring
 * - Connection pooling for services
 * - Advanced RAG and plugin systems
 * - Workflow automation engine
 */

// Validate security on startup
validateSecurityConfig()

let mainWindow: BrowserWindow | null = null

/**
 * Create the main application window with security hardening and Phase 3 systems
 */
async function createWindow(): Promise<BrowserWindow> {
  console.log('[DEBUG] createWindow() called')
  
  // PREVENT MULTIPLE WINDOWS: Return existing window if it exists
  if (mainWindow && !mainWindow.isDestroyed()) {
    console.log('[DEBUG] Window already exists, returning existing window')
    return mainWindow
  }
  
  const securityConfig = getSecurityConfig()
  const isDev = !electron.app.isPackaged

  log.info('Component', '✅ Security configuration validated')
  log.info('Component', '🚀 Starting Puffin AI Assistant with Phase 3 systems...')

  // Initialize Phase 3 production systems FIRST
  log.info('Component', '🔧 Initializing Phase 3 production systems...')
  console.log('[DEBUG] About to call systemManager.initialize()')
  try {
    await systemManager.initialize({
      telemetry: { enabled: true, flushInterval: 30000 },
      servicePools: {
        enableChroma: true,
        enableOllama: true
      },
      advancedRAG: {
        maxResults: 20,
        enableHybridSearch: true,
        enableReranking: true
      },
      plugins: { enabled: true, autoload: true },
      workflows: { enabled: true, maxConcurrentExecutions: 10 }
    })
    
    console.log('[DEBUG] systemManager.initialize() completed successfully')
    
    const systemHealth = await systemManager.getSystemHealth()
    log.info('🏥 System health:', '🏥 System health:', systemHealth.overall)
    
    if (systemHealth.overall === 'error') {
      log.warn('Component', '⚠️ Some systems failed to initialize, but continuing...')
    }
  } catch (error) {
    log.error('❌ Phase 3 system initialization failed:', '❌ Phase 3 system initialization failed:', error)
    // Continue without Phase 3 systems for now
  }

  log.info('Component', '📡 Registering complete IPC handlers...')

  // Register all typed IPC handlers AFTER Phase 3 systems
  try {
    // Ensure Electron is ready before registering handlers
    if (!electron.app.isReady()) {
      log.warn('Component', '⚠️ Electron not ready, waiting before handler registration')
      await new Promise((resolve) => {
        if (electron.app.isReady()) {
          resolve(true)
        } else {
          electron.app.once('ready', resolve)
        }
      })
    }
    
    await handlerRegistry.registerAllHandlers()
    const stats = handlerRegistry.getStats()
    log.info('Component', '✅ Complete IPC handlers registered successfully')
    log.info('Component', `📊 Handler Stats: ${stats.totalHandlers} handlers across ${stats.domains.length} domains`)
  } catch (error) {
    log.error('❌ Failed to register IPC handlers:', '❌ Failed to register IPC handlers:', error)
    throw error
  }

  log.info('🔧 Preload path:', '🔧 Preload path:', securityConfig.preload)
  log.info('🔧 Preload exists:', '🔧 Preload exists:', require('fs').existsSync(securityConfig.preload))
  log.info('🔧 __dirname:', '🔧 __dirname:', __dirname)

  log.info('🔧 Creating window with security config:', '🔧 Creating window with security config:', {
    sandbox: securityConfig.sandbox,
    contextIsolation: securityConfig.contextIsolation,
    nodeIntegration: securityConfig.nodeIntegration,
    webSecurity: securityConfig.webSecurity,
    allowRunningInsecureContent: securityConfig.allowRunningInsecureContent,
    experimentalFeatures: securityConfig.experimentalFeatures,
    disableBlinkFeatures: securityConfig.disableBlinkFeatures,
    preload: securityConfig.preload
  })

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: securityConfig
  })

  log.info('🔧 Preload path:', '🔧 Preload path:', securityConfig.preload)

  // Apply security headers
  applySecurityHeaders(mainWindow)
  log.info('Component', '✅ Security headers applied')
  log.info('✅ Sandbox enabled:', '✅ Sandbox enabled:', securityConfig.sandbox)

  // Set window reference in handler registry for streaming support
  handlerRegistry.setMainWindow(mainWindow)
  log.info('Component', '✅ Window reference set in handler registry')

  // Register Chroma IPC handlers
  registerChromaHandlers(mainWindow)
  log.info('Component', '✅ Chroma IPC handlers registered')

  // Load the app
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // Handle window closed
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // Handle external links
  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Phase 3: Setup system monitoring in renderer
  mainWindow.webContents.once('did-finish-load', async () => {
    try {
      const systemMetrics = await systemManager.getSystemMetrics()
      mainWindow?.webContents.send('system:metrics', systemMetrics)
    } catch (error) {
      log.warn('Failed to send initial system metrics:', 'Failed to send initial system metrics:', error)
    }
  })

  log.info('Component', '✅ Application initialized successfully with Phase 3 systems')
  return mainWindow
}

// This method will be called when Electron has finished initialization
console.log('[DEBUG] About to call app.whenReady()')
try {
  // Check if app is available before calling whenReady
  if (typeof electron.app === 'undefined') {
    console.error('[DEBUG] electron.app is undefined, cannot call whenReady')
    throw new Error('Electron app is not available')
  }
  
  electron.app.whenReady().then(async () => {
  console.log('[DEBUG] app.whenReady() called')
  
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')
  
  console.log('[DEBUG] electronApp.setAppUserModelId called')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  electron.app.on('browser-window-created', (_, window) => {
    if (electronApp.optimizer?.watchWindowShortcuts) {
      electronApp.optimizer.watchWindowShortcuts(window)
    }
  })

  console.log('[DEBUG] About to call createWindow()')
  try {
    await createWindow()
    console.log('[DEBUG] createWindow() completed successfully')
  } catch (error) {
    console.log('[DEBUG] createWindow() failed with error:', error)
    log.error('❌ Failed to create window:', '❌ Failed to create window:', error)
    electron.app.quit()
  }
  
  electron.app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

} catch (error) {
  console.error('[DEBUG] Error in app.whenReady():', error)
  // Handle the error appropriately, maybe show an error dialog or exit
  process.exit(1)
}
// Quit when all windows are closed, except on macOS
electron.app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') electron.app.quit()
})

// Additional macOS specific behavior
electron.app.on('before-quit', async () => {
  try {
    console.info('[shutdown] app closing')
  } catch {}
  
  try {
    if (systemManager.isInitialized()) {
      log.info('Component', '🛑 Shutting down Phase 3 systems...')
      await systemManager.shutdown()
    }
  } catch (error) {
    log.error('❌ Error during Phase 3 system shutdown:', '❌ Error during Phase 3 system shutdown:', error)
  }
})
