/**
 * Enhanced Service Recovery Manager - Phase 4
 * Integrates with central logger and metrics for intelligent service recovery
 */

import { EventEmitter } from 'events'
import centralLogger, { LogLevel, recordMetric, startOperation, endOperation } from '../utils/centralLogger'
import { Result, Ok, Err, withTimeout, ServiceError, TimeoutError } from '../../shared/types/result'

export interface ServiceHealth {
  name: string
  status: 'healthy' | 'degraded' | 'failed' | 'recovering'
  lastCheck: Date
  uptime: number
  errorCount: number
  responseTime: number
  memoryUsage: number
  consecutiveFailures: number
  lastError?: string
}

export interface RecoveryAction {
  service: string
  action: 'restart' | 'reset' | 'fallback' | 'circuit_break'
  timestamp: Date
  success: boolean
  reason: string
  duration?: number
}

export interface RecoveryPolicy {
  maxConsecutiveFailures: number
  recoveryTimeoutMs: number
  healthCheckIntervalMs: number
  circuitBreakerThreshold: number
  enableAutoRecovery: boolean
  fallbackServices: string[]
}

export interface Service {
  name: string
  start(): Promise<Result<void, ServiceError>>
  stop(): Promise<Result<void, ServiceError>>
  restart(): Promise<Result<void, ServiceError>>
  healthCheck(): Promise<Result<ServiceHealth, ServiceError>>
  getMetrics(): Result<Record<string, any>, ServiceError>
}

export class ServiceRecoveryManager extends EventEmitter {
  private services = new Map<string, Service>()
  private healthStatus = new Map<string, ServiceHealth>()
  private recoveryPolicies = new Map<string, RecoveryPolicy>()
  private circuitBreakers = new Map<string, boolean>()
  private healthCheckTimers = new Map<string, NodeJS.Timeout>()
  private recoveryHistory: RecoveryAction[] = []
  private isShuttingDown = false

  private readonly defaultPolicy: RecoveryPolicy = {
    maxConsecutiveFailures: 3,
    recoveryTimeoutMs: 30000,
    healthCheckIntervalMs: 15000,
    circuitBreakerThreshold: 5,
    enableAutoRecovery: true,
    fallbackServices: []
  }

  constructor() {
    super()
    this.setupShutdownHandlers()
    centralLogger.info('ServiceRecoveryManager initialized', 'recovery-manager')
  }

  // Service registration
  registerService(
    service: Service, 
    policy?: Partial<RecoveryPolicy>
  ): Result<void, ServiceError> {
    try {
      if (this.services.has(service.name)) {
        return Err(new ServiceError(
          `Service ${service.name} already registered`,
          'DUPLICATE_SERVICE',
          'recovery-manager'
        ))
      }

      this.services.set(service.name, service)
      this.recoveryPolicies.set(service.name, { ...this.defaultPolicy, ...policy })
      this.circuitBreakers.set(service.name, false)

      // Initialize health status
      this.healthStatus.set(service.name, {
        name: service.name,
        status: 'healthy',
        lastCheck: new Date(),
        uptime: 0,
        errorCount: 0,
        responseTime: 0,
        memoryUsage: 0,
        consecutiveFailures: 0
      })

      this.startHealthChecking(service.name)
      
      centralLogger.info(`Service registered: ${service.name}`, 'recovery-manager', { 
        service: service.name,
        policy 
      })

      return Ok(undefined)
    } catch (error) {
      return Err(new ServiceError(
        `Failed to register service ${service.name}`,
        'REGISTRATION_FAILED',
        'recovery-manager',
        { error }
      ))
    }
  }

