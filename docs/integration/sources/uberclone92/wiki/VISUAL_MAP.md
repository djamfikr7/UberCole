# 🗺️ Visual Wiki Map

**Quick visual guide to navigate the UberClone92 wiki**

---

## 🎯 Entry Points by Purpose

```
┌─────────────────────────────────────────────────────────────┐
│                    WHAT DO YOU WANT TO DO?                  │
└─────────────────────────────────────────────────────────────┘
                              │
                ┌─────────────┼─────────────┐
                │             │             │
                ▼             ▼             ▼
        ┌───────────┐  ┌───────────┐  ┌───────────┐
        │  LEARN    │  │   BUILD   │  │  DEPLOY   │
        │  SYSTEM   │  │  FEATURE  │  │  PROJECT  │
        └─────┬─────┘  └─────┬─────┘  └─────┬─────┘
              │              │              │
              ▼              ▼              ▼
      system-overview   dev-setup    infrastructure
      backend-api       quick-ref    deployment
      database-schema   testing      monitoring
      constraints       roadmap      backup
```

---

## 📚 Documentation Layers

```
Layer 1: OVERVIEW (Start Here)
├── START_HERE.md ⭐
├── index.md
├── README.md
└── SUMMARY.md

Layer 2: ARCHITECTURE (Understanding)
├── pages/system-overview.md
├── pages/backend-api.md
├── pages/database-schema.md
├── pages/trip-state-machine.md
├── pages/infrastructure.md
└── pages/architecture-decisions.md

Layer 3: IMPLEMENTATION (Building)
├── pages/android-client.md
├── pages/dev-setup.md
├── pages/implementation-status.md
└── pages/project-roadmap.md

Layer 4: REFERENCE (Looking Up)
├── pages/glossary.md
├── pages/constraints.md
├── pages/quick-reference.md
├── pages/faq.md
└── pages/wiki-stats.md
```

---

## 🎨 Color-Coded Categories

### 🔵 Architecture & Design
```
system-overview.md       ─┐
backend-api.md           ─┤ Core system design
database-schema.md       ─┤ and API contracts
trip-state-machine.md    ─┤
infrastructure.md        ─┤
architecture-decisions.md─┘
```

### 🟢 Implementation & Development
```
android-client.md        ─┐
dev-setup.md             ─┤ Hands-on guides
implementation-status.md ─┤ for developers
project-roadmap.md       ─┘
```

### 🟡 Rules & Constraints
```
constraints.md           ─┐ Critical rules
architecture-decisions.md─┘ and rationale
```

### 🟠 Reference & Help
```
glossary.md              ─┐
quick-reference.md       ─┤ Quick lookups
faq.md                   ─┤ and answers
wiki-stats.md            ─┘
```

---

## 🔗 Connection Map

```
                    index.md (Hub)
                         │
        ┌────────────────┼────────────────┐
        │                │                │
        ▼                ▼                ▼
   Architecture    Implementation    Reference
        │                │                │
        ├─ system        ├─ android       ├─ glossary
        ├─ backend       ├─ dev-setup     ├─ quick-ref
        ├─ database      ├─ status        ├─ faq
        ├─ state-machine ├─ roadmap       └─ constraints
        ├─ infra         │
        └─ decisions     │
                         │
                    All pages link
                    back to index.md
```

---

## 🚀 Learning Paths

### Path 1: Backend Developer (3-4 hours)
```
1. START_HERE.md (5 min)
   └─> Get oriented

2. system-overview.md (20 min)
   └─> Understand architecture

3. backend-api.md (30 min)
   └─> Learn API contracts

4. database-schema.md (30 min)
   └─> Study data model

5. trip-state-machine.md (30 min)
   └─> Master business logic

6. dev-setup.md (45 min)
   └─> Setup environment

7. quick-reference.md (15 min)
   └─> Bookmark commands
```

### Path 2: Android Developer (2-3 hours)
```
1. START_HERE.md (5 min)
   └─> Get oriented

2. system-overview.md (20 min)
   └─> Understand architecture

3. android-client.md (45 min)
   └─> Learn Android stack

4. backend-api.md (30 min)
   └─> Study API contracts

5. dev-setup.md (45 min)
   └─> Setup environment

6. quick-reference.md (15 min)
   └─> Bookmark commands
```

### Path 3: DevOps Engineer (2 hours)
```
1. START_HERE.md (5 min)
   └─> Get oriented

2. infrastructure.md (45 min)
   └─> Learn Docker stack

3. dev-setup.md (30 min)
   └─> Setup environment

4. system-overview.md (20 min)
   └─> Understand architecture

5. quick-reference.md (20 min)
   └─> Bookmark commands
```

