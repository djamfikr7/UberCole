---
title: Coding Standards
status: draft
last_updated: 2026-07-11
---

# Coding Standards

Strict standards applied across all `apps/*` and `packages/*` workspaces.

---

## TypeScript

### tsconfig (root)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "noImplicitAny": true,
    "noImplicitReturns": true,
    "noUncheckedIndexedAccess": true,
    "noFallthroughCasesInSwitch": true,
    "exactOptionalPropertyTypes": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "paths": {
      "@ubercole/shared": ["./packages/shared/src"],
      "@ubercole/types": ["./packages/types/src"],
      "@ubercole/api": ["./packages/api/src"],
      "@ubercole/utils": ["./packages/utils/src"],
      "@ubercole/ui": ["./packages/ui/src"]
    }
  }
}
```

### Type Discipline

- **No `any`** — use `unknown` and narrow
- **No `@ts-ignore`** — fix types instead; `@ts-expect-error` with reason is OK
- **No `||` defaults for nullable values** — use `??`
- **All API inputs validated** with Zod before use
- **All API responses typed** — return inferred from Zod

## File Structure

### Backend module

```
apps/backend/src/
  modules/
    auth/
      auth.routes.ts
      auth.service.ts
      auth.schema.ts        # Zod schemas
      auth.test.ts
  shared/
    config.ts
    errors.ts
    prisma.ts
  utils/
    logger.ts
```

### Frontend (web)

```
apps/admin-web/
  app/                       # Next.js 15 app dir
    (auth)/
    (dashboard)/
      users/
        page.tsx
        [id]/page.tsx
      api/
  components/
    ui/                      # shadcn primitives
    features/
  lib/
    api-client.ts
    auth.ts
  hooks/
```

### Mobile (Expo)

```
apps/rider-mobile/
  app/                       # expo-router
    (auth)/
    (tabs)/
      _layout.tsx
      index.tsx
    trip/
      [id].tsx
  components/
  hooks/
  lib/
  store/                     # zustand
  i18n/
```

## Naming

| Element | Convention | Example |
|---------|-----------|---------|
| Files (component) | PascalCase | `Button.tsx` |
| Files (hook) | camelCase + `use` prefix | `useAuth.ts` |
| Files (route) | kebab-case | `auth.routes.ts` |
| Files (zod schema) | `*.schema.ts` | `trip.schema.ts` |
| Classes / Types / Interfaces | PascalCase | `TripService` |
| Functions / Variables | camelCase | `findNearestDriver` |
| Constants | UPPER_SNAKE_CASE | `MAX_TRIP_DISTANCE_M` |
| Enums | PascalCase + PascalCase members | `TripStatus.Matched` |
| DB columns | snake_case | `pickup_lat` (camelCase in TS via Prisma) |
| URL paths | kebab-case plural | `/api/v1/trip-history` |
| Branch names | `type/scope` | `feat/auth-refresh-rotation` |

## Linting

### ESLint (root)

```js
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint', 'import', 'react', 'react-hooks'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react/recommended',
    'plugin:react-hooks/recommended',
    'plugin:import/recommended',
    'plugin:import/typescript',
    'prettier',
  ],
  rules: {
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/explicit-function-return-type': ['warn', { allowExpressions: true }],
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'warn',
    'import/order': ['error', { 'newlines-between': 'always' }],
  },
};
```

### Prettier

```json
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2,
  "arrowParens": "always"
}
```

## Comments

- Only **why**, not what
- JSDoc only on public APIs (public exports)
- TODO format: `// TODO(username): message  — link/issue`

## Error Handling

- Backend: throw custom `AppError` (extending Error) with `.code` (string) and `.statusCode` (number)
- Use Fastify's error handler to convert to JSON response
- Mobile: surface API errors via `apiClient` wrapper; never raw

## Logging

- Backend: Pino logger with structured fields
- Use Logger levels: `fatal > error > warn > info > debug > trace`
- Never `console.log` (server crashes on bad usage)
- Mobile: console.error in dev only, sent to Crashlytics in prod

## Testing

| Rule | Value |
|------|-------|
| Coverage threshold | 80% lines, 75% branches |
| Required tests per PR | At least one happy + one error case |
| Test file naming | `*.test.ts` next to source |
| E2E naming | `e2e/*.spec.ts` |

## Accessibility (frontend)

- All interactive elements reachable via keyboard
- All images have alt text
- Form inputs labeled
- Test with axe-core in CI

## Related

- [[GitWorkflow]]
- [[Security]]
- [[TestingStrategy]]
- [[APIStandards]]
