import prisma from "../../config/prisma/prisma.js";
import { recommendationService } from "../ai/recommendationService.js";
import { AwsStorageService } from "../storage/aws/awsStorageService.js";
import { FilePresignService } from "../upload/filePresignService.js";
import { FileUploadService } from "../upload/fileUploadService.js";

const presignService = new FilePresignService();
const uploadService = new FileUploadService();

const ALLOWED_EXTENSIONS = [".pdf", ".pptx"];
const MAX_UPLOAD_FILES = 10;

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

export class VendorOpeningService {
  async listOpenings(tenantId: string, userId: string, page = 1, limit = 10) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const [openings, total] = await Promise.all([
      prisma.opening.findMany({
        where: { tenantId },
        orderBy: { postedDate: "desc" },
        skip,
        take: safeLimit,
        include: {
          _count: {
            select: {
              hiringProfiles: {
                where: { uploadedBy: userId, isDeleted: false },
              },
            },
          },
        },
      }),
      prisma.opening.count({ where: { tenantId } }),
    ]);

    const managerIds = Array.from(new Set(openings.map((o) => o.hiringManagerId)));
    const managers = await prisma.user.findMany({
      where: { id: { in: managerIds }, tenantId },
      select: { id: true, firstName: true, lastName: true, username: true, email: true },
    });
    const managerMap = new Map(
      managers.map((m) => [
        m.id,
        [m.firstName, m.lastName].filter(Boolean).join(" ") || m.username || m.email,
      ])
    );

    return {
      items: openings.map((o) => ({
        id: o.id,
        title: o.title,
        location: o.location,
        contractType: o.contractType,
        postedDate: o.postedDate,
        status: o.status,
        experienceMin: o.experienceMin,
        experienceMax: o.experienceMax,
        hiringManagerName: managerMap.get(o.hiringManagerId) || "Hiring Manager",
        myProfilesCount: o._count.hiringProfiles,
      })),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async getOpeningDetails(openingId: string, tenantId: string, userId: string) {
    const opening = await prisma.opening.findFirst({
      where: { id: openingId, tenantId },
    });

    if (!opening) {
      return null;
    }

    const [manager, profiles] = await Promise.all([
      prisma.user.findFirst({
        where: { id: opening.hiringManagerId, tenantId },
        select: { firstName: true, lastName: true, username: true, email: true },
      }),
      prisma.hiringProfile.findMany({
        where: {
          openingId: opening.id,
          uploadedBy: userId,
          isDeleted: false,
        },
        orderBy: { submittedAt: "desc" },
        // Strict RBAC: IT_VENDOR must NEVER receive AI recommendation fields
        select: {
          id: true,
          s3Key: true,
          submittedAt: true,
          status: true,
        },
      }),
    ]);

    const hiringManagerName = manager
      ? [manager.firstName, manager.lastName].filter(Boolean).join(" ") ||
        manager.username ||
        manager.email
      : "Hiring Manager";

    const experienceRange =
      opening.experienceMax !== null
        ? `${opening.experienceMin}-${opening.experienceMax} years`
        : `${opening.experienceMin}+ years`;

    return {
      id: opening.id,
      title: opening.title,
      description: opening.description,
      location: opening.location,
      contractType: opening.contractType,
      postedDate: opening.postedDate,
      expectedCompletionDate: opening.expectedCompletionDate,
      status: opening.status,
      experienceMin: opening.experienceMin,
      experienceMax: opening.experienceMax,
      experienceRange,
      hiringManagerName,
      profilesCount: profiles.length,
      uploadedProfiles: profiles.map((p) => ({
        id: p.id,
        fileName: extractFileName(p.s3Key),
        submittedAt: p.submittedAt,
        status: p.status,
      })),
    };
  }

  async presignProfiles(
    openingId: string,
    tenantId: string,
    userId: string,
    filenames: string[]
  ) {
    const opening = await prisma.opening.findFirst({
      where: { id: openingId, tenantId },
      select: { id: true, status: true },
    });

    if (!opening) {
      throw new Error("OPENING_NOT_FOUND");
    }
    if (opening.status !== "OPEN") {
      throw new Error("OPENING_NOT_OPEN");
    }

    if (
      !Array.isArray(filenames) ||
      filenames.length === 0 ||
      filenames.length > MAX_UPLOAD_FILES
    ) {
      throw new Error("INVALID_FILENAMES");
    }

    for (const name of filenames) {
      const lower = String(name).toLowerCase();
      if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
        throw new Error(`UNSUPPORTED_FILE_TYPE: ${name}`);
      }
    }

    return presignService.generateUploadTokens(filenames, {
      tenantId,
      uploadEndpoint: `/api/v1/vendor/openings/${openingId}/profiles/upload`,
      s3KeyConfig: {
        pathSegments: [tenantId, openingId],
        includeTimestamp: true,
      },
      customMetadata: {
        openingId,
        uploadedBy: userId,
      },
    });
  }

