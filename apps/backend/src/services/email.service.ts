/**
 * email.service.ts — provider-agnostic email delivery.
 *
 * Two interchangeable providers behind one call:
 *   - SMTP   : local Mailpit in development, or any cloud relay in production
 *              (Amazon SES SMTP, Brevo, Mailgun, Postmark, Gmail…).
 *   - SES API: AWS SES Query API, SigV4-signed, no SDK dependency.
 *
 * Precedence is env-driven, so moving from a laptop to a VPS changes
 * configuration only:
 *   SMTP_HOST set                          → SMTP
 *   else SES_REGION + SES_FROM_EMAIL + AWS keys → SES
 *   else                                    → no provider (callers skip honestly)
 */

import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { logger } from '../utils/logger.js';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export type EmailProviderKind = 'smtp' | 'ses';

// ─── Templates ───────────────────────────────────────────────────────────
// Every product email renders through here, so OTP codes, receipts and
// operational alerts share one look and one plain-text fallback.

export type EmailTemplate = 'otp' | 'notification';

export interface EmailTemplateData {
  /** OTP code (otp template). */
  code?: string;
  /** Minutes until the code expires (otp template). */
  expiresMinutes?: number;
  /** Notification title / subject. */
  title?: string;
  /** Notification body. */
  body?: string;
  /** Optional call to action shown in the HTML footer. */
  ctaLabel?: string;
  ctaUrl?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layout(inner: string): string {
  return `<!doctype html>
<html lang="en"><body style="margin:0;padding:0;background:#F7F4F2;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#17121C">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F4F2;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E2D8DD;border-radius:16px;overflow:hidden">
        <tr><td style="background:#0A0810;padding:18px 24px">
          <span style="display:inline-block;width:28px;height:28px;border-radius:8px;background:#FB2576;color:#190610;font-weight:800;text-align:center;line-height:28px;font-size:15px">U</span>
          <span style="color:#FFFFFF;font-weight:700;font-size:16px;margin-left:8px">UberCole</span>
        </td></tr>
        <tr><td style="padding:28px 24px">${inner}</td></tr>
        <tr><td style="padding:16px 24px;border-top:1px solid #E2D8DD;color:#8C8294;font-size:12px">
          UberCole · Algeria-first ride &amp; delivery platform
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

/** Render one email template to subject + text + HTML (pure). */
export function renderEmail(
  template: EmailTemplate,
  data: EmailTemplateData,
): { subject: string; text: string; html: string } {
  if (template === 'otp') {
    const code = data.code ?? '';
    const minutes = data.expiresMinutes ?? 10;
    const subject = `Your UberCole code: ${code}`;
    const text = [
      `Your UberCole verification code is ${code}.`,
      `It expires in ${minutes} minutes.`,
      'If you did not request this, you can ignore this email.',
    ].join('\n\n');
    const html = layout(`
      <h1 style="margin:0 0 8px;font-size:20px">Your verification code</h1>
      <p style="margin:0 0 20px;color:#675D6D;font-size:14px">Enter this code in the app. It expires in ${minutes} minutes.</p>
      <div style="text-align:center;margin:0 0 20px">
        <span style="display:inline-block;letter-spacing:10px;font-size:34px;font-weight:800;padding:14px 18px;border-radius:12px;background:#F1EBE7;color:#17121C">${escapeHtml(code)}</span>
      </div>
      <p style="margin:0;color:#8C8294;font-size:12px">If you did not request this code, you can ignore this email.</p>
    `);
    return { subject, text, html };
  }

  const title = data.title ?? 'UberCole';
  const body = data.body ?? '';
  const subject = title;
  const text = [body, data.ctaUrl ? `${data.ctaLabel ?? 'Open'}: ${data.ctaUrl}` : '']
    .filter(Boolean)
    .join('\n\n');
  const html = layout(`
    <h1 style="margin:0 0 8px;font-size:20px">${escapeHtml(title)}</h1>
    <p style="margin:0;color:#675D6D;font-size:14px;line-height:1.6;white-space:pre-line">${escapeHtml(body)}</p>
    ${
      data.ctaUrl
        ? `<p style="margin:20px 0 0"><a href="${escapeHtml(data.ctaUrl)}" style="display:inline-block;background:#FB2576;color:#190610;font-weight:700;text-decoration:none;padding:12px 18px;border-radius:10px;font-size:14px">${escapeHtml(data.ctaLabel ?? 'Open')}</a></p>`
        : ''
    }
  `);
  return { subject, text, html };
}

/** Which provider the current environment configures, if any (pure). */
export function resolveEmailProviderKind(
  env: NodeJS.ProcessEnv = process.env,
): EmailProviderKind | null {
  if (env.SMTP_HOST) return 'smtp';
  if (
    env.SES_REGION &&
    env.SES_FROM_EMAIL &&
    env.AWS_ACCESS_KEY_ID &&
    env.AWS_SECRET_ACCESS_KEY
  ) {
    return 'ses';
  }
  return null;
}

function fromAddress(env: NodeJS.ProcessEnv): string {
  return env.SMTP_FROM ?? env.SES_FROM_EMAIL ?? 'UberCole <no-reply@ubercole.local>';
}

// ─── SMTP ────────────────────────────────────────────────────────────────
let smtpCache: { key: string; transport: Transporter } | null = null;

function smtpTransport(env: NodeJS.ProcessEnv): Transporter {
  const key = [env.SMTP_HOST, env.SMTP_PORT, env.SMTP_USER, env.SMTP_SECURE].join('|');
  if (smtpCache?.key === key) return smtpCache.transport;

  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST ?? 'localhost',
    port: Number(env.SMTP_PORT ?? 1025),
    secure: env.SMTP_SECURE === 'true',
    ...(env.SMTP_USER
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } }
      : {}),
  });
  smtpCache = { key, transport };
  return transport;
}

// ─── AWS SigV4 (minimal, for the SES REST call) ─────────────────────────
const sha256hex = (data: string): string =>
  crypto.createHash('sha256').update(data, 'utf8').digest('hex');
const hmac = (key: Buffer | string, data: string): Buffer =>
  crypto.createHmac('sha256', key).update(data, 'utf8').digest();

function signV4(opts: {
  secret: string;
  date: Date;
  region: string;
  service: string;
  canonicalRequest: string;
}): { amzDate: string; scope: string; signature: string } {
  const amzDate = opts.date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${opts.region}/${opts.service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(opts.canonicalRequest)].join('\n');
  const kDate = hmac(`AWS4${opts.secret}`, dateStamp);
  const kRegion = hmac(kDate, opts.region);
  const kService = hmac(kRegion, opts.service);
  const kSigning = hmac(kService, 'aws4_request');
  return { amzDate, scope, signature: hmac(kSigning, stringToSign).toString('hex') };
}

async function sendViaSes(message: EmailMessage, env: NodeJS.ProcessEnv): Promise<void> {
  const region = env.SES_REGION;
  const fromEmail = env.SES_FROM_EMAIL;
  const accessKey = env.AWS_ACCESS_KEY_ID;
  const secretKey = env.AWS_SECRET_ACCESS_KEY;
  if (!region || !fromEmail || !accessKey || !secretKey) {
    throw new Error('SES credentials are incomplete');
  }

  const form = new URLSearchParams({
    Action: 'SendEmail',
    Version: '2010-12-01',
    Source: fromEmail,
    'Destination.ToAddresses.member.1': message.to,
    'Message.Subject.Data': message.subject.slice(0, 998),
    'Message.Body.Text.Data': message.text.slice(0, 10_000),
  });
  const host = `email.${region}.amazonaws.com`;
  const now = new Date();
  const body = form.toString();
  const canonicalRequest = [
    'POST',
    '/',
    '',
    `content-type:application/x-www-form-urlencoded; charset=utf-8\nhost:${host}\nx-amz-date:${now.toISOString().replace(/[:-]|\.\d{3}/g, '')}`,
    'content-type;host;x-amz-date',
    sha256hex(body),
  ].join('\n');
  const signed = signV4({ secret: secretKey, date: now, region, service: 'email', canonicalRequest });

  const res = await fetch(`https://${host}/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8',
      'X-Amz-Date': signed.amzDate,
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${signed.scope}, SignedHeaders=content-type;host;x-amz-date, Signature=${signed.signature}`,
    },
    body,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    throw new Error(`SES HTTP ${res.status}: ${detail}`);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Reserved / non-routable domains used by demo and test accounts. Mail sent
// to them can never be delivered and only produces bounce notifications in
// the relay's inbox, so it is skipped before touching the provider.
const RESERVED_DOMAIN = /(^|\.)(test|local|invalid|example)$/i;
const RESERVED_EXAMPLE = /^example\.(com|org|net)$/i;

/** Whether an address can plausibly receive mail (pure). */
export function isDeliverableAddress(to: string): boolean {
  const domain = to.split('@')[1]?.trim().toLowerCase() ?? '';
  if (!domain || domain === 'localhost') return false;
  if (RESERVED_DOMAIN.test(domain) || RESERVED_EXAMPLE.test(domain)) return false;
  return true;
}

/**
 * Send one email and return the provider used.
 * Retries transient provider failures (3 attempts, short backoff); throws when
 * no provider is configured or every attempt fails.
 */
export async function sendEmail(message: EmailMessage): Promise<EmailProviderKind> {
  const env = process.env;
  const kind = resolveEmailProviderKind(env);
  if (!kind) {
    throw new Error('No email provider configured (set SMTP_HOST or SES_*)');
  }
  if (!isDeliverableAddress(message.to)) {
    logger.info({ to: message.to }, 'Email skipped: reserved demo domain');
    return kind;
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      if (kind === 'smtp') {
        await smtpTransport(env).sendMail({ from: fromAddress(env), ...message });
      } else {
        await sendViaSes(message, env);
      }
      logger.info({ to: message.to, provider: kind, attempt }, 'Email sent');
      return kind;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(200 * attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
