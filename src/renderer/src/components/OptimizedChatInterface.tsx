import React from 'react';

const OptimizedChatInterface: React.FC<{ className?: string }> = ({ className = '' }) => {
  return (
    <div className={`flex h-full w-full flex-col ${className}`}>
      <div className="flex-1 flex items-center justify-center">
        <h1 className="text-2xl">Puffin AI Assistant</h1>
      </div>
    </div>
  );
};

export default OptimizedChatInterface;