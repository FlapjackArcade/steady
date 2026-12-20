// node tests/core-summary.js <appdir> [path to Flapjack Core app/health.js]
// Summary for Flapjack Core (1.1.0-core.2). Needs jsdom. Fictional data only.
// Runs without fake-indexeddb: the app falls back to localStorage.
const path = require('path'), fs = require('fs');
const {JSDOM} = require(require.resolve('jsdom', {paths:[process.cwd()]}));
const dir = process.argv[2], corePath = process.argv[3];
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/<script src="app.js"><\/script>/, '');
const dom = new JSDOM(html, {url:'https://flapjackarcade.github.io/steady/', pretendToBeVisual:true, runScripts:'outside-only'});
const w = dom.window;
delete w.indexedDB;
w.matchMedia = () => ({matches:false, addEventListener(){}});
w.HTMLElement.prototype.animate = function () { return {finished:Promise.resolve()}; };
w.HTMLElement.prototype.scrollIntoView = function () {};
w.HTMLElement.prototype.setPointerCapture = function () {};
w.scrollTo = () => {};
w.HTMLCanvasElement.prototype.getContext = () => null;
const blobs = [], downloads = [], copies = [];
w.URL.createObjectURL = b => { blobs.push(b); return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () { downloads.push(this.download); };
Object.defineProperty(w.navigator, 'clipboard', {value:{writeText:async s => { copies.push(s); }}, configurable:true});
const errs = []; w.addEventListener('error', e => errs.push(e.message));
console.error = (...a) => { errs.push(a.join(' ')); };
w.localStorage.setItem('steady-state', JSON.stringify({v:1, setup:true, created:Date.now() - 20 * 864e5}));
w.eval(fs.readFileSync(path.join(dir, 'app.js'), 'utf8'));
let ok = 0, bad = 0;
const t = (name, c) => { if (c) ok++; else { bad++; console.log('FAIL', name); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const click = el => { if (!el) throw new Error('no element'); el.dispatchEvent(new w.MouseEvent('click', {bubbles:true})); };
const readBlob = b => new Promise(r => { const fr = new w.FileReader(); fr.onload = () => r(fr.result); fr.readAsText(b); });
(async () => {
  await sleep(300);
  const A = w.__steady, $ = s => w.document.querySelector(s);
  t('loads 1.1.0-core.2', A && A.VERSION === '1.1.0-core.2' && A.S.setup === true);
  /* five earlier days under every goal, then today: under on nicotine and caffeine, over on bowls */
  const S = A.S, td = A.today();
  S.goals = {nic:{mode:'cut', days:2.5, ease:false}, weed:{mode:'cut', days:5, bowls:2, ease:false}, caf:{mode:'cut', mg:450, ease:false}, easedAt:''};
  S.cfg.wd.on = false;
  const add = (d, k, amt, i) => S.log.push({id:'x' + d + k + i, k, amt, cost:123, d, t:Date.parse(d + 'T12:00:00') + i * 6e4, name:k === 'caf' ? 'Work drip coffee' : ''});
  for (let i = 5; i >= 1; i--) { const d = A.addDays(td, -i); S.seen[d] = 1; add(d, 'nic', .3, 1); add(d, 'fl', 1, 2); add(d, 'caf', 200, 3); }
  S.seen[td] = 1; add(td, 'nic', .2, 1); add(td, 'fl', 3, 2); add(td, 'caf', 300, 3);
  const before = JSON.stringify(A.S);
  const x = A.coreSummary();
  t('kind and app', x.kind === 'flapjack-health-summary' && x.v === 1 && x.app === 'steady' && x.appVersion === '1.1.0-core.2' && x.day === td);
  t('exported now', Math.abs(Date.parse(x.exportedAt) - Date.now()) < 5000);
  // Slots, in Steady's own goal order: Habit 1 is nicotine, 2 weed, 3 caffeine here. Only Steady knows that.
  const g = {nic:x.goals[0], weed:x.goals[1], caf:x.goals[2]};
  t('three goals in order, named only by slot', x.goals.map(o => o.id).join() === 'habita,habitb,habitc' && x.goals.map(o => o.label).join() === 'Habit 1,Habit 2,Habit 3');
  t('nicotine on track, 6 days', g.nic.today === 'on' && g.nic.streak === 6 && g.nic.best === 6 && g.nic.mode === 'cut');
  t('weed over today, streak kept at 5', g.weed.today === 'over' && g.weed.streak === 5 && g.weed.best === 5);
  t('caffeine on track, 6 days', g.caf.today === 'on' && g.caf.streak === 6);
  t('matches the app\'s own streaks', ['nic', 'weed', 'caf'].every((k, i) => x.goals[i].streak === A.streak(k)));
  t('never names what is being cut', !/nic|weed|caf|Nicotine|Weed|Caffeine|💨|🌿|☕/i.test(JSON.stringify(x)));
  t('only the known fields', JSON.stringify(Object.keys(x)) === JSON.stringify(['kind', 'v', 'app', 'appVersion', 'exportedAt', 'day', 'goals']) &&
    x.goals.every(o => JSON.stringify(Object.keys(o)) === JSON.stringify(['id', 'label', 'mode', 'today', 'streak', 'best'])));
  t('no amounts, money, drinks or times', !/amt|cost|123|mg|300|200|drip|"t":|\$|price/i.test(JSON.stringify(x)));
  t('building it changes nothing', JSON.stringify(A.S) === before);
  /* a break goal counts days without it */
  S.goals.weed.mode = 'quit';
  const q = A.coreSummary().goals[1];
  t('break goal', q.mode === 'break' && q.today === 'over' && q.streak === 0);
  S.goals.weed.mode = 'cut';
  /* the sheet in More */
  A.setView('more'); await sleep(20);
  click($('[data-a="core"]')); await sleep(20);
  const sheet = $('#sheet');
  t('sheet preview', /2 of 3 goals on track today/.test(sheet.textContent) && /Habit 2 · over today · 5 days in a row/.test(sheet.textContent));
  t('sheet says what is left out', /never sees which habit is which, amounts, logs, times, money or notes/.test(sheet.textContent) && !/\b(?:nicotine|weed|caffeine|thc)\b|💨|🌿|☕/i.test(sheet.textContent));
  click($('#sheet [data-a="ccopy"]')); await sleep(20);
  const copied = copies.length === 1 ? JSON.parse(copies[0]) : null;
  t('copy gives the summary', copied && copied.app === 'steady' && copied.goals.length === 3 && copies[0].length < 1000);
  click($('#sheet [data-a="csave"]')); await sleep(20);
  t('file saved', downloads.length === 1 && downloads[0] === `steady-core-summary-${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}.json`);
  const fileText = blobs.length ? await readBlob(blobs[blobs.length - 1]) : '';
  t('file holds the same summary', JSON.parse(fileText || '{}').goals?.length === 3);
  t('copy and save change nothing', JSON.stringify(A.S) === before && w.localStorage.getItem('steady-state') !== null);
  /* nothing tracked */
  S.on = {nic:false, weed:false, caf:false};
  t('nothing tracked', A.coreSummary().goals.length === 0);
  S.on = {nic:true, weed:true, caf:true};
  /* the contract with Flapjack Core */
  if (corePath) {
    const H = require(path.resolve(corePath));
    let parsed = null; try { parsed = H.parse(copies[0]); } catch (e) { console.log(e.message); }
    t('Flapjack Core reads it', parsed && parsed.app === 'steady' && parsed.goals.filter(o => o.today === 'on').length === 2);
    t('and keeps it fresh for today', parsed && H.status(parsed, parsed.day).fresh);
  }
  t('no errors', errs.length === 0); if (errs.length) console.log(errs);
  console.log(`${ok} ok, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})();
