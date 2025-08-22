# OSS 120B PM MCP Server - Usage Guide

## Quick Start

### 1. Install the MCP Server

```bash
# Clone and build locally
git clone https://github.com/CryptoJym/oss-120b-pm-mcp.git
cd oss-120b-pm-mcp
npm install
npm run build

# Or install globally (once published to npm)
npm install -g @utlyze/oss-120b-pm-mcp
```

### 2. Configure Your MCP Client

For Claude Desktop, add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "oss-120b-pm": {
      "command": "node",
      "args": ["/path/to/oss-120b-pm-mcp/dist/index.js"],
      "env": {
        "OLLAMA_BASE_URL": "http://localhost:11434",
        "OSS_MODEL": "gpt-oss:120b",
        "MEM0_API_KEY": "m0-your-api-key",
        "GITHUB_TOKEN": "ghp_your-token",
        "NOTION_API_KEY": "ntn_your-key",
        "MOTION_API_KEY": "your-motion-key",
        "AUTO_SYNC_ON_START": "true"
      }
    }
  }
}
```

## Common Workflows

### Daily Project Sync

```javascript
// Morning sync routine
const morning_sync = async () => {
  // 1. Quick sync of active projects
  await sync_projects({ mode: 'quick' });
  
  // 2. Detect any new patterns
  await detect_patterns({ days_back: 1 });
  
  // 3. Generate daily summary
  await generate_summary({ period: 'daily' });
};
```

### New Repository Analysis

```javascript
// When adding a new project
const analyze_new_repo = async (owner, repo) => {
  // 1. Deep analysis with README and issues
  const analysis = await analyze_project({
    repo_owner: owner,
    repo_name: repo,
    deep_analysis: true
  });
  
  // 2. Auto-populate Notion fields
  await populate_fields({
    project_id: `${owner}/${repo}`,
    auto_approve: true
  });
};
```

### Weekly Optimization

```javascript
// Weekly self-improvement
const weekly_optimization = async () => {
  // 1. Run self-optimization
  const optimization = await self_optimize({
    include_metrics: true,
    apply_recommendations: true
  });
  
  // 2. Detect weekly patterns
  const patterns = await detect_patterns({
    days_back: 7,
    min_confidence: 0.8
  });
  
  // 3. Generate weekly report
  await generate_summary({ period: 'weekly' });
};
```

## Natural Language Queries

Use the `query_pm` tool for complex requests:

```javascript
// Ask anything about your projects
await query_pm({
  query: "Which projects haven't been updated in 2 weeks but have open PRs?",
  context: { include_metrics: true }
});

await query_pm({
  query: "What technology stacks are most common in our active projects?",
  context: { analyze_trends: true }
});

await query_pm({
  query: "Suggest which projects should be archived based on activity patterns",
  context: { threshold_days: 90 }
});
```

## Automation Rules

### Configure Thresholds

```javascript
// Adjust automation behavior
await set_automation_rules({
  stale_threshold_days: 45,        // Mark stale after 45 days
  auto_populate_confidence: 0.95,  // Only auto-populate at 95% confidence
  pattern_detection_frequency: 'daily'
});
```

### View Current Settings

```javascript
// Get current automation rules
const rules = await query_pm({
  query: "What are my current automation rules and thresholds?"
});
```

## Pattern Detection Examples

### Find Workflow Bottlenecks

```javascript
const bottlenecks = await detect_patterns({
  days_back: 30,
  min_confidence: 0.7
});

// Returns patterns like:
// - "PRs in TypeScript projects take 40% longer to merge"
// - "Projects without README have 3x more stale issues"
// - "Friday deployments correlate with Monday hotfixes"
```

### Optimize Based on Patterns

```javascript
// Let the PM suggest optimizations
const suggestions = await query_pm({
  query: "Based on detected patterns, what workflow changes would save the most time?",
  context: { 
    focus_on: ["automation", "process", "tooling"]
  }
});
```

## Field Population Strategies

### Conservative Approach

```javascript
// Only populate fields with very high confidence
await populate_fields({
  project_id: "utlyze/new-project",
  auto_approve: false  // Review all suggestions first
});
```

### Aggressive Automation

```javascript
// Auto-populate everything possible
await set_automation_rules({
  auto_populate_confidence: 0.7  // Lower threshold
});

// Then run population
await populate_fields({
  project_id: "ALL",  // Special keyword for all projects
  auto_approve: true
});
```

## Monitoring & Debugging

### Check PM Health

```javascript
// Get system status
const health = await query_pm({
  query: "Show me your current health status and any errors from the last 24 hours"
});
```

### View Decision Log

```javascript
// See what the PM has been doing
const decisions = await query_pm({
  query: "What decisions have you made in the last day?",
  context: { include_confidence_scores: true }
});
```

### Debug Sync Issues

```javascript
// Dry run to preview changes
const preview = await sync_projects({
  mode: 'full',
  dry_run: true  // Don't actually make changes
});
```

## Advanced Features

### Custom Sync Schedules

```javascript
// Sync only specific repos
await query_pm({
  query: "Sync only the fcra-compliance-system and utlyze-dashboard repos",
  context: { 
    repos: ["fcra-compliance-system", "utlyze-dashboard"],
    deep_sync: true 
  }
});
```

### Batch Operations

```javascript
// Update multiple projects at once
await query_pm({
  query: "Mark all projects with no activity in 60 days as 'On Hold'",
  context: { 
    confirm: true,
    reason: "Q4 2025 cleanup" 
  }
});
```

### Export Reports

```javascript
// Generate comprehensive reports
const report = await query_pm({
  query: "Generate a complete project portfolio health report",
  context: {
    format: "markdown",
    include_charts: true,
    save_to_notion: true
  }
});
```

## Tips & Best Practices

1. **Start with Quick Sync**: Use `mode: 'quick'` for daily syncs to save API calls
2. **Review Before Auto-Approve**: Set `auto_approve: false` initially to understand what changes will be made
3. **Use Natural Language**: The `query_pm` tool understands complex questions
4. **Monitor Patterns**: Weekly pattern detection helps identify optimization opportunities
5. **Adjust Thresholds**: Fine-tune automation rules based on your team's workflow
6. **Check Logs**: The PM logs all decisions to Mem0 for accountability

## Troubleshooting

### OSS 120B Not Responding

```bash
# Check if Ollama is running
curl http://localhost:11434/api/tags

# Verify model is loaded
ollama list | grep gpt-oss:120b
```

### API Rate Limits

```javascript
// Check current API usage
const usage = await query_pm({
  query: "Show me current API usage and rate limit status"
});
```

### Memory Issues

```javascript
// Clear old memories if needed
const cleanup = await query_pm({
  query: "Clean up memories older than 90 days",
  context: { confirm: true }
});
```