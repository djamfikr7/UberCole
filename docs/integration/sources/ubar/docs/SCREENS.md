# Ubar — Front-End Screens (Plain English)

This document is the single source of truth for what every front-end screen looks like and does. Each section links to an SVG mockup in `/media/fi/NewVolume10/project01/Ubar/images/`.

## Design tokens

| Token | Value |
|---|---|
| Primary | `#0F766E` (teal) |
| Accent | `#F97316` (orange) |
| Background | `#F8FAFC` |
| Card | `#FFFFFF` |
| Text primary | `#1E293B` |
| Text secondary | `#64748B` |
| Text placeholder | `#94A3B8` |
| Border | `#E2E8F0` |
| Success | `#22C55E` |
| Warning | `#B45309` (on `#FEF3C7` bg) |
| Error | `#DC2626` |
| Info | `#1D4ED8` (on `#DBEAFE` bg) |
| Font | Inter / SF Pro, 16 px base, 14 px secondary, 12 px tertiary |
| Touch target | ≥ 44×44 pt |
| Card radius | 14 px (large), 12 px (input), 8 px (thumb) |
| i18n | fr-DZ / ar-DZ, RTL flip for Arabic |
| Currency | `1 200 DA` (NBSP thousands, no decimals) |

---

## MOBILE (Customer) — `/mobile/`

### 1. Onboarding Welcome — `images/onboarding-welcome.svg`

**Purpose:** First impression. Show the value prop, get the user to sign up or log in.

**Layout:**
- Top: status bar
- Hero card (teal block, ~ 300 px tall) with circular orange check illustration
- Brand name "Ubar" centered, big and bold
- Headline "Bienvenue sur Ubar"
- Subhead in 2 lines: "Vos courses livrées chez vous, / payez en espèces à la livraison."
- 3 dot indicators (1st active)
- Primary button "Commencer" (full width)
- iOS home indicator at bottom

**Interactions:**
- Tap "Commencer" → navigate to Login (FR-AUTH-002)
- The 3-step pager is prepared for future onboarding, but the v1.0 first impression is single-screen.

**Empty / loading / error:** N/A (static screen).

**i18n strings:**
- fr: "Bienvenue sur Ubar" / "Vos courses livrées chez vous," / "payez en espèces à la livraison." / "Commencer"
- ar: "مرحبًا بك في عَبَار" / "مُشترياتك تُوصَل إليك،" / "ادفع نقدًا عند الاستلام." / "ابدأ"

---

### 2. Login — `images/auth-login.svg`

**Purpose:** Email + password sign-in. (FR-AUTH-002)

**Layout:**
- Top: small teal square logo with "U" mark
- Headline "Bon retour"
- Subtitle "Connectez-vous pour continuer vos achats"
- Field: Email (placeholder `votre@email.com`)
- Field: Password with eye toggle
- Right-aligned link "Mot de passe oublié ?" (FR-AUTH-004)
- Primary button "Se connecter"
- Divider with "ou" (kept for future SSO; Google is disabled in v1)
- Bottom link "Pas de compte ? / Créer un compte" → Signup

**Interactions:**
- Submit → call `supabase.auth.signInWithPassword`, persist session in AsyncStorage.
- On success: read `profiles.role`, route to Home (customer) or Admin (admin — though admin would normally use the web app).
- On error: red inline message, French/Arabic.
- Eye toggle reveals/hides password.

**Empty / loading / error:**
- Submitting: button shows spinner, disabled.
- Wrong credentials: "Email ou mot de passe incorrect." (fr) / "البريد الإلكتروني أو كلمة المرور غير صحيحة." (ar)

**i18n strings:**
- fr: "Bon retour" / "Se connecter" / "Mot de passe oublié ?" / "Pas de compte ? Créer un compte"
- ar: "مرحبًا بعودتك" / "تسجيل الدخول" / "هل نسيت كلمة المرور؟" / "ليس لديك حساب؟ أنشئ حسابًا"

---

### 3. Sign Up — `images/auth-signup.svg`

**Purpose:** New account creation. (FR-AUTH-001)

**Layout:**
- Back arrow + "Retour" link (top-left)
- Title "Créer un compte" + subtitle
- Field: Nom complet
- Field: Email
- Field: Téléphone (split: `+213` country picker + 9 digits)
- Field: Mot de passe with strength bar (3 segments)
- Field: Confirmer le mot de passe
- Primary button "Créer mon compte"
- Bottom link "Déjà un compte ? Se connecter" → Login

