'use strict';
/* =====================================================================
   Crowns of the Realm – klijent
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const INFO = {
  1: ['Executioner', '⚔️', 'Kad se odigra, uklanja najjaču nezaštićenu protivničku kartu s ove lokacije.'],
  2: ['Spyglass', '🔭', 'Kad si na potezu, vidiš skrivene karte igrača koji još nisu postavili.'],
  3: ['Pilgrim', '🕯️', 'Ako je na Forgotten Keep na kraju runde, donosi +2.'],
  4: ['Duelist', '🤺', 'Pri obračunu zamjenjuje mjesto s kartom neposredno iznad sebe.'],
  5: ['Shapeshifter', '🎭', 'Vrijedi 15 ako ti je jedina karta na lokaciji.'],
  6: ['Iron Guardian', '🛡️', 'Ne mogu ga ukloniti sposobnosti protivničkih karata.'],
  7: ['Diplomat', '🕊️', '+2 na kraju runde ako svaki igrač ima kartu na toj lokaciji.'],
  8: ['Heir', '👑', 'Kraj igre: +2 ako imaš još jednu svoju kartu na istoj lokaciji.'],
  9: ['Squire', '🗡️', 'Kraj igre: +1 ako imaš još jednu svoju kartu na istoj lokaciji.'],
  10: ['Alchemist', '⚗️', 'Plati 2 novčića pri postavljanju da vrijedi 13.'],
  11: ['Royal Banner', '🚩', '+1 ako je među prve dvije karte lokacije na kraju runde.'],
  12: ['War Drummer', '🥁', '+2 ako su na lokaciji zastupljena barem 3 igrača.'],
  13: ['Tax Collector', '💰', 'Kad se odigra, uzima 1 novčić najbogatijem protivniku.'],
  14: ['Champion', '🏆', '+2 ako je najjača karta lokacije na kraju runde.'],
  15: ['The King', '🦁', 'Bez sposobnosti. Vrijednost 15.']
};
const LOCS = [
  { k: 'ironhold', n: 'I. Ironhold', sub: 'Tvrđava željeza', icon: '🏰', lc: '#8aa4c8', lg: '#232a38', num: 0, desc: 'Prvih N karata dobija nagradu' },
  { k: 'golden', n: 'II. Golden Court', sub: 'Zlatni dvor', icon: '🏛️', lc: '#e2b865', lg: '#33291a', num: 1, desc: 'Prvih N karata dobija nagradu' },
  { k: 'forgotten', n: 'III. Forgotten Keep', sub: 'Zaboravljena utvrda', icon: '🕯️', lc: '#a07be0', lg: '#2a2038', num: 2, desc: 'Prvih N karata dobija nagradu' },
  { k: 'arena', n: 'IV. Blood Arena', sub: 'Krvava arena', icon: '⚔️', lc: '#e0524f', lg: '#34191c', desc: 'Najjača +3 • remis: svi +1' },
  { k: 'bazaar', n: 'V. Black Bazaar', sub: 'Crni bazar', icon: '🏺', lc: '#3fb985', lg: '#172a24', desc: 'Svaka karta +2 • najviše karata: bonus +2' }
];
const PH = { selecting: 'Odabir karata', placing: 'Postavljanje', roundEnd: 'Kraj runde', gameover: 'Kraj igre' };

/* ---------------------------------------------------------------- pohrana */
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem(k); } catch { } }
};

/* ---------------------------------------------------------------- zvuk */
const Sfx = (() => {
  let ctx = null, on = store.get('crowns.sound') !== false;
  const ac = () => { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { } } if (ctx?.state === 'suspended') ctx.resume(); return ctx; };
  function tone(f, d = .15, type = 'sine', vol = .08, slide = 0, delay = 0) {
    if (!on) return; const c = ac(); if (!c) return;
    const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + .02);
  }
  function noise(d = .12, vol = .1, freq = 800, delay = 0) {
    if (!on) return; const c = ac(); if (!c) return;
    const n = c.sampleRate * d, b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + delay;
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f).connect(g).connect(c.destination); s.start(t);
  }
  return {
    get on() { return on; }, toggle() { on = !on; store.set('crowns.sound', on); if (on) this.click(); return on; },
    click() { tone(520, .06, 'triangle', .05); },
    pick() { tone(330, .1, 'triangle', .07, 200); tone(660, .12, 'triangle', .05, 0, .06); },
    deal() { noise(.07, .05, 3000); },
    place() { noise(.18, .16, 500); tone(110, .22, 'sine', .16, -50); },
    flip() { noise(.08, .06, 4000); tone(700, .08, 'triangle', .04, 300); },
    coin(up = true) { if (up) { tone(988, .09, 'square', .04); tone(1319, .22, 'square', .04, 0, .08); } else { tone(300, .2, 'sawtooth', .04, -150); } },
    slay() { noise(.3, .18, 1500); tone(180, .3, 'sawtooth', .08, -120); },
    turn() { tone(523, .12, 'triangle', .07); tone(784, .22, 'triangle', .07, 0, .1); },
    banner() { tone(392, .16, 'triangle', .06); tone(587, .3, 'triangle', .06, 0, .12); },
    win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, .35, 'triangle', .08, 0, i * .16)); },
    err() { tone(160, .2, 'sawtooth', .06, -60); }
  };
})();

/* ---------------------------------------------------------------- stanje */
let socket, S = null, session = store.get('crowns.session'), myId = null;
let lastSeq = 0, firstState = true, seenRes = 0, holdRes = null, animating = false, pending = null, prevCur = null;
let chosen = null, boostOn = false, lastPickRect = null, placing = false;
const shown = {};                 // prikazani novčići po igraču
const cardEls = new Map();        // karte na ploči
const handEls = new Map();        // karte u ruci
let pickEl = null, pickId = null;

/* ---------------------------------------------------------------- pomoćno */
const tier = b => b <= 5 ? 't1' : b <= 10 ? 't2' : b <= 14 ? 't3' : 't4';
const colorOf = id => S?.players.find(p => p.id === id)?.color || '#c9a25a';
const nameOf = id => S?.players.find(p => p.id === id)?.name || '';
const me = () => S?.players.find(p => p.id === myId);

