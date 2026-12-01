const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const { server } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const assert = require('assert');
(async () => {
  await new Promise(r => server.listen(4011, r));
  const b = await chromium.launch(); const errs = [];
  const mk = async (name, w, h) => { const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.on('pageerror', e => errs.push(name + ' ' + e.message)); await p.goto('http://localhost:4011/'); return p; };
  const pages = [await mk('A', 1280, 900), await mk('B', 390, 800), await mk('C', 1280, 900), await mk('D', 1280, 900)];
  await pages[0].fill('#name', 'Emir'); await pages[0].click('#btnCreate'); await pages[0].waitForSelector('#screenLobby:not(.hidden)');
  const code = (await pages[0].textContent('#roomCode')).trim();
  const names = ['Emir', 'Amra', 'Dino', 'Lejla'];
  for (let i = 1; i < 4; i++) { await pages[i].fill('#name', names[i]); await pages[i].fill('#roomInput', code); await pages[i].click('#btnJoin'); await pages[i].waitForSelector('#screenLobby:not(.hidden)'); await pages[i].click('#btnReady'); }
  // peti igrač ne može
  const extra = await mk('E', 800, 600); await extra.fill('#roomInput', code); await extra.click('#btnJoin'); await sleep(400);
  assert((await extra.textContent('#toasts')).includes('puna'), 'soba puna toast');
  await pages[0].click('#btnStart'); await sleep(1500);
  await pages[1].screenshot({ path: '/tmp/m_select.png' });
  // pravila
  await pages[0].click('#btnRules'); await sleep(300); await pages[0].click('.tabs button[data-t=cards]'); await sleep(500); await pages[0].screenshot({ path: '/tmp/s_cards.png' }); await pages[0].keyboard.press('Escape');
  // svi biraju; B (mobile) osvježi stranicu usred igre
  for (const p of pages) { await p.click('#hand .card:nth-child(2)'); await p.click('#btnConfirm'); }
  await sleep(500);
  await pages[1].reload(); await pages[1].waitForSelector('#screenGame:not(.hidden)', { timeout: 8000 });
  await sleep(800);
  const st = await pages[1].evaluate(() => { const S = window.__crowns.S; return { ph: S.phase, hand: S.you.hand.length, sel: !!S.you.selected }; });
  console.log('nakon reloada:', st); assert(st.hand === 5 && st.sel, 'reconnect vraća ruku i odabranu kartu');
  await pages[1].screenshot({ path: '/tmp/m_resumed.png' });
  // odspojeni igrač (D) se odigra automatski nakon 7s
  await pages[3].close(); await sleep(500);
  let placed = 0;
  for (let t = 0; t < 40; t++) {
    for (const p of pages.slice(0, 3)) { const s = await p.evaluate(() => { const S = window.__crowns.S; return { ph: S.phase, cur: S.currentPlayer, me: S.you.id, sel: !!S.you.selected, n: S.you.hand.length }; }).catch(() => null); if (!s) continue;
      if (s.ph === 'selecting' && !s.sel) { await p.click('#hand .card:nth-child(1)').catch(() => { }); await p.click('#btnConfirm').catch(() => { }); }
      if (s.ph === 'placing' && s.cur === s.me) { await sleep(600); await p.click('.loc[data-k=bazaar]', { timeout: 2000 }).catch(() => { }); placed++; } }
    const ph = await pages[0].evaluate(() => window.__crowns.S.phase); if (ph === 'selecting' && (await pages[0].evaluate(() => window.__crowns.S.playNumber)) >= 1) break; await sleep(500);
  }
  const pn = await pages[0].evaluate(() => window.__crowns.S.playNumber); console.log('potez nakon auto-igre odspojenog igrača:', pn); assert(pn >= 1, 'igra napreduje i bez odspojenog igrača');
  console.log('GREŠKE:', errs.length ? errs : 'nema'); await b.close(); process.exit(0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
