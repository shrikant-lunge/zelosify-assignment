import type { Request, Response } from "express";
import { vendorOpeningService } from "../../services/hiring/vendorOpeningService.js";

function getTenantAndUser(req: Request) {
  const userId = req.user?.id as string | undefined;
  const tenantId = req.user?.tenant?.tenantId as string | undefined;
  return { userId, tenantId };
}

export async function listVendorOpenings(req: Request, res: Response): Promise<void> {
  const { userId, tenantId } = getTenantAndUser(req);
  if (!userId || !tenantId) {
    res.status(403).json({ message: "Tenant context is required" });
    return;
  }

  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 10);
  const result = await vendorOpeningService.listOpenings(tenantId, userId, page, limit);
  res.json(result);
}

export async function getVendorOpeningDetails(req: Request, res: Response): Promise<void> {
  const { userId, tenantId } = getTenantAndUser(req);
  if (!userId || !tenantId) {
    res.status(403).json({ message: "Tenant context is required" });
    return;
  }

  const opening = await vendorOpeningService.getOpeningDetails(
    req.params.id,
    tenantId,
    userId
  );

  if (!opening) {
    res.status(404).json({ message: "Opening not found" });
    return;
  }

  res.json(opening);
}

export async function presignVendorProfiles(req: Request, res: Response): Promise<void> {
  try {
    const { userId, tenantId } = getTenantAndUser(req);
    if (!userId || !tenantId) {
      res.status(403).json({ message: "Tenant context is required" });
      return;
    }

    const { filenames } = req.body as { filenames: string[] };
    const tokens = await vendorOpeningService.presignProfiles(
      req.params.id,
      tenantId,
      userId,
      filenames
    );

    res.json({ uploadTokens: tokens });
  } catch (error: any) {
    if (error.message === "OPENING_NOT_FOUND") {
      res.status(404).json({ message: "Opening not found" });
      return;
    }
    if (
      error.message === "INVALID_FILENAMES" ||
      error.message.startsWith("UNSUPPORTED_FILE_TYPE")
    ) {
      res.status(400).json({ message: error.message });
      return;
    }
    res.status(500).json({ message: error.message || "Failed to presign URLs" });
  }
}

export async function submitVendorProfiles(req: Request, res: Response): Promise<void> {
  try {
    const { userId, tenantId } = getTenantAndUser(req);
    if (!userId || !tenantId) {
      res.status(403).json({ message: "Tenant context is required" });
      return;
    }

    const files = (req.files as Express.Multer.File[]) || [];
    let uploadTokens: string[] = [];

    if (typeof req.body.uploadTokens === "string") {
      try {
        uploadTokens = JSON.parse(req.body.uploadTokens);
      } catch {
        uploadTokens = [req.body.uploadTokens];
      }
    } else if (Array.isArray(req.body.uploadTokens)) {
      uploadTokens = req.body.uploadTokens;
    }

    const profiles = await vendorOpeningService.submitProfiles(
      req.params.id,
      tenantId,
      userId,
      files,
      uploadTokens
    );

    res.status(201).json({
      message: "Profiles submitted successfully",
      profiles,
    });
  } catch (error: any) {
    if (error.message === "OPENING_NOT_FOUND") {
      res.status(404).json({ message: "Opening not found" });
      return;
    }
    if (error.message === "FILES_AND_TOKENS_MISMATCH") {
      res.status(400).json({ message: "Files and upload tokens do not match" });
      return;
    }
    res.status(400).json({ message: error.message || "Failed to submit profiles" });
  }
}

export async function softDeleteVendorProfile(req: Request, res: Response): Promise<void> {
  const { userId, tenantId } = getTenantAndUser(req);
  if (!userId || !tenantId) {
    res.status(403).json({ message: "Tenant context is required" });
    return;
  }

  const profileId = Number(req.params.profileId);
  if (!Number.isInteger(profileId)) {
    res.status(400).json({ message: "Invalid profile id" });
    return;
  }

  const deleted = await vendorOpeningService.softDeleteProfile(
    req.params.id,
    profileId,
    tenantId,
    userId
  );

  if (!deleted) {
    res.status(404).json({ message: "Profile not found" });
    return;
  }

  res.json({ message: "Profile deleted", profile: deleted });
}

export async function previewVendorProfile(req: Request, res: Response): Promise<void> {
  const { userId, tenantId } = getTenantAndUser(req);
  if (!userId || !tenantId) {
    res.status(403).json({ message: "Tenant context is required" });
    return;
  }

  const profileId = Number(req.params.profileId);
  if (!Number.isInteger(profileId)) {
    res.status(400).json({ message: "Invalid profile id" });
    return;
  }

  const preview = await vendorOpeningService.getProfilePreviewStream(
    profileId,
    tenantId,
    userId
  );

  if (!preview) {
    res.status(404).json({ message: "Profile not found" });
    return;
  }

  res.setHeader("Content-Type", preview.contentType);
  res.setHeader("Content-Disposition", `inline; filename="${preview.fileName}"`);
  preview.stream.pipe(res);
}
