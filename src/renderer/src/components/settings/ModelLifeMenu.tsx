import React, { useState } from 'react'
import { 
  DownloadSimple, 
  Trash, 
  FolderOpen,
  DotsThreeVertical 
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useModelStore } from '@/stores/useModelStore'

interface ModelLifeMenuProps {
  currentModel?: string
  onComplete?: () => void
}

export default function ModelLifeMenu({ currentModel, onComplete }: ModelLifeMenuProps) {
  const [showPullDialog, setShowPullDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [pullModelName, setPullModelName] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const { addToast } = useToast()
  const { refreshModels } = useModelStore()

  const handlePullModel = async () => {
    if (!pullModelName.trim()) return
    
    setIsLoading(true)
    try {
      const success = await window.api.pullModel(pullModelName)
      if (success) {
        addToast({
          title: 'Model Downloaded',
          description: `Successfully pulled ${pullModelName}`,
          type: 'success'
        })
        await refreshModels()
        onComplete?.()
        setShowPullDialog(false)
        setPullModelName('')
      } else {
        throw new Error('Pull operation failed')
      }
    } catch (error) {
      addToast({
        title: 'Download Failed',
        description: `Failed to pull ${pullModelName}: ${error.message || 'Unknown error'}`,
        type: 'error'
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteModel = async () => {
    if (!currentModel) return
    
    setIsLoading(true)
    try {
      const success = await window.api.deleteModel(currentModel)
      if (success) {
        addToast({
          title: 'Model Deleted',
          description: `Successfully deleted ${currentModel}`,
          type: 'success'
        })
        await refreshModels()
        onComplete?.()
        setShowDeleteDialog(false)
      } else {
        throw new Error('Delete operation failed')
      }
    } catch (error) {
      addToast({
        title: 'Delete Failed',
        description: `Failed to delete ${currentModel}: ${error.message || 'Unknown error'}`,
        type: 'error'
      })
    } finally {
      setIsLoading(false)
    }
  }

  const openModelDirectory = async () => {
    try {
      if (window.api?.system?.openModelDirectory) {
        await window.api.system.openModelDirectory()
      } else {
        addToast({
          title: 'Not Available',
          description: 'Model directory access not implemented',
          type: 'warning'
        })
      }
    } catch (error) {
      addToast({
        title: 'Error',
        description: 'Failed to open model directory',
        type: 'error'
      })
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            title="Manage models"
          >
            <DotsThreeVertical className="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={() => setShowPullDialog(true)}>
            <DownloadSimple className="w-4 h-4 mr-2" />
            Pull model...
          </DropdownMenuItem>
          
          {currentModel && (
            <DropdownMenuItem 
              onClick={() => setShowDeleteDialog(true)}
              className="text-red-600 hover:text-red-700"
            >
              <Trash className="w-4 h-4 mr-2" />
              Delete model...
            </DropdownMenuItem>
          )}
          
          <DropdownMenuSeparator />
          
          <DropdownMenuItem onClick={openModelDirectory}>
            <FolderOpen className="w-4 h-4 mr-2" />
            Open model directory
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Pull Model Dialog */}
      <Dialog open={showPullDialog} onOpenChange={setShowPullDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pull New Model</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Label htmlFor="model-name">Model Name</Label>
            <Input
              id="model-name"
              value={pullModelName}
              onChange={(e) => setPullModelName(e.target.value)}
              placeholder="e.g., llama3:latest, mistral:7b"
              className="mt-2"
            />
            <p className="text-sm text-gray-500 mt-2">
              Enter the model name as it appears in the Ollama model registry
            </p>
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowPullDialog(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button 
              onClick={handlePullModel}
              disabled={!pullModelName.trim() || isLoading}
            >
              {isLoading ? 'Downloading...' : 'Pull Model'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Model Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Model</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p>Are you sure you want to delete <strong>{currentModel}</strong>?</p>
            <p className="text-sm text-gray-500 mt-2">
              This action cannot be undone and will free up disk space.
            </p>
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowDeleteDialog(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button 
              variant="destructive"
              onClick={handleDeleteModel}
              disabled={isLoading}
            >
              {isLoading ? 'Deleting...' : 'Delete Model'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
