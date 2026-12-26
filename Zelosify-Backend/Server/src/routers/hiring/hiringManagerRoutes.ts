import { Router, type RequestHandler } from "express";
import { authenticateUser } from "../../middlewares/auth/authenticateMiddleware.js";
import { authorizeRole } from "../../middlewares/auth/authorizeMiddleware.js";
import { asyncHandler } from "../../utils/handler/asyncHandler.js";
import {
  fetchData,
  getManagerOpeningProfiles,
  listManagerOpenings,
  previewManagerProfile,
  rejectProfile,
  shortlistProfile,
} from "../../controllers/hiring/hiringProfileController.js";

const router = Router();

const managerGuard = [
  authenticateUser as RequestHandler,
  authorizeRole("HIRING_MANAGER") as RequestHandler,
];

router.get("/", ...managerGuard, asyncHandler(fetchData));
router.get("/openings", ...managerGuard, asyncHandler(listManagerOpenings));
router.get(
  "/openings/:id/profiles",
  ...managerGuard,
  asyncHandler(getManagerOpeningProfiles)
);
router.post("/profiles/:id/shortlist", ...managerGuard, asyncHandler(shortlistProfile));
router.post("/profiles/:id/reject", ...managerGuard, asyncHandler(rejectProfile));
router.get("/profiles/:id/preview", ...managerGuard, asyncHandler(previewManagerProfile));

export default router;
