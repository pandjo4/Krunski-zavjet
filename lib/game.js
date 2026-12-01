'use strict';
/**
 * Crowns of the Realm - čista logika igre (bez socket.io ovisnosti, pa se lako testira).
 */
const crypto = require('crypto');

const COLORS = ['#e0524f', '#4a95e6', '#3fb985', '#d9a441'];
const LOCATIONS = ['ironhold', 'golden', 'forgotten', 'arena', 'bazaar'];
const NUMBERED = ['ironhold', 'golden', 'forgotten'];
const LOC_NAMES = {
  ironhold: 'Ironhold', golden: 'Golden Court', forgotten: 'Forgotten Keep',
  arena: 'Blood Arena', bazaar: 'Black Bazaar'
};
const LOW = [-2, -1, 1, 2, 3];
const HAND_SIZE = 6;
const PLAYS_PER_ROUND = 3;
const ROUNDS = 3;
const BAZAAR_PER_CARD = 2;   // koliko svaka karta u Black Bazaaru donosi vlasniku
const BAZAAR_MONOPOLY = 2;   // bonus igraču koji ima najviše karata u Bazaaru (min. 2 karte, bez remija)

const rnd = n => crypto.randomInt(n);
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const uid = (n = 8) => crypto.randomBytes(n).toString('hex');
const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const roomCode = () => Array.from({ length: 5 }, () => ROOM_ALPHABET[rnd(ROOM_ALPHABET.length)]).join('');

function emptyBoard() { return { ironhold: [], golden: [], forgotten: [], arena: [], bazaar: [] }; }

