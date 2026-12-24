import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { AdminSession } from "../modules/auth/session.model";
import { User } from "../modules/users/user.model";
import { ApiError } from "../utils/ApiError";
import { hashSessionToken } from "../utils/password";
import { allowedOrigins } from "../config/env";

export const SESSION_COOKIE_NAME = "plc_session";

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  name: string;
  role: "admin";
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AuthenticatedAdmin;
    }
  }
}

export function verifyRequestOrigin(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.includes(origin)) {
    return next(new ApiError(403, "Forbidden origin."));
  }
  return next();
}

export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    res.setHeader("Cache-Control", "no-store");

    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (typeof rawToken !== "string" || rawToken.length < 32) {
      throw new ApiError(401, "Authentication required.");
    }

    if (mongoose.connection.readyState !== 1) {
      throw new ApiError(
        503,
        "Authentication database is currently unavailable."
      );
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = await AdminSession.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
    }).lean();

    if (!session) {
      throw new ApiError(401, "Session expired or invalid. Please sign in.");
    }

    const user = await User.findById(session.userId).lean();
    if (!user || !user.active || user.role !== "admin") {
      await AdminSession.deleteOne({ _id: session._id });
      throw new ApiError(401, "Account is not authorized.");
    }

    req.admin = {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: "admin",
      sessionId: session._id.toString(),
    };

    return next();
  } catch (err) {
    return next(err);
  }
}
