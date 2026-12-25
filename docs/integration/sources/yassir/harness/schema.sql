-- Yassir platform core schema (reconstructed)
-- PostgreSQL 15+ with PostGIS. Money is bigint minor units. IDs are ULIDs (text).
-- This is a normalized reconstruction for documentation and prototyping, not a production migration.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- ---------------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------------
CREATE TYPE user_status       AS ENUM ('active', 'suspended', 'deleted');
CREATE TYPE partner_status    AS ENUM ('draft', 'submitted', 'in_review', 'approved', 'rejected', 'suspended');
CREATE TYPE trip_state        AS ENUM ('requested','searching','assigned','driver_arriving','arrived',
                                       'in_progress','completed','cancelled','expired','failed');
CREATE TYPE order_state       AS ENUM ('placed','merchant_pending','accepted','preparing','ready',
                                       'courier_assigned','picked_up','delivered','cancelled','rejected',
                                       'failed','disputed');
CREATE TYPE delivery_state    AS ENUM ('offered','accepted','en_route_pickup','at_pickup','picked_up',
                                       'en_route_dropoff','delivered','failed_attempt','return_to_store');
CREATE TYPE payment_method    AS ENUM ('cash','wallet','card','agent','credit');
CREATE TYPE ledger_direction  AS ENUM ('debit','credit');
CREATE TYPE account_kind      AS ENUM ('user_wallet','driver_payable','merchant_payable','agent_float',
                                       'platform_revenue','psp_clearing','cash_clearing','rider_receivable',
                                       'credit_grant');
CREATE TYPE travel_state      AS ENUM ('search','offer_selected','payment_pending','supplier_pending',
                                       'ticketed','failed_refunded','manual_review','cancel_requested',
                                       'refund_pending','refunded','change_requested','reissued');

