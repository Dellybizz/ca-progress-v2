# Accessibility and screen reader support · 4.06

AppShell owns the main landmark and skip link for the student and admin workspace. Routes and shared feature components inside that shell compose their content with headings, named sections and native controls. Standalone renderers own the landmarks of their own documents. The ESLint rule prevents a second main in the shell routes and the migrated components.

Use the production Field controls to associate labels, hints and validation messages with inputs. Supply a concise description to Modal, Drawer or BottomSheet when it explains the purpose or consequences of the dialog. Let headings, lists and controls in complex dialogs retain their own semantics. Radix manages focus inside the dialog and the shared overlay returns it to the opener.

Use LoadingRegion for route and section placeholders. Keep the status text outside the busy visual subtree so assistive technology can read the loading message while placeholder content is updating. Preserve native headings and change the label when the task changes.

Storybook uses the upstream accessibility addon and pinned axe-core 4.13.0. The open overlay, invalid form and loading shell stories also scan their active state before dismissal or recovery. Axe runs in test and preview tooling. Release coverage includes light desktop, dark mobile, system tablet and responsive boundaries.

For acceptance, use keyboard navigation and a screen reader on representative routes. Check skip link focus, tab and Escape behavior, dialog descriptions, validation and async feedback. Record the browser and assistive technology used. Automated scans and browser accessibility trees are complementary evidence. Independent editor surfaces and document contents require renderer-specific checks.

- [Deque axe-core source and license](https://github.com/dequelabs/axe-core)
- [WAI-ARIA landmark patterns](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/)
- [WAI-ARIA modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