function toast(msg, kind = 'err') {
  const t = document.createElement('div'); t.className = 'toast ' + (kind === 'info' ? 'info' : ''); t.textContent = msg;
  $('#toasts').appendChild(t); if (kind !== 'info') Sfx.err(); setTimeout(() => { t.style.opacity = 0; t.style.transition = '.4s'; setTimeout(() => t.remove(), 400); }, 3200);
}
function banner(text, sub = '') {
  const b = $('#banner'); b.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); Sfx.banner();
}
function floatAt(rect, text, color = '#f6dfa6', cls = '') {
  if (!rect) return; const f = document.createElement('div'); f.className = 'fl ' + cls; f.textContent = text; f.style.color = color;
  f.style.left = (rect.left + rect.width / 2 - 14) + 'px'; f.style.top = (rect.top - 6) + 'px'; $('#floaters').appendChild(f); setTimeout(() => f.remove(), 2300);
}
const chipEl = id => $(`.pchip[data-id="${id}"]`);
const chipRect = id => chipEl(id)?.getBoundingClientRect();
function shake() { if (reduced) return; document.body.classList.remove('shake'); void document.body.offsetWidth; document.body.classList.add('shake'); setTimeout(() => document.body.classList.remove('shake'), 520); }

/* ---------------------------------------------------------------- karte */
function buildCard(base, o = {}) {
  const [nm, icon, tx] = INFO[base] || ['?', '?', ''];
  const el = document.createElement('div');
  el.className = `card ${tier(base)}`; el.dataset.base = base; if (o.id) el.dataset.id = o.id;
  el.innerHTML = `<div class="inner"><div class="face"><i class="band"></i><span class="val"></span><span class="art">${icon}</span><span class="nm">${esc(nm)}</span><span class="tx">${esc(tx)}</span><i class="gem"></i><span class="tag"></span><i class="shine"></i></div><div class="back"></div></div>`;
  updateCard(el, o); return el;
}
function updateCard(el, o) {
  const value = o.value ?? +el.dataset.base, eff = o.eff ?? value, sig = `${value}|${eff}|${o.owner}|${o.prot}|${o.boosted}`;
  if (el._sig === sig) return; el._sig = sig;
  $('.val', el).textContent = eff; el.classList.toggle('eff', eff !== value);
  el.classList.toggle('shield', !!o.prot); el.classList.toggle('mine', o.owner === myId);
  if (o.owner) el.style.setProperty('--own', colorOf(o.owner));
  $('.tag', el).textContent = (+el.dataset.base === 4 ? '⇅' : '') + (o.boosted ? '⚗️' : '') + (eff !== value ? '✨' : '');
}

/* tooltip */
document.addEventListener('pointermove', e => {
  const t = $('#tooltip'), c = e.target.closest?.('.card[data-base]');
  if (!c || e.pointerType === 'touch') { if (e.pointerType !== 'touch') t.classList.add('hidden'); return; }
  showTip(c, e.clientX, e.clientY);
});
document.addEventListener('pointerdown', e => {
  const c = e.target.closest?.('.card[data-base]'); if (c && e.pointerType === 'touch') { showTip(c, e.clientX, e.clientY - 80); setTimeout(() => $('#tooltip').classList.add('hidden'), 2600); }
});
function showTip(c, x, y) {
  const t = $('#tooltip'), [nm, icon, tx] = INFO[c.dataset.base];
  t.innerHTML = `<b>${icon} ${esc(nm)}</b>${esc(tx)}`; t.classList.remove('hidden');
  t.style.left = Math.min(innerWidth - 240, x + 16) + 'px'; t.style.top = Math.min(innerHeight - 100, y + 16) + 'px';
}
document.addEventListener('pointerleave', () => $('#tooltip').classList.add('hidden'));

/* 3D nagib karata u ruci */
$('#hand').addEventListener('pointermove', e => {
  const c = e.target.closest('.card'); if (!c || reduced || c.classList.contains('dim')) return;
  const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  c.style.setProperty('--ry', ((x - .5) * 22) + 'deg'); c.style.setProperty('--rx', ((.5 - y) * 18) + 'deg');
  c.style.setProperty('--mx', x * 100 + '%'); c.style.setProperty('--my', y * 100 + '%'); c.classList.add('hov');
});
$('#hand').addEventListener('pointerout', e => { const c = e.target.closest('.card'); if (c) { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); c.classList.remove('hov'); } });

/* ---------------------------------------------------------------- konekcija */
function connect() {
  socket = io({ reconnection: true, reconnectionDelay: 600, reconnectionDelayMax: 4000 });
  socket.on('connect', () => {
    $('#conn').classList.add('hidden');
    if (session) socket.emit('resume', session);
  });
  socket.on('disconnect', () => $('#conn').classList.remove('hidden'));
  socket.on('connect_error', () => $('#conn').classList.remove('hidden'));
  socket.on('joined', d => { myId = d.id; session = { code: d.code, token: d.token }; store.set('crowns.session', session); history.replaceState(null, '', location.pathname); });
  socket.on('resumeFail', () => { session = null; store.del('crowns.session'); resetLocal(); showScreen('Home'); });
  socket.on('kicked', () => { session = null; store.del('crowns.session'); resetLocal(); showScreen('Home'); toast('Ova igra je otvorena u drugom prozoru.'); });
  socket.on('errorMsg', m => { placing = false; toast(m); render(); });
  socket.on('emote', ({ id, e }) => { floatAt(chipRect(id), e, '#fff', 'em'); Sfx.click(); });
  socket.on('state', s => { if (animating) { pending = s; return; } apply(s); });
}
function resetLocal() {
  S = null; myId = null; firstState = true; lastSeq = 0; seenRes = 0; holdRes = null; animating = false; pending = null; chosen = null; boostOn = false;
  cardEls.clear(); handEls.clear(); pickEl = null; pickId = null; for (const k in shown) delete shown[k];
  $$('.row-cards').forEach(r => r.innerHTML = ''); $('#hand').innerHTML = ''; $('#players').innerHTML = ''; $('#pickSlot').innerHTML = '';
  $('#sheet').classList.add('hidden'); closeModal(true);
}

