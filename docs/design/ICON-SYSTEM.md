# Central icon and branding system — 1.04

This contract extends DESIGN.md and ASSET-SYSTEM.md, not a second design system.

## Source selection and ownership

The semantic catalogue stores reviewed local geometry, upstream version, source path, source hash and license. Lucide supplies general outline controls and navigation; Tabler supplies suitable file and folder symbols; Phosphor supplies a distinct exam symbol. Preserve the approved existing academic symbols, custom folder illustration, and exact EmbedPDF viewer geometry. One visual identity takes precedence over importing three entire runtime libraries. License notices are in icon-licenses/.

Use `<Icon name="search" size="control" />` with a labeled button. Named dimensions and stroke roles come from the catalogue, exposed by placements.ts. Existing numeric dimensions remain valid compatibility overrides; migrate them deliberately when checking layout. Decorative SVGs are hidden from assistive technology by default, and a meaningful standalone icon needs a label. Inherit currentColor from the semantic UI foreground; never create a separate icon palette. Do not use color alone to convey status.

The viewer adapter continues accepting its existing names and exact geometry while rendering through Icon. The static spreadsheet toolbar uses generated HTML markers (`ca-icon:name:size`) with no runtime request. Changing a canonical geometry or named size affects its consumers; run assets:sync for static output. It does not alter user-authored drawings, embedded documents or chart data.

Use `BrandLogo` for semantic placement and approved variants, and `AssetImage` or `assetUrl` for approved fingerprinted assets. The logo palette and vector geometry come from brand-geometry.mjs, independent of user accent; print geometry consumes the same palette. No new approved logo artwork or placement was introduced in this package. If the actual brand changes, regenerate and visually review all derivatives as required by ASSET-SYSTEM.md.

## Future author workflow

1. Reuse a semantic name for a shared action. Add an alias only if the old action really means the same thing. If a new glyph is needed, choose and verify a compatible upstream icon, record its pinned source and hash, and retain the license. Use reviewed geometry only.
2. Use the shared renderer rather than raw UI SVG, an icon CDN, direct library imports, or a second icon set. Do not introduce a hardcoded logo path. Genuine plots, illustrations and document content are not UI icons; additions to the exception list require a documented reason.
3. Run `npm run assets:sync` then `npm run assets:check`, design checks and normal CI. Verify desktop/mobile sizing, light/dark theme, focus and labels, and loading/loaded viewer chrome. Do not weaken the gate to admit a duplicate icon.
4. Independently rendered first-party HTML can generate registry-backed static SVG markers. Vendor internals, native launcher assets, user documents and independently bundled third-party editors are not rewritten by the React icon renderer; adapt their public integration points without modifying vendor code or changing documents.

No runtime icon package or per-glyph HTTP request is added. The icon catalogue is bundled with the existing renderer. The policy applies to every developer and AI.

## Reference-first review

The catalogue contains actual selected upstream SVG geometry rather than hand-drawn lookalikes, with geometry provenance recorded for every upstream glyph. The minimal renderer is the shared integration layer; importing all three complete icon packages into the browser would duplicate rendering infrastructure and increase client payload without adding required functionality. Existing CA-specific artwork and exact PDF toolbar paths remain deliberate compatibility exceptions. The full Tailwind compiler (1.02) and selected pinned Open Props primitives (1.01) are direct upstream reuse; the old compatibility CSS is not yet fully retired, and migration must be performed with shared layout and visual regression coverage rather than deleting working selectors blindly.
