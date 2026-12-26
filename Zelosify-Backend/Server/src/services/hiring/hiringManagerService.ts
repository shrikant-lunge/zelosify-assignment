import prisma from "../../config/prisma/prisma.js";
import { recommendationService } from "../ai/recommendationService.js";
import { classifyDecision } from "../ai/tools.js";
import { AwsStorageService } from "../storage/aws/awsStorageService.js";

function extractFileName(s3Key: string): string {
  const parts = s3Key.split("/");
  const last = parts[parts.length - 1] || s3Key;
  return last.replace(/^\d+_/, "");
}

function getContentType(s3Key: string): string {
  return s3Key.toLowerCase().endsWith(".pptx")
    ? "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    : "application/pdf";
}

export class HiringManagerService {
  async listOwnOpenings(tenantId: string, managerId: string) {
    const openings = await prisma.opening.findMany({
      where: {
        tenantId,
        hiringManagerId: managerId,
      },
      orderBy: { postedDate: "desc" },
      include: {
        _count: {
          select: {
            hiringProfiles: { where: { isDeleted: false } },
          },
        },
      },
    });

    return openings.map((o) => ({
      id: o.id,
      title: o.title,
      description: o.description,
      location: o.location,
      contractType: o.contractType,
      experienceMin: o.experienceMin,
      experienceMax: o.experienceMax,
      postedDate: o.postedDate,
      status: o.status,
      profilesCount: o._count.hiringProfiles,
    }));
  }

  async getOpeningProfiles(openingId: string, tenantId: string, managerId: string) {
    const opening = await prisma.opening.findFirst({
      where: {
        id: openingId,
        tenantId,
        hiringManagerId: managerId,
      },
    });

    if (!opening) {
      return null;
    }

    const profiles = await prisma.hiringProfile.findMany({
      where: {
        openingId: opening.id,
        isDeleted: false,
      },
      orderBy: [
        { recommendationScore: "desc" },
        { submittedAt: "desc" },
      ],
      select: {
        id: true,
        s3Key: true,
        submittedAt: true,
        status: true,
        recommended: true,
        recommendationScore: true,
        recommendationConfidence: true,
        recommendationReason: true,
        recommendationLatencyMs: true,
        recommendedAt: true,
        shortlistedAt: true,
        rejectedAt: true,
      },
    });

    return {
      opening: {
        id: opening.id,
        title: opening.title,
        description: opening.description,
        location: opening.location,
        contractType: opening.contractType,
        experienceMin: opening.experienceMin,
        experienceMax: opening.experienceMax,
        postedDate: opening.postedDate,
        status: opening.status,
      },
      profiles: profiles.map((p) => {
        if (p.recommendedAt === null) {
          recommendationService.triggerAsync(p.id);
        }
        const badge =
          p.recommendationScore !== null
            ? classifyDecision(p.recommendationScore).label
            : "Pending";

        return {
          id: p.id,
          fileName: extractFileName(p.s3Key),
          submittedAt: p.submittedAt,
          status: p.status,
          recommended: p.recommended,
          recommendationBadge: badge,
          score: p.recommendationScore,
          confidence: p.recommendationConfidence,
          explanation: p.recommendationReason,
          latencyMs: p.recommendationLatencyMs,
          recommendedAt: p.recommendedAt,
          shortlistedAt: p.shortlistedAt,
          rejectedAt: p.rejectedAt,
        };
      }),
    };
  }

  async updateProfileDecision(
    profileId: number,
    tenantId: string,
    managerId: string,
    decision: "SHORTLISTED" | "REJECTED"
  ) {
    const profile = await prisma.hiringProfile.findFirst({
      where: {
        id: profileId,
        isDeleted: false,
        opening: {
          tenantId,
          hiringManagerId: managerId,
        },
      },
      select: { id: true },
    });

    if (!profile) {
      return null;
    }

    const now = new Date();

    return prisma.$transaction(async (tx) => {
      return tx.hiringProfile.update({
        where: { id: profile.id },
        data:
          decision === "SHORTLISTED"
            ? {
                status: "SHORTLISTED",
                shortlistedBy: managerId,
                shortlistedAt: now,
                rejectedBy: null,
                rejectedAt: null,
              }
            : {
                status: "REJECTED",
                rejectedBy: managerId,
                rejectedAt: now,
                shortlistedBy: null,
                shortlistedAt: null,
              },
        select: {
          id: true,
          status: true,
          shortlistedAt: true,
          rejectedAt: true,
        },
      });
    });
  }

  async getProfilePreviewStream(profileId: number, tenantId: string, managerId: string) {
    const profile = await prisma.hiringProfile.findFirst({
      where: {
        id: profileId,
        isDeleted: false,
        opening: {
          tenantId,
          hiringManagerId: managerId,
        },
      },
      select: { s3Key: true },
    });

    if (!profile) {
      return null;
    }

    const storage = new AwsStorageService();
    const stream = await storage.getObjectStream(profile.s3Key);
    return {
      stream,
      fileName: extractFileName(profile.s3Key),
      contentType: getContentType(profile.s3Key),
    };
  }
}

export const hiringManagerService = new HiringManagerService();
