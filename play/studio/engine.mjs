import { roles, roundKind, promptFor } from './prompts.mjs';

export const TURN_TIMEOUT_MS = 120_000;
function requireValue(ok, message) {
  if (!ok) throw new TypeError(message);
}
function count(value, max, name) {
  requireValue(
    Number.isInteger(value) && value >= 1 && value <= max,
    name + ' must be 1–' + max,
  );
}
function stopped() {
  return new DOMException('Panel stopped', 'AbortError');
}
function check(signal) {
  if (signal.aborted) throw signal.reason;
}
function timeout(employee) {
  return new DOMException(
    employee + ' exceeded the 120-second turn limit',
    'TimeoutError',
  );
}

// The timer is installed only when a worker actually takes its next turn.
// Reject even when an adapter fails to honor the abort signal.
async function invoke(generate, input, parent, started) {
  const controller = new AbortController();
  let rejectTurn;
  const cancelled = new Promise((_, reject) => {
    rejectTurn = reject;
  });
  function cancel(reason) {
    rejectTurn(reason);
    controller.abort(reason);
  }
  const abort = () => cancel(parent.reason);
  const expired = () => cancel(timeout(input.employee));
  const elapsed = () => performance.now() - started;
  check(parent);
  parent.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(
    expired,
    Math.max(0, Math.ceil(TURN_TIMEOUT_MS - elapsed())),
  );
  try {
    if (elapsed() >= TURN_TIMEOUT_MS) throw timeout(input.employee);
    let pending;
    try {
      pending = generate({ ...input, signal: controller.signal });
    } catch (error) {
      pending = Promise.reject(error);
    }
    const result = await Promise.race([cancelled, pending]);
    // A synchronous generator can prevent timer delivery until after its return.
    if (elapsed() >= TURN_TIMEOUT_MS) {
      const reason = timeout(input.employee);
      controller.abort(reason);
      throw reason;
    }
    check(parent);
    requireValue(
      typeof result === 'string' && result.trim(),
      input.employee + ' returned no text',
    );
    requireValue(
      result.length <= 32_768,
      input.employee + ' exceeded 32,768 output characters',
    );
    return result.trim();
  } finally {
    clearTimeout(timer);
    parent.removeEventListener('abort', abort);
  }
}

/**
 * Agents receive the same snapshot for a given round. Donna waits for every
 * selected specialist, then receives their work in the user's chosen order.
 * Empty agents runs Donna alone. concurrency=1 also supports single-session
 * local models. The caller supplies all inference and receives plain text.
 */
export async function runPanel({
  brief,
  agents,
  phases = 1,
  phaseGoals = [],
  rounds = 1,
  format = 'md',
  boards = {},
  generate,
  signal,
  onEvent = () => {},
  concurrency = 1,
} = {}) {
  requireValue(
    typeof brief === 'string' && brief.trim() && brief.length <= 4000,
    'Enter a brief of 1–4000 characters',
  );
  requireValue(
    Array.isArray(agents) &&
      (agents.length === 0 || (agents.length >= 2 && agents.length <= 5)),
    'Choose Donna alone or 2–5 specialists',
  );
  const participants = [...agents];
  requireValue(
    new Set(participants).size === participants.length &&
      participants.every(
        (id) =>
          typeof id === 'string' && id !== 'donna' && Object.hasOwn(roles, id),
      ),
    'Select distinct lowercase specialist IDs',
  );
  count(phases, 12, 'phases');
  requireValue(
    Array.isArray(phaseGoals) &&
      phaseGoals.length <= 12 &&
      phaseGoals.every((g) => typeof g === 'string' && g.length <= 240),
    'Use one short goal per phase',
  );
  count(rounds, 5, 'rounds');
  count(concurrency, 5, 'concurrency');
  requireValue(
    typeof format === 'string' && /^\.?[a-zA-Z0-9]{1,16}$/.test(format),
    'Use a file extension without a path',
  );
  format = format.replace(/^\./, '').toLowerCase();
  requireValue(
    boards && typeof boards === 'object' && !Array.isArray(boards),
    'Expected employee boards',
  );
  const notes = {};
  for (const id of [...participants, 'donna']) {
    const value = Object.hasOwn(boards, id) ? boards[id] : '';
    requireValue(
      typeof value === 'string',
      'Expected plain text board for ' + id,
    );
    notes[id] = value;
  }
  requireValue(
    typeof generate === 'function' && typeof onEvent === 'function',
    'Provide generate and onEvent functions',
  );
  if (signal?.aborted) throw stopped();
  const run = new AbortController();
  const abort = () => run.abort(stopped());
  signal?.addEventListener('abort', abort, { once: true });
  const total = phases * rounds * (participants.length + 1);
  let turns = 0;
  const outputs = {},
    handoffs = [];
  try {
    for (let phase = 1; phase <= phases; phase++) {
      for (let round = 1; round <= rounds; round++) {
        const previous = { ...outputs };
        const reports = {};
        async function turn(employee) {
          check(run.signal);
          const { system, user } = promptFor({
            brief,
            employee,
            phase,
            phases,
            round,
            rounds,
            format,
            board: notes[employee],
            participants,
            goal: phaseGoals[phase - 1],
            previous,
            reports,
          });
          const startedAtMs = Date.now();
          const started = performance.now();
          const task = {
            employee,
            phase,
            round,
            turn: ++turns,
            total,
            kind: employee === 'donna' ? 'synthesis' : roundKind(round),
            startedAtMs,
            deadlineMs: startedAtMs + TURN_TIMEOUT_MS,
          };
          const duration = () => Math.round(performance.now() - started);
          try {
            onEvent({ type: 'start', ...task });
            const text = await invoke(
              generate,
              { employee, system, user },
              run.signal,
              started,
            );
            check(run.signal);
            onEvent({
              type: 'complete',
              ...task,
              text,
              durationMs: duration(),
            });
            reports[employee] = text;
          } catch (reason) {
            const error =
              reason instanceof Error || reason instanceof DOMException
                ? reason
                : new Error('Generation failed for ' + employee);
            if (!run.signal.aborted) run.abort(error);
            onEvent({
              type: 'error',
              ...task,
              error: error.message,
              durationMs: duration(),
            });
            throw error;
          }
        }
        let next = 0;
        async function worker() {
          while (next < participants.length && !run.signal.aborted) {
            await turn(participants[next++]);
          }
        }
        await Promise.all(
          Array.from(
            { length: Math.min(concurrency, participants.length) },
            worker,
          ),
        );
        await turn('donna');
        check(run.signal);
        for (const employee of [...participants, 'donna']) {
          const text = reports[employee];
          outputs[employee] = text;
          handoffs.push({ employee, phase, round, text });
        }
      }
    }
    return { text: outputs.donna, outputs, handoffs, turns, format };
  } finally {
    signal?.removeEventListener('abort', abort);
  }
}
