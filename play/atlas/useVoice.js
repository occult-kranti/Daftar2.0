import { useCallback, useEffect, useRef, useState } from 'react';

const problems = {
  'not-allowed':
    'Microphone access denied. Allow it in site settings or type your message.',
  'service-not-allowed':
    'This browser has disabled speech recognition. You can still type.',
  'audio-capture':
    'No microphone is available. Check your input device or type instead.',
  'no-speech': 'No speech detected. Try again or type your message.',
  'language-not-supported':
    'Your browser cannot recognize this language. You can still type.',
  network:
    'The browser’s speech service could not connect. You can still type.',
  aborted: 'Listening stopped. You can still type.',
};
const fallback = 'Speech recognition failed. Try again or type your message.';
const playbackError =
  'Audio playback failed. You can read the reply in the chat.';
const language = () =>
  navigator.language || document.documentElement.lang || 'en-US';

// No send action here. Even in hands-free mode each turn is a draft for review.
export function useVoice({ onText, onError, handsFree = false }) {
  const browser = typeof window !== 'undefined' ? window : null;
  const Recognition =
    browser?.SpeechRecognition || browser?.webkitSpeechRecognition;
  const supported = Boolean(browser?.isSecureContext && Recognition);
  const canSpeak = Boolean(
    browser?.speechSynthesis && browser?.SpeechSynthesisUtterance,
  );
  const [phase, setPhase] = useState('idle');
  const handlers = useRef();
  handlers.current = { onText, onError, handsFree };
  const session = useRef({});

  const stop = useCallback(() => {
    const old = session.current;
    // Detach first. Native callbacks may arrive during abort, after a permission
    // prompt, or long after a replacement session started.
    session.current = {};
    clearTimeout(old.timer);
    if (old.input) {
      try {
        old.input.abort();
      } catch {
        /* already closed */
      }
    }
    if (old.output) browser.speechSynthesis.cancel();
    setPhase('idle');
  }, [browser]);

  const fail = useCallback(
    (message) => {
      stop();
      handlers.current.onError?.(message);
    },
    [stop],
  );

  const listen = useCallback(() => {
    if (!supported) {
      fail(
        browser?.isSecureContext
          ? 'This browser cannot recognize speech. You can still type.'
          : 'Voice input needs HTTPS or localhost. You can still type.',
      );
      return;
    }
    if (document.hidden) return;
    stop();
    const turn = session.current;
    try {
      const input = new Recognition();
      turn.input = input;
      input.lang = language();
      input.continuous = false;
      input.interimResults = false;
      const finish = () => {
        if (session.current !== turn || turn.finishing) return;
        turn.finishing = true;
        clearTimeout(turn.timer);
        turn.timer = setTimeout(() => {
          if (session.current === turn) fail(problems['no-speech']);
        }, 3500);
        try {
          input.stop();
        } catch {
          fail(fallback);
        }
      };
      turn.finish = finish;
      input.onerror = (e) => {
        if (session.current === turn) fail(problems[e.error] || fallback);
      };
      input.onend = () => {
        if (session.current === turn) fail(problems['no-speech']);
      };
      input.onresult = (event) => {
        if (session.current !== turn) return;
        const text = Array.from(event.results)
          .filter((result) => result.isFinal)
          .map((result) => result[0].transcript.trim())
          .join(' ')
          .trim();
        if (!text) return;
        stop();
        session.current.awaitingReply = handlers.current.handsFree;
        handlers.current.onText(text);
      };
      setPhase('listening');
      turn.timer = setTimeout(finish, 45000);
      input.start();
    } catch (err) {
      fail(
        ['NotAllowedError', 'SecurityError'].includes(err.name)
          ? problems['not-allowed']
          : fallback,
      );
    }
  }, [Recognition, browser, fail, stop, supported]);

  const toggle = useCallback(() => {
    const turn = session.current;
    if (turn.input) turn.finish();
    else if (turn.output || turn.rearming) stop();
    else listen();
  }, [listen, stop]);

  const speak = useCallback(
    (text) => {
      if (typeof text !== 'string' || !text.trim()) return;
      if (!canSpeak)
        return fail('Spoken replies are unavailable in this browser.');
      if (document.hidden) return;
      const rearm = session.current.awaitingReply;
      stop();
      const turn = session.current;
      try {
        const utterance = new browser.SpeechSynthesisUtterance(text.trim());
        utterance.lang = language();
        turn.output = utterance;
        const failed = () => {
          if (session.current === turn && turn.output) fail(playbackError);
        };
        utterance.onerror = failed;
        utterance.onend = () => {
          if (session.current !== turn || !turn.output) return;
          clearTimeout(turn.timer);
          turn.output = null;
          setPhase('idle');
          // Leave a gap for speaker echo. Never start the microphone merely
          // because somebody chose to read an older message aloud.
          if (!rearm || !handlers.current.handsFree) return;
          turn.rearming = true;
          turn.timer = setTimeout(() => {
            if (session.current !== turn) return;
            turn.rearming = false;
            if (handlers.current.handsFree && !browser.speechSynthesis.speaking)
              listen();
          }, 500);
        };
        setPhase('speaking');
        turn.timer = setTimeout(failed, 180000);
        browser.speechSynthesis.speak(utterance);
      } catch {
        fail(playbackError);
      }
    },
    [browser, canSpeak, fail, listen, stop],
  );

  useEffect(() => {
    if (!handsFree) {
      session.current.awaitingReply = false;
      if (session.current.rearming) stop();
    }
  }, [handsFree, stop]);

  useEffect(() => {
    const visibility = () => {
      if (document.hidden) stop();
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', stop);
      stop();
    };
  }, [stop]);

  return {
    listening: phase === 'listening',
    supported,
    toggle,
    speak,
    stop,
    canSpeak,
    speaking: phase === 'speaking',
  };
}
