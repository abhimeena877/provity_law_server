import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  getCurrentAdmin,
  loginAdmin,
  logoutAdmin,
} from "./auth.controller";
import { requireAdmin, verifyRequestOrigin } from "../../middlewares/auth";

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many failed login attempts. Please try again in 15 minutes.",
  },
});

authRouter.post("/login", verifyRequestOrigin, loginLimiter, loginAdmin);
authRouter.post("/logout", verifyRequestOrigin, logoutAdmin);
authRouter.get("/me", requireAdmin, getCurrentAdmin);
