/**
 * Central Logger and Metrics System
 * Production-grade logging with structured output and performance tracking
 */

import { app } from 'electron'
import { join } from 'path'
import { promises as fs } from 'fs'
import { createHash } from 'crypto'

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  FATAL = 4
}

export interface LogEntry {
  timestamp: string
  level: LogLevel
  message: string
  service: string
  operation?: string
  userId?: string
  sessionId: string
  requestId?: string
  duration?: number
  metadata?: Record<string, any>
  error?: {
    name: string
    message: string
    stack?: string
    code?: string
  }
}

export interface MetricEntry {
  timestamp: string
  name: string
  value: number
  unit: 'ms' | 'bytes' | 'count' | 'percent'
  service: string
  operation?: string
  labels?: Record<string, string>
}

class CentralLogger {
  private sessionId: string
  private logLevel: LogLevel = LogLevel.INFO
  private logQueue: LogEntry[] = []
  private metricsQueue: MetricEntry[] = []
  private flushInterval: NodeJS.Timeout | null = null
  private isFlushingLogs = false
  private isFlushingMetrics = false
  
  // Performance tracking
  private operationTimers = new Map<string, number>()
  private metrics = new Map<string, number[]>()
  
  constructor() {
    this.sessionId = this.generateSessionId()
    this.setupPeriodicFlush()
    this.setupProcessHandlers()
  }

  private generateSessionId(): string {
    const timestamp = Date.now().toString()
    const random = Math.random().toString(36).substring(2)
    return createHash('md5').update(`${timestamp}-${random}`).digest('hex').substring(0, 12)
  }

  private setupPeriodicFlush(): void {
    this.flushInterval = setInterval(() => {
      this.flushLogs()
      this.flushMetrics()
    }, 5000) // Flush every 5 seconds
  }

  private setupProcessHandlers(): void {
    process.on('exit', () => {
      this.flushLogsSync()
      this.flushMetricsSync()
    })

    process.on('SIGINT', () => {
      this.flushLogsSync()
      this.flushMetricsSync()
      process.exit(0)
    })

    process.on('uncaughtException', (error) => {
      this.fatal('Uncaught exception', 'system', { error: this.serializeError(error) })
      this.flushLogsSync()
      process.exit(1)
    })

    process.on('unhandledRejection', (reason) => {
      this.error('Unhandled promise rejection', 'system', { reason })
      this.flushLogsSync()
    })
  }

  setLogLevel(level: LogLevel): void {
    this.logLevel = level
  }

