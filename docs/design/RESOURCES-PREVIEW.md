# Resources design preview

The standalone route is `/resources-preview`. It uses the student shell and
the same published academic catalogue and document access checks as Resources.
The production Resources route continues to own its canonical navigation.
The preview is marked noindex. A scoped composition stylesheet uses central tokens for compact controls and stable card tracks.

| Phase | Reused in the preview |
| --- | --- |
| 1 | CA theme, typography, semantic tokens, icons and utility framework, plus a Storybook story for the composed page. |
| 2 | Student application shell and navigation, adaptive grid, responsive table, and the filter sheet with shared scroll locking. |
| 3 | Page header, buttons, search input, labelled native selectors, cards, table, tabs, menu, tooltip, toast, loading skeleton, empty and error states. |
| 4 | Shared focus and dismiss behavior, browser keyboard and touch controls, and the dnd-kit study list with mouse, touch and keyboard reordering. |

The preview uses the existing catalogue filter and course subject order. PDF
actions open the current viewer through its existing return-link contract.
Videos and academic weightage link to their existing destinations. The study
list lives in component state and resets when the preview is remounted. The
cards reuse the lazy first-page PDF cover renderer and retain its icon fallback. No
catalogue writes, migrations or new dependencies are involved.

Course and material type apply immediately. The shared sheet holds group,
subject, attempt, series, chapter and topic. Applied advanced filters can be removed
from the results without reopening the sheet.

Single-document cards link across the card. Paired documents use separate
clickable first-page thumbnails for questions and answers.