function createPlayer(name, sid) {
  return {
    id: uid(4), token: uid(16), sid, name: cleanName(name), color: COLORS[0], coins: 3,
    ready: false, connected: true, hand: [], deck: [], selected: null, nextAck: false
  };
}
function cleanName(n) {
  const s = String(n ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
  return s || 'Igrač';
}

function createRoom(host) {
  return {
    code: roomCode(), hostId: host.id, players: [host], phase: 'lobby', round: 0, playNumber: 0,
    turn: 0, turnOrder: [], board: emptyBoard(), rewards: [], log: [], winner: [],
    resolution: null, seq: 0, events: [], createdAt: Date.now(), lastActive: Date.now(), cardSeq: 0
  };
}

const byId = (room, id) => room.players.find(p => p.id === id);
function log(room, msg) { room.log.push(msg); if (room.log.length > 60) room.log.shift(); }
function pushEvent(room, ev) { room.events.push({ seq: ++room.seq, ...ev }); if (room.events.length > 40) room.events.shift(); }

function assignColors(room) { room.players.forEach((p, i) => { p.color = COLORS[i]; }); }

/* ------------------------------------------------------------ vrijednosti */
function effValue(room, loc, card) {
  // Shapeshifter (5): vrijedi 15 ako je jedina karta svoje boje na lokaciji.
  if (card.base === 5 && !room.board[loc].some(c => c.id !== card.id && c.owner === card.owner)) return 15;
  return card.value;
}

/** Poredak karata na lokaciji (najjača prva). Remis: ranije postavljena karta ima prednost.
 *  Duelist (4) na kraju zamjenjuje mjesto s kartom neposredno iznad sebe. */
function ranked(room, loc) {
  const arr = room.board[loc].slice().sort((a, b) => (effValue(room, loc, b) - effValue(room, loc, a)) || (a.placedAt - b.placedAt));
  for (const d of room.board[loc].filter(c => c.base === 4).sort((a, b) => a.placedAt - b.placedAt)) {
    const i = arr.findIndex(c => c.id === d.id);
    if (i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
  }
  return arr;
}

/* ------------------------------------------------------------ nagrade */
function makeRewards(n, round) {
  const positions = n === 2 ? [round % 2, (round + 1) % 2, round % 2] : [0, 1, 2];
  return positions.map((pos, li) => {
    const lows = shuffle(LOW).slice(0, Math.max(0, n - 1));
    const high = [4, 5, 6][(round + li) % 3];
    const arr = []; let k = 0;
    for (let i = 0; i < n; i++) arr.push(i === pos ? high : lows[k++]);
    return arr;
  });
}

/* ------------------------------------------------------------ tok igre */
function startGame(room) {
  room.round = 1; room.log = []; room.events = []; room.winner = []; room.resolution = null; room.board = emptyBoard();
  assignColors(room);
  room.players.forEach(p => {
    p.coins = 3; p.ready = false; p.nextAck = false;
    p.deck = shuffle(Array.from({ length: 15 }, (_, j) => ({ id: `${p.id}-${j + 1}`, value: j + 1 })));
    p.hand = p.deck.splice(0, HAND_SIZE); p.selected = null;
  });
  log(room, 'Igra počinje. Neka bolji vladar osvoji krunu!');
  newRound(room);
}

function newRound(room) {
  room.phase = 'selecting'; room.playNumber = 0; room.turn = 0; room.resolution = null;
  room.turnOrder = shuffle(room.players.map(p => p.id));
  room.rewards = makeRewards(room.players.length, room.round);
  room.players.forEach(p => { p.selected = null; p.nextAck = false; });
  log(room, `Počinje ${room.round}. runda. Svi biraju kartu istovremeno.`);
  pushEvent(room, { type: 'round', round: room.round });
}

function pick(room, p, cardId) {
  if (room.phase !== 'selecting') return 'Sada nije faza odabira.';
  if (p.selected) return 'Već si odabrao kartu.';
  const idx = p.hand.findIndex(c => c.id === cardId);
  if (idx < 0) return 'Ta karta nije u tvojoj ruci.';
  p.selected = p.hand.splice(idx, 1)[0];
  log(room, `${p.name} je odabrao kartu.`);
  pushEvent(room, { type: 'picked', playerId: p.id });
  if (room.players.every(x => x.selected)) {
    room.phase = 'placing'; room.turn = 0;
    log(room, `Sve karte su odabrane. ${byId(room, room.turnOrder[0]).name} postavlja prvi.`);
    pushEvent(room, { type: 'allPicked' });
  }
  return null;
}

function place(room, p, loc, boost) {
  if (room.phase !== 'placing') return 'Sada nije faza postavljanja.';
  if (room.turnOrder[room.turn] !== p.id) return 'Još nije tvoj red.';
  if (!LOCATIONS.includes(loc)) return 'Nepoznata lokacija.';
  const card = p.selected; if (!card) return 'Nemaš odabranu kartu.';
  const base = card.value;
  const c = { id: card.id, base, value: base, owner: p.id, boosted: false, protected: base === 6, placedAt: ++room.cardSeq, round: room.round };
  if (base === 10 && boost) {
    if (p.coins < 2) return 'Nemaš dovoljno novčića za pojačanje.';
    p.coins -= 2; c.value = 13; c.boosted = true;
    pushEvent(room, { type: 'coins', playerId: p.id, delta: -2, loc });
    log(room, `${p.name} plaća 2 novčića i Alchemist postaje 13.`);
  }
  p.selected = null;
  room.board[loc].push(c);
  pushEvent(room, { type: 'place', playerId: p.id, loc, cardId: c.id, base, value: c.value });
  log(room, `${p.name} postavlja ${c.value} (${INFO[base].name}) na ${LOC_NAMES[loc]}.`);

  if (base === 13) {
    const targets = room.players.filter(x => x.id !== p.id && x.coins > 0).sort((a, b) => b.coins - a.coins);
    if (targets.length) {
      const top = targets.filter(t => t.coins === targets[0].coins);
      const t = top[rnd(top.length)]; t.coins--; p.coins++;
      pushEvent(room, { type: 'coins', playerId: t.id, delta: -1, loc });
      pushEvent(room, { type: 'coins', playerId: p.id, delta: 1, loc });
      log(room, `${p.name} aktivira Poreznika i uzima 1 novčić od ${t.name}.`);
    }
  }
  if (base === 1) {
    const victims = room.board[loc].filter(x => x.owner !== p.id && !x.protected)
      .sort((a, b) => (effValue(room, loc, b) - effValue(room, loc, a)) || (a.placedAt - b.placedAt));
    if (victims.length) {
      const v = victims[0];
      room.board[loc] = room.board[loc].filter(x => x.id !== v.id);
      pushEvent(room, { type: 'remove', loc, cardId: v.id, value: v.value, by: c.id });
      log(room, `Dželat uklanja kartu ${v.value} (${byId(room, v.owner)?.name}) s lokacije ${LOC_NAMES[loc]}.`);
    } else {
      log(room, 'Dželat nema koga ukloniti.');
    }
  }
  if (base === 4 && room.board[loc].length > 1) {
    log(room, `Duelist izaziva susjednu kartu na ${LOC_NAMES[loc]} (zamjena mjesta se računa pri obračunu).`);
  }
  finishTurn(room);
  return null;
}

function finishTurn(room) {
  room.turn++;
  if (room.turn < room.turnOrder.length) return;
  if (room.playNumber < PLAYS_PER_ROUND - 1) {
    room.playNumber++; room.phase = 'selecting'; room.turn = 0;
    room.turnOrder = shuffle(room.players.map(p => p.id));
    room.players.forEach(p => { p.selected = null; });
    log(room, `Završen je potez ${room.playNumber} od ${PLAYS_PER_ROUND}. Svi ponovo biraju kartu.`);
    pushEvent(room, { type: 'play', n: room.playNumber + 1 });
    return;
  }
  finishRound(room);
}

/* ------------------------------------------------------------ obračun runde */
function snapshotBoard(room) {
  const out = {};
  for (const loc of LOCATIONS) {
    const order = loc === 'bazaar' || loc === 'arena' ? room.board[loc].slice() : ranked(room, loc);
    out[loc] = order.map(c => ({ id: c.id, base: c.base, value: c.value, eff: effValue(room, loc, c), owner: c.owner, boosted: c.boosted, protected: c.protected }));
  }
  return out;
}

function finishRound(room) {
  const steps = [];
  const pre = { board: snapshotBoard(room), coins: Object.fromEntries(room.players.map(p => [p.id, p.coins])) };
  const give = (p, delta, text, extra = {}) => {
    const before = p.coins; p.coins = Math.max(0, p.coins + delta);
    const real = p.coins - before;
    steps.push({ playerId: p.id, delta: real, text, ...extra });
  };
  const note = (text, extra = {}) => steps.push({ playerId: null, delta: 0, text, ...extra });

  // 1) Sposobnosti na kraju runde (rade na trenutnom stanju, redoslijed ne utječe na ishod)
  for (const loc of NUMBERED) {
    const order = ranked(room, loc);
    const owners = new Set(order.map(c => c.owner));
    for (const c of order) {
      const o = byId(room, c.owner); if (!o) continue;
      const ctx = { loc, cardIds: [c.id], kind: 'ability' };
      if (c.base === 3 && loc === 'forgotten') give(o, 2, `${o.name}: Pilgrim +2`, ctx);
      if (c.base === 7 && room.players.every(x => owners.has(x.id))) give(o, 2, `${o.name}: Diplomat +2`, ctx);
      if (c.base === 11 && order.slice(0, 2).some(x => x.id === c.id)) give(o, 1, `${o.name}: Royal Banner +1`, ctx);
      if (c.base === 12 && owners.size >= 3) give(o, 2, `${o.name}: War Drummer +2`, ctx);
      if (c.base === 14 && order[0].id === c.id) give(o, 2, `${o.name}: Champion +2`, ctx);
      if (c.base === 5 && effValue(room, loc, c) === 15) note(`${o.name}: Shapeshifter vrijedi 15`, { ...ctx, kind: 'shape' });
    }
  }
  // 2) Numerirane lokacije: prvih N karata dobija nagradu prema poziciji
  NUMBERED.forEach((loc, li) => {
    const order = ranked(room, loc), paid = [];
    order.slice(0, room.players.length).forEach((c, i) => {
      const o = byId(room, c.owner); if (!o) return;
      const r = room.rewards[li][i];
      give(o, r, `${o.name}: ${r > 0 ? '+' : ''}${r} na ${LOC_NAMES[loc]} (${i + 1}. mjesto)`, { loc, kind: 'reward', cardIds: [c.id], remove: [c.id], rank: i });
      paid.push(c.id);
    });
    room.board[loc] = room.board[loc].filter(c => !paid.includes(c.id));
  });
  // 3) Arena (nagrada samo ako je u rundi bilo novih karata, inače bi stara karta svaki put donosila bodove)
  const arena = room.board.arena;
  if (arena.some(c => c.round === room.round)) {
    const max = Math.max(...arena.map(c => effValue(room, 'arena', c)));
    const top = arena.filter(c => effValue(room, 'arena', c) === max);
    const losers = arena.filter(c => !top.includes(c)).map(c => c.id);
    if (top.length === 1) {
      const w = byId(room, top[0].owner);
      give(w, 3, `${w.name} osvaja Arenu: +3`, { loc: 'arena', kind: 'arena', cardIds: [top[0].id], remove: losers });
    } else {
      note('Izjednačenje u Areni: svi igrači dobijaju +1', { loc: 'arena', kind: 'arena', cardIds: top.map(c => c.id), remove: losers });
      room.players.forEach(p => give(p, 1, `${p.name}: +1 (Arena)`, { loc: 'arena', kind: 'arenaTie' }));
    }
    room.board.arena = top;
  }
  // 4) Black Bazaar: +2 po karti, bonus za monopol (najviše karata, bez remija), zatim sve nestaje
  if (room.board.bazaar.length) {
    const counts = room.players.map(p => ({ p, n: room.board.bazaar.filter(c => c.owner === p.id).length }));
    const most = Math.max(...counts.map(x => x.n));
    const leaders = counts.filter(x => x.n === most);
    for (const { p, n } of counts) {
      if (!n) continue;
      const mine = room.board.bazaar.filter(c => c.owner === p.id).map(c => c.id);
      give(p, n * BAZAAR_PER_CARD, `${p.name}: Crni bazar +${n * BAZAAR_PER_CARD}`, { loc: 'bazaar', kind: 'bazaar', cardIds: mine, remove: mine });
    }
    if (most >= 2 && leaders.length === 1) {
      const w = leaders[0].p;
      give(w, BAZAAR_MONOPOLY, `${w.name}: Bazar monopol +${BAZAAR_MONOPOLY}`, { loc: 'bazaar', kind: 'monopoly' });
    }
    room.board.bazaar = [];
  }
  // 5) Dopuna ruke
  room.players.forEach(p => { const need = HAND_SIZE - p.hand.length; if (need > 0) p.hand.push(...p.deck.splice(0, need)); });
  log(room, `Završena je ${room.round}. runda.`);

  // 6) Kraj igre: bonusi za Heir (8) i Squire (9)
  if (room.round >= ROUNDS) {
    for (const p of room.players) for (const loc of LOCATIONS) {
      const mine = room.board[loc].filter(c => c.owner === p.id);
      if (mine.length < 2) continue;
      for (const c of mine) {
        if (c.base === 8) give(p, 2, `${p.name}: Heir +2 (kraj igre)`, { loc, kind: 'bonus', cardIds: [c.id] });
        if (c.base === 9) give(p, 1, `${p.name}: Squire +1 (kraj igre)`, { loc, kind: 'bonus', cardIds: [c.id] });
      }
    }
    const high = Math.max(...room.players.map(p => p.coins));
    room.winner = room.players.filter(p => p.coins === high).map(p => p.id);
    room.phase = 'gameover';
    log(room, `Igra je završena. Pobjednik: ${room.players.filter(p => room.winner.includes(p.id)).map(p => p.name).join(', ')}.`);
  } else {
    room.phase = 'roundEnd';
  }
  room.resolution = { id: ++room.seq, round: room.round, pre, steps };
  room.roundEndAt = Date.now();
}

function ackNext(room, p) {
  if (room.phase !== 'roundEnd') return;
  p.nextAck = true;
  maybeAdvance(room);
}
function maybeAdvance(room) {
  if (room.phase !== 'roundEnd') return;
  const need = room.players.filter(p => p.connected);
  if (need.length === 0 || need.every(p => p.nextAck)) { room.round++; newRound(room); }
}

/* ------------------------------------------------------------ automatska igra (odspojeni igrači) */
function autoPick(room, p) { if (p.hand.length) pick(room, p, p.hand[rnd(p.hand.length)].id); }
function autoPlace(room, p) { place(room, p, LOCATIONS[rnd(LOCATIONS.length)], false); }

/* ------------------------------------------------------------ pogledi */
function previewRanks(room) {
  const out = {};
  for (const loc of NUMBERED) out[loc] = ranked(room, loc).map(c => c.id);
  return out;
}
function viewBoard(room) {
  const out = {};
  for (const loc of LOCATIONS) {
    const order = NUMBERED.includes(loc) ? ranked(room, loc) : room.board[loc].slice().sort((a, b) => (effValue(room, loc, b) - effValue(room, loc, a)) || (a.placedAt - b.placedAt));
    out[loc] = order.map(c => ({ id: c.id, base: c.base, value: c.value, eff: effValue(room, loc, c), owner: c.owner, boosted: c.boosted, protected: c.protected }));
  }
  return out;
}

function viewFor(room, me) {
  const cur = room.phase === 'placing' ? room.turnOrder[room.turn] : null;
  let spy = null;
  if (me && cur === me.id && me.selected && me.selected.value === 2) {
    spy = room.players.filter(x => x.id !== me.id && x.selected).map(x => ({ id: x.id, name: x.name, color: x.color, value: x.selected.value }));
  }
  return {
    code: room.code, phase: room.phase, round: room.round, rounds: ROUNDS, playNumber: room.playNumber, plays: PLAYS_PER_ROUND,
    turn: room.turn, turnOrder: room.turnOrder, currentPlayer: cur, hostId: room.hostId,
    players: room.players.map(p => ({
      id: p.id, name: p.name, color: p.color, coins: p.coins, ready: p.ready, connected: p.connected,
      handCount: p.hand.length + (p.selected ? 1 : 0), deckCount: p.deck.length, hasPicked: !!p.selected, nextAck: p.nextAck
    })),
    board: viewBoard(room), rewards: room.rewards, log: room.log.slice(-14), winner: room.winner,
    resolution: room.resolution, events: room.events, seq: room.seq,
    you: me ? { id: me.id, hand: me.hand.slice().sort((a, b) => a.value - b.value), selected: me.selected, spy } : null
  };
}

const INFO = {
  1: { name: 'Executioner', icon: '⚔️', text: 'Kad se odigra, uklanja najjaču nezaštićenu protivničku kartu s ove lokacije.' },
  2: { name: 'Spyglass', icon: '🔭', text: 'Kad si na potezu, vidiš skrivene karte igrača koji još nisu postavili.' },
  3: { name: 'Pilgrim', icon: '🕯️', text: 'Ako je na Forgotten Keep na kraju runde, donosi +2.' },
  4: { name: 'Duelist', icon: '🤺', text: 'Pri obračunu zamjenjuje mjesto s kartom neposredno iznad sebe.' },
  5: { name: 'Shapeshifter', icon: '🎭', text: 'Vrijedi 15 ako ti je jedina karta na lokaciji.' },
  6: { name: 'Iron Guardian', icon: '🛡️', text: 'Ne mogu ga ukloniti sposobnosti protivničkih karata.' },
  7: { name: 'Diplomat', icon: '🕊️', text: '+2 na kraju runde ako svaki igrač ima kartu na toj lokaciji.' },
  8: { name: 'Heir', icon: '👑', text: 'Kraj igre: +2 ako imaš još jednu svoju kartu na istoj lokaciji.' },
  9: { name: 'Squire', icon: '🗡️', text: 'Kraj igre: +1 ako imaš još jednu svoju kartu na istoj lokaciji.' },
  10: { name: 'Alchemist', icon: '⚗️', text: 'Plati 2 novčića pri postavljanju da vrijedi 13.' },
  11: { name: 'Royal Banner', icon: '🚩', text: '+1 ako je među prve dvije karte lokacije na kraju runde.' },
  12: { name: 'War Drummer', icon: '🥁', text: '+2 ako su na lokaciji zastupljena barem 3 igrača.' },
  13: { name: 'Tax Collector', icon: '💰', text: 'Kad se odigra, uzima 1 novčić najbogatijem protivniku.' },
  14: { name: 'Champion', icon: '🏆', text: '+2 ako je najjača karta lokacije na kraju runde.' },
  15: { name: 'The King', icon: '🦁', text: 'Bez sposobnosti. Vrijednost 15.' }
};

module.exports = {
  COLORS, LOCATIONS, NUMBERED, LOC_NAMES, INFO, HAND_SIZE, PLAYS_PER_ROUND, ROUNDS,
  shuffle, rnd, uid, createPlayer, createRoom, byId, log, pushEvent, assignColors, startGame, newRound,
  pick, place, finishTurn, finishRound, ackNext, maybeAdvance, autoPick, autoPlace, ranked, effValue,
  viewFor, previewRanks, cleanName
};
