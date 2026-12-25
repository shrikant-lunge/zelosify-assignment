import { extractTextFromBuffer } from "./fileTextExtractor.js";
import { sanitizeResumeText, wrapUntrustedResume } from "./sanitizer.js";
import { validateParsedResume, validateScoringBreakdown } from "./schemaValidator.js";
import {
  DecisionLabel,
  FeatureVector,
  OpeningCriteria,
  ParsedResume,
  ScoringBreakdown,
} from "./types.js";

const SKILL_ALIASES: Record<string, string> = {
  js: "JavaScript",
  javascript: "JavaScript",
  ts: "TypeScript",
  typescript: "TypeScript",
  react: "React",
  "react.js": "React",
  reactjs: "React",
  next: "Next.js",
  "next.js": "Next.js",
  nextjs: "Next.js",
  node: "Node.js",
  "node.js": "Node.js",
  nodejs: "Node.js",
  postgres: "PostgreSQL",
  postgresql: "PostgreSQL",
  k8s: "Kubernetes",
  kubernetes: "Kubernetes",
  aws: "AWS",
  docker: "Docker",
  prisma: "Prisma",
  express: "Express",
  python: "Python",
  java: "Java",
  "spring boot": "Spring Boot",
  redux: "Redux",
  tailwind: "Tailwind CSS",
  "tailwind css": "Tailwind CSS",
  "rest api": "REST API",
  graphql: "GraphQL",
  sql: "SQL",
  "ci/cd": "CI/CD",
  terraform: "Terraform",
  keycloak: "Keycloak",
  oauth2: "OAuth2",
  jwt: "JWT",
  rbac: "RBAC",
  vitest: "Vitest",
  playwright: "Playwright",
  llm: "LLM",
  "prompt engineering": "Prompt Engineering",
  "json schema": "JSON Schema",
  linux: "Linux",
  go: "Go",
  kafka: "Kafka",
  "react native": "React Native",
  microservices: "Microservices",
};

const KNOWN_SKILLS = Array.from(new Set(Object.values(SKILL_ALIASES)));

export function normalizeSkill(rawSkill: string): string {
  const key = rawSkill.trim().toLowerCase();
  return SKILL_ALIASES[key] || rawSkill.trim();
}

export function normalizeSkillsList(skills: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const s of skills) {
    const norm = normalizeSkill(s);
    if (norm && !seen.has(norm.toLowerCase())) {
      seen.add(norm.toLowerCase());
      result.push(norm);
    }
  }
  return result;
}

/**
 * Extracts required skills from an opening's title and description.
 */
export function extractRequiredSkillsFromOpening(opening: OpeningCriteria): string[] {
  const combined = `${opening.title} ${opening.description || ""}`;
  const lower = combined.toLowerCase();
  const found: string[] = [];

  for (const [alias, canonical] of Object.entries(SKILL_ALIASES)) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
    if (regex.test(lower) && !found.includes(canonical)) {
      found.push(canonical);
    }
  }

  return found;
}

/**
 * Deterministic Experience Match:
 * - candidateExp < min -> 0
 * - within [min, max] (or >= min if max is null) -> 1
 * - above max -> 0.8
 */
export function calculateExperienceScore(
  candidateExp: number,
  experienceMin: number,
  experienceMax: number | null
): number {
  if (candidateExp < experienceMin) return 0;
  if (experienceMax !== null && candidateExp > experienceMax) return 0.8;
  return 1;
}

/**
 * Deterministic Skill Match:
 * overlap / requiredSkills (clamped to [0, 1])
 */
export function calculateSkillMatchScore(
  candidateSkills: string[],
  requiredSkills: string[]
): number {
  if (requiredSkills.length === 0) return 1;

  const candidateSet = new Set(
    normalizeSkillsList(candidateSkills).map((s) => s.toLowerCase())
  );
  const normalizedRequired = normalizeSkillsList(requiredSkills);

  let overlap = 0;
  for (const req of normalizedRequired) {
    if (candidateSet.has(req.toLowerCase())) {
      overlap++;
    }
  }

  return Number((overlap / normalizedRequired.length).toFixed(4));
}

