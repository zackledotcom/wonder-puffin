// src/main/core/advanced-rag.ts - Advanced RAG with reranking, filtering, and hybrid search
import { telemetry } from './telemetry'
import { servicePoolManager } from './service-pools'
import { defaultEmbeddingFn } from '../services/chromaEmbedding';

interface SearchResult {
  id: string
  content: string
  score: number
  metadata: {
    source: string
    timestamp: number
    type: 'chat' | 'context' | 'document'
    conversationId?: string
    tokens?: number
    [key: string]: any
  }
}

interface RerankedResult extends SearchResult {
  finalScore: number
  rerankedPosition: number
  originalPosition: number
  scoringFactors: {
    semanticScore: number
    recencyScore: number
    relevanceScore: number
    diversityScore: number
    sourceScore: number
  }
}

interface RAGConfig {
  maxResults: number
  minScore: number
  maxTokens: number
  diversityThreshold: number
  recencyWeight: number
  semanticWeight: number
  relevanceWeight: number
  sourceWeights: Record<string, number>
  enableHybridSearch: boolean
  enableReranking: boolean
  enableFiltering: boolean
}

interface QueryContext {
  conversationHistory: Array<{role: string, content: string}>
  userPreferences?: Record<string, any>
  sessionId: string
  timestamp: number
}

export class AdvancedRAGService {
  private config: RAGConfig = {
    maxResults: 20,
    minScore: 0.1,
    maxTokens: 4000,
    diversityThreshold: 0.7,
    recencyWeight: 0.2,
    semanticWeight: 0.5,
    relevanceWeight: 0.3,
    sourceWeights: {
      'chat': 1.0,
      'context': 0.8,
      'document': 0.9
    },
    enableHybridSearch: true,
    enableReranking: true,
    enableFiltering: true
  }

  /**
   * Advanced search with multiple strategies and reranking
   */
  async advancedSearch(
    query: string,
    context: QueryContext,
    customConfig?: Partial<RAGConfig>
  ): Promise<RerankedResult[]> {
    const startTime = Date.now()
    const config = { ...this.config, ...customConfig }
    
    telemetry.trackEvent({
      type: 'operation',
      category: 'advanced_rag',
      action: 'search_start',
      label: 'advanced_search',
      metadata: {
        queryLength: query.length,
        contextSize: context.conversationHistory.length,
        config
      }
    })

    try {
      // Step 1: Query expansion and rewriting
      const expandedQueries = await this.expandQuery(query, context)
      
      // Step 2: Multi-strategy search
      const searchResults = await this.hybridSearch(expandedQueries, config)
      
      // Step 3: Filtering
      const filteredResults = config.enableFiltering 
        ? await this.applyFilters(searchResults, context, config)
        : searchResults
      
      // Step 4: Reranking
      const rerankedResults = config.enableReranking
        ? await this.rerankResults(filteredResults, query, context, config)
        : filteredResults.map((r, i) => this.convertToRerankedResult(r, i))
      
      // Step 5: Diversity filtering
      const diverseResults = await this.applyDiversityFiltering(rerankedResults, config)
      
      // Step 6: Token-aware truncation
      const finalResults = await this.truncateByTokens(diverseResults, config)

      const executionTime = Date.now() - startTime
      
      telemetry.trackEvent({
        type: 'performance',
        category: 'advanced_rag',
        action: 'search_complete',
        label: 'advanced_search',
        value: executionTime,
        metadata: {
          originalResults: searchResults.length,
          filteredResults: filteredResults.length,
          finalResults: finalResults.length,
          executionTime
        }
      })

      return finalResults
    } catch (error) {
      const executionTime = Date.now() - startTime
      
      telemetry.trackEvent({
        type: 'error',
        category: 'advanced_rag',
        action: 'search_failed',
        label: 'advanced_search',
        metadata: {
          error: (error as Error).message,
          executionTime
        }
      })
      
      console.error('[AdvancedRAG] Search failed:', error)
      throw error
    }
  }

