import Ajv from "ajv";
import { AgentOutput, ParsedResume, ScoringBreakdown } from "./types.js";

const ajv = new Ajv({ allErrors: true, removeAdditional: false });

const parsedResumeSchema = {
  type: "object",
  required: [
    "experienceYears",
    "skills",
    "normalizedSkills",
    "location",
    "education",
    "keywords",
  ],
  additionalProperties: false,
  properties: {
    experienceYears: { type: "number", minimum: 0, maximum: 60 },
    skills: { type: "array", items: { type: "string" } },
    normalizedSkills: { type: "array", items: { type: "string" } },
    location: { type: "string" },
    education: { type: "array", items: { type: "string" } },
    keywords: { type: "array", items: { type: "string" } },
  },
};

const scoringBreakdownSchema = {
  type: "object",
  required: [
    "skillMatchScore",
    "experienceMatchScore",
    "locationMatchScore",
    "finalScore",
  ],
  additionalProperties: false,
  properties: {
    skillMatchScore: { type: "number", minimum: 0, maximum: 1 },
    experienceMatchScore: { type: "number", minimum: 0, maximum: 1 },
    locationMatchScore: { type: "number", minimum: 0, maximum: 1 },
    finalScore: { type: "number", minimum: 0, maximum: 1 },
  },
};

const agentOutputSchema = {
  type: "object",
  required: ["recommended", "score", "confidence", "reason"],
  additionalProperties: false,
  properties: {
    recommended: { type: "boolean" },
    score: { type: "number", minimum: 0, maximum: 1 },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    reason: { type: "string", minLength: 1, maxLength: 1000 },
  },
};

const validateParsedResumeFn = ajv.compile(parsedResumeSchema);
const validateScoringFn = ajv.compile(scoringBreakdownSchema);
const validateAgentOutputFn = ajv.compile(agentOutputSchema);

export function validateParsedResume(data: unknown): ParsedResume {
  if (!validateParsedResumeFn(data)) {
    throw new Error(
      `Invalid ParsedResume schema: ${ajv.errorsText(validateParsedResumeFn.errors)}`
    );
  }
  return data as unknown as ParsedResume;
}

export function validateScoringBreakdown(data: unknown): ScoringBreakdown {
  if (!validateScoringFn(data)) {
    throw new Error(
      `Invalid ScoringBreakdown schema: ${ajv.errorsText(validateScoringFn.errors)}`
    );
  }
  return data as unknown as ScoringBreakdown;
}

export function validateAgentOutput(data: unknown): AgentOutput {
  if (!validateAgentOutputFn(data)) {
    throw new Error(
      `Invalid AgentOutput schema: ${ajv.errorsText(validateAgentOutputFn.errors)}`
    );
  }
  return data as unknown as AgentOutput;
}
