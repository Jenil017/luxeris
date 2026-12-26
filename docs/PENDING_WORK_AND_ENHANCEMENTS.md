# Pending work and enhancements

## Main features

- **Cashfree go-live and Shiprocket: code done; only keys and dashboard setup remain.** Follow `docs/GO_LIVE.md` step by step: `db:push`, Cashfree KYC + domain whitelist + webhook + live keys, then Shiprocket API user + pickup address + webhook + secrets, then deploy.

## Other pending work

1. ~~**Stock never goes down when someone orders.**~~ Done (D-6): checked at pricing, taken in the order batch, returned on cancel. Set real stock counts in admin before launch; seeded values are placeholders.
2. ~~**Cancel / refund.**~~ Done (2026-12-25): customers cancel their own order before it ships (account order page); admin refunds a cancelled paid order with "Refund via Cashfree" (D-7). Not yet tested against the Cashfree sandbox: no sandbox keys in `apps/api/.dev.vars`.
3. ~~**Only one order email.**~~ Done (2026-12-25): shipped, out-for-delivery and delivered emails go out when admin changes the status. All email templates now use the pomegranate palette.
4. ~~**Order tracker bug:** step timestamps wrong after a backwards status move.~~ Fixed at the root (D-6): status can no longer move backwards. Orders already moved backwards keep their old events.
5. ~~**Contact form doesn't send anything.**~~ Done (2026-12-25): the unused `contact-form.tsx` and `whatsapp-button.tsx` are deleted; WhatsApp is the contact channel.
6. ~~**Docs out of date.**~~ Done (2026-12-25): `.env.example` lists the real per-app variables; `HANDOVER.md` (git-ignored, never committed) is marked out of date and points to README. Rotate the credentials it lists before launch.

## Still pending (as of 2026-12-25)

Everything else in this file is done. Struck-through items below say what was done.

**Needs the owner (content, legal or admin data):**
- Item 11: legal business name, address, grievance officer, and `SITE.email`.
- Item 12: health-claim product names ("Hair Growth", "Tinnitus Relief") are DB data; rename in admin after review.
- Items 9 and 16 in the live DB: "Bestseller" badges and inflated MRPs are stored in Turso; edit in admin.
- Item 10: home care, wellness and shampoo packs don't show the Luxeris name, which weakens the own-label claim.
- Real customer reviews: add them to `packages/core/src/reviews.ts`. Stars stay hidden until then.
- `apps/web/public/apple-icon.png` and `og.png` are still the old green; redraw in pomegranate red.
- Rotate the credentials listed in `HANDOVER.md`.

**Needs a decision or setup:**
- Run `pnpm db:push` to create the `analytics_events` table (item 22).
- Add Cashfree sandbox keys to `apps/api/.dev.vars` and test a paid order, cancel, and "Refund via Cashfree" end to end (item 2, Main features).
- Enable Cloudflare Images transformations, then set `VITE_IMAGE_RESIZE=1` in `apps/web/.env.production` (item 28).

**Needs code:**
- Main features: Cashfree go-live and Shiprocket (above).
- Item 23: A/B tests, once there is launch traffic and the events table is live.
- Checkout's field errors, self-cancel and status emails still need one signed-in click-through.

## Landing-page audit (2026-12-24)

Audit of home, shop and product pages for a pre-launch store. The goals are trust for a new brand and more completed orders (COD and online). Measured on an iPhone 14 viewport (390×844).

### P0: fix before launch (trust and legal risk)

