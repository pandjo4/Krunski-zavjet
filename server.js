const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const PORT = process.env.PORT || 3000;
app.use(express.static('public'));
app.get('/health', (_, res) => res.json({ ok: true, game: 'Crowns of the Realm' }));

const rooms = new Map();
const COLORS = ['#d94b4b', '#438bd8', '#36a879', '#c18a36'];
const CARD_INFO = {
  1:['Executioner','Uklanja najjaču nezaštićenu kartu s ove lokacije.'],
  2:['Spyglass','Nakon što svi izaberu, vidi skrivene karte protivnika prije svog poteza.'],
  3:['Pilgrim','Ako je na Zaboravljenoj utvrdi, donosi +2 novčića.'],
  4:['Duelist','Mijenja mjesto s jednom susjednom kartom nakon slaganja.'],
  5:['Shapeshifter','Vrijedi 15 na kraju runde ako je jedina karta svoje boje na lokaciji.'],
  6:['Iron Guardian','Ne može biti uklonjen sposobnostima protivničkih karata.'],
  7:['Diplomat','Donosi +2 ako svaki igrač ima barem jednu kartu na toj lokaciji.'],
  8:['Heir','Na kraju igre +2 ako ima još jednu svoju kartu na istoj lokaciji.'],
  9:['Squire','Na kraju igre +1 ako ima još jednu svoju kartu na istoj lokaciji.'],
  10:['Alchemist','Može platiti 2 novčića da vrijedi 13.'],
  11:['Royal Banner','Donosi +1 ako je na kraju runde među prve dvije karte lokacije.'],
  12:['War Drummer','Donosi +2 ako su na lokaciji zastupljene najmanje 3 boje.'],
  13:['Tax Collector','Kada se odigra, uzima 1 novčić od protivnika s najviše novčića.'],
  14:['Champion','Donosi +2 ako je najjača karta svoje lokacije na kraju runde.'],
  15:['The King','Nema sposobnost. Vrijednost 15.']
};
const LOCATIONS = ['ironhold','golden','forgotten','arena','bazaar'];
const LOW = [-2,-1,1,2,3];
const shuffle = a => { const b=[...a]; for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]];} return b; };
const code = () => crypto.randomBytes(3).toString('hex').toUpperCase();
function publicState(room) {
  return {
    code: room.code, phase: room.phase, round: room.round, turn: room.turn,
    turnOrder: room.turnOrder, playNumber: room.playNumber, currentPlayer: room.turnOrder[room.turn] || null,
    players: room.players.map(p=>({id:p.id,name:p.name,color:p.color,coins:p.coins,ready:p.ready,handCount:p.hand.length,connected:p.connected})),
    locations: room.locations, rewards: room.rewards, selectedCount: Object.keys(room.selected).length,
    playerCount: room.players.length, log: room.log.slice(-12), winner: room.winner,
    roundResults: room.roundResults || null
  };
}
function emitRoom(room) { io.to(room.code).emit('state', publicState(room)); }
function addLog(room, msg) { room.log.push(msg); if(room.log.length>40) room.log.shift(); }
function player(room,id){return room.players.find(p=>p.id===id);}
function makeRewards(n, round) {
  // One premium reward per location. With two players there are only two slots,
  // so the premium slot rotates between rounds to keep the pattern fair.
  const positions = n===2 ? [round%2,(round+1)%2,round%2] : [0,1,2];
  return positions.map((pos,li)=>{
    const lows=shuffle(LOW).slice(0,Math.max(0,n-1));
    const high=[4,5,6][(round+li)%3];
    const arr=[]; let k=0;
    for(let i=0;i<n;i++) arr.push(i===pos?high:lows[k++]);
    return arr;
  });
}
function newRound(room) {
  room.phase='selecting'; room.turn=0; room.playNumber=0; room.turnOrder=shuffle(room.players.map(p=>p.id)); room.selected={}; room.roundResults=null;
  room.rewards=makeRewards(room.players.length,room.round);
  room.players.forEach(p=>{p.selected=null;p.placedThisTurn=false;});
  addLog(room,`Počinje ${room.round}. runda. Svi biraju kartu istovremeno.`);
}
function startGame(room) {
  room.round=1; room.phase='selecting'; room.log=[]; room.locations={ironhold:[],golden:[],forgotten:[],arena:[],bazaar:[]};
  room.players.forEach((p,i)=>{p.color=COLORS[i];p.coins=3;p.deck=shuffle(Array.from({length:15},(_,j)=>({id:`${p.id}-${j+1}`,value:j+1})));p.hand=p.deck.splice(0,6);p.played=[];});
  newRound(room);
}
function cardValue(c){return c.value;}
function sortedCards(room,loc){return room.locations[loc].sort((a,b)=>cardValue(b)-cardValue(a));}
function place(room,p,loc,boost) {
  let card=p.selected; if(!card) return false;
  if(card.value===10 && boost){if(p.coins<2)return false;p.coins-=2;card.value=13;card.boosted=true;}
  card.owner=p.id; card.color=p.color; card.loc=loc; card.protected=card.value===6;
  room.locations[loc].push(card); sortedCards(room,loc); p.played.push(card.id); p.selected=null;
  if(card.value===13&&!card.boosted){const targets=room.players.filter(x=>x.id!==p.id&&x.coins>0).sort((a,b)=>b.coins-a.coins);if(targets.length){targets[0].coins--;p.coins++;addLog(room,`${p.name} aktivira Poreznika i uzima 1 novčić od ${targets[0].name}.`);}}
  if(card.value===1){const candidates=room.locations[loc].filter(c=>c.id!==card.id&&!c.protected);if(candidates.length){const victim=candidates.sort((a,b)=>b.value-a.value)[0];room.locations[loc]=room.locations[loc].filter(c=>c.id!==victim.id);addLog(room,`Dželat uklanja kartu ${victim.value} s lokacije.`);}}
  if(card.value===4){const row=sortedCards(room,loc);const idx=row.findIndex(c=>c.id===card.id);if(row.length>1){const neighbor=idx>0?idx-1:idx+1;[row[idx],row[neighbor]]=[row[neighbor],row[idx]];}}
  addLog(room,`${p.name} postavlja ${card.value===13?'13':card.value} na ${locName(loc)}.`);
  return true;
}
function locName(k){return ({ironhold:'Ironhold',golden:'Golden Court',forgotten:'Forgotten Keep',arena:'Blood Arena',bazaar:'Black Bazaar'})[k];}
function finishTurn(room){
  room.turn++;
  if(room.turn>=room.turnOrder.length){
    if(room.playNumber<2){
      room.playNumber++;
      room.phase='selecting'; room.turn=0; room.turnOrder=shuffle(room.players.map(p=>p.id)); room.selected={};
      room.players.forEach(p=>{p.selected=null;});
      addLog(room,`Završen je potez ${room.playNumber} od 3. Svi ponovo biraju kartu.`);
      emitRoom(room); return;
    }
    finishRound(room);return;
  }
  emitRoom(room);
}
function finishRound(room){
  room.phase='resolving';
  const result=[];
  // End-of-round card abilities
  for(const p of room.players){
    for(const loc of ['ironhold','golden','forgotten']){
      const mine=room.locations[loc].filter(c=>c.owner===p.id);
      for(const c of mine){
        if(c.value===3&&loc==='forgotten'){p.coins+=2;result.push(`${p.name}: Pilgrim +2`);}
        if(c.value===5&&room.locations[loc].filter(x=>x.color===c.color).length===1)c.value=15;
        if(c.value===7&&room.players.every(x=>room.locations[loc].some(c=>c.owner===x.id))){p.coins+=2;result.push(`${p.name}: Diplomat +2`);}
        if(c.value===11&&sortedCards(room,loc).slice(0,2).some(x=>x.id===c.id)){p.coins++;result.push(`${p.name}: Royal Banner +1`);}
        if(c.value===12&&new Set(room.locations[loc].map(x=>x.owner)).size>=3){p.coins+=2;result.push(`${p.name}: War Drummer +2`);}
        if(c.value===14&&sortedCards(room,loc)[0]?.id===c.id){p.coins+=2;result.push(`${p.name}: Champion +2`);}
      }
    }
  }
  // Numbered locations: top N cards earn the reward at their sorted position.
  ['ironhold','golden','forgotten'].forEach((loc,li)=>{
    const row=sortedCards(room,loc); const paid=[];
    row.slice(0,room.players.length).forEach((c,i)=>{const owner=player(room,c.owner);if(owner){owner.coins+=room.rewards[li][i];paid.push(c.id);result.push(`${owner.name}: ${room.rewards[li][i]>0?'+':''}${room.rewards[li][i]} novčića na ${locName(loc)}`);}});
    room.locations[loc]=row.filter(c=>!paid.includes(c.id));
  });
  // Arena: only unique strongest survives; tied strongest means everyone gets 1.
  const arena=room.locations.arena; if(arena.length){const max=Math.max(...arena.map(c=>c.value));const top=arena.filter(c=>c.value===max);if(top.length===1){const winner=player(room,top[0].owner);if(winner){winner.coins+=3;result.push(`${winner.name} osvaja Arenu: +3`);}}else{room.players.forEach(p=>p.coins++);result.push('Izjednačenje u Areni: svi dobijaju +1');}room.locations.arena=top;}
  // Bazaar pays every card owner one coin, then clears.
  room.locations.bazaar.forEach(c=>{const owner=player(room,c.owner);if(owner)owner.coins++;});
  if(room.locations.bazaar.length)result.push('Crni bazar isplaćuje +1 za svaku kartu.');
  room.locations.bazaar=[];
  room.roundResults=result;
  room.players.forEach(p=>{const need=6-p.hand.length; if(need>0)p.hand.push(...p.deck.splice(0,need));});
  addLog(room,`Završena je ${room.round}. runda.`);
  if(room.round>=3){
    // End-game bonuses for 8 and 9.
    room.players.forEach(p=>{for(const loc of LOCATIONS){const mine=room.locations[loc].filter(c=>c.owner===p.id);for(const c of mine){if(c.value===8&&mine.length>=2)p.coins+=2;if(c.value===9&&mine.length>=2)p.coins++;}}});
    const high=Math.max(...room.players.map(p=>p.coins));room.winner=room.players.filter(p=>p.coins===high).map(p=>p.id);room.phase='gameover';
    addLog(room,`Igra je završena. Pobjednik: ${room.players.filter(p=>room.winner.includes(p.id)).map(p=>p.name).join(', ')}.`);
  } else {room.phase='roundEnd';}
  emitRoom(room);
}

