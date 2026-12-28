import { envRoute } from './env.mjs';
import { pulse } from './pulse.mjs';
import { route } from '../studio/site-worker.mjs';
import { welcome } from './welcome.mjs';
import { snapshotRoute } from './snapshots.mjs';
const PRIVACY = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Daftar · How the office uses your data</title>
<style>html{background:#123b39;color:#f7f5e8;font:17px/1.6 system-ui,sans-serif}body{margin:5vh auto 10vh;padding:0 6vw;max-width:40rem}a,h2{color:#ffd68a}h1{line-height:1.1;font:700 clamp(2.1rem,6vw,3.8rem)/1.1 Georgia,serif}h2{font-size:1.16rem;margin-top:1.8em}a{font-weight:bold;text-underline-offset:4px}</style></head>
<body><a href="/">← Daftar</a><h1>Who can see your work?</h1>
<h2>Guest play on this device</h2><p>Guest work and the device panel use browser storage. People who share your browser profile can see local history. Clear site data on a shared device. Qwen downloads model files and runs in your browser. Keep the tab open for device work.</p>
<h2>Your signed-in office</h2><p>ChatGPT provides your account identifier and email. Daftar uses the identifier to scope your companies, projects, messages, boards, tasks and usage in Cloudflare D1. Email identifies the site owner. Device records stay separate. Use Account to sign out and to remove provider credentials. Signing out does not delete stored work.</p>
<h2>Paid calls, voice and Git</h2><p>ChatGPT sign-in does not include API credits. Your configured providers bill you directly. Daftar encrypts saved provider credentials before storage and decrypts them on the server for use. Approved calls can send your brief, context, notes, prior handoffs or messages to OpenAI or Anthropic. Voice processing may use your browser vendor's speech service. Approved Git delivery sends the final text file to the private repository you review. Never place passwords or API credentials in your prompts.</p>
<h2>Chat imports and project connections</h2><p>Login identifies you. It cannot read ChatGPT or Claude history. Files are parsed in your browser. Only selected excerpts are saved as notes on Donna’s board. Review them before including them in a brief, snapshot or Git delivery.</p>
<p>Temporary connection values stay in panel memory until you test or save them. Tests send the relevant credentials through Daftar to the named provider. Saved project values are encrypted separately from boards and are never prompt context. A confirmed transfer copies selected values to your chosen Cloudflare Worker. Removing them here does not revoke them there. Rotate credentials at the provider.</p>
<h2>Snapshots and retention</h2><p>Account can save an encrypted copy of a project's boards and completed deliverables to Supabase. Each new backup replaces the previous one for that project. You can delete it in Account. The office server holds the encryption keys. Snapshots exclude chat, credentials and pending tasks. Erasing a board leaves prior handoffs and saved copies intact. Online work persists until removed. Avoid sensitive or regulated content.</p>
<a href="/">Return to the office</a></body></html>`;
const baseHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=(self)',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: https://huggingface.co https://*.huggingface.co https://*.xethub.hf.co https://*.hf.co; worker-src 'self' blob:; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com",
  'Cache-Control': 'private, no-store',
};
const html = (body, req) =>
  new Response(req.method === 'HEAD' ? null : body, {
    headers: { ...baseHeaders, 'Content-Type': 'text/html; charset=utf-8' },
  });
const fail = (status = 404) =>
  new Response(null, { status, headers: baseHeaders });
const snapshots = new Set(
  ['backup', 'backups', 'dropBackup', 'restore'].map(
    (n) => '/api/director/' + n,
  ),
);
export async function web(req, bindings, assets, ctx, remote = fetch) {
  const { pathname, searchParams } = new URL(req.url);
  const identity = req.headers.get('oai-authenticated-user-id')?.trim();
  const env = { ...bindings, DAFTAR_PUBLIC: '1' };
  if (pathname === '/api/director/pulse') return pulse(req, env, remote);
  if (pathname.startsWith('/api/')) {
    if (pathname === '/api/session')
      return Response.json({ signedIn: !!identity }, { headers: baseHeaders });
    if (pathname === '/api/status')
      return Response.json(
        { service: 'daftar', version: 4 },
        { headers: baseHeaders },
      );
    if (snapshots.has(pathname)) return snapshotRoute(req, env, remote);
    if (
      !identity &&
      pathname.startsWith('/api/director/') &&
      pathname !== '/api/director/tick'
    )
      return fail(403);
    if (pathname.startsWith('/api/director/env'))
      return envRoute(req, env, remote);
    return route(req, env, assets, remote, ctx);
  }
  if (!['GET', 'HEAD'].includes(req.method)) return fail(405);
  if (pathname === '/favicon.ico') return fail(204);
  if (pathname === '/privacy') return html(PRIVACY, req);
  if (pathname === '/my-studio') {
    if (
      !identity ||
      !env.DAFTAR_STUDIO ||
      !env.DAFTAR_INBOX ||
      req.headers.get('oai-authenticated-user-email') !== env.DAFTAR_INBOX
    )
      return fail(403);
    return new Response(null, {
      status: 302,
      headers: { ...baseHeaders, Location: env.DAFTAR_STUDIO },
    });
  }
  if (['/', '/guest', '/index.html'].includes(pathname)) {
    // Atlas opens directly. Only a trusted identity can select the
    // account shell, and /guest always stays on this device.
    const guest = pathname === '/guest' || !identity;
    if (
      !identity &&
      pathname !== '/guest' &&
      searchParams.get('theme') === 'classic'
    )
      return html(welcome(), req);
    const shell = await route(
      new Request(new URL('/index.html', req.url)),
      env,
      assets,
    );
    if (!shell.ok) return fail(503);
    const shellMarker = '<meta name="daftar-worker" content="3">';
    const document = await shell.text();
    if (!document.includes(shellMarker)) return fail(503);
    // Mark only the public Site. Private and browser-only builds retain
    // their own default, and an explicit theme link still wins.
    const mode = guest ? '<meta name="daftar-guest" content="1">' : shellMarker;
    return html(
      document.replace(
        shellMarker,
        mode + '<meta name="daftar-default-theme" content="atlas">',
      ),
      req,
    );
  }
  const response = await route(req, env, assets, remote, ctx);
  if (response.ok) {
    response.headers.set('X-Content-Type-Options', 'nosniff');
    if (pathname.endsWith('.js') || pathname.endsWith('.css'))
      response.headers.set('Cache-Control', 'no-cache');
  }
  return response;
}