/**
 * Deterministic Location Match:
 * - Remote -> 1
 * - Exact match -> 1
 * - Onsite mismatch -> 0.5
 */
export function calculateLocationMatchScore(
  candidateLocation: string,
  openingLocation: string | null
): number {
  const openLoc = (openingLocation || "").trim().toLowerCase();
  const candLoc = (candidateLocation || "").trim().toLowerCase();

  if (!openLoc || openLoc.includes("remote") || candLoc.includes("remote")) {
    return 1;
  }

  if (candLoc && (candLoc === openLoc || openLoc.includes(candLoc) || candLoc.includes(openLoc))) {
    return 1;
  }

  return 0.5;
}

/**
 * Mandatory Final Score Formula:
 * FinalScore = (0.5 * skillMatchScore) + (0.3 * experienceMatchScore) + (0.2 * locationMatchScore)
 */
export function calculateFinalScore(
  skillMatchScore: number,
  experienceMatchScore: number,
  locationMatchScore: number
): number {
  const score =
    0.5 * skillMatchScore +
    0.3 * experienceMatchScore +
    0.2 * locationMatchScore;
  return Number(Math.max(0, Math.min(1, score)).toFixed(4));
}

/**
 * Decision Thresholds:
 * >= 0.75 -> Recommended
 * 0.5 - 0.74 -> Borderline
 * < 0.5 -> Not Recommended
 */
export function classifyDecision(finalScore: number): {
  recommended: boolean;
  label: DecisionLabel;
} {
  if (finalScore >= 0.75) {
    return { recommended: true, label: "Recommended" };
  }
  if (finalScore >= 0.5) {
    return { recommended: false, label: "Borderline" };
  }
  return { recommended: false, label: "Not Recommended" };
}

export interface FileRetriever {
  getFileBuffer(s3Key: string): Promise<Buffer>;
}

/**
 * Tool Registry exposing the 5 callable tools for the AI Agent.
 */
export class AgentToolRegistry {
  constructor(private readonly fileRetriever: FileRetriever) {}

  /**
   * 1. Resume Parsing Tool: retrieves file from S3, extracts PDF/PPTX text, sanitizes it.
   */
  async resumeParsingTool(args: { s3Key: string }): Promise<{
    sanitizedResumeBlock: string;
    charCount: number;
    parsedHint: ParsedResume;
  }> {
    const buffer = await this.fileRetriever.getFileBuffer(args.s3Key);
    const rawText = await extractTextFromBuffer(buffer, args.s3Key);
    const sanitized = sanitizeResumeText(rawText);

    // Lightweight heuristic hint to assist tool-calling (LLM refines via feature_extraction_tool)
    const expMatch = sanitized.match(/(\d{1,2})\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:experience|exp)?/i);
    const experienceYears = expMatch ? Math.min(50, Number(expMatch[1])) : 0;

    const lower = sanitized.toLowerCase();
    const detectedSkills = KNOWN_SKILLS.filter((skill) => {
      const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(lower);
    });

    const locationMatch = sanitized.match(
      /(Remote|New York,\s*NY|Gotham City,\s*NY|Austin,\s*TX|Chicago,\s*IL|San Francisco,\s*CA)/i
    );

    const parsedHint = validateParsedResume({
      experienceYears,
      skills: detectedSkills,
      normalizedSkills: normalizeSkillsList(detectedSkills),
      location: locationMatch ? locationMatch[1] : "Unknown",
      education: [],
      keywords: detectedSkills.slice(0, 8),
    });