**Interactions:**
- Validate with zod: full_name (min 2), email (RFC), phone (regex `^0[5-7]\d{8}$` or `^\+213\d{9}$`), password (min 8 + 1 digit), confirm matches.
- On submit: call `supabase.auth.signUp({ email, password, options: { data: { full_name, phone } } })`. A DB trigger inserts a row into `profiles` with `role='customer'`.
- On success: route to Home.

**Empty / loading / error:**
- Inline field errors below each input.
- Email already used: "Cet email est déjà utilisé."

**i18n strings:** see Login for shared; plus "Nom complet", "Téléphone", "Confirmer le mot de passe", "Créer mon compte".

---

### 4. Home / Feed — `images/home-feed.svg`

**Purpose:** Browse the catalog, find products fast. (FR-CAT-001 to FR-CAT-007)

**Layout:**
- Top bar: location pin with current wilaya/commune ("Kouba, Alger ▾") + bell icon with badge
- Search bar (placeholder "Rechercher un produit…")
- Horizontal category chips: Tout, Électronique, Mode, Maison, Beauté (FR-CAT-003)
- Featured banner (orange CTA) with title "Offres du week-end" and subtitle
- Section header "Pour vous" with "Voir tout →"
- 2-column product grid (FR-CAT-001): image, name, price in DA, optional "Nouveau"/"Rupture" badge, + button
- Pull-to-refresh
- Bottom tab nav (5 items): Home (active), Search, Cart (with badge), Orders, Account

**Interactions:**
- Tap a chip → filter the product list.
- Tap a product card → Product Detail.
- Tap the + on a card → Add to Cart (qty 1), with brief toast.
- Tap the bell → push notifications list (v1.1).
- Tap the location → Address picker (sheet).

**Empty / loading / error:**
- Empty: illustration "Aucun produit pour l'instant" + "Revenez bientôt".
- Loading: skeleton cards.
- Error: "Impossible de charger les produits" + "Réessayer" button.

**i18n strings:** "Livrer à", "Rechercher un produit…", "Pour vous", "Voir tout", "Aucun produit pour l'instant".

---

### 5. Search — `images/search.svg`

**Purpose:** Find a specific product fast. (FR-CAT-004)

**Layout:**
- Search bar at top, autofocused, with × to clear
- "Recherches récentes" chips (persisted locally)
- "Résultats (N)" header
- Vertical result list: image left, name + rating + price right, + button
- Bottom tab nav (Search active)

**Interactions:**
- Debounced 300 ms query → supabase `ilike` on `name_fr`/`name_ar`/`desc_fr`/`desc_ar`.
- Tap a recent chip to reuse.
- Tap a result → Product Detail.

**Empty / loading / error:** "Aucun résultat pour « xxx »" with suggestion chips.

**i18n strings:** "Recherches récentes", "Résultats", "Aucun résultat".

---

### 6. Product Detail — `images/product-detail.svg`

**Purpose:** Show one product, let the user add to cart. (FR-CAT-002, FR-CART-001)

**Layout:**
- Hero image area (380 px tall) with back arrow + heart icon overlays
- 4 carousel dots
- Brand label (teal, uppercase, small)
- Product name (1-2 lines)
- Price in DA, big and bold
- Stock badge: green "En stock" or red "Rupture"
- Quantity stepper (- n +)
- Description section (FR-CAT-007)
- Sticky bottom bar with "Ajouter au panier · 28 900 DA"

**Interactions:**
- Tap + / − to change quantity (max `product.stock`).
- Tap heart → add to wishlist (FR-PROF-005 future).
- Tap "Ajouter au panier" → optimistic update, server insert, toast.
- If OOS, button disabled with "Rupture de stock".

**Empty / loading / error:**
- Loading: skeleton.
- 404: "Produit introuvable" + back CTA.

**i18n strings:** "En stock", "Rupture", "Quantité", "Description", "Ajouter au panier".

---

### 7. Cart — `images/cart.svg`

**Purpose:** Review items, proceed to checkout. (FR-CART-002 to FR-CART-006)

**Layout:**
- Header "Panier (3)" with back arrow
- Card per item: image, name, line color/size, line total, qty stepper, trash icon
- Promo code row (FR-PROF-voucher future; v1 stub)
- Subtotal, Livraison, Total lines
- Primary "Passer à la commande"
- Bottom tab nav (Cart active)

