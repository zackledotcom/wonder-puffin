import axios from 'axios';
import { spawn, ChildProcess } from 'child_process';
import { safeInfo, safeError, safeWarn } from '@/utils/safeLogger';

let m1: { optimize: (s: string) => string } | null = null;
(async () => {
  try {
    // optional module; ignore if missing
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    m1 = (await import('./m1-optimization/m1OptimizedService')).default;
  } catch { m1 = null; }
})();

export async function formatPrompt(input: string) {
  try {
    return m1 ? m1.optimize(input) : input;
  } catch (e: any) {
    safeError('optimize failed', e?.message || e);
    return input;
  }
}

const OLLAMA_BASE_URL = 'http://127.0.0.1:11434';

interface OllamaModel {
  name: string;
  model: string;
  size: number;
  digest: string;
  details: { format: string; family: string; families: string[]; parameter_size: string; quantization_level: string };
}

interface OllamaResponse {
  model: string;
  created_at: string;
  response: string;
  done: boolean;
  context?: number[];
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

interface ServiceStatus {
  connected: boolean;
  message: string;
  version?: string;
}

interface GenerateRequest {
  model: string;
  prompt: string;
  system?: string;
  template?: string;
  context?: number[];
  stream?: boolean;
  raw?: boolean;
  format?: string;
  options?: {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    repeat_penalty?: number;
    seed?: number;
    num_predict?: number;
    stop?: string[];
  };
}

let ollamaProcess: ChildProcess | null = null;

// Detect M1/Apple Silicon for optimization
const isAppleSilicon = process.platform === 'darwin' && process.arch === 'arm64';

class OllamaService {
  private baseUrl = OLLAMA_BASE_URL;
  private gpuEnabled = process.env.GPU === 'true' || false;

