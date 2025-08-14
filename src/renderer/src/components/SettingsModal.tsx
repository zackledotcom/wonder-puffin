import * as Dialog from '@radix-ui/react-dialog';
import React from 'react';

type Props = {
  open: boolean;
  onOpenChange?: (open: boolean) => void; // correct Radix signature
  onClose?: () => void;                   // optional: fire only on close
  children?: React.ReactNode;
};

export function SettingsModal({ open, onOpenChange, onClose, children }: Props): JSX.Element {
  const handleOpenChange = (next: boolean) => {
    onOpenChange?.(next);
    if (!next) onClose?.();
  };
  
  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/40 data-[state=open]:animate-in data-[state=closed]:animate-out" />
        <Dialog.Content 
          aria-describedby={undefined} 
          className="fixed left-1/2 top-1/2 w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-background p-6 shadow-2xl focus:outline-none"
        >
          <Dialog.Title className="text-xl font-semibold">Settings</Dialog.Title>
          <Dialog.Description>Configure models, memory, and system behavior.</Dialog.Description>
          {children}
          <Dialog.Close asChild>
            <button className="mt-4 px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded">
              Close
            </button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}