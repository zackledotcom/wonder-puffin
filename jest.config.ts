import type { Config } from 'jest'

const config: Config = {
  // Test environment
  testEnvironment: 'node',
  
  // Use ts-jest for TypeScript files
  preset: 'ts-jest',
  
  // Root directories for tests and modules
  roots: ['<rootDir>/src'],
  
  // Test file patterns
  testMatch: [
    '**/src/main/**/__tests__/**/*.{ts,js}',
    '**/src/main/**/*.{test,spec}.{ts,js}',
    '**/src/shared/**/__tests__/**/*.{ts,js}',
    '**/src/shared/**/*.{test,spec}.{ts,js}'
  ],
  
  // Transform files
  transform: {
    '^.+\\.tsx?$': 'ts-jest',
  },
  
  // Module file extensions
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  
  // Coverage configuration
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  
  // Collect coverage from these files
  collectCoverageFrom: [
    'src/main/**/*.{ts,js}',
    'src/shared/**/*.{ts,js}',
    '!src/**/*.d.ts',
    '!src/**/__tests__/**',
    '!src/**/*.test.{ts,js}',
    '!src/**/*.spec.{ts,js}',
    '!src/**/generated/**',
    '!src/**/to_be_implemented/**'
  ],
  
  // Coverage thresholds
  coverageThreshold: {
    global: {
      branches: 50,
      functions: 50,
      lines: 50,
      statements: 50
    }
  },
  
  // Module name mapping for aliases
  moduleNameMapper: {
    '^@main/(.*)$': '<rootDir>/src/main/$1',
    '^@shared/(.*)$': '<rootDir>/src/shared/$1'
  },
  
  // Setup files
  setupFilesAfterEnv: [],
  
  // Clear mocks between tests
  clearMocks: true,
  
  // Verbose output
  verbose: true,
  
  // Test timeout
  testTimeout: 10000,
  
  // Ignore patterns
  testPathIgnorePatterns: [
    '/node_modules/',
    '/out/',
    '/dist/',
    '/build/',
    '/coverage/',
    '/resources/',
    '/electron/'
  ],
  
  // Module paths to ignore
  modulePathIgnorePatterns: [
    '<rootDir>/out/',
    '<rootDir>/dist/',
    '<rootDir>/build/',
    '<rootDir>/resources/',
    '<rootDir>/electron/'
  ],
  
  // Handle ESM modules
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  
  // Global setup/teardown
  globalSetup: undefined,
  globalTeardown: undefined,
}

export default config
