// src/renderer/src/stores/enhancedMessageStore.ts - Updated to use typed API
import { create } from 'zustand'
import { apiClient } from '@/services/apiClient'
import { useOllamaStore } from './useOllamaStore'

import { Message } from '@/types/chat';

interface EnhancedMessageState {
  messages: Message[]
  isTyping: boolean
  
  // Streaming state
  isStreaming: boolean
  currentStreamId: string | undefined
  
  // Google-style session tracking
  sessionId: string
  sessionStartTime: Date
  totalMessages: number
  averageLatency: number
  
  // Actions
  sendMessage: (message: Message | string) => Promise<void>
  startStream: (userMessage: Message) => Promise<void>
  stopStream: () => Promise<void>
  addUserMessage: (message: Message) => void
  addAIResponse: (message: Message | { id: string, role: 'assistant', content: string }) => void
  addErrorMessage: (error: string) => void
  clearMessages: () => void
  setIsTyping: (typing: boolean) => void
  
  // Session management
  startNewSession: () => void
  getSessionMetrics: () => { duration: number, messageCount: number, avgLatency: number }
}

export const useEnhancedMessageStore = create<EnhancedMessageState>((set, get) => ({
  // State
  messages: [],
  isTyping: false,
  isStreaming: false,
  currentStreamId: undefined,
  sessionId: `session_${Date.now()}`,
  sessionStartTime: new Date(),
  totalMessages: 0,
  averageLatency: 0,

  addUserMessage: (message: Message) => {
    set((state) => ({
      messages: [...state.messages, message],
      totalMessages: state.totalMessages + 1
    }))
  },

  startStream: async (userMessage: Message) => {
    const { addUserMessage, addAIResponse, setIsTyping } = get()
    const ollamaStore = useOllamaStore.getState() as any
    const model = (ollamaStore.currentModel ?? ollamaStore.selectedModel ?? ollamaStore.models?.[0]?.name) ?? 'llama3.1'
    set({ isStreaming: true })
    addUserMessage(userMessage)

    const buffer: string[] = []
    const onChunk = (chunk: { text?: string }) => {
      if (!chunk?.text) return
      buffer.push(chunk.text)
      addAIResponse({ id: 'streaming', role: 'assistant', content: buffer.join('') })
    }

    const onComplete = () => {
      set({ isStreaming: false, currentStreamId: undefined })
      setIsTyping(false)
    }

    const onError = (err: unknown) => {
      console.error('stream error', err)
      set({ isStreaming: false, currentStreamId: undefined })
      setIsTyping(false)
    }

    // register listeners once per stream
    apiClient.onStreamChunk(onChunk)
    apiClient.onStreamComplete(onComplete)
    apiClient.onStreamError(onError)

    setIsTyping(true)
    const res = await apiClient.startStream({
      message: userMessage.content,
      model,
      temperature: 0.7,
      maxTokens: 2000
    })
    // extract stream id from ResultEnvelope.data
    const streamId = (res as any)?.data?.streamId || (res as any)?.data?.id || (res as any)?.id
    set({ currentStreamId: streamId })
  },

  stopStream: async () => {
    const id = get().currentStreamId
    try { await apiClient.stopStream(id) } catch {}
    set({ isStreaming: false, currentStreamId: undefined })
  },

  // Enhanced sendMessage - now handles AI calls via typed API
  sendMessage: async (messageInput: Message | string) => {
    // Handle both string and Message object input
    let userMessage: Message
    
    if (typeof messageInput === 'string') {
      // Legacy string input - create message object
      userMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: messageInput,
        createdAt: Date.now()
      }
    } else {
      // New Message object input
      userMessage = messageInput
    }

    // Add user message to state
    get().addUserMessage(userMessage)

    // If it's a user message, trigger AI response
    if (userMessage.role === 'user') {
      const { setIsTyping, addAIResponse, addErrorMessage } = get()
      
      try {
        setIsTyping(true)
        const startTime = Date.now()
        
        // Use model from Ollama store
        const ollamaStore = useOllamaStore.getState() as any
        const model = (ollamaStore.currentModel ?? ollamaStore.selectedModel ?? ollamaStore.models?.[0]?.name) ?? 'llama3.1'
        
        // Call AI via apiClient
        const response = await apiClient.chatOnce({
          message: userMessage.content,
          model,
          temperature: 0.7,
          maxTokens: 2000
        })

        const latency = Date.now() - startTime

        addAIResponse({
          id: crypto.randomUUID(),
          role: 'assistant',
          content: response,
          createdAt: Date.now(),
          latency,
          model
        })
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
        console.error('Enhanced message store AI call failed:', error)
        get().addErrorMessage(`Failed to get AI response: ${errorMessage}`)
      } finally {
        setIsTyping(false)
      }
    }
  },

  addAIResponse: (messageInput: Message | { id: string, role: 'assistant', content: string }) => {
    let message: Message
    
    if ('createdAt' in messageInput) {
      // It's already a Message object
      message = messageInput
    } else {
      // It's just the minimal object, create full Message
      message = {
        id: messageInput.id || crypto.randomUUID(),
        role: 'assistant',
        content: messageInput.content,
        createdAt: Date.now()
      }
    }
    
    set((state) => {
      // Find and replace existing message with same ID if it exists (for streaming updates)
      const existingIndex = state.messages.findIndex(m => m.id === message.id)
      
      let newMessages
      if (existingIndex >= 0) {
        newMessages = [...state.messages]
        newMessages[existingIndex] = message
      } else {
        newMessages = [...state.messages, message]
      }
      
      const newLatency = message.latency || 0
      const newAverage = state.averageLatency > 0 
        ? (state.averageLatency + newLatency) / 2 
        : newLatency

      return {
        messages: newMessages,
        isTyping: false,
        averageLatency: newAverage
      }
    })
  },

  addErrorMessage: (error: string) => {
    const message: Message = {
      id: crypto.randomUUID(),
      role: 'system',
      content: `Error: ${error}`,
      createdAt: Date.now(),
      error: true
    }
    
    set((state) => ({
      messages: [...state.messages, message],
      isTyping: false
    }))
  },

  clearMessages: () => set({
    messages: [],
    totalMessages: 0,
    averageLatency: 0
  }),

  setIsTyping: (typing: boolean) => set({ isTyping: typing }),

  startNewSession: () => set({
    sessionId: `session_${Date.now()}`,
    sessionStartTime: new Date(),
    messages: [],
    totalMessages: 0,
    averageLatency: 0
  }),

  getSessionMetrics: () => {
    const state = get()
    return {
      duration: Date.now() - state.sessionStartTime.getTime(),
      messageCount: state.totalMessages,
      avgLatency: state.averageLatency
    }
  }
}))