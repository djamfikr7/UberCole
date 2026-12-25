# Adapters

> **One folder per external concern. Two implementations per folder: local
> (free, default) + cloud (paid, Phase 5 promotion). One env var flip.**

| Concern | Local | Cloud | Doc |
|---|---|---|---|
| Auth | Local JWT (bcrypt + jsonwebtoken) | Clerk | [[auth]] |
| Maps | OSM (Nominatim + OSRM) | Google Maps Platform | [[maps]] |
| Payments | **BARIDI Mob (COD)** + fake | Stripe | [[payments]] |
| Storage | Local disk | S3 / Cloudflare R2 | [[storage]] |
| Real-time | Socket.IO in-process | Ably | [[realtime]] |
| Email | Mailpit | Resend | [[email]] |

## The pattern

See [[../specs/adapters]] for the full pattern + promotion checklist.

## Promotion order (Phase 5)

See [[../phases/5-cloud-promotion]] for the recommended order + per-adapter
notes.