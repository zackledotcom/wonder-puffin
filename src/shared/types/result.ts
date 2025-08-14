/**
 * Result<T, E> Pattern for Type-Safe Error Handling
 * Production-grade error handling for all IPC and service operations
 */

export type Result<T, E = Error> = Success<T> | Failure<E>

export interface Success<T> {
  readonly success: true
  readonly data: T
  readonly error?: never
}

export interface Failure<E> {
  readonly success: false
  readonly data?: never
  readonly error: E
}

// Result constructors
export const Ok = <T>(data: T): Success<T> => ({
  success: true,
  data
})

export const Err = <E>(error: E): Failure<E> => ({
  success: false,
  error
})

// Result utilities
export const isOk = <T, E>(result: Result<T, E>): result is Success<T> => result.success

export const isErr = <T, E>(result: Result<T, E>): result is Failure<E> => !result.success

// Result mapping and chaining
export const map = <T, U, E>(
  result: Result<T, E>,
  fn: (data: T) => U
): Result<U, E> => {
  return isOk(result) ? Ok(fn(result.data)) : result
}

export const flatMap = <T, U, E>(
  result: Result<T, E>,
  fn: (data: T) => Result<U, E>
): Result<U, E> => {
  return isOk(result) ? fn(result.data) : result
}

export const mapError = <T, E, F>(
  result: Result<T, E>,
  fn: (error: E) => F
): Result<T, F> => {
  return isErr(result) ? Err(fn(result.error)) : result
}

// Async Result utilities
export const tryCatch = async <T>(
  fn: () => Promise<T>
): Promise<Result<T, Error>> => {
  try {
    const data = await fn()
    return Ok(data)
  } catch (error) {
    return Err(error instanceof Error ? error : new Error(String(error)))
  }
}

export const tryCatchSync = <T>(fn: () => T): Result<T, Error> => {
  try {
    const data = fn()
    return Ok(data)
  } catch (error) {
    return Err(error instanceof Error ? error : new Error(String(error)))
  }
}

// Timeout wrapper with AbortSignal
export const withTimeout = <T>(
  promise: Promise<T>,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<Result<T, TimeoutError | AbortError>> => {
  return new Promise((resolve) => {
    let isSettled = false
    
    // Handle abort signal
    if (signal?.aborted) {
      resolve(Err(new AbortError('Operation was aborted')))
      return
    }
    
    const abortHandler = () => {
      if (!isSettled) {
        isSettled = true
        resolve(Err(new AbortError('Operation was aborted')))
      }
    }
    
    signal?.addEventListener('abort', abortHandler)
    
    // Set up timeout
    const timeoutId = setTimeout(() => {
      if (!isSettled) {
        isSettled = true
        signal?.removeEventListener('abort', abortHandler)
        resolve(Err(new TimeoutError(`Operation timed out after ${timeoutMs}ms`)))
      }
    }, timeoutMs)
    
    // Execute the promise
    promise
      .then((data) => {
        if (!isSettled) {
          isSettled = true
          clearTimeout(timeoutId)
          signal?.removeEventListener('abort', abortHandler)
          resolve(Ok(data))
        }
      })
      .catch((error) => {
        if (!isSettled) {
          isSettled = true
          clearTimeout(timeoutId)
          signal?.removeEventListener('abort', abortHandler)
          resolve(Err(error instanceof Error ? error : new Error(String(error))))
        }
      })
  })
}

// Error types
export class TimeoutError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TimeoutError'
  }
}

export class AbortError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AbortError'
  }
}

// Validation error
export class ValidationError extends Error {
  constructor(message: string, public details?: any) {
    super(message)
    this.name = 'ValidationError'
  }
}

// Service error
export class ServiceError extends Error {
  constructor(
    message: string,
    public code: string,
    public service: string,
    public details?: any
  ) {
    super(message)
    this.name = 'ServiceError'
  }
}