    return {
      sanitizedResumeBlock: wrapUntrustedResume(sanitized),
      charCount: sanitized.length,
      parsedHint,
    };
  }

  /**
   * 2. Skill Normalization Tool
   */
  async skillNormalizationTool(args: { skills: string[] }): Promise<{
    normalizedSkills: string[];
  }> {
    return {
      normalizedSkills: normalizeSkillsList(args.skills || []),
    };
  }

  /**
   * 3. Feature Extraction Tool: validates & structures candidate features against opening criteria.
   */
  async featureExtractionTool(args: {
    experienceYears: number;
    skills: string[];
    location: string;
    education?: string[];
    keywords?: string[];
  }): Promise<ParsedResume> {
    const normalizedSkills = normalizeSkillsList(args.skills || []);
    return validateParsedResume({
      experienceYears: Math.max(0, Number(args.experienceYears) || 0),
      skills: args.skills || [],
      normalizedSkills,
      location: args.location || "Unknown",
      education: args.education || [],
      keywords: args.keywords || normalizedSkills.slice(0, 8),
    });
  }

  /**
   * 4. Deterministic Matching Engine Tool
   */
  async deterministicMatchingEngine(
    args: {
      experienceYears: number;
      skills: string[];
      location: string;
    },
    opening: OpeningCriteria
  ): Promise<FeatureVector> {
    const requiredSkills = extractRequiredSkillsFromOpening(opening);
    const skillMatchScore = calculateSkillMatchScore(args.skills || [], requiredSkills);
    const experienceMatchScore = calculateExperienceScore(
      Number(args.experienceYears) || 0,
      opening.experienceMin,
      opening.experienceMax
    );
    const locationMatchScore = calculateLocationMatchScore(
      args.location || "",
      opening.location
    );

    return {
      experienceYears: Number(args.experienceYears) || 0,
      skills: normalizeSkillsList(args.skills || []),
      location: args.location || "Unknown",
      skillMatchScore,
      experienceMatchScore,
      locationMatchScore,
    };
  }

  /**
   * 5. Scoring Engine Tool (MANDATORY formula)
   */
  async scoringEngine(args: {
    skillMatchScore: number;
    experienceMatchScore: number;
    locationMatchScore: number;
  }): Promise<ScoringBreakdown> {
    const finalScore = calculateFinalScore(
      args.skillMatchScore,
      args.experienceMatchScore,
      args.locationMatchScore
    );

    return validateScoringBreakdown({
      skillMatchScore: Number(args.skillMatchScore),
      experienceMatchScore: Number(args.experienceMatchScore),
      locationMatchScore: Number(args.locationMatchScore),
      finalScore,
    });
  }
}

/**
 * Tool definitions in standard JSON Schema format for Gemini/Groq function calling.
 */
export const AGENT_TOOL_DEFINITIONS = [
  {
    name: "resume_parsing_tool",
    description:
      "Retrieves the candidate resume file (PDF or PPTX) from S3, extracts text, and sanitizes it against prompt injection.",
    parameters: {
      type: "object",
      properties: {
        s3Key: { type: "string", description: "The S3 object key of the resume." },
      },
      required: ["s3Key"],
    },
  },
  {
    name: "skill_normalization_tool",
    description: "Normalizes raw skill names to canonical technology names.",
    parameters: {
      type: "object",
      properties: {
        skills: {
          type: "array",
          items: { type: "string" },
          description: "List of extracted candidate skills.",
        },
      },
      required: ["skills"],
    },
  },
  {
    name: "feature_extraction_tool",
    description: "Validates and structures extracted candidate features into the required schema.",
    parameters: {
      type: "object",
      properties: {
        experienceYears: { type: "number" },
        skills: { type: "array", items: { type: "string" } },
        location: { type: "string" },
        education: { type: "array", items: { type: "string" } },
        keywords: { type: "array", items: { type: "string" } },
      },
      required: ["experienceYears", "skills", "location"],
    },
  },
  {
    name: "deterministic_matching_engine",
    description:
      "Computes deterministic skillMatchScore, experienceMatchScore, and locationMatchScore against the opening criteria.",
    parameters: {
      type: "object",
      properties: {
        experienceYears: { type: "number" },
        skills: { type: "array", items: { type: "string" } },
        location: { type: "string" },
      },
      required: ["experienceYears", "skills", "location"],
    },
  },
  {
    name: "scoring_engine",
    description:
      "Mandatory deterministic scoring engine that computes finalScore from skillMatchScore, experienceMatchScore, and locationMatchScore.",
    parameters: {
      type: "object",
      properties: {
        skillMatchScore: { type: "number" },
        experienceMatchScore: { type: "number" },
        locationMatchScore: { type: "number" },
      },
      required: ["skillMatchScore", "experienceMatchScore", "locationMatchScore"],
    },
  },
];
