/**
 * UberCole Verification Routes — Driver KYC Workflow
 * 
 * Spec §24.3: DV-1 through DV-8
 * - Driver submits documents (license, insurance, registration, photo)
 * - Status: PENDING → UNDER_REVIEW → APPROVED | REJECTED
 * - Admin reviews in verification queue
 * - Rejection includes reason; driver can resubmit
 * - Approved drivers can go online
 * - All verification actions logged in audit trail
 */

import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const KYC_DIR = process.env.KYC_UPLOAD_DIR || path.join(process.cwd(), 'uploads', 'kyc');
const MAX_KYC_BYTES = 10 * 1024 * 1024; // 10 MB
const DOC_TYPES = [
  'DRIVERS_LICENSE',
  'VEHICLE_INSURANCE',
  'VEHICLE_REGISTRATION',
  'PROFILE_PHOTO',
  'VEHICLE_PHOTO',
  'INTERCITY_PERMIT',
] as const;
const FILE_KEY_RE = /^[a-zA-Z0-9_-]+\.(jpg|png|pdf)$/;

function sniffFile(buf: Buffer): { ext: 'jpg' | 'png' | 'pdf'; mime: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { ext: 'pdf', mime: 'application/pdf' };
  }
  return null;
}

function mimeOfKey(key: string): string {
  if (key.endsWith('.png')) return 'image/png';
  if (key.endsWith('.pdf')) return 'application/pdf';
  return 'image/jpeg';
}