  // Service deregistration
  unregisterService(serviceName: string): Result<void, ServiceError> {
    try {
      if (!this.services.has(serviceName)) {
        return Err(new ServiceError(
          `Service ${serviceName} not found`,
          'SERVICE_NOT_FOUND',
          'recovery-manager'
        ))
      }

      this.stopHealthChecking(serviceName)
      this.services.delete(serviceName)
      this.healthStatus.delete(serviceName)
      this.recoveryPolicies.delete(serviceName)
      this.circuitBreakers.delete(serviceName)

      centralLogger.info(`Service unregistered: ${serviceName}`, 'recovery-manager')
      return Ok(undefined)
    } catch (error) {
      return Err(new ServiceError(
        `Failed to unregister service ${serviceName}`,
        'UNREGISTRATION_FAILED',
        'recovery-manager',
        { error }
      ))
    }
  }

  // Health monitoring
  private startHealthChecking(serviceName: string): void {
    const policy = this.recoveryPolicies.get(serviceName)
    if (!policy) return

    const timer = setInterval(() => {
      if (!this.isShuttingDown) {
        this.performHealthCheck(serviceName)
      }
    }, policy.healthCheckIntervalMs)

    this.healthCheckTimers.set(serviceName, timer)
  }

  private stopHealthChecking(serviceName: string): void {
    const timer = this.healthCheckTimers.get(serviceName)
    if (timer) {
      clearInterval(timer)
      this.healthCheckTimers.delete(serviceName)
    }
  }

  private async performHealthCheck(serviceName: string): Promise<void> {
    const service = this.services.get(serviceName)
    const policy = this.recoveryPolicies.get(serviceName)
    if (!service || !policy) return

    const operationId = `health-check-${serviceName}-${Date.now()}`
    startOperation(operationId)

    try {
      const result = await withTimeout(
        service.healthCheck(),
        policy.recoveryTimeoutMs
      )

      const duration = endOperation(operationId, 'recovery-manager', 'health-check') ?? 0

      if (result.success && result.data.success) {
        this.handleHealthCheckSuccess(serviceName, result.data.data, duration)
      } else {
        const error = result.success ? result.data.error : result.error
        this.handleHealthCheckFailure(serviceName, error, duration)
      }
    } catch (error) {
      endOperation(operationId, 'recovery-manager', 'health-check')
      this.handleHealthCheckFailure(serviceName, error, 0)
    }
  }

  private handleHealthCheckSuccess(serviceName: string, health: ServiceHealth, duration: number): void {
    const currentHealth = this.healthStatus.get(serviceName)
    if (!currentHealth) return

    const updatedHealth: ServiceHealth = {
      ...health,
      lastCheck: new Date(),
      responseTime: duration,
      consecutiveFailures: 0
    }

    this.healthStatus.set(serviceName, updatedHealth)
    
    // Reset circuit breaker if it was open
    if (this.circuitBreakers.get(serviceName)) {
      this.circuitBreakers.set(serviceName, false)
      centralLogger.info(`Circuit breaker reset for ${serviceName}`, 'recovery-manager')
    }

    recordMetric('service.health_check.success', 1, 'count', 'recovery-manager', serviceName)
    recordMetric('service.response_time', duration, 'ms', 'recovery-manager', serviceName)

    this.emit('health-check-success', { service: serviceName, health: updatedHealth })
  }
  private handleHealthCheckFailure(serviceName: string, error: any, duration: number): void {
    const currentHealth = this.healthStatus.get(serviceName)
    const policy = this.recoveryPolicies.get(serviceName)
    if (!currentHealth || !policy) return

    const updatedHealth: ServiceHealth = {
      ...currentHealth,
      status: 'degraded',
      lastCheck: new Date(),
      responseTime: duration,
      errorCount: currentHealth.errorCount + 1,
      consecutiveFailures: currentHealth.consecutiveFailures + 1,
      lastError: error instanceof Error ? error.message : String(error)
    }

    this.healthStatus.set(serviceName, updatedHealth)

    centralLogger.warn(`Health check failed for ${serviceName}`, 'recovery-manager', {
      service: serviceName,
      consecutiveFailures: updatedHealth.consecutiveFailures,
      error: updatedHealth.lastError
    })

    recordMetric('service.health_check.failure', 1, 'count', 'recovery-manager', serviceName)

    // Trigger recovery if threshold exceeded
    if (updatedHealth.consecutiveFailures >= policy.maxConsecutiveFailures) {
      this.triggerRecovery(serviceName, 'max_failures_exceeded')
    }

    // Open circuit breaker if threshold exceeded
    if (updatedHealth.errorCount >= policy.circuitBreakerThreshold) {
      this.circuitBreakers.set(serviceName, true)
      centralLogger.error(`Circuit breaker opened for ${serviceName}`, 'recovery-manager')
      this.emit('circuit-breaker-opened', { service: serviceName })
    }

    this.emit('health-check-failure', { service: serviceName, health: updatedHealth, error })
  }

