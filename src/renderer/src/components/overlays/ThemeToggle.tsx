import React from 'react'
import { Sun, Moon, Monitor } from 'phosphor-react'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from '@/components/ui/tooltip'
import { useThemeStore } from '@/stores/useThemeStore'
import { cn } from '@/lib/utils'

interface ThemeToggleProps {
  className?: string
}

export default function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, toggle } = useThemeStore()

  const getIcon = () => {
    switch (theme) {
      case 'light': return <Sun className="w-4 h-4" />
      case 'dark': return <Moon className="w-4 h-4" />
      case 'system': return <Monitor className="w-4 h-4" />
      default: return <Monitor className="w-4 h-4" />
    }
  }

  const getThemeLabel = () => {
    switch (theme) {
      case 'light': return 'Light Mode'
      case 'dark': return 'Dark Mode'
      case 'system': return 'System Theme'
      default: return 'System Theme'
    }
  }

  const getNextTheme = () => {
    switch (theme) {
      case 'light': return 'dark'
      case 'dark': return 'system'
      case 'system': return 'light'
      default: return 'light'
    }
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            onClick={toggle}
            className={cn('h-8 w-8 p-0', className)}
          >
            {getIcon()}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <div className="text-center">
            <p className="font-medium">
              Current: {getThemeLabel()}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Click to switch to {getNextTheme()} mode
            </p>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