export const verificationRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // ─── GET /api/v1/verification/my-documents ─────────────────
  // Driver views their own document statuses
  fastify.get('/my-documents', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const userId = request.user.userId;
    const driver = await prisma.driverProfile.findUnique({
      where: { userId },
      include: { documents: { orderBy: { createdAt: 'desc' } } },
    });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND', message: 'No driver profile' });
    return reply.send({ documents: driver.documents, verificationComplete: isVerified(driver.documents) });
  });

  // ─── POST /api/v1/verification/upload ──────────────────────
  // Driver uploads/re-submits a KYC document (F-04).
  // Multipart (preferred): `file` (JPEG/PNG/PDF, <=10 MB, magic-byte checked)
  // + `type` + optional `expiryDate`; stored on persistent disk under KYC_DIR
  // and served only via authenticated GET /verification/files/:key.
  // JSON fallback: only http(s) URLs — phone-local `file://` URIs are rejected.
  fastify.post('/upload', {
    preHandler: [(fastify as any).authenticate],
  }, async (request: any, reply) => {
    const userId = request.user.userId;
    const driver = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!driver) return reply.status(404).send({ error: 'DRIVER_NOT_FOUND', message: 'No driver profile' });

    let type: string;
    let fileUrl: string;
    let expiryDate: string | undefined;
    let writtenPath: string | null = null;

    try {
      if (request.isMultipart()) {
        const fields: Record<string, string> = {};
        let fileBuf: Buffer | null = null;
        for await (const part of request.parts()) {
          if (part.type === 'field') {
            fields[part.fieldname] = String(part.value);
          } else if (part.type === 'file' && part.fieldname === 'file') {
            if (fileBuf) {
              return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Only one file per upload' });
            }
            fileBuf = await part.toBuffer();
          } else if (part.type === 'file') {
            await part.toBuffer(); // drain unused parts
          }
        }
        type = fields.type ?? '';
        expiryDate = fields.expiryDate || undefined;
        if (!DOC_TYPES.includes(type as (typeof DOC_TYPES)[number])) {
          return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Unsupported document type' });
        }
        if (!fileBuf || fileBuf.length === 0) {
          return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'A document file is required' });
        }
        if (fileBuf.length > MAX_KYC_BYTES) {
          return reply.status(413).send({ error: 'FILE_TOO_LARGE', message: 'Document must be 10 MB or smaller' });
        }
        const sniffed = sniffFile(fileBuf);
        if (!sniffed) {
          return reply.status(415).send({ error: 'UNSUPPORTED_FILE_TYPE', message: 'Only JPEG, PNG and PDF documents are accepted' });
        }
        if (expiryDate && Number.isNaN(Date.parse(expiryDate))) {
          return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Invalid expiryDate' });
        }
        await mkdir(KYC_DIR, { recursive: true });
        const filename = `${randomUUID()}.${sniffed.ext}`;
        writtenPath = path.join(KYC_DIR, filename);
        await writeFile(writtenPath, fileBuf);
        fileUrl = `kyc/${filename}`;
      } else {
        const schema = z.object({
          type: z.enum(DOC_TYPES),
          fileUrl: z.string().url(),
          expiryDate: z.string().datetime().optional(),
        });
        const parsed = schema.safeParse(request.body);
        if (!parsed.success) {
          return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.flatten() });
        }
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(parsed.data.fileUrl);
        } catch {
          return reply.status(400).send({ error: 'INVALID_FILE_URL', message: 'Invalid document URL' });
        }
        if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
          return reply.status(400).send({ error: 'INVALID_FILE_URL', message: 'Phone-local file:// URIs cannot be reviewed; upload the file instead (F-04)' });
        }
        type = parsed.data.type;
        fileUrl = parsed.data.fileUrl;
        expiryDate = parsed.data.expiryDate;
      }

      // Upsert: replace existing document of same type (resubmission)
      const existing = await prisma.driverDocument.findFirst({ where: { driverId: driver.id, type } });
      const doc = existing
        ? await prisma.driverDocument.update({
            where: { id: existing.id },
            data: { fileUrl, status: 'PENDING', rejectionReason: null, reviewedBy: null, reviewedAt: null, expiryDate: expiryDate ? new Date(expiryDate) : null },
          })
        : await prisma.driverDocument.create({
            data: { driverId: driver.id, type, fileUrl, expiryDate: expiryDate ? new Date(expiryDate) : null },
          });

      return reply.status(201).send({ document: doc });
    } catch (err) {
      if (writtenPath) await unlink(writtenPath).catch(() => undefined);
      throw err;
    }
  });

  // ─── GET /api/v1/verification/files/:key ───────────────────
  // Authenticated download of an uploaded KYC document. Only the owning
  // driver or an ADMIN may view sensitive identity documents. Accepts the JWT
  // via `?token=` as well so <img>/<a> tags in the admin console can load
  // private files without exposing a public permanent URL.
  fastify.get('/files/:key', {
    preHandler: [async (request: any, reply: any) => {
      const headerToken = request.headers.authorization?.replace('Bearer ', '');
      const queryToken = (request.query as { token?: string })?.token;
      const token = headerToken || queryToken;
      if (!token) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Missing token' });
      try {
        request.user = (fastify as any).jwt.verify(token);
      } catch {
        return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Invalid or expired token' });
      }
    }],
  }, async (request: any, reply) => {
    const { key } = request.params as { key: string };
    if (!FILE_KEY_RE.test(key)) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Invalid file key' });
    }
    const doc = await prisma.driverDocument.findFirst({
      where: { fileUrl: `kyc/${key}` },
      include: { driver: { select: { userId: true } } },
    });
    if (!doc) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Document not found' });
    const { userId, role } = request.user as { userId: string; role: string };
    if (doc.driver.userId !== userId && role !== 'ADMIN') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your document' });
    }
    const filePath = path.join(KYC_DIR, key);
    reply.header('Content-Type', mimeOfKey(key));
    reply.header('Content-Disposition', 'inline');
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(createReadStream(filePath));
  });

  // ─── GET /api/v1/verification/queue (ADMIN) ────────────────
  // Admin views the verification queue.
  // Optional `type` filter: type=DRIVER → driver docs only,
  // type=MERCHANT → merchant docs only, omitted → combined queue
  // (driver docs in `documents` + merchant docs in `merchantDocuments`).
  fastify.get('/queue', {
    preHandler: [(fastify as any).authorize(['ADMIN'])],
  }, async (request: any, reply) => {
    const { status, type, page = '1', limit = '20' } = request.query as Record<string, string>;
    const where = status ? { status } : { status: 'PENDING' };
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    // Merchant documents review (matrix gap: no merchant doc review flow)
    if (type === 'MERCHANT') {
      const [docs, total] = await Promise.all([
        prisma.merchantDocument.findMany({
          where,
          include: { merchant: { select: { id: true, name: true, kind: true, status: true, userId: true } } },
          orderBy: { createdAt: 'asc' },
          skip,
          take,
        }),
        prisma.merchantDocument.count({ where }),
      ]);
      const userIds = [...new Set(docs.map((d: any) => d.merchant.userId))];
      const users = await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, fullName: true, email: true, phone: true },
      });
      const userMap = new Map(users.map((u: any) => [u.id, u]));
      return reply.send({
        documents: docs.map((d: any) => ({ ...d, kind: 'MERCHANT', owner: userMap.get(d.merchant.userId) ?? null })),
        total,
        page: parseInt(page),
        limit: take,
        type: 'MERCHANT',
      });
    }

    // Driver documents (default / type=DRIVER)
    const [documents, total] = await Promise.all([
      prisma.driverDocument.findMany({
        where,
        include: { driver: { include: { user: { select: { fullName: true, email: true } } } } },
        orderBy: { createdAt: 'asc' },
        skip,
        take,
      }),
      prisma.driverDocument.count({ where }),
    ]);

    if (type === 'DRIVER') {
      return reply.send({ documents: documents.map((d: any) => ({ ...d, kind: 'DRIVER' })), total, page: parseInt(page), limit: take, type: 'DRIVER' });
    }

    // Combined queue: include merchant documents alongside driver documents
    const [merchantDocs, merchantTotal] = await Promise.all([
      prisma.merchantDocument.findMany({
        where,
        include: { merchant: { select: { id: true, name: true, kind: true, status: true, userId: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.merchantDocument.count({ where }),
    ]);
    const mUserIds = [...new Set(merchantDocs.map((d: any) => d.merchant.userId))];
    const mUsers = mUserIds.length > 0
      ? await prisma.user.findMany({ where: { id: { in: mUserIds } }, select: { id: true, fullName: true, email: true, phone: true } })
      : [];
    const mUserMap = new Map(mUsers.map((u: any) => [u.id, u]));

    return reply.send({
      documents: documents.map((d: any) => ({ ...d, kind: 'DRIVER' })),
      merchantDocuments: merchantDocs.map((d: any) => ({ ...d, kind: 'MERCHANT', owner: mUserMap.get(d.merchant.userId) ?? null })),
      total,
      merchantTotal,
      page: parseInt(page),
      limit: take,
    });
  });

  // ─── POST /api/v1/verification/:id/approve (ADMIN) ─────────
  fastify.post('/:id/approve', {
    preHandler: [(fastify as any).authorize(['ADMIN'])],
  }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const adminId = request.user.userId;

    const doc = await prisma.driverDocument.findUnique({ where: { id } });
    if (!doc) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Document not found' });
    if (doc.status === 'APPROVED') return reply.status(409).send({ error: 'ALREADY_APPROVED', message: 'Document already approved' });

    const updated = await prisma.driverDocument.update({
      where: { id },
      data: { status: 'APPROVED', reviewedBy: adminId, reviewedAt: new Date(), rejectionReason: null },
    });

    // Audit log
    await prisma.auditLog.create({
      data: { adminId, action: 'DOCUMENT_APPROVED', resource: 'DriverDocument', resourceId: id, changes: { type: doc.type, driverId: doc.driverId } },
    });

    return reply.send({ document: updated });
  });

  // ─── POST /api/v1/verification/:id/reject (ADMIN) ──────────
  fastify.post('/:id/reject', {
    preHandler: [(fastify as any).authorize(['ADMIN'])],
  }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const adminId = request.user.userId;
    const schema = z.object({ reason: z.string().min(5).max(500) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Rejection reason required (min 5 chars)' });

    const doc = await prisma.driverDocument.findUnique({ where: { id } });
    if (!doc) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Document not found' });

    const updated = await prisma.driverDocument.update({
      where: { id },
      data: { status: 'REJECTED', reviewedBy: adminId, reviewedAt: new Date(), rejectionReason: parsed.data.reason },
    });

    // Audit log
    await prisma.auditLog.create({
      data: { adminId, action: 'DOCUMENT_REJECTED', resource: 'DriverDocument', resourceId: id, changes: { type: doc.type, driverId: doc.driverId, reason: parsed.data.reason } },
    });

    // Notify driver
    const driver = await prisma.driverProfile.findUnique({ where: { id: doc.driverId }, select: { userId: true } });
    if (driver) {
      await prisma.notification.create({
        data: { userId: driver.userId, type: 'SYSTEM', title: 'Document Rejected', body: `Your ${doc.type} was rejected: ${parsed.data.reason}. Please resubmit.` },
      });
    }

    return reply.send({ document: updated });
  });

  // ─── POST /api/v1/verification/:id/revoke (ADMIN) ──────────
  // Revokes an APPROVED document: flips it back to PENDING (re-review)
  // or REJECTED (invalidated) with a required reason. Handles both
  // driver documents and merchant documents.
  fastify.post('/:id/revoke', {
    preHandler: [(fastify as any).authorize(['ADMIN'])],
  }, async (request: any, reply) => {
    const { id } = request.params as { id: string };
    const adminId = request.user.userId;
    const schema = z.object({
      target: z.enum(['PENDING', 'REJECTED']).default('PENDING'),
      reason: z.string().min(5).max(500),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'Reason required (min 5 chars); target must be PENDING or REJECTED' });
    }

    // Driver document first
    const driverDoc = await prisma.driverDocument.findUnique({ where: { id } });
    if (driverDoc) {
      if (driverDoc.status !== 'APPROVED') {
        return reply.status(409).send({ error: 'NOT_APPROVED', message: `Only approved documents can be revoked (current: ${driverDoc.status})` });
      }
      const updated = await prisma.driverDocument.update({
        where: { id },
        data: {
          status: parsed.data.target,
          reviewedBy: adminId,
          reviewedAt: new Date(),
          rejectionReason: parsed.data.target === 'REJECTED' ? parsed.data.reason : null,
        },
      });
      await prisma.auditLog.create({
        data: { adminId, action: 'DOCUMENT_REVOKED', resource: 'DriverDocument', resourceId: id, changes: { type: driverDoc.type, driverId: driverDoc.driverId, target: parsed.data.target, reason: parsed.data.reason } },
      });
      // Notify driver
      const driver = await prisma.driverProfile.findUnique({ where: { id: driverDoc.driverId }, select: { userId: true } });
      if (driver) {
        await prisma.notification.create({
          data: { userId: driver.userId, type: 'SYSTEM', title: 'Document Revoked', body: `Your ${driverDoc.type} was revoked: ${parsed.data.reason}. Please resubmit.` },
        });
      }
      return reply.send({ document: updated });
    }

    // Merchant document fallback
    const merchantDoc = await prisma.merchantDocument.findUnique({ where: { id } });
    if (merchantDoc) {
      if (merchantDoc.status !== 'APPROVED') {
        return reply.status(409).send({ error: 'NOT_APPROVED', message: `Only approved documents can be revoked (current: ${merchantDoc.status})` });
      }
      const updated = await prisma.merchantDocument.update({
        where: { id },
        data: {
          status: parsed.data.target,
          reviewedBy: adminId,
          reviewedAt: new Date(),
          rejectionReason: parsed.data.target === 'REJECTED' ? parsed.data.reason : null,
        },
      });
      await prisma.auditLog.create({
        data: { adminId, action: 'DOCUMENT_REVOKED', resource: 'MerchantDocument', resourceId: id, changes: { type: merchantDoc.type, merchantId: merchantDoc.merchantId, target: parsed.data.target, reason: parsed.data.reason } },
      });
      // Notify merchant user
      const merchant = await prisma.merchant.findUnique({ where: { id: merchantDoc.merchantId }, select: { userId: true } });
      if (merchant) {
        await prisma.notification.create({
          data: { userId: merchant.userId, type: 'SYSTEM', title: 'Document Revoked', body: `Your ${merchantDoc.type} was revoked: ${parsed.data.reason}. Please resubmit.` },
        });
      }
      return reply.send({ document: updated });
    }

    return reply.status(404).send({ error: 'NOT_FOUND', message: 'Document not found' });
  });

  // ─── GET /api/v1/verification/status/:driverId (ADMIN) ─────
  // Full verification status for a driver
  fastify.get('/status/:driverId', {
    preHandler: [(fastify as any).authorize(['ADMIN', 'DISPATCHER'])],
  }, async (request: any, reply) => {
    const { driverId } = request.params as { driverId: string };
    const driver = await prisma.driverProfile.findUnique({
      where: { id: driverId },
      include: { documents: true, user: { select: { fullName: true, email: true } } },
    });
    if (!driver) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Driver not found' });
    return reply.send({ driver: { id: driver.id, name: driver.user.fullName, documents: driver.documents, verified: isVerified(driver.documents) } });
  });
};

// ─── Helper ──────────────────────────────────────────────────
const REQUIRED_TYPES = ['DRIVERS_LICENSE', 'VEHICLE_INSURANCE', 'VEHICLE_REGISTRATION'];
function isVerified(documents: { type: string; status: string }[]): boolean {
  return REQUIRED_TYPES.every(t => documents.some(d => d.type === t && d.status === 'APPROVED'));
}
