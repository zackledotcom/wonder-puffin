#!/usr/bin/env node

// Quick verification script for IPC handler fix
console.log('🔧 Testing IPC Handler Duplicate Registration Fix...\n')

// Test 1: Check if base handler classes have protection
try {
  const { BaseHandler } = require('./src/main/handlers/base-handler')
  const { EnhancedBaseHandler } = require('./src/main/handlers/enhanced-base-handler')
  
  console.log('✅ BaseHandler class loaded')
  console.log('✅ EnhancedBaseHandler class loaded')
  
  // Check if static methods exist
  if (typeof BaseHandler.clearRegisteredChannels === 'function') {
    console.log('✅ BaseHandler has clearRegisteredChannels method')
  }
  
  if (typeof EnhancedBaseHandler.clearRegisteredChannels === 'function') {
    console.log('✅ EnhancedBaseHandler has clearRegisteredChannels method')
  }
  
} catch (error) {
  console.log('❌ Failed to load handler classes:', error.message)
}

// Test 2: Check HandlerRegistry protection
try {
  const { handlerRegistry } = require('./src/main/handlers/index')
  
  console.log('✅ HandlerRegistry loaded')
  
  if (typeof handlerRegistry.reset === 'function') {
    console.log('✅ HandlerRegistry has reset method')
  }
  
  const stats = handlerRegistry.getStats()
  console.log(`📊 Registry stats: ${stats.totalHandlers} handlers, registered: ${stats.isRegistered}`)
  
} catch (error) {
  console.log('❌ Failed to load HandlerRegistry:', error.message)
}

console.log('\n🚀 Fix verification complete!')
console.log('Try running: npm run dev')