/* ---------------------------------------------------------------- primjena stanja */
function srcRect(pid) {
  if (pid === myId) return ($('#pickSlot .card') || $('#pickSlot'))?.getBoundingClientRect();
  return chipRect(pid);
}
function apply(s) {
  const wasFirst = firstState;
  const evs = wasFirst ? [] : s.events.filter(e => e.seq > lastSeq);
  firstState = false; lastSeq = s.seq;
  if (wasFirst) seenRes = s.resolution?.id || 0;
  const srcs = {};
  evs.forEach(e => { if (e.type === 'place') srcs[e.cardId] = srcRect(e.playerId); if (e.type === 'remove') slay(e.cardId); });
  const prev = S; S = s;
  if (!chosen || !S.you?.hand.some(c => c.id === chosen)) chosen = null;
  placing = false;
  const newRes = s.resolution && s.resolution.id > seenRes ? s.resolution : null;
  if (newRes) { seenRes = newRes.id; holdRes = newRes; animating = true; Object.assign(shown, newRes.pre.coins); }
  render(prev);
  playEvents(evs, srcs);
  if (newRes) runResolution(newRes, evs.some(e => e.type === 'place'));
}

function playEvents(evs, srcs) {
  for (const e of evs) {
    if (e.type === 'place') flyIn(e, srcs[e.cardId]);
    else if (e.type === 'coins') { floatAt(chipRect(e.playerId), (e.delta > 0 ? '+' : '') + e.delta + ' ◈', e.delta > 0 ? '#8ae3b6' : '#ff9d99'); Sfx.coin(e.delta > 0); }
    else if (e.type === 'round') banner(`Runda ${e.round}`, 'Neka počne borba za krunu');
    else if (e.type === 'play') banner(`Potez ${e.n}/3`);
    else if (e.type === 'allPicked') { Sfx.flip(); }
    else if (e.type === 'picked' && e.playerId !== myId) { Sfx.deal(); }
  }
  const cur = S.phase === 'placing' ? S.currentPlayer : null;
  if (cur && cur === myId && prevCur !== myId) { Sfx.turn(); toast('Tvoj red! Postavi kartu.', 'info'); }
  prevCur = cur;
}

function flyIn(e, src) {
  const el = cardEls.get(e.cardId); if (!el) return;
  const loc = $(`.loc[data-k="${e.loc}"]`); loc?.classList.remove('impact'); void loc?.offsetWidth; loc?.classList.add('impact');
  Sfx.place();
  if (reduced || !src) return;
  const to = el.getBoundingClientRect(), dx = src.left + src.width / 2 - (to.left + to.width / 2), dy = src.top + src.height / 2 - (to.top + to.height / 2);
  el.classList.add('landing'); setTimeout(() => el.classList.remove('landing'), 800);
  el.style.zIndex = 20;
  el.animate([
    { transform: `translate(${dx}px,${dy}px) scale(.8) rotate(-14deg)`, opacity: .2 },
    { transform: `translate(${dx * .35}px,${dy * .35 - 40}px) scale(1.5) rotate(5deg)`, opacity: 1, offset: .55 },
    { transform: 'translate(0,0) scale(1.12) rotate(0)', offset: .85 },
    { transform: 'none' }
  ], { duration: 780, easing: 'cubic-bezier(.3,.7,.3,1)' }).onfinish = () => { el.style.zIndex = ''; ringAt(to); };
}
function ringAt(r) {
  if (reduced) return; const d = document.createElement('div');
  Object.assign(d.style, { position: 'fixed', left: r.left + r.width / 2 - 10 + 'px', top: r.top + r.height / 2 - 10 + 'px', width: '20px', height: '20px', borderRadius: '50%', border: '3px solid #f6dfa6', zIndex: 40, pointerEvents: 'none' });
  document.body.appendChild(d); d.animate([{ transform: 'scale(1)', opacity: .9 }, { transform: 'scale(7)', opacity: 0 }], { duration: 600, easing: 'ease-out' }).onfinish = () => d.remove();
}
function slay(id) {
  const el = cardEls.get(id); if (!el) return; cardEls.delete(id);
  el.classList.add('leaving', 'slain'); Sfx.slay(); shake(); setTimeout(() => el.remove(), 900);
}
function collect(id) {
  const el = cardEls.get(id); if (!el) return; cardEls.delete(id);
  el.classList.add('leaving', 'collect'); setTimeout(() => el.remove(), 950);
}
function glow(id) { const el = cardEls.get(id); if (!el) return; el.classList.add('glow'); setTimeout(() => el.classList.remove('glow'), 950); }