**Empty state:** illustration + "Votre panier est vide" + "Découvrir les produits" button.

**Interactions:**
- Tap + / − to update qty (capped at stock).
- Tap trash → confirm modal → DELETE.
- Tap promo "Appliquer" → input modal (v1.1).
- Tap "Passer à la commande" → Checkout (must be authenticated; else go to Login first).

**i18n strings:** "Panier", "Sous-total", "Livraison", "Total", "Passer à la commande", "Votre panier est vide".

---

### 8. Checkout — `images/checkout.svg`

**Purpose:** Final review and order placement. COD only. (FR-CHK-001 to FR-CHK-006)

**Layout:**
- 3-step stepper at top: Adresse (active) → Paiement → Confirmé
- Section "Adresse de livraison" — default address card (highlighted), "Ajouter une nouvelle adresse" dashed button
- Section "Mode de paiement" — single option card with cash icon, "Paiement à la livraison", "Payez en espèces au livreur (DZD)", "Aucun paiement en ligne requis", green check
- Section "Récapitulatif" — items count, subtotal, livraison (commune-aware), total
- Primary "Confirmer la commande"
- Footer trust line "🔒 Vos données sont protégées"

**Interactions:**
- Tap a different address → highlight it.
- Tap "Ajouter une nouvelle adresse" → Address Form.
- Tap "Confirmer la commande" → loading state → call `place_order` Edge Function.
- On success: navigate to Order Confirmation, clear cart.
- On stock error (FR-CHK-006): blocking alert "Un produit est en rupture" → back to cart.

**Empty / loading / error:**
- No address: "Ajoutez une adresse pour continuer" inline CTA.
- Submitting: spinner, button disabled.

**i18n strings:** "Adresse de livraison", "Mode de paiement", "Paiement à la livraison", "Récapitulatif", "Total à payer à la livraison", "Confirmer la commande".

---

### 9. Order Confirmation — `images/order-confirmation.svg`

**Purpose:** Confirm the order was placed; show what happens next. (FR-CHK-005)

**Layout:**
- Centered green check illustration
- Title "Commande confirmée !"
- Order number "UBR-2026-0042"
- Info card: amount to pay in DA, livraison estimée (ETA), payment method
- Note: "Merci ! Votre commande est en cours de traitement. Le livreur vous contactera pour confirmer."
- Primary "Voir mes commandes"
- Secondary outlined "Continuer mes achats"

**Interactions:**
- "Voir mes commandes" → Orders list.
- "Continuer mes achats" → Home.

**i18n strings:** "Commande confirmée !", "Merci !", "Voir mes commandes", "Continuer mes achats".

---

### 10. My Orders — `images/orders-list.svg`

**Purpose:** Track orders, see status. (FR-ORD-001, FR-ORD-002)

**Layout:**
- Header "Mes commandes"
- 3 tabs: En cours, Livrée, Annulée
- Order cards: number, date, status badge (En traitement / En livraison / Livrée / Annulée), 3 thumbnails, item count, total in DA
- Bottom tab nav (Orders active)

**Interactions:**
- Tap tab → filter.
- Tap a card → Order Detail.
- Pull-to-refresh.

**Empty state per tab:** "Aucune commande en cours" / "Aucune commande livrée" / "Aucune commande annulée".

**i18n strings:** "Mes commandes", "En cours", "Livrée", "Annulée", "En traitement", "En livraison".

---

### 11. Order Detail — `images/order-detail.svg`

**Purpose:** Full info on a single order, allow cancel while pending. (FR-ORD-002, FR-ORD-003)

**Layout:**
- Back arrow + order number centered
- Status timeline (4 steps, current highlighted): Commandé ✓ → Confirmé (current) → Expédié → Livré
- Items list with thumbnails, names, qty, line totals
- Delivery address card with name, phone, full address
- Total card (teal): "Total à payer à la livraison" + amount
- "Annuler la commande" red link (visible only if `status='pending'`)
- Help footer with support phone

**Interactions:**
- Tap "Annuler la commande" → confirm modal → call `transition_order_status` with `to='cancelled'`.
- Pull-to-refresh.

**i18n strings:** "Statut", "Commandé", "Confirmé", "Expédié", "Livré", "Adresse de livraison", "Total à payer à la livraison", "Annuler la commande".

---

### 12. Account / Profile — `images/account.svg`

**Purpose:** Account hub, settings, logout. (FR-PROF-001 to FR-PROF-004)

