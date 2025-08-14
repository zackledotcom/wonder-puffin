import { create } from 'zustand'

interface OllamaStore {
  respond: (prompt: string) => Promise<string>
}

export const useOllamaStore = create<OllamaStore>(() => ({
  respond: async (prompt: string) => {
    // Replace this with real logic
    return 'This is a simulated Ollama response.'
  }
}))
