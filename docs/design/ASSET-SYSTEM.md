# CA Progress central asset system

## Source of truth
- `config/assets/catalog.json`: approved asset IDs, category, MIME, dimensions when known, canonical source, Git content fingerprint, size and immutable URL.
- `public/brand`, `public/icons`, `public/onboarding`, `public/providers`, `public/resources-preview`: approved source files and legacy compatible URLs. Add new fonts or illustrations only when reviewed.
- `config/assets/brand-geometry.mjs`: shared approved vector paths and palette, reused by web, native and progress report rendering. SVG derivatives are generated from this geometry; PNG and ICO are separately reviewed derivatives.
- `config/assets/placements.ts`: default logo variants and tones for each semantic context.
- `config/assets/icon-catalog.json`: central semantic icon geometry, provenance, aliases, named dimensions and stroke policy; `components/ui/icon.tsx` is its typed renderer. See [the binding 1.04 icon contract](ICON-SYSTEM.md). Existing names and numeric sizing remain compatible.
- `lib/assets/catalog.ts` and `components/assets/asset-image.tsx`: typed, build-time lookup and image component; no runtime manifest request or database lookup.

## Delivery
Content-addressed copies live under `public/assets/v1/<git-blob-sha>/<source>`. They are ordinary public Cloudflare static assets, with a one-year immutable browser cache. The public manifest at `/assets/manifest.json` and worker manifest are revalidated; asset URLs never change bytes. The native bundle ships the same fingerprinted files, plus compatible onboarding URLs. Only the explicit registry paths may enter the added service-worker cache. No bulk initial download: only the notification icon and badge are precached in addition to existing shell dependencies. Inline UI icons and brand geometry have no image HTTP request.

## Change workflow
1. Obtain approval, provenance and rights. Preserve third-party assets unchanged; use the existing owner-provided brand source and visually verify derivatives.
2. Reuse an asset ID or add a new stable ID, approved source path and metadata in the catalogue. Replace canonical source bytes only after approval. Update the central vector geometry when the brand itself changes and regenerate corresponding SVG/PNG/ICO derivatives together.
3. Run `npm run assets:sync`; generated copies and manifests must be committed with the source changes. Retain prior versioned files for already-open clients and rollbacks; any retirement requires a deliberate retention review.
4. Use `<AssetImage id="illustration.book" alt="" width={112} height={112}/>`, `assetUrl("icon.app192")`, `<BrandLogo placement="desktopNavigation"/>`, or `<Icon name="book" size="normal"/>`. Use native target for installed bundle URLs. Never hardcode fingerprinted paths.
5. Run `npm run assets:check`, full tests, build and live cache-header/visual checks. Verify light/dark themes, mobile fit, contrast, accessibility, notification icons and offline availability. Record any pending native release work.

## Design and placement
Horizontal logo for desktop navigation and authentication; symbol for compact/admin/public navigation and loading; horizontal for offline/error pages. Do not repeat a logo on every feature card. Preserve actual provider logos, not CA Progress replacements. Keep original academic source/answer PDFs and private student files out of public caching. New public artwork is approved and inventoried before use. Use existing CSS design tokens for typography, spacing, semantic colors, surfaces and motion; logo green is independent of the student accent setting.

## Scope and limitations
The catalogue is deployment-versioned, not an editable production database. It does not store account avatars, exam documents, user uploads, authentication data or OCR libraries. Native launcher/splash packaging, OAuth console branding, public social cards and academic document watermark migration remain tracked release tasks. Performance gains are architectural until measured on the live domain. 
