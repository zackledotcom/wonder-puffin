import { create } from 'zustand'

type Theme = 'light' | 'dark' | 'system'

interface ThemeStore {
  theme: Theme
  resolvedTheme: 'light' | 'dark'
  
  // Actions
  setTheme: (theme: Theme) => void
  toggle: () => void
  
  // Initialize theme detection
  initialize: () => void
}

export const useThemeStore = create<ThemeStore>((set, get) => ({
  // State
  theme: 'system',
  resolvedTheme: 'light',
  
  // Actions
  setTheme: (theme: Theme) => {
    set({ theme })
    
    // Apply theme immediately
    const resolvedTheme = theme === 'system' 
      ? window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
      : theme
    
    set({ resolvedTheme })
    
    // Update document class
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
    
    // Save to localStorage
    localStorage.setItem('puffin-theme', theme)
  },
  
  toggle: () => {
    const current = get().theme
    const next = current === 'light' ? 'dark' : current === 'dark' ? 'system' : 'light'
    get().setTheme(next)
  },
  
  initialize: () => {
    // Load saved theme
    const saved = localStorage.getItem('puffin-theme') as Theme
    const theme = saved || 'system'
    
    // Set up system theme listener
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const updateSystemTheme = () => {
      if (get().theme === 'system') {
        const resolvedTheme = mediaQuery.matches ? 'dark' : 'light'
        set({ resolvedTheme })
        document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
      }
    }
    
    mediaQuery.addEventListener('change', updateSystemTheme)
    
    // Apply initial theme
    get().setTheme(theme)
  }
}))
