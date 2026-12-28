// Anonymous, script-free Atlas entry. Only manifest filenames are interpolated.
const signIn = '/signin-with-chatgpt?returnTo=%2F%3Ftheme%3Datlas';
const team = [
  ['Daisy', 0, 14, 24],
  ['Donna', 6, 44, 24],
  ['Henry', 2, 86, 24],
  ['Inez', 3, 14, 76],
  ['Arthur', 1, 53, 76],
  ['Nora', 4, 86, 76],
];
const mark = `<svg aria-hidden="true" viewBox="0 0 40 40" fill="none" width="38" height="38">
  <path d="M5 4H21L35 13V27L21 36H5Z" stroke="currentColor" stroke-width="3.4"/>
  <path d="M5 4L19 13V27L5 36M19 13H35M19 27H35" stroke="currentColor" stroke-width="2.2"/>
</svg>`;
const arrow = `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12H20M13 5l7 7-7 7"/></svg>`;
const fallback = `<svg class="floor" aria-hidden="true" viewBox="0 0 1000 600" fill="none" stroke="#779184">
 <rect x="2" y="2" width="996" height="596" fill="#e4ebe4" stroke-width="4"/>
 <path d="M300 0v240M700 0v240M300 360v240M700 360v240M0 240h180m70 0h80m70 0h320m70 0h210M0 360h180m70 0h320m70 0h215m70 0h75" stroke-width="7"/>
 <path d="M180 240v-70a70 70 0 0 1 70 70m80 0v-70a70 70 0 0 1 70 70m320 0v-70a70 70 0 0 1 70 70M180 360v70a70 70 0 0 0 70-70m320 0v70a70 70 0 0 0 70-70m215 0v70a70 70 0 0 0 70-70"/>
 ${team.map(([, , x, y]) => `<rect x="${x * 10 - 65}" y="${y < 50 ? 50 : 492}" width="130" height="58" rx="4" fill="#fcfdfa"/>`).join('')}
</svg>`;

