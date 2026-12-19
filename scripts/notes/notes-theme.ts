/** Shared with the Notes editor at build time. "system" inherits CA Progress's active theme. */
export const SITE_APPEARANCE_KEY = 'ca-progress:appearance';
export function resolveNotesTheme(notesTheme: unknown, siteAppearance: string | null, systemDark: boolean): 'light' | 'dark' {
 if (notesTheme === 'light' || notesTheme === 'dark') return notesTheme;
 try {
  const theme = JSON.parse(siteAppearance || 'null')?.theme;
  if (theme === 'light' || theme === 'dark') return theme;
 } catch { /* Missing or corrupt site preference: follow the OS. */ }
 return systemDark ? 'dark' : 'light';
}
