---
title: "Personas"
tags:
  - product
  - personas
  - user-research
  - ubar
created: 2026-06-21
type: brief
---

# 👥 Personas — UBAR

UBAR serves two sharply different audiences. Every design decision in this vault optimizes for *one* of them. The two personas are deliberately drawn from the YouTube demo (Ada = rider, Tunde = driver) so the spec stays grounded in the build you just watched.

---

## 🚶‍♀️ Persona 1 — Ada, The Rider

> *"I want a car in under 5 minutes, or I'm taking a keke."*

| Attribute | Detail |
|---|---|
| **Name** | Ada Lovelace (fictional stand-in) |
| **Age** | 28 |
| **Location** | Lagos, Nigeria (per demo) |
| **Occupation** | Marketing manager, hybrid work |
| **Device** | iPhone 14, iOS 17 |
| **Tech literacy** | High; uses 8+ apps/day |
| **Monthly rides** | 22 |
| **AOV (Average Order Value)** | ₦5,000 |

### Jobs-to-be-done (JTBD)

1. **Functional:** Get from A → B cheaply and predictably.
2. **Emotional:** Don't feel anxious about whether the car will show up.
3. **Social:** Look like I have my life together in front of the people I'm meeting.

### Pain points today
- Surge pricing feels arbitrary and unfair.
- Drivers cancel too often after I've been matched.
- Hard to know which tier is actually faster.

### Success criteria for UBAR
- App opens to my location in < 1 s.
- "Where to?" autocomplete returns ≥ 5 results in < 600 ms.
- I see a price *before* I commit.
- The driver I matched with actually arrives.

### Triggers
- Late for a meeting.
- Rain starts.
- Battery dies on public transport.

---

## 🚖 Persona 2 — Tunde, The Driver

> *"Every minute I'm idle is money I could've made."*

| Attribute | Detail |
|---|---|
| **Name** | Tunde Adebayo (fictional stand-in) |
| **Age** | 34 |
| **Location** | Lagos, Nigeria |
| **Occupation** | Full-time ride-share driver (3 yrs) |
| **Device** | Android 13, mid-range (Tecno/Infinix) |
| **Tech literacy** | Medium |
| **Weekly hours online** | 50 |
| **Weekly earnings target** | ₦120,000 |

### Jobs-to-be-done

1. **Functional:** Maximize paid hours per day.
2. **Emotional:** Feel in control — not at the mercy of the dispatch algorithm.
3. **Social:** Earn enough to send his kids to a good school.

### Pain points today
- Long idle stretches between rides.
- Cancellation penalties with no recourse.
- Surge zones don't reach him in real time.

### Success criteria for UBAR
- I see requests before my peers (sub-1 s push).
- Accept button is thumb-sized.
- I can navigate to the rider without leaving the app.

### Triggers
- Opens app after dropping a previous rider.
- Sees a high-demand zone on a friend's app.

---

## 🧬 Persona Trade-offs

The two personas are **in tension**:

| Rider wants | Driver wants |
|---|---|
| Cheapest fare | Highest per-km rate |
| Longest wait if it means lower price | Fastest accept |
| Full transparency on ETA | Privacy from riders when offline |

**Product resolution:** A real-time marketplace dynamic — pricing adjusts so that *supply* (drivers online) meets *demand* (rider requests) within an acceptable SLA. That's the job of the [[60-data/02-pricing-engine]].

---

## 🔗 Related

- [[01-vision-and-mission]]
- [[30-rider-app/02-rider-flows]]
- [[40-driver-app/02-driver-flows]]