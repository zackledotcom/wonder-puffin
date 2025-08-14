import { tool } from "@langchain/core/tools";
import { z } from "zod";
import SecureAPI from "./secure-api";

/**
 * AGENT INTEGRATION - SECURITY MIGRATION IN PROGRESS
 * 
 * ⚠️  Many functions in this file are temporarily disabled during security hardening.
 * TODO: Add additional channels to secure API for:
 * - File write operations
 * - File search operations  
 * - File move operations
 * - Code generation
 * - Model pulling
 * - Model info
 * 
 * These will be re-enabled once the secure channels are implemented.
 */

// Interface for IPC communication results
interface IPCResult {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * File System Tool Integration
 * Connects to the main process file-system-handlers
 */
export const createFileSystemTool = () => {
  return tool(
    async ({ action, path, content, query }: { 
      action: string; 
      path?: string; 
      content?: string; 
      query?: string; 
    }) => {
      try {
        let result: IPCResult;
        
        switch (action) {
          case "read":
            if (!path) throw new Error("Path is required for read operation");
            result = await SecureAPI.readFile(path);
            break;
            
          case "write":
            // Note: Write functionality not available in secure API
            // This would need to be added to the secure channel list
            throw new Error("Write operation not available in secure API");
            
          case "list":
            if (!path) throw new Error("Path is required for list operation");
            result = await SecureAPI.listDirectory(path);
            break;
            
          case "search":
            // Note: Search functionality not available in secure API
            // This would need to be added to the secure channel list
            throw new Error("Search operation not available in secure API");
            
          case "move":
            // Note: Move functionality not available in secure API
            // This would need to be added to the secure channel list
            throw new Error("Move operation not available in secure API");
            
          default:
            throw new Error(`Unsupported file operation: ${action}`);
        }
        
        if (result.success) {
          return typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2);
        } else {
          return `Error: ${result.error || 'Unknown error occurred'}`;
        }
      } catch (error) {
        return `File operation failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
      }
    },
    {
      name: "file_system",
      description: "Perform file system operations. Actions: 'read' (requires path), 'write' (requires path and content), 'list' (requires path), 'search' (requires path and query), 'move' (requires path as source and content as destination).",
      schema: z.object({
        action: z.enum(["read", "write", "list", "search", "move"]),
        path: z.string().optional(),
        content: z.string().optional(),
        query: z.string().optional(),
      }),
    }
  );
};

/**
 * Code Generation Tool Integration  
 * Connects to the main process code-generation-handlers
 */
export const createCodeGenerationTool = () => {
  return tool(
    async ({ language, description, complexity, type }: { 
      language: string; 
      description: string; 
      complexity?: string; 
      type?: string; 
    }) => {
      try {
        // Note: Code generation not available in secure API
        // This would need to be added to the secure channel list
        throw new Error("Code generation not available in secure API");
        
        if (result.success) {
          return result.data || 'Code generated successfully';
        } else {
          return `Code generation failed: ${result.error || 'Unknown error'}`;
        }
      } catch (error) {
        return `Code generation error: ${error instanceof Error ? error.message : 'Unknown error'}`;
      }
    },
    {
      name: "code_generator",
      description: "Generate code in various programming languages. Specify language, description of what to create, complexity level, and type of code.",
      schema: z.object({
        language: z.string().describe("Programming language (e.g., javascript, python, rust, etc.)"),
        description: z.string().describe("Detailed description of what code to generate"),
        complexity: z.enum(["simple", "medium", "complex"]).optional(),
        type: z.enum(["function", "class", "module", "script", "component"]).optional(),
      }),
    }
  );
};

/**
 * Ollama Model Management Tool Integration
 * Connects to the main process ollama handlers
 */
export const createOllamaModelTool = () => {
  return tool(
    async ({ action, modelName, prompt }: { 
      action: string; 
      modelName?: string; 
      prompt?: string; 
    }) => {
      try {
        let result: IPCResult;
        
        switch (action) {
          case "list":
            result = await SecureAPI.getOllamaModels();
            break;
            
          case "pull":
            // Note: Pull model not available in secure API
            throw new Error("Pull model operation not available in secure API");
            
          case "info":
            // Note: Model info not available in secure API  
            throw new Error("Model info operation not available in secure API");
            
          case "generate":
            if (!modelName || !prompt) {
              throw new Error("Model name and prompt are required for generate operation");
            }
            result = await SecureAPI.chatWithAI({
              message: prompt,
              model: modelName
            });
            break;
            
          case "status":
            result = await SecureAPI.checkOllamaStatus();
            break;
            
          default:
            throw new Error(`Unsupported Ollama operation: ${action}`);
        }
        
        if (result.success) {
          return typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2);
        } else {
          return `Ollama operation failed: ${result.error || 'Unknown error'}`;
        }
      } catch (error) {
        return `Ollama error: ${error instanceof Error ? error.message : 'Unknown error'}`;
      }
    },
    {
      name: "ollama_models",
      description: "Manage Ollama models and generate text. Actions: 'list' (show available models), 'pull' (download model), 'info' (model details), 'generate' (generate text), 'status' (check Ollama status).",
      schema: z.object({
        action: z.enum(["list", "pull", "info", "generate", "status"]),
        modelName: z.string().optional(),
        prompt: z.string().optional(),
      }),
    }
  );
};

/**
 * ChromaDB Integration Tool
 * Connects to the main process chroma handlers
 */
export const createChromaTool = () => {
  return tool(
    async ({ action, query, documents, collectionName }: { 
      action: string; 
      query?: string; 
      documents?: string[]; 
      collectionName?: string; 
    }) => {
      try {
        let result: IPCResult;
        
        switch (action) {
          case "query":
            // SECURITY MIGRATION: ChromaDB operations temporarily disabled
            // TODO: Add secure ChromaDB channels to secure API
            throw new Error("ChromaDB search temporarily disabled during security migration");
            break;
            
          case "add":
            // SECURITY MIGRATION: ChromaDB operations temporarily disabled
            // TODO: Add secure ChromaDB channels to secure API
            throw new Error("ChromaDB add temporarily disabled during security migration");
            break;
            
          case "collections":
            // SECURITY MIGRATION: ChromaDB operations temporarily disabled
            throw new Error("ChromaDB collections temporarily disabled during security migration");
            break;
            
          case "delete":
            // SECURITY MIGRATION: ChromaDB operations temporarily disabled
            throw new Error("ChromaDB delete temporarily disabled during security migration");
            break;
            
          case "status":
            result = await SecureAPI.checkChromaStatus();
            break;
            
          default:
            throw new Error(`Unsupported ChromaDB operation: ${action}`);
        }
        
        if (result.success) {
          return typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2);
        } else {
          return `ChromaDB operation failed: ${result.error || 'Unknown error'}`;
        }
      } catch (error) {
        return `ChromaDB error: ${error instanceof Error ? error.message : 'Unknown error'}`;
      }
    },
    {
      name: "chroma_db",
      description: "Interact with ChromaDB vector database. Actions: 'query' (search documents), 'add' (add documents), 'collections' (list collections), 'delete' (delete collection), 'status' (check ChromaDB status).",
      schema: z.object({
        action: z.enum(["query", "add", "collections", "delete", "status"]),
        query: z.string().optional(),
        documents: z.array(z.string()).optional(),
        collectionName: z.string().optional(),
      }),
    }
  );
};

/**
 * System Information Tool
 * Gets system information and running processes
 */
export const createSystemInfoTool = () => {
  return tool(
    async ({ action, processName }: { action: string; processName?: string }) => {
      try {
        let result: IPCResult;
        
        switch (action) {
          case "processes":
            // SECURITY MIGRATION: System process info temporarily disabled
            throw new Error("System process info temporarily disabled during security migration");
            break;
            
          case "info":
            // SECURITY MIGRATION: System info temporarily disabled  
            throw new Error("System info temporarily disabled during security migration");
            break;
            
          case "memory":
            result = await SecureAPI.getMemoryStats();
            break;
            
          case "find-process":
            // SECURITY MIGRATION: Process finding temporarily disabled
            throw new Error("Process finding temporarily disabled during security migration");
            break;
            
          default:
            throw new Error(`Unsupported system operation: ${action}`);
        }
        
        if (result.success) {
          return typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2);
        } else {
          return `System operation failed: ${result.error || 'Unknown error'}`;
        }
      } catch (error) {
        return `System error: ${error instanceof Error ? error.message : 'Unknown error'}`;
      }
    },
    {
      name: "system_info",
      description: "Get system information and process details. Actions: 'processes' (list running processes), 'info' (system information), 'memory' (memory usage), 'find-process' (find specific process).",
      schema: z.object({
        action: z.enum(["processes", "info", "memory", "find-process"]),
        processName: z.string().optional(),
      }),
    }
  );
};

/**
 * Canvas/Drawing Tool Integration
 * Connects to canvas handlers for drawing operations
 */
export const createCanvasTool = () => {
  return tool(
    async ({ action, data }: { action: string; data?: any }) => {
      try {
        let result: IPCResult;
        
        switch (action) {
          case "create":
            // SECURITY MIGRATION: Canvas operations temporarily disabled
            throw new Error("Canvas create temporarily disabled during security migration");
            break;
            
          case "save":
            // SECURITY MIGRATION: Canvas operations temporarily disabled
            throw new Error("Canvas save temporarily disabled during security migration");
            break;
            
          case "load":
            // SECURITY MIGRATION: Canvas operations temporarily disabled
            throw new Error("Canvas load temporarily disabled during security migration");
            break;
            
          case "export":
            // SECURITY MIGRATION: Canvas operations temporarily disabled
            throw new Error("Canvas export temporarily disabled during security migration");
            break;
            
          default:
            throw new Error(`Unsupported canvas operation: ${action}`);
        }
        
        if (result.success) {
          return typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2);
        } else {
          return `Canvas operation failed: ${result.error || 'Unknown error'}`;
        }
      } catch (error) {
        return `Canvas error: ${error instanceof Error ? error.message : 'Unknown error'}`;
      }
    },
    {
      name: "canvas_tool",
      description: "Interact with canvas/drawing functionality. Actions: 'create' (new canvas), 'save' (save canvas), 'load' (load canvas), 'export' (export canvas).",
      schema: z.object({
        action: z.enum(["create", "save", "load", "export"]),
        data: z.any().optional(),
      }),
    }
  );
};

/**
 * Create all available tools
 */
export const createAllIntegratedTools = () => {
  return [
    createFileSystemTool(),
    createCodeGenerationTool(),
    createOllamaModelTool(),
    createChromaTool(),
    createSystemInfoTool(),
    createCanvasTool(),
  ];
};

/**
 * Test secure API connectivity
 */
export async function testIPCConnectivity(): Promise<{
  available: string[];
  unavailable: string[];
  errors: Record<string, string>;
}> {
  const available: string[] = [];
  const unavailable: string[] = [];
  const errors: Record<string, string> = {};

  // Test secure API methods only
  const tests = [
    { 
      name: 'ollama', 
      test: async () => await SecureAPI.checkOllamaStatus()
    },
    { 
      name: 'chroma', 
      test: async () => await SecureAPI.checkChromaStatus()
    },
    { 
      name: 'memory', 
      test: async () => await SecureAPI.getMemoryStats()
    },
    { 
      name: 'system', 
      test: async () => await SecureAPI.getSystemHealth()
    }
  ];

  for (const test of tests) {
    try {
      const result = await test.test();
      if (result.success) {
        available.push(test.name);
      } else {
        unavailable.push(test.name);
        errors[test.name] = result.error || 'Unknown error';
      }
    } catch (error) {
      unavailable.push(test.name);
      errors[test.name] = error instanceof Error ? error.message : 'Connection failed';
    }
  }

  return { available, unavailable, errors };
}
