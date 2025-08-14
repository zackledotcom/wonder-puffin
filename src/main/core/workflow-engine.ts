// src/main/core/workflow-engine.ts - Advanced workflow automation system
import { EventEmitter } from 'events'
import { promises as fs } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import { z } from 'zod'
import { telemetry } from './telemetry'
import { servicePoolManager } from './service-pools'
import { pluginSystem } from './plugin-system'
import { advancedRAGService } from './advanced-rag'

// Workflow Schema Definitions
const WorkflowTaskSchema = z.object({
  id: z.string(),
  type: z.enum(['ollama', 'chroma', 'plugin', 'http', 'condition', 'delay', 'parallel', 'sequence']),
  name: z.string(),
  description: z.string().optional(),
  config: z.record(z.any()),
  dependencies: z.array(z.string()).default([]),
  retryPolicy: z.object({
    maxAttempts: z.number().default(3),
    backoffMultiplier: z.number().default(2),
    maxDelay: z.number().default(10000)
  }).optional(),
  timeout: z.number().default(30000),
  condition: z.string().optional() // JavaScript expression for conditional execution
})

const WorkflowSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  version: z.string(),
  author: z.string().optional(),
  tags: z.array(z.string()).default([]),
  triggers: z.array(z.object({
    type: z.enum(['manual', 'schedule', 'event', 'webhook']),
    config: z.record(z.any())
  })),
  variables: z.record(z.any()).default({}),
  tasks: z.array(WorkflowTaskSchema),
  errorHandling: z.object({
    onError: z.enum(['stop', 'continue', 'retry', 'rollback']).default('stop'),
    maxErrors: z.number().default(5),
    errorTasks: z.array(z.string()).default([])
  }).optional(),
  settings: z.object({
    maxConcurrency: z.number().default(5),
    timeout: z.number().default(300000), // 5 minutes
    enableLogging: z.boolean().default(true),
    enableMetrics: z.boolean().default(true)
  }).default({})
})

type Workflow = z.infer<typeof WorkflowSchema>
type WorkflowTask = z.infer<typeof WorkflowTaskSchema>

interface WorkflowExecution {
  id: string
  workflowId: string
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'
  startTime: number
  endTime?: number
  input: any
  output?: any
  error?: string
  tasks: TaskExecution[]
  metrics: {
    totalTasks: number
    completedTasks: number
    failedTasks: number
    executionTime: number
    memoryUsage: number
  }
}

interface TaskExecution {
  taskId: string
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped'
  startTime?: number
  endTime?: number
  input?: any
  output?: any
  error?: string
  attempts: number
  dependencies: string[]
}

interface WorkflowTemplate {
  id: string
  name: string
  description: string
  category: string
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  workflow: Workflow
  examples: any[]
  documentation: string
}

export class WorkflowEngine extends EventEmitter {
  private workflowsDir: string
  private templatesDir: string
  private executionsDir: string
  private workflows: Map<string, Workflow> = new Map()
  private templates: Map<string, WorkflowTemplate> = new Map()
  private executions: Map<string, WorkflowExecution> = new Map()
  private activeExecutions: Set<string> = new Set()
  private initialized: boolean = false

  constructor() {
    super()
    // Initialize directories with fallback if app is not available yet
    try {
      this.workflowsDir = join(app.getPath('userData'), 'workflows')
    } catch (error) {
      // Fallback to a default location if app is not initialized
      this.workflowsDir = join(process.cwd(), 'workflows')
    }
    this.templatesDir = join(this.workflowsDir, 'templates')
    this.executionsDir = join(this.workflowsDir, 'executions')
  }

