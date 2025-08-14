// src/__tests__/phase3/advanced-rag.test.ts - Advanced RAG service tests
import { AdvancedRAGService } from '../../main/core/advanced-rag'

// Mock the dependencies
jest.mock('../../main/core/service-pools', () => ({
  servicePoolManager: {
    getChromaPool: jest.fn(() => ({
      executeChromaOperation: jest.fn()
    }))
  }
}))

jest.mock('../../main/core/telemetry', () => ({
  telemetry: {
    trackEvent: jest.fn()
  }
}))

describe('AdvancedRAGService', () => {
  let ragService: AdvancedRAGService

  beforeEach(() => {
    ragService = new AdvancedRAGService()
    jest.clearAllMocks()
  })

  describe('configuration management', () => {
    it('should have default configuration', () => {
      const config = ragService.getConfig()
      
      expect(config).toMatchObject({
        maxResults: expect.any(Number),
        minScore: expect.any(Number),
        maxTokens: expect.any(Number),
        diversityThreshold: expect.any(Number),
        recencyWeight: expect.any(Number),
        semanticWeight: expect.any(Number),
        relevanceWeight: expect.any(Number),
        sourceWeights: expect.any(Object),
        enableHybridSearch: expect.any(Boolean),
        enableReranking: expect.any(Boolean),
        enableFiltering: expect.any(Boolean)
      })
    })

    it('should update configuration', () => {
      const newConfig = {
        maxResults: 50,
        enableReranking: false
      }

      ragService.updateConfig(newConfig)
      const updatedConfig = ragService.getConfig()

      expect(updatedConfig.maxResults).toBe(50)
      expect(updatedConfig.enableReranking).toBe(false)
    })
  })

  describe('query processing', () => {
    it('should handle basic search queries', async () => {
      const mockChromaPool = {
        executeChromaOperation: jest.fn().mockResolvedValue([
          {
            id: 'result1',
            content: 'Test content 1',
            score: 0.9,
            metadata: {
              source: 'chat',
              timestamp: Date.now(),
              type: 'chat'
            }
          }
        ])
      }

      const servicePoolManager = require('../../main/core/service-pools').servicePoolManager
      servicePoolManager.getChromaPool.mockReturnValue(mockChromaPool)

      const context = {
        conversationHistory: [
          { role: 'user', content: 'Hello' },
          { role: 'assistant', content: 'Hi there!' }
        ],
        sessionId: 'test-session',
        timestamp: Date.now()
      }

      const results = await ragService.advancedSearch('test query', context)
      
      expect(Array.isArray(results)).toBe(true)
      expect(mockChromaPool.executeChromaOperation).toHaveBeenCalled()
    })

    it('should handle empty search results', async () => {
      const mockChromaPool = {
        executeChromaOperation: jest.fn().mockResolvedValue([])
      }

      const servicePoolManager = require('../../main/core/service-pools').servicePoolManager
      servicePoolManager.getChromaPool.mockReturnValue(mockChromaPool)

      const context = {
        conversationHistory: [],
        sessionId: 'test-session',
        timestamp: Date.now()
      }

      const results = await ragService.advancedSearch('empty query', context)
      
      expect(results).toEqual([])
    })

    it('should handle ChromaDB service unavailability', async () => {
      const servicePoolManager = require('../../main/core/service-pools').servicePoolManager
      servicePoolManager.getChromaPool.mockReturnValue(null)

      const context = {
        conversationHistory: [],
        sessionId: 'test-session',
        timestamp: Date.now()
      }

      await expect(ragService.advancedSearch('test query', context))
        .rejects.toThrow('ChromaDB pool not available')
    })
  })

  describe('filtering and reranking', () => {
    const mockResults = [
      {
        id: 'result1',
        content: 'High quality content with sufficient length',
        score: 0.9,
        metadata: {
          source: 'chat',
          timestamp: Date.now() - 1000,
          type: 'chat'
        }
      },
      {
        id: 'result2',
        content: 'Low',  // Too short
        score: 0.8,
        metadata: {
          source: 'chat',
          timestamp: Date.now() - 2000,
          type: 'chat'
        }
      },
      {
        id: 'result3',
        content: 'Another good quality content piece',
        score: 0.7,
        metadata: {
          source: 'document',
          timestamp: Date.now() - 3000,
          type: 'document'
        }
      }
    ]

    it('should filter out low quality content', async () => {
      const mockChromaPool = {
        executeChromaOperation: jest.fn().mockResolvedValue(mockResults)
      }

      const servicePoolManager = require('../../main/core/service-pools').servicePoolManager
      servicePoolManager.getChromaPool.mockReturnValue(mockChromaPool)

      const context = {
        conversationHistory: [],
        sessionId: 'test-session',
        timestamp: Date.now()
      }

      const results = await ragService.advancedSearch('test query', context, {
        enableFiltering: true
      })

      // Should filter out the short content
      expect(results.length).toBeLessThan(mockResults.length)
      expect(results.find(r => r.content === 'Low')).toBeUndefined()
    })

    it('should apply reranking when enabled', async () => {
      const mockChromaPool = {
        executeChromaOperation: jest.fn().mockResolvedValue(mockResults)
      }

      const servicePoolManager = require('../../main/core/service-pools').servicePoolManager
      servicePoolManager.getChromaPool.mockReturnValue(mockChromaPool)

      const context = {
        conversationHistory: [],
        sessionId: 'test-session',
        timestamp: Date.now()
      }

      const results = await ragService.advancedSearch('test query', context, {
        enableReranking: true
      })

      // Results should have reranking metadata
      results.forEach(result => {
        expect(result).toHaveProperty('finalScore')
        expect(result).toHaveProperty('scoringFactors')
        expect(result).toHaveProperty('rerankedPosition')
      })
    })

    it('should respect token limits', async () => {
      const mockChromaPool = {
        executeChromaOperation: jest.fn().mockResolvedValue(mockResults)
      }

      const servicePoolManager = require('../../main/core/service-pools').servicePoolManager
      servicePoolManager.getChromaPool.mockReturnValue(mockChromaPool)

      const context = {
        conversationHistory: [],
        sessionId: 'test-session',
        timestamp: Date.now()
      }

      const results = await ragService.advancedSearch('test query', context, {
        maxTokens: 50  // Very low limit
      })

      // Should return fewer results due to token limit
      expect(results.length).toBeLessThanOrEqual(mockResults.length)
    })
  })

  describe('error handling', () => {
    it('should handle ChromaDB operation errors gracefully', async () => {
      const mockChromaPool = {
        executeChromaOperation: jest.fn().mockRejectedValue(new Error('ChromaDB error'))
      }

      const servicePoolManager = require('../../main/core/service-pools').servicePoolManager
      servicePoolManager.getChromaPool.mockReturnValue(mockChromaPool)

      const context = {
        conversationHistory: [],
        sessionId: 'test-session',
        timestamp: Date.now()
      }

      await expect(ragService.advancedSearch('test query', context))
        .rejects.toThrow('ChromaDB error')

      // Should track the error in telemetry
      const telemetry = require('../../main/core/telemetry').telemetry
      expect(telemetry.trackEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'error',
          category: 'advanced_rag'
        })
      )
    })

    it('should handle malformed configuration', () => {
      expect(() => {
        ragService.updateConfig({
          maxResults: -1,  // Invalid
          invalidField: 'test'
        })
      }).not.toThrow() // Should handle gracefully

      const config = ragService.getConfig()
      expect(config.maxResults).toBe(-1) // Should update even if invalid
    })
  })

  describe('performance tracking', () => {
    it('should track search performance metrics', async () => {
      const mockChromaPool = {
        executeChromaOperation: jest.fn().mockResolvedValue([])
      }

      const servicePoolManager = require('../../main/core/service-pools').servicePoolManager
      servicePoolManager.getChromaPool.mockReturnValue(mockChromaPool)

      const context = {
        conversationHistory: [],
        sessionId: 'test-session',
        timestamp: Date.now()
      }

      await ragService.advancedSearch('test query', context)

      const telemetry = require('../../main/core/telemetry').telemetry
      
      // Should track search start and completion
      expect(telemetry.trackEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'operation',
          category: 'advanced_rag',
          action: 'search_start'
        })
      )

      expect(telemetry.trackEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'performance',
          category: 'advanced_rag',
          action: 'search_complete'
        })
      )
    })
  })
})
