// src/main/utils/secure-http.ts - Secure HTTP utilities with timeouts
import { setTimeout } from 'timers'
import fetch, { RequestInit } from 'node-fetch'

export interface SecureHttpOptions {
  timeout?: number
  retries?: number
  retryDelay?: number
  allowedHosts?: string[]
}

export interface SecureHttpResponse<T = any> {
  success: boolean
  data?: T
  error?: string
  status?: number
}

/**
 * Secure HTTP client with AbortController, timeouts, and host validation
 */
export class SecureHttp {
  private static readonly DEFAULT_TIMEOUT = 30000 // 30 seconds
  private static readonly DEFAULT_RETRIES = 2
  private static readonly DEFAULT_RETRY_DELAY = 1000 // 1 second
  
  private static readonly ALLOWED_HOSTS = [
    '127.0.0.1',
    'localhost'
  ]

  /**
   * Validate that the URL is allowed
   */
  private static validateUrl(url: string, allowedHosts?: string[]): boolean {
    try {
      const parsedUrl = new URL(url)
      const hosts = allowedHosts || this.ALLOWED_HOSTS
      return hosts.includes(parsedUrl.hostname)
    } catch {
      return false
    }
  }

  /**
   * Make a secure HTTP request with timeout and retry logic
   */
  static async request<T = any>(
    url: string, 
    options: RequestInit & SecureHttpOptions = {}
  ): Promise<SecureHttpResponse<T>> {
    const {
      timeout = this.DEFAULT_TIMEOUT,
      retries = this.DEFAULT_RETRIES,
      retryDelay = this.DEFAULT_RETRY_DELAY,
      allowedHosts,
      ...fetchOptions
    } = options

    // Validate URL
    if (!this.validateUrl(url, allowedHosts)) {
      return {
        success: false,
        error: `Blocked request to unauthorized host: ${url}`
      }
    }

    let lastError: Error | null = null
    
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), timeout)
      
      try {
        const fetch = (await import('node-fetch')).default
        
        const init: RequestInit = { ...fetchOptions } as any;
        if (init.body instanceof ArrayBuffer) {
          init.body = Buffer.from(init.body);
        }

        const response = await fetch(url, {
          ...init,
          signal: controller.signal
        })
        
        clearTimeout(timeoutId)
        
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`)
        }
        
        const data = await response.json() as T
        
        return {
          success: true,
          data,
          status: response.status
        }
        
      } catch (error) {
        clearTimeout(timeoutId)
        lastError = error instanceof Error ? error : new Error('Unknown error')
        
        // Don't retry on abort (timeout) or on last attempt
        if (controller.signal.aborted || attempt === retries) {
          break
        }
        
        // Wait before retry
        if (attempt < retries) {
          await new Promise(resolve => setTimeout(resolve, retryDelay))
        }
      }
    }
    
    return {
      success: false,
      error: lastError?.message || 'Request failed'
    }
  }

  /**
   * Convenience method for GET requests
   */
  static async get<T = any>(url: string, options: SecureHttpOptions = {}): Promise<SecureHttpResponse<T>> {
    return this.request<T>(url, { ...options, method: 'GET' })
  }

  /**
   * Convenience method for POST requests
   */
  static async post<T = any>(
    url: string, 
    body: any, 
    options: SecureHttpOptions = {}
  ): Promise<SecureHttpResponse<T>> {
    return this.request<T>(url, {
      ...options,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(options as any)?.headers
      },
      body: JSON.stringify(body)
    })
  }
}
