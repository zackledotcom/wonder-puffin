import React, { useState } from 'react'
import { Gear, X } from 'phosphor-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '@/components/ui/tabs'

interface SettingsModalProps {
  onClose?: () => void
}

export default function SettingsModal({ onClose }: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState('general')
  const [isOpen, setIsOpen] = useState(false)

  const handleClose = () => {
    setIsOpen(false)
    onClose?.()
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <Gear className="w-4 h-4" />
          Settings
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg">
              <Gear className="w-5 h-5 text-white" />
            </div>
            <span>Settings</span>
            <Button 
              variant="ghost" 
              size="sm" 
              className="ml-auto" 
              onClick={handleClose}
            >
              <X className="w-4 h-4" />
            </Button>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-hidden">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full flex flex-col">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="general">General</TabsTrigger>
              <TabsTrigger value="models">Models</TabsTrigger>
              <TabsTrigger value="tools">Tools</TabsTrigger>
              <TabsTrigger value="system">System</TabsTrigger>
            </TabsList>

            <div className="flex-1 overflow-auto mt-4">
              <TabsContent value="general" className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold mb-4">General Settings</h3>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium">Auto-save conversations</h4>
                        <p className="text-sm text-gray-500">Automatically save chat history</p>
                      </div>
                      <Button variant="outline" size="sm">Toggle</Button>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium">Debug mode</h4>
                        <p className="text-sm text-gray-500">Show additional debugging information</p>
                      </div>
                      <Button variant="outline" size="sm">Toggle</Button>
                    </div>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="models" className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold mb-4">Model Configuration</h3>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <p className="text-sm text-blue-700">
                      Model-specific settings are now configured inline in the top bar. 
                      Click the gear icon next to any model selector to adjust parameters.
                    </p>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="tools" className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold mb-4">Tool Settings</h3>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium">Internet access</h4>
                        <p className="text-sm text-gray-500">Allow AI to search the web</p>
                      </div>
                      <Button variant="outline" size="sm">Managed in top bar</Button>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium">Memory system</h4>
                        <p className="text-sm text-gray-500">Enable conversation memory</p>
                      </div>
                      <Button variant="outline" size="sm">Managed in top bar</Button>
                    </div>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="system" className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold mb-4">System Information</h3>
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-gray-50 p-4 rounded-lg">
                        <h4 className="font-medium">Ollama Status</h4>
                        <p className="text-sm text-gray-600">Service connection status</p>
                      </div>
                      
                      <div className="bg-gray-50 p-4 rounded-lg">
                        <h4 className="font-medium">ChromaDB Status</h4>
                        <p className="text-sm text-gray-600">Vector database status</p>
                      </div>
                    </div>
                  </div>
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  )
}