  /**
   * Query expansion using conversation context
   */
  private async expandQuery(query: string, context: QueryContext): Promise<string[]> {
    const queries = [query] // Original query
    
    try {
      // Extract keywords from conversation history
      const recentMessages = context.conversationHistory.slice(-5)
      const conversationKeywords = this.extractKeywords(
        recentMessages.map(m => m.content).join(' ')
      )
      
      // Create contextual variations
      if (conversationKeywords.length > 0) {
        const contextualQuery = `${query} ${conversationKeywords.slice(0, 3).join(' ')}`
        queries.push(contextualQuery)
      }
      
      // Create semantic variations
      const semanticVariations = this.generateSemanticVariations(query)
      queries.push(...semanticVariations)
      
      telemetry.trackEvent({
        type: 'operation',
        category: 'advanced_rag',
        action: 'query_expansion',
        value: queries.length,
        metadata: {
          originalQuery: query,
          expandedQueries: queries
        }
      })
      
      return queries.slice(0, 5) // Limit to 5 variations
    } catch (error) {
      console.warn('[AdvancedRAG] Query expansion failed:', error)
      return [query] // Fallback to original query
    }
  }

  /**
   * Hybrid search combining multiple strategies
   */
  private async hybridSearch(
    queries: string[],
    config: RAGConfig
  ): Promise<SearchResult[]> {
    const chromaPool = servicePoolManager.getChromaPool()
    if (!chromaPool) {
      throw new Error('ChromaDB pool not available')
    }

    const allResults = new Map<string, SearchResult>()

    try {
      for (const query of queries) {
        // Vector similarity search
        const vectorResults = await chromaPool.executeChromaOperation(async (client) => {
          // Get collections
          const collections = await client.listCollections()
          const results: SearchResult[] = []
          
          for (const collection of collections) {
            try {
              const coll = await client.getCollection({ name: collection, embeddingFunction: defaultEmbeddingFn })
              const queryResult = await coll.query({
                queryTexts: [query],
                nResults: Math.ceil(config.maxResults / collections.length)
              })
              
              if (queryResult.documents && queryResult.distances && queryResult.metadatas) {
                for (let i = 0; i < queryResult.documents[0].length; i++) {
                  results.push({
                    id: queryResult.ids[0][i],
                    content: queryResult.documents[0][i],
                    score: 1 - (queryResult.distances[0][i] || 0),
                    metadata: queryResult.metadatas[0][i] as any
                  })
                }
              }
            } catch (collError) {
              console.warn(`[AdvancedRAG] Failed to search collection ${collection}:`, collError)
            }
          }
          
          return results
        })
        
        // Merge results with deduplication
        vectorResults.forEach(result => {
          const existing = allResults.get(result.id)
          if (!existing || result.score > existing.score) {
            allResults.set(result.id, result)
          }
        })
      }

      const combinedResults = Array.from(allResults.values())
        .sort((a, b) => b.score - a.score)
        .slice(0, config.maxResults * 2) // Get more for reranking
      
      telemetry.trackEvent({
        type: 'operation',
        category: 'advanced_rag',
        action: 'hybrid_search_complete',
        value: combinedResults.length,
        metadata: {
          queriesCount: queries.length,
          resultsCount: combinedResults.length
        }
      })
      
      return combinedResults
    } catch (error) {
      console.error('[AdvancedRAG] Hybrid search failed:', error)
      throw error
    }
  }

