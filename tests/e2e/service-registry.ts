/**
 * UberCole — Service Registry (Discovery Map)
 * ============================================
 * Data-driven registry of EVERY deployed service in the ecosystem, covering
 * both scaling dimensions:
 *
 *   HORIZONTAL — platform layer: infrastructure, app servers, workers, realtime,
 *                queues, and the staging tier. Scaled by adding more instances.
 *   VERTICAL   — feature domains: each business vertical maps to backend route
 *                groups, service modules, feature flags, and E2E coverage refs.
 *
 * This registry drives the rebuilt "Run All Tests" orchestrator: the audit
 * engine probes every service below, the coverage validator checks that each
 * vertical is exercised by at least one automated test, and the live preview
 * renders the map.
 *
 * Coverage ref format: "<suite>:<section>" where suite ∈ {unit, all-in-one,
 * run-e2e, playwright, gap}. `gap:<id>` = covered only by the gap-completion
 * suite (tests/e2e/coverage-gap.ts). `probe` = validated by route contract probe.
 */

export type Dimension = 'HORIZONTAL' | 'VERTICAL';
export type ServiceLayer = 'app' | 'infra' | 'worker' | 'realtime' | 'queue' | 'feature';
export type HealthKind = 'http' | 'tcp' | 'redis-ping';

export interface HealthProbe {
  kind: HealthKind;
  /** http: full URL incl. scheme+port+path */
  url?: string;
  /** http: path appended to the default API base when `url` is omitted */
  urlPath?: string;
  /** tcp: port to connect */
  port?: number;
  method?: 'GET' | 'POST';
  /** allowed status prefixes (default: 2xx/3xx) */
  okPrefix?: string[];
  /** public=false → probe expects 401 when unauthenticated (proves route exists + auth guard) */
  expectUnauthorized?: boolean;
  /** per-probe timeout in ms (default 4000) */
  timeoutMs?: number;
}

export interface Service {
  id: string;
  name: string;
  group: string;
  dimension: Dimension;
  layer: ServiceLayer;
  description: string;
  probes: HealthProbe[];
  coverage: string[];
  featureFlags?: string[];
  endpoints?: string[];
}

