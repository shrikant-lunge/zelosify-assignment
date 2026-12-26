import type { Request, Response } from "express";
import { hiringManagerService } from "../../services/hiring/hiringManagerService.js";

function getTenantAndManager(req: Request) {
  const managerId = req.user?.id as string | undefined;
  const tenantId = req.user?.tenant?.tenantId as string | undefined;
  return { managerId, tenantId };
}

export async function fetchData(req: Request, res: Response): Promise<void> {
  await listManagerOpenings(req, res);
}

export async function listManagerOpenings(req: Request, res: Response): Promise<void> {
  const { managerId, tenantId } = getTenantAndManager(req);
  if (!managerId || !tenantId) {
    res.status(403).json({ message: "Tenant context is required" });
    return;
  }

  const openings = await hiringManagerService.listOwnOpenings(tenantId, managerId);
  res.json({ items: openings });
}

export async function getManagerOpeningProfiles(req: Request, res: Response): Promise<void> {
  const { managerId, tenantId } = getTenantAndManager(req);
  if (!managerId || !tenantId) {
    res.status(403).json({ message: "Tenant context is required" });
    return;
  }

  const data = await hiringManagerService.getOpeningProfiles(
    req.params.id,
    tenantId,
    managerId
  );

  if (!data) {
    res.status(404).json({ message: "Opening not found or access denied" });
    return;
  }

  res.json(data);
}

export async function shortlistProfile(req: Request, res: Response): Promise<void> {
  const { managerId, tenantId } = getTenantAndManager(req);
  if (!managerId || !tenantId) {
    res.status(403).json({ message: "Tenant context is required" });
    return;
  }

  const profileId = Number(req.params.id);
  if (!Number.isInteger(profileId)) {
    res.status(400).json({ message: "Invalid profile id" });
    return;
  }

  const updated = await hiringManagerService.updateProfileDecision(
    profileId,
    tenantId,
    managerId,
    "SHORTLISTED"
  );

  if (!updated) {
    res.status(404).json({ message: "Profile not found or access denied" });
    return;
  }

  res.json({ message: "Profile shortlisted", profile: updated });
}

export async function rejectProfile(req: Request, res: Response): Promise<void> {
  const { managerId, tenantId } = getTenantAndManager(req);
  if (!managerId || !tenantId) {
    res.status(403).json({ message: "Tenant context is required" });
    return;
  }

  const profileId = Number(req.params.id);
  if (!Number.isInteger(profileId)) {
    res.status(400).json({ message: "Invalid profile id" });
    return;
  }

  const updated = await hiringManagerService.updateProfileDecision(
    profileId,
    tenantId,
    managerId,
    "REJECTED"
  );

  if (!updated) {
    res.status(404).json({ message: "Profile not found or access denied" });
    return;
  }

  res.json({ message: "Profile rejected", profile: updated });
}

export async function previewManagerProfile(req: Request, res: Response): Promise<void> {
  const { managerId, tenantId } = getTenantAndManager(req);
  if (!managerId || !tenantId) {
    res.status(403).json({ message: "Tenant context is required" });
    return;
  }

  const profileId = Number(req.params.id);
  if (!Number.isInteger(profileId)) {
    res.status(400).json({ message: "Invalid profile id" });
    return;
  }

  const preview = await hiringManagerService.getProfilePreviewStream(
    profileId,
    tenantId,
    managerId
  );

  if (!preview) {
    res.status(404).json({ message: "Profile not found or access denied" });
    return;
  }

  res.setHeader("Content-Type", preview.contentType);
  res.setHeader("Content-Disposition", `inline; filename="${preview.fileName}"`);
  preview.stream.pipe(res);
}