/* ---------------------------------------------------------------- dodatni efekti (čestice) */
function burst(x, y, items, n = 14, spread = 120) {
  if (reduced) return;
  for (let i = 0; i < n; i++) {
    const e = document.createElement('span'); e.className = 'burst';
    e.textContent = items[i % items.length];
    const a = Math.random() * Math.PI * 2, d = spread * (.45 + Math.random() * .75);
    e.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 40}px;--rot:${(Math.random() - .5) * 720}deg;--dl:${Math.random() * .18}s;font-size:${14 + Math.random() * 14}px`;
    document.body.appendChild(e); setTimeout(() => e.remove(), 1400);
  }
}
function burstAtLoc(locKey, items, n, spread) {
  const el = $(`.loc[data-k="${locKey}"]`); if (!el) return;
  const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, items, n, spread);
}
const BURSTS = {
  bazaar: [['🪙', '✨', '🪙'], 18, 150], monopoly: [['👑', '🪙', '✨', '💎'], 26, 190],
  arena: [['🔥', '⚔️', '✨'], 14, 130], arenaTie: [['⚔️', '✨'], 8, 100],
  reward: [['✨', '🪙'], 8, 90], ability: [['⭐', '✨'], 7, 80], bonus: [['⭐', '🪙'], 9, 100]
};

/* ---------------------------------------------------------------- obračun runde */
async function runResolution(res, afterPlace) {
  const fast = res.steps.length > 14 ? .6 : 1;
  await sleep(afterPlace ? 1400 : 500);
  banner('Obračun', `Kraj ${res.round}. runde`);
  await sleep(1300);
  for (const st of res.steps) {
    const loc = st.loc && $(`.loc[data-k="${st.loc}"]`);
    if (loc) { loc.classList.remove('impact'); void loc.offsetWidth; loc.classList.add('impact'); }
    (st.cardIds || []).forEach(glow);
    if (st.loc && st.delta > 0 && BURSTS[st.kind]) burstAtLoc(st.loc, ...BURSTS[st.kind]);
    if (st.kind === 'monopoly') { banner('Bazar monopol!', st.text); }
    if (st.playerId && st.delta) {
      shown[st.playerId] = (shown[st.playerId] || 0) + st.delta; setCoinText(st.playerId, shown[st.playerId], true);
      floatAt(chipRect(st.playerId), (st.delta > 0 ? '+' : '') + st.delta + ' ◈', st.delta > 0 ? '#8ae3b6' : '#ff9d99'); Sfx.coin(st.delta > 0);
    } else Sfx.click();
    renderSide();
    await sleep((st.kind === 'ability' || st.kind === 'shape' ? 560 : 800) * fast);
    if (st.remove?.length) { st.remove.forEach(collect); await sleep(420 * fast); }
  }
  await sleep(500);
  holdRes = null; animating = false;
  if (pending) { const p = pending; pending = null; apply(p); } else render();
}

/* ---------------------------------------------------------------- ekrani */
function showScreen(n) {
  for (const x of ['Home', 'Lobby', 'Game']) $('#screen' + x).classList.toggle('hidden', x !== n);
  if (n !== 'Game') { $('#sheet').classList.add('hidden'); }
}

function render() {
  if (!S) { showScreen('Home'); return; }
  if (S.phase === 'lobby') { showScreen('Lobby'); renderLobby(); if (modalKind === 'over') closeModal(true); return; }
  showScreen('Game'); renderGame();
}

function renderLobby() {
  $('#roomCode').textContent = S.code;
  const seats = []; for (let i = 0; i < 4; i++) {
    const p = S.players[i];
    seats.push(p ? `<div class="seat" style="--c:${p.color}"><div class="avatar">${esc(p.name[0]?.toUpperCase() || '?')}</div><div><b>${esc(p.name)}${p.id === myId ? ' (ti)' : ''}</b><small>${p.id === S.hostId ? '👑 Domaćin' : p.ready ? '✅ Spreman' : '⏳ Čeka'}${p.connected ? '' : ' • offline'}</small></div></div>` : `<div class="seat empty">Slobodno mjesto</div>`);
  }
  $('#seats').innerHTML = seats.join('');
  const host = S.hostId === myId, m = me();
  $('#btnStart').classList.toggle('hidden', !host); $('#btnReady').classList.toggle('hidden', host);
  $('#btnReady').textContent = m?.ready ? 'Nisam spreman' : 'Spreman'; $('#btnReady').classList.toggle('on', !!m?.ready);
  const others = S.players.filter(p => p.id !== S.hostId), allReady = others.every(p => p.ready);
  $('#btnStart').disabled = S.players.length < 2 || !allReady; $('#btnStart').classList.toggle('pulse', !$('#btnStart').disabled);
  $('#lobbyHint').textContent = S.players.length < 2 ? 'Čekamo još igrača (potrebno 2–4).' : host ? (allReady ? 'Svi su spremni – pokreni igru!' : 'Čekamo da svi budu spremni.') : 'Domaćin pokreće igru kad su svi spremni.';
}

function renderGame() {
  const board = holdRes ? holdRes.pre.board : S.board;
  // HUD
  $$('.pips:not(.plays) i').forEach((i, n) => { i.className = n + 1 < S.round ? 'done' : n + 1 === S.round ? (S.phase === 'roundEnd' || S.phase === 'gameover' ? 'done' : 'now') : ''; });
  $$('.pips.plays i').forEach((i, n) => { const done = S.phase === 'roundEnd' || S.phase === 'gameover' || n < S.playNumber; i.className = done ? 'done' : n === S.playNumber ? 'now' : ''; });
  const cur = S.phase === 'placing' ? S.players.find(p => p.id === S.currentPlayer) : null, picked = S.players.filter(p => p.hasPicked).length;
  $('#phaseText').textContent = holdRes ? 'Obračun runde…' : S.phase === 'placing' ? (cur?.id === myId ? 'Tvoj red – postavi kartu!' : `Na potezu: ${cur?.name}`) : PH[S.phase];
  $('#phaseSub').textContent = holdRes ? '' : S.phase === 'selecting' ? `${picked}/${S.players.length} igrača je odabralo kartu` : S.phase === 'placing' ? `Postavlja ${S.turn + 1}/${S.players.length}` : '';
  renderPlayers(); syncBoard(board); renderDock(); renderSide(); renderSheet();
}

function setCoinText(pid, v, bump) {
  const c = chipEl(pid); if (!c) return; $('.cv', c).textContent = v;
  if (bump) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
}
const tweens = {};
function tweenCoin(pid, to) {
  clearInterval(tweens[pid]); const from = shown[pid] ?? to;
  if (from === to) { shown[pid] = to; setCoinText(pid, to); return; }
  const dir = to > from ? 1 : -1; tweens[pid] = setInterval(() => {
    shown[pid] += dir; setCoinText(pid, shown[pid], true); if (shown[pid] === to) clearInterval(tweens[pid]);
  }, 140);
}

function renderPlayers() {
  const box = $('#players'), ids = S.players.map(p => p.id);
  $$('.pchip', box).forEach(c => { if (!ids.includes(c.dataset.id)) c.remove(); });
  S.players.forEach(p => {
    let c = chipEl(p.id);
    if (!c) {
      c = document.createElement('div'); c.className = 'pchip'; c.dataset.id = p.id;
      c.innerHTML = `<span class="ordn"></span><div class="avatar"></div><div><div class="nm"></div><div class="st"></div></div><div class="coins"><i class="coin"></i><span class="cv">0</span></div>`;
      box.appendChild(c);
    }
    c.style.setProperty('--c', p.color); $('.avatar', c).style.setProperty('--c', p.color); $('.avatar', c).textContent = p.name[0]?.toUpperCase() || '?';
    $('.nm', c).textContent = p.name + (p.id === myId ? ' (ti)' : '');
    c.classList.toggle('me', p.id === myId); c.classList.toggle('off', !p.connected);
    c.classList.toggle('active', S.phase === 'placing' && S.currentPlayer === p.id && !holdRes);
    const idx = S.turnOrder.indexOf(p.id), ord = $('.ordn', c);
    ord.style.display = S.phase === 'placing' && !holdRes ? '' : 'none'; ord.textContent = idx + 1; ord.classList.toggle('done', idx < S.turn);
    let st = '';
    if (!p.connected) st = '⚠ offline';
    else if (holdRes) st = '';
    else if (S.phase === 'selecting') st = p.hasPicked ? '<span style="color:#8ae3b6">✓ odabrao</span>' : '<span>⏳ bira…</span>';
    else if (S.phase === 'placing') st = S.currentPlayer === p.id ? '<span style="color:#f6dfa6">⚑ postavlja</span>' : idx < S.turn ? '✓ postavio' : '⏳ čeka red';
    else if (S.phase === 'roundEnd') st = p.nextAck ? '✓ spreman' : '…';
    $('.st', c).innerHTML = st + (S.phase === 'selecting' || S.phase === 'placing' ? ` <span title="Karte u ruci">🂠 ${p.handCount}</span>` : '');
    let cb = $('.cback', c);
    if (S.phase === 'selecting' && p.hasPicked && p.id !== myId && !holdRes) { if (!cb) { cb = document.createElement('div'); cb.className = 'card facedown cback'; cb.style.fontSize = '2.2px'; cb.innerHTML = '<div class="inner"><div class="back" style="border-width:2px"></div></div>'; cb.style.width = '22px'; cb.style.height = '30px'; c.appendChild(cb); } }
    else if (cb) cb.remove();
    if (holdRes) setCoinText(p.id, shown[p.id] ?? p.coins);
    else if (shown[p.id] === undefined) { shown[p.id] = p.coins; setCoinText(p.id, p.coins); }
    else tweenCoin(p.id, p.coins);
  });
  // ponovo postavi redoslijed prema S.players
  S.players.forEach((p, i) => { const c = chipEl(p.id); if (box.children[i] !== c) box.insertBefore(c, box.children[i] || null); });
}

/* ---- ploča ---- */
function buildBoardDom() {
  const num = $('#boardNum'), sp = $('#boardSpecial');
  for (const L of LOCS) {
    const d = document.createElement('div'); d.className = 'loc'; d.dataset.k = L.k; d.dataset.icon = L.icon; d.tabIndex = -1;
    d.style.setProperty('--lc', L.lc); d.style.setProperty('--lg', L.lg);
    d.innerHTML = `<div class="loc-head"><div><div class="loc-name">${L.icon} ${L.n}</div><div class="loc-sub">${L.sub}</div></div><div class="loc-desc">${L.desc}</div></div><div class="row-cards" id="row-${L.k}"></div>`;
    (L.num !== undefined ? num : sp).appendChild(d);
  }
}
buildBoardDom();

function measure() { const m = new Map(); cardEls.forEach((el, id) => m.set(id, el.getBoundingClientRect())); return m; }

function rewardClass(v, i, n, li) {
  if (i >= n) return 'out';
  const row = S.rewards[li] || [], max = Math.max(...row);
  return v === max && v >= 4 ? 'hi' : v < 0 ? 'neg' : 'pos';
}

function syncBoard(board) {
  const before = measure(), created = new Set();
  const n = S.players.length;
  for (const L of LOCS) {
    const row = $('#row-' + L.k), cards = board[L.k] || [];
    // ukloni stare
    const want = new Set(cards.map(c => c.id));
    for (const [id, el] of [...cardEls]) if (el.dataset.loc === L.k && !want.has(id)) { el.remove(); cardEls.delete(id); }
    cards.forEach(c => {
      let el = cardEls.get(c.id);
      if (!el) { el = buildCard(c.base, { id: c.id, ...c }); el.classList.add('board'); cardEls.set(c.id, el); created.add(c.id); if (!reduced) el.style.opacity = 0; }
      el.dataset.loc = L.k; updateCard(el, c);
    });
    if (L.num !== undefined) {
      const count = Math.max(n, cards.length), slots = $$('.slot', row);
      while (slots.length < count) { const s = document.createElement('div'); s.className = 'slot'; s.innerHTML = '<div class="rw"></div><div class="body"></div>'; row.appendChild(s); slots.push(s); }
      while (slots.length > count) slots.pop().remove();
      slots.forEach((s, i) => {
        const v = S.rewards[L.num]?.[i], rw = $('.rw', s);
        rw.className = 'rw ' + (v === undefined ? 'out' : rewardClass(v, i, n, L.num)); rw.textContent = i < n && v !== undefined ? `${i + 1}. ${v > 0 ? '+' : ''}${v} ◈` : 'izvan';
        s.classList.toggle('out', i >= n);
        const body = $('.body', s), c = cards[i];
        if (c) { const el = cardEls.get(c.id); if (el.parentNode !== body) body.appendChild(el); } 
        $$('.card:not(.leaving)', body).forEach(x => { if (!c || x.dataset.id !== c.id) x.remove(); });
      });
    } else {
      cards.forEach(c => { const el = cardEls.get(c.id); if (el.parentNode !== row) row.appendChild(el); });
      if (!cards.length && !row.querySelector('.empty')) row.insertAdjacentHTML('beforeend', '<span class="empty" style="color:#786e70;font-style:italic;font-size:12px;align-self:center">Još nema karata</span>');
      if (cards.length) $$('.empty', row).forEach(x => x.remove());
    }
  }
  // fade-in za nove karte (letenje radi flyIn); FLIP za pomaknute
  created.forEach(id => { const el = cardEls.get(id); requestAnimationFrame(() => { el.style.opacity = ''; }); });
  if (!reduced) cardEls.forEach((el, id) => {
    const a = before.get(id); if (!a || created.has(id)) return; const b = el.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
    if (Math.abs(dx) + Math.abs(dy) > 3) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
  // mete za postavljanje
  const can = canPlace();
  $$('.loc').forEach(l => { l.classList.toggle('targetable', can); l.tabIndex = can ? 0 : -1; l.setAttribute('role', can ? 'button' : ''); });
}
const canPlace = () => !!S && !holdRes && !animating && S.phase === 'placing' && S.currentPlayer === myId && !!S.you?.selected && !placing;

function placeAt(k) {
  if (!canPlace()) return; placing = true; Sfx.click();
  socket.emit('placeCard', { location: k, boost: boostOn && S.you.selected.value === 10 });
  boostOn = false; $$('.loc').forEach(l => l.classList.remove('targetable'));
}
$('#boardNum').addEventListener('click', e => { const l = e.target.closest('.loc'); if (l) placeAt(l.dataset.k); });
$('#boardSpecial').addEventListener('click', e => { const l = e.target.closest('.loc'); if (l) placeAt(l.dataset.k); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('loc')) { e.preventDefault(); placeAt(e.target.dataset.k); } });

/* ---- dock / ruka ---- */
function renderDock() {
  const you = S.you, sel = you?.selected, selecting = S.phase === 'selecting' && !holdRes;
  $('#dock').style.display = S.phase === 'gameover' ? 'none' : '';
  // odabrana karta
  const slot = $('#pickSlot');
  if (sel) {
    if (pickId !== sel.id) {
      slot.innerHTML = ''; pickEl = buildCard(sel.value, { id: sel.id, owner: myId }); pickId = sel.id; slot.appendChild(pickEl);
      if (lastPickRect && !reduced) {
        const to = pickEl.getBoundingClientRect(), dx = lastPickRect.left - to.left, dy = lastPickRect.top - to.top;
        pickEl.animate([{ transform: `translate(${dx}px,${dy}px) scale(1.5)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
      } lastPickRect = null; Sfx.pick();
    }
  } else if (pickId) { slot.innerHTML = ''; pickId = null; pickEl = null; }
  slot.classList.toggle('ready', canPlace()); $('#dock').classList.toggle('has-pick', !!sel);
  $('#pickLabel').textContent = sel ? 'Tvoja skrivena karta' : 'Odaberi kartu';
  // info
  const mm = me(), cur = S.players.find(p => p.id === S.currentPlayer);
  let info = '';
  if (holdRes) info = 'Obračun runde u toku…';
  else if (S.phase === 'selecting') info = sel ? `<b>Karta odabrana.</b> Čekamo ostale igrače (${S.players.filter(p => p.hasPicked).length}/${S.players.length})…` : 'Odaberi kartu iz ruke i potvrdi. <b>Protivnici ne vide tvoj izbor.</b>';
  else if (S.phase === 'placing') info = S.currentPlayer === myId ? '<b>Tvoj red!</b> Klikni na lokaciju gdje želiš postaviti kartu.' : `Na potezu je <b>${esc(cur?.name || '')}</b>. Tvoja karta ostaje skrivena dok je ne postaviš.`;
  else if (S.phase === 'roundEnd') info = 'Runda je završena.';
  if (S.phase === 'placing' && S.currentPlayer === myId && sel?.value === 10) {
    const ok = mm.coins >= 2; if (!ok) boostOn = false;
    info += `<br><label class="boost ${boostOn ? 'on' : ''}"><input type="checkbox" id="boostChk" ${boostOn ? 'checked' : ''} ${ok ? '' : 'disabled'}> ⚗️ Plati 2 ◈ → Alchemist vrijedi 13 ${ok ? '' : '(nemaš dovoljno)'}</label>`;
  }
  if (you?.spy) info += `<div class="spy">🔭 <b>Spyglass:</b> ${you.spy.length ? you.spy.map(x => `<span class="sp"><i class="dot" style="width:8px;height:8px;border-radius:50%;background:${x.color}"></i>${esc(x.name)} <b>${x.value}</b></span>`).join('') : 'nema skrivenih karata'}</div>`;
  $('#dockInfo').innerHTML = info;
  const chk = $('#boostChk'); if (chk) chk.onchange = () => { boostOn = chk.checked; chk.closest('.boost').classList.toggle('on', boostOn); };
  // gumb
  const b = $('#btnConfirm'); b.style.visibility = selecting && !sel ? 'visible' : 'hidden'; b.disabled = !chosen; b.classList.toggle('pulse', !!chosen);
  renderHand(selecting && !sel);
}