export const HORIZONTAL_SERVICES: Service[] = [
  {
    id: 'pg', name: 'PostgreSQL (PostGIS)', group: 'Infrastructure', dimension: 'HORIZONTAL', layer: 'infra',
    description: 'Primary datastore — PostGIS 16, geospatial indexes for matching/zones.',
    probes: [{ kind: 'tcp', port: 5432 }], coverage: ['unit:*', 'all-in-one:*', 'run-e2e:*', 'playwright:*'],
  },
  {
    id: 'redis', name: 'Redis', group: 'Infrastructure', dimension: 'HORIZONTAL', layer: 'infra',
    description: 'Cache + BullMQ queues + driver GEO index + feature flags + idempotency.',
    probes: [{ kind: 'redis-ping', port: 6379 }], coverage: ['all-in-one:S6', 'run-e2e:S1'],
  },
  {
    id: 'minio', name: 'MinIO (S3)', group: 'Infrastructure', dimension: 'HORIZONTAL', layer: 'infra',
    description: 'Object storage for docs/recordings — OPTIONAL, fail-open (not running locally).',
    probes: [{ kind: 'http', url: 'http://localhost:9000/minio/health/live', okPrefix: ['2'] }],
    coverage: ['probe'], endpoints: ['/minio/health/live'],
  },
  {
    id: 'osrm', name: 'OSRM Router', group: 'Infrastructure', dimension: 'HORIZONTAL', layer: 'infra',
    description: 'Routing engine — OPTIONAL, backend falls back to haversine (scripts/prepare-osrm.sh).',
    probes: [{ kind: 'http', url: 'http://localhost:5000/route', okPrefix: ['4', '5'] }],
    coverage: ['gap:maps'], endpoints: ['/route'],
  },
  {
    id: 'valhalla', name: 'Valhalla Router', group: 'Infrastructure', dimension: 'HORIZONTAL', layer: 'infra',
    description: 'ETA/route alternative — OPTIONAL, not provisioned locally.',
    probes: [{ kind: 'http', url: 'http://localhost:8002/status', okPrefix: ['2', '4', '5'] }],
    coverage: ['probe'],
  },
  {
    id: 'photon', name: 'Photon Geocoder', group: 'Infrastructure', dimension: 'HORIZONTAL', layer: 'infra',
    description: 'Geocoding/search — OPTIONAL, backend falls back gracefully.',
    probes: [{ kind: 'http', url: 'http://localhost:2322/api', okPrefix: ['2', '4', '5'] }],
    coverage: ['gap:maps'],
  },
  {
    id: 'backend-api', name: 'Backend API (Fastify)', group: 'App Servers', dimension: 'HORIZONTAL', layer: 'app',
    description: 'REST API :3001 — 33 route plugins, /docs Swagger, JWT auth, rate limiting.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/health/live', okPrefix: ['2'] }],
    coverage: ['all-in-one:*', 'run-e2e:*', 'playwright:*'], endpoints: ['/health/live', '/health/ready', '/docs'],
  },
  {
    id: 'socket-io', name: 'Socket.IO Realtime', group: 'App Servers', dimension: 'HORIZONTAL', layer: 'realtime',
    description: 'Realtime server :3002 — driver location, trip offers, chat, notifications, negotiation events.',
    probes: [{ kind: 'tcp', port: 3002 }],
    coverage: ['all-in-one:A/G', 'run-e2e:S1', 'playwright:*'],
    endpoints: ['driver:location', 'driver:status', 'trip:offer', 'message:send', 'negotiation:offer'],
  },
  {
    id: 'admin-web', name: 'Admin Web (Next.js)', group: 'App Servers', dimension: 'HORIZONTAL', layer: 'app',
    description: 'Internal ops dashboard :4000 — users/trips/drivers/analytics/settlements/quests.',
    probes: [{ kind: 'http', url: 'http://localhost:4000/', okPrefix: ['2', '3'] }],
    coverage: ['run-e2e:S3', 'all-in-one:C/E/F/H/I/J'],
  },
  {
    id: 'dispatcher-web', name: 'Dispatcher Web (Next.js)', group: 'App Servers', dimension: 'HORIZONTAL', layer: 'app',
    description: 'Dispatch console :3010 — map, live trips, alerts, manual assign.',
    probes: [{ kind: 'http', url: 'http://localhost:3010/', okPrefix: ['2', '3'] }],
    coverage: ['all-in-one:A/C'],
  },
  {
    id: 'rider-mobile', name: 'Rider Mobile (Expo)', group: 'App Servers', dimension: 'HORIZONTAL', layer: 'app',
    description: 'Rider app UI — simulated in browser at :9474 (rider panel) + API flows.',
    probes: [{ kind: 'http', url: 'http://localhost:9474/', okPrefix: ['2'] }],
    coverage: ['playwright:*', 'run-e2e:S1', 'all-in-one:A-D'],
  },
  {
    id: 'driver-mobile', name: 'Driver Mobile (Expo)', group: 'App Servers', dimension: 'HORIZONTAL', layer: 'app',
    description: 'Driver app UI — simulated in browser at :9474 (driver panel) + API flows.',
    probes: [{ kind: 'http', url: 'http://localhost:9474/', okPrefix: ['2'] }],
    coverage: ['playwright:*', 'run-e2e:S1', 'all-in-one:A'],
  },
  {
    id: 'merchant-mobile', name: 'Merchant Mobile (Expo)', group: 'App Servers', dimension: 'HORIZONTAL', layer: 'app',
    description: 'Merchant app — verified via merchant-role API flows (no local web UI).',
    probes: [{ kind: 'http', url: 'http://localhost:3001/health/live', okPrefix: ['2'] }],
    coverage: ['all-in-one:D/E'],
  },
  {
    id: 'matching-worker', name: 'Matching Worker (BullMQ)', group: 'Workers', dimension: 'HORIZONTAL', layer: 'worker',
    description: 'find-driver job — progressive GEO radius (5/10/20km), 30s offer windows, max 5 attempts.',
    probes: [{ kind: 'tcp', port: 3002 }], coverage: ['run-e2e:S1', 'all-in-one:A'],
  },
  {
    id: 'negotiation-worker', name: 'Negotiation Worker (BullMQ)', group: 'Workers', dimension: 'HORIZONTAL', layer: 'worker',
    description: 'fanout + expire jobs — broadcasts offers to nearby drivers, 60s TTL, realtime bridge.',
    probes: [{ kind: 'tcp', port: 3002 }], coverage: ['all-in-one:A'],
  },
  {
    id: 'sharedrides-worker', name: 'SharedRides Worker (BullMQ)', group: 'Workers', dimension: 'HORIZONTAL', layer: 'worker',
    description: '5-min tick — materializes departures, threshold checks, stale cleanup.',
    probes: [{ kind: 'tcp', port: 3002 }], coverage: ['all-in-one:A'],
  },
  {
    id: 'stg-backend', name: 'Staging Backend (Docker)', group: 'Staging Tier', dimension: 'HORIZONTAL', layer: 'app',
    description: 'Dockerized backend :3005/:3006 (ubercole-stg-*) — separate deployment.',
    probes: [{ kind: 'http', url: 'http://localhost:3005/health/live', okPrefix: ['2'] }], coverage: ['probe'],
  },
  {
    id: 'stg-admin-web', name: 'Staging Admin Web', group: 'Staging Tier', dimension: 'HORIZONTAL', layer: 'app',
    description: 'Dockerized admin-web :4001.', probes: [{ kind: 'http', url: 'http://localhost:4001/', okPrefix: ['2', '3'] }], coverage: ['probe'],
  },
  {
    id: 'stg-dispatcher-web', name: 'Staging Dispatcher Web', group: 'Staging Tier', dimension: 'HORIZONTAL', layer: 'app',
    description: 'Dockerized dispatcher-web :3011.', probes: [{ kind: 'http', url: 'http://localhost:3011/', okPrefix: ['2', '3'] }], coverage: ['probe'],
  },
];