**Layout:**
- Top card: avatar with initials, name, email, phone, pencil icon
- 3 stat cards: Commandes (12), Wishlist (5), Points (340)
- Menu list with right chevrons:
  - Mes adresses → Addresses
  - Mes commandes → Orders
  - Wishlist (v1.1)
  - Langue: "Français" / "العربية" toggle
  - Notifications (with on/off switch)
  - À propos (with version)
- Red "Se déconnecter" row
- Bottom tab nav (Account active)

**Interactions:**
- Tap a row → navigate.
- Tap language → switch locale + flip RTL.
- Tap notifications → toggle (v1.1 placeholder).
- Tap "Se déconnecter" → confirm modal → `supabase.auth.signOut()` → Login.

**i18n strings:** as above; "Se déconnecter".

---

### 13. Addresses — `images/addresses.svg`

**Purpose:** Manage saved delivery addresses. (FR-ADDR-001 to FR-ADDR-004)

**Layout:**
- Header "Mes adresses" with + icon (top-right)
- Card per address: label icon + name (Domicile / Bureau / Autre), name, phone, full address, "Défaut" badge if default
- Each card has "Modifier" and "Supprimer" links
- Dashed outlined "+ Ajouter une nouvelle adresse" button
- Help card "Bon à savoir" about delivery fees

**Interactions:**
- Tap + → Address Form.
- Tap "Modifier" → Address Form pre-filled.
- Tap "Supprimer" → confirm modal.
- Tap "Définir par défaut" on a non-default card → update `is_default=true` on this, `false` on others.

**i18n strings:** "Mes adresses", "Modifier", "Supprimer", "Définir par défaut", "Ajouter une nouvelle adresse", "Défaut".

---

### 14. Add/Edit Address — `images/address-form.svg`

**Purpose:** Capture a full delivery address. (FR-ADDR-002, FR-ADDR-003)

**Layout:**
- Header "Nouvelle adresse" or "Modifier l'adresse"
- Field: Libellé
- Field: Wilaya (select from 58) — sheet picker
- Field: Commune (cascades from wilaya) — sheet picker
- Field: Rue / Adresse
- 2-up: Bâtiment / Étage
- Multi-line: Notes (optionnel)
- Field: Téléphone de contact (+213 prefix + 9 digits)
- Toggle: "Définir comme adresse par défaut"
- Sticky CTA "Enregistrer l'adresse"

**Interactions:**
- All field validations with zod.
- Wilaya/Commune pickers use a search-enabled bottom sheet.
- On save: INSERT or UPDATE on `addresses` table, then back to list.

**i18n strings:** "Libellé", "Wilaya", "Commune", "Rue / Adresse", "Bâtiment / Étage", "Notes", "Téléphone de contact", "Définir comme adresse par défaut", "Enregistrer l'adresse".

---

## ADMIN WEB — `/admin/`

### 15. Admin Dashboard — `images/admin-dashboard.svg`

**Purpose:** Shop owner sees the pulse of the business at a glance.

**Layout (1280×800):**
- Sidebar (240 px): logo, nav (Dashboard, Produits, Commandes, Utilisateurs, Catégories, Paramètres), user chip
- Top bar: page title, search, notifications
- 4 KPI cards: Commandes aujourd'hui (23, +12%), Revenu du jour (438 200 DA, +8%), Rupture de stock (3), Nouveaux clients (7)
- "Dernières commandes" table: 5 rows, columns N°/Client/Total/Statut, "Voir tout →" link
- "Stock faible" panel: 3 product cards with low stock alerts
- "Actions rapides" row: 4 large tiles (Add product, Pending orders, Mark delivered, Restock)

**Interactions:**
- Real-time updates via `supabase.channel('orders').on('postgres_changes', ...)` (FR-ADM-O-001).
- New order → toast + row highlight.
- Tap a KPI → drilldown to the relevant page.

**i18n strings:** "Dashboard", "Bienvenue", "Commandes aujourd'hui", "Revenu du jour", "Rupture de stock", "Nouveaux clients", "Dernières commandes", "Stock faible", "Actions rapides".

---

## See also

- `docs/SPECIFICATION.md` — full functional + non-functional requirements
- `docs/ARCHITECTURE.md` — system design, DDL, RLS, edge functions
- `knowledge-base/wiki/screens-index.md` — wiki version of this catalog
- `images/*.svg` — all 15 mockup files