function renderHand(active) {
  const hand = S.you?.hand || [], box = $('#hand'), ids = new Set(hand.map(c => c.id));
  for (const [id, el] of [...handEls]) if (!ids.has(id)) { el.remove(); handEls.delete(id); }
  let n = 0;
  hand.forEach(c => {
    let el = handEls.get(c.id);
    if (!el) { el = buildCard(c.value, { id: c.id, owner: myId }); el.setAttribute('role', 'button'); el.tabIndex = 0; el.classList.add('deal'); el.style.animationDelay = (n++ * 70) + 'ms'; if (!reduced) Sfx.deal(); setTimeout(() => el.classList.remove('deal'), 1200); handEls.set(c.id, el); }
    el.classList.toggle('sel', chosen === c.id); el.classList.toggle('dim', !active);
  });
  $$('.hand-empty', box).forEach(x => x.remove());
  hand.forEach((c, i) => { const el = handEls.get(c.id); if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null); });
  if (!hand.length) box.innerHTML = '<div class="hand-empty">Nemaš karata u ruci.</div>';
}
$('#hand').addEventListener('click', e => {
  const c = e.target.closest('.card'); if (!c || c.classList.contains('dim') || !S || S.phase !== 'selecting') return;
  chosen = chosen === c.dataset.id ? null : c.dataset.id; Sfx.click(); renderDock();
});
$('#hand').addEventListener('dblclick', e => { const c = e.target.closest('.card'); if (c && chosen === c.dataset.id) confirmCard(); });
$('#hand').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const c = e.target.closest('.card'); if (c) { e.preventDefault(); c.click(); } } });
function confirmCard() {
  if (!chosen || S?.phase !== 'selecting') return;
  lastPickRect = handEls.get(chosen)?.getBoundingClientRect(); socket.emit('selectCard', { cardId: chosen }); chosen = null; $('#btnConfirm').disabled = true;
}
$('#btnConfirm').onclick = confirmCard;

