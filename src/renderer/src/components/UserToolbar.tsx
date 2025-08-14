// UserToolbar.tsx - Using EXISTING user components
import React from 'react'

// Import the ACTUAL existing components
import ShareExportMenu from '@/components/overlays/ShareExportMenu'
import SettingsModal from '@/components/overlays/SettingsModal'
import InternetToggle from '@/components/overlays/InternetToggle'
import ThemeToggle from '@/components/overlays/ThemeToggle'
import { ContextSelector } from '@/components/context/ContextSelector'

export default function UserToolbar() {
  return (
    <div className="flex items-center gap-2">
      
      {/* Context Selector */}
      <ContextSelector />

      {/* Internet Toggle */}
      <InternetToggle />

      {/* Theme Toggle */}
      <ThemeToggle />

      {/* Share/Export Menu */}
      <ShareExportMenu />

      {/* Settings - now properly controlled */}
      <SettingsModal />
    </div>
  )
}
