const ASK = {
  what: ['Мрамор, камень', 'Шпон, дерево', 'Искусственный камень', 'МДФ', 'Сталь', 'Стекло', 'Другое'],
  state: ['Новое', 'Есть царапины или пятна', 'Есть сколы', 'Ещё не привезли'],
  worry: ['Пятна', 'Царапины', 'Как выглядит плёнка', 'Цена', 'Оклейка и снятие'],
};
const OWN = { marble: 'Мрамор, камень', wood: 'Шпон, дерево', stone: 'Искусственный камень', mdf: 'МДФ', steel: 'Сталь' };      // стол на первом экране → ответ
const REPLY = {
  'Новое': 'Плёнка закроет его до первой царапины.', 'Есть царапины или пятна': 'Мелкую «паутинку» плёнка скроет. Глубокие царапины лучше сначала отреставрировать.',
  'Есть сколы': 'Сначала понадобится реставрация, потом плёнка.', 'Ещё не привезли': 'Цену подскажем заранее, замер сделаем, когда мебель будет на месте.',
  'Пятна': 'Вино и кофе стираются с плёнки тряпкой с водой.', 'Царапины': 'Мелкие затягиваются сами за 5–10 минут.', 'Как выглядит плёнка': 'Бесплатно приклеим образец на вашу мебель.',
  'Цена': 'От 55 000 тг, с работой.', 'Оклейка и снятие': 'Клеим у вас, столом можно пользоваться в тот же день. Снимаем без следа.',
};

const Q = new URLSearchParams(location.search), root = document.documentElement;
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];

// ── События. Счётчик Метрики: window.YM_ID = номер ──
const ad = Q.get('utm_content') || Q.get('m') || '', code = 'A-' + Math.random().toString(36).slice(2, 6).toUpperCase();
const track = (name, data = {}) => { (window.dataLayer ??= []).push({ event: name, ...data, ad }); window.ym?.(window.YM_ID, 'reachGoal', name, data); };

const got = {}, read = [];
let sample = false, at = 'top';                                  // sample: заявку открыли с экрана «Образец»
const list = q => [].concat(got[q] ?? []);
for (const box of $$('.ask')) for (const text of ASK[box.dataset.q]) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = () => answer(box.dataset.q, text); $('.chips', box).append(b);
}
function mark(q) {
  for (const b of $$(`.ask[data-q="${q}"] .chips button`)) b.setAttribute('aria-pressed', list(q).includes(b.textContent));
  for (const o of $$(`.ask[data-q="${q}"]`)) { $('.pick b', o).textContent = list(q).join(', '); o.classList.toggle('got', !!got[q]); }
  for (const r of $$(`.ask[data-q="${q}"] .reply`)) r.textContent = REPLY[list(q)[0]] ?? '';
  if (q === 'what') { for (const f of $$('.reel figure')) f.style.order = list('what').includes(f.dataset.mat) ? -1 : 0; requestAnimationFrame(() => $('.reel').scrollTo({ left: 0, behavior: 'instant' })); }   // свой материал первым
}
function answer(q, text) {
  const l = list(q), off = l.includes(text), next = q === 'what' ? (off ? l.filter(x => x !== text) : [...l, text]) : off ? [] : [text];
  got[q] = next.length ? next : undefined; if (!off) track('answer_' + q, { value: text }); mark(q); compose();
  if (q !== 'what' && !off) setTimeout(() => drop(null, false), 260);                 // один ответ: выбрал, и список закрылся
}
// Человек сам выбрал стол или испортил его: материал запомнен. Стол, который сменился сам, ответом не считаем
let mine = false;
$('.hero').addEventListener('click', e => {
  const b = e.target.closest('.tabs button, .try button'); if (!b) return;
  if (b.dataset.do) track('damage', { value: b.textContent });
  const now = OWN[$('.tabs [aria-pressed="true"]')?.dataset.id]; if (!now || (got.what && !mine)) return;
  mine = true; if (list('what')[0] !== now) { got.what = [now]; track('answer_what', { value: now }); mark('what'); compose(); }
});
function compose() {
  const low = q => list(q).join('; ').toLowerCase().replace('мдф', 'МДФ'), l = ['Здравствуйте! Хочу защитить поверхность плёнкой.'];
  if (got.what) l.push('Что: ' + low('what'));
  if (got.state) l.push('Состояние: ' + low('state'));
  if (got.worry) l.push('Волнует: ' + low('worry'));
  if (sample) l.push('Хочу бесплатный замер и образец на своей мебели.');
  if (read.length) l.push('Читал ответы: ' + read.join(' '));
  l.push('Код: ' + code + (ad ? ' ' + ad : ''));
  $('.send .btn').href = 'https://wa.me/77756604096?text=' + encodeURIComponent(l.join('\n'));
  const n = ['what', 'state', 'worry'].filter(k => got[k]).length;
  $('.dock .btn').textContent = at === 'trial' ? 'Записаться на образец' : 'Узнать цену в WhatsApp';
  $('.dock p').textContent = n === 3 ? 'Все ответы есть' : n ? `Ответов: ${n} из 3` : 'Три коротких вопроса';
}
$$('.faq details').forEach(d => d.addEventListener('toggle', () => { const t = $('summary', d).textContent; if (d.open && !read.includes(t)) { read.push(t); track('faq', { value: t }); compose(); } }));
$$('[data-track]').forEach(a => a.addEventListener('click', () => track(a.dataset.track, { code, what: list('what').join('; '), state: list('state')[0], worry: list('worry')[0] })));

