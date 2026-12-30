// Page behaviour: opening bars, copy that swaps with the scroll, and the free tour.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, hero = $('#hero'), copies = $$('.copy').map(el => ({ el, r: el.dataset.r.split(',').map(Number) }));
// Arabic letters join, so the blur-in works word by word
copies.forEach(({ el }) => { let n = 0; el.querySelectorAll('h1 span,h2 span').forEach(l => { const w = l.textContent.split(' '); l.textContent = ''; w.forEach((t, i) => { const e = document.createElement('i'); e.textContent = t; e.style.setProperty('--n', n++); l.append(e, i < w.length - 1 ? ' ' : ''); }); }); });
let api = null, opened = false, touring = false, home = 0;
const place = () => clamp(-hero.getBoundingClientRect().top / (hero.offsetHeight - innerHeight) / .9); // a short hold at the end
const ramp = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
function pose(p) {
  copies.forEach(c => c.el.classList.toggle('on', opened && p >= c.r[0] && p <= c.r[1]));
  $('#scrA').style.opacity = 1 - ramp(.46, .6, p); $('#scrB').style.opacity = ramp(.7, .84, p);
  $('#hint').style.opacity = p < .02 && opened ? 1 : 0; $('#bar i').style.transform = `scaleX(${p})`;
}
const onScroll = () => { if (touring) return; if (api) api.paused = hero.getBoundingClientRect().bottom < -40; // the 3D scene rests while it is off screen
  api ? api.scroll(place()) : pose(place()); };
addEventListener('scroll', onScroll, { passive: true });

function flat() { document.body.classList.add('flat'); opened = true; $('#cB').classList.add('on'); $('#bars').hidden = true; }
async function load() {
  try { await document.fonts?.ready; ({ api } = await import('./scene.js')); api.onpose = pose; api.jump(place()); $('#cv').classList.add('on'); window.ready3d = true; }
  catch (e) { console.warn(e); flat(); }
}
// ten tall bars wipe away, right to left
function bars() {
  const c = $('#bars'), x = c.getContext('2d'), N = innerWidth < 820 ? 5 : 10, B = 300, S = innerWidth < 820 ? 90 : 52, T = (N - 1) * S + B, t0 = performance.now() + 120;
  const done = () => { c.hidden = true; opened = true; pose(place()); setTimeout(load, 650); }; if (calm) return done();
  (function tick(now) { const W = c.width = innerWidth, H = c.height = innerHeight, ms = Math.max(0, now - t0); x.fillStyle = '#f4ede4';
    for (let i = 0; i < N; i++) { const p = .5 - .5 * Math.cos(Math.PI * clamp((ms - i * S) / B)); if (p < 1) { const a = Math.round((N - 1 - i) * W / N), b = Math.round((N - i) * W / N); x.fillRect(a, Math.round(p * H), b - a, H); } }
    ms < T ? requestAnimationFrame(tick) : done(); })(performance.now());
}
const gl = document.createElement('canvas').getContext('webgl2'); pose(0);
if (!gl) flat(); else { gl.getExtension('WEBGL_lose_context')?.loseContext(); const im = new Image(); let go = () => { go = () => {}; bars(); }; im.onload = im.onerror = () => go(); im.src = 'start.jpg'; setTimeout(() => go(), 2000); }

// free tour: the same live canvas moves into a full-screen dialog
let from;
$$('.tourb').forEach(b => b.onclick = () => { if (!api) return; from = b; touring = true; home = scrollY; $('#tour').hidden = false; $('#tour').prepend($('#cv')); document.documentElement.style.overflow = 'hidden'; api.paused = false; api.enter(); $('#back').focus(); });
$('#back').onclick = () => { touring = false; $('#tour').hidden = true; $('#fx').hidden = true; $('#fxb').setAttribute('aria-expanded', false); $('#stick').prepend($('#cv')); document.documentElement.style.overflow = ''; scrollTo(0, home); api.leave(); api.jump(place()); onScroll(); from?.focus(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && touring) $('#fx').hidden ? $('#back').click() : $('#fxb').click(); });
