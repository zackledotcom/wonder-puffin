// Enhanced InputBar component with left accessories slot
import React from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Send } from 'lucide-react'
import { cn } from '@/lib/utils'

interface InputBarProps {
  value: string
  onChange: (value: string) => void
  onSend: (message: string) => void
  onFileUpload?: (files: FileList) => void
  onOpenCanvas?: () => void
  onOpenTerminal?: () => void
  
  
  
  
  isLoading?: boolean
  placeholder?: string
  className?: string
  devMode?: boolean
  leftAccessories?: React.ReactNode
}

export default function InputBar({
  value,
  onChange,
  onSend,
  isLoading = false,
  placeholder = "Type a message...",
  className,
  leftAccessories,
  ...otherProps
}: InputBarProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (value.trim() && !isLoading) {
      onSend(value.trim())
      onChange('')
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  return (
    <form onSubmit={handleSubmit} className={cn("flex gap-2 p-4", className)}>
      {/* Left Accessories Slot */}
      {leftAccessories && (
        <div className="flex items-center gap-2 mr-2 shrink-0" style={{ minWidth: 'auto' }}>
          {leftAccessories}
        </div>
      )}
      
      {/* Main Input Area */}
      <div className="flex-1 relative">
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={isLoading}
          className="min-h-[44px] max-h-32 resize-none pr-12 py-3"
          rows={1}
          tabIndex={0}
        />
      </div>

      {/* Send Button */}
      <Button 
        type="submit" 
        disabled={isLoading || !value.trim()}
        size="sm"
        className="h-11 px-4"
        tabIndex={0}
        aria-label="Send message"
      >
        <Send className="h-4 w-4" />
      </Button>
    </form>
  )
}