import { describe, expect, it, vi } from "vitest";
import { AgentOrchestrator } from "../../src/services/ai/agentOrchestrator.js";
import { AgentToolRegistry, FileRetriever } from "../../src/services/ai/tools.js";
import { LLMClient, LLMMessage, LLMResponse } from "../../src/services/ai/llmClient.js";

vi.mock("../../src/services/ai/fileTextExtractor.js", () => ({
  extractTextFromBuffer: vi.fn(async () =>
    "5 years React, TypeScript, Node.js, PostgreSQL. Remote."
  ),
}));

class FastMockLLM implements LLMClient {
  async chatWithTools(messages: LLMMessage[]): Promise<LLMResponse> {
    const lastTool = [...messages].reverse().find((m) => m.role === "tool")?.toolName;
    if (!lastTool) {
      return {
        content: null,
        toolCalls: [{ id: "1", name: "resume_parsing_tool", arguments: { s3Key: "k.pdf" } }],
        usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
        provider: "mock:fast",
      };
    }
    if (lastTool === "resume_parsing_tool") {
      return {
        content: null,
        toolCalls: [
          {
            id: "2",
            name: "deterministic_matching_engine",
            arguments: {
              experienceYears: 5,
              skills: ["React", "TypeScript", "Node.js"],
              location: "Remote",
            },
          },
        ],
        usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
        provider: "mock:fast",
      };
    }
    if (lastTool === "deterministic_matching_engine") {
      return {
        content: null,
        toolCalls: [
          {
            id: "3",
            name: "scoring_engine",
            arguments: {
              skillMatchScore: 0.75,
              experienceMatchScore: 1,
              locationMatchScore: 1,
            },
          },
        ],
        usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
        provider: "mock:fast",
      };
    }
    return {
      content: JSON.stringify({
        recommended: true,
        score: 0.875,
        confidence: 0.9,
        reason: "Strong match across skills, experience, and remote location.",
      }),
      toolCalls: [],
      usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
      provider: "mock:fast",
    };
  }
}

describe("Performance SLA Test (100 Profiles)", () => {
  it("evaluates 100 profiles with P95 latency < 2000ms", async () => {
    const fakeRetriever: FileRetriever = {
      getFileBuffer: async () => Buffer.from("%PDF-1.4"),
    };
    const registry = new AgentToolRegistry(fakeRetriever);
    const orchestrator = new AgentOrchestrator(new FastMockLLM(), registry);

    const opening = {
      id: "o-perf",
      title: "Senior Full-Stack Engineer",
      description: "React, TypeScript, Node.js, PostgreSQL",
      location: "Remote",
      contractType: "Full-Time Contract",
      experienceMin: 4,
      experienceMax: 8,
    };

    const latencies: number[] = [];
    for (let i = 0; i < 100; i++) {
      const res = await orchestrator.evaluateCandidate(`t/o/${i}_cv.pdf`, opening);
      latencies.push(res.metadata.totalLatencyMs);
    }

    latencies.sort((a, b) => a - b);
    const p95 = latencies[Math.floor(latencies.length * 0.95) - 1];

    expect(latencies.length).toBe(100);
    expect(p95).toBeLessThan(2000);
  });
});
