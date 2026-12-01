const assert = require('assert');
const G = require('../lib/game');

function mk(n) {
  const ps = Array.from({ length: n }, (_, i) => G.createPlayer('P' + (i + 1), 's' + i));
  const room = G.createRoom(ps[0]); room.players = ps; G.startGame(room); return room;
}
// namjesti: svaki igrač ima točno određene karte u ruci
function setHands(room, hands) { room.players.forEach((p, i) => { p.hand = hands[i].map(v => ({ id: `${p.id}-${v}`, value: v })); }); }
function playAll(room, picks, locs, boost = {}, order = null) {
  room.players.forEach((p, i) => assert.strictEqual(G.pick(room, p, `${p.id}-${picks[i]}`), null));
  assert.strictEqual(room.phase, 'placing');
  if (order) room.turnOrder = order.map(i => room.players[i].id); // fiksni redoslijed postavljanja (inače je nasumičan)
  for (const id of room.turnOrder.slice()) {
    const p = G.byId(room, id); const i = room.players.indexOf(p);
    assert.strictEqual(G.place(room, p, locs[i], !!boost[i]), null, 'place failed');
  }
}

// --- 1) nasumične partije: invarijante
for (let g = 0; g < 400; g++) {
  const n = 2 + (g % 3), room = mk(n); let guard = 0;
  while (room.phase !== 'gameover' && guard++ < 200) {
    if (room.phase === 'selecting') room.players.forEach(p => !p.selected && G.autoPick(room, p));
    else if (room.phase === 'placing') G.autoPlace(room, G.byId(room, room.turnOrder[room.turn]));
    else if (room.phase === 'roundEnd') { room.players.forEach(p => { p.nextAck = true; }); G.maybeAdvance(room); }
    room.players.forEach(p => assert(p.coins >= 0 && Number.isInteger(p.coins)));
    room.players.forEach(p => assert(p.hand.length + p.deck.length + (p.selected ? 1 : 0) <= 15));
    G.viewFor(room, room.players[0]); // ne smije baciti grešku
  }
  assert.strictEqual(room.phase, 'gameover'); assert(room.winner.length >= 1);
  const ids = new Set(); for (const loc of G.LOCATIONS) room.board[loc].forEach(c => { assert(!ids.has(c.id)); ids.add(c.id); });
}
console.log('✔ 400 nasumičnih partija (2–4 igrača) prolaze');

