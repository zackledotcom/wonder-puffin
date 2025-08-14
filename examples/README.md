# Phase 3 Examples - Workflows and Plugins

This directory contains examples demonstrating the advanced Phase 3 capabilities of Puffin AI, including workflow automation and the plugin system.

## 📁 Directory Structure

```
examples/
├── workflows/           # Example workflow definitions
│   ├── intelligent-research-assistant.json
│   └── content-creation-pipeline.json
├── plugins/            # Example plugin implementations
│   └── text-analyzer/  # Advanced text analysis plugin
│       ├── manifest.json
│       └── index.js
└── README.md          # This file
```

---

## 🔄 **Workflow Examples**

### 1. Intelligent Research Assistant

**File**: `workflows/intelligent-research-assistant.json`

**Purpose**: Automated research workflow that searches existing knowledge, identifies gaps, and generates comprehensive research reports.

**Features**:
- Memory search for existing knowledge
- Gap analysis using AI
- Multi-faceted research approach
- Comprehensive report synthesis
- Results storage for future reference

**Usage**:
```javascript
// Execute via API
const execution = await window.api.executeWorkflow('intelligent-research-assistant', {
  topic: 'artificial intelligence in healthcare',
  depth: 'comprehensive'
})

// Monitor execution
const status = await window.api.getWorkflowExecution(execution.id)
```

**Input Parameters**:
- `topic` (string): Research topic or question
- `audience` (optional): Target audience for the research

**Output**: Comprehensive research report with structured sections covering fundamentals, current developments, applications, and future outlook.

---

### 2. Content Creation Pipeline

**File**: `workflows/content-creation-pipeline.json`

**Purpose**: Automated content creation with AI-powered writing, review, and optimization.

**Features**:
- Context research and outline generation
- Multi-model content creation
- Automated review and improvement
- Quality validation
- SEO metadata generation
- Content storage with metadata

**Usage**:
```javascript
// Execute content creation workflow
const execution = await window.api.executeWorkflow('content-creation-pipeline', {
  topic: 'sustainable energy solutions',
  content_type: 'blog post',
  audience: 'general public',
  style: 'educational'
})
```

**Input Parameters**:
- `topic` (string): Content topic
- `content_type` (string): Type of content (blog post, article, etc.)
- `audience` (string): Target audience
- `style` (optional): Writing style preference

**Output**: Polished content with metadata, ready for publication.

---

## 🔌 **Plugin Examples**

### Text Analyzer Plugin

**Directory**: `plugins/text-analyzer/`

**Purpose**: Comprehensive text analysis capabilities including sentiment analysis, readability scoring, and keyword extraction.

**Installation**:
```javascript
// Install the plugin
await window.api.installPlugin('/path/to/examples/plugins/text-analyzer')

// Enable the plugin
await window.api.enablePlugin('text-analyzer')
```

**Available Methods**:

#### 1. Sentiment Analysis
```javascript
const result = await window.api.executePlugin('text-analyzer', 'analyzeSentiment', {
  text: 'This is an amazing product! I love using it every day.'
})

// Returns:
// {
//   sentiment: 'positive',
//   confidence: 0.85,
//   positiveWords: 2,
//   negativeWords: 0,
//   totalWords: 10
// }
```

#### 2. Readability Analysis
```javascript
const result = await window.api.executePlugin('text-analyzer', 'analyzeReadability', {
  text: 'Your text content here...'
})

// Returns:
// {
//   fleschScore: 72.5,
//   gradeLevel: 6.8,
//   readabilityLevel: 'fairly easy',
//   statistics: { sentences: 5, words: 45, syllables: 67 }
// }
```

#### 3. Keyword Extraction
```javascript
const result = await window.api.executePlugin('text-analyzer', 'extractKeywords', {
  text: 'Your text content here...',
  maxKeywords: 10
})

// Returns:
// {
//   keywords: [{ word: 'keyword', frequency: 3, relevance: 2.5 }],
//   keyPhrases: [{ phrase: 'key phrase', frequency: 2, relevance: 1.8 }]
// }
```

#### 4. Comprehensive Analysis
```javascript
const result = await window.api.executePlugin('text-analyzer', 'analyzeText', {
  text: 'Your text content here...',
  includeAll: true
})

// Returns complete analysis including sentiment, readability, and keywords
```

#### 5. Plugin Statistics
```javascript
const stats = await window.api.executePlugin('text-analyzer', 'getStats', {})

// Returns:
// {
//   totalAnalyses: 25,
//   initialized: true,
//   version: '1.0.0',
//   capabilities: ['sentiment-analysis', 'readability-analysis', ...]
// }
```

---

## 🚀 **Creating Your Own Examples**

### Custom Workflows

