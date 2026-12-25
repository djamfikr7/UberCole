# Opening UberClone92 Wiki in Obsidian

**Last Updated:** 2026-04-14

---

## 📍 Wiki Location

```
/media/fi/NewVolume9/project01/UberClone92/wiki/
```

---

## 🚀 Quick Start

### Method 1: Open as Vault (Recommended)

1. **Launch Obsidian**

2. **Open folder as vault:**
   - Click "Open folder as vault"
   - Navigate to: `/media/fi/NewVolume9/project01/UberClone92/wiki/`
   - Click "Open"

3. **Start with index.md:**
   - The vault will open with `index.md` as the starting page
   - This is your main navigation hub

### Method 2: Command Line

```bash
# If you have Obsidian CLI installed
obsidian /media/fi/NewVolume9/project01/UberClone92/wiki/
```

---

## 📂 Vault Structure

```
wiki/
├── index.md                     # 🏠 START HERE - Main navigation
├── README.md                    # Project overview
├── SUMMARY.md                   # Table of contents
├── CHANGELOG.md                 # Version history
├── META.md                      # Wiki metadata
├── .obsidian/                   # Obsidian configuration
│   ├── app.json                 # App settings
│   ├── workspace.json           # Workspace layout
│   └── graph.json               # Graph view settings
└── pages/
    ├── system-overview.md       # Architecture
    ├── backend-api.md           # API reference
    ├── database-schema.md       # Database docs
    ├── trip-state-machine.md    # Business logic
    ├── infrastructure.md        # Docker/Nginx
    ├── android-client.md        # Android guide
    ├── architecture-decisions.md # ADRs
    ├── constraints.md           # Project rules
    ├── glossary.md              # Terminology
    ├── quick-reference.md       # Commands
    ├── dev-setup.md             # Setup guide
    ├── implementation-status.md # Progress
    ├── project-roadmap.md       # Timeline
    ├── faq.md                   # FAQ
    └── wiki-stats.md            # Metrics
```

---

## 🎨 Recommended Obsidian Settings

### Core Plugins to Enable

1. **File Explorer** — Navigate pages
2. **Search** — Find content quickly
3. **Graph View** — Visualize connections
4. **Backlinks** — See page relationships
5. **Outline** — Navigate within pages
6. **Tag Pane** — Filter by tags

### Community Plugins (Optional)

- **Dataview** — Query page metadata
- **Excalidraw** — Draw diagrams
- **Mind Map** — Visualize structure
- **Table of Contents** — Auto-generate TOC
- **Advanced Tables** — Better table editing

---

## 🗺️ Navigation Tips

### Start Points

1. **[index.md](index.md)** — Main hub with all links
2. **[README.md](README.md)** — Quick project overview
3. **[SUMMARY.md](SUMMARY.md)** — Structured table of contents
4. **[pages/faq.md](pages/faq.md)** — Common questions

### For Different Roles

**Backend Developers:**
- Start: [system-overview.md](pages/system-overview.md)
- Then: [backend-api.md](pages/backend-api.md)
- Then: [database-schema.md](pages/database-schema.md)

**Android Developers:**
- Start: [system-overview.md](pages/system-overview.md)
- Then: [android-client.md](pages/android-client.md)
- Then: [backend-api.md](pages/backend-api.md)

**DevOps:**
- Start: [infrastructure.md](pages/infrastructure.md)
- Then: [dev-setup.md](pages/dev-setup.md)

---

## 🔍 Using Graph View

1. **Open Graph View:** Click graph icon in left sidebar
2. **Color Groups:**
   - 🔵 Blue — Architecture docs
   - 🟢 Green — Implementation guides
   - 🟡 Yellow — Constraints & decisions

3. **Filters:**
   - Search: `path:pages/`
   - Tags: `#architecture`, `#api`, `#android`

---

## 📝 Editing Tips

### Markdown Features Used

- **Headers:** `#`, `##`, `###`
- **Links:** `[Text](./page.md)`
- **Code Blocks:** ` ```kotlin`, ` ```bash`, ` ```sql`
- **Tables:** Markdown tables
- **Diagrams:** ASCII art
- **Status Indicators:** ✅ 🟢 🟡 🟠 🔴 ⚠️

### Internal Links

All internal links use relative paths:
```markdown
[System Overview](./pages/system-overview.md)
[Backend API](./pages/backend-api.md)
```

### External Links

External links to source code:
```markdown
[Application.kt](../backend/src/main/kotlin/com/uberclone92/Application.kt)
[docker-compose.yml](../docker-compose.yml)
```

---

## 🎯 Quick Actions

### Search Everything

- Press `Ctrl+Shift+F` (or `Cmd+Shift+F` on Mac)
- Search across all pages

### Quick Switcher

- Press `Ctrl+O` (or `Cmd+O` on Mac)
- Type page name to jump

### Command Palette

- Press `Ctrl+P` (or `Cmd+P` on Mac)
- Access all Obsidian commands

---

## 📊 Wiki Statistics

- **Total Pages:** 20
- **Total Lines:** 7,400+
- **Total Size:** 217 KB
- **Code Examples:** 150+
- **Diagrams:** 8
- **Tables:** 80+
- **Internal Links:** 100+

---

## 🔗 External Resources

### Project Files
- [specs92.md](../specs92.md) — Technical specification
- [CLAUDE.md](../CLAUDE.md) — Project instructions
- [CONTRIBUTING.md](../CONTRIBUTING.md) — Contribution guidelines
- [docker-compose.yml](../docker-compose.yml) — Infrastructure

### Source Code
- [Backend](../backend/) — Ktor backend
- [Android](../android/) — Android client
- [Infrastructure](../infra/) — Docker configs

---

## 🛠️ Troubleshooting

### Links Not Working?

Make sure you're viewing the vault from the correct root:
```
/media/fi/NewVolume9/project01/UberClone92/wiki/
```

### Can't See .obsidian Folder?

Enable "Show hidden files" in your file manager.

### Graph View Empty?

1. Check that all markdown files are in the vault
2. Rebuild graph: Settings → Graph View → Rebuild

---

## 📚 Learning Resources

### Obsidian Basics
- [Obsidian Help](https://help.obsidian.md/)
- [Markdown Guide](https://www.markdownguide.org/)

### This Wiki
- Start with [index.md](index.md)
- Check [FAQ](pages/faq.md) for common questions
- Use [Quick Reference](pages/quick-reference.md) for commands

---

**Ready to explore?** Open Obsidian and navigate to the wiki folder!
