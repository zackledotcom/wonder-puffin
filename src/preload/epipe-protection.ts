// EPIPE protection for preload script
// Must be imported and activated FIRST in preload

let isProtectionActive = false

export function activatePreloadEPIPEProtection() {
  if (isProtectionActive) return
  isProtectionActive = true

  // Store original console methods
  const originalConsole = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error,
    debug: console.debug
  }

  function safeConsoleCall(method: keyof typeof originalConsole, ...args: any[]) {
    try {
      const originalFn = originalConsole[method]
      if (typeof originalFn === 'function') {
        originalFn.apply(console, args)
      }
    } catch (error: any) {
      // Silently ignore EPIPE errors
      if (error?.code === 'EPIPE') return
      
      // For other errors, fail silently to prevent cascading issues
    }
  }

  // Replace all console methods with safe versions
  console.log = (...args: any[]) => safeConsoleCall('log', ...args)
  console.info = (...args: any[]) => safeConsoleCall('info', ...args)
  console.warn = (...args: any[]) => safeConsoleCall('warn', ...args)
  console.error = (...args: any[]) => safeConsoleCall('error', ...args)
  console.debug = (...args: any[]) => safeConsoleCall('debug', ...args)

  // Also protect process.stdout/stderr if available in preload context
  if (typeof process !== 'undefined') {
    if (process.stdout?.write) {
      const originalStdoutWrite = process.stdout.write.bind(process.stdout)
      process.stdout.write = function(chunk: any, encoding?: any, callback?: any) {
        try {
          return originalStdoutWrite(chunk, encoding, callback)
        } catch (error: any) {
          if (error?.code === 'EPIPE') {
            if (typeof callback === 'function') callback()
            return true
          }
          throw error
        }
      }
    }

    if (process.stderr?.write) {
      const originalStderrWrite = process.stderr.write.bind(process.stderr)
      process.stderr.write = function(chunk: any, encoding?: any, callback?: any) {
        try {
          return originalStderrWrite(chunk, encoding, callback)
        } catch (error: any) {
          if (error?.code === 'EPIPE') {
            if (typeof callback === 'function') callback()
            return true
          }
          throw error
        }
      }
    }
  }
}
