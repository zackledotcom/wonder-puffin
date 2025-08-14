// Quick test to verify model store functionality
import { useModelStore } from './src/renderer/src/stores/useModelStore'

// Test the model store
const testModelStore = async () => {
  const store = useModelStore.getState()
  
  console.log('=== TESTING MODEL STORE ===')
  console.log('Initial state:', {
    availableModels: store.availableModels,
    activeModel: store.activeModel,
    isOnline: store.isOnline
  })
  
  // Test connection check
  console.log('Testing connection check...')
  await store.checkConnection()
  console.log('Connection status:', store.isOnline)
  
  // Test model listing  
  console.log('Testing model listing...')
  await store.listModels()
  console.log('Available models:', store.availableModels)
  console.log('Active model:', store.activeModel)
  
  console.log('=== TEST COMPLETE ===')
}

// Run test
testModelStore().catch(console.error)
