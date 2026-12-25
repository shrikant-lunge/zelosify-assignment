import axios from "axios";
import { AGENT_TOOL_DEFINITIONS } from "./tools.js";
import { TokenUsage } from "./types.js";

export interface LLMToolCall {
  id: string;
  name: string;
  arguments: Record<string, any>;
  thoughtSignature?: string;
}

export interface LLMMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolCalls?: LLMToolCall[];
  thoughtSignature?: string;
}

export interface LLMResponse {
  content: string | null;
  toolCalls: LLMToolCall[];
  usage: TokenUsage;
  provider: string;
  thoughtSignature?: string;
}

export interface LLMClient {
  chatWithTools(messages: LLMMessage[]): Promise<LLMResponse>;
}

// Models currently available with tool/function calling support.
// Groq retires models periodically (returning HTTP 404), so keep a fallback list.
// Start with the lightest model to stay within Groq free-tier TPM limits.
const GROQ_FALLBACK_MODELS = [
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-120b",
];

const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.1-flash-lite",
];

// Bounded waits so free-tier 429s recover without blowing the latency budget.
const MAX_RATE_LIMIT_WAITS = 1;
const MAX_RATE_LIMIT_WAIT_MS = 4000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isRetryableModelError = (status?: number, code?: string): boolean =>
  status === 404 ||
  status === 429 ||
  status === 500 ||
  status === 503 ||
  code === "ECONNABORTED";

const getRetryAfterMs = (err: any): number => {
  const header = Number(err?.response?.headers?.["retry-after"]);
  if (header > 0) return Math.min(header * 1000, MAX_RATE_LIMIT_WAIT_MS);
  const match = String(err?.response?.data?.error?.message || err?.message).match(
    /try again in ([\d.]+)s/i
  );
  if (match) return Math.min(Math.ceil(Number(match[1]) * 1000), MAX_RATE_LIMIT_WAIT_MS);
  return 1000;
};

/**
 * Production LLM Client supporting Groq (OpenAI-compatible tool calling)
 * and Google Gemini (generateContent function calling) using free-tier models.
 */
export class ProviderLLMClient implements LLMClient {
  private readonly timeoutMs = Number(process.env.AI_TIMEOUT_MS || 8000);

  async chatWithTools(messages: LLMMessage[]): Promise<LLMResponse> {
    const groqKey = process.env.GROQ_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    if (!groqKey && !geminiKey) {
      throw new Error(
        "No LLM API key configured. Set GROQ_API_KEY or GEMINI_API_KEY in .env."
      );
    }

    // Gemini has a higher free-tier quota for tool-calling workflows; Groq is
    // faster but limited to ~10 RPM / 8000 TPM. Use AI_PROVIDER=groq to flip.
    const preferred = process.env.AI_PROVIDER?.toLowerCase();
    const providers: Array<{ name: string; key: string | undefined }> =
      preferred === "groq"
        ? [
            { name: "groq", key: groqKey },
            { name: "gemini", key: geminiKey },
          ]
        : [
            { name: "gemini", key: geminiKey },
            { name: "groq", key: groqKey },
          ];

    const errors: string[] = [];
    for (const provider of providers) {
      if (!provider.key) continue;
      try {
        return provider.name === "groq"
          ? await this.callGroq(messages, provider.key)
          : await this.callGemini(messages, provider.key);
      } catch (err: any) {
        errors.push(err?.message || String(err));
      }
    }
    throw new Error(`All LLM providers failed: ${errors.join("; ")}`);
  }

