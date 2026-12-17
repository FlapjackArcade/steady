// node tests/test1.js <appdir>  (needs jsdom@24 and fake-indexeddb@6 installed next to where it runs)
const path = require('path'), fs = require('fs');
const {JSDOM} = require(require.resolve('jsdom', {paths:[process.cwd()]}));
require(require.resolve('fake-indexeddb/auto', {paths:[process.cwd()]}));
const dir = process.argv[2];
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/<script src="app.js"><\/script>/, '');
const dom = new JSDOM(html, {url:'https://flapjackarcade.github.io/steady/', pretendToBeVisual:true, runScripts:'outside-only'});
const w = dom.window;
w.indexedDB = indexedDB; w.IDBKeyRange = IDBKeyRange;
w.matchMedia = () => ({matches:false, addEventListener(){}});
w.HTMLElement.prototype.animate = function () { return {finished:Promise.resolve()}; };
w.HTMLElement.prototype.scrollIntoView = function () {};
w.HTMLElement.prototype.setPointerCapture = function () {};
w.scrollTo = () => {};
w.HTMLCanvasElement.prototype.getContext = () => null;
const errs = []; w.addEventListener('error', e => errs.push(e.message));
const origErr = console.error; console.error = (...a) => { errs.push(a.join(' ')); };
w.eval(fs.readFileSync(path.join(dir, 'app.js'), 'utf8'));
let ok = 0, bad = 0;
const t = (name, c) => { if (c) ok++; else { bad++; console.log('FAIL', name); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const click = el => { if (!el) throw new Error('no element'); el.dispatchEvent(new w.MouseEvent('click', {bubbles:true})); };
const ptr = (el, type, y, id = 1) => { const e = new w.MouseEvent(type, {bubbles:true, clientY:y}); Object.defineProperty(e, 'pointerId', {value:id}); el.dispatchEvent(e); };
(async () => {
  await sleep(300);
  const A = w.__steady, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
  t('loads', A && A.S.v === 1);
  t('setup shows', !$('#setup').classList.contains('hidden') && /Steady/.test($('#setup').textContent));
  // walk the setup
  click($('[data-su="next"]'));
  t('step 1 picks', $$('.pk').length === 3 && /Disposables/.test($('#setup').textContent));
  click($('[data-su="next"]'));
  t('step 2 usual', /usual day/.test($('#setup').textContent) && $$('#setup .stepper').length >= 6);
  // bump caffeine usual with the stepper
  const umg = $('[data-st="umg"] [data-d="1"]'); umg.dispatchEvent(new w.MouseEvent('pointerdown', {bubbles:true})); umg.dispatchEvent(new w.MouseEvent('pointerup', {bubbles:true}));
  t('stepper bumps', A.S.usual.cafMg === 625);
  click($('[data-su="next"]'));
  t('goals suggested', A.S.goals.caf.mg === 530 && A.S.goals.nic.days === 2.5 && A.S.goals.weed.bowls === 2 && A.S.goals.weed.days === 5);
  click($('[data-su="done"]'));
  await sleep(50);
  t('setup done', A.S.setup && $('#setup').classList.contains('hidden'));
  t('ease on', A.S.goals.caf.ease && A.S.goals.nic.ease);
  t('three cards', $$('.vc').length === 3);
  t('two tanks', $$('.tank').length === 2);
  t('drinks chips', $$('.drk').length === 6);
  t('seen today', A.S.seen[A.today()] === 1);
  // tank drag: fake the glass at y 100..268
  const tank = $('.tank[data-tank="nic"]'), glass = tank.querySelector('.tk-glass');
  glass.getBoundingClientRect = () => ({top:100, height:168, left:0, width:84, bottom:268, right:84});
  ptr(tank, 'pointerdown', 100); ptr(w.document, 'pointermove', 100 + 168 * .2); ptr(w.document, 'pointerup', 100 + 168 * .2);
  await sleep(20);
  t('tank logged 20%', Math.abs(A.S.tanks.nic.lvl - .8) < .011 && Math.abs(A.dayUse(A.today()).nic - .2) < .011);
  t('cost logged', A.S.log.find(e => e.k === 'nic').cost === 100);
  t('card shows 20%', /20%/.test($('.vc[data-v="nic"] .big').textContent));
  // drag up takes back today's use
  A.setTank('nic', .9); t('drag up undoes', Math.abs(A.dayUse(A.today()).nic - .1) < .011 && Math.abs(A.S.tanks.nic.lvl - .9) < .011);
  // over goal (goal lasts 3 days = 33%/day)
  A.setTank('nic', .5); t('over goal', !A.underGoal('nic', A.dayUse(A.today())));
  A.renderAll(); t('over chip', /A bit over/.test($('.vc[data-v="nic"]').textContent));
  // new pod
  const r = A.newTank('nic', true); t('new pod logs rest', Math.abs(A.dayUse(A.today()).nic - 1) < .011 && A.S.tanks.nic.lvl === 1 && r.entry.k === 'nicNew');
  // bowls
  click($('[data-a="bowl"]')); click($('[data-a="bowl"]'));
  t('2 bowls', A.dayUse(A.today()).bowls === 2 && A.underGoal('weed', A.dayUse(A.today())));
  click($('[data-a="bowl"]')); t('3 bowls over', !A.underGoal('weed', A.dayUse(A.today())));
  click($('[data-a="unbowl"]')); t('take one back', A.dayUse(A.today()).bowls === 2);
  // caffeine
  click($('[data-drink="bang"]'));
  t('bang 300', A.dayUse(A.today()).mg === 300 && A.S.drinks.find(d => d.id === 'bang').n === 1);
  t('ring shows', /300/.test($('.rg-in').textContent));
  t('in system', A.cafNow() >= 299);
  const later = A.cafNow(Date.now() + 5 * 36e5); t('half life', later >= 145 && later <= 155);
  t('under 100 later', A.cafUnder(100) > Date.now());
  A.addDrink('dunk'); A.renderAll(); t('over caf', A.dayUse(A.today()).mg === 560 && !A.underGoal('caf', A.dayUse(A.today())));
  // drinks sheet and custom
  click($('[data-a="drinks"]')); t('drinks sheet', $$('.dl').length === 9);
  click($('[data-a="addc"]')); await sleep(10); t('custom 100', A.dayUse(A.today()).mg === 660);
  // log sheet remove
  click($('.vc[data-v="caf"] [data-a="log"]')); const n0 = A.S.log.length; click($('#sheet [data-rm]')); t('removed', A.S.log.length === n0 - 1);
  // money: usual caf $8, spent bang 2.50 + dunk 4.50 (+ maybe custom free)
  const u = A.dayUse(A.today()); t('caf cost', u.cost.caf === 700 || u.cost.caf === 250 || u.cost.caf === 450);
  // yesterday: an under-goal day for streaks
  const y = A.addDays(A.today(), -1), y2 = A.addDays(A.today(), -2);
  A.S.seen[y] = 1; A.S.seen[y2] = 1; A.S.lastEval = '';
  const ts = Date.parse(y + 'T15:00:00');
  A.S.log.push({id:'x1', k:'caf', amt:200, cost:250, name:'Alani Nu', t:ts, d:y});
  A.S.log.push({id:'x2', k:'fl', amt:1, cost:200, t:ts, d:y});
  A.S.log.push({id:'x3', k:'nic', amt:.2, cost:100, from:1, t:ts, d:y});
  t('streak caf 2', A.streak('caf') === 2);
  t('streak nic', A.streak('nic') === 2);
  t('free streak weed 0', A.freeStreak('weed') === 0);
  A.evaluate(); t('awards', A.S.wins.day1 && A.S.wins.sweep && A.S.wins.free1);
  t('saved yesterday', A.savedOn(y) > 0);
  // ease the goals down after a week
  A.S.goals.easedAt = A.addDays(A.today(), -7);
  const m = A.easeGoals(); t('eased', m.length >= 3 && A.S.goals.caf.mg === 480 && A.S.goals.nic.days === 3 && A.S.goals.weed.bowls === 1.5 && A.limits().bowls === 1);
  // views
  A.setView('trends'); t('trends', $$('.bar').length === 14 && /goal/.test($('#trendsBody').textContent));
  click($('[data-tn="30"]')); t('30 days', $$('.bar').length === 30);
  click($('[data-tk="caf"]')); t('caf trend', /mg of caffeine/.test($('#trendsBody').textContent));
  A.setView('wins'); t('wins', /Streaks/.test($('#winsBody').textContent) && $$('.badge.got').length >= 4 && $$('.cd').length >= 28);
  click($('[data-a="goals"]')); t('goals sheet', $$('#sheet .gs').length === 3);
  click($('#sheet [data-mode="caf"] [data-m="quit"]')); t('quit mode', A.S.goals.caf.mode === 'quit' && A.limits().mg === 0);
  click($('#sheet [data-mode="caf"] [data-m="cut"]'));
  A.setView('more'); t('more', /Passcode/.test($('#moreBody').textContent));
  click($('[data-a="daystart"]')); click($('[data-ds="0"]')); t('day start', A.S.settings.dayStart === 0);
  click($('[data-a="drinkset"]')); click($('[data-a="newd"]')); $('#dName').value = 'Celsius'; click($('#sheet [data-a="save"]'));
  t('new drink', A.S.drinks.some(d => d.name === 'Celsius' && d.mg === 150));
  // craving
  A.setView('today'); click($('[data-a="urge"]')); t('breathe sheet', /Breathe/.test($('#sheet').textContent));
  click($('#sheet [data-uk="nic"]')); click($('#sheet [data-a="won"]')); await sleep(20);
  t('craving won', A.S.urges.length === 1 && A.S.urges[0].k === 'nic' && A.S.wins.urge1);
  // shelf
  click($('#shelfTab')); t('shelf', $('#shelf').classList.contains('on'));
  click($('[data-l="theme"]')); t('theme', A.S.settings.theme === 'sea' && w.document.body.classList.contains('th-sea'));
  click($('[data-l="mode"]')); t('night', w.document.body.classList.contains('night'));
  click($('[data-l="simple"]')); t('simple', w.document.body.classList.contains('simple'));
  // normalize keeps things
  const n = A.normalize(JSON.parse(JSON.stringify(A.S))); t('normalize', n.log.length === A.S.log.length && n.goals.caf.mg === A.S.goals.caf.mg && n.cfg.fl.gBowl === .25);
  const nj = A.normalize({log:[{}], drinks:[]}); t('normalize junk', A.normalize(null).v === 1 && nj.drinks.length === 9 && nj.log.length === 0); if (nj.drinks.length !== 9) console.log(nj.drinks.length, nj.log);
  // passcode hash
  const h1 = await A.hashPin('1234', 'salt'), h2 = await A.hashPin('1234', 'salt'), h3 = await A.hashPin('1235', 'salt'); t('pin hash', h1 === h2 && h1 !== h3);
  await sleep(500);
  t('no errors', !errs.length); if (errs.length) console.log(errs.slice(0, 5));
  console.log(`${ok} ok, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(1); });
