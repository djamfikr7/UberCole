# UberChops — Knowledge Base

> **Obsidian-friendly wiki for the UberChops four-sided food-delivery platform.**
> This folder is the single source of truth for **what to build, why, and how**.
> Code lives in [`apps/`](../apps), [`services/`](../services), [`packages/`](../packages).
> The full design reference is in [`../screens/UberChops.jpeg`](../screens/UberChops.jpeg).

---

## 🗺 Map of Content

### 🚦 Start here
- [[requirements]] — functional + non-functional + the **BARIDI Mob Cash-on-Delivery** requirement
- [[golden-path]] — the 16-step e2e acceptance test (and how COD slots in)
- [[reference/conventions]] — money, IDs, errors, naming
- [[reference/free-tools]] — the local-first free stack (no credit card needed)
- [[reference/glossary]] — terms used across the wiki

### 📐 Architecture & spec
- [[specs/architecture]] — monorepo, tiered adapters, why each local choice
- [[specs/data-model]] — Prisma schema, enums, state machines
- [[specs/api]] — every REST endpoint, request/response shapes
- [[specs/realtime]] — WebSocket events, rooms, payload schemas
- [[specs/auth]] — JWT, refresh, role gating
- [[specs/payments]] — adapter interface + **BARIDI Mob / COD adapter** (Algeria)
- [[specs/adapters]] — tier-flip pattern, swap checklist
- [[specs/design-system]] — palette, spacing, typography, components

### 📱 Screens (front-end implementation guides)
- [[screens/customer/index]] — Customer app (10 screens)
- [[screens/vendor/index]] — Vendor app (5 screens)
- [[screens/rider/index]] — Rider app (4 screens)
- [[screens/admin/index]] — Admin web (6 screens)

### 🔌 Adapters (local ↔ cloud)
- [[adapters/auth]] — local-jwt ↔ clerk
- [[adapters/maps]] — OSM (Nominatim + OSRM) ↔ Google
- [[adapters/payments]] — fake ↔ stripe ↔ **baridi-mob (COD)**
- [[adapters/storage]] — local disk ↔ S3 / R2
- [[adapters/realtime]] — Socket.IO ↔ Ably
- [[adapters/email]] — Mailpit ↔ Resend

### 🛠 Phased delivery (parallel-agent plan)
- [[phases/0-skeleton]] — ✅ done (Phase 0 acceptance met)
- [[phases/1-auth-data-readonly]] — sign-up, login, restaurant list
- [[phases/2-customer-order-flow]] — cart → checkout → COD/pay → tracking
- [[phases/3-vendor-rider-realtime]] — vendor accept/reject + rider dispatch + WS
- [[phases/4-admin-observability]] — admin web + `/metrics`
- [[phases/5-cloud-promotion]] — promote one adapter at a time

---

## 🧭 How agents navigate this wiki

```
1. Read /wiki/index.md                  ← you are here
2. Read /wiki/requirements.md           ← what the product must do
3. Read /wiki/specs/architecture.md     ← how it is shaped
4. Open the relevant /wiki/specs/*.md   ← API, data, auth, payments
5. Open /wiki/screens/<app>/*.md        ← per-screen implementation guide
6. Open /wiki/phases/<n>-*.md           ← what to do this phase
7. Run the /wiki/golden-path.md test    ← acceptance
8. Edit code under /apps, /services, /packages
9. Update the wiki (this folder)        ← the contract
```

The wiki is **the contract between parallel agents**. New files in code = new pages
(or new sections) in the wiki. Stale wiki = blocked PR.

---

## 🔁 Cross-links (graph hot-spots)

Most-linked notes (high-signal nodes in the graph):

- `[[requirements]]` — anchors every functional requirement
- `[[specs/api]]` — every route, every screen fetches from it
- `[[specs/payments]]` — single source of truth for how money moves
- `[[adapters/payments]]` — the **BARIDI Mob** path lives here
- `[[screens/customer/08-checkout]]` — COD vs online-pay selection
- `[[phases/2-customer-order-flow]]` — first phase the COD flow lands

Open this folder as an Obsidian vault (or any markdown viewer that resolves
`[[wikilinks]]`) to navigate by graph.