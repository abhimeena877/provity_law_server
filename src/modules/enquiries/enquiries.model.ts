import mongoose, { Schema, type InferSchemaType } from "mongoose";

const emailStatusSubSchema = new Schema(
  {
    status: {
      type: String,
      enum: ["pending", "sent", "failed", "skipped"],
      default: "pending",
    },
    sentAt: {
      type: Date,
      required: false,
    },
    error: {
      type: String,
      required: false,
      maxlength: 250,
    },
  },
  { _id: false }
);

const enquirySchema = new Schema(
  {
    referenceId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 25,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 160,
    },
    practiceArea: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    preferredDate: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    consent: {
      type: Boolean,
      required: true,
    },
    status: {
      type: String,
      enum: ["new", "reviewed", "contacted", "closed"],
      default: "new",
    },
    internalNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },
    emailNotifications: {
      firm: {
        type: emailStatusSubSchema,
        default: () => ({ status: "pending" }),
      },
      client: {
        type: emailStatusSubSchema,
        default: () => ({ status: "pending" }),
      },
    },
  },
  {
    timestamps: true,
    collection: "enquiries",
  }
);

enquirySchema.index({ createdAt: -1 });
enquirySchema.index({ status: 1 });

export type EnquiryDocument = InferSchemaType<typeof enquirySchema>;

export const Enquiry =
  mongoose.models.Enquiry || mongoose.model("Enquiry", enquirySchema);
