import { ipcMain } from 'electron'
import { 
  loadAgentRegistry,
  createAgent,
  updateAgent,
  deleteAgent,
  setActiveAgent,
  getActiveAgent,
  getAllAgents,
  getAvailableTools,
  validateToolKey
} from '../../services/agents'
import { safeLog, safeError, safeInfo } from '../../utils/safeLogger'

export function registerAgentHandlers() {
  safeInfo('Registering agent IPC handlers...')

  // Get all agents
  ipcMain.handle('agents-get-all', async () => {
    try {
      const agents = await getAllAgents()
      return {
        success: true,
        agents
      }
    } catch (error) {
      safeError('Get all agents failed:', error)
      return {
        success: false,
        agents: [],
        error: error instanceof Error ? error.message : 'Failed to get agents'
      }
    }
  })

  // Get active agent
  ipcMain.handle('agents-get-active', async () => {
    try {
      const activeAgent = await getActiveAgent()
      return {
        success: true,
        agent: activeAgent
      }
    } catch (error) {
      safeError('Get active agent failed:', error)
      return {
        success: false,
        agent: null,
        error: error instanceof Error ? error.message : 'Failed to get active agent'
      }
    }
  })

  // Set active agent
  ipcMain.handle('agents-set-active', async (_, agentId: string) => {
    try {
      if (!agentId || typeof agentId !== 'string') {
        return { success: false, error: 'Invalid agent ID' }
      }

      await setActiveAgent(agentId)
      return { success: true }
    } catch (error) {
      safeError('Set active agent failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to set active agent'
      }
    }
  })
  // Create new agent
  ipcMain.handle('agents-create', async (_, agentData: any) => {
    try {
      if (!agentData || typeof agentData !== 'object') {
        return { success: false, error: 'Invalid agent data' }
      }

      const agentId = await createAgent(agentData)
      return {
        success: true,
        agentId
      }
    } catch (error) {
      safeError('Create agent failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create agent'
      }
    }
  })

  // Update existing agent
  ipcMain.handle('agents-update', async (_, agentId: string, updates: any) => {
    try {
      if (!agentId || typeof agentId !== 'string') {
        return { success: false, error: 'Invalid agent ID' }
      }

      const updatedAgent = await updateAgent(agentId, updates)
      return {
        success: true,
        agent: updatedAgent
      }
    } catch (error) {
      safeError('Update agent failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update agent'
      }
    }
  })

  // Delete agent
  ipcMain.handle('agents-delete', async (_, agentId: string) => {
    try {
      if (!agentId || typeof agentId !== 'string') {
        return { success: false, error: 'Invalid agent ID' }
      }

      await deleteAgent(agentId)
      return { success: true }
    } catch (error) {
      safeError('Delete agent failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete agent'
      }
    }
  })
  // Get available tools
  ipcMain.handle('agents-get-available-tools', async () => {
    try {
      const tools = await getAvailableTools()
      return {
        success: true,
        tools
      }
    } catch (error) {
      safeError('Get available tools failed:', error)
      return {
        success: false,
        tools: [],
        error: error instanceof Error ? error.message : 'Failed to get available tools'
      }
    }
  })

  // Validate tool key
  ipcMain.handle('agents-validate-tool-key', async (_, toolKey: string) => {
    try {
      if (!toolKey || typeof toolKey !== 'string') {
        return { success: false, error: 'Invalid tool key' }
      }

      const isValid = await validateToolKey(toolKey)
      return {
        success: true,
        valid: isValid
      }
    } catch (error) {
      safeError('Validate tool key failed:', error)
      return {
        success: false,
        valid: false,
        error: error instanceof Error ? error.message : 'Failed to validate tool key'
      }
    }
  })

  // Load agent registry (for debugging/admin)
  ipcMain.handle('agents-get-registry', async () => {
    try {
      const registry = await loadAgentRegistry()
      return {
        success: true,
        registry
      }
    } catch (error) {
      safeError('Get agent registry failed:', error)
      return {
        success: false,
        registry: null,
        error: error instanceof Error ? error.message : 'Failed to get agent registry'
      }
    }
  })

  safeLog('✅ Agent IPC handlers registered successfully')
}

export const agentHandlers = { registerAgentHandlers }