// ── Где человек: нижняя кнопка есть везде, кроме первого экрана и самой заявки ──
const screens = $$('main > section');
function where() {
  let now = screens[0]; for (const s of screens) if (s.getBoundingClientRect().top <= innerHeight * .5) now = s;
  const talk = $('.talk').getBoundingClientRect().top < innerHeight * .8;
  root.classList.toggle('docked', $('.hero').getBoundingClientRect().bottom < innerHeight * .45 && !talk);
  if (now.id !== at) { at = now.id; compose(); track('screen', { value: at }); }
}
addEventListener('scroll', where, { passive: true }); addEventListener('resize', where);

// ── Материалы: раскрыт один ──
$$('.mats button').forEach(b => b.onclick = () => { $$('.mats button').forEach(o => o.setAttribute('aria-expanded', o === b)); track('material', { value: $('b', b).textContent }); });

// ── Каталог на телефоне: стрелки, счётчик, полоса и один лёгкий сдвиг при первом показе ──
{
  const box = $('.films'), li = $$('li', box), [prev, next] = $$('.flip button'), step = () => li[1].offsetLeft - li[0].offsetLeft;
  const now = () => box.scrollLeft >= box.scrollWidth - box.clientWidth - 4 ? li.length - 1 : Math.round(box.scrollLeft / step());
  const show = () => { if (!step()) return; const n = now(); $('.flip b').textContent = n + 1; prev.disabled = n === 0; next.disabled = n === li.length - 1; $('.flip').style.setProperty('--n', n); };
  const go = d => { box.scrollTo({ left: (now() + d) * step(), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); track('film', { value: now() + d + 1 }); };
  prev.onclick = () => go(-1); next.onclick = () => go(1); box.addEventListener('scroll', show, { passive: true }); addEventListener('resize', show); show();
  const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; io.disconnect(); if (!box.scrollLeft) box.classList.add('nudge'); }, { threshold: .5 }); io.observe($('img', box));
}

// ── Вопрос стоит одной кнопкой, по нажатию раскрывается список ответов. Открыт один ──
function drop(ask, on) {
  for (const o of $$('.ask')) { const yes = on && o === ask; o.classList.toggle('open', yes); $('.pick', o).setAttribute('aria-expanded', yes); }
  if (on) setTimeout(() => ask.classList.contains('open') && $('.box', ask).scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 380);   // список целиком на экране
}
$$('.ask').forEach(o => {
  $('.pick', o).onclick = () => drop(o, !o.classList.contains('open')); if ($('.done', o)) $('.done', o).onclick = () => drop(o, false);
  [...$('.chips', o).children].forEach((b, i) => b.style.setProperty('--i', i));
});

// ── Видео: своя кнопка, играет одно ──
$$('.clip').forEach(c => {
  const v = $('video', c), b = $('button', c);
  b.onclick = () => { v.controls = true; v.play(); };
  v.addEventListener('play', () => { c.classList.add('on'); $$('.clip video').forEach(o => o !== v && o.pause()); track('video', { value: c.nextElementSibling.textContent }); });
  v.addEventListener('ended', () => { v.controls = false; c.classList.remove('on'); v.load(); });
});

// ── Заявка поверх экрана ──
const sheet = $('.sheet'), form = $('.form'), home = $('.talk');
function open(e) { e.preventDefault(); if (at === 'trial') sample = true; compose(); drop(null, false); sheet.append(form); sheet.showModal(); sheet.scrollTop = 0; $('.shut').blur(); track('sheet', { value: at }); }
$('.dock .btn').onclick = $('.hero .btn').onclick = open;
$('.shut').onclick = () => sheet.close();
sheet.addEventListener('click', e => e.target === sheet && sheet.close());
sheet.addEventListener('close', () => home.append(form));

if (OWN[Q.get('m')]) { got.what = [OWN[Q.get('m')]]; mine = true; mark('what'); }
compose(); where();
