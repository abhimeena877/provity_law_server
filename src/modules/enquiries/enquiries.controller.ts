import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import {
  createEnquirySchema,
  listEnquiriesQuerySchema,
  updateEnquirySchema,
} from "./enquiries.schema";
import { Enquiry } from "./enquiries.model";
import { ApiError } from "../../utils/ApiError";
import { escapeRegex } from "../../utils/escape";
import { sendEnquiryEmails } from "../../services/email";
import { logger } from "../../utils/logger";

export async function createEnquiry(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = createEnquirySchema.safeParse(req.body);

    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "form");
        if (!errors[field]) {
          errors[field] = issue.message;
        }
      }

      return res.status(400).json({
        success: false,
        message: "Please check the highlighted fields and try again.",
        errors,
      });
    }

    if (mongoose.connection.readyState !== 1) {
      throw new ApiError(
        503,
        "The consultation database is not connected yet. Please configure MONGODB_URI on the server and try again."
      );
    }

    // Generate the ObjectId and referenceId before creating so both emails and DB record match.
    const id = new mongoose.Types.ObjectId();
    const referenceId = `PLC-${id.toString().slice(-6).toUpperCase()}`;

    const saved = await Enquiry.create({
      _id: id,
      referenceId,
      ...parsed.data,
      emailNotifications: {
        firm: { status: "pending" },
        client: { status: "pending" },
      },
    });

    // Email failures must never fail or lose the saved enquiry.
    const outcomes = await sendEnquiryEmails({
      referenceId,
      name: saved.name,
      phone: saved.phone,
      email: saved.email,
      practiceArea: saved.practiceArea,
      preferredDate: saved.preferredDate,
      message: saved.message,
      createdAt: saved.createdAt,
    });

    try {
      await Enquiry.findByIdAndUpdate(saved._id, {
        $set: {
          "emailNotifications.firm": outcomes.firm,
          "emailNotifications.client": outcomes.client,
        },
      });
    } catch (updateErr) {
      logger.error(
        { err: updateErr, referenceId },
        "Failed to record email notification outcomes"
      );
    }

    return res.status(201).json({
      success: true,
      message:
        "Your consultation request has been saved. Our office will review it and get in touch.",
      data: {
        id: saved._id.toString(),
        referenceId,
        createdAt: saved.createdAt,
        notifications: {
          firmEmail: outcomes.firm.status,
          clientEmail: outcomes.client.status,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function listEnquiries(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    res.setHeader("Cache-Control", "no-store");

    const parsed = listEnquiriesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid filter parameters.",
      });
    }

    if (mongoose.connection.readyState !== 1) {
      throw new ApiError(503, "Database is currently unavailable.");
    }

    const { search, status, practiceArea, page, limit } = parsed.data;
    const filter: Record<string, unknown> = {};

    if (status && status !== "all") {
      filter.status = status;
    }

    if (practiceArea) {
      filter.practiceArea = practiceArea;
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { referenceId: regex },
        { name: regex },
        { email: regex },
        { phone: regex },
        { practiceArea: regex },
        { message: regex },
      ];
    }

    const skip = (page - 1) * limit;

    const [items, total, groupedCounts] = await Promise.all([
      Enquiry.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Enquiry.countDocuments(filter),
      Enquiry.aggregate<{ _id: string; count: number }>([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);

    const counts = {
      all: 0,
      new: 0,
      reviewed: 0,
      contacted: 0,
      closed: 0,
    };

    for (const row of groupedCounts) {
      if (
        row._id === "new" ||
        row._id === "reviewed" ||
        row._id === "contacted" ||
        row._id === "closed"
      ) {
        counts[row._id] = row.count;
        counts.all += row.count;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        counts,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getEnquiryById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    res.setHeader("Cache-Control", "no-store");

    const id = String(req.params.id ?? "");
    if (!mongoose.isValidObjectId(id)) {
      throw new ApiError(400, "Invalid enquiry ID.");
    }

    if (mongoose.connection.readyState !== 1) {
      throw new ApiError(503, "Database is currently unavailable.");
    }

    const enquiry = await Enquiry.findById(id).lean();
    if (!enquiry) {
      throw new ApiError(404, "Enquiry not found.");
    }

    return res.status(200).json({
      success: true,
      data: enquiry,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateEnquiry(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    res.setHeader("Cache-Control", "no-store");

    const id = String(req.params.id ?? "");
    if (!mongoose.isValidObjectId(id)) {
      throw new ApiError(400, "Invalid enquiry ID.");
    }

    const parsed = updateEnquirySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message:
          parsed.error.issues[0]?.message ?? "Invalid update payload.",
      });
    }

    if (mongoose.connection.readyState !== 1) {
      throw new ApiError(503, "Database is currently unavailable.");
    }

    const updateFields: Record<string, unknown> = {};
    if (parsed.data.status !== undefined) {
      updateFields.status = parsed.data.status;
    }
    if (parsed.data.internalNotes !== undefined) {
      updateFields.internalNotes = parsed.data.internalNotes;
    }

    const updated = await Enquiry.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { returnDocument: "after", runValidators: true }
    ).lean();

    if (!updated) {
      throw new ApiError(404, "Enquiry not found.");
    }

    return res.status(200).json({
      success: true,
      message: "Enquiry updated successfully.",
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}
