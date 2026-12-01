const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { attach } = require('./lib/net');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' }, pingInterval: 20000, pingTimeout: 30000 });
const PORT = process.env.PORT || 3000;

const state = attach(io);
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '5m', extensions: ['html'] }));
app.get('/health', (_, res) => res.json({ ok: true, game: 'Crowns of the Realm', rooms: state.rooms.size }));

server.listen(PORT, () => console.log(`Crowns of the Realm running on ${PORT}`));
