/** Notes follow the selected study scope, independently of profile metadata updates. */
export function noteStudyScope(contextKey: string, ownerId: string | null | undefined): string {
  if (!ownerId || !contextKey.startsWith(`${ownerId}:`)) return contextKey;
  const context = contextKey.slice(ownerId.length + 1);
  const mode = /^(setup|tentative|invalid):/.exec(context);
  if (mode) return `${ownerId}:${mode[1]}`;
  const selection = /:(foundation|intermediate|final):([^:]+):([^:]+)$/.exec(context);
  return selection ? `${ownerId}${selection[0]}` : contextKey;
}
