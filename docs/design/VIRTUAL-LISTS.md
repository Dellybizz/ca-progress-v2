# Large lists and content virtualisation 6.02

Use the shared VirtualList for long, flat collections of independently actionable rows. It uses the pinned TanStack React Virtual adapter, stable record keys and measured row heights. The view renders the visible window plus five neighbouring rows on each side. Small collections under 40 entries keep their normal list and tab order.

The list retains the focused row and adjacent rows as the window moves. Positions and total size describe the complete collection to assistive technology. Show all items restores a regular list for browser Find and sequential reading. Virtualisation affects visual rendering only. Keep filtering, authorization, pagination, and record limits in their existing owners.

The first consumers are Practice bookmarks and admin Resources version history. The former already returns up to 50 items and the latter up to 500. Keep grouped Progress, bounded resource pages, chat, special-purpose viewers and drag-and-drop file surfaces on their current rendering paths until their separate navigation, measurement and state requirements can be tested.

[TanStack Virtual React adapter](https://tanstack.com/virtual/latest/docs/framework/react/react-virtual) · [Virtualizer API](https://tanstack.com/virtual/latest/docs/api/virtualizer)