1. **Define Workflow Structure**:
```json
{
  "id": "my-custom-workflow",
  "name": "My Custom Workflow",
  "description": "Description of what this workflow does",
  "version": "1.0.0",
  "triggers": [{ "type": "manual", "config": {} }],
  "variables": { "key": "value" },
  "tasks": []
}
```

2. **Add Tasks**:
```json
{
  "id": "task-id",
  "type": "ollama|chroma|plugin|http|condition|delay|parallel|sequence",
  "name": "Task Name",
  "config": {},
  "dependencies": ["previous-task-id"],
  "timeout": 30000
}
```

3. **Test and Deploy**:
```javascript
// Create workflow from definition
const workflow = await window.api.createWorkflow(workflowDefinition)

// Execute workflow
const execution = await window.api.executeWorkflow(workflow.id, inputData)
```

### Custom Plugins

1. **Create Manifest** (`manifest.json`):
```json
{
  "id": "my-plugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "description": "Plugin description",
  "main": "index.js",
  "permissions": ["storage", "network"],
  "engines": { "puffin": ">=1.0.0" }
}
```

2. **Implement Plugin** (`index.js`):
```javascript
async function initialize(api) {
  api.log('info', 'Plugin initialized')
}

async function myMethod(params, api) {
  // Plugin logic here
  return { result: 'success' }
}

module.exports = {
  initialize,
  myMethod
}
```

3. **Install and Use**:
```javascript
await window.api.installPlugin('/path/to/plugin')
await window.api.enablePlugin('my-plugin')
const result = await window.api.executePlugin('my-plugin', 'myMethod', {})
```

---

## 🎯 **Best Practices**

### Workflow Design
- **Modular Tasks**: Keep tasks focused and reusable
- **Error Handling**: Define appropriate error handling strategies
- **Performance**: Set reasonable timeouts and concurrency limits
- **Testing**: Test workflows with various input scenarios
- **Documentation**: Include clear descriptions and examples

### Plugin Development
- **Security**: Only request necessary permissions
- **Error Handling**: Validate inputs and handle errors gracefully
- **Performance**: Implement efficient algorithms and resource usage
- **API Usage**: Use provided API methods for storage, logging, and events
- **Documentation**: Provide clear method documentation and examples

### Integration
- **Event-Driven**: Use events for loose coupling between components
- **Configuration**: Make workflows and plugins configurable
- **Monitoring**: Implement proper logging and telemetry
- **Versioning**: Use semantic versioning for compatibility

---

## 📊 **Monitoring and Debugging**

### Workflow Monitoring
```javascript
// Get workflow statistics
const stats = await window.api.getWorkflowStats()

// Monitor specific execution
const execution = await window.api.getWorkflowExecution(executionId)

// Get execution history
const history = await window.api.getWorkflowExecutions(workflowId)
```

### Plugin Monitoring
```javascript
// Get plugin statistics
const stats = await window.api.getPluginStats()

// Get installed plugins
const plugins = await window.api.getInstalledPlugins()

// Check plugin status
const plugin = await window.api.getPlugin('plugin-id')
```

### System Health
```javascript
// Get comprehensive system health
const health = await window.api.getSystemHealth()

// Get detailed metrics
const metrics = await window.api.getSystemMetrics()
```

---

## 🛠️ **Troubleshooting**

### Common Issues

1. **Workflow Execution Fails**:
   - Check task dependencies and order
   - Verify input parameters match expected format
   - Review timeout settings for long-running tasks
   - Check service availability (Ollama, ChromaDB)

2. **Plugin Installation Fails**:
   - Verify manifest.json format and required fields
   - Check permission requirements
   - Ensure main file exists and exports required methods
   - Review plugin directory structure

3. **Performance Issues**:
   - Monitor system metrics and resource usage
   - Optimize workflow concurrency settings
   - Review plugin resource consumption
   - Check connection pool statistics

### Debug Mode
```javascript
// Enable detailed logging
await window.api.updateSystemConfig({
  workflows: { enableLogging: true },
  plugins: { verboseLogging: true }
})

// Search logs for issues
const logs = await window.api.searchLogs({
  text: 'error',
  type: 'telemetry',
  limit: 50
})
```

---

## 📚 **Additional Resources**

- **Phase 3 Documentation**: See `PHASE_3_COMPLETE.md` for comprehensive implementation details
- **API Reference**: Check `src/types/api.ts` for complete API definitions
- **Test Examples**: Review `src/__tests__/phase3/` for testing patterns
- **Core Systems**: Explore `src/main/core/` for system implementations

---

## 🤝 **Contributing**

When contributing new examples:

1. Follow the established patterns and structures
2. Include comprehensive documentation and comments
3. Test thoroughly with various scenarios
4. Add appropriate error handling and validation
5. Update this README with your additions

For questions or support, refer to the main project documentation or open an issue in the repository.
