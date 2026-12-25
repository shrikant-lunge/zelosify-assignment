import prisma from "../../config/prisma/prisma.js";
import { AwsStorageService } from "../storage/aws/awsStorageService.js";
import { AgentOrchestrator } from "./agentOrchestrator.js";
import { LLMClient, ProviderLLMClient } from "./llmClient.js";
import { AgentToolRegistry, FileRetriever } from "./tools.js";

class S3FileRetriever implements FileRetriever {
  private storage: AwsStorageService | null = null;

  async getFileBuffer(s3Key: string): Promise<Buffer> {
    if (!this.storage) {
      this.storage = new AwsStorageService();
    }
    const stream = await this.storage.getObjectStream(s3Key);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
}

export class RecommendationService {
  private readonly orchestrator: AgentOrchestrator;
  private readonly inFlight = new Set<number>();
  private readonly MAX_ASYNC_RETRIES = 3;
  private readonly ASYNC_RETRY_DELAY_MS = 2000;

  constructor(llmClient?: LLMClient, fileRetriever?: FileRetriever) {
    const client = llmClient || new ProviderLLMClient();
    const retriever = fileRetriever || new S3FileRetriever();
    const registry = new AgentToolRegistry(retriever);
    this.orchestrator = new AgentOrchestrator(client, registry);
  }

  /**
   * Evaluates a submitted hiringProfile and persists the recommendation atomically
   * inside a Prisma transaction. Supports idempotent re-runs.
   */
  async evaluateAndPersist(profileId: number, force = false) {
    const profile = await prisma.hiringProfile.findUnique({
      where: { id: profileId },
      select: {
        id: true,
        s3Key: true,
        isDeleted: true,
        status: true,
        recommended: true,
        recommendationScore: true,
        recommendationReason: true,
        recommendationLatencyMs: true,
        recommendationVersion: true,
        recommendationConfidence: true,
        recommendedAt: true,
        opening: {
          select: {
            id: true,
            title: true,
            description: true,
            location: true,
            contractType: true,
            experienceMin: true,
            experienceMax: true,
          },
        },
      },
    });

    if (!profile || profile.isDeleted) {
      throw new Error(`Profile ${profileId} not found or deleted.`);
    }
    if (profile.status !== "SUBMITTED" && !force) {
      throw new Error(`Profile ${profileId} is not in SUBMITTED status.`);
    }

    // Idempotent re-run support: return existing result if already scored
    if (!force && profile.recommendedAt !== null && profile.recommendationScore !== null) {
      return profile;
    }

    const { output, metadata } = await this.orchestrator.evaluateCandidate(
      profile.s3Key,
      profile.opening
    );

    // Atomic Prisma transaction (no partial recommendation write)
    return prisma.$transaction(async (tx) => {
      return tx.hiringProfile.update({
        where: { id: profile.id },
        data: {
          recommended: output.recommended,
          recommendationScore: output.score,
          recommendationReason: output.reason,
          recommendationLatencyMs: metadata.totalLatencyMs,
          recommendationVersion: metadata.version,
          recommendationConfidence: output.confidence,
          recommendedAt: new Date(),
          recommendationMetadata: metadata as any,
        },
      });
    });
  }

  /**
   * Non-blocking trigger for automatic recommendation on SUBMITTED profiles.
   */
  triggerAsync(profileId: number): void {
    if (this.inFlight.has(profileId)) {
      return;
    }
    this.inFlight.add(profileId);

    setImmediate(async () => {
      let lastError: any = null;
      try {
        for (let attempt = 1; attempt <= this.MAX_ASYNC_RETRIES; attempt++) {
          try {
            await this.evaluateAndPersist(profileId);
            lastError = null;
            break;
          } catch (err: any) {
            lastError = err;
            console.error(
              JSON.stringify({
                event: "async_recommendation_retry",
                profileId,
                attempt,
                maxAttempts: this.MAX_ASYNC_RETRIES,
                error: err.message,
              })
            );
            if (attempt < this.MAX_ASYNC_RETRIES) {
              await new Promise((resolve) =>
                setTimeout(resolve, this.ASYNC_RETRY_DELAY_MS * attempt)
              );
            }
          }
        }

        if (lastError) {
          console.error(
            JSON.stringify({
              event: "async_recommendation_error",
              profileId,
              attempts: this.MAX_ASYNC_RETRIES,
              error: lastError.message,
            })
          );
        }
      } finally {
        this.inFlight.delete(profileId);
      }
    });
  }
}

export const recommendationService = new RecommendationService();