/* ---- bočna traka ---- */
function renderSide() {
  const list = S.players.slice().sort((a, b) => (shown[b.id] ?? b.coins) - (shown[a.id] ?? a.coins));
  $('#score').innerHTML = list.map((p, i) => `<div class="sc"><span class="pos">${i + 1}.</span><span class="avatar" style="--c:${p.color};width:22px;height:22px;font-size:11px">${esc(p.name[0]?.toUpperCase())}</span><b>${esc(p.name)}</b><span class="coins" style="font-size:16px"><i class="coin" style="width:14px;height:14px"></i>${holdRes ? (shown[p.id] ?? p.coins) : p.coins}</span></div>`).join('');
  $('#gameLog').innerHTML = S.log.map(x => `<div>${esc(x)}</div>`).join('');
}

/* ---- kraj runde / kraj igre ---- */
function renderSheet() {
  const sh = $('#sheet');
  if (S.phase === 'roundEnd' && !animating) {
    const meP = me(), acked = S.players.filter(p => p.nextAck || !p.connected).length;
    sh.classList.remove('hidden');
    const html = `<h2>Kraj ${S.round}. runde</h2><div class="score">${S.players.slice().sort((a, b) => b.coins - a.coins).map((p, i) => `<div class="sc"><span class="pos">${i + 1}.</span><span class="avatar" style="--c:${p.color};width:22px;height:22px;font-size:11px">${esc(p.name[0]?.toUpperCase())}</span><b>${esc(p.name)}</b><span class="coins" style="font-size:16px"><i class="coin" style="width:14px;height:14px"></i>${p.coins}</span></div>`).join('')}</div><button class="btn pulse" id="btnNext" ${meP?.nextAck ? 'disabled' : ''}>${meP?.nextAck ? `Čekamo ostale (${acked}/${S.players.length})…` : 'Sljedeća runda ▸'}</button>`;
    if (sh._html !== html) { sh._html = html; sh.innerHTML = html; $('#btnNext').onclick = () => { socket.emit('ackNext'); Sfx.click(); }; }
  } else { sh.classList.add('hidden'); sh._html = ''; }
  if (S.phase === 'gameover' && !animating) showGameOver(); else if (modalKind === 'over') closeModal(true);
}

