# Global app layout and permanent navigation

The student and operations route groups use the shared AppShell. The layout
follows the sidebar, inset and header/content/footer composition in the shadcn
sidebar-07 block and base sidebar implementation, pinned to
`7d685c2bd1f478c9227ccf762c5724d98d15bbcd`. The MIT notice ships at
`/licenses/shadcn-sidebar-MIT.txt`.

Keep the existing floating student navigation and mobile navigation sheet.
The operations sidebar has an independently scrollable navigation region and
a persistent account footer. Use the central navigation contract for new
destinations and route matching. Both application areas expose the same
keyboard skip link and content landmark. Public pages and immersive viewers
use their existing layouts and route-specific visibility rules.