7. ~~**Placeholder reviews and ratings look real.**~~ Done (redesign, 2026-12-25): Ratings and review counts now come only from `packages/core/src/reviews.ts` (empty), never from the seeded DB columns; stars and product JSON-LD `aggregateRating` stay hidden until real reviews exist.
8. ~~**Before/after photos labelled "Real results".**~~ Done (redesign, 2026-12-25): Section removed from the home page. The PNG files are still in `public/` (item 27).
9. ~~**Claims with no sales history behind them.**~~ Done (redesign, 2026-12-25): "selling fast" removed; "Start with these" replaces "Bestsellers"; seed data has no "Bestseller" badges. Still open: badges stored in the live DB.
10. ~~**Brand story contradicts itself.**~~ Done (redesign, 2026-12-25): Own brand: FAQ, About, footer, home and meta copy now say own label from Bhavnagar. Still open: packs without the Luxeris name.
11. **Required seller details missing.** `SITE.email` is empty in `packages/core/src/site.ts`. The footer has no legal business name, address or grievance officer, which the E-Commerce Rules 2020 require. Add them to the footer and Contact page. Depends on item 5.
12. **Health claims need review.** "Hair-growth" shampoo and "Tinnitus relief" ear drops claim to treat a condition. Get them checked against the cosmetics and drug rules, or soften the wording.

### P1: more completed orders

13. ~~**Product page price and Add button are off the first phone screen.**~~ Done (redesign, 2026-12-25): Title and price sit above the gallery on phones, and a sticky price + Add bar shows whenever the main buttons are off screen.
14. ~~**No delivery or returns info next to the Add button.**~~ Done (redesign, 2026-12-25): Delivery window, COD and returns lines under the buy buttons.
15. ~~**Home first screen is text only.**~~ Done (redesign, 2026-12-25): Hero shows the product photo on the first phone screen, with "The pomegranate night cream" headline and the price from the DB.
16. **MRPs are about 2× the price on every product** (e.g. ₹699 against ₹1,299). Use the MRP printed on the pack (Legal Metrology); inflated MRPs also read as fake discounts.
17. ~~**Product names and photos don't match.**~~ Done (redesign, 2026-12-25): Hero alt text and card names come from the DB product.
18. ~~**Wellness category missing from navigation.**~~ Done (redesign, 2026-12-25): Wellness added to header, footer and home categories.

### P2: polish

19. ~~**Shop first screen is mostly search bar and filter chips.**~~ Done (redesign, 2026-12-25): Smaller search, chips scroll sideways on phones.
20. ~~**Product-card stars have no number**~~ Done (redesign, 2026-12-25): Card stars show only when real reviews exist.
21. ~~**Home section order.**~~ Done (redesign, 2026-12-25): Promises and ingredients sit above reviews; reviews show an honest empty state.

### After launch: analytics and A/B tests

22. ~~**Add funnel analytics events.**~~ Done (2026-12-25): product view, add to cart, checkout start and order placed (with COD / online) go to the `analytics_events` table. Needs `pnpm db:push` to create the table. No dashboard yet; query with SQL, e.g. `select name, count(distinct session_id) from analytics_events group by name`.
23. **A/B tests, in this order.** ⚠️ At about 2% conversion, detecting a 20% lift needs roughly 20k visitors per variant, so ship items 7–18 as the defaults first.
    1. Sticky Add bar against the current product page. Measure add-to-cart rate.
    2. Home hero with product photo and price against the text-only hero. Measure click-through to a product page.
    3. Delivery and returns block under the Add button, with against without. Measure checkout starts and completed COD orders.
    4. Free-shipping threshold ₹600 against ₹499 (`FREE_SHIP_THRESHOLD` in `packages/core/src/shipping.ts`). Measure average order value and conversion.
    5. "Rated X★ on Flipkart" proof strip against none. Run only if the Flipkart ratings are real.

⚠️ Benchmarks are estimates, since the store has no data yet. D2C beauty in India converts about 1.5–3%, with 75–85% of traffic on phones. COD is often 50–65% of orders, and 20–30% of COD orders come back undelivered.

## UI technical audit (2026-12-24)

Code-level audit of the storefront (`apps/web`, `packages/ui`) for accessibility, performance, responsive behaviour, theming and design anti-patterns. Tap targets and overflow were measured with `scripts/qa-responsive.mjs` (96 route × viewport combinations, 320–768px). Score: **12/20** (Accessibility 2, Performance 2, Responsive 3, Theming 3, Anti-patterns 2). Fake reviews (item 7), the before/after section (item 8), the sticky Add bar (item 13) and the unused WhatsApp button (item 5) are already listed above and are not repeated here.

### P1: fix before launch