  // Logging methods
  debug(message: string, service: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.DEBUG, message, service, metadata)
  }

  info(message: string, service: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.INFO, message, service, metadata)
  }

  warn(message: string, service: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.WARN, message, service, metadata)
  }

  error(message: string, service: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.ERROR, message, service, metadata)
  }

  fatal(message: string, service: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.FATAL, message, service, metadata)
  }

  // Operation tracking
  startOperation(operationId: string): void {
    this.operationTimers.set(operationId, performance.now())
  }

  endOperation(operationId: string, service: string, operation: string): number | null {
    const startTime = this.operationTimers.get(operationId)
    if (!startTime) return null

    const duration = performance.now() - startTime
    this.operationTimers.delete(operationId)
    
    // Log operation completion
    this.info(`Operation completed: ${operation}`, service, { 
      operationId, 
      duration: `${duration.toFixed(2)}ms` 
    })
    
    // Record metric
    this.recordMetric(`operation.${operation}.duration`, duration, 'ms', service, operation)
    
    return duration
  }

  // Metrics recording
  recordMetric(
    name: string, 
    value: number, 
    unit: MetricEntry['unit'],
    service: string,
    operation?: string,
    labels?: Record<string, string>
  ): void {
    const metric: MetricEntry = {
      timestamp: new Date().toISOString(),
      name,
      value,
      unit,
      service,
      operation,
      labels
    }

    this.metricsQueue.push(metric)

    // Track in memory for aggregation
    const key = `${service}.${name}`
    if (!this.metrics.has(key)) {
      this.metrics.set(key, [])
    }
    this.metrics.get(key)!.push(value)
  }

  // Get aggregated metrics
  getMetricsSummary(): Record<string, { count: number; avg: number; min: number; max: number }> {
    const summary: Record<string, { count: number; avg: number; min: number; max: number }> = {}
    
    for (const [key, values] of this.metrics.entries()) {
      if (values.length > 0) {
        summary[key] = {
          count: values.length,
          avg: values.reduce((sum, val) => sum + val, 0) / values.length,
          min: Math.min(...values),
          max: Math.max(...values)
        }
      }
    }
    
    return summary
  }

  private log(level: LogLevel, message: string, service: string, metadata?: Record<string, any>): void {
    if (level < this.logLevel) return

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      service,
      sessionId: this.sessionId,
      ...metadata
    }

    this.logQueue.push(entry)

    // Console output for development
    if (process.env.NODE_ENV === 'development') {
      const levelName = LogLevel[level]
      const coloredMessage = this.colorizeLog(level, message)
      console.log(`[${entry.timestamp}] ${levelName} [${service}] ${coloredMessage}`)
      if (metadata) {
        console.log('  Metadata:', metadata)
      }
    }
  }

  private colorizeLog(level: LogLevel, message: string): string {
    switch (level) {
      case LogLevel.DEBUG: return `\x1b[90m${message}\x1b[0m` // Gray
      case LogLevel.INFO: return `\x1b[36m${message}\x1b[0m`  // Cyan
      case LogLevel.WARN: return `\x1b[33m${message}\x1b[0m`  // Yellow
      case LogLevel.ERROR: return `\x1b[31m${message}\x1b[0m` // Red
      case LogLevel.FATAL: return `\x1b[35m${message}\x1b[0m` // Magenta
      default: return message
    }
  }

  private serializeError(error: Error): LogEntry['error'] {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
      code: (error as any).code
    }
  }
  private async flushLogs(): Promise<void> {
    if (this.isFlushingLogs || this.logQueue.length === 0) return

    this.isFlushingLogs = true
    const logsToFlush = [...this.logQueue]
    this.logQueue = []

    try {
      const logDir = join(app.getPath('userData'), 'logs')
      await fs.mkdir(logDir, { recursive: true })

      const today = new Date().toISOString().split('T')[0]
      const logFile = join(logDir, `app-${today}.log`)

      const logLines = logsToFlush.map(entry => JSON.stringify(entry)).join('\n') + '\n'
      await fs.appendFile(logFile, logLines, 'utf8')
    } catch (error) {
      console.error('Failed to flush logs:', error)
      // Put logs back in queue
      this.logQueue.unshift(...logsToFlush)
    } finally {
      this.isFlushingLogs = false
    }
  }

  private async flushMetrics(): Promise<void> {
    if (this.isFlushingMetrics || this.metricsQueue.length === 0) return

    this.isFlushingMetrics = true
    const metricsToFlush = [...this.metricsQueue]
    this.metricsQueue = []

    try {
      const logDir = join(app.getPath('userData'), 'logs')
      await fs.mkdir(logDir, { recursive: true })

      const today = new Date().toISOString().split('T')[0]
      const metricsFile = join(logDir, `metrics-${today}.json`)

      const metricsLines = metricsToFlush.map(entry => JSON.stringify(entry)).join('\n') + '\n'
      await fs.appendFile(metricsFile, metricsLines, 'utf8')
    } catch (error) {
      console.error('Failed to flush metrics:', error)
      // Put metrics back in queue
      this.metricsQueue.unshift(...metricsToFlush)
    } finally {
      this.isFlushingMetrics = false
    }
  }

  private flushLogsSync(): void {
    if (this.logQueue.length === 0) return

    try {
      const logDir = join(app.getPath('userData'), 'logs')
      const fs = require('fs')
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true })
      }

      const today = new Date().toISOString().split('T')[0]
      const logFile = join(logDir, `app-${today}.log`)

      const logLines = this.logQueue.map(entry => JSON.stringify(entry)).join('\n') + '\n'
      fs.appendFileSync(logFile, logLines, 'utf8')
    } catch (error) {
      console.error('Failed to flush logs synchronously:', error)
    }
  }

  private flushMetricsSync(): void {
    if (this.metricsQueue.length === 0) return

    try {
      const logDir = join(app.getPath('userData'), 'logs')
      const fs = require('fs')
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true })
      }

      const today = new Date().toISOString().split('T')[0]
      const metricsFile = join(logDir, `metrics-${today}.json`)

      const metricsLines = this.metricsQueue.map(entry => JSON.stringify(entry)).join('\n') + '\n'
      fs.appendFileSync(metricsFile, metricsLines, 'utf8')
    } catch (error) {
      console.error('Failed to flush metrics synchronously:', error)
    }
  }

  // Cleanup method
  cleanup(): void {
    if (this.flushInterval) {
      clearInterval(this.flushInterval)
      this.flushInterval = null
    }
    this.flushLogsSync()
    this.flushMetricsSync()
  }
}

// Singleton instance
export const centralLogger = new CentralLogger()

// Convenience functions
export const startOperation = (operationId: string) => centralLogger.startOperation(operationId)
export const endOperation = (operationId: string, service: string, operation: string) => 
  centralLogger.endOperation(operationId, service, operation)
export const recordMetric = (
  name: string, 
  value: number, 
  unit: MetricEntry['unit'],
  service: string,
  operation?: string,
  labels?: Record<string, string>
) => centralLogger.recordMetric(name, value, unit, service, operation, labels)

// Logger instance for external use
export default centralLogger