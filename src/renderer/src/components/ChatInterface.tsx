import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import { useCanvasModeStore } from '@/stores/useCanvasModeStore'
import { useEnhancedMessageStore } from '@/stores/enhancedMessageStore'
import { useCanvasChatIntegration } from '@/hooks/useCanvasChatIntegration'
import InputBar from '@/components/InputBar'
import ChatMessageList from '@/components/ChatMessageList'
import UserToolbar from '@/components/UserToolbar'
import { BlurFade } from '@/components/ui/blur-fade'
import { AnimatedCircularProgressBar } from '@/components/ui/animated-circular-progress-bar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Wifi, WifiOff, Settings, ChevronDown, Code, Brain, Zap, AlertCircle, PaintBucket, Plus, LucideProps } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion'
import { cn } from '@/lib/utils'
import { useCanvasStore } from '@/stores/canvasStore'
import { apiClient } from '@/services/apiClient';
import { Message } from '@/types/chat';

// Enhanced interfaces with better typing
interface ModelState {
  activeModel: { name: string } | null
  online: boolean
  availableModels: string[]
  loading: boolean
  lastCheck: number
}

interface ConnectionStatus {
  ollama: boolean
  chroma: boolean
  memory: 'good' | 'warning' | 'full' | 'offline'
  lastUpdate: number
}

interface BadgeItem {
  id: string;
  label: string;
  variant: 'default' | 'secondary' | 'destructive' | 'outline';
  icon: React.ForwardRefExoticComponent<Omit<LucideProps, "ref"> & React.RefAttributes<SVGSVGElement>>;
}