  private async requestWithFallback<T>(
    models: string[],
    providerName: string,
    callModel: (model: string) => Promise<T>
  ): Promise<{ result: T; modelUsed: string }> {
    const errors: string[] = [];
    let rateLimitWaits = 0;

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      while (true) {
        try {
          return { result: await callModel(model), modelUsed: model };
        } catch (err: any) {
          const status = err?.response?.status;
          const detail = err?.response?.data?.error?.message || err.message;
          const label = `${providerName} (${model}): ${detail}`;
          errors.push(label);

          if (status === 429 && rateLimitWaits < MAX_RATE_LIMIT_WAITS) {
            rateLimitWaits++;
            const waitMs = getRetryAfterMs(err);
            console.warn(`[LLM] ${label} - retrying after ${waitMs}ms`);
            await sleep(waitMs);
            continue;
          }
          if (isRetryableModelError(status, err?.code) && i < models.length - 1) {
            console.warn(`[LLM] ${label} - trying next model`);
            break;
          }
          throw new Error(errors.join("; "));
        }
      }
    }
    throw new Error(errors.join("; "));
  }

  private async callGroq(messages: LLMMessage[], groqKey: string): Promise<LLMResponse> {
    const modelsToTry = Array.from(
      new Set([
        ...(process.env.GROQ_MODEL ? [process.env.GROQ_MODEL] : []),
        ...GROQ_FALLBACK_MODELS,
      ])
    );
    const formattedMessages = messages.map((m) => {
      if (m.role === "tool") {
        return {
          role: "tool",
          tool_call_id: m.toolCallId || "call_1",
          name: m.toolName,
          content: m.content,
        };
      }
      if (m.role === "assistant" && m.toolCalls?.length) {
        return {
          role: "assistant",
          content: m.content || "",
          tool_calls: m.toolCalls.map((tc) => ({
            id: tc.id,
            type: "function",
            function: {
              name: tc.name,
              arguments: JSON.stringify(tc.arguments),
            },
          })),
        };
      }
      return { role: m.role, content: m.content };
    });

    const { result: response, modelUsed } = await this.requestWithFallback(
      modelsToTry,
      "Groq",
      (model) =>
        axios.post(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            model,
            temperature: 0,
            messages: formattedMessages,
            tools: AGENT_TOOL_DEFINITIONS.map((t) => ({
              type: "function",
              function: t,
            })),
            tool_choice: "auto",
          },
          {
            headers: {
              Authorization: `Bearer ${groqKey}`,
              "Content-Type": "application/json",
            },
            timeout: this.timeoutMs,
          }
        )
    );

    const choice = response.data.choices?.[0]?.message;
    const usage = response.data.usage || {};

    const toolCalls: LLMToolCall[] = (choice?.tool_calls || []).map(
      (tc: any, idx: number) => ({
        id: tc.id || `groq_call_${idx}`,
        name: tc.function?.name,
        arguments:
          typeof tc.function?.arguments === "string"
            ? JSON.parse(tc.function.arguments || "{}")
            : tc.function?.arguments || {},
      })
    );

    return {
      content: choice?.content || null,
      toolCalls,
      usage: {
        promptTokens: usage.prompt_tokens || 0,
        completionTokens: usage.completion_tokens || 0,
        totalTokens: usage.total_tokens || 0,
      },
      provider: `groq:${modelUsed}`,
    };
  }

  private async callGemini(messages: LLMMessage[], geminiKey: string): Promise<LLMResponse> {
    const modelsToTry = Array.from(
      new Set([
        ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
        ...GEMINI_FALLBACK_MODELS,
      ])
    );
    const systemMsg = messages.find((m) => m.role === "system")?.content || "";

    const contents = messages
      .filter((m) => m.role !== "system")
      .map((m) => {
        if (m.role === "tool") {
          return {
            role: "user",
            parts: [
              {
                functionResponse: {
                  ...(m.toolCallId ? { id: m.toolCallId } : {}),
                  name: m.toolName,
                  response: { result: JSON.parse(m.content) },
                },
              },
            ],
          };
        }
        if (m.role === "assistant" && m.toolCalls?.length) {
          return {
            role: "model",
            parts: m.toolCalls.map((tc) => ({
              functionCall: {
                ...(tc.id ? { id: tc.id } : {}),
                name: tc.name,
                args: tc.arguments,
              },
              ...(tc.thoughtSignature
                ? { thoughtSignature: tc.thoughtSignature }
                : {}),
            })),
          };
        }
        return {
          role: m.role === "assistant" ? "model" : "user",
          parts: [
            {
              text: m.content,
              ...(m.thoughtSignature
                ? { thoughtSignature: m.thoughtSignature }
                : {}),
            },
          ],
        };
      });

    const { result: response, modelUsed } = await this.requestWithFallback(
      modelsToTry,
      "Gemini",
      (model) =>
        axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
          {
            systemInstruction: { parts: [{ text: systemMsg }] },
            contents,
            tools: [{ functionDeclarations: AGENT_TOOL_DEFINITIONS }],
            generationConfig: { temperature: 0 },
          },
          {
            headers: { "Content-Type": "application/json" },
            timeout: this.timeoutMs,
          }
        )
    );

    const candidate = response.data.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const usage = response.data.usageMetadata || {};

    const toolCalls: LLMToolCall[] = [];
    let textContent: string | null = null;
    let textThoughtSignature: string | undefined;

    parts.forEach((part: any, idx: number) => {
      if (part.functionCall) {
        toolCalls.push({
          id: part.functionCall.id || `gemini_call_${idx}`,
          name: part.functionCall.name,
          arguments: part.functionCall.args || {},
          thoughtSignature: part.thoughtSignature,
        });
      } else if (part.text) {
        textContent = (textContent || "") + part.text;
        if (part.thoughtSignature) {
          textThoughtSignature = part.thoughtSignature;
        }
      }
    });

    return {
      content: textContent,
      toolCalls,
      thoughtSignature: textThoughtSignature,
      usage: {
        promptTokens: usage.promptTokenCount || 0,
        completionTokens: usage.candidatesTokenCount || 0,
        totalTokens: usage.totalTokenCount || 0,
      },
      provider: `gemini:${modelUsed}`,
    };
  }
}