  /**
   * Apply intelligent filtering
   */
  private async applyFilters(
    results: SearchResult[],
    context: QueryContext,
    config: RAGConfig
  ): Promise<SearchResult[]> {
    let filteredResults = results

    // Minimum score filter
    filteredResults = filteredResults.filter(r => r.score >= config.minScore)
    
    // Content quality filter
    filteredResults = filteredResults.filter(r => 
      r.content.length >= 10 && // Minimum content length
      r.content.length <= 2000 && // Maximum content length
      !this.isLowQuality(r.content)
    )
    
    // Recency filter (prefer recent content)
    const now = Date.now()
    const thirtyDaysAgo = now - (30 * 24 * 60 * 60 * 1000)
    
    // Don't filter out old content completely, but boost recent content
    filteredResults.forEach(r => {
      if (r.metadata.timestamp > thirtyDaysAgo) {
        r.score *= 1.1 // 10% boost for recent content
      }
    })
    
    // Conversation relevance filter
    filteredResults = await this.filterByConversationRelevance(
      filteredResults, 
      context.conversationHistory
    )
    
    telemetry.trackEvent({
      type: 'operation',
      category: 'advanced_rag',
      action: 'filtering_complete',
      value: filteredResults.length,
      metadata: {
        originalCount: results.length,
        filteredCount: filteredResults.length
      }
    })
    
    return filteredResults
  }

  /**
   * Advanced reranking with multiple scoring factors
   */
  private async rerankResults(
    results: SearchResult[],
    originalQuery: string,
    context: QueryContext,
    config: RAGConfig
  ): Promise<RerankedResult[]> {
    const now = Date.now()
    const maxAge = 365 * 24 * 60 * 60 * 1000 // 1 year
    
    const rerankedResults = results.map((result, originalPosition) => {
      // Calculate individual scoring factors
      const semanticScore = result.score
      
      const recencyScore = Math.max(0, 1 - 
        (now - result.metadata.timestamp) / maxAge
      )
      
      const relevanceScore = this.calculateRelevanceScore(
        result.content, 
        originalQuery,
        context.conversationHistory
      )
      
      const diversityScore = this.calculateDiversityScore(
        result,
        results.slice(0, originalPosition)
      )
      
      const sourceScore = config.sourceWeights[result.metadata.source] || 0.5
      
      // Calculate final weighted score
      const finalScore = 
        (semanticScore * config.semanticWeight) +
        (recencyScore * config.recencyWeight) +
        (relevanceScore * config.relevanceWeight) +
        (diversityScore * 0.1) +
        (sourceScore * 0.1)
      
      const scoringFactors = {
        semanticScore,
        recencyScore,
        relevanceScore,
        diversityScore,
        sourceScore
      }
      
      return {
        ...result,
        finalScore,
        rerankedPosition: 0, // Will be set after sorting
        originalPosition,
        scoringFactors
      }
    })
    
    // Sort by final score and update positions
    rerankedResults.sort((a, b) => b.finalScore - a.finalScore)
    rerankedResults.forEach((result, index) => {
      result.rerankedPosition = index
    })
    
    telemetry.trackEvent({
      type: 'operation',
      category: 'advanced_rag',
      action: 'reranking_complete',
      value: rerankedResults.length,
      metadata: {
        averageFinalScore: rerankedResults.reduce((sum, r) => sum + r.finalScore, 0) / rerankedResults.length,
        topScore: rerankedResults[0]?.finalScore || 0
      }
    })
    
    return rerankedResults
  }

  /**
   * Apply diversity filtering to avoid redundant results
   */
  private async applyDiversityFiltering(
    results: RerankedResult[],
    config: RAGConfig
  ): Promise<RerankedResult[]> {
    const diverseResults: RerankedResult[] = []
    
    for (const result of results) {
      const isDiverse = diverseResults.every(existing => 
        this.calculateSimilarity(result.content, existing.content) < config.diversityThreshold
      )
      
      if (isDiverse) {
        diverseResults.push(result)
      }
    }
    
    return diverseResults
  }

  /**
   * Truncate results based on token limits
   */
  private async truncateByTokens(
    results: RerankedResult[],
    config: RAGConfig
  ): Promise<RerankedResult[]> {
    let totalTokens = 0
    const truncatedResults: RerankedResult[] = []
    
    for (const result of results) {
      const resultTokens = this.estimateTokens(result.content)
      
      if (totalTokens + resultTokens <= config.maxTokens) {
        truncatedResults.push(result)
        totalTokens += resultTokens
      } else {
        break
      }
    }
    
    telemetry.trackEvent({
      type: 'operation',
      category: 'advanced_rag',
      action: 'token_truncation',
      value: totalTokens,
      metadata: {
        originalResults: results.length,
        truncatedResults: truncatedResults.length,
        totalTokens
      }
    })
    
    return truncatedResults
  }

