// src/__tests__/phase3/workflow-engine.test.ts - Workflow engine tests
import { WorkflowEngine } from '../../main/core/workflow-engine'

// Mock dependencies
jest.mock('../../main/core/telemetry', () => ({
  telemetry: {
    trackEvent: jest.fn(),
    auditOperation: jest.fn()
  }
}))

jest.mock('../../main/core/service-pools')
jest.mock('../../main/core/plugin-system')
jest.mock('../../main/core/advanced-rag')

describe('WorkflowEngine', () => {
  let workflowEngine: WorkflowEngine

  beforeEach(() => {
    workflowEngine = new WorkflowEngine()
    jest.clearAllMocks()
  })

  afterEach(async () => {
    if (workflowEngine) {
      await workflowEngine.shutdown()
    }
  })

  describe('initialization', () => {
    it('should initialize successfully', async () => {
      await workflowEngine.initialize()
      expect(workflowEngine.isInitialized()).toBe(true)
    })

    it('should load built-in templates', async () => {
      await workflowEngine.initialize()
      const templates = workflowEngine.getTemplates()
      
      expect(templates.length).toBeGreaterThan(0)
      expect(templates[0]).toMatchObject({
        id: expect.any(String),
        name: expect.any(String),
        description: expect.any(String),
        category: expect.any(String),
        difficulty: expect.any(String),
        workflow: expect.any(Object)
      })
    })
  })

  describe('workflow management', () => {
    beforeEach(async () => {
      await workflowEngine.initialize()
    })

    it('should create a valid workflow', async () => {
      const workflowData = {
        name: 'Test Workflow',
        description: 'A test workflow',
        version: '1.0.0',
        triggers: [{ type: 'manual' as const, config: {} }],
        tasks: [
          {
            id: 'task1',
            type: 'delay' as const,
            name: 'Wait Task',
            description: 'Wait for a moment',
            config: { duration: 100 },
            dependencies: []
          }
        ]
      }

      const workflow = await workflowEngine.createWorkflow(workflowData)

      expect(workflow).toMatchObject({
        id: expect.any(String),
        name: 'Test Workflow',
        tasks: expect.arrayContaining([
          expect.objectContaining({
            id: 'task1',
            type: 'delay'
          })
        ])
      })

      const workflows = workflowEngine.getWorkflows()
      expect(workflows).toContain(workflow)
    })

    it('should reject workflows with invalid task dependencies', async () => {
      const invalidWorkflowData = {
        name: 'Invalid Workflow',
        description: 'A workflow with invalid dependencies',
        version: '1.0.0',
        triggers: [{ type: 'manual' as const, config: {} }],
        tasks: [
          {
            id: 'task1',
            type: 'delay' as const,
            name: 'Task 1',
            config: { duration: 100 },
            dependencies: ['nonexistent-task'] // Invalid dependency
          }
        ]
      }

      await expect(workflowEngine.createWorkflow(invalidWorkflowData))
        .rejects.toThrow()
    })

    it('should detect circular dependencies', async () => {
      const circularWorkflowData = {
        name: 'Circular Workflow',
        description: 'A workflow with circular dependencies',
        version: '1.0.0',
        triggers: [{ type: 'manual' as const, config: {} }],
        tasks: [
          {
            id: 'task1',
            type: 'delay' as const,
            name: 'Task 1',
            config: { duration: 100 },
            dependencies: ['task2']
          },
          {
            id: 'task2',
            type: 'delay' as const,
            name: 'Task 2',
            config: { duration: 100 },
            dependencies: ['task1'] // Circular dependency
          }
        ]
      }

      await expect(workflowEngine.createWorkflow(circularWorkflowData))
        .rejects.toThrow()
    })
  })

  describe('workflow execution', () => {
    let testWorkflow: any

    beforeEach(async () => {
      await workflowEngine.initialize()
      
      testWorkflow = await workflowEngine.createWorkflow({
        name: 'Test Execution Workflow',
        description: 'A workflow for testing execution',
        version: '1.0.0',
        triggers: [{ type: 'manual' as const, config: {} }],
        tasks: [
          {
            id: 'delay-task',
            type: 'delay' as const,
            name: 'Delay Task',
            config: { duration: 50 },
            dependencies: []
          },
          {
            id: 'condition-task',
            type: 'condition' as const,
            name: 'Condition Task',
            config: { condition: 'true' },
            dependencies: ['delay-task']
          }
        ]
      })
    })

    it('should execute a simple workflow', async () => {
      const execution = await workflowEngine.executeWorkflow(testWorkflow.id, {
        testInput: 'test-value'
      })

      expect(execution).toMatchObject({
        id: expect.any(String),
        workflowId: testWorkflow.id,
        status: 'pending',
        startTime: expect.any(Number),
        input: { testInput: 'test-value' },
        tasks: expect.arrayContaining([
          expect.objectContaining({
            taskId: 'delay-task',
            status: 'pending'
          })
        ])
      })

      // Wait a bit for execution to process
      await new Promise(resolve => setTimeout(resolve, 200))

      const updatedExecution = workflowEngine.getExecution(execution.id)
      expect(updatedExecution?.status).toMatch(/completed|running|failed/)
    })

    it('should handle workflow execution errors', async () => {
      const errorWorkflow = await workflowEngine.createWorkflow({
        name: 'Error Workflow',
        description: 'A workflow that will fail',
        version: '1.0.0',
        triggers: [{ type: 'manual' as const, config: {} }],
        tasks: [
          {
            id: 'error-task',
            type: 'http' as const,
            name: 'HTTP Task',
            config: { url: 'invalid-url' }, // This will fail
            dependencies: []
          }
        ]
      })

      const execution = await workflowEngine.executeWorkflow(errorWorkflow.id, {})

      // Wait for execution to fail
      await new Promise(resolve => setTimeout(resolve, 200))

      const updatedExecution = workflowEngine.getExecution(execution.id)
      expect(updatedExecution?.status).toBe('failed')
    })

    it('should cancel running executions', async () => {
      const longWorkflow = await workflowEngine.createWorkflow({
        name: 'Long Workflow',
        description: 'A long-running workflow',
        version: '1.0.0',
        triggers: [{ type: 'manual' as const, config: {} }],
        tasks: [
          {
            id: 'long-delay',
            type: 'delay' as const,
            name: 'Long Delay',
            config: { duration: 5000 }, // 5 seconds
            dependencies: []
          }
        ]
      })

      const execution = await workflowEngine.executeWorkflow(longWorkflow.id, {})
      
      // Cancel immediately
      await workflowEngine.cancelExecution(execution.id)

      const cancelledExecution = workflowEngine.getExecution(execution.id)
      expect(cancelledExecution?.status).toBe('cancelled')
    })
  })

  describe('template management', () => {
    beforeEach(async () => {
      await workflowEngine.initialize()
    })

    it('should create workflow from template', async () => {
      const templates = workflowEngine.getTemplates()
      expect(templates.length).toBeGreaterThan(0)

      const template = templates[0]
      const workflow = await workflowEngine.createFromTemplate(template.id, {
        name: 'Custom Workflow Name',
        variables: { model: 'custom-model' }
      })

      expect(workflow).toMatchObject({
        name: 'Custom Workflow Name',
        variables: expect.objectContaining({
          model: 'custom-model'
        })
      })
    })

    it('should reject invalid template IDs', async () => {
      await expect(workflowEngine.createFromTemplate('nonexistent-template'))
        .rejects.toThrow('Template nonexistent-template not found')
    })
  })

  describe('statistics and monitoring', () => {
    beforeEach(async () => {
      await workflowEngine.initialize()
    })

    it('should provide workflow statistics', () => {
      const stats = workflowEngine.getWorkflowStats()

      expect(stats).toMatchObject({
        totalWorkflows: expect.any(Number),
        totalTemplates: expect.any(Number),
        totalExecutions: expect.any(Number),
        activeExecutions: expect.any(Number),
        completedExecutions: expect.any(Number),
        failedExecutions: expect.any(Number),
        successRate: expect.any(Number),
        averageExecutionTime: expect.any(Number)
      })
    })

    it('should track execution history', async () => {
      const workflow = await workflowEngine.createWorkflow({
        name: 'History Test Workflow',
        description: 'Test workflow for history tracking',
        version: '1.0.0',
        triggers: [{ type: 'manual' as const, config: {} }],
        tasks: [
          {
            id: 'simple-task',
            type: 'delay' as const,
            name: 'Simple Task',
            config: { duration: 10 },
            dependencies: []
          }
        ]
      })

      await workflowEngine.executeWorkflow(workflow.id, {})
      
      const executions = workflowEngine.getWorkflowExecutions(workflow.id)
      expect(executions.length).toBe(1)
      expect(executions[0].workflowId).toBe(workflow.id)
    })
  })

  describe('error handling and validation', () => {
    beforeEach(async () => {
      await workflowEngine.initialize()
    })

    it('should validate workflow schema', async () => {
      const invalidWorkflow = {
        // Missing required fields
        description: 'Invalid workflow'
      }

      await expect(workflowEngine.createWorkflow(invalidWorkflow))
        .rejects.toThrow()
    })

    it('should handle missing workflows gracefully', async () => {
      await expect(workflowEngine.executeWorkflow('nonexistent-workflow'))
        .rejects.toThrow('Workflow nonexistent-workflow not found')
    })

    it('should handle missing executions gracefully', () => {
      const execution = workflowEngine.getExecution('nonexistent-execution')
      expect(execution).toBeUndefined()
    })
  })

  describe('shutdown', () => {
    it('should shutdown gracefully', async () => {
      await workflowEngine.initialize()
      
      // Create and start a workflow
      const workflow = await workflowEngine.createWorkflow({
        name: 'Shutdown Test',
        description: 'Test workflow for shutdown',
        version: '1.0.0',
        triggers: [{ type: 'manual' as const, config: {} }],
        tasks: [
          {
            id: 'delay-task',
            type: 'delay' as const,
            name: 'Delay Task',
            config: { duration: 1000 },
            dependencies: []
          }
        ]
      })

      await workflowEngine.executeWorkflow(workflow.id, {})
      
      // Shutdown should cancel active executions
      await workflowEngine.shutdown()
      
      expect(workflowEngine.isInitialized()).toBe(false)
    })
  })
})
