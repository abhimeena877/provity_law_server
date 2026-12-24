import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  createEnquiry,
  getEnquiryById,
  listEnquiries,
  updateEnquiry,
} from "./enquiries.controller";
import { requireAdmin, verifyRequestOrigin } from "../../middlewares/auth";

export const enquiriesRouter = Router();

const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many consultation requests from this IP. Please try again later.",
  },
});

// Public intake endpoint — save only, never returns other enquiries.
enquiriesRouter.post("/", enquiryLimiter, createEnquiry);

// Protected admin endpoints — enquiry data is never public.
enquiriesRouter.get("/", requireAdmin, listEnquiries);
enquiriesRouter.get("/:id", requireAdmin, getEnquiryById);
enquiriesRouter.patch("/:id", verifyRequestOrigin, requireAdmin, updateEnquiry);
