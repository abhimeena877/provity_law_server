import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db";
import { User } from "../modules/users/user.model";
import { hashPassword } from "../utils/password";

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "PROBITY Administrator";

  if (!email || !email.includes("@")) {
    throw new Error("ADMIN_EMAIL must be set to a valid email address.");
  }

  if (!password || password.length < 12) {
    throw new Error("ADMIN_PASSWORD must be set and at least 12 characters long.");
  }

  if (!process.env.MONGODB_URI?.trim()) {
    throw new Error("MONGODB_URI must be set before seeding an admin user.");
  }

  await connectDB();

  const passwordHash = await hashPassword(password);
  const admin = await User.findOneAndUpdate(
    { email },
    {
      $set: {
        email,
        name,
        passwordHash,
        role: "admin",
        active: true,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  console.log(`Admin account ready: ${admin.email} (${admin.name})`);
  await mongoose.disconnect();
}

seedAdmin().catch(async (err) => {
  console.error(err instanceof Error ? err.message : err);
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  process.exit(1);
});
