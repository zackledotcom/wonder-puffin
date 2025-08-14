import React from 'react'
import { Globe, WifiSlash } from 'phosphor-react'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from '@/components/ui/tooltip'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { cn } from '@/lib/utils'

interface InternetToggleProps {
  className?: string
}

export default function InternetToggle({ className }: InternetToggleProps) {
  const { internetEnabled, setInternetEnabled } = useSettingsStore()

  const handleToggle = () => {
    setInternetEnabled(!internetEnabled)
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleToggle}
            className={cn(
              'h-8 w-8 p-0',
              internetEnabled ? 'text-green-600 hover:text-green-700' : 'text-red-500 hover:text-red-600',
              className
            )}
          >
            {internetEnabled ? (
              <Globe className="w-4 h-4" />
            ) : (
              <WifiSlash className="w-4 h-4" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <div className="text-center">
            <p className="font-medium">
              Internet Access: {internetEnabled ? 'Enabled' : 'Disabled'}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {internetEnabled 
                ? 'AI can search the web and access online resources'
                : 'AI limited to local knowledge only'
              }
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Click to {internetEnabled ? 'disable' : 'enable'}
            </p>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
