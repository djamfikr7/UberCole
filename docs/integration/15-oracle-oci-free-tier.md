# 15. Running UberCole on the Oracle Cloud Always Free tier

**Audience:** the project owner (non-technical) and the engineer doing the VPS migration.
**Question answered:** "How much does the migration cost in resources, and how many people can the free Oracle server carry?"
**Context:** `docs/integration/11-deployment-capacity.md` (capacity model), `docs/integration/13-local-deployment.md` (local runbook), `docs/integration/14-auth-local-to-vps.md` (auth/email move).

> **Short answer.** The Always Free server is **2 ARM CPUs and 12 GB RAM** (not the 4 CPU / 24 GB that older blog posts describe), plus **200 GB disk**. That is enough for a **one-city pilot**: roughly **200–400 people using the app at the same moment** (≈ 40–80 drivers online), and about **4,000–8,000 registered riders**. Six of the eight containers in the stack run on ARM as-is; **PostGIS, OSRM and MinIO need a swap** (see §3). Cost stays **$0** plus a domain name.

All capacity numbers below are **estimates** built from the per-user costs in `11-deployment-capacity.md`. The repository has no measured load test yet; run k6 before promising a number to anyone.

---

## 1. What Oracle actually gives for free

Facts checked against the Oracle Always Free documentation (19 Dec 2026):

