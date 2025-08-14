import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FolderOpen, FileText } from 'lucide-react';
import { useContextStore } from '@/stores/useContextStore';
import ContextManagerModal from './ContextManagerModal';

export function ContextSelector() {
  const [modalOpen, setModalOpen] = useState(false);
  const { files } = useContextStore();

  const indexedCount = files.filter(f => f.status === 'indexed').length;
  const pendingCount = files.filter(f => f.status === 'pending').length;
  const hasPending = pendingCount > 0;

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setModalOpen(true)}
        className="h-9 px-2 gap-1.5"
        aria-label="Open context manager"
      >
        <FolderOpen className="h-4 w-4" />
        
        {indexedCount > 0 && (
          <Badge variant="secondary" className="h-5 px-1.5 text-xs">
            {indexedCount}
          </Badge>
        )}
        
        {hasPending && (
          <div className="w-1.5 h-1.5 bg-orange-500 rounded-full" aria-label={`${pendingCount} files pending`} />
        )}
      </Button>

      <ContextManagerModal 
        open={modalOpen} 
        onClose={() => setModalOpen(false)} 
      />
    </>
  );
}
