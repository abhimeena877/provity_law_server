import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env";
import { escapeHtml } from "../utils/escape";
import { logger } from "../utils/logger";

export type EmailDeliveryStatus = "pending" | "sent" | "failed" | "skipped";

export interface EmailOutcome {
  status: EmailDeliveryStatus;
  sentAt?: Date;
  error?: string;
}

export interface EnquiryEmailPayload {
  referenceId: string;
  name: string;
  phone: string;
  email: string;
  practiceArea: string;
  preferredDate: string;
  message: string;
  createdAt: Date;
}

function getSafeErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    return err.message.slice(0, 240);
  }
  return "Email delivery failed.";
}

function createTransporter() {
  if (!env.SMTP_HOST) {
    return null;
  }

  const secure = env.SMTP_SECURE ?? env.SMTP_PORT === 465;

  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure,
    auth:
      env.SMTP_USER && env.SMTP_PASS
        ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
        : undefined,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
}

function resolveFromAddress(): string | null {
  if (env.EMAIL_FROM) {
    return env.EMAIL_FROM;
  }
  if (env.SMTP_USER) {
    return env.SMTP_USER;
  }
  return null;
}

async function sendFirmEmail(
  transporter: Transporter | null,
  from: string | null,
  payload: EnquiryEmailPayload
): Promise<EmailOutcome> {
  if (!transporter || !from) {
    return {
      status: "skipped",
      error: "SMTP is not configured on the server.",
    };
  }

  if (!env.FIRM_NOTIFICATION_EMAIL) {
    return {
      status: "skipped",
      error: "FIRM_NOTIFICATION_EMAIL is not configured.",
    };
  }

  const subject = `New Consultation Request ${payload.referenceId} — ${payload.practiceArea}`;
  const text = [
    `New consultation request received (${payload.referenceId}).`,
    "",
    `Name: ${payload.name}`,
    `Phone: ${payload.phone}`,
    `Email: ${payload.email}`,
    `Practice Area: ${payload.practiceArea}`,
    `Preferred Date: ${payload.preferredDate}`,
    `Submitted At: ${payload.createdAt.toISOString()}`,
    "",
    "Message:",
    payload.message,
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; color: #0F1B2D; line-height: 1.6; max-width: 640px;">
      <div style="background: #0B1F3A; color: #ffffff; padding: 20px 24px; border-bottom: 3px solid #B8963E;">
        <p style="margin: 0; font-size: 11px; letter-spacing: 0.16em; color: #B8963E; text-transform: uppercase;">PROVITY Law Chamber</p>
        <h1 style="margin: 8px 0 0; font-size: 20px; font-weight: 600;">New Consultation Request</h1>
      </div>
      <div style="padding: 24px; border: 1px solid #E2E7F0; border-top: none;">
        <p style="margin-top: 0;"><strong>Reference ID:</strong> ${escapeHtml(payload.referenceId)}</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
          <tr><td style="padding: 8px 0; border-bottom: 1px solid #EEF1F6; width: 150px;"><strong>Name</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #EEF1F6;">${escapeHtml(payload.name)}</td></tr>
          <tr><td style="padding: 8px 0; border-bottom: 1px solid #EEF1F6;"><strong>Phone</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #EEF1F6;">${escapeHtml(payload.phone)}</td></tr>
          <tr><td style="padding: 8px 0; border-bottom: 1px solid #EEF1F6;"><strong>Email</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #EEF1F6;">${escapeHtml(payload.email)}</td></tr>
          <tr><td style="padding: 8px 0; border-bottom: 1px solid #EEF1F6;"><strong>Practice Area</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #EEF1F6;">${escapeHtml(payload.practiceArea)}</td></tr>
          <tr><td style="padding: 8px 0; border-bottom: 1px solid #EEF1F6;"><strong>Preferred Date</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #EEF1F6;">${escapeHtml(payload.preferredDate)}</td></tr>
        </table>
        <p style="margin-bottom: 6px;"><strong>Message:</strong></p>
        <div style="background: #EEF1F6; padding: 14px 16px; border-left: 3px solid #B8963E; white-space: pre-wrap;">${escapeHtml(payload.message)}</div>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from,
      to: env.FIRM_NOTIFICATION_EMAIL,
      replyTo: payload.email,
      subject,
      text,
      html,
    });
    return { status: "sent", sentAt: new Date() };
  } catch (err) {
    const safeError = getSafeErrorMessage(err);
    logger.error(
      { err: safeError, referenceId: payload.referenceId },
      "Failed to send firm enquiry notification email"
    );
    return { status: "failed", error: safeError };
  }
}

