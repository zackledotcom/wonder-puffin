import { create } from 'zustand'

interface ModelStore {
  // Model management
  availableModels: Array<{ name: string; size?: number }>
  activeModel: string
  isOnline: { ollama: boolean; chroma: boolean }
  perModelSettings: Record<string, any>
  
  // Actions
  listModels: () => Promise<void>
  refreshModels: () => Promise<void>
  setActiveModel: (name: string) => void
  checkConnection: () => Promise<void>
  
  // Model settings
  getModelSettings: (modelName: string) => any
  setModelSettings: (modelName: string, settings: any) => void
}

export const useModelStore = create<ModelStore>((set, get) => ({
  // State
  availableModels: [],
  activeModel: '',
  isOnline: { ollama: false, chroma: false },
  perModelSettings: {},
  
  // Actions
  listModels: async () => {
    try {
      const response = await window.api.getOllamaModels()
      
      if (response.success && Array.isArray(response.data)) {
        // NEW HANDLER SYSTEM: models are in response.data as full objects
        const models = response.data.map((m: any) => (m.size === undefined ? { name: m.name } : { name: m.name, size: m.size }))
        const modelNames = models.map((m: any) => m.name)
        set({ availableModels: models })
        
        // Ensure activeModel is in the list, or set first available
        const state = get()
        if (!modelNames.includes(state.activeModel) && models.length > 0) {
          set({ activeModel: models[0].name })
        }
      } else {
        console.warn('Invalid models response:', response)
        set({ availableModels: [] })
      }
    } catch (error) {
      console.error('Failed to list models:', error)
      set({ availableModels: [] })
    }
  },
  
  refreshModels: async () => {
    await get().listModels()
  },
  
  setActiveModel: (name: string) => {
    set({ activeModel: name })
  },
  
  checkConnection: async () => {
    try {
      const [ollamaStatus, chromaStatus] = await Promise.allSettled([
        window.api.checkOllamaStatus(),
        window.api.checkChromaStatus()
      ])
      
      set({
        isOnline: {
          ollama: ollamaStatus.status === 'fulfilled' && (ollamaStatus.value as any).success && !!(ollamaStatus.value as any).data?.connected,
          chroma: chromaStatus.status === 'fulfilled' && (chromaStatus.value as any).success && !!(chromaStatus.value as any).data?.connected
        }
      })
    } catch (error) {
      console.error('Failed to check connections:', error)
      set({ isOnline: { ollama: false, chroma: false } })
    }
  },
  
  getModelSettings: (modelName: string) => {
    return get().perModelSettings[modelName] || {}
  },
  
  setModelSettings: (modelName: string, settings: any) => {
    set((state) => ({
      perModelSettings: {
        ...state.perModelSettings,
        [modelName]: settings
      }
    }))
  }
}))
