/**
 * Electron Security Configuration - Phase 4 Hardened
 * Maximum security settings for production deployment
 */

export const ELECTRON_SECURITY_CONFIG = {
  // Main window security
  windowDefaults: {
    width: 1200,
    height: 800,
    webPreferences: {
      // Context isolation - REQUIRED
      contextIsolation: true,
      
      // Node integration - DISABLED in renderer
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      
      // Sandbox mode - ENABLED
      sandbox: true,
      
      // Web security - ENABLED
      webSecurity: true,
      
      // Disable dangerous features
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      
      // Preload script - REQUIRED path
      preload: '', // Set dynamically in main process
      
      // Additional security
      enableRemoteModule: false,
      safeDialogs: true,
      safeDialogsMessage: 'This dialog was triggered by a script on this page',
      disableBlinkFeatures: 'Auxclick',
      
      // Content Security Policy
      additionalArguments: [
        '--disable-web-security=false',
        '--disable-features=VizDisplayCompositor'
      ]
    }
  },

  // CSP Configuration
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'"], // Required for React dev
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", "data:", "https:"],
    connectSrc: ["'self'", "http://127.0.0.1:11434", "http://127.0.0.1:8000"], // Ollama + ChromaDB
    fontSrc: ["'self'"],
    objectSrc: ["'none'"],
    mediaSrc: ["'self'"],
    childSrc: ["'none'"],
    frameSrc: ["'none'"],
    workerSrc: ["'self'"],
    manifestSrc: ["'self'"],
    baseUri: ["'self'"],
    formAction: ["'self'"]
  },

  // Protocol restrictions
  allowedProtocols: ['http:', 'https:', 'file:'],
  
  // Navigation restrictions
  allowedHosts: [
    '127.0.0.1',
    'localhost'
  ],

  // External navigation policy
  externalNavigationPolicy: 'block-all'
}

// Security validation
export function validateSecurityConfig(): boolean {
  const config = ELECTRON_SECURITY_CONFIG.windowDefaults.webPreferences
  
  // Critical security checks
  const securityChecks = [
    config.contextIsolation === true,
    config.nodeIntegration === false,
    config.sandbox === true,
    config.webSecurity === true,
    config.allowRunningInsecureContent === false,
    config.enableRemoteModule === false
  ]

  return securityChecks.every(check => check === true)
}

// CSP header generation
export function generateCSPHeader(): string {
  const csp = ELECTRON_SECURITY_CONFIG.contentSecurityPolicy
  const policies = Object.entries(csp).map(([directive, sources]) => {
    const sourceList = Array.isArray(sources) ? sources.join(' ') : sources
    return `${directive.replace(/([A-Z])/g, '-$1').toLowerCase()} ${sourceList}`
  })
  
  return policies.join('; ')
}

export default ELECTRON_SECURITY_CONFIG