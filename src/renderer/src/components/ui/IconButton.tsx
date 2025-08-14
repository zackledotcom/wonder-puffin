import React, { forwardRef } from 'react';

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & { 
  size?: 'sm' | 'md' | 'lg' 
};

export const IconButton = forwardRef<HTMLButtonElement, Props>(function IconButton(
  { size = 'md', className, ...rest }, ref
) {
  // decision: forward the ref to the actual button to satisfy Radix Slot/clone
  const sizes = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-10 w-10' : 'h-9 w-9';
  return (
    <button 
      ref={ref} 
      type="button" 
      className={`inline-flex items-center justify-center ${sizes} ${className ?? ''}`} 
      {...rest} 
    />
  );
});