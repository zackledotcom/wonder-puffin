export type Diagnostics = {
  timestamp: number;
  uptime: number;
  memory: NodeJS.MemoryUsage;
  cpu: NodeJS.CpuUsage;
  platform: NodeJS.Platform;
  arch: string;
  nodeVersion: string;
  servicePools?: {
    status: 'healthy' | 'error';
    stats?: any;
    error?: string;
  };
  telemetry?: {
    status: 'healthy' | 'error';
    stats?: any;
    error?: string;
  };
};
