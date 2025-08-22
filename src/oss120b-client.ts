import axios from 'axios';
import { PRIME_DIRECTIVE } from './prime-directive.js';

export interface OSS120BConfig {
  baseUrl: string;
  model: string;
  apiKey?: string;
}

export interface LLMResponse {
  content: any;
  confidence?: number;
  reasoning?: string;
}

export class OSS120BClient {
  private config: OSS120BConfig;
  
  constructor(config: OSS120BConfig) {
    this.config = config;
  }
  
  async query(prompt: string, context?: any): Promise<LLMResponse> {
    try {
      const messages = [
        { role: 'system', content: PRIME_DIRECTIVE },
        { role: 'user', content: prompt }
      ];
      
      // Add context if provided
      if (context) {
        messages.splice(1, 0, {
          role: 'assistant',
          content: `Context: ${JSON.stringify(context)}`
        });
      }
      
      const response = await axios.post(
        `${this.config.baseUrl}/v1/chat/completions`,
        {
          model: this.config.model,
          messages,
          temperature: 0.3,
          max_tokens: 2000,
          response_format: { type: 'json_object' }
        },
        {
          headers: {
            'Content-Type': 'application/json',
            ...(this.config.apiKey && { 'Authorization': `Bearer ${this.config.apiKey}` })
          }
        }
      );
      
      const content = JSON.parse(response.data.choices[0].message.content);
      
      return {
        content,
        confidence: content.confidence || 0.5,
        reasoning: content.reasoning
      };
    } catch (error) {
      console.error('OSS 120B query failed:', error);
      throw new Error(`LLM query failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  async analyzeProject(repoData: any): Promise<any> {
    const prompt = `
    Analyze this GitHub repository and extract project information:
    
    Repository: ${repoData.name}
    Description: ${repoData.description || 'No description'}
    Language: ${repoData.language || 'Unknown'}
    Last Push: ${repoData.pushed_at || 'Unknown'}
    Open Issues: ${repoData.open_issues_count || 0}
    Stars: ${repoData.stargazers_count || 0}
    
    Extract:
    1. Project status (Active/Stale/Archived)
    2. Technology stack
    3. Project health score (0-100)
    4. Recommended actions
    5. Missing information that should be gathered
    
    Return as JSON with confidence scores for each field.
    `;
    
    return this.query(prompt, { repo_name: repoData.name, action: 'project_analysis' });
  }
  
  async detectPatterns(activities: any[]): Promise<any> {
    const prompt = `
    Analyze these project management activities and identify patterns:
    
    Activities: ${JSON.stringify(activities.slice(0, 50))}
    
    Identify:
    1. Repeated manual actions that could be automated
    2. Project lifecycle patterns
    3. Technology stack correlations with project success
    4. Team velocity trends
    5. Potential workflow optimizations
    
    For each pattern, provide:
    - Pattern description
    - Frequency
    - Confidence score
    - Automation recommendation
    - Expected time savings
    `;
    
    return this.query(prompt, { action: 'pattern_detection' });
  }
  
  async suggestFieldPopulation(projectData: any, notionFields: any): Promise<any> {
    const prompt = `
    Given this project data from GitHub, determine what Notion fields can be populated:
    
    GitHub Data: ${JSON.stringify(projectData)}
    Current Notion Fields: ${JSON.stringify(notionFields)}
    
    For each field that can be populated:
    1. Field name
    2. Suggested value
    3. Confidence score
    4. Data source
    5. Reasoning
    
    Only suggest fields with confidence > 0.7
    `;
    
    return this.query(prompt, { action: 'field_population' });
  }
}