let modalKind = null;
function openModal(html, kind, closable = true) { $('#modalBody').innerHTML = html; $('#modal').classList.remove('hidden'); modalKind = kind; $('#modalX').style.display = closable ? '' : 'none'; }
function closeModal(force) { if (modalKind === 'over' && !force) return; $('#modal').classList.add('hidden'); modalKind = null; }
$('#modalX').onclick = () => closeModal(); $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

function showGameOver() {
  if (modalKind === 'over') { return; }
  const winners = S.players.filter(p => S.winner.includes(p.id)), order = S.players.slice().sort((a, b) => b.coins - a.coins), host = S.hostId === myId;
  openModal(`<div class="over"><div class="king">👑</div><div class="big">${winners.map(w => esc(w.name)).join(' & ')}</div><p style="color:#d9c8a6;margin:6px 0 0">${winners.length > 1 ? 'dijele krunu kraljevstva!' : 'osvaja krunu kraljevstva!'}</p><div class="podium">${order.map((p, i) => `<div class="pod ${S.winner.includes(p.id) ? 'win' : ''}" style="animation-delay:${i * .15 + .3}s"><b style="font:800 15px Cinzel">#${i + 1}</b><span class="avatar" style="--c:${p.color};width:28px;height:28px;font-size:13px">${esc(p.name[0]?.toUpperCase())}</span><span>${esc(p.name)}</span><span class="coins"><i class="coin"></i>${p.coins}</span></div>`).join('')}</div><div class="row center">${host ? '<button class="btn" id="btnRematch">⚔ Nova partija</button>' : '<span class="hint">Čekamo domaćina za novu partiju…</span>'}<button class="btn ghost" id="btnLeaveOver">Izlaz</button></div></div>`, 'over', false);
  $('#btnRematch')?.addEventListener('click', () => socket.emit('rematch')); $('#btnLeaveOver').onclick = leave;
  Sfx.win(); confetti(winners.some(w => w.id === myId) ? 220 : 90);
}

/* ---------------------------------------------------------------- pravila */
function showRules(tab = 'rules') {
  const rules = `<div class="rules"><h4>Cilj</h4><p>Nakon 3 runde pobjeđuje igrač s najviše novčića ◈. Svi počinju s 3 novčića i špilom od 15 karata (vrijednosti 1–15).</p>
<h4>Tok runde</h4><ul><li>Runda ima <b>3 poteza</b>. U svakom potezu svi istovremeno biraju jednu <b>skrivenu</b> kartu iz ruke (6 karata).</li><li>Zatim se redom (nasumični redoslijed) karte otkrivaju i postavljaju na jednu od 5 lokacija.</li><li>Nakon 3. poteza slijedi obračun, a ruka se dopunjava na 6 karata.</li></ul>
<h4>I–III Ironhold, Golden Court, Forgotten Keep</h4><p>Karte se poredaju po jačini (remis: ranije postavljena prva). Prvih <b>N</b> karata (N = broj igrača) dobija nagradu za svoje mjesto i <b>napušta ploču</b>. Ostale karte ostaju za sljedeću rundu. Nagrade mogu biti i negativne!</p>
<h4>IV Blood Arena</h4><p>Najjača karta osvaja <b>+3</b>, ostale nestaju. Remis za vrh: <b>svi igrači +1</b>. Nagrada se dijeli samo ako je u rundi odigrana nova karta u Arenu.</p>
<h4>V Black Bazaar</h4><p>Svaka karta vlasniku donosi <b>+2</b>, zatim nestaje. Igrač koji ima <b>najviše karata</b> u Bazaaru (najmanje 2, bez remija) dobija još <b>+2 monopol bonus</b>.</p>
<h4>Napomene</h4><ul><li>Novčići ne mogu pasti ispod 0.</li><li>Sposobnosti „na kraju runde“ rade na lokacijama I–III prije isplate nagrada.</li><li>Ako se igrač odspoji, odigra se automatski; može se vratiti osvježavanjem stranice.</li></ul></div>`;
  openModal(`<div class="tabs"><button data-t="rules" class="${tab === 'rules' ? 'on' : ''}">Pravila</button><button data-t="cards" class="${tab === 'cards' ? 'on' : ''}">Karte</button></div><div id="rulesBody">${tab === 'rules' ? rules : ''}</div>`, 'rules');
  if (tab === 'cards') { const g = document.createElement('div'); g.className = 'cardgrid'; for (let i = 1; i <= 15; i++) { const w = document.createElement('div'); w.appendChild(buildCard(i, {})); g.appendChild(w); } $('#rulesBody').appendChild(g); }
  $$('.tabs button').forEach(b => b.onclick = () => showRules(b.dataset.t));
}
['#btnRulesHome', '#btnRulesLobby', '#btnRules'].forEach(s => $(s).onclick = () => showRules());

/* ---------------------------------------------------------------- UI akcije */
const nameInput = $('#name'); nameInput.value = store.get('crowns.name') || '';
const getName = () => { const v = nameInput.value.trim() || 'Igrač'; store.set('crowns.name', v); return v; };
$('#btnCreate').onclick = () => { Sfx.click(); socket.emit('createRoom', { name: getName() }); };
const join = () => { const c = $('#roomInput').value.trim().toUpperCase(); if (c.length < 4) return toast('Upiši kod sobe.'); Sfx.click(); socket.emit('joinRoom', { name: getName(), code: c }); };
$('#btnJoin').onclick = join; $('#roomInput').addEventListener('keydown', e => e.key === 'Enter' && join());
$('#roomInput').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
nameInput.addEventListener('keydown', e => e.key === 'Enter' && $('#btnCreate').click());
$('#btnReady').onclick = () => { Sfx.click(); socket.emit('ready'); };
$('#btnStart').onclick = () => { Sfx.click(); socket.emit('startGame'); };
const copy = async (t, m) => { try { await navigator.clipboard.writeText(t); toast(m, 'info'); } catch { toast('Kopiranje nije uspjelo.'); } };
$('#roomCode').onclick = () => copy(S.code, 'Kod kopiran!');
$('#btnCopyLink').onclick = () => copy(`${location.origin}/?room=${S.code}`, 'Link kopiran!');
function leave() { if (socket) socket.emit('leaveRoom'); session = null; store.del('crowns.session'); resetLocal(); showScreen('Home'); }
$('#btnLeaveLobby').onclick = leave;
$('#btnLeave').onclick = () => { if (confirm('Napustiti igru? Ne možeš se vratiti.')) leave(); };
$('#btnSound').onclick = () => { $('#btnSound').textContent = Sfx.toggle() ? '🔊' : '🔇'; };
$('#btnSound').textContent = Sfx.on ? '🔊' : '🔇';
$('#emoteBar').innerHTML = ['👏', '😂', '😡', '👑', '😱', '🤝'].map(e => `<button>${e}</button>`).join('');
$('#btnEmote').onclick = e => { e.stopPropagation(); $('#emoteBar').classList.toggle('hidden'); };
$('#emoteBar').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { socket.emit('emote', { e: b.textContent }); $('#emoteBar').classList.add('hidden'); } });
document.addEventListener('click', e => { if (!e.target.closest('.emote-wrap')) $('#emoteBar').classList.add('hidden'); });
const deep = new URLSearchParams(location.search).get('room'); if (deep) $('#roomInput').value = deep.toUpperCase().slice(0, 5);

