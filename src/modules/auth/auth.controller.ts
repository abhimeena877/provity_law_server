import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { User } from "../users/user.model";
import { AdminSession } from "./session.model";
import { ApiError } from "../../utils/ApiError";
import {
  generateSessionToken,
  hashSessionToken,
  verifyDummyPassword,
  verifyPassword,
} from "../../utils/password";
import { env } from "../../config/env";
import { SESSION_COOKIE_NAME } from "../../middlewares/auth";

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .pipe(z.email("Please enter a valid email address.")),
  password: z.string().min(1, "Please enter your password."),
});

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS,
  };
}

export async function loginAdmin(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    res.setHeader("Cache-Control", "no-store");

    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address and password.",
      });
    }

    if (mongoose.connection.readyState !== 1) {
      throw new ApiError(
        503,
        "The database is not connected yet. Please configure MONGODB_URI on the server."
      );
    }

    const email = parsed.data.email.toLowerCase();
    const user = await User.findOne({ email }).select("+passwordHash");

    if (!user || !user.active || user.role !== "admin") {
      await verifyDummyPassword(parsed.data.password);
      throw new ApiError(401, "Invalid email or password.");
    }

    const matches = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!matches) {
      throw new ApiError(401, "Invalid email or password.");
    }

    // Rotate any existing cookie session on login.
    const existingToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (typeof existingToken === "string" && existingToken.length >= 32) {
      await AdminSession.deleteOne({
        tokenHash: hashSessionToken(existingToken),
      });
    }

    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await AdminSession.create({
      tokenHash,
      userId: user._id,
      expiresAt,
    });

    res.cookie(SESSION_COOKIE_NAME, token, cookieOptions());

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: user._id.toString(),
          email: user.email,
          name: user.name,
          role: user.role,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function logoutAdmin(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    res.setHeader("Cache-Control", "no-store");

    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (
      typeof rawToken === "string" &&
      rawToken.length >= 32 &&
      mongoose.connection.readyState === 1
    ) {
      await AdminSession.deleteOne({ tokenHash: hashSessionToken(rawToken) });
    }

    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: "lax",
      secure: env.NODE_ENV === "production",
      path: "/",
    });

    return res.status(200).json({ success: true, message: "Signed out." });
  } catch (err) {
    return next(err);
  }
}

export async function getCurrentAdmin(req: Request, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  if (!req.admin) {
    return res
      .status(401)
      .json({ success: false, message: "Authentication required." });
  }

  return res.status(200).json({
    success: true,
    data: {
      user: {
        id: req.admin.id,
        email: req.admin.email,
        name: req.admin.name,
        role: req.admin.role,
      },
    },
  });
}
