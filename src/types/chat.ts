export type Chat = {};
export type Message = {
    id: string;
    type: string;
    content: string;
    timestamp: number;
};
export type MemorySummary = {
    timestamp: number;
    keyFacts: any[];
    topics: any[];
    summary: string;
};
export type MemoryStore = {
    expiresAt: number;
    expired: boolean;
    memoryVersion: string;
    needsMigration: boolean;
    summaries: any[];
    maxSummaries: number;
    enabled: boolean;
    settings: {
        enabled: boolean;
        retentionDays: number;
        maxSummaries: number;
        version: string;
        lastTruncatedAt?: number;
        compressionLevel: number;
    };
};