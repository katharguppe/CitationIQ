export interface AgentRecoRecommendation {
  type: string;
  priority: number;
  description: string;
  effort: 'low' | 'medium' | 'high';
  expected_impact: 'low' | 'medium' | 'high';
}

export interface RecoPerPrompt {
  prompt_id: string;
  competitors_found: string[];
  why_they_rank: string[];
  why_we_are_low: string[];
  recommendations: AgentRecoRecommendation[];
  sentiment_summary: string;
}
