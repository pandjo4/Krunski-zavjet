const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const { server } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(4010, r));
  const b = await chromium.launch(); const errs = [];
  const mk = async (name, w = 1280, h = 900) => { const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.on('pageerror', e => errs.push(name + ' PAGEERR ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push(name + ' CONSOLE ' + m.text())); await p.goto('http://localhost:4010/'); return p; };
  const N = +process.argv[2] || 3;
  const pages = []; for (let i = 0; i < N; i++) pages.push(await mk('P' + (i + 1), i === 2 ? 390 : 1280, i === 2 ? 800 : 900));
  await pages[0].screenshot({ path: '/tmp/s_home.png' });
  await pages[0].fill('#name', 'Emir'); await pages[0].click('#btnCreate');
  await pages[0].waitForSelector('#screenLobby:not(.hidden)'); const code = (await pages[0].textContent('#roomCode')).trim();
  for (let i = 1; i < N; i++) { await pages[i].fill('#name', ['Emir', 'Amra', 'Dino', 'Lejla'][i]); await pages[i].fill('#roomInput', code); await pages[i].click('#btnJoin'); await pages[i].waitForSelector('#screenLobby:not(.hidden)'); await pages[i].click('#btnReady'); }
  await sleep(300); await pages[0].screenshot({ path: '/tmp/s_lobby.png' });
  await pages[0].click('#btnStart'); await sleep(1500);
  let shots = 0, guard = 0, over = false;
  while (guard++ < 400 && !over) {
    for (const [i, p] of pages.entries()) {
      const st = await p.evaluate(() => { const S = window.__crowns.S; return S && { ph: S.phase, cur: S.currentPlayer, me: S.you?.id, sel: !!S.you?.selected, hand: S.you?.hand.length, anim: document.querySelector('#sheet:not(.hidden)') ? 1 : 0, ack: S.players.find(x => x.id === S.you.id)?.nextAck, round: S.round }; });
      if (!st) continue;
      if (st.ph === 'gameover') { over = true; break; }
      if (st.ph === 'selecting' && !st.sel && st.hand) { await p.click('#hand .card:nth-child(' + (1 + Math.floor(Math.random() * st.hand)) + ')').catch(() => { }); await p.click('#btnConfirm', { timeout: 1500 }).catch(() => { }); }
      if (st.ph === 'placing' && st.cur === st.me) { await sleep(900); if (shots < 3 && i === 0) { await p.screenshot({ path: `/tmp/s_place${shots++}.png` }); } const locs = ['ironhold', 'golden', 'forgotten', 'arena', 'bazaar']; await p.click(`.loc[data-k="${locs[Math.floor(Math.random() * 5)]}"]`, { timeout: 2000 }).catch(() => { }); }
      if (st.ph === 'roundEnd' && st.anim && !st.ack) { if (i === 0) await p.screenshot({ path: `/tmp/s_roundend${st.round}.png` }); await p.click('#btnNext').catch(() => { }); }
    }
    await sleep(250);
  }
  console.log('game over reached:', over, 'iterations', guard);
  await pages[0].waitForSelector('#btnLeaveOver',{timeout:60000}); await sleep(1500);
  await pages[0].screenshot({ path: '/tmp/s_over.png' }); await pages[2].screenshot({ path: '/tmp/s_over_mobile.png' });
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  await b.close(); process.exit(0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