---

## 📊 Page Size Guide

```
Large (10K+)     │ Comprehensive guides
─────────────────┼──────────────────────────────
android-client   │ 16K ████████████████
infrastructure   │ 16K ████████████████
dev-setup        │ 13K █████████████
constraints      │ 11K ███████████
database-schema  │ 11K ███████████
glossary         │ 11K ███████████
state-machine    │ 11K ███████████
decisions        │ 11K ███████████
status           │ 11K ███████████
faq              │ 11K ███████████

Medium (5-10K)   │ Focused documentation
─────────────────┼──────────────────────────────
roadmap          │ 9.4K ██████████
system-overview  │ 7.7K ████████
backend-api      │ 7.4K ████████

Small (<5K)      │ Quick reference
─────────────────┼──────────────────────────────
quick-reference  │ 6.1K ██████
wiki-stats       │ 3K   ███
```

---

## 🎯 Quick Access Matrix

| I want to... | Go to... | Time |
|--------------|----------|------|
| Understand the system | [system-overview.md](pages/system-overview.md) | 20 min |
| Start coding | [dev-setup.md](pages/dev-setup.md) | 45 min |
| Learn the API | [backend-api.md](pages/backend-api.md) | 30 min |
| Setup Android | [android-client.md](pages/android-client.md) | 45 min |
| Deploy services | [infrastructure.md](pages/infrastructure.md) | 45 min |
| Find a command | [quick-reference.md](pages/quick-reference.md) | 5 min |
| Answer a question | [faq.md](pages/faq.md) | 10 min |
| Look up a term | [glossary.md](pages/glossary.md) | 5 min |
| Check progress | [implementation-status.md](pages/implementation-status.md) | 15 min |
| See roadmap | [project-roadmap.md](pages/project-roadmap.md) | 20 min |

---

## 🔍 Search Strategies

### By Topic
```
Architecture    → system-overview, backend-api, database-schema
Android         → android-client, dev-setup
Infrastructure  → infrastructure, dev-setup
API             → backend-api, quick-reference
Database        → database-schema, quick-reference
State Machine   → trip-state-machine
Deployment      → infrastructure, deployment (planned)
Testing         → testing (planned), dev-setup
```

### By Question Type
```
"How do I...?"     → dev-setup, quick-reference, faq
"What is...?"      → glossary, system-overview
"Why did we...?"   → architecture-decisions, constraints
"Where is...?"     → index, SUMMARY
"When will...?"    → project-roadmap, implementation-status
```

---

## 🎨 Obsidian Graph View

```
Color Groups:
🔵 Blue   → Architecture docs
🟢 Green  → Implementation guides
🟡 Yellow → Constraints & decisions

Node Size:
● Small   → Reference pages
●● Medium → Implementation guides
●●● Large → Core architecture docs

Connections:
─── Weak   → Mentioned once
═══ Strong → Multiple references
```

---

## 📱 Mobile-Friendly Pages

Best for quick mobile reference:
- ✅ quick-reference.md
- ✅ glossary.md
- ✅ faq.md
- ✅ wiki-stats.md

Better on desktop:
- 💻 system-overview.md (diagrams)
- 💻 backend-api.md (code examples)
- 💻 database-schema.md (SQL)
- 💻 infrastructure.md (configs)

---

## 🎓 Recommended Reading Order

### Week 1: Foundation
```
Day 1: START_HERE → index → system-overview
Day 2: constraints → architecture-decisions
Day 3: backend-api → database-schema
Day 4: trip-state-machine
Day 5: dev-setup (hands-on)
```

### Week 2: Deep Dive
```
Day 1: infrastructure
Day 2: android-client
Day 3: implementation-status → roadmap
Day 4: glossary → faq
Day 5: quick-reference (practice)
```

---

## 🔗 External Links Map

```
Project Files
├── ../specs92.md              → Technical spec
├── ../CLAUDE.md               → Project instructions
├── ../CONTRIBUTING.md         → Contribution guide
├── ../docker-compose.yml      → Infrastructure
├── ../README.md               → Project overview
└── ../LICENSE                 → MIT License

Source Code
├── ../backend/                → Ktor backend
├── ../android/                → Android client
└── ../infra/                  → Docker configs
```

---

**Last Updated:** 2026-04-14  
**Total Pages:** 20  
**Total Size:** 217 KB
