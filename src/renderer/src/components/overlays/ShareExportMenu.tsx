import React, { useState } from 'react'
import { 
  Export, 
  FileText, 
  Copy,
  DotsThreeVertical,
  Trash
} from 'phosphor-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import { useMessageStore } from '@/stores/useMessageStore'

interface ShareExportMenuProps {
  hasMessages?: boolean
  onClearChat?: () => void
  className?: string
}

export default function ShareExportMenu({ hasMessages = false, onClearChat, className }: ShareExportMenuProps) {
  const [isExporting, setIsExporting] = useState(false)
  const [showClearDialog, setShowClearDialog] = useState(false)
  const { addToast } = useToast()
  const messageStore = useMessageStore()

  const exportAsJSON = async () => {
    setIsExporting(true)
    try {
      const data = messageStore.exportAsJSON()
      const blob = new Blob([JSON.stringify(data, null, 2)], { 
        type: 'application/json' 
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `puffin-chat-${new Date().toISOString().split('T')[0]}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      
      addToast({
        title: 'Export Successful',
        description: 'Chat exported as JSON file',
        type: 'success'
      })
    } catch (error) {
      addToast({
        title: 'Export Failed',
        description: 'Failed to export chat as JSON',
        type: 'error'
      })
    } finally {
      setIsExporting(false)
    }
  }

  const exportAsMarkdown = async () => {
    setIsExporting(true)
    try {
      const markdown = messageStore.exportAsMarkdown()
      const blob = new Blob([markdown], { type: 'text/markdown' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `puffin-chat-${new Date().toISOString().split('T')[0]}.md`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      
      addToast({
        title: 'Export Successful',
        description: 'Chat exported as Markdown file',
        type: 'success'
      })
    } catch (error) {
      addToast({
        title: 'Export Failed',
        description: 'Failed to export chat as Markdown',
        type: 'error'
      })
    } finally {
      setIsExporting(false)
    }
  }

  const copyLastResponse = async () => {
    try {
      const lastMessage = messageStore.getLastAssistantMessage()
      if (!lastMessage) {
        addToast({
          title: 'Nothing to Copy',
          description: 'No assistant response found',
          type: 'warning'
        })
        return
      }

      await navigator.clipboard.writeText(lastMessage.content)
      addToast({
        title: 'Copied',
        description: 'Last response copied to clipboard',
        type: 'success'
      })
    } catch (error) {
      addToast({
        title: 'Copy Failed',
        description: 'Failed to copy to clipboard',
        type: 'error'
      })
    }
  }

  const handleClearChat = () => {
    messageStore.clearMessages()
    onClearChat?.()
    setShowClearDialog(false)
    
    addToast({
      title: 'Chat Cleared',
      description: 'All messages removed',
      type: 'success'
    })
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={`h-8 w-8 p-0 ${className}`}
            title="Chat actions"
            disabled={isExporting}
          >
            <DotsThreeVertical className="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={exportAsJSON} disabled={isExporting || !hasMessages}>
            <Export className="w-4 h-4 mr-2" />
            Export chat (JSON)
          </DropdownMenuItem>
          
          <DropdownMenuItem onClick={exportAsMarkdown} disabled={isExporting || !hasMessages}>
            <FileText className="w-4 h-4 mr-2" />
            Export as Markdown
          </DropdownMenuItem>
          
          <DropdownMenuItem onClick={copyLastResponse} disabled={!hasMessages}>
            <Copy className="w-4 h-4 mr-2" />
            Copy last response
          </DropdownMenuItem>
          
          <DropdownMenuSeparator />
          
          <DropdownMenuItem 
            onClick={() => setShowClearDialog(true)}
            disabled={!hasMessages}
            className="text-red-600 hover:text-red-700"
          >
            <Trash className="w-4 h-4 mr-2" />
            Clear chat
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Clear Chat Confirmation Dialog */}
      <Dialog open={showClearDialog} onOpenChange={setShowClearDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear Chat</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p>Are you sure you want to clear this chat?</p>
            <p className="text-sm text-gray-500 mt-2">
              This action cannot be undone. All messages will be permanently removed.
            </p>
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowClearDialog(false)}
            >
              Cancel
            </Button>
            <Button 
              variant="destructive"
              onClick={handleClearChat}
            >
              Clear Chat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
