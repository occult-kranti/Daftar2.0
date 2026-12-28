import { timingSafeEqual } from 'node:crypto';
const safeToken = /^[A-Za-z0-9_-]{24,128}$/;
const matches = (provided, expected) =>
  safeToken.test(expected ?? '') &&
  provided.length === expected.length &&
  timingSafeEqual(Buffer.from(provided), Buffer.from(expected));

export function actor(req) {
  const h = req.headers;
  const { DAFTAR_MANAGER_TOKEN: manager, DAFTAR_VIEWER_TOKEN: viewer } =
    process.env;
  if (
    h['sec-fetch-site'] &&
    !['same-origin', 'none'].includes(h['sec-fetch-site'])
  )
    return null;
  // Only accept the configured owner-only Cloud portal. Never trust arbitrary proxy origins.
  const portal = process.env.CODEX_PREVIEW_HOST;
  const hosted =
    !!portal &&
    /^[a-z0-9-]+--preview\.chatgpt\.site$/.test(portal) &&
    (h.host === portal ||
      h['x-forwarded-host'] === portal ||
      h.origin === 'https://' + portal);
  if (hosted && h.origin && h.origin !== 'https://' + portal) return null;
  if (
    !hosted &&
    h.origin &&
    h.origin !== (req.socket.encrypted ? 'https://' : 'http://') + h.host
  )
    return null;
  const preview =
    h['x-daftar-viewer'] === '1' ||
    new URLSearchParams(req.url.split('?')[1]).get('viewer') === '1';
  let role = 'manager';
  if (manager !== undefined || viewer !== undefined) {
    const protocols = (h['sec-websocket-protocol'] || '').split(/,\s*/);
    const key =
      h.authorization?.match(/^Bearer (.+)$/)?.[1] ||
      protocols.find((x) => x.startsWith('ticket.'))?.slice(7) ||
      '';
    if (!safeToken.test(key) || manager === viewer) return null;
    if (matches(key, viewer)) role = 'viewer';
    else if (!matches(key, manager)) return null;
  } else if (!hosted) {
    if (
      !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
        req.socket.remoteAddress,
      ) ||
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(h.host) ||
      Object.keys(h).some((name) =>
        /^(forwarded|x-forwarded-|x-real-ip|cf-connecting-ip|via$)/.test(name),
      )
    )
      return null;
  }
  if (preview) role = 'viewer';
  return { id: role, role, workspace: 'local' };
}
