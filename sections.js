// Everything below the hero: reveals, sideways programme gallery, enrolment steps, closing picture.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, small = () => innerWidth <= 820 || innerHeight > innerWidth;
const SITE = 'https://omarmohamed-139.github.io/Root-Nursery-/';
const PROGRAMS = [
  ['الخطوات الأولى', 'من 1 إلى 2', 'رعاية فردية ولعب حسي وروتين صحي.', 'programs.html', 'التفاصيل', 'ملعب الحضانة وألعاب الأطفال'],
  ['ما قبل الروضة', 'من 2 إلى 3', 'لغات وحروف وأرقام، بطريقة تفاعلية.', 'programs.html', 'التفاصيل', 'مكعبات عليها حروف كلمة جذور'],
  ['الروضة', 'من 3 إلى 5', 'قراءة وكتابة وأساسيات البرمجة والتفكير المنطقي.', 'programs.html', 'التفاصيل', 'بهو الحضانة ومكتبة الكتب'],
  ['شجرة الحكايات', 'من 1 إلى 5', 'ركن الحكايات على موقع الحضانة.', 'videos.html', 'افتح الحكايات', 'شجرة الحضانة وقت الغروب'],
];
const STEPS = [
  ['الزيارة', 'تعالوا شاهدوا المكان بأنفسكم.', 'جولة في الفصول والملعب والبهو، وإجابة عن كل سؤال قبل أي قرار.', ['جولة في الحضانة', 'لقاء مع الفريق']],
  ['التسجيل', 'خطوات بسيطة ومقعد باسم طفلك.', 'تختارون البرنامج المناسب لعمر طفلكم، وفريقنا يكمل معكم باقي الخطوات.', ['اختيار البرنامج', 'استكمال البيانات']],
  ['أول يوم', 'لعب وأصدقاء من أول ساعة.', 'يتعرف طفلكم على فصله ومعلمته وأصدقائه، ويبدأ يومه باللعب.', ['التعرف على الفصل', 'فن ورياضة وموسيقى']],
  ['المتابعة', 'تعرفون كل جديد عن طفلكم.', 'تقارير منتظمة ومتابعة مستمرة، وبوابة خاصة لأولياء الأمور.', ['تقارير منتظمة', 'بوابة أولياء الأمور']],
];
$('#track').innerHTML = PROGRAMS.map(([n, a, t, l, c, alt], i) => `<article class="sl"><div class="tx"><h3><span>${n}</span></h3><div class="val"><small>العمر بالسنوات</small><span>${a}</span></div><p>${t}</p><a class="more" href="${SITE}${l}">${c}</a></div><div class="cd"><img src="g${i + 1}.jpg" alt="${alt}" loading="lazy"></div></article>`).join('');
$('#steps').innerHTML = STEPS.map(([b, h, p, li]) => `<div class="st"><b>${b}</b><h3 class="rv"><span class="ln"><span>${h}</span></span></h3><p class="up rv">${p}</p><ul class="up rv">${li.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('');
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .2 }); $$('.rv').forEach(e => io.observe(e));

const slides = $$('.sl'), gal = $('#programs'), N = PROGRAMS.length; let on = -1, step = 0;
const pitch = () => innerWidth * (small() ? 1 : .8);
function scramble(el, text, digits) { if (calm) return; const t0 = performance.now(), D = digits ? 800 : 380, G = 'ابتجدرسعفقكلمنهوي'; cancelAnimationFrame(el._r); (function f(t) { const k = clamp((t - t0) / D); el.textContent = k >= 1 ? text : [...text].map((c, i) => digits ? (/\d/.test(c) ? Math.random() * 10 | 0 : c) : c === ' ' || i / text.length < k ? c : G[Math.random() * G.length | 0]).join(''); if (k < 1) el._r = requestAnimationFrame(f); })(t0); }
function size() { gal.style.height = innerHeight + pitch() * (N - 1) * 1.05 + 'px'; }
function gallery() {
  const r = gal.getBoundingClientRect(); if (r.bottom < -100 || r.top > innerHeight + 100) return;
  const p = clamp(-r.top / (gal.offsetHeight - innerHeight)), w = pitch(), x = p * w * (N - 1), rest = small() ? .5 : .37;
  slides.forEach((s, i) => { const sx = x - i * w; s.style.transform = `translate3d(${sx}px,0,0)`; const c = s.querySelector('.cd'), mid = (innerWidth - s.offsetWidth + c.offsetLeft + c.offsetWidth / 2 + sx) / innerWidth, d = mid - rest;
    c.style.transform = calm ? '' : `perspective(${innerWidth * .9}px) rotateY(${clamp(d > 0 ? d * 110 : d * 65, -32, 62)}deg)`; c.style.transformOrigin = d > 0 ? '0 50%' : '100% 50%'; s.querySelector('.tx').style.opacity = clamp(1.05 - Math.abs(sx / w) * 1.3, 0, 1); s.inert = Math.abs(sx) > w * .6; });
  gal.querySelector('.gb i').style.transform = `scaleX(${p})`; const a = Math.round(p * (N - 1));
  if (a !== on && r.top < innerHeight * .5 && r.bottom > innerHeight * .5) { on = a; scramble(slides[a].querySelector('h3 span'), PROGRAMS[a][0]); scramble(slides[a].querySelector('.val span'), PROGRAMS[a][1], true); }
}
const goTo = d => scrollTo({ top: gal.offsetTop + (gal.offsetHeight - innerHeight) * clamp(Math.max(0, on) + d, 0, N - 1) / (N - 1), behavior: calm ? 'auto' : 'smooth' }); $('#pv').onclick = () => goTo(-1); $('#nx').onclick = () => goTo(1);
const pc = $('#pc'), cap = pc.querySelector('span'); cap.textContent = STEPS[0][0];
function steps() {
  const r = $('#journey').getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; let b = 0, m = 1e9;
  $$('.st').forEach((s, i) => { const q = s.getBoundingClientRect(), d = Math.abs(q.top + q.height / 2 - innerHeight / 2); if (d < m) { m = d; b = i; } });
  if (b !== step) { step = b; const im = new Image(); im.alt = ''; im.className = 'w'; im.src = `p${b + 1}.jpg`; pc.insertBefore(im, cap); cap.textContent = STEPS[b][0]; const go = () => { requestAnimationFrame(() => requestAnimationFrame(() => im.classList.add('go'))); setTimeout(() => { if (step === b) [...pc.querySelectorAll('img')].forEach(o => o !== im && o.remove()); }, 520); }; im.decode().then(go, go); }
}
for (let i = 2; i <= 4; i++) new Image().src = `p${i}.jpg`;
function band() { const r = $('#visit').getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0 && !calm) $('#visit img').style.transform = `translate3d(0,${clamp(r.top / innerHeight, -1, 1) * -5}%,0)`; }
const all = () => { gallery(); steps(); band(); }; size(); addEventListener('resize', () => { size(); all(); }); addEventListener('scroll', () => requestAnimationFrame(all), { passive: true }); all();