  /**
   * Initialize the workflow engine
   */
  async initialize(): Promise<void> {
    if (this.initialized) return

    console.log('[WorkflowEngine] Initializing workflow engine...')

    try {
      await this.ensureDirectories()
      await this.loadWorkflows()
      await this.loadTemplates()
      await this.setupBuiltinTemplates()
      
      this.initialized = true
      
      telemetry.trackEvent({
        type: 'system_event',
        category: 'workflow_engine',
        action: 'initialize_success',
        value: this.workflows.size,
        metadata: {
          totalWorkflows: this.workflows.size,
          totalTemplates: this.templates.size
        }
      })
      
      console.log(`[WorkflowEngine] ✅ Initialized with ${this.workflows.size} workflows and ${this.templates.size} templates`)
    } catch (error) {
      console.error('[WorkflowEngine] ❌ Initialization failed:', error)
      
      telemetry.trackEvent({
        type: 'error',
        category: 'workflow_engine',
        action: 'initialize_failed',
        metadata: { error: (error as Error).message }
      })
      
      throw error
    }
  }

  /**
   * Create a new workflow
   */
  async createWorkflow(workflowData: Partial<Workflow>): Promise<Workflow> {
    try {
      // Validate and parse workflow
      const workflow = WorkflowSchema.parse({
        id: workflowData.id || this.generateWorkflowId(),
        ...workflowData
      })

      // Validate task dependencies
      this.validateTaskDependencies(workflow)

      // Save workflow
      this.workflows.set(workflow.id, workflow)
      await this.saveWorkflow(workflow)

      telemetry.trackEvent({
        type: 'operation',
        category: 'workflow_engine',
        action: 'workflow_created',
        label: workflow.id,
        metadata: {
          taskCount: workflow.tasks.length,
          triggerCount: workflow.triggers.length
        }
      })

      console.log(`[WorkflowEngine] ✅ Created workflow: ${workflow.name}`)
      this.emit('workflow-created', workflow)

      return workflow
    } catch (error) {
      console.error('[WorkflowEngine] ❌ Failed to create workflow:', error)
      
      telemetry.trackEvent({
        type: 'error',
        category: 'workflow_engine',
        action: 'workflow_create_failed',
        metadata: { error: (error as Error).message }
      })
      
      throw error
    }
  }

  /**
   * Execute a workflow
   */
  async executeWorkflow(workflowId: string, input: any = {}): Promise<WorkflowExecution> {
    const workflow = this.workflows.get(workflowId)
    if (!workflow) {
      throw new Error(`Workflow ${workflowId} not found`)
    }

    const executionId = this.generateExecutionId()
    const execution: WorkflowExecution = {
      id: executionId,
      workflowId,
      status: 'pending',
      startTime: Date.now(),
      input,
      tasks: workflow.tasks.map(task => ({
        taskId: task.id,
        status: 'pending',
        attempts: 0,
        dependencies: task.dependencies
      })),
      metrics: {
        totalTasks: workflow.tasks.length,
        completedTasks: 0,
        failedTasks: 0,
        executionTime: 0,
        memoryUsage: process.memoryUsage().heapUsed
      }
    }

    this.executions.set(executionId, execution)
    this.activeExecutions.add(executionId)

    console.log(`[WorkflowEngine] Starting execution ${executionId} for workflow ${workflow.name}`)

    telemetry.trackEvent({
      type: 'operation',
      category: 'workflow_engine',
      action: 'execution_start',
      label: workflowId,
      metadata: { executionId, inputSize: JSON.stringify(input).length }
    })

    // Execute asynchronously
    this.runWorkflowExecution(execution, workflow).catch(error => {
      console.error(`[WorkflowEngine] Execution ${executionId} failed:`, error)
    })

    return execution
  }

  /**
   * Create workflow from template
   */
  async createFromTemplate(templateId: string, customization: any = {}): Promise<Workflow> {
    const template = this.templates.get(templateId)
    if (!template) {
      throw new Error(`Template ${templateId} not found`)
    }

    const workflowData = {
      ...template.workflow,
      id: this.generateWorkflowId(),
      name: customization.name || `${template.workflow.name} - Copy`,
      variables: { ...template.workflow.variables, ...customization.variables },
      ...customization
    }

    return this.createWorkflow(workflowData)
  }

  /**
   * Get all workflows
   */
  getWorkflows(): Workflow[] {
    return Array.from(this.workflows.values())
  }

  /**
   * Get workflow by ID
   */
  getWorkflow(workflowId: string): Workflow | undefined {
    return this.workflows.get(workflowId)
  }

  /**
   * Get all templates
   */
  getTemplates(): WorkflowTemplate[] {
    return Array.from(this.templates.values())
  }

