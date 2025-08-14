import { create } from 'zustand'

interface Message {
  id: string
  type: 'user' | 'assistant'
  content: string
  timestamp: Date
  model?: string
}

interface MessageStore {
  messages: Message[]
  
  // Actions
  sendMessage: (message: Message) => void
  clearMessages: () => void
  
  // Export functions
  exportAsJSON: () => any
  exportAsMarkdown: () => string
  getLastAssistantMessage: () => Message | null
}

export const useMessageStore = create<MessageStore>((set, get) => ({
  messages: [],
  
  sendMessage: (message: Message) => {
    set((state) => ({
      messages: [...state.messages, message]
    }))
  },
  
  clearMessages: () => {
    set({ messages: [] })
  },
  
  exportAsJSON: () => {
    const { messages } = get()
    return {
      exportedAt: new Date().toISOString(),
      messageCount: messages.length,
      messages: messages.map(msg => ({
        ...msg,
        timestamp: msg.timestamp.toISOString()
      }))
    }
  },
  
  exportAsMarkdown: () => {
    const { messages } = get()
    const header = `# Puffin Chat Export\n\nExported on: ${new Date().toLocaleString()}\nTotal messages: ${messages.length}\n\n---\n\n`
    
    const content = messages.map(msg => {
      const timestamp = msg.timestamp.toLocaleString()
      const role = msg.type === 'user' ? '**User**' : '**Assistant**'
      const model = msg.model ? ` (${msg.model})` : ''
      
      return `## ${role}${model}\n*${timestamp}*\n\n${msg.content}\n\n---\n`
    }).join('\n')
    
    return header + content
  },
  
  getLastAssistantMessage: () => {
    const { messages } = get()
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].type === 'assistant') {
        return messages[i]
      }
    }
    return null
  }
}))
