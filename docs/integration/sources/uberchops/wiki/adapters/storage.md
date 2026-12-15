# Storage adapter

> **Local disk** by default (Phase 1). **S3 / Cloudflare R2** as the cloud
> promotion. Same `StorageService` interface.

## 0. Files

```
packages/adapters/storage/
├── interface.ts
├── local.ts            ← services/api/storage/ + /storage/<key> static
├── s3.ts               ← AWS SDK v3 (Phase 5)
└── index.ts
```

## 1. Interface

```ts
export interface StorageService {
  put(input: { key: string; body: Buffer; contentType: string }): Promise<{ url: string }>;
  get(key: string): Promise<{ body: Buffer; contentType: string }>;
  delete(key: string): Promise<void>;
  signedUrl(key: string, expiresInSec: number): Promise<string>;
}
```

## 2. Local impl (`local.ts`)

- Writes to `services/api/storage/<scope>/<key>` where `<scope>` is
  `restaurants/<id>` or `dishes/<id>`.
- Serves at `GET /storage/<key>` via a Fastify static plugin (`@fastify/static`).
- Signed URL = the public URL (no signing in local — trust the API origin).

## 3. Cloud impl (`s3.ts`, Phase 5)

- Uses `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`.
- Bucket layout mirrors the local key layout.
- Signed URL via `getSignedUrl(s3Client, new GetObjectCommand(...), { expiresIn })`.

## 4. Env vars

```bash
STORAGE_TIER=local
STORAGE_LOCAL_PATH=./services/api/storage
PUBLIC_STORAGE_URL=http://localhost:3000/storage

# Cloud:
# STORAGE_TIER=s3
# S3_BUCKET=uberchops-uploads
# S3_REGION=eu-west-3
# AWS_ACCESS_KEY_ID=…
# AWS_SECRET_ACCESS_KEY=…
```

## 5. What this enables

- [[../specs/api#8-uploads]] — `POST /uploads`.
- Vendor restaurant + dish images ([[../screens/vendor/02-create-restaurant]], [[../screens/vendor/04-add-dish]]).
- Customer-facing restaurant + dish images ([[../screens/customer/05-home]], [[../screens/customer/06-restaurant-detail]]).