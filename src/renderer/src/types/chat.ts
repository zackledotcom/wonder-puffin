export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: number;
  isStreaming?: boolean;
  model?: string;
  latency?: number;
  error?: boolean;
  tokens?: number;
  attachments?: Array<{ name: string; size: number; type: string; }>;
  contextFiles?: Array<{ name: string; size: number; type: string; }>;
  canvasContext?: string | null | undefined;
  metadata?: {
    model?: string | undefined;
    tokens?: number;
    corrected?: boolean;
    hasCodeBlocks?: boolean;
    canvasContext?: any;
  };
}
