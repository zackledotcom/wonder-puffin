import { create } from 'zustand'

interface SettingsStore {
  // Internet connectivity
  internetEnabled: boolean
  
  // General app settings
  debugMode: boolean
  autoSave: boolean
  
  // Actions
  setInternetEnabled: (enabled: boolean) => void
  setDebugMode: (enabled: boolean) => void
  setAutoSave: (enabled: boolean) => void
  
  // Load/save from localStorage
  loadSettings: () => void
  saveSettings: () => void
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  // State
  internetEnabled: true,
  debugMode: false,
  autoSave: true,
  
  // Actions
  setInternetEnabled: (enabled: boolean) => {
    set({ internetEnabled: enabled })
    get().saveSettings()
  },
  
  setDebugMode: (enabled: boolean) => {
    set({ debugMode: enabled })
    get().saveSettings()
  },
  
  setAutoSave: (enabled: boolean) => {
    set({ autoSave: enabled })
    get().saveSettings()
  },
  
  loadSettings: () => {
    try {
      const saved = localStorage.getItem('puffin-settings')
      if (saved) {
        const settings = JSON.parse(saved)
        set({
          internetEnabled: settings.internetEnabled ?? true,
          debugMode: settings.debugMode ?? false,
          autoSave: settings.autoSave ?? true
        })
      }
    } catch (error) {
      console.error('Failed to load settings:', error)
    }
  },
  
  saveSettings: () => {
    try {
      const state = get()
      localStorage.setItem('puffin-settings', JSON.stringify({
        internetEnabled: state.internetEnabled,
        debugMode: state.debugMode,
        autoSave: state.autoSave
      }))
    } catch (error) {
      console.error('Failed to save settings:', error)
    }
  }
}))