  /**
   * Get execution status
   */
  getExecution(executionId: string): WorkflowExecution | undefined {
    return this.executions.get(executionId)
  }

  /**
   * Get all executions for a workflow
   */
  getWorkflowExecutions(workflowId: string): WorkflowExecution[] {
    return Array.from(this.executions.values())
      .filter(exec => exec.workflowId === workflowId)
      .sort((a, b) => b.startTime - a.startTime)
  }

  /**
   * Cancel execution
   */
  async cancelExecution(executionId: string): Promise<void> {
    const execution = this.executions.get(executionId)
    if (!execution) {
      throw new Error(`Execution ${executionId} not found`)
    }

    if (execution.status === 'completed' || execution.status === 'failed') {
      throw new Error(`Cannot cancel execution in ${execution.status} state`)
    }

    execution.status = 'cancelled'
    execution.endTime = Date.now()
    this.activeExecutions.delete(executionId)

    telemetry.trackEvent({
      type: 'operation',
      category: 'workflow_engine',
      action: 'execution_cancelled',
      label: execution.workflowId,
      metadata: { executionId }
    })

    this.emit('execution-cancelled', execution)
  }

  /**
   * Get workflow statistics
   */
  getWorkflowStats(): any {
    const totalExecutions = this.executions.size
    const activeExecutions = this.activeExecutions.size
    const completedExecutions = Array.from(this.executions.values())
      .filter(exec => exec.status === 'completed').length
    const failedExecutions = Array.from(this.executions.values())
      .filter(exec => exec.status === 'failed').length

    return {
      totalWorkflows: this.workflows.size,
      totalTemplates: this.templates.size,
      totalExecutions,
      activeExecutions,
      completedExecutions,
      failedExecutions,
      successRate: totalExecutions > 0 ? completedExecutions / totalExecutions : 0,
      averageExecutionTime: this.calculateAverageExecutionTime()
    }
  }

  // Private methods
  private async runWorkflowExecution(execution: WorkflowExecution, workflow: Workflow): Promise<void> {
    try {
      execution.status = 'running'
      this.emit('execution-started', execution)

      const context = this.createExecutionContext(execution, workflow)
      
      // Execute tasks based on dependencies
      await this.executeTasks(workflow.tasks, execution, context)
      
      execution.status = 'completed'
      execution.endTime = Date.now()
      execution.metrics.executionTime = execution.endTime - execution.startTime
      
      this.activeExecutions.delete(execution.id)
      await this.saveExecution(execution)
      
      telemetry.trackEvent({
        type: 'performance',
        category: 'workflow_engine',
        action: 'execution_completed',
        label: workflow.id,
        value: execution.metrics.executionTime,
        metadata: execution.metrics
      })
      
      console.log(`[WorkflowEngine] ✅ Execution ${execution.id} completed`)
      this.emit('execution-completed', execution)
      
    } catch (error) {
      execution.status = 'failed'
      execution.endTime = Date.now()
      execution.error = (error as Error).message
      execution.metrics.executionTime = execution.endTime - execution.startTime
      
      this.activeExecutions.delete(execution.id)
      await this.saveExecution(execution)
      
      telemetry.trackEvent({
        type: 'error',
        category: 'workflow_engine',
        action: 'execution_failed',
        label: workflow.id,
        metadata: {
          executionId: execution.id,
          error: execution.error,
          executionTime: execution.metrics.executionTime
        }
      })
      
      console.error(`[WorkflowEngine] ❌ Execution ${execution.id} failed:`, error)
      this.emit('execution-failed', execution)
    }
  }