-- ---------------------------------------------------------------------------
-- Geography & market configuration
-- ---------------------------------------------------------------------------
CREATE TABLE markets (
  id                    text PRIMARY KEY,
  country_iso           char(2) NOT NULL,
  currency              char(3) NOT NULL,
  timezone              text NOT NULL,
  locales               text[] NOT NULL DEFAULT '{ar,fr,en}',
  payment_methods       payment_method[] NOT NULL,
  service_lines         text[] NOT NULL,
  commission_bps        integer NOT NULL CHECK (commission_bps BETWEEN 0 AND 5000),
  data_residency_region text NOT NULL,
  legal_entity          text NOT NULL,
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cities (
  id         text PRIMARY KEY,
  market_id  text NOT NULL REFERENCES markets(id),
  name       text NOT NULL,
  center     geography(Point,4326) NOT NULL
);

CREATE TABLE zones (
  id         text PRIMARY KEY,
  city_id    text NOT NULL REFERENCES cities(id),
  name       text NOT NULL,
  kind       text NOT NULL DEFAULT 'service',      -- service | surge | restricted
  geom       geography(Polygon,4326) NOT NULL,
  active     boolean NOT NULL DEFAULT true
);
CREATE INDEX zones_geom_gix ON zones USING GIST (geom);

-- ---------------------------------------------------------------------------
-- Identity & access
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id            text PRIMARY KEY,
  phone_e164    text NOT NULL UNIQUE,
  first_name    text,
  last_name     text,
  email         citext,
  locale        text NOT NULL DEFAULT 'ar',
  market_id     text NOT NULL REFERENCES markets(id),
  status        user_status NOT NULL DEFAULT 'active',
  kyc_tier      smallint NOT NULL DEFAULT 0,
  wallet_tier   smallint NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE devices (
  id             text PRIMARY KEY,
  user_id        text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform       text NOT NULL,                    -- android | ios | web
  attestation    text,                             -- play_integrity | app_attest | app_check
  app_id         text NOT NULL,                    -- rider | driver | courier | merchant | agent
  last_seen_at   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX devices_user_idx ON devices(user_id);

CREATE TABLE sessions (
  id              text PRIMARY KEY,
  user_id         text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id       text REFERENCES devices(id),
  refresh_hash    bytea NOT NULL,
  rotated_from    text REFERENCES sessions(id),
  user_agent      text,
  ip              inet,
  created_at      timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL,
  revoked_at      timestamptz
);
CREATE INDEX sessions_user_active_idx ON sessions(user_id) WHERE revoked_at IS NULL;

CREATE TABLE roles (
  code        text PRIMARY KEY,                    -- rider, driver, courier, merchant_owner, ...
  description text NOT NULL
);

CREATE TABLE permissions (
  code        text PRIMARY KEY                     -- domain:resource:action
);

CREATE TABLE role_permissions (
  role_code       text NOT NULL REFERENCES roles(code) ON DELETE CASCADE,
  permission_code text NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role_code, permission_code)
);

CREATE TABLE user_roles (
  user_id     text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_code   text NOT NULL REFERENCES roles(code),
  market_id   text REFERENCES markets(id),
  granted_by  text REFERENCES users(id),
  expires_at  timestamptz,
  PRIMARY KEY (user_id, role_code)
);

CREATE TABLE organizations (
  id            text PRIMARY KEY,
  name          text NOT NULL,
  billing_mode  text NOT NULL DEFAULT 'invoice',
  market_id     text NOT NULL REFERENCES markets(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE org_memberships (
  org_id      text NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id     text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_code   text NOT NULL,                       -- org_admin | fleet_manager | approver | employee
  monthly_cap bigint,
  cost_center text,
  PRIMARY KEY (org_id, user_id)
);

CREATE TABLE org_policies (
  org_id                  text PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  allowed_tiers           text[] NOT NULL,
  monthly_cap_minor       bigint,
  time_window             int4range,
  require_approval_above  bigint,
  cost_centers            text[]
);

-- ---------------------------------------------------------------------------
-- Supply
-- ---------------------------------------------------------------------------
CREATE TABLE drivers (
  id               text PRIMARY KEY,
  user_id          text NOT NULL UNIQUE REFERENCES users(id),
  city_id          text NOT NULL REFERENCES cities(id),
  status           partner_status NOT NULL DEFAULT 'draft',
  rating           numeric(3,2) NOT NULL DEFAULT 5.00,
  acceptance_rate  numeric(5,2),
  trips_completed  integer NOT NULL DEFAULT 0,
  activated_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE vehicles (
  id           text PRIMARY KEY,
  driver_id    text NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  plate        text NOT NULL,
  make         text NOT NULL,
  model        text NOT NULL,
  year         smallint,
  color        text,
  class        text NOT NULL,                      -- classic | comfort | space | premium | van
  seats        smallint NOT NULL DEFAULT 4,
  UNIQUE (plate, class)
);

CREATE TABLE driver_documents (
  id            text PRIMARY KEY,
  driver_id     text NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  type          text NOT NULL,                     -- licence | registration | insurance | id | photo
  object_key    text NOT NULL,
  expires_at    date,
  review_state  partner_status NOT NULL DEFAULT 'submitted',
  reviewed_by   text REFERENCES users(id),
  reviewed_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX driver_documents_expiry_idx ON driver_documents(expires_at) WHERE review_state = 'approved';

CREATE TABLE driver_locations (
  driver_id   text NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  recorded_at timestamptz NOT NULL,
  geom        geography(Point,4326) NOT NULL,
  accuracy_m  real,
  speed_mps   real,
  PRIMARY KEY (driver_id, recorded_at)
);
CREATE INDEX driver_locations_geom_gix ON driver_locations USING GIST (geom);

-- ---------------------------------------------------------------------------
-- Demand: quotes and trips
-- ---------------------------------------------------------------------------
CREATE TABLE quotes (
  id               text PRIMARY KEY,
  user_id          text NOT NULL REFERENCES users(id),
  market_id        text NOT NULL REFERENCES markets(id),
  tier             text NOT NULL,
  origin           geography(Point,4326) NOT NULL,
  destination      geography(Point,4326) NOT NULL,
  distance_m       integer NOT NULL,
  duration_s       integer NOT NULL,
  fare_total_minor bigint NOT NULL,
  currency         char(3) NOT NULL,
  surge_multiplier numeric(4,2) NOT NULL DEFAULT 1.00,
  payload          jsonb NOT NULL,                 -- full fare breakdown, policy snapshot
  pricing_mode     text NOT NULL DEFAULT 'fixed',  -- fixed | negotiated
  expires_at       timestamptz NOT NULL,
  consumed_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quotes_user_recent_idx ON quotes(user_id, created_at DESC);

CREATE TABLE trips (
  id                text PRIMARY KEY,
  rider_id          text NOT NULL REFERENCES users(id),
  driver_id         text REFERENCES drivers(id),
  vehicle_id        text REFERENCES vehicles(id),
  quote_id          text REFERENCES quotes(id),
  market_id         text NOT NULL REFERENCES markets(id),
  city_id           text NOT NULL REFERENCES cities(id),
  state             trip_state NOT NULL DEFAULT 'requested',
  tier              text NOT NULL,
  origin            geography(Point,4326) NOT NULL,
  destination       geography(Point,4326) NOT NULL,
  distance_m        integer,
  duration_s        integer,
  fare_estimated_minor bigint,
  fare_final_minor  bigint,
  currency          char(3) NOT NULL,
  payment_method    payment_method NOT NULL,
  cancellation_fee_minor bigint,
  cancel_reason     text,
  requested_at      timestamptz NOT NULL DEFAULT now(),
  assigned_at       timestamptz,
  started_at        timestamptz,
  completed_at      timestamptz,
  cancelled_at      timestamptz
);
-- a driver can hold at most one active trip
CREATE UNIQUE INDEX trips_one_active_per_driver
  ON trips(driver_id)
  WHERE state IN ('assigned','driver_arriving','arrived','in_progress');
CREATE INDEX trips_rider_recent_idx ON trips(rider_id, requested_at DESC);
CREATE INDEX trips_state_idx ON trips(state) WHERE state IN ('searching','assigned','in_progress');

CREATE TABLE trip_stops (
  trip_id  text NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  seq      smallint NOT NULL,
  kind     text NOT NULL DEFAULT 'waypoint',        -- pickup | waypoint | dropoff
  geom     geography(Point,4326) NOT NULL,
  label    text,
  PRIMARY KEY (trip_id, seq)
);

CREATE TABLE trip_events (
  id         bigserial PRIMARY KEY,
  trip_id    text NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  event      text NOT NULL,
  actor_type text,                                  -- rider | driver | system | support
  actor_id   text,
  meta       jsonb NOT NULL DEFAULT '{}'::jsonb,
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX trip_events_trip_idx ON trip_events(trip_id, at);

-- ---------------------------------------------------------------------------
-- Commerce: merchants, catalog, orders, delivery
-- ---------------------------------------------------------------------------
CREATE TABLE merchants (
  id           text PRIMARY KEY,
  name         text NOT NULL,
  status       partner_status NOT NULL DEFAULT 'draft',
  kyc_tier     smallint NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stores (
  id           text PRIMARY KEY,
  merchant_id  text NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  city_id      text NOT NULL REFERENCES cities(id),
  name         text NOT NULL,
  vertical     text NOT NULL DEFAULT 'food',        -- food | market | pharmacy
  geom         geography(Point,4326) NOT NULL,
  is_open      boolean NOT NULL DEFAULT false,
  prep_time_s  integer NOT NULL DEFAULT 1200,
  rating       numeric(3,2) NOT NULL DEFAULT 5.00,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stores_geom_gix ON stores USING GIST (geom);
CREATE INDEX stores_vertical_idx ON stores(vertical) WHERE is_open;

CREATE TABLE catalog_items (
  id            text PRIMARY KEY,
  store_id      text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name_ar       text NOT NULL,
  name_fr       text,
  name_en       text,
  price_minor   bigint NOT NULL CHECK (price_minor >= 0),
  currency      char(3) NOT NULL,
  available     boolean NOT NULL DEFAULT true,
  category      text,
  attributes    jsonb NOT NULL DEFAULT '{}'::jsonb, -- modifiers, allergens, unit, prescription flag
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX catalog_items_store_idx ON catalog_items(store_id) WHERE available;

CREATE TABLE orders (
  id                text PRIMARY KEY,
  store_id          text NOT NULL REFERENCES stores(id),
  customer_id       text NOT NULL REFERENCES users(id),
  market_id         text NOT NULL REFERENCES markets(id),
  state             order_state NOT NULL DEFAULT 'placed',
  subtotal_minor    bigint NOT NULL,
  fees_minor        bigint NOT NULL DEFAULT 0,
  discount_minor    bigint NOT NULL DEFAULT 0,
  total_minor       bigint NOT NULL,
  currency          char(3) NOT NULL,
  payment_method    payment_method NOT NULL,
  placed_at         timestamptz NOT NULL DEFAULT now(),
  accepted_at       timestamptz,
  delivered_at      timestamptz,
  cancelled_at      timestamptz
);
CREATE INDEX orders_customer_idx ON orders(customer_id, placed_at DESC);
CREATE INDEX orders_store_active_idx ON orders(store_id)
  WHERE state IN ('placed','merchant_pending','accepted','preparing','ready');

CREATE TABLE order_lines (
  id                bigserial PRIMARY KEY,
  order_id          text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id           text NOT NULL REFERENCES catalog_items(id),
  name_snapshot     text NOT NULL,
  quantity          integer NOT NULL CHECK (quantity > 0),
  unit_price_minor  bigint NOT NULL,
  substituted_with  text REFERENCES catalog_items(id),
  notes             text
);

CREATE TABLE deliveries (
  id           text PRIMARY KEY,
  order_id     text NOT NULL UNIQUE REFERENCES orders(id),
  courier_id   text REFERENCES users(id),
  state        delivery_state NOT NULL DEFAULT 'offered',
  pod_ref      text,
  assigned_at  timestamptz,
  delivered_at timestamptz
);
CREATE INDEX deliveries_courier_active_idx ON deliveries(courier_id)
  WHERE state IN ('accepted','en_route_pickup','at_pickup','picked_up','en_route_dropoff');

-- ---------------------------------------------------------------------------
-- Money
-- ---------------------------------------------------------------------------
CREATE TABLE wallets (
  id         text PRIMARY KEY,
  owner_type text NOT NULL,                          -- user | merchant | driver | agent | org
  owner_id   text NOT NULL,
  currency   char(3) NOT NULL,
  tier       smallint NOT NULL DEFAULT 0,
  status     text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_type, owner_id, currency)
);

CREATE TABLE wallet_accounts (
  id            text PRIMARY KEY,
  wallet_id     text REFERENCES wallets(id) ON DELETE CASCADE,
  kind          account_kind NOT NULL,
  currency      char(3) NOT NULL,
  balance_minor bigint NOT NULL DEFAULT 0,
  version       bigint NOT NULL DEFAULT 0           -- optimistic locking
);

CREATE TABLE ledger_txns (
  id          text PRIMARY KEY,
  type        text NOT NULL,                         -- ride_payment | topup | payout | refund | ...
  ref_type    text,
  ref_id      text,
  idempotency_key text UNIQUE,
  posted_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ledger_entries (
  id                  bigserial PRIMARY KEY,
  txn_id              text NOT NULL REFERENCES ledger_txns(id) ON DELETE RESTRICT,
  account_id          text NOT NULL REFERENCES wallet_accounts(id),
  direction           ledger_direction NOT NULL,
  amount_minor        bigint NOT NULL CHECK (amount_minor > 0),
  balance_after_minor bigint NOT NULL,
  currency            char(3) NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_entries_account_idx ON ledger_entries(account_id, created_at DESC);
CREATE INDEX ledger_entries_txn_idx ON ledger_entries(txn_id);

-- Invariant: every transaction must balance per currency.
CREATE OR REPLACE FUNCTION assert_ledger_balanced() RETURNS trigger AS $$
DECLARE
  bad integer;
BEGIN
  SELECT count(*) INTO bad FROM (
    SELECT txn_id, currency,
           sum(CASE WHEN direction = 'debit' THEN amount_minor ELSE -amount_minor END) AS imbalance
    FROM ledger_entries
    WHERE txn_id = COALESCE(NEW.txn_id, OLD.txn_id)
    GROUP BY txn_id, currency
    HAVING sum(CASE WHEN direction = 'debit' THEN amount_minor ELSE -amount_minor END) <> 0
  ) t;
  IF bad > 0 THEN
    RAISE EXCEPTION 'ledger transaction % is unbalanced', COALESCE(NEW.txn_id, OLD.txn_id);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER ledger_entries_balanced
  AFTER INSERT OR UPDATE OR DELETE ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_ledger_balanced();

CREATE TABLE payment_intents (
  id              text PRIMARY KEY,
  wallet_id       text REFERENCES wallets(id),
  amount_minor    bigint NOT NULL,
  currency        char(3) NOT NULL,
  psp             text NOT NULL,                     -- satim | stripe | agent | cash
  status          text NOT NULL DEFAULT 'created',   -- created | pending | succeeded | failed | refunded
  psp_ref         text,
  idempotency_key text UNIQUE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payouts (
  id            text PRIMARY KEY,
  beneficiary_type text NOT NULL,
  beneficiary_id   text NOT NULL,
  amount_minor  bigint NOT NULL,
  currency      char(3) NOT NULL,
  state         text NOT NULL DEFAULT 'pending',     -- pending | processing | paid | failed
  batch_id      text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Travel
-- ---------------------------------------------------------------------------
CREATE TABLE travel_orders (
  id               text PRIMARY KEY,
  customer_id      text NOT NULL REFERENCES users(id),
  market_id        text NOT NULL REFERENCES markets(id),
  type             text NOT NULL,                    -- flight | hotel
  state            travel_state NOT NULL DEFAULT 'payment_pending',
  supplier         text,
  supplier_ref     text,
  pnr              text,
  total_minor      bigint NOT NULL,
  currency         char(3) NOT NULL,
  payment_method   payment_method NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  ticketed_at      timestamptz
);

CREATE TABLE flight_segments (
  id           bigserial PRIMARY KEY,
  order_id     text NOT NULL REFERENCES travel_orders(id) ON DELETE CASCADE,
  seq          smallint NOT NULL,
  carrier      text NOT NULL,
  flight_no    text NOT NULL,
  origin       char(3) NOT NULL,
  destination  char(3) NOT NULL,
  departure_at timestamptz NOT NULL,
  arrival_at   timestamptz NOT NULL,
  cabin        text,
  baggage_kg   smallint
);

-- ---------------------------------------------------------------------------
-- Growth & governance
-- ---------------------------------------------------------------------------
CREATE TABLE promos (
  id              text PRIMARY KEY,
  code            text UNIQUE,
  scope           text NOT NULL,                     -- ride | food | market | travel
  rule            jsonb NOT NULL,
  budget_minor    bigint,
  per_user_limit  smallint,
  starts_at       timestamptz NOT NULL,
  ends_at         timestamptz NOT NULL,
  active          boolean NOT NULL DEFAULT true
);

CREATE TABLE audit_log (
  id            bigserial PRIMARY KEY,
  actor_id      text,
  actor_role    text,
  action        text NOT NULL,
  resource_type text NOT NULL,
  resource_id   text NOT NULL,
  reason_code   text,
  before        jsonb,
  after         jsonb,
  at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_resource_idx ON audit_log(resource_type, resource_id, at DESC);
CREATE INDEX audit_log_actor_idx ON audit_log(actor_id, at DESC);

COMMENT ON TABLE ledger_entries IS
  'Append-only. Balances in wallet_accounts are materialized; rebuildable from this table.';
COMMENT ON COLUMN trips.cancel_reason IS
  'Reason code, never free text, so cancellation analytics are queryable.';
