const preference = 'daftar.theme.v1';
export function theme(search = location.search, page = globalThis.document) {
  const chosen = new URLSearchParams(search).get('theme');
  if (['atlas', 'classic'].includes(chosen)) return chosen;
  if (page?.querySelector('meta[name="daftar-default-theme"][content="atlas"]'))
    return 'atlas';
  try {
    if (localStorage.getItem(preference) === 'atlas') return 'atlas';
  } catch {}
  return 'classic';
}
export function changeTheme(value, running) {
  if (
    running &&
    !confirm('Changing themes stops unfinished device work. Continue?')
  )
    return;
  const next = new URL(location.href);
  next.searchParams.set('theme', value);
  try {
    localStorage.setItem(preference, value);
  } catch {}
  location.assign(next);
}