  async checkStatus(): Promise<ServiceStatus> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`, { timeout: 5000 });
      return { connected: true, message: 'Ollama running', version: response.headers['ollama-version'] || 'unknown' };
    } catch {
      return { connected: false, message: 'Ollama not running' };
    }
  }

  async getModels(): Promise<{ success: boolean; models?: OllamaModel[]; error?: string }> {
    try {
      const { data } = await axios.get(`${this.baseUrl}/api/tags`);
      return { success: true, models: data.models || [] };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  async generateResponse(request: GenerateRequest): Promise<{ success: boolean; response?: string; tokenCount?: number; error?: string }> {
    try {
      let optimizedRequest = request;

      // Apply basic optimizations on Apple Silicon
      if (isAppleSilicon) {
        safeInfo(`🍎 Running on Apple Silicon for model: ${request.model}`);
        
        // Basic optimizations without external dependencies
        optimizedRequest = {
          ...request,
          options: { 
            ...request.options, 
            temperature: request.options?.temperature || 0.7,
          }
        };
      }

      const { data } = await axios.post(`${this.baseUrl}/api/generate`, {
        ...optimizedRequest,
        stream: false
      }, { timeout: 30000 });

      const response = data.response;
      const tokenCount = data.eval_count || Math.ceil(request.prompt.length / 4);

      if (isAppleSilicon) {
        safeInfo(`✅ Response generated (${response.length} chars, ~${tokenCount} tokens)`);
      }

      return { success: true, response, tokenCount };
      
    } catch (error: any) {
      safeError(`Failed to generate response for model ${request.model}:`, error.message);
      return { success: false, error: error.message };
    }
  }

  async *streamGenerate(request: GenerateRequest): AsyncGenerator<string, void, unknown> {
    try {
      const { data } = await axios.post(`${this.baseUrl}/api/generate`, {
        ...request,
        stream: true,
        options: { ...request.options },
      }, { responseType: 'stream', timeout: 60000 });

      for await (const chunk of data) {
        const lines = chunk.toString().split('\n').filter(Boolean);
        for (const line of lines) {
          const parsed: OllamaResponse = JSON.parse(line);
          if (parsed.response) yield parsed.response;
          if (parsed.done) return;
        }
      }
    } catch (error: any) {
      throw new Error(`Stream failed: ${error.message}`);
    }
  }

  async pullModel(modelName: string): Promise<{ success: boolean; error?: string }> {
    try {
      await axios.post(`${this.baseUrl}/api/pull`, { name: modelName }, { timeout: 300000 });
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  async startService(): Promise<{ success: boolean; message: string }> {
    // Check if already running
    if (await this.checkStatus().then(s => s.connected)) {
      return { success: true, message: 'Ollama already running' };
    }

    if (isAppleSilicon) {
      safeInfo('🍎 Starting Ollama on Apple Silicon');
    }

    // Try standard Ollama paths first
    const ollamaPaths = ['/usr/local/bin/ollama', '/opt/homebrew/bin/ollama', 'ollama'];
    
    for (const path of ollamaPaths) {
      try {
        safeInfo(`Attempting to start Ollama from: ${path}`);
        ollamaProcess = spawn(path, ['serve'], { 
          stdio: 'pipe',
          detached: isAppleSilicon ? true : false
        });
        
        ollamaProcess.unref();
        
        ollamaProcess.on('error', (err) => safeError('Ollama error:', err));
        ollamaProcess.on('exit', (code) => {
          safeInfo(`Ollama exited: ${code}`);
          ollamaProcess = null;
        });
        
        safeInfo(`✅ Ollama process spawned (PID: ${ollamaProcess.pid}) with unref() applied`);
        
        // Wait for startup
        await new Promise(r => setTimeout(r, 3000));
        
        if (await this.checkStatus().then(s => s.connected)) {
          const message = `Ollama started successfully${isAppleSilicon ? ' (Apple Silicon)' : ''}`;
          safeInfo(message);
          return { success: true, message };
        }
      } catch (error) {
        safeWarn(`Failed to start Ollama from ${path}:`, error);
      }
    }

    return { success: false, message: 'Ollama start failed - try manual installation' };
  }

  async deleteModel(modelName: string): Promise<{ success: boolean; error?: string }> {
    try {
      await axios.delete(`${this.baseUrl}/api/delete`, { data: { name: modelName }, headers: { 'Content-Type': 'application/json' }, timeout: 30000 });
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  async stopService(): Promise<{ success: boolean; message: string }> {
    if (ollamaProcess) {
      ollamaProcess.kill('SIGTERM');
      ollamaProcess = null;
      return { success: true, message: 'Ollama stopped' };
    }
    return { success: true, message: 'Ollama not running' };
  }

  async batchGenerate(requests: GenerateRequest[]): Promise<{ success: boolean; responses?: string[]; errors?: string[] }> {
    const results = await Promise.allSettled(requests.map(req => this.generateResponse(req)));
    return {
      success: results.every(r => r.status === 'fulfilled'),
      responses: results.filter(r => r.status === 'fulfilled').map(r => (r as PromiseFulfilledResult<any>).value.response),
      errors: results.filter(r => r.status === 'rejected').map(r => (r as PromiseRejectedResult).reason.message),
    };
  }

  async createModelFromFile(modelName: string, modelfileContent: string): Promise<{ success: boolean; error?: string }> {
    try {
      safeInfo(`Creating custom model: ${modelName}`);
      
      const response = await axios.post(`${OLLAMA_BASE_URL}/api/create`, {
        name: modelName,
        modelfile: modelfileContent
      }, {
        timeout: 300000,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (response.status === 200) {
        safeInfo(`Custom model created successfully: ${modelName}`);
        return { success: true };
      } else {
        safeError(`Failed to create model: ${modelName}`, { status: response.status });
        return { success: false, error: `HTTP ${response.status}: ${response.statusText}` };
      }
      
    } catch (error: any) {
      safeError(`Error creating model: ${modelName}`, { error: error.message });
      return { 
        success: false, 
        error: error.response?.data?.error || error.message || 'Unknown error creating model'
      };
    }
  }

  async execCode(code: string, lang: 'js' = 'js'): Promise<{ output: string; error: string; executionTime: number }> {
    const startTime = Date.now();
    
    safeInfo('Code execution requested', { 
      lang, 
      codeLength: code.length,
      codePreview: code.substring(0, 100) 
    });

    return new Promise<{ output: string; error: string; executionTime: number }>((resolve, reject) => {
      let output = '';
      let errorOutput = '';
      let proc: ChildProcess;

      if (lang === 'js') {
        proc = spawn('node', ['-e', code], { 
          timeout: 5000,
          stdio: 'pipe',
          env: { 
            ...process.env,
            NODE_OPTIONS: '--max-old-space-size=256'
          }
        });
        
        proc.unref();
        
      } else {
        reject({ output: '', error: `Language ${lang} not yet supported`, executionTime: 0 });
        return;
      }

      proc.stdout?.on('data', (data) => {
        output += data.toString();
      });

      proc.stderr?.on('data', (data) => {
        errorOutput += data.toString();
      });

      proc.on('close', (exitCode) => {
        const executionTime = Date.now() - startTime;
        
        if (exitCode === 0) {
          safeInfo('Code execution successful', { 
            lang, 
            exitCode, 
            executionTime,
            outputLength: output.length 
          });
          
          resolve({ 
            output: output.trim(), 
            error: errorOutput.trim() || '', 
            executionTime 
          });
        } else {
          safeError('Code execution failed', { 
            lang, 
            exitCode, 
            executionTime,
            error: errorOutput 
          });
          
          resolve({ 
            output: output.trim(), 
            error: errorOutput.trim() || `Process exited with code ${exitCode}`, 
            executionTime 
          });
        }
      });

      proc.on('error', (err) => {
        const executionTime = Date.now() - startTime;
        
        safeError('Code execution error', { 
          lang, 
          error: err.message, 
          executionTime 
        });

        resolve({ 
          output: output.trim(), 
          error: err.message || 'Execution failed', 
          executionTime 
        });
      });

      setTimeout(() => {
        if (!proc.killed) {
          proc.kill('SIGTERM');
          safeWarn('Code execution timeout', { lang, timeout: 5000 });
        }
      }, 5100);
      
    }).catch((e: any) => {
      const executionTime = Date.now() - startTime;
      return {
        output: '',
        error: e.error || e.message || 'Execution failed',
        executionTime: executionTime
      };
    });
  }
}

export const ollamaService = new OllamaService();
export default ollamaService;