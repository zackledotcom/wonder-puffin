import { create } from 'zustand'

interface AnalyticsStore {
  fireEvent: (event: string, payload?: any) => void
}

export const useAnalyticsStore = create<AnalyticsStore>(() => ({
  fireEvent: (event: string, payload?: any) => {
    console.log(`[analytics] ${event}`, payload)
  }
}))
