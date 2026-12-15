---
title: Ratings
status: implemented
last_updated: 2026-12-14
parent_module: Ratings
---

# Ratings

Post-trip 1–5 star ratings with optional comments, recency-weighted profile averages (90-day half-life), and driver suspension evaluation.

---

## Overview

The Ratings module allows riders and drivers to rate each other after a completed trip. Ratings are 1–5 stars with an optional text comment. Each user can rate only once per trip. Rating submission triggers profile average recalculation and, for driver ratings, suspension threshold evaluation. It is owned by the Ratings team.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[Trips]]

## Requirements

- Functional: see [[../../FunctionalRequirements]]
- Non-functional: see [[../../NonFunctionalRequirements]]
- Performance: see [[../../PerformanceTargets]]

## Business Rules

Specific rules this module enforces:

- All entities validate input via Zod schemas
- Ratings are 1–5 stars (integer); submitted via `POST /trips/:id/rate`
- Each user can rate only once per trip (duplicate check before creation)
- Rating updates the receiver's `ratingAvg` via recalculation (not incremental). Since 2026-12-14 the stored value is the **recency-weighted** average (exponential 90-day half-life, `src/services/rating.service.ts`); aggregate endpoints also return the raw arithmetic `avgRating` for transparency
- Driver ratings trigger suspension evaluation (low rating average threshold)
- Rating records are immutable once created (no edit or delete)
- Trip must be in `COMPLETED` status to be rated
- The `riderRating` and `driverRating` fields on Trip are set for quick reference
- **Auto-navigation to rating prompt (2026-08-25):** Rider app automatically navigates from trip-tracking screen to trip-summary screen 2.5 seconds after trip completion. The trip-summary screen displays the rating prompt. This ensures riders are prompted to rate immediately after their trip ends, improving rating completion rates.

## Architecture

Pattern: Rating creation is handled in `trip.routes.ts` (`POST /trips/:id/rate`). Read-only aggregation is in `rating.routes.ts`.

```
src/
  routes/trip.routes.ts    # POST /trips/:id/rate (creation + avg update)
  routes/rating.routes.ts  # GET /ratings/user/:userId, GET /ratings/me
```

**Rider app flow (2026-08-25):**

```
trip-tracking.tsx (status === 'completed')
  ↓ wait 2.5s
  ↓ auto-navigate
trip-summary.tsx (displays receipt + rating prompt)
  ↓ user submits rating
POST /trips/:id/rate
```

## Database

Prisma models: `apps/backend/prisma/schema.prisma` — relevant model: `Rating`.

**Rating** — post-trip rating record. Fields: `tripId` (FK → Trip), `fromUserId` (FK → User), `toUserId` (FK → User), `score` (1–5 SmallInt), `comment` (optional string).

**Profile stats:** `DriverProfile.ratingAvg`, `RiderProfile.ratingAvg` — updated via aggregate on each new rating.

## API

REST endpoints (versioned `/api/v1/ratings/...`):

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/ratings/user/:userId | Bearer | Aggregate ratings for a user (average + recent 10) |
| GET | /api/v1/ratings/me | Bearer | Ratings received by current user with trip details |
| POST | /api/v1/trips/:id/rate | Bearer | Submit a 1–5 rating for a completed trip |

### POST /trips/:id/rate

**Body:**
```json
{
  "score": 4,
  "comment": "Great driver, very smooth ride"
}
```

**Response:** `{ rating, newAverage, ratingSummary }` — `newAverage` is the recency-weighted value now stored on the profile

**Flow:**
1. Verify trip is COMPLETED
2. Check user hasn't already rated this trip
3. Create Rating record
4. Set `riderRating` or `driverRating` on Trip
5. Recalculate receiver's `ratingAvg` from aggregate
6. If receiver is a driver, evaluate suspension thresholds

### GET /ratings/user/:userId

**Response:** `{ avgRating, weightedRating, totalRatings, halfLifeDays, recent: [...] }` (see `rating.routes.ts`; `totalRatings` is the true count, aggregates sample up to 500 most recent ratings)

### GET /ratings/me

Returns ratings received by the authenticated user, including trip details.

Errors follow [[../../APIStandards#error-format]].

## Error Cases

| Error | When | Recovery |
|-------|------|----------|
| `TRIP_NOT_COMPLETED` | Trip not in COMPLETED status | Wait for trip to end |
| `RATING_EXISTS` | User already rated this trip | No action needed |
| `FORBIDDEN` | User is not a trip participant | Show 403 |
| `VALIDATION_ERROR` | Score outside 1–5 or invalid type | Highlight fields |

## State Machine

Ratings are immutable once created — no state transitions.

## Sequence Diagrams

```mermaid
sequenceDiagram
    participant User
    participant API
    participant DB
    User->>API: POST /trips/:id/rate {score, comment}
    API->>DB: Check trip completed + no duplicate rating
    API->>DB: CREATE Rating
    API->>DB: Recalculate receiver ratingAvg
    API->>DB: Evaluate driver suspension (if driver rated)
    DB-->>API: Updated average
    API-->>User: { rating, newAverage }
```

## Testing

- Integration: ephemeral DB with Fastify inject
- Coverage threshold: ≥80% line coverage

## Known Risks

See [[../../RiskRegister]] — entity-specific risks documented inline.

| Risk | Mitigation |
|------|-----------|
| Rating manipulation (self-rating) | Only trip participants can rate; one rating per trip |
| Average calculation drift | Full aggregate recalculation on each new rating |

## Future Improvements

- V2: Text review moderation queue (see [[Reviews]])
- V2: Rating breakdown by category (cleanliness, driving, communication)
- V2: Driver response to rider ratings
- V2: Rating trend analysis for suspension decisions

## Related

- [[../../Architecture]]
- [[../../APIStandards]]
- [[Trips]]
- [[Drivers]]
- [[Reviews]]
