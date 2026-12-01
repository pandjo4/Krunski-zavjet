// Lokalni test-server: lažni socket.io (SSE + POST) koji pokreće pravu mrežnu logiku iz lib/net.js
const http = require('http'), fs = require('fs'), path = require('path');
const { attach } = require('../lib/net');
const PUB = path.join(__dirname, '..', 'public');
const clients = new Map(); const rooms = new Map(); const connHandlers = [];
class Sock {
  constructor(id, res) { this.id = id; this.res = res; this.handlers = {}; this.data = {}; rooms.set(id, new Set([id])); }
  on(e, f) { (this.handlers[e] = this.handlers[e] || []).push(f); return this; }
  emit(e, ...a) { this.res.write(`data: ${JSON.stringify({ e, a })}\n\n`); }
  join(r) { (rooms.get(r) || rooms.set(r, new Set()).get(r)).add(this.id); rooms.get(this.id).add(r); }
  leave(r) { rooms.get(r)?.delete(this.id); }
  fire(e, a) { (this.handlers[e] || []).forEach(f => f(...a)); }
}
const io = {
  on(e, f) { if (e === 'connection') connHandlers.push(f); },
  to(r) { return { emit: (e, ...a) => { for (const id of rooms.get(r) || []) if (clients.has(id)) clients.get(id).emit(e, ...a); } }; }
};
const net = attach(io);
const lib = `window.io=function(){const sid=Math.random().toString(36).slice(2);const h={};const s={on(e,f){(h[e]=h[e]||[]).push(f);return s},off(){return s},emit(e,...a){fetch('/__emit?sid='+sid,{method:'POST',body:JSON.stringify({e,a})})}};const es=new EventSource('/__sse?sid='+sid);es.onmessage=m=>{const {e,a}=JSON.parse(m.data);(h[e]||[]).forEach(f=>f(...a))};es.addEventListener('open',()=>setTimeout(()=>(h.connect||[]).forEach(f=>f()),30));window.__sock=s;return s}`;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/socket.io/socket.io.js') { res.setHeader('content-type', 'text/javascript'); return res.end(lib); }
  if (u.pathname === '/__sse') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' }); res.write(':\n\n');
    const sid = u.searchParams.get('sid'), s = new Sock(sid, res); clients.set(sid, s); connHandlers.forEach(f => f(s));
    req.on('close', () => { s.fire('disconnect', []); clients.delete(sid); }); return;
  }
  if (u.pathname === '/__emit') { let b = ''; req.on('data', d => b += d); req.on('end', () => { const { e, a } = JSON.parse(b); clients.get(u.searchParams.get('sid'))?.fire(e, a); res.end('ok'); }); return; }
  let f = path.join(PUB, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!f.startsWith(PUB) || !fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', mime[path.extname(f)] || 'text/plain'); res.end(fs.readFileSync(f));
});
module.exports = { server, net };
if (require.main === module) server.listen(4010, () => console.log('harness on 4010'));