  private async executeTasks(
    tasks: WorkflowTask[],
    execution: WorkflowExecution,
    context: any
  ): Promise<void> {
    const taskMap = new Map(tasks.map(task => [task.id, task]))
    const completedTasks = new Set<string>()
    const runningTasks = new Set<string>()
    
    while (completedTasks.size < tasks.length) {
      const readyTasks = tasks.filter(task => 
        !completedTasks.has(task.id) && 
        !runningTasks.has(task.id) &&
        task.dependencies.every(dep => completedTasks.has(dep))
      )
      
      if (readyTasks.length === 0) {
        throw new Error('Circular dependency detected or no tasks ready to execute')
      }
      
      // Execute ready tasks (up to max concurrency)
      const maxConcurrency = context.workflow.settings.maxConcurrency || 5
      const tasksToRun = readyTasks.slice(0, maxConcurrency - runningTasks.size)
      
      const taskPromises = tasksToRun.map(async (task) => {
        runningTasks.add(task.id)
        
        try {
          await this.executeTask(task, execution, context)
          completedTasks.add(task.id)
          execution.metrics.completedTasks++
        } catch (error) {
          execution.metrics.failedTasks++
          throw error
        } finally {
          runningTasks.delete(task.id)
        }
      })
      
      await Promise.all(taskPromises)
    }
  }

  private async executeTask(
    task: WorkflowTask,
    execution: WorkflowExecution,
    context: any
  ): Promise<void> {
    const taskExecution = execution.tasks.find(t => t.taskId === task.id)!
    
    console.log(`[WorkflowEngine] Executing task: ${task.name}`)
    
    taskExecution.status = 'running'
    taskExecution.startTime = Date.now()
    taskExecution.attempts++
    
    try {
      // Check condition if specified
      if (task.condition && !this.evaluateCondition(task.condition, context)) {
        taskExecution.status = 'skipped'
        taskExecution.endTime = Date.now()
        return
      }
      
      let result: any
      
      switch (task.type) {
        case 'ollama':
          result = await this.executeOllamaTask(task, context)
          break
        case 'chroma':
          result = await this.executeChromaTask(task, context)
          break
        case 'plugin':
          result = await this.executePluginTask(task, context)
          break
        case 'http':
          result = await this.executeHttpTask(task, context)
          break
        case 'condition':
          result = await this.executeConditionTask(task, context)
          break
        case 'delay':
          result = await this.executeDelayTask(task, context)
          break
        case 'parallel':
          result = await this.executeParallelTask(task, context)
          break
        case 'sequence':
          result = await this.executeSequenceTask(task, context)
          break
        default:
          throw new Error(`Unknown task type: ${task.type}`)
      }
      
      taskExecution.output = result
      taskExecution.status = 'completed'
      taskExecution.endTime = Date.now()
      
      // Update context with result
      context.results[task.id] = result
      
      telemetry.trackEvent({
        type: 'performance',
        category: 'workflow_engine',
        action: 'task_completed',
        label: `${task.type}:${task.name}`,
        value: taskExecution.endTime - taskExecution.startTime!,
        metadata: {
          taskId: task.id,
          attempts: taskExecution.attempts
        }
      })
      
    } catch (error) {
      taskExecution.error = (error as Error).message
      taskExecution.status = 'failed'
      taskExecution.endTime = Date.now()
      
      console.error(`[WorkflowEngine] Task ${task.name} failed:`, error)
      throw error
    }
  }

  private async executeOllamaTask(task: WorkflowTask, context: any): Promise<any> {
    const ollamaPool = servicePoolManager.getOllamaPool()
    if (!ollamaPool) {
      throw new Error('Ollama service not available')
    }
    
    return ollamaPool.executeOllamaOperation(async (client) => {
      const response = await client.post('/api/generate', {
        model: task.config.model,
        prompt: this.substituteVariables(task.config.prompt, context),
        stream: false,
        ...task.config.options
      })
      
      return response.data.response
    })
  }

  private async executeChromaTask(task: WorkflowTask, context: any): Promise<any> {
    const chromaPool = servicePoolManager.getChromaPool()
    if (!chromaPool) {
      throw new Error('ChromaDB service not available')
    }
    
    const query = this.substituteVariables(task.config.query, context)
    
    return advancedRAGService.advancedSearch(query, {
      conversationHistory: context.conversationHistory || [],
      sessionId: context.execution.id,
      timestamp: Date.now()
    })
  }

  private async executePluginTask(task: WorkflowTask, context: any): Promise<any> {
    return pluginSystem.executePlugin(
      task.config.pluginId,
      task.config.method,
      this.substituteVariables(task.config.params, context)
    )
  }