export const VERTICAL_SERVICES: Service[] = [
  {
    id: 'auth', name: 'Auth & Security', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Register/login/refresh-rotation/logout/me, forgot+reset password, referral apply, suspended-account blocking.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/auth/me', method: 'GET', expectUnauthorized: true }],
    coverage: ['unit:auth.routes', 'run-e2e:S6', 'all-in-one:B', 'gap:auth-password'],
    endpoints: ['POST /auth/register', 'POST /auth/login', 'POST /auth/refresh', 'POST /auth/forgot-password', 'POST /auth/reset-password'],
  },
  {
    id: 'users', name: 'Users & Saved Places', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Profile CRUD, change-password, saved places.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/users/me', method: 'GET', expectUnauthorized: true }],
    coverage: ['gap:users'], endpoints: ['GET/PATCH /users/me', 'POST /users/me/saved-places'],
  },
  {
    id: 'drivers', name: 'Driver Tools', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Status, vehicles, documents, earnings, performance, pending cash, suspension, availability schedule, emergency SOS.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/drivers/me', method: 'GET', expectUnauthorized: true }],
    coverage: ['run-e2e:S4', 'all-in-one:A', 'gap:drivers'],
    endpoints: ['PATCH /drivers/me', 'POST /drivers-ext/schedule', 'GET /drivers/me/earnings'],
  },
  {
    id: 'rides', name: 'Rides & Matching', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Trip lifecycle (MATCHING→MATCHED→IN_PROGRESS→COMPLETED/CANCELLED), surge demand, matching worker.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/trips', method: 'GET', expectUnauthorized: true }],
    coverage: ['run-e2e:S1', 'all-in-one:A', 'playwright:*'],
    endpoints: ['POST /trips', 'POST /trips/:id/accept', 'POST /trips/:id/cancel', 'POST /trips/:id/complete'],
  },
  {
    id: 'pricing', name: 'Pricing & Surge', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Fare engine (base+distance+time+booking+night×surge), rules CRUD, surge zones, negotiation floor.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/pricing/estimate', method: 'POST', expectUnauthorized: true }],
    coverage: ['unit:pricing.service', 'all-in-one:A', 'run-e2e:S5'],
    featureFlags: ['surge_pricing'], endpoints: ['POST /pricing/estimate', 'GET /pricing/surge-zones'],
  },
  {
    id: 'promotions', name: 'Promotions & Referrals', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Promo validate/lock/redeem (PERCENTAGE/FIXED/FREE_RIDE), admin CRUD, referral codes.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/promotions', method: 'GET', expectUnauthorized: true }],
    coverage: ['gap:promotions'], endpoints: ['POST /promotions/validate', 'POST /auth/apply-referral'],
  },
  {
    id: 'payments', name: 'Payments & Wallet', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'COD charging, driver confirm (75/25 split), refunds, wallet topup requests, withdrawals, ledger.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/wallet', method: 'GET', expectUnauthorized: true }],
    coverage: ['unit:payments.service', 'unit:wallet-business-rules', 'run-e2e:S1', 'all-in-one:A', 'gap:payments'],
    endpoints: ['POST /payments/:tripId/confirm', 'POST /wallet/topup', 'POST /wallet/withdraw'],
  },
  {
    id: 'ratings', name: 'Ratings & Suspension', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Trip ratings, aggregate profiles, automated driver suspension (rating/cancel/complaint thresholds).',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/ratings/me', method: 'GET', expectUnauthorized: true }],
    coverage: ['unit:driver-suspension.service', 'run-e2e:S1', 'all-in-one:A'],
  },
  {
    id: 'notifications', name: 'Notifications & Push', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'In-app + FCM/SMS/email fan-out, device tokens, channel prefs, admin broadcast → delivery trail.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/notifications', method: 'GET', expectUnauthorized: true }],
    coverage: ['unit:notification.service', 'all-in-one:F', 'gap:notifications'],
    endpoints: ['POST /notifications/device-token', 'PUT /notifications/preferences', 'POST /admin/notifications/broadcast'],
  },
  {
    id: 'dispatcher', name: 'Dispatcher & Dispatch Ops', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Available drivers (GEO), manual assign/reassign, metrics, alerts, reports, zones, override cancel.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/dispatcher/available-drivers', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:A/C', 'gap:dispatcher'],
    endpoints: ['GET /dispatcher/available-drivers', 'POST /dispatcher/assign', 'GET /dispatch/metrics'],
  },
  {
    id: 'verification', name: 'Verification & Documents', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Driver document upload, admin queue, approve/reject/revoke, status API.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/verification/my-documents', method: 'GET', expectUnauthorized: true }],
    coverage: ['gap:verification'], endpoints: ['POST /verification/upload', 'POST /verification/:id/approve'],
  },
  {
    id: 'messaging', name: 'Messaging & Chat Bridge', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Trip conversations, REST→socket bridge (message:new), unread counts.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/messages/unread', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:G'], endpoints: ['POST /messages/conversation/:tripId/send', 'GET /messages/unread'],
  },
  {
    id: 'support', name: 'Support Tickets', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Ticket lifecycle (create/reply/resolve/close), admin escalation, internal notes.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/support/tickets', method: 'GET', expectUnauthorized: true }],
    coverage: ['gap:support'], endpoints: ['POST /support/tickets', 'POST /support/tickets/:id/reply'],
  },
  {
    id: 'cities', name: 'Cities', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Active city catalog + admin CRUD.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/cities', method: 'GET' }],
    coverage: ['all-in-one:A'], endpoints: ['GET /cities', 'POST /admin/cities'],
  },
  {
    id: 'negotiation', name: 'Fare Negotiation', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'inDrive-style bargaining: offers, counter, accept→MATCHED trip, floor guidance.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/negotiation/floor', method: 'GET', expectUnauthorized: true }],
    coverage: ['unit:negotiation.service', 'all-in-one:A'],
    featureFlags: ['negotiable_pricing'], endpoints: ['POST /negotiation/offers', 'POST /negotiation/offers/:id/counter'],
  },
  {
    id: 'shared-rides', name: 'Shared Rides', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Routes/stops, templates, departures, atomic seat booking, cash confirm, materialization worker.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/shared-routes/search', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:A'],
    featureFlags: ['shared_rides'], endpoints: ['POST /shared-routes', 'POST /shared-rides/departures/:id/bookings'],
  },
  {
    id: 'courier', name: 'Courier Delivery', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Parcel COD deliveries, assign race guard, pickup/deliver, settlement trigger.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/deliveries', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:A/E'],
    featureFlags: ['courier_delivery'], endpoints: ['POST /deliveries', 'POST /deliveries/:id/deliver'],
  },
  {
    id: 'food', name: 'Food & Grocery', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Merchant marketplace, menu/items, slots, orders→COD delivery, unified orders hub.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/merchants', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:A/D'],
    featureFlags: ['food_delivery'], endpoints: ['POST /merchants', 'POST /merchants/:id/orders'],
  },
  {
    id: 'merchant', name: 'Merchant Self-Service', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Merchant onboarding, item/availability toggles, inbox, stats, settlements, payouts.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/merchants/me', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:D/E'],
    endpoints: ['POST /merchants', 'GET /merchants/me/stats', 'POST /payouts'],
  },
  {
    id: 'roadside', name: 'Roadside Services', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Vehicle services catalog, jobs (assign race guard), providers registration.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/services/catalog', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:A'],
    featureFlags: ['vehicle_services'], endpoints: ['POST /services/jobs', 'POST /services/providers/register'],
  },
  {
    id: 'fleet', name: 'Fleet Sharing', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Dockless vehicles, parking-zone enforcement, atomic unlock race, per-minute billing.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/fleet/vehicles/nearby', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:A/I'],
    featureFlags: ['fleet_sharing'], endpoints: ['POST /fleet/vehicles/:id/unlock', 'POST /fleet/rides/:id/end'],
  },
  {
    id: 'comms', name: 'Communications (Calls/SOS/Assist)', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'In-trip calls + recording, rule-based AI chat assist (AR/EN/FR), SOS events + admin ack.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/sos/me', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:A/C/K'], endpoints: ['POST /calls', 'POST /chat/assist', 'POST /sos'],
  },
  {
    id: 'loyalty', name: 'Loyalty Tiers', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Tier computation + benefits (fee reduction/cashback/max distance/payout bonus), heatmap, admin tiers.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/loyalty/me', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:C'], endpoints: ['GET /loyalty/me', 'GET /maps/heatmap'],
  },
  {
    id: 'settlement', name: 'Settlement Engine', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Merchant/courier wallet splits, COD owed-to-sender, payout lifecycle, admin overview.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/payouts/me', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:E'], endpoints: ['POST /payouts', 'POST /admin/payouts/:id/confirm'],
  },
  {
    id: 'analytics', name: 'Analytics Ingestion', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Client batch ingest, server-side hooks, admin event list + filters.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/analytics/events', method: 'POST', expectUnauthorized: true }],
    coverage: ['all-in-one:H'], endpoints: ['POST /analytics/events', 'GET /admin/analytics/events'],
  },
  {
    id: 'quests', name: 'Driver Quests', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Gamification: quest CRUD, lazy enrollment, trip-driven progress, one-time bonus claim.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/quests/me', method: 'GET', expectUnauthorized: true }],
    coverage: ['all-in-one:J'], endpoints: ['POST /admin/quests', 'POST /quests/:id/claim'],
  },
  {
    id: 'admin-platform', name: 'Admin Platform', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Users/trips/drivers management, stats+analytics KPIs, audit log, settings, feature flags, surge zones, broadcast.',
    probes: [{ kind: 'http', url: 'http://localhost:3001/api/v1/admin/stats', method: 'GET', expectUnauthorized: true }],
    coverage: ['run-e2e:S3', 'all-in-one:C/E/F/H/I/J', 'gap:admin'],
    endpoints: ['GET /admin/stats', 'GET /admin/audit-log', 'PUT /admin-ext/feature-flags/:flag'],
  },
  {
    id: 'maps', name: 'Maps (Geocode/Route/Heatmap)', group: 'Vertical', dimension: 'VERTICAL', layer: 'feature',
    description: 'Photon geocoding + OSRM routing with haversine fallback; heatmap GeoJSON; OpenFreeMap frontend styles.',
    probes: [
      // Geocode fails slow (~5s) when Photon is down before the haversine/city
      // fallback responds — allow an 8s window so the healthy fallback registers.
      { kind: 'http', url: 'http://localhost:3001/api/v1/maps/geocode?q=Algiers', method: 'GET', timeoutMs: 8000 },
      { kind: 'http', url: 'http://localhost:3001/api/v1/maps/route', method: 'POST', timeoutMs: 8000 },
    ],
    coverage: ['gap:maps', 'all-in-one:C(heatmap)'], endpoints: ['GET /maps/geocode', 'POST /maps/route', 'GET /maps/heatmap'],
  },
];

export const ALL_SERVICES: Service[] = [...HORIZONTAL_SERVICES, ...VERTICAL_SERVICES];

export const DIMENSION_SUMMARY = {
  HORIZONTAL: {
    label: 'Horizontal (platform / scale-out)',
    services: HORIZONTAL_SERVICES.map((s) => s.id),
  },
  VERTICAL: {
    label: 'Vertical (feature domains / scale-up)',
    services: VERTICAL_SERVICES.map((s) => s.id),
  },
};

/** Every known E2E/unit suite name (for coverage ref validation). */
export const KNOWN_SUITES = ['unit', 'all-in-one', 'run-e2e', 'playwright', 'gap', 'probe'];