  // Helper methods
  private extractKeywords(text: string): string[] {
    return text.toLowerCase()
      .split(/\W+/)
      .filter(word => word.length > 3)
      .slice(0, 10)
  }

  private generateSemanticVariations(query: string): string[] {
    // Simple semantic variations - could be enhanced with ML models
    const variations = []
    const words = query.split(' ')
    
    if (words.length > 1) {
      variations.push(words.reverse().join(' ')) // Reverse word order
      variations.push(words.slice(1).join(' ')) // Remove first word
    }
    
    return variations
  }

  private isLowQuality(content: string): boolean {
    const lowQualityPatterns = [
      /^[\s\n]*$/,           // Empty or whitespace only
      /^\W*$/,               // Only punctuation
      /(.)\1{10,}/,          // Repeated characters
      /^(test|example|placeholder)/i
    ]
    
    return lowQualityPatterns.some(pattern => pattern.test(content))
  }

  private async filterByConversationRelevance(
    results: SearchResult[],
    conversationHistory: Array<{role: string, content: string}>
  ): Promise<SearchResult[]> {
    if (conversationHistory.length === 0) return results
    
    const recentContent = conversationHistory
      .slice(-3)
      .map(m => m.content)
      .join(' ')
      .toLowerCase()
    
    return results.filter(result => {
      // Simple relevance check - could be enhanced
      const contentWords = result.content.toLowerCase().split(/\W+/)
      const recentWords = recentContent.split(/\W+/)
      
      const overlap = contentWords.filter(word => 
        word.length > 3 && recentWords.includes(word)
      ).length
      
      return overlap > 0 || result.score > 0.8 // Keep high-scoring results regardless
    })
  }

  private calculateRelevanceScore(
    content: string,
    query: string,
    conversationHistory: Array<{role: string, content: string}>
  ): number {
    const queryWords = query.toLowerCase().split(/\W+/)
    const contentWords = content.toLowerCase().split(/\W+/)
    
    const matches = queryWords.filter(word => contentWords.includes(word)).length
    return Math.min(1, matches / queryWords.length)
  }

  private calculateDiversityScore(result: SearchResult, previousResults: SearchResult[]): number {
    if (previousResults.length === 0) return 1
    
    const similarities = previousResults.map(prev => 
      this.calculateSimilarity(result.content, prev.content)
    )
    
    const maxSimilarity = Math.max(...similarities)
    return Math.max(0, 1 - maxSimilarity)
  }

  private calculateSimilarity(text1: string, text2: string): number {
    const words1 = new Set(text1.toLowerCase().split(/\W+/))
    const words2 = new Set(text2.toLowerCase().split(/\W+/))
    
    const intersection = new Set([...words1].filter(word => words2.has(word)))
    const union = new Set([...words1, ...words2])
    
    return intersection.size / union.size
  }

  private estimateTokens(text: string): number {
    // Rough estimation: ~4 characters per token
    return Math.ceil(text.length / 4)
  }

  private convertToRerankedResult(result: SearchResult, position: number): RerankedResult {
    return {
      ...result,
      finalScore: result.score,
      rerankedPosition: position,
      originalPosition: position,
      scoringFactors: {
        semanticScore: result.score,
        recencyScore: 0.5,
        relevanceScore: 0.5,
        diversityScore: 1,
        sourceScore: 0.5
      }
    }
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<RAGConfig>): void {
    this.config = { ...this.config, ...newConfig }
    
    telemetry.trackEvent({
      type: 'operation',
      category: 'advanced_rag',
      action: 'config_updated',
      metadata: { newConfig }
    })
  }

  /**
   * Get current configuration
   */
  getConfig(): RAGConfig {
    return { ...this.config }
  }
}

// Export singleton instance
export const advancedRAGService = new AdvancedRAGService()
