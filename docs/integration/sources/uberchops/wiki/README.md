# wiki/ — UberChops knowledge base

> **Open this folder in Obsidian** (or any markdown viewer that resolves
> `[[wikilinks]]`) to navigate by graph. It's the contract between every
> agent that touches the codebase.

## Contents

| Folder | What | Why |
|---|---|---|
| `index.md` | Obsidian home | Entry point. |
| `requirements.md` | Functional + non-functional requirements, with the **BARIDI Mob / Cash-on-Delivery** requirement front and centre. | The "what" — every feature traces here. |
| `golden-path.md` | 16-step e2e acceptance test, encoded as Playwright. | The "done" definition. |
| `specs/` | Architecture, data model, API, realtime, auth, payments (BARIDI Mob spec), adapters, design system. | The "how it's shaped". |
| `screens/` | One page per screen (customer × 10, vendor × 5, rider × 4, admin × 6). | Implementation-ready spec for every UI surface. |
| `adapters/` | One page per external concern (auth, maps, payments, storage, realtime, email). | The tier-flip mechanics. |
| `phases/` | 6 phases (0-skeleton, 1-auth, 2-customer-flow, 3-vendor+rider+realtime, 4-admin, 5-cloud-promotion). | The delivery plan + parallel-agent split. |
| `reference/` | Conventions, free-tools, glossary. | The "rules of the road". |

## Conventions

- **Filenames are `kebab-case.md`.** Wikilinks omit the `.md` extension
  (from `wiki/index.md`, `[[screens/customer/01-login]]` resolves to
  `wiki/screens/customer/01-login.md`).
- **Wikilinks are relative** (e.g. from `wiki/index.md` use
  `[[specs/api]]`; from `wiki/screens/customer/08-checkout.md` use
  `[[../../specs/api]]`).
- **No hand-written JSON / YAML** in the wiki — it's prose + code blocks only.
  Code samples are illustrative, not authoritative; the authoritative code
  lives in `apps/`, `services/`, `packages/`.

## Updating the wiki

The wiki is **regenerated and updated** by the coordinator agent at the end
of every merged phase. Agents editing code must:

1. Update the relevant wiki page in the same PR.
2. Add new pages to the parent index (e.g. a new screen → update
   `screens/<app>/index.md` and `screens/index.md`).
3. Add a wikilink from the new page to at least one existing page (graph).

## Why this folder and not `docs/`

- `wiki/` is the Obsidian convention. Open it as a vault.
- `docs/` is reserved for end-user documentation generated from the code
  (Phase 5 OpenAPI → HTML docs land there).

## Cross-links

- Start at [[index]].
- Read [[requirements]] first.
- Then [[specs/architecture]].
- Then the per-phase pages in [[phases/index]].

In Obsidian, open `wiki/` as the vault. All `[[wikilinks]]` resolve to other
pages in the same vault. Cross-vault references (project root files like
`context.md`, `prompts.md`) use `[[../context]]` style paths (one level up
from the wiki root).