/* ---------------------------------------------------------------- pozadina i konfeti */
(function embers() {
  const cv = $('#fxBg'), g = cv.getContext('2d'); if (reduced) return; let W, H, ps = [];
  const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; }; resize(); addEventListener('resize', resize);
  const mk = () => ({ x: Math.random() * W, y: H + Math.random() * 40, r: .6 + Math.random() * 2, v: .2 + Math.random() * .7, dx: (Math.random() - .5) * .3, a: .2 + Math.random() * .6, p: Math.random() * 6 });
  for (let i = 0; i < 55; i++) { const p = mk(); p.y = Math.random() * H; ps.push(p); }
  (function loop(t) {
    if (!document.hidden) {
      g.clearRect(0, 0, W, H);
      for (const p of ps) {
        p.y -= p.v; p.x += p.dx + Math.sin(t / 900 + p.p) * .3; if (p.y < -10) Object.assign(p, mk());
        g.beginPath(); g.fillStyle = `rgba(255,${170 + p.r * 25 | 0},80,${p.a * (.5 + .5 * Math.sin(t / 400 + p.p))})`; g.shadowBlur = 10; g.shadowColor = '#ff9a3c'; g.arc(p.x, p.y, p.r, 0, 6.3); g.fill();
      }
    } requestAnimationFrame(loop);
  })(0);
})();
function confetti(count = 150) {
  if (reduced) return; const cv = $('#fxTop'), g = cv.getContext('2d'); cv.width = innerWidth; cv.height = innerHeight;
  const cols = ['#e2b865', '#f6dfa6', '#e0524f', '#4a95e6', '#3fb985', '#fff'];
  const ps = Array.from({ length: count }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .35, vx: (Math.random() - .5) * 16, vy: -Math.random() * 14 - 4, s: 5 + Math.random() * 7, c: cols[Math.random() * cols.length | 0], r: Math.random() * 6, vr: (Math.random() - .5) * .4 }));
  let f = 0; (function step() {
    g.clearRect(0, 0, cv.width, cv.height);
    for (const p of ps) { p.vy += .35; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.r += p.vr; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); }
    if (++f < 260) requestAnimationFrame(step); else g.clearRect(0, 0, cv.width, cv.height);
  })();
}

/* ---------------------------------------------------------------- start */
window.__crowns = { get S() { return S; } };
connect();
