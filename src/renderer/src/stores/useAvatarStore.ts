import { create } from 'zustand'

interface AvatarStore {
  avatarUrl?: string
  setAvatarUrl: (url: string) => void
}

export const useAvatarStore = create<AvatarStore>((set) => ({
  avatarUrl: undefined,
  setAvatarUrl: (url: string) => set({ avatarUrl: url })
}))