24. ~~**Screen readers hear no errors or confirmations.**~~ Done (redesign, 2026-12-25): Every form message uses `role="alert"`; checkout marks the failing field `aria-invalid` with `aria-describedby` and focuses it; Add to bag announces through `aria-live`.
25. ~~**Cart drawer doesn't manage focus.**~~ Done (redesign, 2026-12-25): Native `<dialog>` with `showModal()`: focus moves in, is trapped, Escape closes, page scroll locks.
26. ~~**Product cards sell sold-out products.**~~ Done (redesign, 2026-12-25): Cards show "Sold out"; cart lines store stock and the steppers stop there (buy box, drawer, cart page).
27. ~~**Home page loads 4.2 MB of PNGs.**~~ Done (2026-12-25): `before.png` and `after.png` deleted.
28. ~~**Images aren't prioritised or sized for the screen.**~~ Done (2026-12-25): `fetchPriority` on the hero and gallery; `srcset`/`sizes` through `/cdn-cgi/image` on cards, gallery, hero and category tiles, switched off until `VITE_IMAGE_RESIZE=1` is set after enabling Cloudflare Images transformations on the zone.
29. ~~**Form field borders are nearly invisible.**~~ Done (redesign, 2026-12-25): Inputs use `line-strong` (3.29:1) on every form.
30. ~~**Coupon input has no label.**~~ Done (redesign, 2026-12-25): Visible "Coupon code" label, message linked with `aria-describedby`.
31. ~~**Tap targets below 44px.**~~ Done (redesign, 2026-12-25): Header icons, drawer and cart steppers, drawer close, chips and breadcrumbs are 44px; checkboxes are 20px with a 44px row.

### P2: next pass

32. ~~**Header nav highlights the wrong links.**~~ Done (redesign, 2026-12-25): Active link matches path + query exactly, with `aria-current`; toggle label switches Open/Close menu.
33. ~~**Checkout errors are styled as success.**~~ Done (redesign, 2026-12-25): Checkout error uses berry.
34. ~~**Checkout inputs mishandle real data.**~~ Done (redesign, 2026-12-25): State is a `<select>` of Indian states; phone strips +91, a leading 0 and non-digits before capping at 10 (shared `normalizeIndianPhone`, also used in signup).
35. ~~**Home hero price is hardcoded.**~~ Done (redesign, 2026-12-25): Hero name and price read from the DB.
36. ~~**No reduced-motion support.**~~ Done (redesign, 2026-12-25): Full `prefers-reduced-motion` block; the three.js hero is skipped too.
37. ~~**Tax copy contradicts itself.**~~ Done (redesign, 2026-12-25): Drawer says "Inclusive of taxes. Delivery calculated at checkout."
38. ~~**Fraunces loads every variable axis.**~~ Done (redesign, 2026-12-25): Fraunces removed; the site uses Host Grotesk only.
39. ~~**Design reads as templated.**~~ Done (redesign, 2026-12-25): All `.eyebrow` labels removed; category tiles have photos; badge `pop` has no overshoot.

### P3: polish

40. ~~**Breadcrumb semantics.**~~ Done (redesign, 2026-12-25): `aria-label="Breadcrumb"`, separators `aria-hidden`.
41. ~~**Gallery thumbnails use `aria-current`.**~~ Done (redesign, 2026-12-25): Thumbnails use `aria-pressed`.
42. ~~**Leftover palette and z-index values.**~~ Done (redesign, 2026-12-25): Palette comments rewritten, neutral shadows, z-index scale (`--z-sticky`, `--z-drawer`, `--z-toast`, `--z-skip`).

### What already works

- No horizontal overflow at any tested width, down to 320px.
- Contrast on the page background (#fdfafa): ink 16.4:1, muted 6.9:1, primary 6.4:1, berry 8.8:1, leaf 6.0:1, input borders 3.3:1.
- Global `:focus-visible` outline, a skip link, and native `<details>` for FAQs.
- Labelled show/hide password toggle; images sit in fixed-ratio boxes, so nothing shifts on load; checkout fields use the right `autoComplete` and `inputMode`.
- Colours come from `@theme` tokens, with almost nothing hardcoded.
