import React, { useEffect, useRef, useState, useImperativeHandle } from 'react';
import {
  Mic,
  Send,
  Square,
  Volume2,
  VolumeX,
  ChevronDown,
  X,
  MessageCircle,
} from 'lucide-react';
import { useVoice } from './useVoice.js';
import { parseCommand } from './commands.js';
import { Dispatch } from './Dispatch.jsx';

const labels = {
  openai: 'OpenAI',
  anthropic: 'Claude',
  local: 'Local AI',
  device: 'Qwen',
};
const prices = new Set(['openai', 'anthropic']);
const usage =
  'You can say “Start a swarm to review the release”, “Add note test mobile”, “Follow the active swarm”, “Show handoffs”, “Show Git branches”, “Move right”, “Zoom to 120%” or “Fit canvas”.';
export function Donna({
  handle,
  api,
  pid,
  workspace,
  busy,
  run,
  control,
  open,
  addNote,
  covered,
  followed,
  unfollow,
}) {
  const [text, write] = useState(''),
    [visible, show] = useState(false),
    [log, append] = useState([]),
    [prior, history] = useState([]),
    [notice, tell] = useState('');
  const [pending, review] = useState(null),
    [working, wait] = useState(false),
    [provider, prefer] = useState(''),
    [spent, allow] = useState(0),
    [spoken, read] = useState(false),
    [calling, call] = useState(false),
    [deviceReady, ready] = useState(false);
  const input = useRef(),
    tail = useRef(),
    lock = useRef(false),
    abort = useRef(),
    alive = useRef(true),
    loaded = useRef(false);
  const options = [...(workspace?.providers || []), 'device'];
  const mode = options.includes(provider) ? provider : options[0];
  const voice = useVoice({
    handsFree: calling,
    onText(value) {
      if (lock.current || pending) {
        write(value);
        return;
      }
      if (calling) {
        if (!voice.canSpeak) call(false);
        void submit(value, true);
      } else {
        write(value);
        input.current?.focus();
      }
    },
    onError(s) {
      tell(s);
      call(false);
    },
  });
  useEffect(() => {
    alive.current = true;
    const pause = () => {
      if (document.hidden) call(false);
    };
    document.addEventListener('visibilitychange', pause);
    return () => {
      document.removeEventListener('visibilitychange', pause);
      alive.current = false;
      abort.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (covered) {
      voice.stop();
      call(false);
      allow(0);
    }
  }, [covered]);
  useEffect(() => {
    if (!api || !pid || !visible || loaded.current) return;
    loaded.current = true;
    api('messages', { projectId: pid })
      .then((v) => {
        if (alive.current) history(v.messages.slice(-24));
      })
      .catch(() => {
        loaded.current = false;
      });
  }, [pid, visible]);
  useEffect(() => {
    if (visible && tail.current)
      tail.current.scrollTop = tail.current.scrollHeight;
  }, [visible, prior, log, notice]);
  useEffect(() => {
    allow(0);
  }, [mode]);
  function off() {
    call(false);
    voice.stop();
  }
  function hide() {
    off();
    show(false);
    tell('');
    allow(0);
  }
  function focus() {
    if (!pending) {
      show(true);
      input.current?.focus();
    }
  }
  function stage(action) {
    off();
    tell('');
    show(true);
    review({ ...action, key: crypto.randomUUID() });
  }
  useImperativeHandle(handle, () => ({
    focus,
    start: (prefill = '') => stage({ type: 'assign', prefill }),
    action: (type, job) => stage({ type, job }),
    hide,
  }));
  function reply(message, fromVoice = false, who = 'Donna') {
    if (!alive.current || !message) return;
    tell('');
    append((items) => [
      ...items.slice(-39),
      { role: 'donna', text: message, who },
    ]);
    if ((spoken || fromVoice) && voice.canSpeak && !covered)
      voice.speak(message.slice(0, 700));
  }
  async function guarded(fn) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    tell('');
    try {
      await fn();
    } catch (e) {
      if (alive.current) {
        tell(e.message || 'Please try again.');
        off();
      }
    } finally {
      if (alive.current) {
        wait(false);
        lock.current = false;
      }
    }
  }
  async function ask(q, model, heard) {
    let answer;
    if (model === 'device') {
      if (busy)
        throw Error(
          'Qwen is running a task. You can still use canvas commands.',
        );
      const c = new AbortController();
      abort.current = c;
      const { prepareDevice } = await import('../studio/device.js');
      const generate = await prepareDevice(tell, c.signal, __PORTABLE__);
      c.signal.throwIfAborted();
      ready(true);
      tell('Thinking on this device…');
      const context = log
        .slice(-4)
        .map((m) => m.role + ' ' + m.text)
        .join('\n')
        .slice(-800);
      const result = await generate({
        system:
          'You are Donna, a concise project manager. Reply in plain text. Never claim to execute actions. The user can say start a swarm to assign work.',
        user: (workspace?.title || 'My projects') + '\n' + context + '\n' + q,
        signal: AbortSignal.any([c.signal, AbortSignal.timeout(120000)]),
      });
      if (!alive.current) return;
      answer = api
        ? (
            await api('chat', {
              provider: 'device',
              projectId: pid,
              text: q,
              deviceReply: result,
            })
          ).reply
        : result;
    } else {
      if (!api || !pid || !workspace?.providers?.includes(model))
        throw Error('Choose an available chat provider.');
      answer = (
        await api('chat', {
          provider: model,
          projectId: pid,
          text: q,
          consent: prices.has(model),
          notes: false,
        })
      ).reply;
    }
    reply(answer, heard, 'Donna · ' + labels[model]);
  }
  async function submit(value, heard = false) {
    const q = value.trim();
    if (!q || pending || lock.current) return;
    if (q.length > 3000) {
      tell('Keep messages under 3,000 characters.');
      return;
    }
    if (api && !pid) {
      tell('Waiting for the active project.');
      return;
    }
    show(true);
    write('');
    append((rows) => [...rows.slice(-39), { role: 'manager', text: q }]);
    await guarded(async () => {
      const cmd = parseCommand(q);
      if (cmd) {
        if (cmd.type === 'help') return reply(usage, heard);
        if (cmd.type === 'report' && !pid)
          return reply(
            'Sign in to queue a project report. Device tasks stay in this browser.',
            heard,
          );
        if (
          [
            'assign',
            'report',
            'stop',
            'retry',
            'clear',
            'createProject',
          ].includes(cmd.type)
        ) {
          if (['clear', 'stop', 'retry'].includes(cmd.type))
            Object.assign(cmd, await control({ ...cmd, resolve: true }));
          stage(cmd);
          return;
        }
        const result = await control(cmd);
        reply(result, heard);
        return;
      }
      if (/^(?:hi|hey|hello)(?: donna)?[!. ]*$/i.test(q))
        return reply('I’m here. What should we work on?', heard);
      if ((prices.has(mode) && !spent) || (mode === 'device' && !deviceReady)) {
        stage({ type: 'chat', q, model: mode, heard });
        return;
      }
      if (prices.has(mode)) allow((n) => Math.max(0, n - 1));
      await ask(q, mode, heard);
    });
  }
  async function launch(spec) {
    await guarded(async () => {
      const result = await run({ ...spec, id: pending.key });
      review(null);
      reply(result);
    });
  }
  function confirm(count = 1) {
    const cmd = pending;
    return guarded(async () => {
      if (cmd.type === 'chat') {
        if (prices.has(cmd.model)) allow(count - 1);
        review(null);
        await ask(cmd.q, cmd.model, cmd.heard);
      } else {
        const value = await control({ ...cmd, approved: true });
        review(null);
        reply(value);
      }
    });
  }
  function cancel() {
    if (pending?.type === 'chat') write(pending.q);
    review(null);
    tell('');
    off();
  }
  function voiceChat() {
    if (calling || voice.listening || voice.speaking) {
      off();
      return;
    }
    show(true);
    tell('');
    if (text.trim()) {
      tell('Send or clear your draft before starting voice chat.');
      return;
    }
    call(true);
    voice.toggle();
  }
  const confirmation =
    pending &&
    (pending.type === 'chat'
      ? pending.model === 'device'
        ? 'Use Qwen here? The first use downloads about 491 MB. Keep this tab open.'
        : 'Send this message, recent conversation and project context to ' +
          labels[pending.model] +
          '? API charges apply.'
      : pending.type === 'createProject'
        ? 'Create project “' + pending.name + '” here?'
        : pending.type === 'clear'
          ? 'Delete the note “' +
            pending.note?.text.slice(8, 110) +
            '” from Donna’s board?'
          : pending.type === 'retry'
            ? 'Resume “' +
              pending.job?.brief +
              '”? More API calls may be billed.'
            : 'Stop “' +
              pending.job?.brief +
              '”? A call already in progress may still be billed.');
  return (
    <section
      className="dc"
      aria-label="Donna on canvas"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !working) {
          e.stopPropagation();
          if (pending) cancel();
          else {
            hide();
            input.current.blur();
          }
        }
      }}
    >
      {!!followed && !visible && (
        <button className="dc-follow" onClick={unfollow}>
          Following #{followed}
          <X />
        </button>
      )}
      {pending && ['assign', 'report'].includes(pending.type) ? (
        <Dispatch
          key={pending.key}
          intent={pending}
          workspace={workspace}
          api={api}
          pid={pid}
          onStart={launch}
          onCancel={() => {
            cancel();
            show(false);
          }}
          busy={working}
          onAdvanced={(brief) => {
            review(null);
            hide();
            open('Assign', { prefill: brief });
          }}
        />
      ) : pending ? (
        <div className="dc-review">
          <p>{confirmation}</p>
          <div>
            <button disabled={working} onClick={cancel}>
              Cancel
            </button>
            {pending.type === 'chat' && prices.has(pending.model) && (
              <button disabled={working} onClick={() => confirm(10)}>
                Allow 10 replies
              </button>
            )}
            <button
              disabled={working}
              className="ac-primary"
              onClick={() => confirm()}
            >
              {pending.type === 'chat'
                ? pending.model === 'device'
                  ? 'Load Qwen'
                  : 'Allow one call'
                : 'Confirm'}
            </button>
          </div>
        </div>
      ) : null}
      {notice && (
        <div role="status" className="dc-notice">
          {notice}
          <button aria-label="Dismiss message" onClick={() => tell('')}>
            <X />
          </button>
        </div>
      )}
      {!pending && visible && (
        <div className="dc-talk">
          <div className="ac-line">
            <b>Donna</b>
            <select
              aria-label="Chat provider"
              disabled={working || calling}
              value={mode}
              onChange={(e) => {
                prefer(e.target.value);
                allow(0);
              }}
            >
              {options.map((k) => (
                <option key={k} value={k}>
                  {labels[k]}
                  {prices.has(k)
                    ? ' · paid'
                    : k === 'device'
                      ? ' · device'
                      : ''}
                </option>
              ))}
            </select>
            {spent > 0 && (
              <button
                title="Revoke remaining approvals"
                onClick={() => allow(0)}
              >
                {spent} left
              </button>
            )}
            {voice.canSpeak && (
              <button
                title="Read replies aloud"
                aria-label="Spoken replies"
                aria-pressed={spoken}
                onClick={() => {
                  if (spoken) off();
                  read(!spoken);
                }}
              >
                {spoken ? <Volume2 /> : <VolumeX />}
              </button>
            )}
            <button aria-label="Minimize chat" onClick={hide}>
              <ChevronDown />
            </button>
          </div>
          <div
            className="dc-log"
            ref={tail}
            role="log"
            aria-label="Conversation"
          >
            {!log.length && !prior.length && (
              <span className="dc-hint">
                Try “Show swarms”, “Zoom in” or “Add note release plan”.
              </span>
            )}
            {[...prior, ...log].map((m, i) => (
              <p key={i} data-who={m.role}>
                <b>{m.role === 'manager' ? 'You' : m.who || 'Donna'}</b>{' '}
                {m.text}
              </p>
            ))}
            {working && !notice && <p>Working…</p>}
          </div>
        </div>
      )}
      {!pending && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(text);
          }}
          className="dc-write"
        >
          <button
            type="button"
            title="Talk to Donna"
            aria-label="Talk to Donna"
            onClick={focus}
          >
            <MessageCircle />
          </button>
          <textarea
            rows="1"
            ref={input}
            value={text}
            aria-label="Message Donna"
            maxLength={3000}
            placeholder={
              voice.listening
                ? 'Listening…'
                : calling
                  ? 'Voice chat on'
                  : 'Ask Donna…'
            }
            onFocus={() => show(true)}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                submit(text);
              }
            }}
          />
          <button
            type="button"
            aria-label={
              calling || voice.speaking ? 'Stop voice chat' : 'Voice chat'
            }
            className="dc-mic"
            aria-pressed={calling}
            disabled={working && !calling}
            title={
              voice.supported
                ? 'Voice chat · browser speech recognition'
                : 'Voice input unavailable in this browser'
            }
            onClick={voiceChat}
          >
            {calling || voice.speaking ? <Square /> : <Mic />}
          </button>
          <button
            aria-label="Send to Donna"
            className="ac-primary"
            disabled={working || !text.trim()}
          >
            <Send />
          </button>
        </form>
      )}
    </section>
  );
}
