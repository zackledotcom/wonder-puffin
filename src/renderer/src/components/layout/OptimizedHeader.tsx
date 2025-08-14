import React, { useState, useEffect } from 'react'
import {
  Robot,
  Brain,
  Circle,
  Sidebar,
  ArrowsClockwise
} from 'phosphor-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import NumberTicker from '@/components/ui/number-ticker'
import { cn } from '@/lib/utils'

// Phase 2 & 3 Components
import ModelLifeMenu from '@/components/settings/ModelLifeMenu'
import ModelSettingsInline from '@/components/settings/ModelSettingsInline'
import ShareExportMenu from '@/components/overlays/ShareExportMenu'
import SettingsModal from '@/components/overlays/SettingsModal'
import MemoryIndicator from '@/components/memory/MemoryIndicator'
import InternetToggle from '@/components/overlays/InternetToggle'
import ThemeToggle from '@/components/overlays/ThemeToggle'

// Stores
import { useModelStore } from '@/stores/useModelStore'
import { useMemoryStore } from '@/stores/useMemoryStore'
import { useThemeStore } from '@/stores/useThemeStore'

interface OptimizedHeaderProps {
  // Model information
  selectedModel: string
  onModelChange: (model: string) => void
  
  // Chat statistics
  messageCount: number
  responseTime: number
  
  // Actions
  onToggleSidebar: () => void
  onClearChat?: () => void  // Optional since handled in overflow menu
  
  // State
  sidebarOpen: boolean
  isLoading: boolean
  hasMessages: boolean
  
  className?: string
}

export default function OptimizedHeader({
  selectedModel,
  onModelChange,
  messageCount,
  responseTime,
  onToggleSidebar,
  onClearChat,
  sidebarOpen,
  isLoading,
  hasMessages,
  className
}: OptimizedHeaderProps) {
  const [showSettings, setShowSettings] = useState(false)
  
  // Store hooks
  const { 
    availableModels, 
    isOnline, 
    refreshModels, 
    checkConnection 
  } = useModelStore()
  
  const { 
    memoryEnabled, 
    memoryHealth,
    setMemoryEnabled, 
    reset: resetMemory 
  } = useMemoryStore()
  
  const { initialize: initializeTheme } = useThemeStore()

  // Initialize theme and check connections on mount
  useEffect(() => {
    initializeTheme()
    checkConnection()
    refreshModels()
  }, [initializeTheme, checkConnection, refreshModels])

  // Helper functions
  const getModelDisplayName = (model: string) => {
    return model
      .replace(':latest', '')
      .replace('deepseek-coder', 'DeepSeek Coder')
      .replace('qwen2.5', 'Qwen 2.5')
      .replace('phi3.5', 'Phi 3.5')
      .replace('tinydolphin', 'TinyDolphin')
      .replace('openchat', 'OpenChat')
      .replace('phi4-mini-reasoning', 'Phi4 Mini')
  }

  const getStatusText = () => {
    if (isLoading) return 'Thinking...'
    if (isOnline.ollama && isOnline.chroma) return 'online'
    if (isOnline.ollama && !isOnline.chroma) return 'ollama only'
    return 'offline'
  }

  const getStatusColor = () => {
    if (isLoading) return 'bg-yellow-500'
    if (isOnline.ollama && isOnline.chroma) return 'bg-green-500'
    if (isOnline.ollama) return 'bg-orange-500'
    return 'bg-red-500'
  }

  const handleMemoryToggle = () => {
    setMemoryEnabled(!memoryEnabled)
  }

  const handleMemoryReset = async () => {
    await resetMemory()
  }

  const handleModelLifeComplete = () => {
    refreshModels()
  }

  return (
    <div className={cn(
      'flex items-center justify-between p-4 bg-white border-b border-gray-200',
      className
    )}>
      {/* PHASE 2 - Top bar left (left→right order) */}
      <div className="flex items-center gap-3">
        {/* Sidebar toggle */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleSidebar}
          className="h-8 w-8 p-0 hover:bg-gray-100 rounded-lg"
          title={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
        >
          <Sidebar className="w-4 h-4" />
        </Button>

        {/* 1. Model selector */}
        <div className="flex items-center gap-1">
          <Select value={selectedModel} onValueChange={onModelChange}>
            <SelectTrigger className="w-48 h-8">
              <SelectValue>
                <div className="flex items-center gap-2">
                  <Brain className="w-4 h-4" />
                  <span>{getModelDisplayName(selectedModel)}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <div className="flex items-center justify-between px-2 py-1 border-b">
                <span className="text-xs font-medium text-gray-600">Available Models</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation()
                    refreshModels()
                  }}
                  className="h-6 w-6 p-0"
                  title="Refresh models"
                >
                  <ArrowsClockwise className="w-3 h-3" />
                </Button>
              </div>
              {availableModels.map((model) => (
                <SelectItem key={model.name} value={model.name}>
                  {getModelDisplayName(model.name)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* 2. Status indicator */}
        <Badge 
          variant="outline" 
          className="flex items-center gap-1 px-2 h-8"
          title={`Ollama: ${isOnline.ollama ? 'connected' : 'disconnected'}, ChromaDB: ${isOnline.chroma ? 'connected' : 'disconnected'}`}
        >
          <div className={cn('w-2 h-2 rounded-full', getStatusColor())} />
          <span className="text-xs">{getStatusText()}</span>
        </Badge>

        {/* 3. Model life */}
        <ModelLifeMenu 
          currentModel={selectedModel} 
          onComplete={handleModelLifeComplete} 
        />

        {/* 4. Model settings */}
        <ModelSettingsInline modelName={selectedModel} />
      </div>

      {/* PHASE 3 - Top bar right (right→left order) */}
      <div className="flex items-center gap-3">
        {/* 5. Share/Export & Clear Chat (Overflow Menu) */}
        <ShareExportMenu 
          hasMessages={hasMessages}
          onClearChat={onClearChat}
        />

        {/* 6. General Settings */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowSettings(true)}
          className="h-8 w-8 p-0"
          title="Settings"
        >
          <Robot className="w-4 h-4" />
        </Button>

        {/* 7. Memory */}
        <MemoryIndicator
          enabled={memoryEnabled}
          score={memoryHealth}
          onToggle={handleMemoryToggle}
          onReset={handleMemoryReset}
        />

        {/* 8. Internet */}
        <InternetToggle />

        {/* 9. Theme */}
        <ThemeToggle />
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal onClose={() => setShowSettings(false)} />
      )}
    </div>
  )
}