async function sendClientEmail(
  transporter: Transporter | null,
  from: string | null,
  payload: EnquiryEmailPayload
): Promise<EmailOutcome> {
  if (!transporter || !from) {
    return {
      status: "skipped",
      error: "SMTP is not configured on the server.",
    };
  }

  const subject = `Consultation Request Received — ${payload.referenceId} | PROVITY Law Chamber`;
  const text = [
    `Dear ${payload.name},`,
    "",
    "Thank you for contacting PROVITY Law Chamber. We have received your consultation request.",
    "",
    `Reference ID: ${payload.referenceId}`,
    `Practice Area: ${payload.practiceArea}`,
    `Preferred Date: ${payload.preferredDate}`,
    "",
    "Our office will review your enquiry and get in touch with you.",
    "",
    "Please note: Submitting a consultation request does not create an advocate-client relationship. Please do not share confidential documents by email unless requested by our office.",
    "",
    "Regards,",
    "PROVITY Law Chamber",
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; color: #0F1B2D; line-height: 1.6; max-width: 640px;">
      <div style="background: #0B1F3A; color: #ffffff; padding: 20px 24px; border-bottom: 3px solid #B8963E;">
        <p style="margin: 0; font-size: 11px; letter-spacing: 0.16em; color: #B8963E; text-transform: uppercase;">PROVITY Law Chamber</p>
        <h1 style="margin: 8px 0 0; font-size: 20px; font-weight: 600;">Consultation Request Received</h1>
      </div>
      <div style="padding: 24px; border: 1px solid #E2E7F0; border-top: none;">
        <p style="margin-top: 0;">Dear ${escapeHtml(payload.name)},</p>
        <p>Thank you for contacting PROVITY Law Chamber. We have received your consultation request with the details below:</p>
        <div style="background: #EEF1F6; padding: 14px 16px; border-left: 3px solid #B8963E; margin: 18px 0;">
          <p style="margin: 4px 0;"><strong>Reference ID:</strong> ${escapeHtml(payload.referenceId)}</p>
          <p style="margin: 4px 0;"><strong>Practice Area:</strong> ${escapeHtml(payload.practiceArea)}</p>
          <p style="margin: 4px 0;"><strong>Preferred Date:</strong> ${escapeHtml(payload.preferredDate)}</p>
        </div>
        <p>Our office will review your request and get in touch with you.</p>
        <p style="margin-top: 24px; font-size: 12px; color: #5B6B7F; border-top: 1px solid #E2E7F0; padding-top: 14px;">
          Note: Submitting a consultation request does not create an advocate-client relationship.
        </p>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from,
      to: payload.email,
      subject,
      text,
      html,
    });
    return { status: "sent", sentAt: new Date() };
  } catch (err) {
    const safeError = getSafeErrorMessage(err);
    logger.error(
      { err: safeError, referenceId: payload.referenceId },
      "Failed to send client confirmation email"
    );
    return { status: "failed", error: safeError };
  }
}

export async function sendEnquiryEmails(
  payload: EnquiryEmailPayload
): Promise<{ firm: EmailOutcome; client: EmailOutcome }> {
  const transporter = createTransporter();
  const from = resolveFromAddress();

  const [firmResult, clientResult] = await Promise.allSettled([
    sendFirmEmail(transporter, from, payload),
    sendClientEmail(transporter, from, payload),
  ]);

  if (transporter) {
    transporter.close();
  }

  return {
    firm:
      firmResult.status === "fulfilled"
        ? firmResult.value
        : { status: "failed", error: getSafeErrorMessage(firmResult.reason) },
    client:
      clientResult.status === "fulfilled"
        ? clientResult.value
        : { status: "failed", error: getSafeErrorMessage(clientResult.reason) },
  };
}