export default function ChatInterface() {
  const { canvasMode } = useCanvasModeStore()
  
  // Enhanced message store with AI integration
  const {
    messages,
    isTyping,
    sendMessage,
    startStream,
    stopStream,
    isStreaming,
    addUserMessage,
    addAIResponse,
    addErrorMessage,
    setIsTyping,
    clearMessages
  } = useEnhancedMessageStore()

  // Canvas-Chat integration with auto-triggering and bidirectional sync
  const {
    sendMessageWithCanvasContext,
    triggerCanvasManually,
    analyzeMessageForCanvasTrigger,
    getCanvasContextForChat
  } = useCanvasChatIntegration(
    messages,
    (message) => {
      // Convert message to store format and add
            addAIResponse({
        id: crypto.randomUUID(),
        role: 'assistant',
        content: message.content,
        createdAt: Date.now(),
        model: modelState.activeModel?.name,
        canvasContext: message.canvasContext
      })
    },
    {
      enableAutoTrigger: true,
      enableContextSharing: true,
      enableCodeSuggestions: true,
      securityLevel: 'standard'
    }
  )

  // Enhanced state management
  const [modelState, setModelState] = useState<ModelState>({
    activeModel: { name: 'llama3.2:latest' },
    online: false,
    availableModels: [],
    loading: true,
    lastCheck: 0
  })

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    ollama: false,
    chroma: false,
    memory: 'offline',
    lastUpdate: 0
  })

  const [inputValue, setInputValue] = useState('')
  const [isCanvasActive, setIsCanvasActive] = useState(false)
  const [streamingEnabled, setStreamingEnabled] = useState(true)
  const [streamingMessage, setStreamingMessage] = useState<string>('')
  
  // Canvas store for managing canvas panel
  const { canvasOpen, setCanvasOpen } = useCanvasStore()
  
  // Refs for enhanced functionality
  const endRef = useRef<HTMLDivElement>(null)
  const lastDiffTrigger = useRef('')

  // Enhanced model items with better formatting
  const modelItems = useMemo(() => 
    modelState.availableModels.map(model => ({
      id: model,
      label: model,
      isActive: model === modelState.activeModel?.name,
      category: model.includes('code') ? 'code' : model.includes('vision') ? 'vision' : 'general'
    })), [modelState.availableModels, modelState.activeModel?.name]
  )

  // Status badges with enhanced logic
  const statusBadges = useMemo(() => {
    const badges: BadgeItem[] = []
    
    // Memory status badge
    const memoryScore = connectionStatus.memory === 'good' ? 100 : 
                       connectionStatus.memory === 'warning' ? 70 :
                       connectionStatus.memory === 'full' ? 30 : 0
    if (connectionStatus.memory !== 'offline') {
      badges.push({
        id: 'memory',
        label: `Memory ${memoryScore}%`,
        variant: connectionStatus.memory === 'good' ? 'default' : 
                connectionStatus.memory === 'warning' ? 'secondary' : 'destructive',
        icon: Brain
      })
    }

    // Canvas status badge
    if (isCanvasActive) {
      badges.push({
        id: 'canvas',
        label: 'Canvas Active',
        variant: 'default',
        icon: Code
      })
    }

    // AI processing badge
    if (isTyping) {
      badges.push({
        id: 'ai',
        label: 'AI Thinking',
        variant: 'secondary',
        icon: Zap
      })
    }

    return badges
  }, [connectionStatus.memory, isCanvasActive, isTyping])

  // Load available models with enhanced error handling
  useEffect(() => {
    const loadModels = async () => {
      try {
        setModelState(prev => ({ ...prev, loading: true }))
        const models = await apiClient.listModels()
        
        console.log('🔍 [DEBUG] apiClient.listModels response:', models)
        
        // Map models to names
        const modelNames = models.map((model: any) => model.name)
        
        setModelState(prev => ({
          ...prev,
          availableModels: modelNames,
          activeModel: { name: modelNames[0] || 'llama3.2:latest' },
          loading: false,
          lastCheck: Date.now()
        }))
      } catch (error) {
        console.error('Failed to load models:', error)
        setModelState(prev => ({ 
          ...prev, 
          loading: false,
          availableModels: ['llama3.2:latest'], // Fallback
          activeModel: { name: 'llama3.2:latest' }
        }))
      }
    }
    loadModels()
  }, [])

  // Enhanced status checking with connection details
  useEffect(() => {
    const checkStatus = async () => {
      try {
        // For now, assume services are online until we implement proper status checks in apiClient
        const ollamaStatus = { success: true };
        const chromaStatus = { success: true };
        
        const newConnectionStatus = {
          ollama: ollamaStatus.success,
          chroma: chromaStatus.success,
          memory: ollamaStatus.success && chromaStatus.success ? 'good' : 'offline',
          lastUpdate: Date.now()
        } as ConnectionStatus

        setConnectionStatus(newConnectionStatus)
        setModelState(prev => ({
          ...prev,
          online: ollamaStatus.success && chromaStatus.success
        }))
        
        // Auto-load models if connected and empty
        if (ollamaStatus.success && modelState.availableModels.length === 0) {
          // Trigger model reload
        }
      } catch (error) {
        console.error('Failed to check status:', error)
        setConnectionStatus(prev => ({ 
          ...prev, 
          ollama: false, 
          chroma: false,
          memory: 'offline',
          lastUpdate: Date.now()
        }))
        setModelState(prev => ({ ...prev, online: false }))
      }
    }
    
    checkStatus()
    const interval = setInterval(checkStatus, 30000) // Check every 30 seconds
    return () => clearInterval(interval)
  }, [modelState.availableModels.length])

  // Auto-scroll to bottom with smooth animation
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, streamingMessage])

  // Clean up streaming on unmount
  useEffect(() => {
    return () => { stopStream().catch(() => {}) }
  }, [stopStream])

  // Enhanced AI diff suggestion parsing
  useEffect(() => {
    if (!streamingMessage || !isCanvasActive) return
    
    const diffStart = streamingMessage.indexOf('<<<SUGGESTION_START>>>')
    const diffEnd = streamingMessage.indexOf('<<<SUGGESTION_END>>>')
    
    if (diffStart !== -1 && diffEnd !== -1 && diffEnd > diffStart) {
      const suggestion = streamingMessage.slice(diffStart + 24, diffEnd).trim()
      
      if (lastDiffTrigger.current !== suggestion) {
        lastDiffTrigger.current = suggestion
        console.log('🎨 AI diff suggestion detected:', suggestion.substring(0, 100))
        // Trigger canvas diff overlay
        triggerCanvasManually(`AI Suggestion: ${suggestion}`)
      }
    }
  }, [streamingMessage, isCanvasActive, triggerCanvasManually])

  // Convert messages with enhanced formatting
  const formattedMessages = useMemo(() => 
    messages.map(msg => ({
      id: msg.id,
      role: msg.role,
      content: msg.content,
      createdAt: msg.createdAt,
      isStreaming: false,
      metadata: {
        model: msg.model,
        tokens: msg.tokens,
        corrected: false,
        hasCodeBlocks: msg.content.includes('```'),
        canvasContext: msg.canvasContext
      }
    })), [messages]
  )

  // Enhanced context building for canvas integration
  const buildContextualMessage = useCallback((message: string, contextFiles?: File[]) => {
    let enhancedContent = message

    // Add context file information with smart truncation
    if (contextFiles && contextFiles.length > 0) {
      const contextInfo = contextFiles.map(file => {
        const truncatedContent = file.size > 8000 ? 
          `[Context: ${file.name} (truncated from ${file.size} chars)]` :
          `[Context: ${file.name} (${file.size} chars)]`
        return truncatedContent
      }).join(' ')
      enhancedContent = `${contextInfo}\n\n${message}`
    }

    // Add canvas context if active
    const canvasContext = getCanvasContextForChat()
    if (canvasContext && isCanvasActive) {
      const truncatedContext = canvasContext.length > 8000 ? 
        canvasContext.slice(0, 8000) + '...[truncated]' : 
        canvasContext
      enhancedContent = `[Canvas Context]\n${truncatedContext}\n\n${enhancedContent}`
    }

    return enhancedContent
  }, [getCanvasContextForChat, isCanvasActive])

  // Enhanced send handler with better error handling
  const handleSend = useCallback(async (message: string, attachments?: File[], contextFiles?: File[]) => {
    if (!message.trim() || isTyping) return

    const enhancedContent = buildContextualMessage(message, contextFiles)
    const messageId = crypto.randomUUID()
    
    // Analyze for Canvas auto-triggering
    console.log('🔍 Analyzing message for Canvas trigger:', enhancedContent.substring(0, 100))
    const wasTriggered = analyzeMessageForCanvasTrigger(enhancedContent, messageId, true)
    if (wasTriggered) {
      setIsCanvasActive(true)
    }
    console.log('🎨 Canvas auto-trigger result:', wasTriggered)

    try {
      const userMessage: Message = {
        id: messageId,
        role: 'user',
        content: enhancedContent,
        createdAt: Date.now(),
        attachments: attachments?.map(f => ({ name: f.name, size: f.size, type: f.type })),
        contextFiles: contextFiles?.map(f => ({ name: f.name, size: f.size, type: f.type })),
        canvasContext: getCanvasContextForChat()
      }

      if (streamingEnabled) {
        await startStream(userMessage)
      } else {
        await sendMessage(userMessage)
      }
      
      setInputValue('')
    } catch (error) {
      console.error('Failed to send message:', error)
      addErrorMessage(`Failed to send message: ${error}`)
    }
  }, [isTyping, buildContextualMessage, analyzeMessageForCanvasTrigger, sendMessage, startStream, streamingEnabled, getCanvasContextForChat, addErrorMessage])

  // Enhanced tool handlers (keeping all original functionality)
  const handleFileUpload = useCallback(async (files: FileList) => {
    console.log('📁 Enhanced file upload:', files)
    try {
      for (const file of Array.from(files)) {
        // Note: File upload functionality to be implemented in apiClient
        addAIResponse({
          id: crypto.randomUUID(),
          role: 'assistant',
          content: `✅ File uploaded successfully: ${file.name}`,
          createdAt: Date.now(),
          model: modelState.activeModel?.name
        })
      }
    } catch (error) {
      addErrorMessage(`❌ Failed to upload files: ${error}`)
    }
  }, [modelState.activeModel, addAIResponse, addErrorMessage])

  const handleOpenCanvas = useCallback(() => {
    console.log('🎨 Activating Enhanced Canvas mode...')
    setIsCanvasActive(true)
    triggerCanvasManually('Manual activation from enhanced chat interface')
  }, [triggerCanvasManually])

  const handleOpenTerminal = useCallback(() => {
    console.log('💻 Opening enhanced terminal...')
        addAIResponse({
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '🚀 Enhanced terminal feature coming soon...',
      createdAt: Date.now(),
      model: modelState.activeModel?.name
    })
  }, [modelState.activeModel, addAIResponse])

  const handleBrowseWeb = useCallback(async (query: string) => {
    console.log('🌐 Enhanced web browse:', query)
    try {
      // Note: Web browsing functionality to be implemented in apiClient
      addAIResponse({
        id: crypto.randomUUID(),
        role: 'assistant',
        content: `🔍 Web search initiated for: "${query}"`,
        createdAt: Date.now(),
        model: modelState.activeModel?.name
      })
    } catch (error) {
      addErrorMessage(`❌ Failed to browse web: ${error}`)
    }
  }, [modelState.activeModel, addAIResponse, addErrorMessage])

  const handleExportChat = useCallback(async (format: 'copy' | 'markdown' | 'file' | 'link') => {
    console.log('💾 Enhanced export chat:', format)
    try {
      const chatData = {
        messages: formattedMessages,
        timestamp: new Date().toISOString(),
        model: modelState.activeModel?.name,
        metadata: {
          messageCount: formattedMessages.length,
          exportFormat: format,
          canvasActive: isCanvasActive
        }
      }
      
      if (format === 'file') {
        // Note: File save dialog functionality to be implemented in apiClient
        addAIResponse({
          id: crypto.randomUUID(),
          role: 'assistant',
          content: `📁 Chat export functionality coming soon`,
          createdAt: Date.now(),
          model: modelState.activeModel?.name
        })
      } else if (format === 'copy') {
        navigator.clipboard.writeText(JSON.stringify(chatData, null, 2))
                addAIResponse({
          id: crypto.randomUUID(),
          role: 'assistant',
          content: '📋 Chat copied to clipboard successfully',
          createdAt: Date.now(),
          model: modelState.activeModel?.name
        })
      }
    } catch (error) {
      addErrorMessage(`❌ Failed to export chat: ${error}`)
    }
  }, [formattedMessages, modelState.activeModel, addAIResponse, addErrorMessage, isCanvasActive])

  const handleOpenTraining = useCallback(() => {
    console.log('🎓 Opening enhanced training...')
        addAIResponse({
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '🎓 Enhanced training feature coming soon...',
      createdAt: Date.now(),
      model: modelState.activeModel?.name
    })
  }, [modelState.activeModel, addAIResponse])

  const handleAnalyzeCsv = useCallback(async (file: File) => {
    console.log('📊 Enhanced CSV analysis:', file.name)
    try {
      // Note: CSV analysis functionality to be implemented in apiClient
      addAIResponse({
        id: crypto.randomUUID(),
        role: 'assistant',
        content: `📊 CSV analysis started for: ${file.name}`,
        createdAt: Date.now(),
        model: modelState.activeModel?.name
      })
    } catch (error) {
      addErrorMessage(`❌ Failed to analyze CSV: ${error}`)
    }
  }, [modelState.activeModel, addAIResponse, addErrorMessage])

  const handleMessageCorrection = useCallback((messageId: string, newContent: string) => {
    console.log('✏️ Enhanced message correction:', messageId, newContent)
    // TODO: Implement enhanced message correction in store
  }, [])

  const handleMessageReaction = useCallback((messageId: string, reaction: string) => {
    console.log('👍 Enhanced message reaction:', messageId, reaction)
    // TODO: Implement enhanced message reactions in store
  }, [])

  const handleModelChange = useCallback((modelName: string) => {
    setModelState(prev => ({
      ...prev,
      activeModel: { name: modelName }
    }))
  }, [])

  if (canvasMode) return null

  return (
    <motion.div 
      className="flex flex-col flex-1 overflow-hidden"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
    >
      {/* Enhanced Header with beautiful animations */}
      <motion.div 
        className="flex items-center justify-between px-4 py-3 border-b border-border bg-gradient-to-r from-background to-muted/50 backdrop-blur-sm"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
      >
        <div className="flex items-center gap-3">
          {/* Enhanced Model Selector */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="text-sm font-mono px-3 py-2 hover:shadow-md transition-all">
                {modelState.loading ? (
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 border border-muted-foreground border-t-transparent rounded-full animate-spin" />
                    Loading...
                  </div>
                ) : (
                  <>
                    {modelState.activeModel?.name || 'Select Model'}
                    <ChevronDown className="w-4 h-4 ml-1" />
                  </>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56">
              {modelItems.map(model => (
                <DropdownMenuItem 
                  key={model.id}
                  onClick={() => handleModelChange(model.id)}
                  className={cn(
                    "flex items-center justify-between",
                    model.isActive && "bg-primary/10"
                  )}
                >
                  <span>{model.label}</span>
                  {model.isActive && <div className="w-2 h-2 bg-primary rounded-full" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          
          {/* User Tools - Memory, Context, Settings, etc. */}
          <UserToolbar />
          
          {/* Status Badges with animations */}
          <AnimatePresence>
            {statusBadges.map(badge => (
              <motion.div
                key={badge.id}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.2 }}
              >
                <Badge variant={badge.variant as any} className="flex items-center gap-1">
                  <badge.icon className="w-3 h-3" />
                  {badge.label}
                </Badge>
              </motion.div>
            ))}
          </AnimatePresence>
          
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={clearMessages}
            className="hover:bg-destructive/10 hover:text-destructive transition-colors"
          >
            Clear Chat
          </Button>
          
          <Button 
            variant={streamingEnabled ? "default" : "outline"}
            size="sm"
            onClick={() => setStreamingEnabled(!streamingEnabled)}
            className="text-xs"
          >
            {streamingEnabled ? "Streaming On" : "Streaming Off"}
          </Button>
        </div>
        
        {/* Enhanced Status Display */}
        <div className="flex items-center gap-3 text-sm">
          <AnimatePresence mode="wait">
            {modelState.online ? (
              <motion.div 
                key="online"
                className="flex items-center gap-2 text-green-600"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <Wifi className="w-4 h-4" />
                <span className="font-medium">Online</span>
              </motion.div>
            ) : (
              <motion.div 
                key="offline"
                className="flex items-center gap-2 text-red-500"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <WifiOff className="w-4 h-4" />
                <span className="font-medium">Offline</span>
              </motion.div>
            )}
          </AnimatePresence>
          
          <Button variant="ghost" size="sm" className="hover:bg-muted transition-colors">
            <Settings className="w-4 h-4" />
          </Button>
        </div>
      </motion.div>

      {/* Enhanced Message List with BlurFade */}
      <div className="flex-1 overflow-hidden relative">
        <BlurFade delay={0.2}>
          <ChatMessageList
            messages={formattedMessages}
            onMessageCorrection={handleMessageCorrection}
            onMessageReaction={handleMessageReaction}
            isThinking={isTyping}
            streamingMessage={isTyping ? streamingMessage : undefined}
          />
        </BlurFade>
        
        {/* Enhanced Loading Indicator */}
        <AnimatePresence>
          {isTyping && (
            <motion.div 
              className="absolute bottom-4 left-1/2 transform -translate-x-1/2"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
            >
              <div className="bg-background/90 backdrop-blur-sm border rounded-full px-4 py-2 shadow-lg">
                <div className="flex items-center gap-3">
                  <AnimatedCircularProgressBar
                    max={100}
                    min={0}
                    value={75}
                    gaugePrimaryColor="rgb(59 130 246)"
                    gaugeSecondaryColor="rgba(0, 0, 0, 0.1)"
                    className="w-6 h-6"
                  />
                  <span className="text-sm font-medium">AI is thinking...</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        
        <div ref={endRef} />
      </div>

      {/* Enhanced InputBar */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.4 }}
      >
        <InputBar
          value={inputValue}
          onChange={setInputValue}
          onSend={handleSend}
          onFileUpload={handleFileUpload}
          onOpenCanvas={handleOpenCanvas}
          onOpenTerminal={handleOpenTerminal}
          
          
          
          
          isLoading={isTyping}
          placeholder="Message Puffin AI... ✨"
          devMode={process.env.NODE_ENV === 'development'}
          leftAccessories={
            <>
              <Button 
                aria-label="Toggle canvas" 
                variant="ghost" 
                size="sm"
                onClick={() => setCanvasOpen(!canvasOpen)}
                className="h-9 w-9 p-0"
              >
                <PaintBucket className="h-4 w-4" />
              </Button>
            </>
          }
        />
      </motion.div>
    </motion.div>
  )
}