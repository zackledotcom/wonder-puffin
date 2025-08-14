// Text Analyzer Plugin - Advanced text analysis capabilities
// This plugin provides comprehensive text analysis including sentiment, readability, and linguistic insights

/**
 * Initialize the plugin
 * @param {Object} api - Plugin API for accessing Puffin services
 */
async function initialize(api) {
  api.log('info', 'Text Analyzer plugin initialized successfully')
  
  // Store plugin configuration
  await api.storage.set('initialized', true)
  await api.storage.set('analysis_count', 0)
}

/**
 * Analyze text sentiment using rule-based approach
 * @param {Object} params - Parameters containing text to analyze
 * @param {Object} api - Plugin API
 * @returns {Object} Sentiment analysis results
 */
async function analyzeSentiment(params, api) {
  const { text } = params
  
  if (!text || typeof text !== 'string') {
    throw new Error('Text parameter is required and must be a string')
  }

  api.log('info', `Analyzing sentiment for text of length ${text.length}`)

  // Simple sentiment analysis using word lists
  const positiveWords = [
    'amazing', 'awesome', 'excellent', 'fantastic', 'great', 'wonderful',
    'brilliant', 'outstanding', 'superb', 'magnificent', 'perfect', 'love',
    'happy', 'joy', 'pleased', 'satisfied', 'delighted', 'thrilled'
  ]

  const negativeWords = [
    'terrible', 'awful', 'horrible', 'bad', 'worst', 'hate', 'angry',
    'frustrated', 'disappointed', 'upset', 'sad', 'depressed', 'annoyed',
    'disgusted', 'furious', 'miserable', 'pathetic', 'useless'
  ]

  const words = text.toLowerCase().split(/\W+/).filter(word => word.length > 0)
  
  let positiveScore = 0
  let negativeScore = 0
  
  words.forEach(word => {
    if (positiveWords.includes(word)) positiveScore++
    if (negativeWords.includes(word)) negativeScore++
  })

  const totalSentimentWords = positiveScore + negativeScore
  let sentiment = 'neutral'
  let confidence = 0.5

  if (totalSentimentWords > 0) {
    const positiveRatio = positiveScore / totalSentimentWords
    confidence = Math.abs(positiveRatio - 0.5) * 2

    if (positiveRatio > 0.6) {
      sentiment = 'positive'
    } else if (positiveRatio < 0.4) {
      sentiment = 'negative'
    }
  }

  // Update analysis count
  const currentCount = await api.storage.get('analysis_count') || 0
  await api.storage.set('analysis_count', currentCount + 1)

  return {
    sentiment,
    confidence: Math.round(confidence * 100) / 100,
    positiveWords: positiveScore,
    negativeWords: negativeScore,
    totalWords: words.length,
    analysis: {
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    }
  }
}

/**
 * Calculate readability statistics
 * @param {Object} params - Parameters containing text to analyze
 * @param {Object} api - Plugin API
 * @returns {Object} Readability analysis results
 */
async function analyzeReadability(params, api) {
  const { text } = params

  if (!text || typeof text !== 'string') {
    throw new Error('Text parameter is required and must be a string')
  }

  api.log('info', `Analyzing readability for text of length ${text.length}`)

  // Basic readability metrics
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0)
  const words = text.split(/\s+/).filter(w => w.length > 0)
  const syllables = words.reduce((total, word) => {
    return total + countSyllables(word)
  }, 0)

  const avgWordsPerSentence = words.length / sentences.length
  const avgSyllablesPerWord = syllables / words.length

  // Flesch Reading Ease Score
  const fleschScore = 206.835 - (1.015 * avgWordsPerSentence) - (84.6 * avgSyllablesPerWord)
  
  // Flesch-Kincaid Grade Level
  const gradeLevel = (0.39 * avgWordsPerSentence) + (11.8 * avgSyllablesPerWord) - 15.59

  let readabilityLevel = 'graduate'
  if (fleschScore >= 90) readabilityLevel = 'very easy'
  else if (fleschScore >= 80) readabilityLevel = 'easy'
  else if (fleschScore >= 70) readabilityLevel = 'fairly easy'
  else if (fleschScore >= 60) readabilityLevel = 'standard'
  else if (fleschScore >= 50) readabilityLevel = 'fairly difficult'
  else if (fleschScore >= 30) readabilityLevel = 'difficult'

  return {
    fleschScore: Math.round(fleschScore * 100) / 100,
    gradeLevel: Math.round(gradeLevel * 100) / 100,
    readabilityLevel,
    statistics: {
      sentences: sentences.length,
      words: words.length,
      syllables,
      avgWordsPerSentence: Math.round(avgWordsPerSentence * 100) / 100,
      avgSyllablesPerWord: Math.round(avgSyllablesPerWord * 100) / 100
    },
    analysis: {
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    }
  }
}

