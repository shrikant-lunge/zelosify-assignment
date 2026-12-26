import { describe, expect, it, vi, beforeEach } from "vitest";
import { AgentOrchestrator } from "../../src/services/ai/agentOrchestrator.js";
import { AgentToolRegistry, FileRetriever } from "../../src/services/ai/tools.js";
import { LLMClient, LLMMessage, LLMResponse } from "../../src/services/ai/llmClient.js";

vi.mock("../../src/services/ai/fileTextExtractor.js", () => ({
  extractTextFromBuffer: vi.fn(async () =>
    "Senior Engineer with 6 years experience in React, TypeScript, Node.js, PostgreSQL. Location: Remote."
  ),
}));

/**
 * Simulated Tool-Calling LLM that exercises:
 * 1. Dynamic tool calls (resume_parsing_tool -> skill_normalization_tool -> feature_extraction_tool -> deterministic_matching_engine -> scoring_engine)
 * 2. One malformed output to verify retry logic
 * 3. Final valid structured JSON output
 */
class SimulatedToolCallingLLM implements LLMClient {
  private step = 0;
  private emittedMalformedOnce = false;

  async chatWithTools(messages: LLMMessage[]): Promise<LLMResponse> {
    this.step++;
    const lastTool = [...messages].reverse().find((m) => m.role === "tool")?.toolName;

    if (this.step === 1) {
      return {
        content: null,
        toolCalls: [
          { id: "c1", name: "resume_parsing_tool", arguments: { s3Key: "t1/o1/1_cv.pdf" } },
        ],
        usage: { promptTokens: 50, completionTokens: 20, totalTokens: 70 },
        provider: "mock:gemini-2.0-flash",
      };
    }
    if (lastTool === "resume_parsing_tool") {
      return {
        content: null,
        toolCalls: [
          {
            id: "c2",
            name: "skill_normalization_tool",
            arguments: { skills: ["ReactJS", "TypeScript", "NodeJS", "Postgres"] },
          },
        ],
        usage: { promptTokens: 60, completionTokens: 20, totalTokens: 80 },
        provider: "mock:gemini-2.0-flash",
      };
    }
    if (lastTool === "skill_normalization_tool") {
      return {
        content: null,
        toolCalls: [
          {
            id: "c3",
            name: "feature_extraction_tool",
            arguments: {
              experienceYears: 6,
              skills: ["React", "TypeScript", "Node.js", "PostgreSQL"],
              location: "Remote",
            },
          },
        ],
        usage: { promptTokens: 60, completionTokens: 20, totalTokens: 80 },
        provider: "mock:gemini-2.0-flash",
      };
    }
    if (lastTool === "feature_extraction_tool") {
      return {
        content: null,
        toolCalls: [
          {
            id: "c4",
            name: "deterministic_matching_engine",
            arguments: {
              experienceYears: 6,
              skills: ["React", "TypeScript", "Node.js", "PostgreSQL"],
              location: "Remote",
            },
          },
        ],
        usage: { promptTokens: 60, completionTokens: 20, totalTokens: 80 },
        provider: "mock:gemini-2.0-flash",
      };
    }
    if (lastTool === "deterministic_matching_engine") {
      return {
        content: null,
        toolCalls: [
          {
            id: "c5",
            name: "scoring_engine",
            arguments: {
              skillMatchScore: 1,
              experienceMatchScore: 1,
              locationMatchScore: 1,
            },
          },
        ],
        usage: { promptTokens: 60, completionTokens: 20, totalTokens: 80 },
        provider: "mock:gemini-2.0-flash",
      };
    }

    if (!this.emittedMalformedOnce) {
      this.emittedMalformedOnce = true;
      return {
        content: "NOT_VALID_JSON",
        toolCalls: [],
        usage: { promptTokens: 40, completionTokens: 10, totalTokens: 50 },
        provider: "mock:gemini-2.0-flash",
      };
    }

    return {
      content: JSON.stringify({
        recommended: true,
        score: 1,
        confidence: 0.95,
        reason: "Exact skill match (100%), 6 years experience within 5-8 range, Remote match.",
      }),
      toolCalls: [],
      usage: { promptTokens: 50, completionTokens: 30, totalTokens: 80 },
      provider: "mock:gemini-2.0-flash",
    };
  }
}

describe("Agent Orchestrator Integration: Tool Chain -> Retry -> Deterministic Scoring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("executes full tool-calling agent pipeline with retry and deterministic scoring", async () => {
    const fakeRetriever: FileRetriever = {
      getFileBuffer: async () => Buffer.from("%PDF-1.4 fake"),
    };

    const registry = new AgentToolRegistry(fakeRetriever);
    const orchestrator = new AgentOrchestrator(new SimulatedToolCallingLLM(), registry);

    const result = await orchestrator.evaluateCandidate("t1/o1/1_cv.pdf", {
      id: "o1",
      title: "Senior Full-Stack Engineer",
      description: "Required skills: React, TypeScript, Node.js, PostgreSQL",
      location: "Remote",
      contractType: "Full-Time Contract",
      experienceMin: 5,
      experienceMax: 8,
    });

    // Score must come from deterministic_matching_engine (0.8 skill, 1 exp, 1 location
    // -> 0.9), not from the LLM-supplied scoring_engine arguments (1, 1, 1).
    expect(result.output.recommended).toBe(true);
    expect(result.output.score).toBe(0.9);
    expect(result.output.confidence).toBe(0.95);
    expect(result.metadata.toolsInvoked).toEqual([
      "resume_parsing_tool",
      "skill_normalization_tool",
      "feature_extraction_tool",
      "deterministic_matching_engine",
      "scoring_engine",
    ]);
    expect(result.metadata.retries).toBe(1);
    expect(result.metadata.tokenUsage.totalTokens).toBe(520);
  });
});
