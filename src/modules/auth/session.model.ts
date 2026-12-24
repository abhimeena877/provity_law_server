import mongoose, { Schema, type InferSchemaType } from "mongoose";

const adminSessionSchema = new Schema(
  {
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "admin_sessions",
  }
);

// Automatically remove expired session records.
adminSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type AdminSessionDocument = InferSchemaType<typeof adminSessionSchema>;

export const AdminSession =
  mongoose.models.AdminSession ||
  mongoose.model("AdminSession", adminSessionSchema);