  // Recovery actions
  private async triggerRecovery(serviceName: string, reason: string): Promise<void> {
    const policy = this.recoveryPolicies.get(serviceName)
    if (!policy?.enableAutoRecovery) {
      centralLogger.warn(`Auto-recovery disabled for ${serviceName}`, 'recovery-manager')
      return
    }

    centralLogger.info(`Triggering recovery for ${serviceName}`, 'recovery-manager', { reason })

    const recoveryAction: RecoveryAction = {
      service: serviceName,
      action: 'restart',
      timestamp: new Date(),
      success: false,
      reason
    }

    const operationId = `recovery-${serviceName}-${Date.now()}`
    startOperation(operationId)

    try {
      const result = await this.restartService(serviceName)
      const duration = endOperation(operationId, 'recovery-manager', 'service-recovery')

      recoveryAction.success = result.success
      recoveryAction.duration = duration ?? undefined

      if (result.success) {
        centralLogger.info(`Service recovery successful: ${serviceName}`, 'recovery-manager')
        recordMetric('service.recovery.success', 1, 'count', 'recovery-manager', serviceName)
        this.emit('recovery-success', recoveryAction)
      } else {
        centralLogger.error(`Service recovery failed: ${serviceName}`, 'recovery-manager', {
          error: result.error?.message
        })
        recordMetric('service.recovery.failure', 1, 'count', 'recovery-manager', serviceName)
        this.emit('recovery-failure', recoveryAction)
      }
    } catch (error) {
      endOperation(operationId, 'recovery-manager', 'service-recovery')
      recoveryAction.success = false
      centralLogger.error(`Service recovery error: ${serviceName}`, 'recovery-manager', { error })
    }

    this.recoveryHistory.push(recoveryAction)
    
    // Keep only last 100 recovery actions
    if (this.recoveryHistory.length > 100) {
      this.recoveryHistory = this.recoveryHistory.slice(-100)
    }
  }

  async restartService(serviceName: string): Promise<Result<void, ServiceError>> {
    const service = this.services.get(serviceName)
    const policy = this.recoveryPolicies.get(serviceName)
    
    if (!service) {
      return Err(new ServiceError(
        `Service ${serviceName} not found`,
        'SERVICE_NOT_FOUND',
        'recovery-manager'
      ))
    }

    if (!policy) {
      return Err(new ServiceError(
        `Policy not found for service ${serviceName}`,
        'POLICY_NOT_FOUND',
        'recovery-manager'
      ))
    }

    try {
      // Stop service
      const stopResult = await withTimeout(
        service.stop(),
        policy.recoveryTimeoutMs
      )

      if (!stopResult.success) {
        centralLogger.warn(`Failed to stop ${serviceName}, forcing restart`, 'recovery-manager')
      }

      // Wait a moment before restart
      await new Promise(resolve => setTimeout(resolve, 1000))

      // Start service
      const startResult = await withTimeout(
        service.start(),
        policy.recoveryTimeoutMs
      )

      if (startResult.success && startResult.data.success) {
        // Reset health status
        const currentHealth = this.healthStatus.get(serviceName)
        if (currentHealth) {
          this.healthStatus.set(serviceName, {
            ...currentHealth,
            status: 'healthy',
            consecutiveFailures: 0,
            lastError: undefined
          })
        }

        return Ok(undefined)
      } else {
        const error = startResult.success ? startResult.data.error : startResult.error
        return Err(new ServiceError(
          `Failed to restart service ${serviceName}`,
          'RESTART_FAILED',
          'recovery-manager',
          { originalError: error }
        ))
      }
    } catch (error) {
      return Err(new ServiceError(
        `Error during service restart: ${serviceName}`,
        'RESTART_ERROR',
        'recovery-manager',
        { error }
      ))
    }
  }