// --- 2) Duelist stvarno mijenja mjesto (stari bug: sortiranje je poništavalo zamjenu)
{
  const room = mk(2); room.rewards = [[5, 1], [5, 1], [5, 1]];
  setHands(room, [[4, 2, 3, 5, 6, 7], [9, 2, 3, 5, 6, 7]]);
  // ako P2 odigra 9 a P1 Duelist(4) na isti lokaciju: bez Duelista 9 je prvi; s njim 4 je prvi
  playAll(room, [4, 9], ['ironhold', 'ironhold']);
  const order = G.ranked(room, 'ironhold');
  assert.strictEqual(order[0].base, 4, 'Duelist mora preskočiti kartu iznad sebe');
  assert.strictEqual(order[1].base, 9);
  console.log('✔ Duelist zamjena se zadržava pri obračunu');
}
// --- 3) Executioner uklanja samo protivničke, nezaštićene karte
{
  const room = mk(2); setHands(room, [[1, 2, 3, 4, 5, 6], [6, 2, 3, 4, 5, 7]]);
  // prvi krug: P2 postavlja 6 (štićen) – Executioner ga ne smije ukloniti
  playAll(room, [3, 6], ['golden', 'arena'], {}, [1, 0]);
  playAll(room, [1, 7], ['arena', 'arena'], {}, [1, 0]); // P2 postavlja 7 prije Dželata
  const arena = room.board.arena.map(c => c.base).sort((a, b) => a - b);
  assert(arena.includes(6), 'Iron Guardian ostaje'); assert(!arena.includes(7), 'Najjača nezaštićena (7) uklonjena');
  console.log('✔ Executioner poštuje Iron Guardiana');
}
// --- 4) Shapeshifter je dinamičan (nije trajno 15)
{
  const room = mk(2); setHands(room, [[5, 2, 3, 4, 6, 7], [9, 2, 3, 4, 6, 7]]);
  playAll(room, [5, 9], ['golden', 'golden']);
  assert.strictEqual(G.effValue(room, 'golden', room.board.golden.find(c => c.base === 5)), 15);
  room.board.golden.push({ id: 'x', base: 2, value: 2, owner: room.players[0].id, placedAt: 99, round: 1 });
  assert.strictEqual(G.effValue(room, 'golden', room.board.golden.find(c => c.base === 5)), 5, 'ako imam još kartu, vrijedi 5');
  console.log('✔ Shapeshifter ovisi o stanju, ne mijenja se trajno');
}
// --- 5) Alchemist i Tax collector; novčići ne idu ispod 0
{
  const room = mk(2); setHands(room, [[10, 2, 3, 4, 5, 6], [13, 2, 3, 4, 5, 6]]);
  playAll(room, [10, 13], ['bazaar', 'bazaar'], { 0: true });
  const alch = room.board.bazaar.find(c => c.base === 10); assert.strictEqual(alch.value, 13);
  room.players.forEach(p => assert(p.coins >= 0));
  console.log('✔ Alchemist pojačanje i Poreznik rade');
}
// --- 6) Arena ne isplaćuje bez novih karata
{
  const room = mk(2); setHands(room, [[9, 2, 3, 4, 5, 6], [8, 2, 3, 4, 5, 6]]);
  playAll(room, [9, 8], ['arena', 'arena']); // zadnja runda 1 potez 1
  const [a, b] = room.players; 
  // odigraj preostale poteze na bazar da ne diramo arenu
  playAll(room, [2, 2], ['bazaar', 'bazaar']); playAll(room, [3, 3], ['bazaar', 'bazaar']);
  assert.strictEqual(room.phase, 'roundEnd');
  const coinsAfter1 = room.players.map(p => p.coins);
  const k = room.players.findIndex(p => p.id === room.board.arena[0].owner);
  assert.strictEqual(room.board.arena.length, 1);
  // runda 2: samo bazar
  room.players.forEach(p => { p.nextAck = true; }); G.maybeAdvance(room);
  setHands(room, [[2, 3, 4, 5, 6, 7], [2, 3, 4, 5, 6, 7]]);
  playAll(room, [2, 2], ['bazaar', 'bazaar']); playAll(room, [3, 3], ['bazaar', 'bazaar']); playAll(room, [4, 4], ['bazaar', 'bazaar']);
  const bazaarOnly = room.players.map(p => p.coins - coinsAfter1[room.players.indexOf(p)]);
  assert.deepStrictEqual(bazaarOnly, [6, 6], 'samo bazar plaća (3 karte po igraču x2), ne i stara arena karta');
  console.log('✔ Stara karta u Areni više ne donosi bodove svaku rundu');
}
// --- 6b) Black Bazaar: +2 po karti i bonus za monopol
{
  const room = mk(2); setHands(room, [[2, 3, 4, 5, 6, 7], [8, 9, 10, 11, 12, 13]]);
  const before = room.players.map(p => p.coins);
  playAll(room, [2, 8], ['bazaar', 'bazaar']); playAll(room, [3, 9], ['bazaar', 'golden']); playAll(room, [4, 10], ['bazaar', 'forgotten']);
  assert.strictEqual(room.phase, 'roundEnd');
  const gained = room.players[0].coins - before[0];
  assert(room.resolution.steps.some(s => s.kind === 'monopoly' && s.playerId === room.players[0].id), 'monopol bonus je dodijeljen');
  assert(gained >= 8, 'tri karte u Bazaaru = 6 + 2 monopol (prije ostalih efekata): ' + gained);
  assert.strictEqual(room.board.bazaar.length, 0);
  console.log('✔ Black Bazaar: +2 po karti, monopol bonus');
}
// --- 7) Sakriveni podaci: protivnička ruka nije u pogledu
{
  const room = mk(3); const v = JSON.stringify(G.viewFor(room, room.players[0]));
  room.players.slice(1).forEach(p => assert(!v.includes(p.token)));
  assert.strictEqual(G.viewFor(room, room.players[0]).you.hand.length, 6);
  assert(!('hand' in G.viewFor(room, room.players[0]).players[1]));
  console.log('✔ Protivnička ruka i tokeni se ne šalju klijentu');
}
console.log('\nSVI TESTOVI PROLAZE');
