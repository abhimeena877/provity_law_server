import { z } from "zod";

const phoneRegex = /^[+]?[\d\s\-()]{7,25}$/;
const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const enquiryStatuses = [
  "new",
  "reviewed",
  "contacted",
  "closed",
] as const;

function isValidCalendarDate(value: string): boolean {
  if (!isoDateRegex.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function isNotPastDate(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const chosenUtc = Date.UTC(year, month - 1, day);
  const now = new Date();
  // Allow yesterday UTC so clients in any timezone (UTC-12 to UTC+14) can pick local "today".
  const minAllowedUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - 1
  );
  return chosenUtc >= minAllowedUtc;
}

export const createEnquirySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter your full name (at least 2 characters).")
    .max(120, "Name must be 120 characters or fewer."),
  phone: z
    .string()
    .trim()
    .regex(phoneRegex, "Please enter a valid phone number."),
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .max(160, "Email must be 160 characters or fewer.")
    .pipe(z.email("Please enter a valid email address.")),
  practiceArea: z
    .string()
    .trim()
    .min(2, "Please select a practice area.")
    .max(100, "Practice area must be 100 characters or fewer."),
  preferredDate: z
    .string()
    .trim()
    .refine(isValidCalendarDate, "Please select a valid preferred date.")
    .refine(isNotPastDate, "Preferred date cannot be in the past."),
  message: z
    .string()
    .trim()
    .min(10, "Please briefly describe your legal matter (at least 10 characters).")
    .max(2000, "Message must be 2,000 characters or fewer."),
  consent: z.literal(true, {
    error: "Please consent to data processing to submit your enquiry.",
  }),
});

export const listEnquiriesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(["all", ...enquiryStatuses]).optional().default("all"),
  practiceArea: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateEnquirySchema = z
  .object({
    status: z.enum(enquiryStatuses).optional(),
    internalNotes: z.string().trim().max(2000).optional(),
  })
  .refine(
    (data) => data.status !== undefined || data.internalNotes !== undefined,
    "Provide a status or internal notes update."
  );

export type CreateEnquiryInput = z.infer<typeof createEnquirySchema>;
