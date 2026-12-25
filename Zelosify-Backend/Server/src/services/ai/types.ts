export interface ParsedResume {
  experienceYears: number;
  skills: string[];
  normalizedSkills: string[];
  location: string;
  education: string[];
  keywords: string[];
}

export interface FeatureVector {
  experienceYears: number;
  skills: string[];
  location: string;
  skillMatchScore: number;
  experienceMatchScore: number;
  locationMatchScore: number;
}

export interface ScoringBreakdown {
  skillMatchScore: number;
  experienceMatchScore: number;
  locationMatchScore: number;
  finalScore: number;
}

export type DecisionLabel = "Recommended" | "Borderline" | "Not Recommended";

export interface AgentOutput {
  recommended: boolean;
  score: number;
  confidence: number;
  reason: string;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface OpeningCriteria {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  contractType: string | null;
  experienceMin: number;
  experienceMax: number | null;
}

export interface IntermediateMetadata {
  version: string;
  provider: string;
  toolsInvoked: string[];
  parsedResume?: ParsedResume;
  scoringBreakdown?: ScoringBreakdown;
  reasoningTrace?: string[];
  decisionLabel: DecisionLabel;
  tokenUsage: TokenUsage;
  parsingTimeMs: number;
  matchingTimeMs: number;
  totalLatencyMs: number;
  retries: number;
}
