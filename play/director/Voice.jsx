import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  AudioLines,
  Play,
  Square,
  X,
} from 'lucide-react';
import './voice.css';

const problems = {
  'not-allowed':
    'Microphone access denied. Allow the mic in site settings, or type a message.',
  'service-not-allowed':
    'Speech recognition is disabled in this browser. Type a message instead.',
  'audio-capture':
    'No microphone available. Check your input device or type a message.',
  'no-speech': 'No speech detected. Try again or type a message.',
  network:
    'The browser’s speech service could not connect. Try typing instead.',
  'language-not-supported':
    'Your browser cannot recognize this language. Try typing instead.',
  aborted: 'Listening stopped. No message sent.',
};
const fallback = 'Speech recognition failed. Try again or type a message.';
const visible = () => document.visibilityState !== 'hidden';
const language = () =>
  navigator.language || document.documentElement.lang || 'en-US';

export function Voice({ onTranscript, reply, enabled, busy }) {
  const Recognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  const support = window.isSecureContext && !!Recognition;
  const audio = !!window.speechSynthesis && !!window.SpeechSynthesisUtterance;
  const unavailable = !window.isSecureContext
    ? 'Voice input needs HTTPS or localhost. You can still type.'
    : !Recognition
      ? 'This browser cannot recognize speech. Type your message instead.'
      : '';
  const [phase, show] = useState('idle');
  const [info, report] = useState('');
  const [draft, preview] = useState('');
  const [handsFree, setHandsFree] = useState(false);
  const [muted, setMuted] = useState(false);
  const hint = useId();
  // Event handlers can outlive a render, browser permission prompt or even a closed dialog.
  const session = useRef({
    enabled: false,
    busy: false,
    auto: false,
    mute: false,
  });
  const s = session.current;
  const ready = () => s.enabled && !s.busy && visible();
  function auto(value) {
    s.auto = value;
    setHandsFree(value);
    if (!value) clearTimeout(s.resume);
  }
  function cancelInput() {
    const rec = s.rec;
    s.rec = null;
    s.press = null;
    clearTimeout(s.cutoff);
    clearTimeout(s.stopTimer);
    if (rec) {
      rec.onresult = rec.onstart = rec.onend = rec.onerror = null;
      try {
        rec.abort();
      } catch {}
    }
    preview('');
  }
  function cancelOutput() {
    clearTimeout(s.speechTimer);
    if (!s.utterance) return;
    s.utterance = null;
    window.speechSynthesis.cancel();
  }
  function reset(message = '') {
    auto(false);
    cancelInput();
    cancelOutput();
    clearTimeout(s.waitTimer);
    clearTimeout(s.noReply);
    s.noReply = null;
    s.pending = null;
    show('idle');
    report(message);
  }
  function rearm() {
    show('idle');
    if (!s.auto) return;
    clearTimeout(s.resume);
    // Give speakers time to settle before opening the next microphone turn.
    s.resume = setTimeout(() => {
      if (s.auto && ready()) listen();
    }, 500);
  }
  function speak(text) {
    if (!audio || s.mute || !text.trim()) {
      rearm();
      return;
    }
    cancelInput();
    cancelOutput();
    clearTimeout(s.resume);
    try {
      const u = new window.SpeechSynthesisUtterance(text.trim());
      s.utterance = u;
      u.lang = language();
      u.onend = () => {
        if (s.utterance !== u) return;
        s.utterance = null;
        clearTimeout(s.speechTimer);
        rearm();
      };
      u.onerror = () => {
        if (s.utterance === u)
          reset(
            'Audio playback failed. Donna’s reply is available in the chat.',
          );
      };
      show('speaking');
      report('');
      s.speechTimer = setTimeout(() => {
        if (s.utterance === u)
          reset('Playback paused. Read the full reply in chat.');
      }, 180000);
      window.speechSynthesis.speak(u);
    } catch {
      reset('Playback unavailable. Read Donna’s reply in the chat.');
    }
  }
  function submit(text) {
    if (!ready() || s.pending) return;
    const request = { previous: s.reply };
    s.pending = request;
    show('waiting');
    const failed = () => {
      if (s.pending === request)
        reset('No reply received. Check the chat before trying again.');
    };
    s.waitTimer = setTimeout(failed, 125000);
    try {
      const result = s.send(text);
      if (result === false) {
        failed();
        return;
      }
      Promise.resolve(result).catch(failed);
    } catch {
      failed();
    }
  }
  function finish() {
    const rec = s.rec;
    if (!rec || s.ending) return;
    s.ending = true;
    clearTimeout(s.cutoff);
    // Very short presses can end before the user answers the permission prompt.
    if (!s.started) {
      reset('Listening canceled. Hold to talk after allowing the microphone.');
      return;
    }
    show('finishing');
    s.stopTimer = setTimeout(() => {
      if (s.rec === rec) reset('Speech did not finalize. Nothing sent.');
    }, 5000);
    try {
      rec.stop();
    } catch {
      reset('Listening stopped. Nothing sent.');
    }
  }
  function listen() {
    if (!support || !ready() || s.rec || s.pending || s.utterance) return;
    clearTimeout(s.resume);
    report('');
    preview('');
    try {
      const rec = new Recognition();
      s.rec = rec;
      s.ending = false;
      s.started = false;
      rec.lang = language();
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let finalText = '';
      rec.onstart = () => {
        if (s.rec !== rec) return;
        if (!ready()) {
          reset();
          return;
        }
        s.started = true;
        show('listening');
        clearTimeout(s.cutoff);
        s.cutoff = setTimeout(finish, 45000);
      };
      rec.onresult = (e) => {
        if (s.rec !== rec || !ready()) return;
        // Results contain the complete session so far. Rebuild instead of appending repeated partials.
        const all = Array.from(e.results);
        const join = (list) =>
          list
            .map((r) => r[0].transcript.trim())
            .join(' ')
            .trim();
        finalText = join(all.filter((r) => r.isFinal));
        preview(join(all));
      };
      rec.onerror = (e) => {
        if (s.rec === rec) reset(problems[e.error] || fallback);
      };
      rec.onend = () => {
        if (s.rec !== rec) return;
        // Invalidate first so duplicate end callbacks or stale events cannot send again.
        s.rec = null;
        clearTimeout(s.cutoff);
        clearTimeout(s.stopTimer);
        preview('');
        if (!ready()) {
          reset();
          return;
        }
        if (!finalText) {
          reset(problems['no-speech']);
          return;
        }
        submit(finalText);
      };
      show('starting');
      s.cutoff = setTimeout(() => {
        if (s.rec === rec)
          reset('Microphone did not start. Check site permissions.');
      }, 30000);
      rec.start();
    } catch (e) {
      reset(e.name === 'NotAllowedError' ? problems['not-allowed'] : fallback);
    }
  }
  useLayoutEffect(() => {
    s.enabled = enabled;
    s.busy = busy;
    s.reply = reply || '';
    s.send = onTranscript;
    if (!enabled) {
      reset();
      return;
    }
    if (busy) {
      if (s.pending) s.pending.started = true;
      if (s.rec || s.utterance || (s.auto && !s.pending)) reset();
      return;
    }
    if (s.pending && s.reply.trim() && s.reply !== s.pending.previous) {
      s.pending = null;
      clearTimeout(s.waitTimer);
      clearTimeout(s.noReply);
      s.noReply = null;
      speak(s.reply);
    } else if (s.pending?.started && !s.noReply) {
      // A rejected turn or unchanged chat must not replay a previous answer or keep listening.
      const previous = s.pending;
      s.noReply = setTimeout(() => {
        s.noReply = null;
        if (s.pending === previous && !s.busy)
          reset('No new reply to read aloud. Check Donna’s messages.');
      }, 1000);
    }
  }, [enabled, busy, reply, onTranscript]);
  useLayoutEffect(() => {
    const hide = () => {
      if (!visible()) reset();
    };
    const leave = () => reset();
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', leave);
    return () => {
      s.enabled = false;
      s.auto = false;
      s.pending = null;
      clearTimeout(s.resume);
      clearTimeout(s.waitTimer);
      clearTimeout(s.noReply);
      s.noReply = null;
      cancelInput();
      cancelOutput();
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', leave);
    };
  }, []);
  const listening = ['starting', 'listening', 'finishing'].includes(phase);
  const speaking = phase === 'speaking';
  const waiting = busy || phase === 'waiting';
  const canTalk = enabled && support && !waiting && !speaking;
  function press(e) {
    if (e.button !== 0 || !e.isPrimary || !canTalk || handsFree) return;
    if (s.rec) {
      finish();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    s.press = { id: e.pointerId, start: performance.now() };
    listen();
  }
  function release(e) {
    if (s.press?.id !== e.pointerId) return;
    const held = performance.now() - s.press.start;
    s.press = null;
    if (held > 350 && s.rec) finish();
  }
  function toggleMute() {
    s.mute = !s.mute;
    setMuted(s.mute);
    if (s.mute && s.utterance) {
      cancelOutput();
      rearm();
    }
  }
  const status =
    unavailable ||
    info ||
    (!enabled
      ? 'Microphone paused.'
      : waiting
        ? 'Waiting for Donna…'
        : speaking
          ? 'Donna is speaking.'
          : phase === 'starting'
            ? 'Allow microphone access in your browser.'
            : phase === 'finishing'
              ? 'Finishing your message…'
              : listening
                ? 'Listening. Speech sends automatically when you finish.'
                : handsFree
                  ? 'Hands-free is on. Listening will resume shortly.'
                  : 'Hold to talk or tap once. Speech sends when you finish.');
  const MicIcon = !support ? MicOff : listening ? Square : Mic;
  return (
    <div
      className="dv-voice"
      data-phase={phase}
      role="group"
      aria-label="Voice chat"
    >
      <div className="dv-controls">
        <button
          type="button"
          className="dv-mic"
          aria-describedby={hint}
          aria-pressed={listening}
          disabled={!canTalk || handsFree || phase === 'finishing'}
          onPointerDown={press}
          onPointerUp={release}
          onKeyDown={(e) => {
            if (e.repeat && (e.key === 'Enter' || e.key === ' '))
              e.preventDefault();
          }}
          onPointerCancel={() => {
            if (s.press) reset('Voice input canceled.');
          }}
          onClick={(e) => {
            if (e.detail === 0) {
              if (s.rec) finish();
              else listen();
            }
          }}
        >
          <MicIcon />
          {listening ? 'Finish' : 'Talk'}
        </button>
        <button
          type="button"
          className="dv-auto"
          aria-label="Hands-free voice mode"
          aria-pressed={handsFree}
          title={
            handsFree
              ? 'Stop hands-free mode'
              : 'Automatically listen after Donna replies'
          }
          disabled={!handsFree && (!canTalk || listening)}
          onClick={() => {
            if (s.auto) reset('Hands-free mode off.');
            else {
              auto(true);
              listen();
            }
          }}
        >
          <AudioLines />
          Hands-free
        </button>
        {audio && (
          <button
            type="button"
            className="dv-icon"
            title={muted ? 'Unmute Donna' : 'Mute Donna'}
            aria-label="Mute Donna"
            aria-pressed={muted}
            onClick={toggleMute}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
        )}
        {listening ? (
          <button
            type="button"
            className="dv-icon"
            title="Cancel voice input"
            aria-label="Cancel voice input"
            onClick={() => reset('Canceled. Nothing sent.')}
          >
            <X />
          </button>
        ) : (
          audio && (
            <button
              type="button"
              className="dv-icon"
              title={speaking ? 'Stop playback' : 'Read latest reply aloud'}
              aria-label={
                speaking ? 'Stop playback' : 'Read latest reply aloud'
              }
              disabled={!enabled || waiting || !reply?.trim() || muted}
              onClick={() => {
                if (s.utterance) {
                  cancelOutput();
                  rearm();
                } else speak(s.reply);
              }}
            >
              {speaking ? <Square /> : <Play />}
            </button>
          )
        )}
      </div>
      <div id={hint} className="dv-hint" role="status">
        {status}
        {!audio && support ? ' Spoken replies unavailable.' : ''}
      </div>
      {draft && (
        <div className="dv-draft" dir="auto">
          {draft}
        </div>
      )}
      {support && (
        <div className="dv-privacy">
          Your browser may send audio to its speech service.
        </div>
      )}
    </div>
  );
}
