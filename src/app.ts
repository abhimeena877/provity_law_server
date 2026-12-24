import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import mongoose from "mongoose";
import { allowedOrigins } from "./config/env";
import { errorHandler, notFound } from "./middlewares/error";
import { authRouter } from "./modules/auth/auth.routes";
import { enquiriesRouter } from "./modules/enquiries/enquiries.routes";

export const app = express();

app.use(helmet());
app.use(
  cors({
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    credentials: true,
  })
);
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300 }));

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    status: "ok",
    db: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    time: new Date().toISOString(),
  });
});

app.use("/api/auth", authRouter);
app.use("/api/enquiries", enquiriesRouter);

app.use(notFound);
app.use(errorHandler);
