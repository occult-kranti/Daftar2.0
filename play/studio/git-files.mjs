const secret =
  /github_pat_|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-(?:ant-|proj-)?[a-z0-9_-]{20,}|AKIA[A-Z0-9]{16})\b/i;
const forbidden =
  /^(?:con|aux|nul|prn|lpt\d|com\d|credentials|id_rsa|id_ed25519)(?:\.|$)|\.(?:pem|key|p12|pfx)$/i;
export function snapshot(input) {
  if (!Array.isArray(input) || !input.length || input.length > 40)
    throw Error('Select 1–40 text files.');
  let bytes = 0;
  const seen = new Set(),
    dirs = new Set();
  const files = input.map((item) => {
    const { path, content } = item ?? {};
    if (
      typeof path !== 'string' ||
      path.length > 180 ||
      path.split('/').length > 12 ||
      path
        .split('/')
        .some(
          (part) =>
            !/^[-_a-zA-Z0-9][a-zA-Z0-9._ -]{0,79}$/.test(part) ||
            /[ .]$/.test(part) ||
            forbidden.test(part),
        )
    )
      throw Error(
        'Use relative paths with simple filenames. Hidden files and key files are excluded.',
      );
    const name = path.toLowerCase();
    if (seen.has(name) || dirs.has(name))
      throw Error('Duplicate or conflicting file paths.');
    const parts = name.split('/');
    parts.pop();
    while (parts.length) {
      const directory = parts.join('/');
      if (seen.has(directory))
        throw Error('A file cannot contain another file.');
      dirs.add(directory);
      parts.pop();
    }
    seen.add(name);
    if (
      typeof content !== 'string' ||
      content.length > 262144 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(
        content,
      )
    )
      throw Error('Use plain UTF-8 text, up to 256 KiB per file.');
    if (secret.test(content) || secret.test(path))
      throw Error(
        'Possible credentials detected. Remove them before exporting.',
      );
    const length = new TextEncoder().encode(content).byteLength;
    bytes += length;
    if (length > 262144 || bytes > 1048576)
      throw Error('Limit the export to 256 KiB per file and 1 MiB total.');
    return Object.freeze({ path, content, bytes: length });
  });
  return Object.freeze({ files: Object.freeze(files), bytes });
}

export function destination() {
  const id = crypto.randomUUID();
  return { branch: 'daftar/export-' + id, folder: 'daftar-' + id };
}