/**
 * Extract keywords and key phrases from text
 * @param {Object} params - Parameters containing text to analyze
 * @param {Object} api - Plugin API
 * @returns {Object} Keyword extraction results
 */
async function extractKeywords(params, api) {
  const { text, maxKeywords = 10 } = params

  if (!text || typeof text !== 'string') {
    throw new Error('Text parameter is required and must be a string')
  }

  api.log('info', `Extracting keywords from text of length ${text.length}`)

  // Common stop words to filter out
  const stopWords = new Set([
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from',
    'has', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the',
    'to', 'was', 'will', 'with', 'would', 'this', 'these', 'they',
    'we', 'been', 'their', 'said', 'each', 'which', 'she', 'do',
    'how', 'if', 'had', 'what', 'where', 'who', 'when', 'why'
  ])

  // Extract words and count frequencies
  const words = text.toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word))

  const wordFreq = {}
  words.forEach(word => {
    wordFreq[word] = (wordFreq[word] || 0) + 1
  })

  // Sort by frequency and get top keywords
  const keywords = Object.entries(wordFreq)
    .sort(([,a], [,b]) => b - a)
    .slice(0, maxKeywords)
    .map(([word, freq]) => ({
      word,
      frequency: freq,
      relevance: Math.round((freq / words.length) * 100 * 100) / 100
    }))

  // Extract potential key phrases (2-3 word combinations)
  const phrases = []
  const cleanText = text.toLowerCase().replace(/[^\w\s]/g, ' ')
  const textWords = cleanText.split(/\s+/).filter(w => w.length > 0)
  
  for (let i = 0; i < textWords.length - 1; i++) {
    const phrase = `${textWords[i]} ${textWords[i + 1]}`
    if (!stopWords.has(textWords[i]) && !stopWords.has(textWords[i + 1])) {
      phrases.push(phrase)
    }
  }

  const phraseFreq = {}
  phrases.forEach(phrase => {
    phraseFreq[phrase] = (phraseFreq[phrase] || 0) + 1
  })

  const keyPhrases = Object.entries(phraseFreq)
    .filter(([,freq]) => freq > 1)
    .sort(([,a], [,b]) => b - a)
    .slice(0, Math.floor(maxKeywords / 2))
    .map(([phrase, freq]) => ({
      phrase,
      frequency: freq,
      relevance: Math.round((freq / phrases.length) * 100 * 100) / 100
    }))

  return {
    keywords,
    keyPhrases,
    statistics: {
      totalWords: words.length,
      uniqueWords: Object.keys(wordFreq).length,
      averageWordLength: Math.round(words.reduce((sum, w) => sum + w.length, 0) / words.length * 100) / 100
    },
    analysis: {
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    }
  }
}

/**
 * Perform comprehensive text analysis
 * @param {Object} params - Parameters containing text and analysis options
 * @param {Object} api - Plugin API
 * @returns {Object} Complete analysis results
 */
async function analyzeText(params, api) {
  const { text, includeAll = true } = params

  if (!text || typeof text !== 'string') {
    throw new Error('Text parameter is required and must be a string')
  }

  api.log('info', `Performing comprehensive analysis for text of length ${text.length}`)

  const results = {
    metadata: {
      textLength: text.length,
      analysisDate: new Date().toISOString(),
      pluginVersion: '1.0.0'
    }
  }

  if (includeAll) {
    // Run all analyses
    const [sentiment, readability, keywords] = await Promise.all([
      analyzeSentiment({ text }, api),
      analyzeReadability({ text }, api),
      extractKeywords({ text }, api)
    ])

    results.sentiment = sentiment
    results.readability = readability
    results.keywords = keywords
  }

  // Emit analysis complete event
  api.events.emit('analysis-complete', {
    textLength: text.length,
    timestamp: new Date().toISOString()
  })

  return results
}

/**
 * Get plugin statistics
 * @param {Object} params - Parameters (unused)
 * @param {Object} api - Plugin API
 * @returns {Object} Plugin usage statistics
 */
async function getStats(params, api) {
  const analysisCount = await api.storage.get('analysis_count') || 0
  const initialized = await api.storage.get('initialized') || false

  return {
    totalAnalyses: analysisCount,
    initialized,
    version: '1.0.0',
    capabilities: [
      'sentiment-analysis',
      'readability-analysis', 
      'keyword-extraction',
      'comprehensive-analysis'
    ]
  }
}

// Helper function to count syllables in a word
function countSyllables(word) {
  word = word.toLowerCase()
  if (word.length <= 3) return 1
  
  word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '')
  word = word.replace(/^y/, '')
  
  const matches = word.match(/[aeiouy]{1,2}/g)
  const syllables = matches ? matches.length : 1
  
  return Math.max(1, syllables)
}

// Export plugin methods
module.exports = {
  initialize,
  analyzeSentiment,
  analyzeReadability,
  extractKeywords,
  analyzeText,
  getStats
}
