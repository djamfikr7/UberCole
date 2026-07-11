---
title: Accessibility
status: draft
last_updated: 2026-07-11
---

# Accessibility

WCAG 2.1 AA target across all UIs. Inclusive design for all riders, drivers, and operators.

---

## Compliance Targets

| Standard | Level |
|----------|-------|
| WCAG | 2.1 AA |
| Section 508 | Compliant |
| EN 301 549 | Compliant (EU) |

## Audit Schedule

| When | Scope |
|------|-------|
| Every PR | `axios a11y plugins` / `eslint-plugin-jsx-a11y` |
| Per release | Manual screen reader pass |
| Quarterly | External audit (V2+) |

## Web Stack

### Tools

- `eslint-plugin-jsx-a11y` (lint)
- `axe-core` + `jest-axe` (unit)
- `@axe-core/playwright` (CI E2E)
- VoiceOver + NVDA manual

## Mobile Stack

### iOS

| Aspect | Approach |
|--------|----------|
| Screen reader | VoiceOver labels + hints on every interactive |
| Touch targets | 44×44 pt min, 8pt gap |
| Dynamic Type | All text scales via system font |

### Android

| Aspect | Approach |
|--------|----------|
| TalkBack | accessibilityLabel on every interactive |
| Touch | 48×48 dp min |
| Font scale | 0.85x – 1.3x supported |

## Core Requirements

### Perceivable

- Text alternatives for all images (alt text)
- Captions for video content (none in MVP)
- Color contrast 4.5:1 (text), 3:1 (UI elements)
- Info not conveyed by color alone

### Operable

- All functionality available via keyboard
- No keyboard traps
- Focus order logical
- Skip links for long pages
- Touch targets ≥ 44×44 (mobile) / 24×24 (web)

### Understandable

- Form labels always present
- Error messages descriptive + suggested fix
- Language attribute on `<html>`
- Consistent navigation

### Robust

- Semantic HTML / ARIA correctly applied
- Status messages announced to AT (`role="status"`)
- Valid HTML/JSX (0 critical axe violations)

## Specific Patterns

### Map A11y

| Feature | Approach |
|---------|----------|
| Map view | Show as image with text-list alternative |
| Search results | List view of search matches surfaces for AT |
| Pickup selection | Form input + verify in list view |
| Trip tracking | Status text + Live region updates |

### Forms

```tsx
<View>
  <Text accessibilityRole="label">Pickup Address</Text>
  <TextInput
    accessibilityLabel="Pickup Address"
    accessibilityHint="Where the rider should be picked up"
  />
</View>
```

### Modal/Dialog Focus Trap

- Initial focus: first interactive
- Tab cycles within
- Esc closes (web)
- Return focus on close

### Live Announcements

Trip status changes use `aria-live="polite"` (web) or `AccessibilityInfo.announceForAccessibility` (mobile):

```
"Trip matched. Driver en route. ETA 5 minutes."
```

## Color & Visual

| Issue | Resolution |
|-------|------------|
| Light only | Both light + dark modes fully tested |
| Color blindness | Status distinct via shape + text too |
| High contrast | Optional high-contrast theme (V2) |
| Reduced motion | `prefers-reduced-motion` disables animations |

Tested with:
- Chrome DevTools contrast checker
- Stark (Figma plugin)
- Color Oracle (color blindness simulator)

## Input

| Concern | Resolution |
|---------|------------|
| Voice over screen reader | Labels + hints imperative |
| Switch control | All flows operable via switch only |
| Keyboard | All flows Tab-navigable |
| Voice dictation | All inputs labeled for voice activation |

## Driver Special Considerations

Drivers operate one-handed often. Requirements:

- Single-tap accept/decline
- Voice confirmations critical actions ("Trip ended")
- Large button targets

## Implementer Checklist

When shipping a new screen, verify:

- [ ] All controls labeled
- [ ] Keyboard / VoiceOver / TalkBack flow walks through completion
- [ ] Content-list alternatives for map views
- [ ] Status updates announced via live regions
- [ ] Reduced-motion variant considered
- [ ] axe-core scan: zero critical
- [ ] Color contrast on all text passes

## Related

- [[UX]]
- [[CodingStandards]]
- [[Glossary]]
