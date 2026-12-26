import express, { type RequestHandler } from "express";
import vendorRequestRoutes from "./vendorRequestRoutes.js";
import { authenticateUser } from "../../middlewares/auth/authenticateMiddleware.js";
import { authorizeRole } from "../../middlewares/auth/authorizeMiddleware.js";
import { uploadConfig } from "../../config/multer/multerConfig.js";
import { asyncHandler } from "../../utils/handler/asyncHandler.js";
import {
  getVendorOpeningDetails,
  listVendorOpenings,
  presignVendorProfiles,
  previewVendorProfile,
  softDeleteVendorProfile,
  submitVendorProfiles,
} from "../../controllers/vendor/vendorOpeningController.js";

const router = express.Router();

/**
 * Existing vendor resource request routes (untouched)
 * @route /vendor/requests
 */
router.use("/requests", vendorRequestRoutes);

/**
 * IT Vendor Contract Openings & Profile Upload Routes
 * Strict RBAC: IT_VENDOR only
 */
const vendorGuard = [
  authenticateUser as RequestHandler,
  authorizeRole("IT_VENDOR") as RequestHandler,
];

router.get("/openings", ...vendorGuard, asyncHandler(listVendorOpenings));
router.get("/openings/:id", ...vendorGuard, asyncHandler(getVendorOpeningDetails));
router.post(
  "/openings/:id/profiles/presign",
  ...vendorGuard,
  asyncHandler(presignVendorProfiles)
);
router.post(
  "/openings/:id/profiles/upload",
  ...vendorGuard,
  uploadConfig.array("files", 10),
  asyncHandler(submitVendorProfiles)
);
router.delete(
  "/openings/:id/profiles/:profileId",
  ...vendorGuard,
  asyncHandler(softDeleteVendorProfile)
);
router.get(
  "/profiles/:profileId/preview",
  ...vendorGuard,
  asyncHandler(previewVendorProfile)
);

export default router;
