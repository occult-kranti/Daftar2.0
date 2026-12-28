// Public validation rules are shared by the editor and the authoritative route.
export const providers = {
  cloudflare: ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'],
  supabase: ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'],
};
const protectedNames =
  /^(?:(?:DAFTAR|CF|CLOUDFLARE|WRANGLER|NODE|WORKER|SUPABASE|GITHUB|OPENAI|ANTHROPIC|OAI|NPM|DENO|LD|DYLD|BASH|VITE|NEXT_PUBLIC|PUBLIC|REACT_APP|EXPO_PUBLIC)(?:_|$)|PATH$|HOME$|SHELL$|IFS$|LANG$|DB$|ASSETS$|PORT$|ENV$|USER$|TZ$|SYSTEMROOT$|WINDIR$|DATABASE_URL$|HTTP_PROXY$|HTTPS_PROXY$|NO_PROXY$)/;
export const customName = (n) =>
  typeof n === 'string' &&
  /^[A-Z][A-Z0-9_]{0,63}$/.test(n) &&
  !protectedNames.test(n);
export const workerName = (n) =>
  typeof n === 'string' && /^[a-z0-9][a-z0-9-]{0,62}$/.test(n);
const valid = (v, re) => typeof v === 'string' && re.test(v);
export function invalid(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry))
    return 'Invalid connection.';
  const { name, id, token, url, key, group, value } = entry;
  if (Object.keys(entry).length !== 3) return 'Unexpected fields.';
  if (name === 'cloudflare') {
    if (
      !valid(id, /^[a-f0-9]{32}$/) ||
      !valid(token, /^[a-zA-Z0-9_-]{20,256}$/)
    )
      return 'Use the 32-character Cloudflare account ID and an API token.';
  } else if (name === 'supabase') {
    if (
      !valid(url, /^https:\/\/[a-z0-9]{20}\.supabase\.co$/) ||
      !valid(key, /^sb_publishable_[a-zA-Z0-9_-]{16,256}$/)
    )
      return 'Use the exact https://project-ref.supabase.co URL and a publishable key. Secret and service-role keys are unsupported.';
  } else {
    if (!customName(name))
      return 'Use a non-reserved uppercase variable name, starting with a letter, up to 64 characters.';
    if (!valid(group, /^[A-Za-z][A-Za-z0-9 _-]{0,39}$/))
      return 'Use a service label of up to 40 characters, starting with a letter.';
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.includes('\0') ||
      new TextEncoder().encode(value).length > 4096
    )
      return 'Enter a value of up to 4,096 bytes.';
  }
  return '';
}
export function example(entries) {
  const keys = entries.flatMap(({ name }) =>
    customName(name)
      ? [name]
      : Object.hasOwn(providers, name)
        ? providers[name]
        : [],
  );
  return [...new Set(keys)]
    .sort()
    .map((name) => name + '=REPLACE_ME\n')
    .join('');
}