  private async executeHttpTask(task: WorkflowTask, context: any): Promise<any> {
    const axios = require('axios')
    const config = {
      ...task.config,
      url: this.substituteVariables(task.config.url, context),
      data: this.substituteVariables(task.config.data, context)
    }
    
    const response = await axios(config)
    return response.data
  }

  private async executeConditionTask(task: WorkflowTask, context: any): Promise<any> {
    return this.evaluateCondition(task.config.condition, context)
  }

  private async executeDelayTask(task: WorkflowTask, context: any): Promise<any> {
    const delay = task.config.duration || 1000
    await new Promise(resolve => setTimeout(resolve, delay))
    return { delayed: delay }
  }

  private async executeParallelTask(task: WorkflowTask, context: any): Promise<any> {
    const subtasks = task.config.tasks || []
    const results = await Promise.all(
      subtasks.map((subtask: any) => this.executeTask(subtask, context.execution, context))
    )
    return results
  }

  private async executeSequenceTask(task: WorkflowTask, context: any): Promise<any> {
    const subtasks = task.config.tasks || []
    const results = []
    
    for (const subtask of subtasks) {
      const result = await this.executeTask(subtask, context.execution, context)
      results.push(result)
    }
    
    return results
  }

  private createExecutionContext(execution: WorkflowExecution, workflow: Workflow): any {
    return {
      execution,
      workflow,
      variables: { ...workflow.variables },
      results: {},
      conversationHistory: execution.input.conversationHistory || []
    }
  }

  private evaluateCondition(condition: string, context: any): boolean {
    try {
      // Simple condition evaluation - could be enhanced with a proper expression parser
      const func = new Function('context', `return ${condition}`)
      return func(context)
    } catch (error) {
      console.warn('[WorkflowEngine] Failed to evaluate condition:', condition, error)
      return false
    }
  }