  async submitProfiles(
    openingId: string,
    tenantId: string,
    userId: string,
    files: Express.Multer.File[],
    uploadTokens: string[]
  ) {
    const opening = await prisma.opening.findFirst({
      where: { id: openingId, tenantId },
      select: { id: true, status: true },
    });

    if (!opening) {
      throw new Error("OPENING_NOT_FOUND");
    }
    if (opening.status !== "OPEN") {
      throw new Error("OPENING_NOT_OPEN");
    }

    if (
      !files ||
      files.length === 0 ||
      files.length > MAX_UPLOAD_FILES ||
      files.length !== uploadTokens.length
    ) {
      throw new Error("FILES_AND_TOKENS_MISMATCH");
    }

    const uploadResults = await Promise.all(
      files.map((file, idx) =>
        uploadService.uploadFile(
          {
            fileBuffer: file.buffer,
            mimeType: file.mimetype,
            uploadToken: uploadTokens[idx],
          },
          {
            validateTokenFn: (metadata) => {
              // Bind the presigned token to tenant, opening, vendor, and filename.
              if (metadata.tenantId !== tenantId) {
                return { isValid: false, errorMessage: "Tenant mismatch" };
              }
              if (metadata.customFields?.openingId !== openingId) {
                return { isValid: false, errorMessage: "Opening mismatch" };
              }
              if (metadata.customFields?.uploadedBy !== userId) {
                return { isValid: false, errorMessage: "Vendor mismatch" };
              }
              if (!String(metadata.key || "").startsWith(`${tenantId}/${openingId}/`)) {
                return { isValid: false, errorMessage: "Invalid S3 key path" };
              }
              const allowedName = ALLOWED_EXTENSIONS.some((ext) =>
                String(metadata.filename || "").toLowerCase().endsWith(ext)
              );
              if (!allowedName) {
                return { isValid: false, errorMessage: "Unsupported file type" };
              }
              return { isValid: true };
            },
          }
        )
      )
    );

    const failed = uploadResults.find((r) => !r.success);
    if (failed) {
      throw new Error(failed.errorMessage || "File upload failed");
    }

    // Persist all submitted profiles atomically in a Prisma transaction
    const createdProfiles = await prisma.$transaction(
      uploadResults.map((res) =>
        prisma.hiringProfile.create({
          data: {
            openingId,
            s3Key: res.key,
            uploadedBy: userId,
            status: "SUBMITTED",
          },
          select: {
            id: true,
            s3Key: true,
            submittedAt: true,
            status: true,
          },
        })
      )
    );

    // Trigger AI recommendation asynchronously for each SUBMITTED profile
    for (const profile of createdProfiles) {
      recommendationService.triggerAsync(profile.id);
    }

    return createdProfiles.map((p) => ({
      id: p.id,
      fileName: extractFileName(p.s3Key),
      submittedAt: p.submittedAt,
      status: p.status,
    }));
  }

  async softDeleteProfile(
    openingId: string,
    profileId: number,
    tenantId: string,
    userId: string
  ) {
    const profile = await prisma.hiringProfile.findFirst({
      where: {
        id: profileId,
        openingId,
        uploadedBy: userId,
        isDeleted: false,
        opening: { tenantId },
      },
      select: { id: true },
    });

    if (!profile) {
      return null;
    }

    return prisma.$transaction(async (tx) => {
      return tx.hiringProfile.update({
        where: { id: profile.id },
        data: { isDeleted: true },
        select: { id: true, isDeleted: true },
      });
    });
  }

  async getProfilePreviewStream(profileId: number, tenantId: string, userId: string) {
    const profile = await prisma.hiringProfile.findFirst({
      where: {
        id: profileId,
        uploadedBy: userId,
        isDeleted: false,
        opening: { tenantId },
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

export const vendorOpeningService = new VendorOpeningService();
