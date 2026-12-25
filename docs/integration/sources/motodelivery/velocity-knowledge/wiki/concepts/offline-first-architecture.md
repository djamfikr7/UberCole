---
tags: [offline, mobile, encryption, sync]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Offline-First Architecture

Mobile apps designed to function without internet connectivity, syncing when online. Critical for emerging markets with unreliable networks.

## Components

### Encrypted Local DB
- **SQLCipher** (AES-256-CBC, 256K PBKDF2 iterations) with key stored in platform keystore
- Field-level encryption for PII and financial data
- Searchable fields (status, IDs) kept plaintext for query performance

### Offline-First Sync
- **Vector clocks** for conflict detection
- Custom conflict resolvers: order status rules, higher COD amount wins for fraud
- Adaptive sync based on network quality (WiFi vs cellular)

### Cloud Backup
- Client-side encrypted backups to iCloud/Google Drive
- Server-side: WAL streaming, encrypted pg_dump to S3 Glacier, Restic incremental backups

### Current Status
- NOT implemented in [[Customer App]] or [[Deliverer App]] (both use unencrypted shared_preferences for tokens)
- [[Merchant App]] has flutter_secure_storage for token storage
- No SQLCipher or offline sync in any Flutter app
