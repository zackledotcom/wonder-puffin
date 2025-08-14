import React, { useState } from 'react'
import { Gear, Thermometer, Brain } from 'phosphor-react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover'
import { Slider } from '@/components/ui/slider'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { useModelStore } from '@/stores/useModelStore'

interface ModelSettingsInlineProps {
  modelName: string
  className?: string
}

export default function ModelSettingsInline({ modelName, className }: ModelSettingsInlineProps) {
  const { getModelSettings, setModelSettings } = useModelStore()
  const [isOpen, setIsOpen] = useState(false)
  
  // Get current settings for this model
  const currentSettings = getModelSettings(modelName)
  const settings = {
    temperature: currentSettings.temperature || 0.7,
    top_p: currentSettings.top_p || 0.9,
    frequency_penalty: currentSettings.frequency_penalty || 0,
    presence_penalty: currentSettings.presence_penalty || 0,
    context_length: currentSettings.context_length || 4096
  }

  const updateSetting = (key: string, value: number) => {
    const newSettings = { ...currentSettings, [key]: value }
    setModelSettings(modelName, newSettings)
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={`h-8 w-8 p-0 ${className}`}
          title={`Model settings for ${modelName}`}
        >
          <Gear className="w-4 h-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="end">
        <div className="space-y-4">
          <div className="flex items-center gap-2 border-b pb-2">
            <Brain className="w-4 h-4" />
            <h4 className="font-medium">Model Settings</h4>
          </div>
          
          {/* Temperature */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1">
                <Thermometer className="w-3 h-3" />
                Temperature
              </Label>
              <span className="text-sm text-gray-500">{settings.temperature}</span>
            </div>
            <Slider
              value={[settings.temperature]}
              onValueChange={([value]) => updateSetting('temperature', value)}
              min={0}
              max={2}
              step={0.1}
              className="w-full"
            />
          </div>

          {/* Top P */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Top P</Label>
              <span className="text-sm text-gray-500">{settings.top_p}</span>
            </div>
            <Slider
              value={[settings.top_p]}
              onValueChange={([value]) => updateSetting('top_p', value)}
              min={0}
              max={1}
              step={0.05}
              className="w-full"
            />
          </div>

          {/* Frequency Penalty */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Frequency Penalty</Label>
              <span className="text-sm text-gray-500">{settings.frequency_penalty}</span>
            </div>
            <Slider
              value={[settings.frequency_penalty]}
              onValueChange={([value]) => updateSetting('frequency_penalty', value)}
              min={0}
              max={2}
              step={0.1}
              className="w-full"
            />
          </div>

          {/* Presence Penalty */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Presence Penalty</Label>
              <span className="text-sm text-gray-500">{settings.presence_penalty}</span>
            </div>
            <Slider
              value={[settings.presence_penalty]}
              onValueChange={([value]) => updateSetting('presence_penalty', value)}
              min={0}
              max={2}
              step={0.1}
              className="w-full"
            />
          </div>

          {/* Context Length */}
          <div className="space-y-2">
            <Label>Context Length</Label>
            <Input
              type="number"
              value={settings.context_length}
              onChange={(e) => updateSetting('context_length', parseInt(e.target.value) || 4096)}
              min={512}
              max={32768}
              step={512}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
