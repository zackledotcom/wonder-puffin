// Zustand Stores for Puffin UI
// This file defines initial Zustand stores required for proper application state handling
// Stores included:
// - useAvatarStore
// - useCanvasModeStore  
// - useMessageStore
// - useOllamaStore
// - useAnalyticsStore
// - useMemoryStore
// - useModelStore
// - useSettingsStore
// - useThemeStore

// Re-export all stores from their individual files
export { useAvatarStore } from './useAvatarStore'
export { useCanvasModeStore } from './useCanvasModeStore'
export { useMessageStore } from './useMessageStore'
export { useOllamaStore } from './useOllamaStore'
export { useAnalyticsStore } from './useAnalyticsStore'
export { useMemoryStore } from './useMemoryStore'
export { useModelStore } from './useModelStore'
export { useSettingsStore } from './useSettingsStore'
export { useThemeStore } from './useThemeStore'

// Additional stores
export { useContextStore } from './useContextStore'
export { usePredictiveTextStore } from './usePredictiveTextStore'

/**
 * Initialize all stores (backward compatibility)
 * Zustand stores are automatically initialized when imported,
 * but this function exists for explicit initialization if needed
 */
export const initializeStores = async (): Promise<void> => {
  try {
    // Initialize theme
    const { useThemeStore } = await import('./useThemeStore')
    useThemeStore.getState().initialize()
    
    // Load settings
    const { useSettingsStore } = await import('./useSettingsStore')
    useSettingsStore.getState().loadSettings()
    
    console.log('✅ Stores initialized successfully')
  } catch (error) {
    console.error('❌ Failed to initialize stores:', error)
    throw error
  }
}
