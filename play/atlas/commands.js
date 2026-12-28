// Intents only. Assignments prefill a review form. confirm:true means the caller
// must ask for a separate confirmation against a resolved item before acting.
function address(input) {
  return input
    .replace(/^(?:hey|hi|hello)[, ]+Donna\b[,:! ]*/i, '')
    .replace(/^Donna\b[,: ]*/i, '')
    .replace(/^(?:please|kindly)[, ]+/i, '')
    .replace(/^(?:can|could|would|will) you (?:please )?/i, '')
    .trim();
}
const clean = (s) =>
  (s || '').trim().replace(/^(?:"(.+)"|“(.+)”)$/, (_, a, b) => a || b);
const task = (s) =>
  clean((s || '').replace(/^(?:the )?(?:task|swarm|run|job)\s+/i, ''));
function delta(direction, distance) {
  const n = Number(distance ?? 240);
  if (!(n > 0 && n <= 4000)) return null;
  switch (direction.toLowerCase()) {
    case 'left':
      return { dx: -n, dy: 0 };
    case 'right':
      return { dx: n, dy: 0 };
    case 'up':
      return { dx: 0, dy: -n };
    case 'down':
      return { dx: 0, dy: n };
  }
}

export function parseCommand(text) {
  if (typeof text !== 'string' || text.length > 8192) return null;
  const line = address(text.trim());
  if (/[?？]["”'! ]*$/.test(line)) return null;
  // Explicit content follows the verb verbatim, including newlines.
  let m = line.match(
    /^(?:(?:add|create|make|write|pin|save|take) (?:a |an )?(?:new )?(?:note|reference)|note|reference)(?:\s*:\s*|\s+)([^\s:][\s\S]*)$/i,
  );
  if (m && !/^note (?:that|how|whether)\b/i.test(line))
    return { type: 'note', text: m[1] };
  m = line.match(
    /^(?:send|assign) (?:a |the )?(?:new )?task to (Daisy|Arthur|Henry|Inez|Nora|Donna)(?:(?:\s*[:,]\s*|\s+to\s+)(\S[\s\S]*))?$/i,
  );
  if (m)
    return { type: 'assign', agent: m[1].toLowerCase(), prefill: m[2] || '' };
  m = line.match(
    /^(?:assign|have|ask|tell|get) (Daisy|Arthur|Henry|Inez|Nora|Donna)(?:\s*[:,]\s*|\s+)(?:to\s+)?(\S[\s\S]*)$/i,
  );
  if (m && !/^to$/i.test(m[2]))
    return { type: 'assign', agent: m[1].toLowerCase(), prefill: m[2] };
  m = line.match(
    /^(?:(?:start|launch|create|run) (?:a |the )?(?:new )?swarm|(?:assign|have|ask) (?:the )?(?:team|swarm))(?:\s*:\s*|\s+(?:to|for|on)\s+)(\S[\s\S]*)$/i,
  );
  if (m) return { type: 'assign', agent: null, prefill: m[1] };

  if (/[\n\r?？]/.test(line)) return null;
  const s = line
    .replace(/[.!]+$/, '')
    .replace(/,? please$/i, '')
    .trim()
    .replace(/\s+/g, ' ');
  if (
    /^(?:queue|prepare|generate|run|create) (?:a |the )?project report$/i.test(
      s,
    )
  )
    return { type: 'report' };
  if (
    (m = s.match(
      /^(?:create|start|add) (?:a )?(?:new )?project(?: called| named)? (.+)$/i,
    )) &&
    clean(m[1])
  )
    return { type: 'createProject', name: clean(m[1]) };
  if (
    (m = s.match(/^(?:set )?zoom (?:to )?(\d+(?:\.\d+)?) ?(%|percent|x)$/i))
  ) {
    const scale = Number(m[1]) / (m[2].toLowerCase() === 'x' ? 1 : 100);
    return scale >= 0.1 && scale <= 8 ? { type: 'zoomTo', scale } : null;
  }
  if (/^(?:help|commands|(?:show|list)(?: me)? (?:the )?commands)$/i.test(s))
    return { type: 'help' };
  if (
    /^(?:(?:zoom to )?fit(?: (?:the )?(?:all|canvas|screen|tasks))?|zoom to fit|show (?:the )?whole canvas|reset (?:view|zoom))$/i.test(
      s,
    )
  )
    return { type: 'fit' };
  if (
    /^(?:tidy(?: up)?|arrange|organize|align)(?: (?:all |the )?(?:tasks|swarms|cards|canvas))?$/i.test(
      s,
    )
  )
    return { type: 'arrange' };
  if (
    /^(?:stop following(?: (?:the )?(?:current |active )?swarm)?|unfollow)$/i.test(
      s,
    )
  )
    return { type: 'unfollow' };
  if (/^follow(?: (?:the )?(?:current |active )?swarm)?$/i.test(s))
    return { type: 'follow', target: '' };
  if ((m = s.match(/^follow (.+)$/i)))
    return { type: 'follow', target: task(m[1]) };
  if (
    (m = s.match(
      /^(?:cent(?:er|re)(?: on)?|focus on|go to|pan to|zoom to) (.+)$/i,
    ))
  )
    return { type: 'center', target: clean(m[1]) };
  if (/^(?:cent(?:er|re)|recent(?:er|re))$/i.test(s)) return { type: 'fit' };
  if ((m = s.match(/^zoom(?: (in|out))?(?: (\d+(?:\.\d+)?)(x|%))?$/i))) {
    const out = m[1]?.toLowerCase() === 'out';
    const n = Number(m[2]);
    const factor = !m[2]
      ? out
        ? 0.8
        : 1.25
      : m[3] === '%'
        ? 1 + (out ? -n : n) / 100
        : out
          ? 1 / n
          : n;
    return factor >= 0.1 && factor <= 8 && factor !== 1
      ? { type: 'zoom', factor }
      : null;
  }
  if (
    (m = s.match(
      /^(?:pan|move|scroll|shift|slide|nudge)(?: (?:the )?(?:camera|view|canvas))? (?:to the )?(left|right|up|down)(?: (?:by )?(\d+)(?: ?(?:px|pixels?))?)?$/i,
    ))
  ) {
    const d = delta(m[1], m[2]);
    return d && { type: 'pan', ...d };
  }
  if (
    (m = s.match(
      /^(?:move|shift|slide|nudge) (?:the )?(task|job|swarm|note|reference) (.+?) (?:to the )?(left|right|up|down)(?: (?:by )?(\d+)(?: ?(?:px|pixels?))?)?$/i,
    ))
  ) {
    const d = delta(m[3], m[4]);
    return (
      d && {
        type: 'move',
        kind: /^(note|reference)$/i.test(m[1]) ? 'note' : 'task',
        target: clean(m[2]),
        ...d,
      }
    );
  }
  if (
    (m = s.match(
      /^(?:(?:show|check|get)(?: me)? (?:the )?)?status(?: (?:of |for |on )?(.+))?$/i,
    ))
  )
    return { type: 'status', target: task(m[1]) };
  if (
    (m = s.match(
      /^(?:show|open|list|view)(?: me)? (?:the |all )?(?:git )?(handoffs?|branches|branch|swarms?)(?: (?:of |for |on )?(.+))?$/i,
    ))
  ) {
    const view = m[1].toLowerCase().startsWith('branch')
      ? 'branch'
      : m[1].toLowerCase().startsWith('handoff')
        ? 'handoffs'
        : 'swarms';
    return { type: 'show', view, target: task(m[2]) };
  }
  if (
    (m = s.match(
      /^(?:(?:switch|change) (?:to (?:project )?|project (?:to )?)|open project )(.+)$/i,
    ))
  )
    return { type: 'project', target: clean(m[1]) };
  if ((m = s.match(/^(retry|stop|cancel) (.+)$/i))) {
    if (
      /^(?:following|it|that|this|all|every|everything|talking|answering|doing|using|the following)\b/i.test(
        m[2],
      )
    )
      return null;
    return {
      type: m[1].toLowerCase() === 'retry' ? 'retry' : 'stop',
      target: task(m[2]),
      confirm: true,
    };
  }
  if (
    (m = s.match(
      /^(?:clear|remove|delete) (?:the )?(?:reference|note)(?: (.+))?$/i,
    ))
  )
    return { type: 'clear', target: clean(m[1]), confirm: true };
  return null;
}

const norm = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
const only = (matches) => (matches.length === 1 ? matches[0] : null);
function resolve(rows, target, names) {
  const q = norm(target);
  if (!q || !Array.isArray(rows)) return null;
  if (/^#\d+$/.test(q)) return rows[Number(q.slice(1)) - 1] ?? null;
  const exact = rows.filter((row) =>
    names(row).some((name) => norm(name) === q),
  );
  if (exact.length) return only(exact);
  if (q.length < 2) return null;
  // The first field is an opaque ID. Short fragments buried inside UUIDs
  // should never accidentally resolve to a card or project.
  return only(
    rows.filter((row) => {
      const [id, ...titles] = names(row);
      return (
        (q.length >= 4 && norm(id).startsWith(q)) ||
        titles.some((name) => norm(name).includes(q))
      );
    }),
  );
}

export function resolveJob(rows, target) {
  if (!Array.isArray(rows)) return null;
  if (/^(?:the )?(?:current|active)(?: swarm| run| task| job)?$/i.test(target))
    return only(
      rows.filter((row) =>
        /^(?:queued|working|running|preparing)$/i.test(row.state),
      ),
    );
  return resolve(rows, target, (row) => [row.id, row.title, row.brief]);
}
export function resolveNote(rows, target) {
  return resolve(rows, target, (row) => [
    row.id,
    row.text?.replace(/^\[Atlas\] /, ''),
  ]);
}
export function resolveProject(rows, target) {
  return resolve(rows, target, (row) => [row.projectId, row.name, row.title]);
}
