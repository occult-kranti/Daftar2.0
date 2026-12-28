const preference = 'daftar.theme.v1';
export function theme() {
  const chosen = new URLSearchParams(location.search).get('theme');
  if (['atlas', 'classic'].includes(chosen)) return chosen;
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
