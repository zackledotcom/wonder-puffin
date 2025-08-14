import * as TooltipPrimitive from '@radix-ui/react-tooltip';

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger; // use asChild at call sites: <TooltipTrigger asChild><IconButton .../></TooltipTrigger>
export const TooltipContent = TooltipPrimitive.Content;