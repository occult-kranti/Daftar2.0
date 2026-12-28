let context,
  enabled = false;
export async function sound(on) {
  if (on) {
    context ??= new AudioContext();
    await context.resume();
  } else await context?.suspend();
  enabled = on;
}
export const variant =
  new URLSearchParams(location.search).get('layout') === 'B' ? 'B' : 'A';
export function track(name) {
  if (localStorage.getItem('daftar.measure') !== 'yes') return;
  const key = 'daftar.' + variant + '.' + name;
  localStorage.setItem(key, String(1 + Number(localStorage.getItem(key))));
}
function stamp(delay, power) {
  const noise = context.createBuffer(
    1,
    Math.floor(context.sampleRate * 0.11),
    context.sampleRate,
  );
  const a = noise.getChannelData(0);
  for (let i = 0; i < a.length; i++)
    a[i] = power * (1 - i / a.length) ** 5 * (Math.random() - 0.5);
  const source = context.createBufferSource(),
    filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1000;
  source.buffer = noise;
  source.connect(filter);
  filter.connect(context.destination);
  source.start(context.currentTime + delay);
}
export function feedback(action, job) {
  if (!job) return;
  track(action);
  if (enabled) {
    stamp(0, 0.32);
    if (action === 'accept' || action === 'ship') stamp(0.09, 0.16);
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.querySelector('#map');
  if (job.status === 'blocked' && action === 'approve')
    el.animate(
      [{ translate: '-3px' }, { translate: '3px' }, { translate: '0' }],
      { duration: 130 },
    );
  if (action === 'accept') {
    const bounds = el.getBoundingClientRect();
    for (let i = 0; i < 13; i++) {
      const star = document.body.appendChild(document.createElement('strong'));
      star.textContent = i ? '✦' : '★ +1 XP';
      star.className = 'spark';
      star.style.left = bounds.width / 2 + 'px';
      star.style.top = bounds.top + bounds.height / 2 + 'px';
      const x = i ? Math.cos(i * 2.4) * 85 : 0,
        y = i ? Math.sin(i * 2.4) * 75 - 55 : -80;
      star
        .animate(
          [
            { transform: 'translate(-50%,0) scale(.7)' },
            {
              transform: 'translate(calc(-50% + ' + x + 'px),' + y + 'px)',
              opacity: 1,
              offset: 0.68,
            },
            { opacity: 0, translate: '0 6px' },
          ],
          { duration: 1050, easing: 'ease-out' },
        )
        .finished.finally(() => star.remove());
    }
  }
}