  // Status and monitoring
  getServiceHealth(serviceName: string): Result<ServiceHealth, ServiceError> {
    const health = this.healthStatus.get(serviceName)
    if (!health) {
      return Err(new ServiceError(
        `Service ${serviceName} not found`,
        'SERVICE_NOT_FOUND',
        'recovery-manager'
      ))
    }
    return Ok(health)
  }

  getAllServicesHealth(): Result<Record<string, ServiceHealth>, ServiceError> {
    const allHealth: Record<string, ServiceHealth> = {}
    for (const [name, health] of this.healthStatus.entries()) {
      allHealth[name] = health
    }
    return Ok(allHealth)
  }

  getRecoveryHistory(serviceName?: string): RecoveryAction[] {
    if (serviceName) {
      return this.recoveryHistory.filter(action => action.service === serviceName)
    }
    return [...this.recoveryHistory]
  }

  getSystemHealth(): Result<{ status: string; services: Record<string, ServiceHealth>; summary: any }, ServiceError> {
    try {
      const services = this.getAllServicesHealth()
      if (!services.success) {
        return Err(new ServiceError(
          'Failed to get services health', 
          'SERVICES_HEALTH_ERROR', 
          'recovery-manager',
          { originalError: services.error }
        ))
      }

      const servicesList = Object.values(services.data)
      const healthyCount = servicesList.filter(s => s.status === 'healthy').length
      const totalCount = servicesList.length

      const status = healthyCount === totalCount ? 'healthy' : 
                   healthyCount > totalCount / 2 ? 'degraded' : 'critical'

      const summary = {
        totalServices: totalCount,
        healthyServices: healthyCount,
        degradedServices: servicesList.filter(s => s.status === 'degraded').length,
        failedServices: servicesList.filter(s => s.status === 'failed').length,
        averageResponseTime: servicesList.reduce((sum, s) => sum + s.responseTime, 0) / totalCount || 0,
        totalErrors: servicesList.reduce((sum, s) => sum + s.errorCount, 0),
        openCircuitBreakers: Array.from(this.circuitBreakers.entries())
          .filter(([_, isOpen]) => isOpen)
          .map(([service]) => service)
      }

      return Ok({ status, services: services.data, summary })
    } catch (error) {
      return Err(new ServiceError(
        'Failed to get system health',
        'SYSTEM_HEALTH_ERROR',
        'recovery-manager',
        { error }
      ))
    }
  }

  // Lifecycle management
  private setupShutdownHandlers(): void {
    const cleanup = () => {
      this.isShuttingDown = true
      centralLogger.info('ServiceRecoveryManager shutting down', 'recovery-manager')
      
      // Stop all health checking
      for (const [serviceName] of this.healthCheckTimers) {
        this.stopHealthChecking(serviceName)
      }
      
      // Gracefully shutdown all services
      this.shutdownAllServices()
    }

    process.on('SIGINT', cleanup)
    process.on('SIGTERM', cleanup)
    process.on('exit', cleanup)
  }

  private async shutdownAllServices(): Promise<void> {
    const shutdownPromises = Array.from(this.services.values()).map(async (service) => {
      try {
        const result = await withTimeout(service.stop(), 10000)
        if (!result.success) {
          centralLogger.warn(`Failed to gracefully stop ${service.name}`, 'recovery-manager')
        }
      } catch (error) {
        centralLogger.error(`Error stopping ${service.name}`, 'recovery-manager', { error })
      }
    })

    await Promise.allSettled(shutdownPromises)
    centralLogger.info('All services shutdown complete', 'recovery-manager')
  }
}

// Export singleton instance
export const serviceRecoveryManager = new ServiceRecoveryManager()
export default serviceRecoveryManager