export function atlasWelcome(assets = {}) {
  const files = Object.keys(assets);
  const url = (pattern) => {
    const path = files.find((file) => pattern.test(file));
    return path ? '/' + path : '';
  };
  const floor = url(/^atelier(?:-[A-Za-z0-9_-]+)?\.webp$/);
  const faces = url(/^team(?:-[A-Za-z0-9_-]+)?\.webp$/);
  const sans = url(/^dm-sans-latin-wght-normal-[A-Za-z0-9_-]+\.woff2$/);
  const display = url(
    /^space-grotesk-latin-wght-normal-[A-Za-z0-9_-]+\.woff2$/,
  );
  function face(index, initial) {
    const x = ((index % 4) * 100) / 3,
      y = index < 4 ? 0 : 100;
    return `<span class="face" style="background-position:${x}% ${y}%">${faces ? '' : initial}</span>`;
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#f6f7f3">
<title>Daftar · Engineer Atlas</title>
<meta name="description" content="Give Donna a brief, choose AI specialists and review their work from one interactive office floor.">
<style>
${sans ? `@font-face{font-family:DM;src:url("${sans}") format("woff2");font-weight:100 1000;font-display:swap}` : ''}
${display ? `@font-face{font-family:Space;src:url("${display}") format("woff2");font-weight:300 700;font-display:swap}` : ''}
*{box-sizing:border-box}
:root{--paper:#f6f7f3;--ink:#102f2c;--teal:#006c60;--line:#cbd7d0;--mute:#496260;--sans:DM,system-ui,sans-serif;--display:Space,DM,system-ui,sans-serif;--code:ui-monospace,"Courier New",monospace}
body{color:var(--ink);margin:0;background:var(--paper);font:16px/1.48 var(--sans);min-height:100svh;display:flex;flex-direction:column}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(circle,#8ca99d55 .8px,transparent 1px) center/20px 20px;mask-image:linear-gradient(to right,transparent 4%,#0003 28%,black 88%)}
.band{width:min(90%,1400px);margin-inline:auto}
header,footer,.logo,.actions,.entry,.label,figcaption,.me,.switch,.case{display:flex;align-items:center}
header,footer,figcaption{justify-content:space-between}
header{padding:23px 0;border-bottom:1px solid var(--line)}
.logo{font:700 30px/1 var(--display);letter-spacing:-1.7px;gap:10px}
.logo svg{color:var(--teal)}
.logo span{font:600 15px/1 var(--sans);letter-spacing:-.2px;color:var(--mute);border-left:1px solid #b7c8c1;padding:6px 0 6px 19px;margin-left:10px}
a{color:var(--teal);text-decoration:none}
a:focus-visible{outline:3px solid var(--teal);outline-offset:5px}
.switch,footer a{font-size:14px;font-weight:650;min-height:44px;display:inline-flex;align-items:center;gap:6px}
.switch svg{transform:rotate(-45deg);width:16px}
.switch:hover,footer a:hover{text-decoration:underline;text-underline-offset:4px}
main{flex:1;display:grid;align-content:center;gap:clamp(48px,8vh,108px);padding:clamp(58px,8vh,110px) 0 clamp(32px,5vh,68px)}
.hero{display:grid;grid-template-columns:40% 56%;justify-content:space-between;align-items:center}
.label,figcaption,.dimension,.case b{font:600 12px/1.3 var(--code);letter-spacing:.105em;text-transform:uppercase}
.label{gap:10px;color:var(--teal)}
.label::before{content:"";width:29px;height:2px;background:var(--teal)}
h1{font:650 clamp(48px,5.4vw,84px)/1.015 var(--display);letter-spacing:-.055em;margin:22px 0}
h1 span{color:var(--teal)}
p{margin:0}
.intro{font-size:clamp(17px,1.35vw,21px);line-height:1.52;color:#38514d;max-width:39ch;text-wrap:pretty}
.actions{margin:32px 0 14px;gap:11px;flex-wrap:wrap}
.entry{border-radius:11px;background:var(--teal);color:white;border:1px solid var(--teal);min-height:54px;justify-content:center;gap:14px;font-weight:700;padding:0 21px}
.entry:hover{background:#00554a}
.guest{background:#ffffffa6;color:var(--ink);border-color:#a7bcb6}
.guest:hover{background:#e0eee7}
.terms{font-size:14px;color:var(--mute);max-width:49ch}
figure{margin:0 25px 0 0;position:relative;min-width:0;container-type:inline-size}
.drawing{position:relative;aspect-ratio:1619/971;border-radius:6px;background:#e3e7db;box-shadow:0 3px 0 #847e70,0 16px 32px -16px #203d344d;isolation:isolate}
.floor{display:block;width:100%;height:100%;border-radius:inherit}
.dimension{color:#516f67;position:absolute;display:flex;align-items:center;gap:10px;font-size:11px;letter-spacing:.05em;white-space:nowrap}
.dimension::before,.dimension::after{content:"";height:10px;flex:1;background:linear-gradient(#8ba49a,#8ba49a) center/100% 1px no-repeat}
.dimension::before{border-left:1px solid #79988b}
.dimension::after{border-right:1px solid #79988b}
.horizontal{width:100%;bottom:calc(100% + 13px)}
.vertical{top:0;left:calc(100% + 21px);width:59.975cqi;transform-origin:0 50%;transform:translateY(-50%) rotate(90deg)}
.face{display:grid;place-items:center;background-color:#c7eee2;${faces ? `background-image:url("${faces}");` : ''}background-size:400% 200%;border-radius:50%;border:2px solid #fff;width:100%;aspect-ratio:1;box-shadow:0 2px 6px #16261c42}
.station{position:absolute;transform:translate(-50%,-50%);width:max(8%,35px);display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;gap:3px;font-weight:700;font-size:clamp(11px,1.9cqi,15px);line-height:1.3}
.station span:last-child,.me{white-space:nowrap;background:#fffefa;color:#102f2c;border-radius:6px;box-shadow:0 2px 5px #34280b33;padding:3px 9px}
.station .face{border-width:clamp(2px,.45cqi,4px)}
.station:has(.lead) .face{outline:2px solid var(--teal)}
.station span.lead,.me{background:var(--teal);color:white}
.me{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);gap:6px;border-radius:30px;font-weight:700;font-size:clamp(11px,1.8cqi,14px);padding:3px 11px 3px 3px}
.me .face{width:clamp(24px,4.8cqi,40px);border:1px solid #fff}
figcaption{margin-top:18px;color:#526d66;font-size:11px;letter-spacing:.07em}
.case{gap:clamp(22px,4vw,78px);padding-top:24px;border-top:1px solid var(--line)}
.case b{color:var(--teal);min-width:max-content}
.step{display:flex;align-items:center;gap:13px;flex:1}
.step svg{width:26px;height:26px;flex:none;stroke:var(--teal);stroke-width:1.6;fill:none;stroke-linejoin:round;stroke-linecap:round}
.step p{font-size:16px;font-weight:600;line-height:1.32;letter-spacing:-.02em}
.step small{display:block;color:var(--mute);font-size:14px;font-weight:450;margin-top:4px}
footer{padding:13px 0;gap:20px;border-top:1px solid var(--line);font-size:13px;color:var(--mute)}
@media(max-width:1240px){
 .actions{gap:8px}.entry{min-height:50px;font-size:15px;padding:0 13px;gap:8px}
 .case{gap:25px}.step{gap:10px}.step p{font-size:15px}
}
@media(max-width:1020px){
 .actions{align-items:stretch;flex-direction:column;max-width:300px}
 .hero{grid-template-columns:39% 56%}
 h1{font-size:5.15vw}
 .case{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}.case b{grid-column:1/-1}
}
@media(max-width:810px){
 body::before{mask-image:linear-gradient(to bottom,transparent 0%,#0001 25%,black 64%,transparent 94%)}
 header{padding:12px 0}.logo{font-size:25px;gap:6px}.logo svg{width:31px}
 .logo span{margin-left:5px;padding-left:11px;font-size:13px}
 main{padding:34px 0 26px;gap:32px}
 .hero{display:flex;flex-direction:column;gap:0;text-align:center}
 .intro{margin:auto;max-width:40ch;font-size:17px}
 .label{justify-content:center;font-size:11px}.label::after{content:"";width:29px;height:2px;background:var(--teal)}
 h1{font-size:clamp(44px,8.5vw,62px);margin:14px 0 16px}
 .actions{flex-direction:row;justify-content:center;align-items:center;max-width:none;margin:23px 0 12px}
 .terms{margin:auto;font-size:13px}
 figure{width:min(94%,610px);margin:54px 12px 0 0}
 .case{gap:16px}
 .step{align-items:flex-start}.step svg{width:22px;height:22px}
}
@media(max-width:600px){
 .case{grid-template-columns:1fr;gap:22px}
 .case b{margin-bottom:2px}.step{gap:18px}.step p{font-size:17px}.step svg{width:26px;height:26px}
 .horizontal{bottom:calc(100% + 9px)}.vertical{left:calc(100% + 15px)}
 .dimension,figcaption{font-size:10px}
 .station{width:max(10%,30px)}.station span:last-child{padding:2px 6px}
 .entry{font-size:14px;gap:7px;padding:0 12px}
 .switch{font-size:13px}.switch svg{width:14px}
}
@media(max-width:410px){
 .logo span{font-size:12px;max-width:70px;line-height:1.12}
 h1{font-size:11.7vw}.intro{font-size:16px}
 .actions{display:grid;grid-template-columns:1fr;gap:7px}
 .entry{font-size:16px}
 .terms{max-width:35ch}
 figure{margin-top:42px}
}
@media(max-width:355px){.switch .wide{display:none}}
@media(prefers-reduced-motion:no-preference){
 a{transition:background-color .17s ease,color .17s ease}
 .entry svg{transition:transform .2s ease}.entry:hover svg{transform:translateX(3px)}
 .drawing{animation:arrive .45s ease-out both}
 @keyframes arrive{from{transform:translateY(8px);opacity:.65}}
}
</style>
</head>
<body>
<header class="band">
  <div class="logo">${mark}Daftar <span>Engineer Atlas</span></div>
  <a class="switch" href="/?theme=classic"><span>Classic<span class="wide"> office</span></span> ${arrow}</a>
</header>
<main class="band">
  <section class="hero" aria-labelledby="headline">
    <div>
      <div class="label">AI office manager</div>
      <h1 id="headline">Your AI team,<br><span>on one floor.</span></h1>
      <p class="intro">Give Donna a brief and choose your specialists. Follow their handoffs across the office, then review the work they bring back.</p>
      <nav class="actions" aria-label="Enter Daftar">
        <a class="entry" href="${signIn}" target="_top">Sign in with ChatGPT ${arrow}</a>
        <a class="entry guest" href="/guest?theme=atlas">Try Engineer Atlas</a>
      </nav>
      <p class="terms">Guests run Qwen in the browser. Sign in to save projects and return to your team.</p>
    </div>
    <figure>
      <div class="drawing">
        <div aria-hidden="true" class="dimension horizontal">27 000 mm</div>
        <div aria-hidden="true" class="dimension vertical">16 200 mm</div>
        ${floor ? `<img class="floor" width="1619" height="971" src="${floor}" alt="Overhead view of a six-room office" fetchpriority="high">` : fallback}
        ${team.map(([name, index, x, y]) => `<div class="station" style="left:${x}%;top:${y}%">${face(index, name[0])}<span${index === 6 ? ' class="lead"' : ''}>${name}</span></div>`).join('')}
        <div class="me">${face(5, 'Y')}You</div>
      </div>
      <figcaption><span>A–101 &nbsp; / &nbsp; Studio floor</span><span>6 AI teammates</span></figcaption>
    </figure>
  </section>
  <section class="case" aria-label="Example assignment">
    <b>Game launch plan</b>
    <div class="step"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 3H5v18h14V8zm0 0v5h5M8 12h8m-8 4h5"/></svg><p>Brief Donna<small>Outline the release goals.</small></p></div>
    <div class="step"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="8" cy="7" r="3"/><path d="M2 20v-2a6 6 0 0 1 12 0v2m0-16a3 3 0 0 1 0 6m3 3q5 1 5 7"/></svg><p>Pair Daisy with Arthur<small>Review scope and test cases.</small></p></div>
    <div class="step"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12v8h16v-8M12 3v12m-5-5 5 5 5-5"/></svg><p>Collect the plan<small>Download Donna’s final draft.</small></p></div>
  </section>
</main>
<footer class="band"><span>Optional paid AI uses your own API keys.</span><a href="/privacy">Privacy</a></footer>
</body>
</html>`;
}
