export function resourceViewHref(id: string, label?: string) {
  const path = '/resources/' + encodeURIComponent(id) + '/view';
  if (window.location.pathname !== '/resources') return path;
  const token = crypto.randomUUID();
  try {
    sessionStorage.setItem('ca-resource-return', token);
    window.history.replaceState({...window.history.state, caResourceReturn: token}, '');
  } catch { /* The explicit return URL still works without session storage. */ }
  return path + '?' + new URLSearchParams({
    from: window.location.pathname + window.location.search,
    label: (label || 'Resources').slice(0, 100),
    entry: token,
  });
}
export function resourceReturn(value: string | null) {
  return value && /^\/resources(?:\?[^#\\]*)?$/.test(value) ? value : '/resources';
}
