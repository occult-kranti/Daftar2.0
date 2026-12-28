// Bind the deployment to the SHA-256 digest of a random 256-bit service
// capability. Neither the capability nor the backup key lives in the source.
const expected = '__BACKUP_ACCESS_DIGEST__';
const fail = (status: number) =>
  Response.json({ error: 'Snapshot request failed' }, { status });
const reply = (body: unknown) =>
  Response.json(body, { headers: { 'cache-control': 'no-store' } });
Deno.serve(async (req: Request) => {
  try {
    if (req.method !== 'POST' || req.headers.has('origin')) return fail(405);
    const key = req.headers.get('x-daftar-backup') || '';
    if (!/^[a-f0-9]{64}$/.test(key)) return fail(401);
    const digest = new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)),
    );
    const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join(
      '',
    );
    if (hex !== expected) return fail(401);
    const { operation, owner, projectId, savedAt, envelope, payload } =
      await req.json();
    if (
      !/^[a-f0-9]{64}$/.test(owner) ||
      !['list', 'save', 'load', 'delete'].includes(operation)
    )
      return fail(400);
    if (
      operation !== 'list' &&
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(projectId)
    )
      return fail(400);
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!service) return fail(503);
    const url = new URL(
      '/rest/v1/daftar_snapshots',
      Deno.env.get('SUPABASE_URL'),
    );
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      apikey: service,
      authorization: 'Bearer ' + service,
    };
    let method = 'GET',
      body: string | undefined;
    if (operation === 'save') {
      if (
        !Number.isSafeInteger(savedAt) ||
        typeof envelope !== 'string' ||
        typeof payload !== 'string' ||
        payload.length > 8400000 ||
        envelope.length > 8192
      )
        return fail(413);
      method = 'POST';
      url.searchParams.set('on_conflict', 'owner_tag,project_id');
      headers.Prefer = 'resolution=merge-duplicates,return=minimal';
      body = JSON.stringify({
        owner_tag: owner,
        project_id: projectId,
        envelope,
        payload,
        saved_at: savedAt,
      });
    } else {
      url.searchParams.set('owner_tag', 'eq.' + owner);
      if (operation !== 'list')
        url.searchParams.set('project_id', 'eq.' + projectId);
      if (operation === 'delete') method = 'DELETE';
      else {
        url.searchParams.set(
          'select',
          operation === 'list'
            ? 'project_id,saved_at,envelope'
            : 'project_id,saved_at,envelope,payload',
        );
        url.searchParams.set('order', 'saved_at.desc');
        url.searchParams.set('limit', operation === 'list' ? '100' : '1');
      }
    }
    const r = await fetch(url, {
      headers,
      method,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(18000),
    });
    if (!r.ok) return fail(502);
    return reply(method === 'GET' ? await r.json() : { ok: true });
  } catch {
    return fail(400);
  }
});
