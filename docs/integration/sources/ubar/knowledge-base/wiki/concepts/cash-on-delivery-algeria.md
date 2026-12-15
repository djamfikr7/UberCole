---
tags: [concept, payment, cod, algeria, cib, edahabia, fr-dz]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Cash on Delivery in Algeria

Cash on Delivery (COD) — French *Paiement à la livraison* (PAL) — is the default online payment method for Algerian consumers and the **only** payment method supported in Ubar v1.0.

See also: [[Ubar]] §1.3, [[SPECIFICATION]] §1.3 and §2.2 (NG-01), ADR-002 in [[Decisions]], [[Bilingual UI]] for `fr-DZ` formatting.

## Why COD is the default

Three structural facts make card-based online checkout a poor fit for the Algerian market:

1. **Low card penetration.** CIB (*Carte Interbancaire*, issued by Algerian banks) and EDAHABIA (Algérie Poste's debit card) exist, but adoption is concentrated in salaried urban users. The majority of consumers are unbanked or underbanked. Online card acceptance at most merchants is uneven — many smaller banks' cards fail on international gateways.
2. **Trust deficit.** Consumers are wary of entering card details on small, unfamiliar online shops. COD shifts the trust boundary to the courier: the customer sees the goods, then pays.
3. **Market norm.** COD is the dominant payment method for online transactions in Algeria. Even where cards exist, customers often prefer COD. A checkout flow that requires a card loses the customer.

Ubar is built around COD by design, not by omission.

## CIB / EDAHABIA in v1.0

We do **not** integrate CIB or EDAHABIA online payments in v1.0. See ADR-002 in [[Decisions]].

Rationale:

- SATIM (the local card switch) requires a merchant account and a PCI-DSS-adjacent integration. The cost and time of onboarding are not justified at v1.0 scale (500 orders/day, NFR-11).
- The target user ([[Ubar]] §1.2, Chahinez persona) **has** a CIB card but "rarely uses it online; trusts COD more" ([[SPECIFICATION]] §3.1).
- COD requires no PCI surface area at all on Ubar (NFR-04).

A v1.1+ could add optional online payment via SATIM if the data justifies it. The schema already has `orders.payment_method` to make that addition non-breaking.

## The *Paiement à la livraison* flow

```mermaid
sequenceDiagram
    participant Customer
    participant MobileApp as Mobile app
    participant Supabase
    participant Admin as Admin dashboard
    participant Courier

    Customer->>MobileApp: Add to cart, checkout
    MobileApp->>Supabase: Edge Function place_order
    Supabase->>Supabase: Validate stock, decrement atomically
    Supabase-->>MobileApp: order_id (status=pending)
    Customer->>MobileApp: See "Commande confirmée"
    Admin->>Supabase: Realtime sees new order
    Admin->>Supabase: status: pending → confirmed
    Admin->>Courier: Hand off package (SMS / link, v1)
    Admin->>Supabase: status: confirmed → out_for_delivery
    Courier->>Customer: Deliver + collect DZD cash
    Admin->>Supabase: status: out_for_delivery → delivered + cod_amount + cod_collected_at
```

Every transition is recorded in `order_status_history`. The `delivered` transition writes `cod_amount` (the amount actually collected) and `cod_collected_at` (timestamp). If the courier cannot deliver and the admin cancels, `cancel_reason` is recorded and stock is restored.

## No PCI scope

Because Ubar never touches card data:

- No PCI-DSS obligations apply.
- The checkout screen contains no card form, no CVV field, no card-number field.
- The `orders` table contains no `card_last4`, no `payment_intent_id`, no Stripe (or any PSP) reference.
- The mobile app needs no PCI-compliant SDK. (Compare [[youtube-tutorial-yumya]] which integrates Stripe via `4242…` test cards in dev and Stripe Elements in prod.)

This is a deliberate NFR (NFR-04 in [[SPECIFICATION]]) and a deliberate ADR (ADR-002).

## Operational consequences

- **Cash reconciliation is part of the admin workflow.** Admins see a queue of `out_for_delivery` orders and confirm `delivered` only when cash is in hand. FR-ADM-O-005 ("Mark COD collected") is P0.
- **Failed deliveries are real.** If a customer refuses the package, the admin cancels, stock is restored, and `cancel_reason='customer_refused'`. NFR-13 grants the customer the right to cancel while `pending`; failed delivery is a separate, post-`out_for_delivery` flow.
- **Fraud risk shifts to the courier stage.** Ubar accepts the residual risk of fake addresses / unreachable customers as a cost of doing business in the COD market. Open question OQ-01 in [[SPECIFICATION]] asks whether a courier partner (ZR Express, Maystro, Yalidine) can absorb that risk in v1.1.

## UI copy

The checkout screen displays the single payment option as **"Paiement à la livraison"** in French and **"الدفع عند الاستلام"** in Arabic. The order confirmation shows the total in DZD as `1 200 DA`. No mention of cards, no mention of "online payment". See [[Bilingual UI]].

## Related

- [[Ubar]] — product that uses COD exclusively.
- [[youtube-tutorial-yumya]] — the source tutorial that integrated Stripe; Ubar replaces that with COD.
- [[Order State Machine]] — the lifecycle a COD order goes through.
- [[Decisions]] — ADR-002 (COD only in v1.0).
- [[SPECIFICATION]] §1.3, §2.2, §4.4, NFR-04.
