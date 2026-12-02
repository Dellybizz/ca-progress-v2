# Permanent Phase 2 development and UI instructions

These owner-approved instructions apply to all eight Practice packages. Use the supplied Practice visual concepts as the preferred design direction.

## Visual implementation and quality

- Follow the reference hierarchy, layouts, card composition, navigation, information density, spacing, typography, icon placement, interactions and premium finish.
- Use the existing CA Progress design system, brand colours, typography, shared components, dark mode and application architecture. Document any visual adaptation required by accessibility or the design system.
- Keep an efficient, modern academic layout with consistent cards, icons, controls and border radii. Design empty, loading, error and success states with the same care as filled states. Use purposeful interactions and support desktop, tablet and mobile in both themes.
- Keep decorative clutter and placeholder screens out of the shipped experience. Use genuine data for counts, rankings and student statistics. Reuse existing components before creating new ones.

## Development

- Read approved Phase 1 and R1–R4 documentation and verify backend readiness before dependent implementation.
- Use the central repository, answer resolver, classification and applicability services. Preserve authentication, security controls and existing Tests through Phase 3.
- Reuse the existing Notes editor and attachments. Route to question-linked notes through the existing Notes system.
- Record deferred final security checks in [the pre-release checklist](../release/PRE-RELEASE-CHECKLIST.md). Fix defects found during development.
- Work on the assigned package, within its completion gate. Bulk academic content preparation and unnecessary backend rebuilds are outside Phase 2 package scope.

## Visual acceptance and reporting

Capture screenshots of the implemented interface, compare against the supplied visuals, verify desktop and mobile in light and dark themes, and correct visual defects. Check alignment, hierarchy, spacing and interaction quality. Report implementation, screenshots, tests and results, repository paths, commits, decisions, blockers and remaining work. Stop at the assigned package boundary. Technical acceptance requires implementation evidence.