io.on('connection', socket=>{
  socket.on('createRoom', ({name})=>{
    const codeRoom=code();const p={id:socket.id,name:String(name||'Igrač').slice(0,18),color:COLORS[0],coins:3,ready:false,connected:true,hand:[],deck:[],played:[],selected:null};
    const room={code:codeRoom,host:socket.id,players:[p],phase:'lobby',round:0,turn:0,turnOrder:[],selected:{},locations:{ironhold:[],golden:[],forgotten:[],arena:[],bazaar:[]},rewards:[],log:[],winner:[]};rooms.set(codeRoom,room);socket.join(codeRoom);socket.emit('joined',{id:socket.id,code:codeRoom});emitRoom(room);
  });
  socket.on('joinRoom',({code:raw,name})=>{const room=rooms.get(String(raw||'').toUpperCase());if(!room)return socket.emit('errorMsg','Soba ne postoji. Provjeri kod.');if(room.phase!=='lobby')return socket.emit('errorMsg','Igra je već počela.');if(room.players.length>=4)return socket.emit('errorMsg','Soba je puna.');const p={id:socket.id,name:String(name||'Igrač').slice(0,18),color:COLORS[room.players.length],coins:3,ready:false,connected:true,hand:[],deck:[],played:[],selected:null};room.players.push(p);socket.join(room.code);socket.emit('joined',{id:socket.id,code:room.code});emitRoom(room);});
  socket.on('ready',()=>{const room=[...rooms.values()].find(r=>r.players.some(p=>p.id===socket.id));if(!room||room.phase!=='lobby')return;const p=player(room,socket.id);p.ready=!p.ready;emitRoom(room);});
  socket.on('startGame',()=>{const room=[...rooms.values()].find(r=>r.host===socket.id);if(!room||room.phase!=='lobby')return;if(room.players.length<2)return socket.emit('errorMsg','Potrebna su najmanje 2 igrača.');if(!room.players.every(p=>p.ready||p.id===room.host))return socket.emit('errorMsg','Svi igrači moraju biti spremni.');startGame(room);emitRoom(room);});
  socket.on('selectCard',({cardId})=>{const room=[...rooms.values()].find(r=>r.players.some(p=>p.id===socket.id));if(!room||room.phase!=='selecting')return;const p=player(room,socket.id);if(room.selected[p.id])return;const card=p.hand.find(c=>c.id===cardId);if(!card)return;p.hand=p.hand.filter(c=>c.id!==cardId);p.selected={...card};room.selected[p.id]=true;socket.emit('selectedAck',{value:card.value});addLog(room,`${p.name} je odabrao kartu.`);if(Object.keys(room.selected).length===room.players.length){room.phase='placing';room.turn=0;const current=player(room,room.turnOrder[0]);if(current&&current.selected?.value===2){socket.to(current.id).emit('noop');io.to(current.id).emit('spyPeek',{cards:room.players.filter(x=>x.id!==current.id&&x.selected).map(x=>({name:x.name,value:x.selected.value,color:x.color}))});}}emitRoom(room);});
  socket.on('placeCard',({location,boost})=>{const room=[...rooms.values()].find(r=>r.players.some(p=>p.id===socket.id));if(!room||room.phase!=='placing')return;const currentId=room.turnOrder[room.turn];if(currentId!==socket.id)return socket.emit('errorMsg','Još nije tvoj red za postavljanje.');if(!LOCATIONS.includes(location))return;const p=player(room,socket.id);if(!p.selected)return;if(p.selected.value===10&&boost&&p.coins<2)return socket.emit('errorMsg','Nemaš dovoljno novčića za pojačanje.');if(!place(room,p,location,!!boost))return;delete room.selected[p.id];if(room.turn+1<room.turnOrder.length){const next=player(room,room.turnOrder[room.turn+1]);if(next?.selected?.value===2){io.to(next.id).emit('spyPeek',{cards:room.players.filter(x=>x.id!==next.id&&x.selected).map(x=>({name:x.name,value:x.selected.value,color:x.color}))});}}finishTurn(room);});
  socket.on('nextRound',()=>{const room=[...rooms.values()].find(r=>r.players.some(p=>p.id===socket.id));if(!room||room.phase!=='roundEnd')return;if(socket.id!==room.host)return;room.round++;newRound(room);emitRoom(room);});
  socket.on('getHand',()=>{const room=[...rooms.values()].find(r=>r.players.some(p=>p.id===socket.id));if(!room)return;const p=player(room,socket.id);socket.emit('hand',p.hand);});
  socket.on('disconnect',()=>{for(const room of rooms.values()){const p=player(room,socket.id);if(p){p.connected=false;addLog(room,`${p.name} je izgubio vezu.`);emitRoom(room);}}});
});
server.listen(PORT,()=>console.log(`Crowns of the Realm running on ${PORT}`));