  private substituteVariables(text: any, context: any): any {
    if (typeof text !== 'string') return text
    
    return text.replace(/\{\{(\w+(?:\.\w+)*)\}\}/g, (match, path) => {
      const value = this.getNestedValue(context, path)
      return value !== undefined ? value : match
    })
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj)
  }

  private validateTaskDependencies(workflow: Workflow): void {
    const taskIds = new Set(workflow.tasks.map(task => task.id))
    
    for (const task of workflow.tasks) {
      for (const dep of task.dependencies) {
        if (!taskIds.has(dep)) {
          throw new Error(`Task ${task.id} depends on non-existent task ${dep}`)
        }
      }
    }
    
    // Check for circular dependencies (simplified)
    const visited = new Set<string>()
    const visiting = new Set<string>()
    
    const hasCycle = (taskId: string): boolean => {
      if (visiting.has(taskId)) return true
      if (visited.has(taskId)) return false
      
      visiting.add(taskId)
      
      const task = workflow.tasks.find(t => t.id === taskId)
      if (task) {
        for (const dep of task.dependencies) {
          if (hasCycle(dep)) return true
        }
      }
      
      visiting.delete(taskId)
      visited.add(taskId)
      return false
    }
    
    for (const task of workflow.tasks) {
      if (hasCycle(task.id)) {
        throw new Error(`Circular dependency detected involving task ${task.id}`)
      }
    }
  }

  private async ensureDirectories(): Promise<void> {
    await fs.mkdir(this.workflowsDir, { recursive: true })
    await fs.mkdir(this.templatesDir, { recursive: true })
    await fs.mkdir(this.executionsDir, { recursive: true })
  }

  private async loadWorkflows(): Promise<void> {
    try {
      const files = await fs.readdir(this.workflowsDir)
      const workflowFiles = files.filter(file => file.endsWith('.json') && !file.startsWith('template_'))
      
      for (const file of workflowFiles) {
        try {
          const content = await fs.readFile(join(this.workflowsDir, file), 'utf8')
          const workflow = WorkflowSchema.parse(JSON.parse(content))
          this.workflows.set(workflow.id, workflow)
        } catch (error) {
          console.warn(`[WorkflowEngine] Failed to load workflow ${file}:`, error)
        }
      }
    } catch (error) {
      console.warn('[WorkflowEngine] Failed to load workflows:', error)
    }
  }

  private async loadTemplates(): Promise<void> {
    try {
      const files = await fs.readdir(this.templatesDir)
      const templateFiles = files.filter(file => file.endsWith('.json'))
      
      for (const file of templateFiles) {
        try {
          const content = await fs.readFile(join(this.templatesDir, file), 'utf8')
          const template = JSON.parse(content) as WorkflowTemplate
          this.templates.set(template.id, template)
        } catch (error) {
          console.warn(`[WorkflowEngine] Failed to load template ${file}:`, error)
        }
      }
    } catch (error) {
      console.warn('[WorkflowEngine] Failed to load templates:', error)
    }
  }

  private async setupBuiltinTemplates(): Promise<void> {
    const builtinTemplates: WorkflowTemplate[] = [
      {
        id: 'chat-with-memory',
        name: 'Chat with Memory Enhancement',
        description: 'Enhanced chat that uses memory context for better responses',
        category: 'AI Chat',
        difficulty: 'beginner',
        workflow: {
          id: 'chat-with-memory-template',
          name: 'Chat with Memory Enhancement',
          description: 'Uses RAG to enhance chat responses with relevant context',
          version: '1.0.0',
          triggers: [{ type: 'manual', config: {} }],
          tasks: [
            {
              id: 'search-memory',
              type: 'chroma',
              name: 'Search Memory',
              config: {
                query: '{{input.message}}'
              },
              dependencies: []
            },
            {
              id: 'generate-response',
              type: 'ollama',
              name: 'Generate Response',
              config: {
                model: '{{variables.model}}',
                prompt: 'Context: {{results.search-memory}}\n\nUser: {{input.message}}\n\nAssistant:',
                options: { temperature: 0.7 }
              },
              dependencies: ['search-memory']
            }
          ],
          variables: {
            model: 'llama3.2:latest'
          },
          settings: {}
        },
        examples: [],
        documentation: 'This workflow enhances chat responses by first searching memory for relevant context.'
      }
    ]
    
    for (const template of builtinTemplates) {
      this.templates.set(template.id, template)
      await this.saveTemplate(template)
    }
  }

  private async saveWorkflow(workflow: Workflow): Promise<void> {
    const filePath = join(this.workflowsDir, `${workflow.id}.json`)
    await fs.writeFile(filePath, JSON.stringify(workflow, null, 2))
  }

  private async saveTemplate(template: WorkflowTemplate): Promise<void> {
    const filePath = join(this.templatesDir, `${template.id}.json`)
    await fs.writeFile(filePath, JSON.stringify(template, null, 2))
  }

  private async saveExecution(execution: WorkflowExecution): Promise<void> {
    const filePath = join(this.executionsDir, `${execution.id}.json`)
    await fs.writeFile(filePath, JSON.stringify(execution, null, 2))
  }

  private generateWorkflowId(): string {
    return `workflow_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private generateExecutionId(): string {
    return `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private calculateAverageExecutionTime(): number {
    const completedExecutions = Array.from(this.executions.values())
      .filter(exec => exec.status === 'completed' && exec.endTime)
    
    if (completedExecutions.length === 0) return 0
    
    const totalTime = completedExecutions.reduce(
      (sum, exec) => sum + (exec.endTime! - exec.startTime), 
      0
    )
    
    return totalTime / completedExecutions.length
  }

  /**
   * Shutdown the workflow engine
   */
  async shutdown(): Promise<void> {
    console.log('[WorkflowEngine] Shutting down workflow engine...')
    
    // Cancel all active executions
    for (const executionId of this.activeExecutions) {
      try {
        await this.cancelExecution(executionId)
      } catch (error) {
        console.warn(`Failed to cancel execution ${executionId}:`, error)
      }
    }
    
    this.workflows.clear()
    this.templates.clear()
    this.executions.clear()
    this.activeExecutions.clear()
    this.initialized = false
    
    console.log('[WorkflowEngine] ✅ Workflow engine shut down')
  }
}

// Export singleton instance
export const workflowEngine = new WorkflowEngine()
