'use strict';
const G = require('./game');

const AUTO_DELAY = 7000;          // koliko čekamo prije nego odspojenog igrača odigramo automatski
const LOBBY_GRACE = 20000;        // koliko dugo odspojeni igrač ostaje u čekaonici
const ROUND_END_TIMEOUT = 60000;  // runda se sama nastavlja nakon 60 s
const ROOM_TTL = 3 * 3600 * 1000;

function attach(io) {
  const rooms = new Map();

  const send = (room) => {
    room.lastActive = Date.now();
    for (const p of room.players) if (p.sid) io.to(p.sid).emit('state', G.viewFor(room, p));
    schedule(room);
  };

  /* --- automatski potezi za odspojene igrače i istek runde --- */
  function schedule(room) {
    const key = [room.phase, room.round, room.playNumber, room.turn, room.players.map(p => (p.selected ? 1 : 0) + (p.connected ? 'c' : 'd')).join('')].join('|');
    if (room.autoKey === key) return;
    room.autoKey = key;
    clearTimeout(room.autoTimer);
    let delay = null;
    if (room.phase === 'selecting' && room.players.some(p => !p.connected && !p.selected)) delay = AUTO_DELAY;
    if (room.phase === 'placing') { const cur = G.byId(room, room.turnOrder[room.turn]); if (cur && !cur.connected) delay = AUTO_DELAY; }
    if (room.phase === 'roundEnd') delay = ROUND_END_TIMEOUT;
    if (delay == null) return;
    room.autoTimer = setTimeout(() => {
      room.autoKey = null;
      try {
        if (room.phase === 'selecting') room.players.filter(p => !p.connected && !p.selected).forEach(p => G.autoPick(room, p));
        else if (room.phase === 'placing') { const cur = G.byId(room, room.turnOrder[room.turn]); if (cur && !cur.connected) G.autoPlace(room, cur); }
        else if (room.phase === 'roundEnd') { room.players.forEach(p => { p.nextAck = true; }); G.maybeAdvance(room); }
      } catch (e) { console.error('auto-play error', e); }
      send(room);
    }, delay);
    room.autoTimer.unref?.();
  }

  const finder = socket => {
    const room = rooms.get(socket.data.code);
    const p = room && G.byId(room, socket.data.pid);
    return room && p && p.sid === socket.id ? { room, p } : null;
  };

  function bind(socket, room, p) {
    socket.data.code = room.code; socket.data.pid = p.id;
    p.sid = socket.id; p.connected = true; clearTimeout(p.dropTimer);
    socket.join(room.code);
    socket.emit('joined', { id: p.id, token: p.token, code: room.code });
  }

  function dropFromLobby(room, p) {
    room.players = room.players.filter(x => x.id !== p.id);
    if (!room.players.length) { clearTimeout(room.autoTimer); rooms.delete(room.code); return; }
    if (room.hostId === p.id) room.hostId = room.players[0].id;
    G.assignColors(room);
    send(room);
  }

  io.on('connection', socket => {
    socket.data = {};
    let tokens = 30, last = Date.now();
    const guard = fn => (...args) => {
      const now = Date.now(); tokens = Math.min(30, tokens + (now - last) / 200); last = now;
      if (tokens < 1) return; tokens--;
      try { fn(...args); } catch (e) { console.error(e); socket.emit('errorMsg', 'Došlo je do greške na serveru.'); }
    };
    const err = m => socket.emit('errorMsg', m);

    socket.on('createRoom', guard(({ name } = {}) => {
      if (socket.data.code) return;
      const p = G.createPlayer(name, socket.id);
      const room = G.createRoom(p);
      while (rooms.has(room.code)) room.code = G.createRoom(p).code;
      rooms.set(room.code, room); bind(socket, room, p); send(room);
    }));

    socket.on('joinRoom', guard(({ code, name } = {}) => {
      if (socket.data.code) return;
      const room = rooms.get(String(code || '').trim().toUpperCase());
      if (!room) return err('Soba ne postoji. Provjeri kod.');
      if (room.phase !== 'lobby') return err('Igra je već počela.');
      if (room.players.length >= 4) return err('Soba je puna.');
      const p = G.createPlayer(name, socket.id);
      room.players.push(p); G.assignColors(room);
      bind(socket, room, p); send(room);
    }));

    socket.on('resume', guard(({ code, token } = {}) => {
      const room = rooms.get(String(code || '').toUpperCase());
      const p = room && room.players.find(x => x.token === token);
      if (!p) return socket.emit('resumeFail');
      if (p.sid && p.sid !== socket.id) io.to(p.sid).emit('kicked');
      bind(socket, room, p);
      G.log(room, `${p.name} se vratio u igru.`);
      send(room);
    }));

    socket.on('ready', guard(() => {
      const f = finder(socket); if (!f || f.room.phase !== 'lobby') return;
      f.p.ready = !f.p.ready; send(f.room);
    }));

    socket.on('startGame', guard(() => {
      const f = finder(socket); if (!f || f.room.phase !== 'lobby') return;
      const { room, p } = f;
      if (room.hostId !== p.id) return err('Samo domaćin može pokrenuti igru.');
      if (room.players.length < 2) return err('Potrebna su najmanje 2 igrača.');
      if (!room.players.every(x => x.ready || x.id === room.hostId)) return err('Svi igrači moraju biti spremni.');
      G.startGame(room); send(room);
    }));

    socket.on('selectCard', guard(({ cardId } = {}) => {
      const f = finder(socket); if (!f) return;
      const e = G.pick(f.room, f.p, String(cardId)); if (e) return err(e);
      send(f.room);
    }));

    socket.on('placeCard', guard(({ location, boost } = {}) => {
      const f = finder(socket); if (!f) return;
      const e = G.place(f.room, f.p, String(location), !!boost); if (e) return err(e);
      send(f.room);
    }));

    socket.on('ackNext', guard(() => {
      const f = finder(socket); if (!f) return;
      G.ackNext(f.room, f.p); send(f.room);
    }));

    socket.on('rematch', guard(() => {
      const f = finder(socket); if (!f || f.room.phase !== 'gameover') return;
      const { room, p } = f;
      if (room.hostId !== p.id) return err('Samo domaćin može pokrenuti novu partiju.');
      room.players = room.players.filter(x => x.connected);
      room.phase = 'lobby'; room.round = 0; room.board = { ironhold: [], golden: [], forgotten: [], arena: [], bazaar: [] };
      room.resolution = null; room.winner = []; room.events = []; room.log = [];
      room.players.forEach(x => { x.ready = false; x.coins = 3; x.hand = []; x.deck = []; x.selected = null; });
      send(room);
    }));

    socket.on('emote', guard(({ e } = {}) => {
      const f = finder(socket); if (!f) return;
      if (!['👏', '😂', '😡', '👑', '😱', '🤝'].includes(e)) return;
      io.to(f.room.code).emit('emote', { id: f.p.id, e });
    }));

    socket.on('leaveRoom', guard(() => {
      const f = finder(socket); if (!f) return;
      const { room, p } = f;
      socket.leave(room.code); socket.data = {};
      p.sid = null; p.connected = false;
      if (room.phase === 'lobby' || room.phase === 'gameover') dropFromLobby(room, p);
      else { G.log(room, `${p.name} je napustio igru.`); send(room); }
    }));

    socket.on('disconnect', () => {
      const f = finder(socket); if (!f) return;
      const { room, p } = f;
      p.connected = false; p.sid = null;
      if (room.phase === 'lobby') {
        p.dropTimer = setTimeout(() => { if (!p.connected && rooms.get(room.code)) dropFromLobby(room, p); }, LOBBY_GRACE);
        p.dropTimer.unref?.();
        send(room);
      } else {
        G.log(room, `${p.name} je izgubio vezu.`);
        if (room.phase === 'roundEnd') G.maybeAdvance(room);
        send(room);
      }
    });
  });

  // čišćenje zaboravljenih soba
  const janitor = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      const allGone = room.players.every(p => !p.connected);
      if ((allGone && now - room.lastActive > 20 * 60 * 1000) || now - room.lastActive > ROOM_TTL) {
        clearTimeout(room.autoTimer); rooms.delete(code);
      }
    }
  }, 5 * 60 * 1000);
  janitor.unref?.();

  return { rooms };
}

module.exports = { attach };