| Resource | Always Free amount | Consequence for UberCole |
|---|---|---|
| **Ampere A1 (ARM) compute** | **1,500 OCPU-hours + 9,000 GB-hours per month** = a machine running 24/7 with **2 OCPU and 12 GB RAM** | The whole pilot stack fits; it is *half* the RAM of the "24 GB" claim still circulating |
| AMD micro VMs | 2 × `VM.Standard.E2.1.Micro` (1/8 OCPU, **1 GB RAM** each) | Too small for the platform; useful as a monitoring/backup helper |
| Block storage | **200 GB** total, boot volumes included, **minimum boot volume 47 GB** | 100 GB boot + ~100 GB for data/tiles/photos is comfortable |
| Object storage | 20 GB standard tier, 50,000 requests/month | Optional; our own MinIO/Garage is fine at pilot size |
| Outbound traffic | **10 TB / month** | API JSON and photos will not come close |
| Load balancer | 1 flexible, **10 Mbps max** | Only if you ever add a second backend |
| VCNs | 2 | Enough |
| Email delivery | 3,000 emails/month (Oracle's own relay) | A real option for OTP mail later |
| **Outbound port 25** | **Blocked by default** (needs a service-limit request) | Use SMTP on **587** (Gmail/Brevo/Mailpit relay) — exactly how `email.service.ts` is built |
| **Idle reclamation** | An A1 instance is reclaimed if, over 7 days, p95 CPU < 20 %, network < 20 % and memory < 20 % | A quiet pilot can be deleted. Keep it busy or upgrade to Pay-As-You-Go (still $0 within limits) |
| Home region | Always Free shapes exist **only in the home region**, and the home region cannot be changed later | Choose a region near Algeria at sign-up: **Marseille**, Paris or Madrid |

Two operational traps worth knowing before you click "Create":

1. **"Out of host capacity."** Popular regions often have no free A1 capacity. Retry, try another availability domain, or upgrade the account to Pay-As-You-Go (free resources stay free; you get priority capacity and no reclamation).
2. **IPv4 address.** OCI gives a public IPv4 with the instance at no extra charge, but the **security list** must explicitly allow inbound 80/443 (and 22 from your own IP only). A silent firewall is the most common "the site does not load" cause.

---

## 2. What the pilot stack costs on that machine

RAM budget for the full platform on one A1 instance (12 GB), production compose (`infrastructure/docker-compose.prod.yml`) plus the map service:

| Container | RAM (estimate) | Note |
|---|---:|---|
| OS + Docker engine | 1.0 GB | Ubuntu 24.04 ARM |
| PostgreSQL 16 + PostGIS | 2.0 GB | `shared_buffers` ~512 MB, rest for cache |
| PgBouncer | 0.05 GB | Optional at one backend |
| Redis 7 (cache + GEO + queues) | 0.5 GB | `maxmemory 384mb`, `noeviction` for the queue |
| **OSRM** (Algeria routing) | **1.5–2.5 GB** | Prepared MLD dataset for the 303 MB Algeria extract, held in RAM |
| Backend (Fastify + Socket.IO) | 0.6–1.0 GB | Grows with sockets |
| Workers (`npm run worker`) | 0.3 GB | Only when `WORKERS_INLINE=false` |
| admin-web + dispatcher-web (Next.js) | 0.6 GB | ~0.3 GB each |
| Object storage (Garage/MinIO) | 0.3 GB | Driver documents, delivery photos |
| Caddy (TLS) | 0.05 GB | Automatic HTTPS |
| Mailpit | 0.05 GB | Drop it in production; use a relay |
| **Free headroom** | **~1.0 GB** | Needed for Postgres autovacuum spikes and image builds |

**Total ≈ 8.5–10 GB of 12 GB** with routing on the box. It fits, but there is no room for a second backend instance — that is the honest ceiling.

CPU: **2 OCPU** (ARM). That is *below* the 4 vCPU "documented minimum" in `wiki/Deployment.md`, so treat this as a pilot box, not a production fleet.

Disk (200 GB): OS 20 GB, images 10 GB, Postgres 10 GB, OSRM dataset 2 GB, photos/documents 20 GB, backups 20 GB, logs 5 GB → **~90 GB used, ~110 GB free**.

If RAM gets tight, the cheapest lever is **moving routing out**: point `OSRM_URL` at a hosted router and delete the local one. Note that `valhalla/valhalla` is present in the local compose stack but the backend does not call it — `apps/backend/src/services/maps.service.ts` speaks the OSRM HTTP API only, so OSRM is the one to run.

---

## 3. ARM compatibility — the one real work item

Oracle's free compute is **arm64**; several of our pinned images are **amd64 only**. Verified against the registries on 19 Dec 2026:

| Compose service | Current image | arm64? | What to use on OCI |
|---|---|---|---|
| PostgreSQL + PostGIS | `postgis/postgis:16-3.4` | **No** (amd64 only) | **`imresamu/postgis:16-3.4-alpine`** — same PostGIS 3.4, multi-arch (`amd64`, `arm64`), verified |
| Redis | `redis:7-alpine` | Yes | unchanged |
| Mailpit | `axllent/mailpit:latest` | Yes | unchanged (dev only) |
| PgBouncer | `edoburu/pgbouncer:latest` | Yes | unchanged |
| Object storage | `minio/minio:latest` | **Repo gone from Docker Hub (404)** | `dxflrs/garage` (ARM) or a free S3 tier; MinIO is no longer pullable under that name |
| OSRM | `osrm/osrm-backend:v5.25.0` | **No** (amd64 only) | **`ghcr.io/project-osrm/osrm-backend:v5.27.1`** — the Project OSRM package publishes **arm64** (`amd64` + `arm64`) |
| Valhalla | `ghcr.io/gis-ops/docker-valhalla/valhalla:latest` | Yes | works on ARM, but unused by the code (`maps.service.ts` calls OSRM) |
| Backend / Next.js / Caddy | `node`, `caddy` official images | Yes | unchanged |

So the migration is **two image swaps in an override file**, not a rewrite. That file now exists:

`infrastructure/docker-compose.oci.yml`

```bash
# On the Oracle server, from infrastructure/:
docker compose -f docker-compose.prod.yml -f docker-compose.oci.yml up -d

# Verify the merge without starting anything (works without a running daemon):
docker compose -f docker-compose.prod.yml -f docker-compose.oci.yml config --images
#   -> imresamu/postgis:16-3.4-alpine, ghcr.io/project-osrm/osrm-backend:v5.27.1, ...
```

What the override does, and why:

| Entry | Effect |
|---|---|
| `postgres` → `imresamu/postgis:16-3.4-alpine` | arm64 build of the same PostGIS 3.4 |
| `osrm` → `ghcr.io/project-osrm/osrm-backend:v5.27.1` | arm64 OSRM, same HTTP API the backend calls |
| `valhalla` `profiles: [x86-only]` | parked: the code never calls it, saves 2–3 GB |
| `minio` `profiles: [x86-only]` | parked: the image cannot be pulled any more; use hosted S3 or Garage |
| `mailpit` `profiles: [dev-inbox]` | parked on the server; a relay on port 587 is the production path |
| `platform: linux/arm64` | a future tag that loses arm64 fails loudly instead of running emulated |

Prepare the routing data once on the box (memory-heavy step — do it before the pilot, with the app stopped):

```bash
curl -O https://download.geofabrik.de/africa/algeria-latest.osm.pbf   # 303 MB
docker run --rm -v ubercole_osrm-data:/data ghcr.io/project-osrm/osrm-backend:v5.27.1 \
  osrm-extract -p /opt/osrm-backend/profiles/car.lua /data/algeria-latest.osm.pbf
docker run --rm -v ubercole_osrm-data:/data ghcr.io/project-osrm/osrm-backend:v5.27.1 \
  osrm-partition /data/algeria-latest.osrm
docker run --rm -v ubercole_osrm-data:/data ghcr.io/project-osrm/osrm-backend:v5.27.1 \
  osrm-customize /data/algeria-latest.osrm
```

The default stack's OSRM container looks for `/data/planet-latest.osrm`; either name the dataset `planet-latest.osrm` or pass `algeria-latest.osrm` on the command line (set it in the override).

`osrm-extract` for Algeria needs a few GB of RAM and 10–20 minutes on 2 ARM cores; the prepared dataset is ~1–2 GB and is what the running container loads.


---

## 4. How many people it carries

Conversion used throughout: **peak concurrent riders ≈ 5 % of registered riders**, **drivers online at peak ≈ 20 % of driver accounts** (`11-deployment-capacity.md` §2.1).

| Role | "Active" means | On Oracle Always Free (2 OCPU / 12 GB, all-in-one) |
|---|---|---:|
| Riders | app open, 1 socket, light API | **200–400** |
| Drivers | online, GPS every 4–5 s, 1 socket | **40–80** |
| Dispatchers | console open, polling | **3–6** |
| Admins | dashboard, occasional | **1–3** |
| Merchants | app open, order bursts | **60–150** |
| **Total concurrent apps** | sockets + requests | **≈ 250–500** |
| Registered riders equivalent | concurrent ÷ 5 % | **≈ 4,000–8,000** |
| Driver accounts equivalent | online ÷ 20 % | **≈ 200–400** |

What that means in plain terms: **a real single-city pilot** — one medium Algerian city with a few dozen drivers online and a few hundred people opening the app at rush hour — with a few thousand registered accounts. Examples of what it is *not*: two cities at once, a marketing launch that puts 2,000 riders online, or a driver fleet above ~100 online.

**Comfortable target vs. the ceiling.** Plan the pilot at **half** these numbers (≈ 150 concurrent riders, 20–30 drivers online). The ceiling numbers assume nothing else shares the box and no image rebuild happens mid-rush.

**First things that break, in order** (same order as `11-deployment-capacity.md` §2.4, compressed for 2 CPUs):

1. Driver-location database writes (each driver = 0.2–0.25 write/s; 80 drivers ≈ 20 writes/s — fine, 300 drivers is not).
2. CPU contention between OSRM routing, Next.js rendering and the backend — all on two cores.
3. Redis memory if the queue shares the cache instance.
4. Disk (photos + backups) before CPU, if drivers upload many documents.

**Egress is not the limit.** 10 TB/month against a few hundred users moving JSON and a few photos per trip is roughly 100× headroom.

---

## 5. Migration checklist: local → Oracle (configuration only)

Nothing in the application code changes. The plan is the same one already used from laptop → LAN (`13-local-deployment.md`):

1. **Create the instance.** Home region near Algeria; A1.Flex, **2 OCPU / 12 GB**, Ubuntu 24.04 ARM, boot volume 100 GB, attach a 100 GB block volume for data.
2. **Network.** Security list: inbound 22 from your IP only, 80 and 443 from anywhere, plus `51820/udp` if you enable the VPN (§7). Do not publish 5432, 6379, 9000 or 3002.
3. **DNS.** Point `api.`, `admin.`, `dispatch.` at the public IP; Caddy issues TLS automatically.
4. **Environment.** Copy `.env.example` → `.env` on the server and set production values: real `JWT_SECRET` / `JWT_REFRESH_SECRET` (the backend now refuses to boot with the development defaults), `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `SMTP_HOST/PORT/USER/PASS` (587), `WORKERS_INLINE=false` + `SOCKET_REDIS_ADAPTER=true` if you add a second backend later.
5. **Bring up** `docker compose -f docker-compose.prod.yml -f docker-compose.oci.yml up -d` — the override in §3 already carries the arm64 images.
6. **Data.** Restore a `pg_dump -Fc` from local, `npx prisma migrate deploy`, then run the smoke journey from `13-local-deployment.md`.
7. **Mail.** Point SMTP at a relay on port 587 (Brevo free tier, Gmail app password for testing, or Oracle Email Delivery's 3,000/month). Port 25 stays closed — nothing to change in the code.
8. **Backups.** Nightly `pg_dump` to object storage + a copy off Oracle (the 20 GB free bucket is on the same account and would vanish with a billing problem). Run one restore drill and write down the time.
9. **Keep it alive.** `infrastructure/oracle/bootstrap.sh` installs the platform service, a 10-minute watchdog and a daily CPU pulse (§6). Upgrading to Pay-As-You-Go with a $0 budget alert removes the reclamation risk entirely.

**Cost summary:** Oracle compute/storage/egress **$0**; domain ≈ **$10–12/year**; email relay **$0** at pilot volume (Brevo free tier or Oracle's 3,000/month); total **≈ $1/month** equivalent. The first paid upgrade, when it comes, is more RAM (a bigger A1 slice) rather than a different provider.

---

## 6. Keeping the instance "awake" (and what the reclaim rule really says)

### 6.1 Oracle does not switch your server off

The free tier has no timer that powers the machine down. What exists is a **reclamation policy**: Oracle may **delete** an Always Free compute instance that looks idle, and it only counts as idle when **all three** of these are true across a 7-day window:

```
                7-day window
   ┌────────────────────────────────────────────────────────────┐
   │  1. p95 CPU      < 20 %     ──┐                            │
   │  2. network      < 20 %     ──┼──  ALL THREE must hold     │
   │  3. memory       < 20 %     ──┘      → instance "idle"     │
   │      (12 GB × 20 % = 2.4 GB)                               │
   └────────────────────────────────────────────────────────────┘
```

The platform uses **~8–10 GB of the 12 GB**, so condition 3 alone keeps it out of the idle bucket. A running pilot stack is therefore not at risk, and deliberately burning CPU to stay "awake" is not necessary.

The real risks are different ones:

| Risk | What happens | Fix |
|---|---|---|
| Stack stopped for days (maintenance, debugging) | Memory and CPU drop; instance can look idle | Keep it up, or run the daily pulse (§6.2); or upgrade (§6.3) |
| Oracle host maintenance | Instance reboots, containers may not come back by themselves | `restart: unless-stopped` + the systemd unit (§6.2) |
| Account has no paid method on file | Reclamation policy applies in full | Pay-As-You-Go upgrade, spend stays $0 |
| Long-running builds on the box | OOM killer during Next.js/OSRM builds | 4 GB swap from `bootstrap.sh`; build images elsewhere |

### 6.2 What this repository installs for you

`infrastructure/oracle/bootstrap.sh` (run once, as root) sets up:

```
┌─────────────────────────── systemd on the free VM ───────────────────────────┐
│                                                                              │
│  ubercole.service        docker compose prod + oci, starts on every boot     │
│        │                 (RemainAfterExit, stack restart: unless-stopped)    │
│  ubercole-keepalive.timer  every 10 min                                      │
│        └─► keepalive.sh  curl /health/ready                                  │
│                          two failures in a row → docker compose up -d        │
│                          + 2 s CPU burst, 8 MB disk write, metrics line      │
│                          → /var/log/ubercole-keepalive.log                   │
│  ubercole-busy.timer     daily 03:00 (±15 min)                               │
│        └─► busy.sh       90 min of one core at nice 19 (only matters if      │
│                          the stack stays stopped for several days)           │
│                                                                              │
│  plus: 4 GB swap, ufw 22/80/443, nothing else published                      │
└──────────────────────────────────────────────────────────────────────────────┘
```

Manual equivalent, if you prefer to wire it yourself:

```bash
sudo mv infrastructure/oracle/keepalive.sh /usr/local/bin/ubercole-keepalive
sudo mv infrastructure/oracle/busy.sh      /usr/local/bin/ubercole-busy
sudo cp infrastructure/oracle/*.service infrastructure/oracle/*.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ubercole.service ubercole-keepalive.timer ubercole-busy.timer
systemctl list-timers 'ubercole-*'          # both timers listed with next run time
tail -f /var/log/ubercole-keepalive.log     # health + mem/load/disk/socket lines
```

Why the pulse is 90 minutes: to move a **95th percentile** you need activity in at least ~5 % of the window (≈ 8.4 h per week). One core for 90 min/day ≈ 6.25 % of the week, which is enough, and `nice 19` keeps it out of the pilot's way. If your stack runs 24/7 you can disable the timer (`systemctl disable --now ubercole-busy.timer`) — memory alone already proves the box is not idle.

### 6.3 The one guaranteed way to never be reclaimed

Upgrade the tenancy to **Pay-As-You-Go** and keep the Always Free shapes. Oracle documents that Always Free-eligible resources stay free after the upgrade; only usage above the limits is billed. With a **budget alert at $0–1**, the practical effect is:

- no idle reclamation (paid tenancies are not reclaimed),
- no "out of host capacity" when you create the instance,
- still **$0/month** as long as you stay inside 2 OCPU / 12 GB / 200 GB / 10 TB.

That is the recommendation for a pilot that matters. The timers stay useful anyway: they are what brings the stack back after an unplanned reboot.

### 6.4 What "awake" does not fix

A watchdog restarts a **crashed** process; it cannot make a **full disk**, an **expired certificate**, a **corrupt database** or a **wrong `.env`** work. Pair the keep-alive with:

- an external uptime check (any free monitor) against `https://api.<domain>/health/ready`, so you learn about an outage even if the box is dead,
- the nightly backup + one restore drill (§5.8),
- the alert list in `11-deployment-capacity.md` §3.6.

---

## 7. Private access: a VPN for the consoles (and for travelling, including China)

### 7.1 What it gives you

The admin and dispatcher consoles are staff tools. They should not be reachable from the open internet at all. With this layer:

```
  phone / laptop                              Oracle VM
  ┌─────────────┐   WireGuard UDP 51820   ┌──────────────────────────────────┐
  │ WireGuard   │ ◄───── fast path ─────► │ wireguard (wg-easy, 10.8.0.x)    │
  │ client      │                         │        │                         │
  │             │   TLS 443 (wstunnel)    │        ▼                         │
  │ wstunnel    │ ◄───── where UDP ─────► │ Caddy ──► wstunnel ──► WG        │
  └─────────────┘        is blocked       │        │                         │
                                          │        ├─► admin.    (10.8.0.0/24 │
  open internet ──── https://admin. ──────►│        │   and compose net)  │
                     → 403                │        └─► dispatch.             │
                                          └──────────────────────────────────┘
```

- `admin.<domain>` and `dispatch.<domain>` return **403** to everyone outside the VPN (`infrastructure/Caddyfile`, `remote_ip` allowlist).
- The API and realtime endpoints stay public: riders' and drivers' phones use them.
- One peer per device, added from a small web UI with a QR code. A lost device is one click to revoke.
- The **TLS/443 path** exists because WireGuard's UDP is frequently blocked or throttled on Chinese networks, hotel and corporate Wi-Fi. Over TLS it looks like an ordinary HTTPS session to `vpn.<domain>`.

`infrastructure/docker-compose.vpn.yml` holds both containers:
`wireguard` (`ghcr.io/wg-easy/wg-easy:13`, arm64) and `wstunnel`
(`ghcr.io/erebe/wstunnel:v7.7.1`, arm64). Nothing runs unless you pass `--profile vpn`.

### 7.2 Turn it on (5 steps)

1. **DNS:** add `vpn.<domain>` → server IP (Caddy gets the certificate automatically).
2. **`.env`** (see `.env.example` §Private access):
   - `WG_HOST=vpn.<domain>`
   - `WG_PASSWORD_HASH='$2a$12$...'` — generate with
     `docker run --rm ghcr.io/wg-easy/wg-easy:13 wgpw 'your-password'`.
     **Keep the single quotes in `.env`**: unquoted, Compose tries to expand the `$` signs and corrupts the hash.
   - `WSTUNNEL_SECRET=<openssl rand -hex 24>`
   - `WG_ALLOWED_IPS=0.0.0.0/0` (full tunnel: the laptop's traffic to `admin.<domain>` goes through the VPN; keep it, or add `<server-ip>/32` to a split tunnel)
3. **Start with the profile:**
   ```bash
   cd /opt/ubercole/infrastructure
   docker compose --env-file /opt/ubercole/.env --profile vpn \
     -f docker-compose.prod.yml -f docker-compose.oci.yml -f docker-compose.vpn.yml up -d
   ```
   `ubercole-stack` (installed by `bootstrap.sh`) detects `ubercole-wireguard` afterwards and keeps the VPN layer on every restart and every keep-alive heal.
4. **Open the UI safely** — it listens on `127.0.0.1:51821` only. From your laptop:
   ```bash
   ssh -L 51821:127.0.0.1:51821 ubuntu@<server-ip>
   # then browse http://localhost:51821 and log in with the UI password
   ```
5. **Add a peer per device** → show the QR code (phone WireGuard app) or download the `.conf` (laptop WireGuard app). Verify: with the tunnel on, `https://admin.<domain>` loads; with it off, it returns 403.

Firewall: `bootstrap.sh` already opens `22/tcp`, `80/tcp`, `443/tcp`, `51820/udp`. The TLS fallback adds no port (it rides on 443). Oracle's security list must match.

### 7.3 When you are in China (or behind a strict network)

Test the direct path first: the WireGuard app imported from step 5 uses `Endpoint = vpn.<domain>:51820` (UDP). If it connects, stop here — it is the fastest path.

If UDP is blocked, use the TLS/443 fallback. It carries the **same WireGuard tunnel**, so nothing on the server changes:

```bash
# laptop: run the wstunnel client (static binary from github.com/erebe/wstunnel/releases)
wstunnel client --http-upgrade-path-prefix <WSTUNNEL_SECRET> \
  -L udp://127.0.0.1:51820:wireguard:51820 \
  wss://vpn.<domain>
```

Then in the WireGuard client config for that laptop:

- `Endpoint = 127.0.0.1:51820` (the local wstunnel listener)
- `MTU = 1280` (already the server default; avoids fragmentation inside the websocket)
- **one routing rule:** with `AllowedIPs = 0.0.0.0/0` the client would send wstunnel's own connection into the tunnel and loop. Keep the tunnel's real traffic on your normal gateway:

  ```bat
  :: Windows (admin cmd), gateway from `ipconfig`, server IP from `nslookup vpn.<domain>`
  route add <server-ip> mask 255.255.255.255 <your-gateway> metric 1
  ```
  ```bash
  # Linux / macOS
  sudo ip route add <server-ip>/32 via $(ip route show default | awk '{print $3}')   # Linux
  sudo route -n add -host <server-ip> $(netstat -rn | awk '/default/ {print $2; exit}')   # macOS
  ```

**No-loop alternative for the laptop (works through 443 too):** skip WireGuard entirely and tunnel SSH over wstunnel, then forward the consoles:

```bash
wstunnel client --http-upgrade-path-prefix <WSTUNNEL_SECRET> \
  -L tcp://127.0.0.1:2222:127.0.0.1:22 wss://vpn.<domain>
ssh -p 2222 -L 3000:127.0.0.1:3000 -L 3003:127.0.0.1:3003 ubuntu@127.0.0.1
# then open http://localhost:3000 (admin) and http://localhost:3003 (dispatcher)
```

Both admin and dispatcher are already published only on localhost/ufw-blocked ports, so this needs nothing extra on the server and no routing tricks.

**Phone:** the official WireGuard app speaks UDP only. On a network that blocks UDP, the phone cannot use the TLS fallback by itself — tether to the laptop (which has the wstunnel tunnel) or use the SSH-forward path. Test your phone path **before** travelling.

**Honest limits.** No configuration survives every network: China's filtering changes, TLS tunnels can be throttled, and the `vpn.<domain>` certificate must stay valid. Keep a second door: your mobile carrier's roaming data, a second IP/region, or SSH access from another network. And using VPNs is regulated in some jurisdictions — check what applies to you where you are.

### 7.4 Housekeeping

| Task | How |
|---|---|
| Revoke a lost device | wg-easy UI → delete the peer (its key stops working immediately) |
| Separate VPN password from the platform | Set at `wgpw` time; never reuse an admin login |
| Confirm the consoles are private | From outside: `curl -sI https://admin.<domain>` → `403` |
| Reduce exposure further | After everything works, `ufw allow 22/tcp from 10.8.0.0/24` and delete the public 22 rule |
| Traffic budget | Full tunnel sends the laptop's traffic through Oracle: 10 TB/month free, far above one person's use |
| vpn.<domain> certificate | Renewed by Caddy automatically like the other names |

---

## 8. Honest limitations

- Every number in §4 is an **estimate**, not a benchmark. Run k6 at the expected pilot peak and replace them with measured values.
- The free box is a **single point of failure**: one VM, one database, one backend. A reboot is a full outage of a few minutes; acceptable for a pilot, not for a paying city.
- 2 OCPU is **less CPU than the documented 4 vCPU minimum**; image builds, tile builds and traffic spikes will feel slow. Build images on the laptop or in CI, not on the free box.
- **Do not run Expo/Metro dev servers on the VPS.** Build the mobile apps elsewhere; the phone talks to the API over the internet.
- The ARM image swaps in §3 must be tested once on the server (`docker compose config`, then a full boot) before the pilot, because `postgis/postgis` and `osrm/osrm-backend` will silently fail to pull on ARM.
- Licensing/data-residency: data sits in the chosen Oracle region (outside Algeria for Marseille/Paris); Algerian Law 18-07 still applies — same caveat as `11-deployment-capacity.md` §4.

---

## Sources

Oracle Always Free resource limits (checked 19 Dec 2026): `https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm` (A1 = 2 OCPU / 12 GB effective, 200 GB block, 20 GB object, 10 TB egress, port 25 blocked, idle-reclamation rule, home-region constraint).

Registry architecture checks (same day): `postgis/postgis` (amd64 only), `imresamu/postgis:16-3.4-alpine` (amd64 + arm64), `osrm/osrm-backend` (amd64 only), `ghcr.io/project-osrm/osrm-backend:v5.27.1` (amd64 + arm64), `ghcr.io/gis-ops/docker-valhalla/valhalla` (amd64 + arm64), `axllent/mailpit`, `edoburu/pgbouncer`, `redis` (multi-arch), `minio/minio` (404 on Docker Hub), `dxflrs/garage` (arm64).

Repository facts: `infrastructure/docker-compose.yml`, `infrastructure/docker-compose.prod.yml`, `apps/backend/.env`, `docs/integration/11-deployment-capacity.md`, `wiki/Deployment.md`, `wiki/Scalability.md`.
