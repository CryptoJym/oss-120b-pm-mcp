#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from '@modelcontextprotocol/sdk/types.js';
import axios from 'axios';
import dotenv from 'dotenv';
import winston from 'winston';
import { OSS120BClient } from './oss120b-client.js';
import { AutonomousPMEngine } from './autonomous-engine.js';
import { PRIME_DIRECTIVE } from './prime-directive.js';

// Load environment variables
dotenv.config();

// Configure logging
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'oss-120b-pm.log' }),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});

// Initialize components
const oss120b = new OSS120BClient({
  baseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
  model: process.env.OSS_MODEL || 'gpt-oss:120b',
  apiKey: process.env.OLLAMA_API_KEY
});

const pmEngine = new AutonomousPMEngine({
  motionApiKey: process.env.MOTION_API_KEY,
  notionApiKey: process.env.NOTION_API_KEY,
  githubToken: process.env.GITHUB_TOKEN,
  mem0ApiKey: process.env.MEM0_API_KEY,
  oss120bClient: oss120b
});

// Define available tools
const TOOLS: Tool[] = [
  {
    name: 'analyze_project',
    description: 'Analyze a GitHub repository and extract project information autonomously',
    inputSchema: {
      type: 'object',
      properties: {
        repo_owner: { type: 'string', description: 'Repository owner (username or org)' },
        repo_name: { type: 'string', description: 'Repository name' },
        deep_analysis: { type: 'boolean', description: 'Perform deep analysis including README, issues, PRs' }
      },
      required: ['repo_owner', 'repo_name']
    }
  },
  {
    name: 'sync_projects',
    description: 'Run autonomous synchronization between GitHub, Notion, and Motion',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { 
          type: 'string', 
          enum: ['full', 'quick', 'changes_only'],
          description: 'Sync mode: full (all projects), quick (active only), changes_only (modified recently)'
        },
        dry_run: { type: 'boolean', description: 'Preview changes without applying them' }
      }
    }
  },
  {
    name: 'detect_patterns',
    description: 'Detect patterns in project management activities and suggest optimizations',
    inputSchema: {
      type: 'object',
      properties: {
        days_back: { type: 'number', description: 'Number of days to analyze (default: 7)' },
        min_confidence: { type: 'number', description: 'Minimum confidence threshold (0-1)' }
      }
    }
  },
  {
    name: 'populate_fields',
    description: 'Autonomously populate missing Notion fields based on GitHub data',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: 'Notion project ID or GitHub repo full name' },
        auto_approve: { type: 'boolean', description: 'Auto-approve high confidence suggestions' }
      },
      required: ['project_id']
    }
  },
  {
    name: 'generate_summary',
    description: 'Generate daily/weekly summary report of PM activities',
    inputSchema: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: ['daily', 'weekly', 'custom'], description: 'Report period' },
        start_date: { type: 'string', description: 'Start date for custom period (ISO format)' },
        end_date: { type: 'string', description: 'End date for custom period (ISO format)' }
      }
    }
  },
  {
    name: 'self_optimize',
    description: 'Run self-optimization analysis and get improvement recommendations',
    inputSchema: {
      type: 'object',
      properties: {
        include_metrics: { type: 'boolean', description: 'Include detailed performance metrics' },
        apply_recommendations: { type: 'boolean', description: 'Automatically apply safe recommendations' }
      }
    }
  },
  {
    name: 'query_pm',
    description: 'Query the PM agent with natural language for any project management task',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Natural language query or instruction' },
        context: { type: 'object', description: 'Additional context for the query' }
      },
      required: ['query']
    }
  },
  {
    name: 'get_prime_directive',
    description: 'Retrieve the current prime directive and operational parameters',
    inputSchema: {
      type: 'object',
      properties: {
        section: { 
          type: 'string', 
          description: 'Specific section to retrieve (optional)',
          enum: ['identity', 'capabilities', 'boundaries', 'patterns', 'mcp_integration', 'all']
        }
      }
    }
  },
  {
    name: 'set_automation_rules',
    description: 'Configure automation rules and thresholds',
    inputSchema: {
      type: 'object',
      properties: {
        stale_threshold_days: { type: 'number', description: 'Days before marking project stale' },
        auto_populate_confidence: { type: 'number', description: 'Minimum confidence for auto-population' },
        pattern_detection_frequency: { type: 'string', enum: ['hourly', 'daily', 'weekly'] }
      }
    }
  }
];

// Create MCP server
const server = new Server(
  {
    name: 'oss-120b-pm-mcp',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Handle tool listing
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools: TOOLS };
});

// Handle tool execution
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  
  logger.info(`Executing tool: ${name}`, { args });
  
  try {
    switch (name) {
      case 'analyze_project':
        const analysis = await pmEngine.analyzeProject(
          args?.repo_owner as string,
          args?.repo_name as string,
          args?.deep_analysis as boolean
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(analysis, null, 2)
            }
          ]
        };
        
      case 'sync_projects':
        const syncResult = await pmEngine.syncProjects(
          args?.mode as string || 'quick',
          args?.dry_run as boolean
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(syncResult, null, 2)
            }
          ]
        };
        
      case 'detect_patterns':
        const patterns = await pmEngine.detectPatterns(
          args?.days_back as number || 7,
          args?.min_confidence as number || 0.7
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(patterns, null, 2)
            }
          ]
        };
        
      case 'populate_fields':
        const population = await pmEngine.populateFields(
          args?.project_id as string,
          args?.auto_approve as boolean
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(population, null, 2)
            }
          ]
        };
        
      case 'generate_summary':
        const summary = await pmEngine.generateSummary(
          args?.period as string || 'daily',
          args?.start_date as string,
          args?.end_date as string
        );
        return {
          content: [
            {
              type: 'text',
              text: summary
            }
          ]
        };
        
      case 'self_optimize':
        const optimization = await pmEngine.selfOptimize(
          args?.include_metrics as boolean,
          args?.apply_recommendations as boolean
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(optimization, null, 2)
            }
          ]
        };
        
      case 'query_pm':
        const response = await pmEngine.queryPM(
          args?.query as string,
          args?.context as any
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(response, null, 2)
            }
          ]
        };
        
      case 'get_prime_directive':
        const directive = pmEngine.getPrimeDirective(args?.section as string);
        return {
          content: [
            {
              type: 'text',
              text: directive
            }
          ]
        };
        
      case 'set_automation_rules':
        const rules = await pmEngine.setAutomationRules(args);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(rules, null, 2)
            }
          ]
        };
        
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    logger.error(`Tool execution failed: ${name}`, error);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            error: error instanceof Error ? error.message : 'Unknown error',
            tool: name,
            args
          }, null, 2)
        }
      ]
    };
  }
});

// Start the server
async function main() {
  logger.info('Starting OSS 120B PM MCP Server...');
  
  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  logger.info('OSS 120B PM MCP Server running');
  logger.info(`Prime Directive loaded: ${PRIME_DIRECTIVE.substring(0, 100)}...`);
  
  // Run initial sync on startup if enabled
  if (process.env.AUTO_SYNC_ON_START === 'true') {
    logger.info('Running initial sync...');
    await pmEngine.syncProjects('quick', false);
  }
}

main().catch((error) => {
  logger.error('Server startup failed:', error);
  process.exit(1);
});