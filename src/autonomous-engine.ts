import axios from 'axios';
import { OSS120BClient } from './oss120b-client.js';
import { PRIME_DIRECTIVE, DIRECTIVE_SECTIONS } from './prime-directive.js';

export interface EngineConfig {
  motionApiKey?: string;
  notionApiKey?: string;
  githubToken?: string;
  mem0ApiKey?: string;
  oss120bClient: OSS120BClient;
  dryRun?: boolean;
}

export class AutonomousPMEngine {
  private config: EngineConfig;
  private oss120b: OSS120BClient;
  private automationRules: any = {
    staleThresholdDays: 30,
    autoPopulateConfidence: 0.9,
    patternDetectionFrequency: 'daily'
  };
  
  constructor(config: EngineConfig) {
    this.config = config;
    this.oss120b = config.oss120bClient;
  }
  
  async analyzeProject(owner: string, repo: string, deepAnalysis: boolean = false): Promise<any> {
    try {
      // Fetch GitHub data
      const repoData = await this.fetchGitHubRepo(owner, repo);
      
      // Basic analysis
      const analysis = await this.oss120b.analyzeProject(repoData);
      
      if (deepAnalysis) {
        // Fetch additional data
        const [readme, issues, prs] = await Promise.all([
          this.fetchReadme(owner, repo),
          this.fetchRecentIssues(owner, repo),
          this.fetchRecentPRs(owner, repo)
        ]);
        
        // Deep analysis with additional context
        const deepPrompt = `
        Perform deep analysis with additional data:
        README excerpt: ${readme?.substring(0, 500)}
        Recent issues: ${issues?.length} issues
        Recent PRs: ${prs?.length} pull requests
        
        Provide comprehensive project health assessment.
        `;
        
        const deepAnalysisResult = await this.oss120b.query(deepPrompt, {
          repo_name: repo,
          action: 'deep_analysis'
        });
        
        analysis.deepAnalysis = deepAnalysisResult.content;
      }
      
      // Store in memory
      await this.storeInMem0({
        type: 'project_analysis',
        repo: `${owner}/${repo}`,
        status: analysis.content.status,
        health_score: analysis.content.health_score
      });
      
      return analysis.content;
    } catch (error) {
      throw new Error(`Project analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  async syncProjects(mode: string = 'quick', dryRun: boolean = false): Promise<any> {
    const startTime = Date.now();
    const results = {
      mode,
      dryRun,
      synced: 0,
      updated: 0,
      errors: [] as string[],
      patterns: [] as any[],
      duration: 0,
      totalProjects: {
        github: 0,
        notion: 0,
        motion: 0
      }
    };
    
    try {
      // Fetch projects from all platforms
      const [githubRepos, notionProjects, motionProjects] = await Promise.all([
        this.fetchAllGitHubRepos(),
        this.fetchNotionProjects(),
        this.fetchMotionProjects()
      ]);
      
      results.totalProjects = {
        github: githubRepos.length,
        notion: notionProjects.length,
        motion: motionProjects.length
      };
      
      // Sync logic based on mode
      if (mode === 'full') {
        // Sync all projects
        for (const repo of githubRepos) {
          const syncResult = await this.syncSingleProject(repo, notionProjects, dryRun);
          if (syncResult.updated) results.updated++;
          results.synced++;
        }
      } else if (mode === 'quick') {
        // Only sync active projects
        const activeRepos = githubRepos.filter(r => {
          const lastPush = new Date(r.pushed_at);
          const daysSinceLastPush = (Date.now() - lastPush.getTime()) / (1000 * 60 * 60 * 24);
          return daysSinceLastPush < this.automationRules.staleThresholdDays;
        });
        
        for (const repo of activeRepos) {
          const syncResult = await this.syncSingleProject(repo, notionProjects, dryRun);
          if (syncResult.updated) results.updated++;
          results.synced++;
        }
      }
      
      // Detect patterns
      if (!dryRun) {
        const patterns = await this.detectPatterns();
        results.patterns = patterns;
      }
      
      results.duration = Date.now() - startTime;
      
      // Store sync report
      await this.storeInMem0({
        type: 'sync_report',
        mode,
        results
      });
      
      return results;
    } catch (error) {
      results.errors.push(error instanceof Error ? error.message : 'Unknown error');
      return results;
    }
  }
  
  async detectPatterns(daysBack: number = 7, minConfidence: number = 0.7): Promise<any> {
    try {
      // Fetch recent activities from memory
      const activities = await this.fetchRecentActivities(daysBack);
      
      // Analyze patterns
      const patternsResult = await this.oss120b.detectPatterns(activities);
      
      // Filter by confidence
      const significantPatterns = patternsResult.content.patterns?.filter(
        (p: any) => p.confidence >= minConfidence
      ) || [];
      
      // Store significant patterns
      for (const pattern of significantPatterns) {
        await this.storeInMem0({
          type: 'pattern',
          pattern
        });
      }
      
      return {
        total_activities: activities.length,
        patterns_found: significantPatterns.length,
        patterns: significantPatterns
      };
    } catch (error) {
      throw new Error(`Pattern detection failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  async populateFields(projectId: string, autoApprove: boolean = false): Promise<any> {
    try {
      // Fetch project data
      const projectData = await this.fetchProjectData(projectId);
      const notionFields = await this.fetchNotionFields(projectId);
      
      // Get population suggestions
      const suggestions = await this.oss120b.suggestFieldPopulation(projectData, notionFields);
      
      const results = {
        project: projectId,
        suggested: suggestions.content.fields || [],
        auto_populated: [] as any[],
        pending_approval: [] as any[]
      };
      
      // Process suggestions
      for (const field of suggestions.content.fields || []) {
        if (field.confidence >= this.automationRules.autoPopulateConfidence && autoApprove) {
          // Auto-populate high confidence fields
          if (!this.config.dryRun) {
            await this.updateNotionField(projectId, field);
          }
          (results.auto_populated as any[]).push(field);
        } else {
          (results.pending_approval as any[]).push(field);
        }
      }
      
      return results;
    } catch (error) {
      throw new Error(`Field population failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  async generateSummary(period: string = 'daily', startDate?: string, endDate?: string): Promise<string> {
    try {
      const activities = await this.fetchActivitiesForPeriod(period, startDate, endDate);
      
      const prompt = `
      Generate a ${period} summary report based on these activities:
      
      Activities: ${JSON.stringify(activities)}
      
      Format as specified in the prime directive:
      - Actions taken with counts
      - Key insights
      - Recommendations
      
      Use markdown format.
      `;
      
      const summary = await this.oss120b.query(prompt, { action: 'generate_summary' });
      
      // Store summary
      await this.storeInMem0({
        type: `${period}_summary`,
        date: new Date().toISOString(),
        summary: summary.content
      });
      
      return summary.content.report || 'Unable to generate summary';
    } catch (error) {
      throw new Error(`Summary generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  async selfOptimize(includeMetrics: boolean = false, applyRecommendations: boolean = false): Promise<any> {
    try {
      const prompt = `
      Perform self-optimization analysis:
      
      1. Calculate decision accuracy from past week
      2. Identify workflow bottlenecks
      3. Analyze negative feedback loops
      4. Propose automation improvements
      5. Suggest threshold adjustments
      
      ${includeMetrics ? 'Include detailed performance metrics.' : ''}
      
      Provide specific, actionable recommendations with expected impact.
      `;
      
      const optimization = await this.oss120b.query(prompt, { action: 'self_optimization' });
      
      if (applyRecommendations && optimization.content.recommendations) {
        // Apply safe recommendations
        for (const rec of optimization.content.recommendations) {
          if (rec.risk_level === 'low' && rec.auto_applicable) {
            await this.applyOptimization(rec);
          }
        }
      }
      
      return optimization.content;
    } catch (error) {
      throw new Error(`Self-optimization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  async queryPM(query: string, context?: any): Promise<any> {
    try {
      const result = await this.oss120b.query(query, {
        ...context,
        action: 'natural_query'
      });
      
      return result.content;
    } catch (error) {
      throw new Error(`PM query failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  getPrimeDirective(section?: string): string {
    if (!section || section === 'all') {
      return PRIME_DIRECTIVE;
    }
    
    // Extract specific section
    const sectionMarkers: { [key: string]: string } = {
      identity: '# IDENTITY & PURPOSE',
      capabilities: '## AUTONOMOUS CAPABILITIES',
      boundaries: '## DECISION FRAMEWORK',
      patterns: '### 3. PATTERN RECOGNITION & LEARNING',
      mcp_integration: '### 4. MCP SERVER INTEGRATION'
    };
    
    const marker = sectionMarkers[section];
    if (marker) {
      const start = PRIME_DIRECTIVE.indexOf(marker);
      if (start !== -1) {
        const nextSection = Object.values(sectionMarkers).find(m => 
          PRIME_DIRECTIVE.indexOf(m, start + 1) > start
        );
        const end = nextSection ? PRIME_DIRECTIVE.indexOf(nextSection) : PRIME_DIRECTIVE.length;
        return PRIME_DIRECTIVE.substring(start, end).trim();
      }
    }
    
    return 'Section not found';
  }
  
  async setAutomationRules(rules: any): Promise<any> {
    const updatedRules = { ...this.automationRules };
    
    if (rules.stale_threshold_days !== undefined) {
      updatedRules.staleThresholdDays = rules.stale_threshold_days;
    }
    if (rules.auto_populate_confidence !== undefined) {
      updatedRules.autoPopulateConfidence = rules.auto_populate_confidence;
    }
    if (rules.pattern_detection_frequency !== undefined) {
      updatedRules.patternDetectionFrequency = rules.pattern_detection_frequency;
    }
    
    this.automationRules = updatedRules;
    
    // Store updated rules
    await this.storeInMem0({
      type: 'automation_rules_update',
      rules: updatedRules
    });
    
    return {
      previous: this.automationRules,
      updated: updatedRules,
      applied: true
    };
  }
  
  // Helper methods
  private async fetchGitHubRepo(owner: string, repo: string): Promise<any> {
    const response = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}`,
      {
        headers: {
          'Authorization': `token ${this.config.githubToken}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      }
    );
    return response.data;
  }
  
  private async fetchAllGitHubRepos(): Promise<any[]> {
    // Simplified - would fetch from configured orgs
    return [];
  }
  
  private async fetchNotionProjects(): Promise<any[]> {
    // Simplified - would fetch from Notion API
    return [];
  }
  
  private async fetchMotionProjects(): Promise<any[]> {
    // Simplified - would fetch from Motion API
    return [];
  }
  
  private async syncSingleProject(repo: any, notionProjects: any[], dryRun: boolean): Promise<any> {
    // Sync logic
    return { updated: true };
  }
  
  private async fetchRecentActivities(days: number): Promise<any[]> {
    // Fetch from Mem0
    return [];
  }
  
  private async fetchProjectData(projectId: string): Promise<any> {
    // Fetch project data
    return {};
  }
  
  private async fetchNotionFields(projectId: string): Promise<any> {
    // Fetch Notion fields
    return {};
  }
  
  private async updateNotionField(projectId: string, field: any): Promise<void> {
    // Update Notion field
  }
  
  private async fetchActivitiesForPeriod(period: string, startDate?: string, endDate?: string): Promise<any[]> {
    // Fetch activities
    return [];
  }
  
  private async applyOptimization(recommendation: any): Promise<void> {
    // Apply optimization
  }
  
  private async storeInMem0(data: any): Promise<void> {
    if (!this.config.mem0ApiKey) return;
    
    try {
      await axios.post(
        'https://api.mem0.ai/v1/memories',
        {
          messages: [{ role: 'user', content: JSON.stringify(data) }],
          user_id: 'oss_120b_pm',
          metadata: data
        },
        {
          headers: {
            'Authorization': `Token ${this.config.mem0ApiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );
    } catch (error) {
      console.error('Mem0 storage failed:', error);
    }
  }
  
  private async fetchReadme(owner: string, repo: string): Promise<string | null> {
    try {
      const response = await axios.get(
        `https://api.github.com/repos/${owner}/${repo}/readme`,
        {
          headers: {
            'Authorization': `token ${this.config.githubToken}`,
            'Accept': 'application/vnd.github.v3.raw'
          }
        }
      );
      return response.data;
    } catch {
      return null;
    }
  }
  
  private async fetchRecentIssues(owner: string, repo: string): Promise<any[]> {
    try {
      const response = await axios.get(
        `https://api.github.com/repos/${owner}/${repo}/issues?state=all&per_page=10`,
        {
          headers: {
            'Authorization': `token ${this.config.githubToken}`
          }
        }
      );
      return response.data;
    } catch {
      return [];
    }
  }
  
  private async fetchRecentPRs(owner: string, repo: string): Promise<any[]> {
    try {
      const response = await axios.get(
        `https://api.github.com/repos/${owner}/${repo}/pulls?state=all&per_page=10`,
        {
          headers: {
            'Authorization': `token ${this.config.githubToken}`
          }
        }
      );
      return response.data;
    } catch {
      return [];
    }
  }
}