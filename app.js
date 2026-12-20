/* Steady: ease up on nicotine, weed and caffeine, one day at a time.
   Everything lives only on this phone. Nothing is sent anywhere. */
(() => {
'use strict';
const VERSION = '1.1.0-core.2';
const STORE_KEY = 'steady-state';
const DB_NAME = 'steady-app';

/* ---------------- helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const wait = ms => new Promise(r => setTimeout(r, ms));
const fmt = c => { c = Math.round(c); const neg = c < 0; c = Math.abs(c); return (neg ? '-' : '') + '$' + (c / 100).toLocaleString('en-US', {minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2}); };
const fmt0 = c => '$' + Math.round(Math.abs(c) / 100).toLocaleString('en-US');
const pct = f => Math.round(f * 100) + '%';
const plural = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
const dayStr = ts => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const addDays = (d, n) => dayStr(Date.parse(d + 'T12:00:00') + n * 864e5);
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dowName = d => DAYS[new Date(d + 'T12:00:00').getDay()];
const monDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric'});
const clock = ts => new Date(ts).toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit'});
/* your day starts at 4 AM by default, so a late night still counts as the same day */
const dayOf = ts => dayStr(ts - (S.settings.dayStart || 0) * 36e5);
const today = () => dayOf(Date.now());
const round1 = n => Math.round(n * 10) / 10;
const nice = n => (Math.round(n * 10) / 10).toString();

/* ---------------- what you track ---------------- */
const VICES = {
  nic: {name:'Nicotine', emoji:'💨', color:'#8ecdf7'},
  weed: {name:'Weed', emoji:'🌿', color:'#9ad79a'},
  caf: {name:'Caffeine', emoji:'☕', color:'#e7b77a'},
};
const VKEYS = ['nic', 'weed', 'caf'];
const TANK_NAMES = ['Pod', 'Disposable', 'Bottle', 'Cart'];
/* caffeine amounts as labeled or listed by the brand; prices are guesses to change in More */
const DRINKS = [
  {id:'bang', name:'Bang Energy', emoji:'⚡', mg:300, price:250},
  {id:'alani', name:'Alani Nu', emoji:'🥤', mg:200, price:250},
  {id:'brc300', name:'Black Rifle can 300', emoji:'🥫', mg:300, price:350},
  {id:'brc200', name:'Black Rifle can 200', emoji:'🥫', mg:200, price:300},
  {id:'drip', name:'Work drip coffee', emoji:'☕', mg:140, price:0},
  {id:'sbux', name:'Starbucks cold brew (grande)', emoji:'🧋', mg:205, price:525},
  {id:'dunk', name:"Dunkin' cold brew (medium)", emoji:'🧋', mg:260, price:450},
  {id:'green', name:'Green tea', emoji:'🍵', mg:30, price:0},
  {id:'black', name:'Black tea', emoji:'🫖', mg:45, price:0},
];
const DRINK_EMOJIS = ['☕', '🥤', '⚡', '🥫', '🧋', '🍵', '🫖', '🧃', '🍫', '💊', '🥛', '⭐'];

/* ---------------- state ---------------- */
function blank() {
  return {v:1, created:Date.now(), setup:false,
    on:{nic:true, weed:true, caf:true},
    cfg:{
      nic:{tank:'Pod', price:500, ml:0, strength:0},
      wd:{on:true, tank:'Disposable', price:3000, g:1},
      fl:{on:true, gBowl:.25, eighth:3000},
    },
    drinks:DRINKS.map(d => ({...d, n:0})),
    tanks:{nic:{lvl:1, since:Date.now()}, wd:{lvl:1, since:Date.now()}},
    log:[], urges:[], seen:{}, wins:{}, notes:{},
    usual:{nic:2, wd:4, bowls:3, cafMg:600, cafCost:800},
    goals:{nic:{mode:'cut', days:2.5, ease:false}, weed:{mode:'cut', days:5, bowls:2, ease:false}, caf:{mode:'cut', mg:450, ease:false}, easedAt:''},
    jar:{name:''},
    lastEval:'',
    settings:{sound:true, motion:'full', theme:'sage', mode:'auto', simple:false, dayStart:4, lock:null},
    updatedAt:Date.now()};
}
function normalize(o) {
  const b = blank();
  if (!o || typeof o !== 'object') return b;
  const S2 = Object.assign(b, o);
  S2.settings = Object.assign(blank().settings, o.settings || {});
  S2.on = Object.assign(blank().on, o.on || {});
  const bc = blank().cfg; S2.cfg = {nic:Object.assign(bc.nic, (o.cfg || {}).nic || {}), wd:Object.assign(bc.wd, (o.cfg || {}).wd || {}), fl:Object.assign(bc.fl, (o.cfg || {}).fl || {})};
  const bt = blank().tanks; S2.tanks = {nic:Object.assign(bt.nic, (o.tanks || {}).nic || {}), wd:Object.assign(bt.wd, (o.tanks || {}).wd || {})};
  ['nic', 'wd'].forEach(k => { S2.tanks[k].lvl = clamp(+S2.tanks[k].lvl || 0, 0, 1); });
  S2.usual = Object.assign(blank().usual, o.usual || {});
  const bg = blank().goals; o.goals = o.goals || {};
  S2.goals = {nic:Object.assign(bg.nic, o.goals.nic || {}), weed:Object.assign(bg.weed, o.goals.weed || {}), caf:Object.assign(bg.caf, o.goals.caf || {}), easedAt:o.goals.easedAt || ''};
  S2.drinks = (Array.isArray(o.drinks) && o.drinks.length ? o.drinks : blank().drinks).filter(d => d && d.name).map(d => ({id:String(d.id || uid()), name:String(d.name).slice(0, 40), emoji:d.emoji || '☕', mg:clamp(Math.round(+d.mg || 0), 0, 2000), price:clamp(Math.round(+d.price || 0), 0, 100000), n:+d.n || 0}));
  S2.log = (Array.isArray(o.log) ? o.log : []).filter(e => e && e.k && e.t).map(e => ({...e, id:e.id || uid(), t:+e.t, d:e.d || dayStr(+e.t)}));
  S2.urges = Array.isArray(o.urges) ? o.urges.filter(u => u && u.t) : [];
  ['seen', 'wins', 'notes'].forEach(k => { if (!S2[k] || typeof S2[k] !== 'object' || Array.isArray(S2[k])) S2[k] = {}; });
  S2.jar = Object.assign({name:''}, o.jar || {});
  return S2;
}
let S = blank();

/* ---------------- storage ---------------- */
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch(e => { dbp = null; throw e; });
  return dbp;
}
async function load() {
  try {
    const d = await db();
    const v = await new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get('state'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    if (v) return v;
  } catch (e) {}
  try { const l = localStorage.getItem(STORE_KEY); if (l) return JSON.parse(l); } catch (e) {}
  return null;
}
let saveTimer = null;
function save() { S.updatedAt = Date.now(); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 120); }
async function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  const copy = JSON.parse(JSON.stringify(S));
  try { localStorage.setItem(STORE_KEY, JSON.stringify(copy)); } catch (e) {}
  try {
    const d = await db();
    await new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(copy, 'state'); t.oncomplete = res; t.onerror = () => rej(t.error); });
  } catch (e) {}
}

/* ---------------- sound (made on the fly, no files) ---------------- */
let AC = null;
function ac() {
  if (!AC) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    try {
      AC = new C();
      /* a soft low-pass on everything so nothing sounds bright or tinny */
      const lp = AC.createBiquadFilter(), g = AC.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 1800; lp.Q.value = .5; g.gain.value = .9;
      lp.connect(g).connect(AC.destination); AC.out = lp;
    } catch (e) { return null; }
  }
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
['touchstart', 'pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => ac(), {passive:true}));
function tone(f, dur, type = 'sine', vol = .15, when = 0, slide) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.02, dur / 3)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.out || a.destination); o.start(t); o.stop(t + dur + .02);
}
function swell(f, dur, vol = .05) {
  const a = ac(); if (!a) return;
  const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
  o.type = 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .45); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.out || a.destination); o.start(t); o.stop(t + dur + .05);
}
function noise(dur, vol = .12, when = 0, f1 = 800, f2 = 3000) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + when, n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.value = vol;
  s.connect(f).connect(g).connect(a.out || a.destination); s.start(t);
}
/* warm and low: soft sine tones, little water bubbles and a wooden knock */
const SFX = {
  tap() { tone(290, .07, 'sine', .07, 0, 240); },
  pop() { tone(230, .11, 'sine', .09, 0, 360); },
  bubble() { tone(180 + Math.random() * 60, .09, 'sine', .06, 0, 320 + Math.random() * 80); },
  glug() { tone(150, .14, 'sine', .1, 0, 260); tone(200, .1, 'sine', .06, .08, 300); },
  knock() { tone(170, .12, 'sine', .14, 0, 110); noise(.05, .05, 0, 300, 180); },
  swish() { noise(.2, .05, 0, 320, 1100); },
  error() { tone(196, .16, 'sine', .07, 0, 165); tone(147, .24, 'sine', .06, .14); },
  chime() { tone(392, .5, 'sine', .05); tone(494, .7, 'sine', .04, .09); },
  sparkle() { [330, 392, 494, 659].forEach((f, i) => tone(f, .45, 'sine', .04, i * .09)); },
  done() { tone(262, .6, 'sine', .06); tone(330, .7, 'sine', .05, .1); tone(392, .8, 'sine', .045, .2); tone(523, 1, 'sine', .035, .32); },
  inhale() { swell(196, 3.8, .035); swell(294, 3.8, .02); },
  exhale() { swell(165, 5.6, .035); swell(247, 5.6, .018); },
};
function sfx(n) { if (S.settings.sound === false) return; try { SFX[n](); } catch (e) {} }

/* ---------------- motion helpers ---------------- */
const calm = () => S.settings.motion === 'calm';
const fx = () => $('#fx');
function center(el) { const r = el.getBoundingClientRect(); return {x:r.left + r.width / 2, y:r.top + r.height / 2}; }
function popText(pt, text, c = '') {
  if (calm() || !pt) return;
  if (pt.getBoundingClientRect) pt = center(pt);
  const n = document.createElement('div'); n.className = 'fpop ' + c; n.textContent = text; fx().appendChild(n);
  n.animate([
    {transform:`translate(${pt.x}px,${pt.y}px) translate(-50%,-50%) scale(.6)`, opacity:0},
    {transform:`translate(${pt.x}px,${pt.y - 18}px) translate(-50%,-50%) scale(1.12)`, opacity:1, offset:.2},
    {transform:`translate(${pt.x}px,${pt.y - 24}px) translate(-50%,-50%) scale(1)`, opacity:1, offset:.7},
    {transform:`translate(${pt.x}px,${pt.y - 64}px) translate(-50%,-50%) scale(.95)`, opacity:0}
  ], {duration:1500, easing:'ease-out', fill:'both'}).finished.then(() => n.remove(), () => n.remove());
}
function sparkle(el, n = 10) {
  if (calm() || !el) return;
  const c = el.x != null ? el : center(el), cols = ['#ffd23f', '#fff3b0', '#ffffff', '#9be3c4'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('div'); s.className = 'fspark'; s.textContent = i % 3 ? '✦' : '✧';
    s.style.color = cols[i % cols.length]; s.style.fontSize = (12 + Math.random() * 14) + 'px'; fx().appendChild(s);
    const a = (i / n) * Math.PI * 2 + Math.random() * .5, d = 36 + Math.random() * 46, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d * .75;
    s.animate([
      {transform:`translate(${c.x}px,${c.y}px) translate(-50%,-50%) scale(.2)`, opacity:0},
      {transform:`translate(${(c.x + x) / 2}px,${(c.y + y) / 2}px) translate(-50%,-50%) scale(1.3) rotate(90deg)`, opacity:1, offset:.35},
      {transform:`translate(${x}px,${y - 14}px) translate(-50%,-50%) scale(.4) rotate(200deg)`, opacity:0}
    ], {duration:650 + Math.random() * 300, delay:Math.random() * 90, easing:'cubic-bezier(.2,.8,.3,1)', fill:'both'}).finished.then(() => s.remove(), () => s.remove());
  }
}
function reward(el, big = false) { sparkle(el, big ? 18 : 10); sfx(big ? 'sparkle' : 'chime'); }
function cls(el, c, ms = 600) { if (!el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), ms); }
function confetti(n = 110) {
  if (calm()) return;
  const cv = $('#confetti'), dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  const g = cv.getContext && cv.getContext('2d'); if (!g) return; g.scale(dpr, dpr);
  const cols = ['#ffcf4a', '#8fd694', '#9be3c4', '#8ecdf7', '#c9b2ff', '#fff', '#ffa98a'];
  const P = Array.from({length:n}, () => ({x:innerWidth / 2 + (Math.random() - .5) * 80, y:innerHeight * .4, vx:(Math.random() - .5) * 15, vy:-Math.random() * 15 - 6,
    r:Math.random() * 6.28, vr:(Math.random() - .5) * .4, w:6 + Math.random() * 8, h:4 + Math.random() * 6, c:cols[Math.floor(Math.random() * cols.length)]}));
  const t0 = performance.now();
  const step = now => {
    g.clearRect(0, 0, innerWidth, innerHeight);
    const age = now - t0;
    P.forEach(p => {
      p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = clamp(1 - (age - 2000) / 800, 0, 1);
      g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
    });
    if (age < 2800) requestAnimationFrame(step); else g.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(step);
}
let toastT = null;
function toast(msg, ms = 2600, act) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (act ? `<button type="button" class="tact">${esc(act.label)}</button>` : '');
  t.onclick = act ? ev => { if (ev.target.closest('.tact')) { t.classList.remove('on'); clearTimeout(toastT); t.onclick = null; act.fn(); } } : null;
  t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}

/* ---------------- numbers for a day ---------------- */
const wdOn = () => S.on.weed && S.cfg.wd.on;
const flOn = () => S.on.weed && S.cfg.fl.on;
const onKeys = () => VKEYS.filter(k => S.on[k]);
const logsOn = d => S.log.filter(e => e.d === d);
const bowlCost = () => S.cfg.fl.gBowl * S.cfg.fl.eighth / 3.5;
function dayUse(d) {
  const u = {nic:0, wd:0, bowls:0, mg:0, cost:{nic:0, weed:0, caf:0}, drinks:{}};
  for (const e of S.log) {
    if (e.d !== d) continue;
    if (e.k === 'nic') { u.nic += e.amt; u.cost.nic += e.cost || 0; }
    else if (e.k === 'wd') { u.wd += e.amt; u.cost.weed += e.cost || 0; }
    else if (e.k === 'fl') { u.bowls += e.amt; u.cost.weed += e.cost || 0; }
    else if (e.k === 'caf') { u.mg += e.amt; u.cost.caf += e.cost || 0; u.drinks[e.name] = (u.drinks[e.name] || 0) + 1; }
  }
  return u;
}
/* the goal for a day: how much of a pod, how many bowls, how many mg */
function limits() {
  const g = S.goals;
  return {
    nic:g.nic.mode === 'quit' ? 0 : 1 / Math.max(.5, g.nic.days),
    wd:g.weed.mode === 'quit' ? 0 : 1 / Math.max(.5, g.weed.days),
    bowls:g.weed.mode === 'quit' ? 0 : Math.max(0, Math.floor(g.weed.bowls + 1e-6)),
    mg:g.caf.mode === 'quit' ? 0 : Math.max(0, g.caf.mg),
  };
}
const EPS = .004;
/* is a vice under its goal on a day? */
function underGoal(k, u, L = limits()) {
  if (k === 'nic') return u.nic <= L.nic + EPS;
  if (k === 'weed') return (!wdOn() || u.wd <= L.wd + EPS) && (!flOn() || u.bowls <= L.bowls);
  if (k === 'caf') return u.mg <= L.mg + .5;
  return true;
}
function zeroDay(k, u) {
  if (k === 'nic') return u.nic < EPS;
  if (k === 'weed') return u.wd < EPS && u.bowls === 0;
  return u.mg === 0;
}
/* what a usual day cost you before, so the money you keep can add up */
function usualCost(k) {
  const c = S.cfg, us = S.usual;
  if (k === 'nic') return c.nic.price / Math.max(.25, us.nic);
  if (k === 'weed') return (wdOn() ? c.wd.price / Math.max(.25, us.wd) : 0) + (flOn() ? us.bowls * bowlCost() : 0);
  return us.cafCost;
}
const seenDays = () => Object.keys(S.seen).filter(d => S.seen[d]).sort();
function savedOn(d, u = dayUse(d)) { return onKeys().reduce((s, k) => s + usualCost(k) - u.cost[k], 0); }
function savedTotal() { return seenDays().reduce((s, d) => s + savedOn(d), 0); }
function savedWeek() { const from = addDays(today(), -6); return seenDays().filter(d => d >= from).reduce((s, d) => s + savedOn(d), 0); }
/* a streak counts seen days under goal in a row; days the app wasn't opened are skipped, not held against you */
function streak(k, includeToday = true) {
  const L = limits(), t = today(); let n = 0;
  const days = seenDays().filter(d => d < t || (includeToday && d === t)).reverse();
  for (const d of days) {
    const u = dayUse(d);
    if (d === t && !underGoal(k, u, L)) continue;
    if (!underGoal(k, u, L)) break;
    n++;
  }
  return n;
}
function freeStreak(k) {
  const t = today(); let n = 0;
  for (const d of seenDays().reverse()) { const u = dayUse(d); if (!zeroDay(k, u)) { if (d === t) continue; break; } n++; }
  return n;
}
/* caffeine still in you: about half is gone every 5 hours */
function cafNow(now = Date.now()) {
  return Math.round(S.log.filter(e => e.k === 'caf' && now - e.t < 36 * 36e5 && e.t <= now).reduce((s, e) => s + e.amt * Math.pow(.5, (now - e.t) / (5 * 36e5)), 0));
}
function cafUnder(mg = 100, now = Date.now()) {
  if (cafNow(now) <= mg) return null;
  for (let h = .25; h < 30; h += .25) { const t = now + h * 36e5; if (cafNow(t) <= mg) return t; }
  return null;
}
function markSeen(d = today()) { if (!S.seen[d]) { S.seen[d] = 1; save(); } }

/* ---------------- logging ---------------- */
function addLog(e) {
  const t = e.t || Date.now();
  const x = {id:uid(), t, d:dayOf(t), ...e}; x.t = t;
  S.log.push(x); markSeen(x.d); save();
  if (!S.wins.first) award('first');
  return x;
}
function removeLog(id) {
  const i = S.log.findIndex(e => e.id === id); if (i < 0) return null;
  const [e] = S.log.splice(i, 1);
  if ((e.k === 'nic' || e.k === 'wd') && e.from != null) S.tanks[e.k].lvl = clamp(S.tanks[e.k].lvl + e.amt, 0, 1);
  if (e.k === 'caf') { const dr = S.drinks.find(x => x.id === e.drink); if (dr) dr.n = Math.max(0, dr.n - 1); }
  save(); return e;
}
const tankCfg = k => k === 'nic' ? S.cfg.nic : S.cfg.wd;
/* set a tank to a new level: going down logs what you used, going up first takes back today's logs */
function setTank(k, lvl) {
  lvl = clamp(Math.round(lvl * 100) / 100, 0, 1);
  const tk = S.tanks[k], old = tk.lvl, cfg = tankCfg(k);
  if (Math.abs(lvl - old) < .005) return {used:0};
  if (lvl < old) {
    const amt = Math.round((old - lvl) * 100) / 100;
    tk.lvl = lvl;
    const e = addLog({k, amt, from:old, cost:Math.round(amt * cfg.price)});
    return {used:amt, entry:e};
  }
  let back = lvl - old;
  const d = today();
  const mine = S.log.filter(e => e.k === k && e.d === d && e.from != null).sort((a, b) => b.t - a.t);
  let undone = 0;
  for (const e of mine) {
    if (back < .005) break;
    if (e.amt <= back + .005) { back -= e.amt; undone += e.amt; S.log.splice(S.log.indexOf(e), 1); }
    else { e.amt = Math.round((e.amt - back) * 100) / 100; e.cost = Math.round(e.amt * cfg.price); undone += back; back = 0; }
  }
  tk.lvl = lvl; save();
  return {used:-undone, filled:back > .005 ? back : 0};
}
/* a fresh pod or disposable; if the old one wasn't empty you can say it ran out */
function newTank(k, ranOut = true) {
  const tk = S.tanks[k], cfg = tankCfg(k);
  let last = null;
  if (ranOut && tk.lvl > .005) last = setTank(k, 0);
  const lasted = (Date.now() - tk.since) / 864e5;
  const e = addLog({k:k === 'nic' ? 'nicNew' : 'wdNew', amt:0, lasted:round1(lasted), cost:0});
  tk.lvl = 1; tk.since = Date.now(); save();
  const goalDays = k === 'nic' ? S.goals.nic.days : S.goals.weed.days;
  if (ranOut && lasted >= goalDays && lasted >= 1) award(k === 'nic' ? 'podlong' : 'displong');
  return {entry:e, lasted, last};
}
function lastLasted(k) {
  const xs = S.log.filter(e => e.k === (k === 'nic' ? 'nicNew' : 'wdNew') && e.lasted > .05).map(e => e.lasted);
  return {last:xs.length ? xs[xs.length - 1] : null, best:xs.length ? Math.max(...xs) : null};
}
function addBowl(n = 1) {
  if (n > 0) return addLog({k:'fl', amt:1, cost:Math.round(bowlCost())});
  const d = today(), mine = S.log.filter(e => e.k === 'fl' && e.d === d).sort((a, b) => b.t - a.t);
  if (mine[0]) removeLog(mine[0].id);
  return null;
}
function addDrink(id, when) {
  const dr = S.drinks.find(x => x.id === id); if (!dr) return null;
  dr.n = (dr.n || 0) + 1;
  return addLog({k:'caf', amt:dr.mg, cost:dr.price, name:dr.name, emoji:dr.emoji, drink:dr.id, t:when});
}
function addCustomCaf(mg, name = 'Caffeine', price = 0) { return addLog({k:'caf', amt:clamp(Math.round(mg), 1, 2000), cost:price, name, emoji:'☕'}); }

/* ---------------- wins ---------------- */
const BADGES = [
  ['setup', '🌱', 'Planted', 'You set up Steady'],
  ['first', '✍️', 'First log', 'You logged honestly'],
  ['day1', '⭐', 'One good day', 'A full day under a goal'],
  ['sweep', '🌟', 'Clean sweep', 'Every goal met on one day'],
  ['st3', '🔥', '3 in a row', 'Three days under a goal'],
  ['st7', '🏅', 'A full week', 'Seven days under a goal'],
  ['st14', '🏆', 'Two weeks', 'Fourteen days under a goal'],
  ['st30', '👑', 'A month', 'Thirty days under a goal'],
  ['free1', '🕊️', 'Day off', 'A whole day without one of them'],
  ['free7', '🦅', 'Free week', 'Seven days without one of them'],
  ['urge1', '🌊', 'Rode it out', 'Waited out a craving'],
  ['urge10', '🏄', 'Wave rider', 'Ten cravings waited out'],
  ['podlong', '💧', 'Lasted longer', 'A pod lasted as long as your goal'],
  ['displong', '🍃', 'Made it last', 'A disposable lasted as long as your goal'],
  ['save10', '🪙', '$10 kept', 'Ten dollars under your usual'],
  ['save50', '💵', '$50 kept', 'Fifty dollars under your usual'],
  ['save100', '💰', '$100 kept', 'A hundred dollars under your usual'],
  ['save250', '🏦', '$250 kept', 'Two hundred fifty under your usual'],
  ['save500', '🗝️', '$500 kept', 'Five hundred under your usual'],
  ['eased', '🪜', 'Stepped down', 'Took a goal down a notch'],
];
let awardQ = [];
function award(id) {
  if (S.wins[id]) return false;
  S.wins[id] = Date.now(); save();
  awardQ.push(id); setTimeout(flushAwards, 400);
  return true;
}
let flushing = false;
async function flushAwards() {
  if (flushing || !awardQ.length || $('#setup:not(.hidden)') || $('#lock:not(.hidden)')) return;
  flushing = true;
  while (awardQ.length) {
    const b = BADGES.find(x => x[0] === awardQ.shift()); if (!b) continue;
    const n = $('#badgePop'); n.innerHTML = `<span class="bp-e">${b[1]}</span><span><b>${esc(b[2])}</b><small>${esc(b[3])}</small></span>`;
    n.classList.add('on'); sfx('sparkle'); sparkle(n, 14);
    await wait(2600); n.classList.remove('on'); await wait(400);
  }
  flushing = false;
  if (view === 'wins') renderWins();
}
/* look back over finished days for streaks, free days and money kept */
function evaluate() {
  const t = today(), L = limits();
  let sweepY = null;
  for (const d of seenDays()) {
    if (d >= t) continue;
    if (S.lastEval && d <= S.lastEval) continue;
    const u = dayUse(d), ks = onKeys();
    const ok = ks.filter(k => underGoal(k, u, L));
    if (ok.length) award('day1');
    if (ks.length > 1 && ok.length === ks.length) { award('sweep'); if (d === addDays(t, -1)) sweepY = d; }
    if (ks.some(k => zeroDay(k, u))) award('free1');
  }
  S.lastEval = addDays(t, -1);
  const best = Math.max(0, ...onKeys().map(k => streak(k, false)));
  [[3, 'st3'], [7, 'st7'], [14, 'st14'], [30, 'st30']].forEach(([n, id]) => { if (best >= n) award(id); });
  if (Math.max(0, ...onKeys().map(freeStreak)) >= 7) award('free7');
  const sv = savedTotal();
  [[1000, 'save10'], [5000, 'save50'], [10000, 'save100'], [25000, 'save250'], [50000, 'save500']].forEach(([c, id]) => { if (sv >= c) award(id); });
  const won = S.urges.filter(x => x.won).length;
  if (won >= 1) award('urge1'); if (won >= 10) award('urge10');
  save();
  return {sweepY};
}
/* if you turned it on, goals step down a little each week */
function easeGoals(force = false) {
  const g = S.goals, t = today();
  if (!g.easedAt) { g.easedAt = t; save(); return []; }
  if (!force && daysBetween(g.easedAt, t) < 7) return [];
  const msgs = [];
  if (S.on.nic && g.nic.ease && g.nic.mode === 'cut') { const nd = Math.round(g.nic.days * 1.1 * 2) / 2; g.nic.days = Math.min(30, nd === g.nic.days ? nd + .5 : nd); msgs.push(`a ${S.cfg.nic.tank.toLowerCase()} lasts ${nice(g.nic.days)} days`); }
  if (S.on.weed && g.weed.ease && g.weed.mode === 'cut') {
    if (wdOn()) { const nd = Math.round(g.weed.days * 1.1 * 2) / 2; g.weed.days = Math.min(30, nd === g.weed.days ? nd + .5 : nd); msgs.push(`a ${S.cfg.wd.tank.toLowerCase()} lasts ${nice(g.weed.days)} days`); }
    if (flOn() && g.weed.bowls > 0) { g.weed.bowls = Math.max(0, g.weed.bowls - .5); msgs.push(`up to ${plural(Math.floor(g.weed.bowls + 1e-6), 'bowl')}`); }
  }
  if (S.on.caf && g.caf.ease && g.caf.mode === 'cut') { g.caf.mg = Math.max(0, Math.round(g.caf.mg * .9 / 10) * 10); msgs.push(`caffeine up to ${g.caf.mg} mg`); }
  g.easedAt = t;
  if (msgs.length) award('eased');
  save();
  return msgs;
}

/* ---------------- header ---------------- */
function greet() { const h = new Date().getHours(); return h < 4 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function renderHeader() {
  const t = today(), u = dayUse(t), ks = onKeys(), ok = ks.filter(k => underGoal(k, u)).length;
  $('#hello').textContent = greet();
  const s = savedOn(t, u);
  $('#sub').textContent = `${dowName(t)} · ${ks.length ? `${ok} of ${ks.length} on track` : 'Nothing tracked yet'}` + (ks.length && Math.abs(s) >= 50 ? ` · ${s >= 0 ? fmt0(s) + ' under your usual' : 'a little over your usual'}` : '');
  const jar = $('#jarBtn'), sv = savedTotal();
  $('#jarN').textContent = sv > 0 ? fmt0(sv) : '$0';
  jar.classList.toggle('empty', sv <= 0);
}

/* ---------------- today view ---------------- */
function tankHTML(k) {
  const lvl = S.tanks[k].lvl;
  return `<div class="tank" data-tank="${k}" style="--lvl:${lvl}" role="slider" aria-label="How much is left" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(lvl * 100)}" tabindex="0">
    <div class="tk-cap"></div>
    <div class="tk-glass"><div class="tk-liq"><i class="w1"></i><i class="w2"></i><b class="bub b1"></b><b class="bub b2"></b><b class="bub b3"></b></div>
      <div class="tk-ticks"><i></i><i></i><i></i></div><div class="tk-ghost"></div></div>
    <div class="tk-pct">${pct(lvl)}</div>
  </div>`;
}
function statusChip(ok, zero, quit) {
  if (zero) return `<span class="st good">${quit ? 'Free today' : 'None yet'} ✨</span>`;
  return ok ? `<span class="st good">On track</span>` : `<span class="st over">A bit over</span>`;
}
function meter(v, max, over = false) {
  const f = max > 0 ? clamp(v / max, 0, 1) : (v > 0 ? 1 : 0);
  return `<div class="meter${v > max + 1e-6 ? ' over' : ''}"><i style="width:${f * 100}%"></i></div>`;
}
function nicCard(u, L) {
  const c = S.cfg.nic, g = S.goals.nic, ll = lastLasted('nic'), quit = g.mode === 'quit';
  const since = (Date.now() - S.tanks.nic.since) / 864e5;
  const mg = c.ml > 0 && c.strength > 0 ? Math.round(u.nic * c.ml * c.strength) : null;
  return `<article class="card vc" data-v="nic" style="--c:${VICES.nic.color}">
    <header class="vc-h"><span class="vc-e">${VICES.nic.emoji}</span><b>Nicotine</b>${statusChip(underGoal('nic', u, L), zeroDay('nic', u), quit)}</header>
    <div class="vc-body">
      ${tankHTML('nic')}
      <div class="vc-info">
        <div class="big"><span class="num">${pct(u.nic)}</span><small> of a ${esc(c.tank.toLowerCase())} today</small></div>
        ${meter(u.nic, L.nic)}
        <p class="goal">${quit ? 'Goal: a day without it' : `Goal: up to ${pct(L.nic)} a day, so one lasts ${nice(g.days)} days`}</p>
        ${mg != null ? `<p class="mini">About ${mg} mg of nicotine today</p>` : ''}
        <p class="mini">This ${esc(c.tank.toLowerCase())}: ${since < 1 ? 'started today' : `day ${Math.floor(since) + 1}`}${ll.last ? ` · last one lasted ${nice(ll.last)} days` : ''}</p>
        <div class="vc-acts"><button type="button" class="pill" data-a="new" data-k="nic">＋ New ${esc(c.tank.toLowerCase())}</button><button type="button" class="pill ghost" data-a="log" data-k="nic">Today</button></div>
      </div>
    </div>
    <p class="hint">Drag the liquid down to what's left. Drag up to fix a mistake.</p>
  </article>`;
}
function weedCard(u, L) {
  const c = S.cfg, g = S.goals.weed, quit = g.mode === 'quit';
  const ll = lastLasted('wd'), since = (Date.now() - S.tanks.wd.since) / 864e5;
  const slots = Math.max(L.bowls, u.bowls);
  const bowls = Array.from({length:Math.max(slots, 1)}, (_, i) => `<i class="bw${i < u.bowls ? ' full' : ''}${i >= L.bowls ? ' extra' : ''}"></i>`).join('');
  return `<article class="card vc" data-v="weed" style="--c:${VICES.weed.color}">
    <header class="vc-h"><span class="vc-e">${VICES.weed.emoji}</span><b>Weed</b>${statusChip(underGoal('weed', u, L), zeroDay('weed', u), quit)}</header>
    ${wdOn() ? `<div class="vc-body">
      ${tankHTML('wd')}
      <div class="vc-info">
        <div class="big"><span class="num">${pct(u.wd)}</span><small> of a ${esc(c.wd.tank.toLowerCase())} today</small></div>
        ${meter(u.wd, L.wd)}
        <p class="goal">${quit ? 'Goal: a day without it' : `Goal: up to ${pct(L.wd)} a day, so one lasts ${nice(g.days)} days`}</p>
        <p class="mini">This one: ${since < 1 ? 'started today' : `day ${Math.floor(since) + 1}`}${ll.last ? ` · last one lasted ${nice(ll.last)} days` : ''}</p>
        <div class="vc-acts"><button type="button" class="pill" data-a="new" data-k="wd">＋ New ${esc(c.wd.tank.toLowerCase())}</button><button type="button" class="pill ghost" data-a="log" data-k="weed">Today</button></div>
      </div>
    </div>` : ''}
    ${flOn() ? `<div class="bowls${wdOn() ? ' split' : ''}">
      <div class="bw-top"><b>Bowls today</b><span class="bw-n">${u.bowls}${quit ? '' : ` of ${L.bowls}`}</span></div>
      <div class="bw-row">${bowls}</div>
      <div class="vc-acts"><button type="button" class="pill" data-a="bowl">＋ Bowl</button>${u.bowls ? `<button type="button" class="pill ghost" data-a="unbowl">Take one back</button>` : ''}${wdOn() ? '' : `<button type="button" class="pill ghost" data-a="log" data-k="weed">Today</button>`}</div>
    </div>` : ''}
    ${wdOn() ? `<p class="hint">Drag the liquid down to what's left.</p>` : ''}
  </article>`;
}
function topDrinks(n = 5) { return [...S.drinks].sort((a, b) => (b.n || 0) - (a.n || 0) || 0).slice(0, n); }
function cafCard(u, L) {
  const g = S.goals.caf, quit = g.mode === 'quit', now = cafNow(), under = cafUnder(100);
  const f = L.mg > 0 ? clamp(u.mg / L.mg, 0, 1.2) : (u.mg ? 1.2 : 0);
  const R = 44, C = 2 * Math.PI * R;
  return `<article class="card vc" data-v="caf" style="--c:${VICES.caf.color}">
    <header class="vc-h"><span class="vc-e">${VICES.caf.emoji}</span><b>Caffeine</b>${statusChip(underGoal('caf', u, L), zeroDay('caf', u), quit)}</header>
    <div class="vc-body">
      <div class="ring${u.mg > L.mg ? ' over' : ''}"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${R}" class="rg-bg"/><circle cx="50" cy="50" r="${R}" class="rg-fg" style="stroke-dasharray:${C};stroke-dashoffset:${C * (1 - Math.min(1, f))}"/></svg>
        <div class="rg-in"><span class="num">${u.mg}</span><small>mg</small></div></div>
      <div class="vc-info">
        <p class="goal">${quit ? 'Goal: a day without it' : `Goal: up to ${L.mg} mg today`}</p>
        ${meter(u.mg, L.mg)}
        ${S.settings.simple ? '' : `<p class="mini">${now > 0 ? `About ${now} mg still in you${under ? `, under 100 mg around ${clock(under)}` : ''}` : 'None in you right now'}</p>`}
        <div class="vc-acts"><button type="button" class="pill ghost" data-a="log" data-k="caf">Today</button></div>
      </div>
    </div>
    <div class="drinks">${topDrinks(S.settings.simple ? 3 : 5).map(d => `<button type="button" class="drk" data-drink="${esc(d.id)}"><span>${d.emoji}</span><b>${esc(d.name)}</b><small>${d.mg} mg</small></button>`).join('')}
      <button type="button" class="drk more" data-a="drinks"><span>＋</span><b>Something else</b><small>all drinks</small></button></div>
  </article>`;
}
function renderToday() {
  const t = today(), u = dayUse(t), L = limits(), ks = onKeys();
  let h = '';
  if (!ks.length) h += `<div class="empty-state"><div class="es-art">🌱</div><h2>Nothing to track yet</h2><p>Turn on nicotine, weed or caffeine in More.</p></div>`;
  if (S.on.nic) h += nicCard(u, L);
  if (S.on.weed && (wdOn() || flOn())) h += weedCard(u, L);
  if (S.on.caf) h += cafCard(u, L);
  if (ks.length) h += `<button type="button" class="urge" data-a="urge"><span>🌊</span><span><b>Ride out a craving</b><small>A few slow breaths. Cravings usually pass.</small></span></button>`;
  $('#todayBody').innerHTML = h;
}

/* ---------------- tank dragging ---------------- */
let drag = null;
function tankFromEvent(tank, y) { const g = $('.tk-glass', tank).getBoundingClientRect(); return clamp(1 - (y - g.top) / Math.max(1, g.height), 0, 1); }
document.addEventListener('pointerdown', ev => {
  const tank = ev.target.closest('.tank'); if (!tank) return;
  const k = tank.dataset.tank; ev.preventDefault();
  drag = {tank, k, start:S.tanks[k].lvl, lvl:S.tanks[k].lvl, lastTick:Math.round(S.tanks[k].lvl * 20), id:ev.pointerId};
  try { tank.setPointerCapture(ev.pointerId); } catch (e) {}
  tank.classList.add('drag'); tank.style.setProperty('--from', drag.start);
  moveTank(ev.clientY);
});
function moveTank(y) {
  if (!drag) return;
  const lvl = Math.round(tankFromEvent(drag.tank, y) * 100) / 100;
  drag.lvl = lvl; drag.tank.style.setProperty('--lvl', lvl);
  const diff = drag.start - lvl;
  $('.tk-pct', drag.tank).textContent = Math.abs(diff) < .005 ? pct(lvl) : (diff > 0 ? `−${pct(diff)}` : `+${pct(-diff)}`);
  const tick = Math.round(lvl * 20); if (tick !== drag.lastTick) { drag.lastTick = tick; sfx('bubble'); }
}
document.addEventListener('pointermove', ev => { if (drag && ev.pointerId === drag.id) moveTank(ev.clientY); });
const endDrag = ev => {
  if (!drag || (ev && ev.pointerId !== drag.id)) return;
  const d = drag; drag = null; d.tank.classList.remove('drag');
  commitTank(d.k, d.lvl, d.tank);
};
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);
document.addEventListener('keydown', ev => {
  const tank = ev.target.closest && ev.target.closest('.tank'); if (!tank) return;
  const k = tank.dataset.tank, step = ev.key === 'ArrowDown' ? -.05 : ev.key === 'ArrowUp' ? .05 : 0;
  if (step) { ev.preventDefault(); commitTank(k, S.tanks[k].lvl + step, tank); }
});
function commitTank(k, lvl, el) {
  const before = limits(), uB = dayUse(today()), wasOk = underGoal(k === 'nic' ? 'nic' : 'weed', uB, before);
  const r = setTank(k, lvl);
  const pt = el ? center(el) : null;
  if (r.used > 0) {
    sfx('glug'); popText(pt, `−${pct(r.used)}`);
    const nowOk = underGoal(k === 'nic' ? 'nic' : 'weed', dayUse(today()));
    if (wasOk && !nowOk) setTimeout(() => toast("A bit over today's goal. That's okay, tomorrow's a fresh start.", 3600), 500);
    else if (nowOk) toast(`Logged ${pct(r.used)} of the ${tankCfg(k).tank.toLowerCase()}`, 2400, {label:'Undo', fn:() => { removeLog(r.entry.id); renderAll(); sfx('swish'); }});
  } else if (r.used < 0 || r.filled) {
    sfx('swish'); toast(r.used < 0 ? `Took back ${pct(-r.used)} from today` : `Set to ${pct(S.tanks[k].lvl)}`);
  }
  renderAll();
}

/* ---------------- tabs ---------------- */
let view = 'today';
function setView(v) {
  view = v; document.body.dataset.view = v;
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  if (v === 'today') renderToday(); else if (v === 'trends') renderTrends(); else if (v === 'wins') renderWins(); else renderMore();
  window.scrollTo(0, 0);
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b && b.dataset.view !== view) { sfx('tap'); setView(b.dataset.view); } });
function renderAll() { renderHeader(); if (view === 'today') renderToday(); else if (view === 'trends') renderTrends(); else if (view === 'wins') renderWins(); else renderMore(); }

/* ---------------- sheets ---------------- */
let sheetOpen = false, sheetClose = null;
function openSheet(html, {onClose} = {}) {
  const w = $('#sheetWrap'), sh = $('#sheet');
  sh.innerHTML = `<div class="grab"></div><button class="x" data-a="close" aria-label="Close">✕</button>` + html;
  sh.scrollTop = 0; w.classList.add('on'); w.setAttribute('aria-hidden', 'false');
  if (!sheetOpen) sfx('pop');
  sheetOpen = true; sheetClose = onClose || null; sh.onclick = null;
  return sh;
}
function closeSheet() {
  if (!sheetOpen) return Promise.resolve();
  const w = $('#sheetWrap'); w.classList.remove('on'); w.setAttribute('aria-hidden', 'true'); sheetOpen = false;
  if (document.activeElement && $('#sheet').contains(document.activeElement)) document.activeElement.blur();
  const f = sheetClose; sheetClose = null; if (f) f();
  maybeReload();
  return wait(calm() ? 60 : 260);
}
$('#sheetBg').addEventListener('click', () => closeSheet());
$('#sheet').addEventListener('click', e => { if (e.target.closest('[data-a="close"]')) closeSheet(); }, true);
let tStart = null;
$('#sheet').addEventListener('touchstart', e => { tStart = $('#sheet').scrollTop <= 0 && !e.target.closest('input,textarea,.stepper,.breathe') ? e.touches[0].clientY : null; }, {passive:true});
$('#sheet').addEventListener('touchend', e => { if (tStart != null && e.changedTouches[0].clientY - tStart > 110) closeSheet(); tStart = null; }, {passive:true});

/* number steppers: tap for one step, hold and it speeds up. No typing, so no fiddly keyboard */
function stepper(id, val, {min = 0, max = 9999, step = 1, show = v => v} = {}) {
  return `<div class="stepper" data-st="${id}" data-v="${val}" data-min="${min}" data-max="${max}" data-step="${step}">
    <button type="button" data-d="-1" aria-label="Less">−</button><output>${show(val)}</output><button type="button" data-d="1" aria-label="More">＋</button></div>`;
}
function bindSteppers(root, shows, onChange) {
  let holdT = null, rep = 0;
  const bump = (st, d) => {
    const step = +st.dataset.step, min = +st.dataset.min, max = +st.dataset.max;
    const mult = rep > 18 ? 10 : rep > 8 ? 4 : 1;
    const v = clamp(Math.round((+st.dataset.v + d * step * mult) / step) * step, min, max);
    const fixed = Math.round(v * 1000) / 1000;
    if (fixed === +st.dataset.v) return;
    st.dataset.v = fixed; $('output', st).textContent = (shows[st.dataset.st] || (x => x))(fixed);
    sfx('tap'); onChange && onChange(st.dataset.st, fixed);
  };
  const stop = () => { clearTimeout(holdT); holdT = null; rep = 0; };
  root.addEventListener('pointerdown', ev => {
    const b = ev.target.closest('.stepper button'); if (!b) return;
    ev.preventDefault(); const st = b.closest('.stepper'), d = +b.dataset.d;
    rep = 0; bump(st, d);
    const loop = () => { rep++; bump(st, d); holdT = setTimeout(loop, rep > 8 ? 60 : 110); };
    holdT = setTimeout(loop, 420);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => root.addEventListener(n, stop));
}
const stVal = (root, id) => +$(`[data-st="${id}"]`, root).dataset.v;
const money = v => fmt(Math.round(v * 100));

/* today's log for one thing, with a way to take any of it back */
function logSheet(k) {
  const t = today(), keys = k === 'nic' ? ['nic', 'nicNew'] : k === 'weed' ? ['wd', 'fl', 'wdNew'] : ['caf'];
  const list = S.log.filter(e => e.d === t && keys.includes(e.k)).sort((a, b) => b.t - a.t);
  const label = e => e.k === 'caf' ? `${e.emoji || '☕'} ${esc(e.name || 'Caffeine')} · ${e.amt} mg` : e.k === 'fl' ? '🌿 A bowl' : e.k === 'nicNew' ? `💧 New ${esc(S.cfg.nic.tank.toLowerCase())}` : e.k === 'wdNew' ? `💧 New ${esc(S.cfg.wd.tank.toLowerCase())}` : `💧 ${pct(e.amt)} of the ${esc(tankCfg(e.k).tank.toLowerCase())}`;
  const sh = openSheet(`<h2>${VICES[k].emoji} ${VICES[k].name} today</h2>
    ${list.length ? `<div class="rows">${list.map(e => `<div class="row"><span>${label(e)}</span><small>${clock(e.t)}${e.cost ? ' · ' + fmt(e.cost) : ''}</small>${e.k.endsWith('New') ? '' : `<button type="button" data-rm="${e.id}" aria-label="Remove">✕</button>`}</div>`).join('')}</div>` : `<p class="muted">Nothing logged today. ${k === 'caf' ? 'Tap a drink to add one.' : 'Nice.'}</p>`}
    ${k === 'caf' ? '' : `<p class="small muted">Taking back a tank log puts that much back in the tank.</p>`}`);
  sh.onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { removeLog(b.dataset.rm); sfx('swish'); renderAll(); logSheet(k); } };
}
function newTankSheet(k) {
  const tk = S.tanks[k], c = tankCfg(k), nm = c.tank.toLowerCase();
  if (tk.lvl <= .05) { const r = newTank(k, true); afterNew(k, r); return; }
  const sh = openSheet(`<h2>New ${esc(nm)}?</h2><p>The old one shows ${pct(tk.lvl)} left.</p>
    <button type="button" class="btn" data-a="ran">It ran out (log the last ${pct(tk.lvl)})</button>
    <button type="button" class="btn ghost" data-a="toss">It wasn't used up (don't log it)</button>`);
  sh.onclick = e => { const b = e.target.closest('[data-a]'); if (!b || b.dataset.a === 'close') return; closeSheet(); afterNew(k, newTank(k, b.dataset.a === 'ran')); };
}
function afterNew(k, r) {
  sfx('knock'); renderAll();
  const tank = $(`.tank[data-tank="${k}"]`); if (tank) cls(tank, 'fill', 900);
  const goalDays = k === 'nic' ? S.goals.nic.days : S.goals.weed.days, d = r.lasted;
  if (d >= 1 && d >= goalDays) { reward(tank, true); toast(`That one lasted ${nice(round1(d))} days. Goal met 🎉`, 3200); }
  else if (d >= 1) toast(`Fresh one. The last lasted ${nice(round1(d))} days.`, 3000);
  else toast(`Fresh ${tankCfg(k).tank.toLowerCase()} 💧`);
}
function drinksSheet() {
  const custom = 100;
  const sh = openSheet(`<h2>☕ Add caffeine</h2>
    <div class="dlist">${S.drinks.map(d => `<button type="button" class="dl" data-drink="${esc(d.id)}"><span>${d.emoji}</span><b>${esc(d.name)}</b><small>${d.mg} mg${d.price ? ' · ' + fmt(d.price) : ''}</small></button>`).join('')}</div>
    <h3>Something else</h3>
    <div class="custom">${stepper('cmg', custom, {min:5, max:1000, step:5, show:v => v + ' mg'})}<button type="button" class="btn small" data-a="addc">Add</button></div>
    <p class="small muted">Change drinks, amounts and prices in More, Drinks.</p>`);
  bindSteppers(sh, {cmg:v => v + ' mg'});
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.drink) { closeSheet(); logDrink(b.dataset.drink); }
    else if (b.dataset.a === 'addc') { const mg = stVal(sh, 'cmg'); closeSheet(); afterCaf(addCustomCaf(mg, 'Caffeine'), null); }
  };
}
function logDrink(id, el) { const before = underGoal('caf', dayUse(today())); afterCaf(addDrink(id), el, before); }
function afterCaf(e, el, wasOk = true) {
  if (!e) return;
  sfx('pop');
  const pt = el ? center(el) : null;
  renderAll();
  popText(pt || center($('.ring') || $('#hello')), `+${e.amt} mg`);
  const ok = underGoal('caf', dayUse(today()));
  if (wasOk && !ok) setTimeout(() => toast("Past today's caffeine goal. Water helps, and tomorrow's a fresh start.", 3600), 400);
  else toast(`${e.name}, ${e.amt} mg`, 2400, {label:'Undo', fn:() => { removeLog(e.id); renderAll(); sfx('swish'); }});
}
$('#view-today').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.drink) { logDrink(b.dataset.drink, b); return; }
  const a = b.dataset.a;
  if (a === 'new') newTankSheet(b.dataset.k);
  else if (a === 'log') logSheet(b.dataset.k);
  else if (a === 'drinks') drinksSheet();
  else if (a === 'bowl') {
    const wasOk = underGoal('weed', dayUse(today()));
    addBowl(1); sfx('knock'); renderAll(); const last = $$('.bw.full').pop(); if (last) cls(last, 'pop', 600);
    popText(last || b, '+1 bowl');
    if (wasOk && !underGoal('weed', dayUse(today()))) setTimeout(() => toast("A bit over today's goal. That's okay, tomorrow's a fresh start.", 3600), 400);
  }
  else if (a === 'unbowl') { addBowl(-1); sfx('swish'); renderAll(); }
  else if (a === 'urge') urgeSheet();
});

/* ---------------- ride out a craving ---------------- */
let breathT = null;
function urgeSheet() {
  const ks = onKeys();
  let pick = ks.length === 1 ? ks[0] : null;
  const sh = openSheet(`<h2>Ride it out</h2>
    <p class="muted">Breathe with the circle. Most cravings fade within a few minutes.</p>
    ${ks.length > 1 ? `<div class="chips wrap center">${ks.map(k => `<button type="button" class="chip" data-uk="${k}" style="--c:${VICES[k].color}">${VICES[k].emoji} ${VICES[k].name}</button>`).join('')}</div>` : ''}
    <div class="breathe"><div class="br-c"></div><div class="br-t" id="brT">Breathe in</div></div>
    <div class="br-time" id="brTime">3:00</div>
    <button type="button" class="btn" data-a="won">It passed 🌊</button>
    <button type="button" class="btn ghost" data-a="lost">Not this time</button>`, {onClose:() => { clearInterval(breathT); breathT = null; document.body.classList.remove('breathing'); }});
  const t0 = Date.now(), phases = [['Breathe in', 4000, 'inhale'], ['Hold', 2000, null], ['Breathe out', 6000, 'exhale']];
  let pi = -1, pEnd = 0;
  document.body.classList.add('breathing');
  const tick = () => {
    const now = Date.now();
    if (now >= pEnd) { pi = (pi + 1) % 3; pEnd = now + phases[pi][1]; const el = $('#brT'); if (!el) return; el.textContent = phases[pi][0]; const c = $('.br-c', sh); c.dataset.p = pi; if (phases[pi][2]) sfx(phases[pi][2]); }
    const left = Math.max(0, 180 - Math.floor((now - t0) / 1000)), tm = $('#brTime');
    if (tm) tm.textContent = left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'You made it to 3 minutes';
  };
  clearInterval(breathT); tick(); breathT = setInterval(tick, 250);
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.uk) { pick = b.dataset.uk; $$('[data-uk]', sh).forEach(x => x.classList.toggle('on', x === b)); sfx('tap'); return; }
    if (b.dataset.a === 'won') {
      S.urges.push({t:Date.now(), k:pick, won:true}); markSeen(); save();
      const n = S.urges.filter(x => x.won).length;
      closeSheet(); confetti(70); sfx('done');
      award('urge1'); if (n >= 10) award('urge10');
      toast(`That's ${plural(n, 'craving')} you've ridden out 🌊`, 3200); renderAll();
    } else if (b.dataset.a === 'lost') {
      S.urges.push({t:Date.now(), k:pick, won:false}); save(); closeSheet();
      toast('That happens. Log it so your numbers stay true, and try the breaths again next time.', 3800);
    }
  };
}

/* ---------------- trends ---------------- */
let trendK = null, trendN = 14;
function metric(k, u) { return k === 'nic' ? u.nic * 100 : k === 'wd' ? u.wd * 100 : k === 'fl' ? u.bowls : u.mg; }
function metricGoal(k, L) { return k === 'nic' ? L.nic * 100 : k === 'wd' ? L.wd * 100 : k === 'fl' ? L.bowls : L.mg; }
const metricUnit = k => k === 'caf' ? 'mg' : k === 'fl' ? 'bowls' : '%';
const metricLabel = k => k === 'nic' ? `% of a ${S.cfg.nic.tank.toLowerCase()}` : k === 'wd' ? `% of a ${S.cfg.wd.tank.toLowerCase()}` : k === 'fl' ? 'bowls' : 'mg of caffeine';
function trendKeys() { const ks = []; if (S.on.nic) ks.push('nic'); if (wdOn()) ks.push('wd'); if (flOn()) ks.push('fl'); if (S.on.caf) ks.push('caf'); return ks; }
const showVal = (k, v) => k === 'fl' ? String(v) : k === 'caf' ? `${Math.round(v)} mg` : `${Math.round(v)}%`;
function avgOver(k, from, to) {
  const ds = seenDays().filter(d => d >= from && d <= to); if (!ds.length) return null;
  return ds.reduce((s, d) => s + metric(k, dayUse(d)), 0) / ds.length;
}
function renderTrends() {
  const ks = trendKeys();
  if (!ks.length) { $('#trendsBody').innerHTML = `<div class="empty-state"><div class="es-art">📈</div><h2>Nothing tracked</h2></div>`; return; }
  if (!ks.includes(trendK)) trendK = ks[0];
  const k = trendK, t = today(), L = limits(), goal = metricGoal(k, L);
  const days = Array.from({length:trendN}, (_, i) => addDays(t, i - trendN + 1));
  const vals = days.map(d => S.seen[d] ? metric(k, dayUse(d)) : null);
  const max = Math.max(goal * 1.25, ...vals.map(v => v || 0), k === 'fl' ? 3 : 1);
  const a1 = avgOver(k, addDays(t, -6), t), a0 = avgOver(k, addDays(t, -13), addDays(t, -7));
  let cmp = '';
  if (a1 != null && a0 != null && a0 > 0) { const ch = Math.round((a1 - a0) / a0 * 100); cmp = ch < -2 ? `Down ${-ch}% from the week before 🎉` : ch > 2 ? `Up ${ch}% from the week before` : 'About the same as the week before'; }
  else if (a1 != null) cmp = 'Keep logging and you’ll see how this week compares with last.';
  const vk = k === 'wd' || k === 'fl' ? 'weed' : k;
  const spent = days.filter(d => d > addDays(t, -7) && S.seen[d]).reduce((s, d) => s + dayUse(d).cost[vk], 0);
  const usualW = usualCost(vk) * days.filter(d => d > addDays(t, -7) && S.seen[d]).length;
  const chipName = x => x === 'nic' ? '💨 Nicotine' : x === 'wd' ? `🌿 ${S.cfg.wd.tank}` : x === 'fl' ? '🌿 Bowls' : '☕ Caffeine';
  let drinksHTML = '';
  if (k === 'caf') {
    const cnt = {}; days.forEach(d => { if (d > addDays(t, -7)) Object.entries(dayUse(d).drinks).forEach(([n, c]) => { cnt[n] = (cnt[n] || 0) + c; }); });
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (top.length) drinksHTML = `<div class="card pad"><h3>This week's drinks</h3><div class="rows">${top.map(([n, c]) => `<div class="row"><span>${esc(n)}</span><small>${c}×</small></div>`).join('')}</div></div>`;
  }
  $('#trendsBody').innerHTML = `
    <div class="chips">${ks.map(x => `<button type="button" class="chip${x === k ? ' on' : ''}" data-tk="${x}" style="--c:${VICES[x === 'wd' || x === 'fl' ? 'weed' : x].color}">${chipName(x)}</button>`).join('')}</div>
    <div class="card pad chart">
      <div class="ch-top"><b>${esc(metricLabel(k))} a day</b><span class="seg"><button type="button" data-tn="14" class="${trendN === 14 ? 'on' : ''}">2 wks</button><button type="button" data-tn="30" class="${trendN === 30 ? 'on' : ''}">30 days</button></span></div>
      <div class="bars n${trendN}">
        <div class="goal-line" style="bottom:${goal / max * 100}%"><span>goal</span></div>
        ${days.map((d, i) => { const v = vals[i]; return `<div class="bar${v == null ? ' none' : v > goal + (k === 'caf' ? .5 : k === 'fl' ? 0 : .4) ? ' over' : ''}${d === t ? ' today' : ''}" data-day="${d}"><i style="height:${v == null ? 0 : Math.max(v > 0 ? 3 : 1, v / max * 100)}%"></i><small>${trendN === 14 || i % 5 === 4 ? new Date(d + 'T12:00:00').getDate() : ''}</small></div>`; }).join('')}
      </div>
      <p class="ch-tip" id="chTip">Tap a day to see it.</p>
    </div>
    <div class="stats">
      <div class="stat"><small>Last 7 days</small><b>${a1 == null ? '–' : showVal(k, a1)}</b><small>a day</small></div>
      <div class="stat"><small>Spent, last 7 days</small><b>${fmt0(spent)}</b><small>${usualW ? (usualW - spent >= 0 ? fmt0(usualW - spent) + ' under usual' : fmt0(spent - usualW) + ' over usual') : ''}</small></div>
    </div>
    ${cmp ? `<p class="cmp">${cmp}</p>` : ''}
    ${drinksHTML}
    <p class="small muted center">Grey days are days the app wasn't opened. They don't count for or against you.</p>`;
}
$('#view-trends').addEventListener('click', e => {
  const b = e.target.closest('button,.bar'); if (!b) return;
  if (b.dataset.tk) { trendK = b.dataset.tk; sfx('tap'); renderTrends(); }
  else if (b.dataset.tn) { trendN = +b.dataset.tn; sfx('tap'); renderTrends(); }
  else if (b.dataset.day) {
    const d = b.dataset.day, k = trendK;
    $$('.bar.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel');
    $('#chTip').textContent = S.seen[d] ? `${dowName(d)}, ${monDay(d)}: ${showVal(k, metric(k, dayUse(d)))}${k === 'fl' ? ' bowls' : ''}` : `${dowName(d)}, ${monDay(d)}: not opened that day`;
    sfx('tap');
  }
});

/* ---------------- wins ---------------- */
const JAR_STEPS = [1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000];
function renderWins() {
  const sv = savedTotal(), wk = savedWeek(), next = JAR_STEPS.find(x => x > sv) || sv * 2, prev = [0, ...JAR_STEPS].filter(x => x <= sv).pop() || 0;
  const fill = clamp(sv / next, 0, 1);
  const t = today(), L = limits();
  const cal = Array.from({length:28}, (_, i) => addDays(t, i - 27)).map(d => {
    if (!S.seen[d]) return `<i class="cd none" title="${d}"></i>`;
    const u = dayUse(d), ks = onKeys(), ok = ks.filter(k => underGoal(k, u, L)).length;
    const c = !ks.length ? 'none' : ok === ks.length ? 'all' : ok ? 'some' : 'over';
    return `<i class="cd ${c}${d === t ? ' today' : ''}" title="${d}"></i>`;
  }).join('');
  const won = S.urges.filter(x => x.won).length;
  const rows = onKeys().map(k => {
    const quit = S.goals[k].mode === 'quit', s = quit ? freeStreak(k) : streak(k), best = bestStreak(k, quit);
    return `<button type="button" class="streak" data-goal="${k}" style="--c:${VICES[k].color}"><span class="sk-e">${VICES[k].emoji}</span><span class="sk-m"><b>${VICES[k].name}</b><small>${quit ? 'Days without it' : 'Days under your goal'}${best > s ? ` · best ${best}` : ''}</small></span><span class="sk-n${s >= 3 ? ' hot' : ''}">${s}${s >= 3 ? ' 🔥' : ''}</span></button>`;
  }).join('');
  $('#winsBody').innerHTML = `
    <div class="card jar-card">
      <div class="jar" style="--f:${fill}"><div class="jar-lid"></div><div class="jar-glass"><div class="jar-coins"></div></div></div>
      <div class="jar-info"><small>${S.jar.name ? esc(S.jar.name) : 'Kept in your pocket'}</small><b class="num">${sv > 0 ? fmt0(sv) : '$0'}</b>
        <small>${wk > 0 ? `${fmt0(wk)} this week` : 'Under your usual spending adds up here'}</small>
        <small>Next stop ${fmt0(next)}</small>
        <button type="button" class="pill ghost" data-a="jarname">${S.jar.name ? 'Rename' : 'Saving for something?'}</button></div>
    </div>
    <div class="card pad"><h3>Streaks</h3><div class="streaks">${rows || '<p class="muted">Nothing tracked yet.</p>'}</div>
      <button type="button" class="btn ghost" data-a="goals">🎯 Change goals</button></div>
    <div class="card pad"><h3>Last 4 weeks</h3><div class="cal">${cal}</div>
      <div class="legend"><span><i class="cd all"></i>Every goal</span><span><i class="cd some"></i>Some</span><span><i class="cd over"></i>Over</span><span><i class="cd none"></i>Not opened</span></div></div>
    <div class="card pad urges-card"><span class="u-e">🌊</span><span><b>${plural(won, 'craving')} ridden out</b><small>${won ? 'Every one of those counts.' : 'Tap Ride out a craving on Today when one hits.'}</small></span></div>
    <div class="card pad"><h3>Badges <small>${Object.keys(S.wins).filter(k => BADGES.some(b => b[0] === k)).length} of ${BADGES.length}</small></h3>
      <div class="badges">${BADGES.map(b => `<div class="badge${S.wins[b[0]] ? ' got' : ''}" title="${esc(b[3])}"><span>${b[1]}</span><b>${esc(b[2])}</b><small>${esc(b[3])}</small></div>`).join('')}</div></div>`;
}
function bestStreak(k, quit) {
  const L = limits(); let best = 0, run = 0;
  for (const d of seenDays()) { const u = dayUse(d), ok = quit ? zeroDay(k, u) : underGoal(k, u, L); run = ok ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}
$('#view-wins').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.a === 'goals' || b.dataset.goal) goalsSheet(b.dataset.goal);
  else if (b.dataset.a === 'jarname') jarSheet();
});
$('#jarBtn').addEventListener('click', () => { sfx('tap'); setView('wins'); });
function jarSheet() {
  const sh = openSheet(`<h2>Saving for something?</h2><p class="muted">Give the money you keep a name. It's just for you.</p>
    <label class="field"><span>Name</span><input id="jarIn" type="text" maxlength="30" value="${esc(S.jar.name)}" placeholder="New place, a trip, the kids…" autocomplete="off"></label>
    <button type="button" class="btn" data-a="save">Save</button>`);
  sh.onclick = e => { if (e.target.closest('[data-a="save"]')) { S.jar.name = $('#jarIn', sh).value.trim().slice(0, 30); save(); closeSheet(); sfx('chime'); renderAll(); } };
}

/* ---------------- goals ---------------- */
function goalsSheet(focus) {
  const g = S.goals, c = S.cfg;
  const mode = k => `<div class="seg wide" data-mode="${k}"><button type="button" data-m="cut" class="${g[k].mode === 'cut' ? 'on' : ''}">Cut back</button><button type="button" data-m="quit" class="${g[k].mode === 'quit' ? 'on' : ''}">Take a break</button></div>`;
  const ease = k => `<label class="tog"><input type="checkbox" data-ease="${k}" ${g[k].ease ? 'checked' : ''}><span></span><b>Ease it down a little each week</b></label>`;
  const shows = {gnic:v => `${nice(v)} days`, gwd:v => `${nice(v)} days`, gbw:v => plural(v, 'bowl'), gcaf:v => `${v} mg`};
  const sec = [];
  if (S.on.nic) sec.push(`<section class="gs${g.nic.mode === 'quit' ? ' quit' : ''}" data-g="nic"><h3>💨 Nicotine</h3>${mode('nic')}
    <div class="cutonly"><p class="lbl">Make one ${esc(c.nic.tank.toLowerCase())} last</p>${stepper('gnic', g.nic.days, {min:.5, max:30, step:.5, show:shows.gnic})}
    <p class="small muted">Right now one lasts you about ${nice(S.usual.nic)} days.</p>${ease('nic')}</div></section>`);
  if (S.on.weed) sec.push(`<section class="gs${g.weed.mode === 'quit' ? ' quit' : ''}" data-g="weed"><h3>🌿 Weed</h3>${mode('weed')}
    <div class="cutonly">${wdOn() ? `<p class="lbl">Make one ${esc(c.wd.tank.toLowerCase())} last</p>${stepper('gwd', g.weed.days, {min:.5, max:30, step:.5, show:shows.gwd})}` : ''}
    ${flOn() ? `<p class="lbl">Bowls a day, at most</p>${stepper('gbw', Math.floor(g.weed.bowls + 1e-6), {min:0, max:20, step:1, show:shows.gbw})}` : ''}${ease('weed')}</div></section>`);
  if (S.on.caf) sec.push(`<section class="gs${g.caf.mode === 'quit' ? ' quit' : ''}" data-g="caf"><h3>☕ Caffeine</h3>${mode('caf')}
    <div class="cutonly"><p class="lbl">Up to this much a day</p>${stepper('gcaf', g.caf.mg, {min:0, max:1500, step:10, show:shows.gcaf})}
    <p class="small muted">Health agencies often point to 400 mg a day as a level most healthy adults handle fine.</p>${ease('caf')}</div></section>`);
  const sh = openSheet(`<h2>🎯 Goals</h2><p class="muted">Pick goals you can hit. Small wins add up, and you can always change them.</p>${sec.join('') || '<p>Nothing tracked yet.</p>'}
    <button type="button" class="btn" data-a="done">Done</button>`, {onClose:() => renderAll()});
  bindSteppers(sh, shows, (id, v) => {
    if (id === 'gnic') g.nic.days = v; else if (id === 'gwd') g.weed.days = v; else if (id === 'gbw') g.weed.bowls = v; else if (id === 'gcaf') g.caf.mg = v;
    save();
  });
  sh.addEventListener('change', e => { const x = e.target.closest('[data-ease]'); if (x) { g[x.dataset.ease].ease = x.checked; if (x.checked && !g.easedAt) g.easedAt = today(); save(); sfx('tap'); } });
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.m) { const k = b.closest('[data-mode]').dataset.mode; g[k].mode = b.dataset.m; save(); sfx('tap'); $$('button', b.parentNode).forEach(x => x.classList.toggle('on', x === b)); b.closest('.gs').classList.toggle('quit', b.dataset.m === 'quit'); return; }
    if (b.dataset.a === 'done') { closeSheet(); reward($('#hello')); }
  };
  if (focus) { const el = $(`[data-g="${focus}"]`, sh); if (el && el.scrollIntoView) setTimeout(() => el.scrollIntoView({block:'start', behavior:'smooth'}), 250); }
}

/* ---------------- first run ---------------- */
let setupStep = 0;
function setupShows() { return {unic:v => `${nice(v)} days`, uwd:v => `${nice(v)} days`, ubw:v => plural(v, 'bowl'), umg:v => `${v} mg`, ucost:v => money(v), pnic:v => money(v), pwd:v => money(v), pfl:v => money(v)}; }
function renderSetup() {
  const el = $('#setup'), c = S.cfg, us = S.usual, sh = setupShows();
  const steps = [
    () => `<div class="su-art">🌊</div><h1>Steady</h1><p>Track nicotine, weed and caffeine, set goals that feel doable, and watch the wins and the money add up.</p>
      <p class="su-lock">🔒 Everything stays on this phone. No account, and nothing is sent anywhere.</p>
      <button type="button" class="btn big" data-su="next">Let's start</button>`,
    () => `<h2>What do you want to keep an eye on?</h2>
      <div class="su-pick">${VKEYS.map(k => `<button type="button" class="pk${S.on[k] ? ' on' : ''}" data-on="${k}" style="--c:${VICES[k].color}"><span>${VICES[k].emoji}</span><b>${VICES[k].name}</b><i>✓</i></button>`).join('')}</div>
      ${S.on.weed ? `<p class="lbl">For weed I use</p><div class="chips wrap"><button type="button" class="chip${c.wd.on ? ' on' : ''}" data-wm="wd">Disposables</button><button type="button" class="chip${c.fl.on ? ' on' : ''}" data-wm="fl">Flower (bowls)</button></div>` : ''}
      ${S.on.nic ? `<p class="lbl">My nicotine comes in a</p><div class="chips wrap">${TANK_NAMES.map(n => `<button type="button" class="chip${c.nic.tank === n ? ' on' : ''}" data-tn="${n}">${n}</button>`).join('')}</div>` : ''}
      <button type="button" class="btn big" data-su="next" ${onKeys().length ? '' : 'disabled'}>Next</button>`,
    () => `<h2>What's a usual day right now?</h2><p class="muted">No judging. This is just where you're starting, so the app can show you the progress and the money you keep.</p>
      ${S.on.nic ? `<div class="su-q"><b>💨 One ${esc(c.nic.tank.toLowerCase())} lasts me about</b>${stepper('unic', us.nic, {min:.5, max:30, step:.5, show:sh.unic})}<b>and costs</b>${stepper('pnic', c.nic.price / 100, {min:0, max:200, step:.5, show:sh.pnic})}</div>` : ''}
      ${S.on.weed && c.wd.on ? `<div class="su-q"><b>🌿 One disposable lasts me about</b>${stepper('uwd', us.wd, {min:.5, max:60, step:.5, show:sh.uwd})}<b>and costs</b>${stepper('pwd', c.wd.price / 100, {min:0, max:300, step:1, show:sh.pwd})}</div>` : ''}
      ${S.on.weed && c.fl.on ? `<div class="su-q"><b>🌿 Bowls on a usual day</b>${stepper('ubw', us.bowls, {min:0, max:20, step:1, show:sh.ubw})}<b>An eighth costs me</b>${stepper('pfl', c.fl.eighth / 100, {min:0, max:200, step:1, show:sh.pfl})}</div>` : ''}
      ${S.on.caf ? `<div class="su-q"><b>☕ Caffeine on a usual day</b>${stepper('umg', us.cafMg, {min:0, max:2000, step:25, show:sh.umg})}<b>and I spend about</b>${stepper('ucost', us.cafCost / 100, {min:0, max:100, step:.5, show:sh.ucost})}<small>A Bang or a Black Rifle 300 can is 300 mg. A Dunkin' medium cold brew is about 260.</small></div>` : ''}
      <button type="button" class="btn big" data-su="next">Next</button>`,
    () => {
      const g = S.goals;
      return `<h2>Your first goals</h2><p class="muted">I set them a little lower than a usual day. Change anything, here or later in Wins.</p>
      ${S.on.nic ? `<div class="su-q"><b>💨 Make one ${esc(c.nic.tank.toLowerCase())} last</b>${stepper('gnic', g.nic.days, {min:.5, max:30, step:.5, show:v => `${nice(v)} days`})}</div>` : ''}
      ${S.on.weed && c.wd.on ? `<div class="su-q"><b>🌿 Make one disposable last</b>${stepper('gwd', g.weed.days, {min:.5, max:60, step:.5, show:v => `${nice(v)} days`})}</div>` : ''}
      ${S.on.weed && c.fl.on ? `<div class="su-q"><b>🌿 Bowls a day, at most</b>${stepper('gbw', Math.floor(g.weed.bowls), {min:0, max:20, step:1, show:v => plural(v, 'bowl')})}</div>` : ''}
      ${S.on.caf ? `<div class="su-q"><b>☕ Caffeine a day, up to</b>${stepper('gcaf', g.caf.mg, {min:0, max:2000, step:10, show:v => `${v} mg`})}</div>` : ''}
      <label class="tog"><input type="checkbox" id="suEase" checked><span></span><b>Ease the goals down a little each week</b></label>
      <button type="button" class="btn big" data-su="done">Start tracking</button>`;
    },
  ];
  el.innerHTML = `<div class="su-card" data-step="${setupStep}">${steps[setupStep]()}${setupStep ? `<button type="button" class="su-back" data-su="back">← Back</button>` : ''}
    <div class="su-dots">${steps.map((_, i) => `<i class="${i === setupStep ? 'on' : ''}"></i>`).join('')}</div></div>`;
}
function suggestGoals() {
  const us = S.usual, g = S.goals;
  g.nic.days = Math.min(30, Math.round(us.nic * 1.25 * 2) / 2 || 1); if (g.nic.days <= us.nic) g.nic.days = us.nic + .5;
  g.weed.days = Math.min(60, Math.round(us.wd * 1.25 * 2) / 2 || 1); if (g.weed.days <= us.wd) g.weed.days = us.wd + .5;
  g.weed.bowls = Math.max(0, us.bowls - 1);
  g.caf.mg = Math.max(0, Math.round(us.cafMg * .85 / 10) * 10);
}
function showSetup() { setupStep = 0; $('#setup').classList.remove('hidden'); document.body.classList.add('in-setup'); renderSetup(); }
(() => {
  const el = $('#setup');
  bindSteppers(el, setupShows(), (id, v) => {
    const c = S.cfg, us = S.usual, g = S.goals;
    ({unic:() => { us.nic = v; }, uwd:() => { us.wd = v; }, ubw:() => { us.bowls = v; }, umg:() => { us.cafMg = v; }, ucost:() => { us.cafCost = Math.round(v * 100); },
      pnic:() => { c.nic.price = Math.round(v * 100); }, pwd:() => { c.wd.price = Math.round(v * 100); }, pfl:() => { c.fl.eighth = Math.round(v * 100); },
      gnic:() => { g.nic.days = v; }, gwd:() => { g.weed.days = v; }, gbw:() => { g.weed.bowls = v; }, gcaf:() => { g.caf.mg = v; }}[id] || (() => {}))();
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.on) { S.on[b.dataset.on] = !S.on[b.dataset.on]; sfx('tap'); renderSetup(); return; }
    if (b.dataset.wm) { const o = S.cfg[b.dataset.wm]; o.on = !o.on; if (!S.cfg.wd.on && !S.cfg.fl.on) S.cfg[b.dataset.wm === 'wd' ? 'fl' : 'wd'].on = true; sfx('tap'); renderSetup(); return; }
    if (b.dataset.tn) { S.cfg.nic.tank = b.dataset.tn; sfx('tap'); renderSetup(); return; }
    const a = b.dataset.su;
    if (a === 'next') { if (setupStep === 2) suggestGoals(); setupStep = Math.min(3, setupStep + 1); sfx('pop'); renderSetup(); el.scrollTop = 0; }
    else if (a === 'back') { setupStep = Math.max(0, setupStep - 1); sfx('tap'); renderSetup(); }
    else if (a === 'done') finishSetup($('#suEase', el) ? $('#suEase', el).checked : true);
  });
})();
function finishSetup(ease = true) {
  S.setup = true; S.created = Date.now();
  ['nic', 'weed', 'caf'].forEach(k => { S.goals[k].ease = ease; });
  S.goals.easedAt = today();
  S.tanks.nic.since = S.tanks.wd.since = Date.now();
  markSeen(); save();
  $('#setup').classList.add('hidden'); document.body.classList.remove('in-setup');
  renderAll(); confetti(120); sfx('done');
  award('setup');
  setTimeout(() => toast(S.on.nic || wdOn() ? 'Tip: drag a tank down to show what\'s left' : 'Tap a drink when you have one', 3600), 3400);
}

/* ---------------- more ---------------- */
function standalone() { return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
const DAYSTARTS = [[0, 'Midnight'], [3, '3 AM'], [4, '4 AM'], [5, '5 AM'], [6, '6 AM']];
function renderMore() {
  const ds = (DAYSTARTS.find(x => x[0] === S.settings.dayStart) || DAYSTARTS[2])[1];
  $('#moreBody').innerHTML = `
    ${standalone() ? '' : `<div class="install-tip">📲 <b>Put Steady on your home screen:</b> in Safari tap Share, then Add to Home Screen. Use that icon from then on, because Safari and the home screen app keep separate data.</div>`}
    <div class="setlist">
      <button type="button" class="set" data-a="track"><span>🧭</span><b>What I track</b><i>${onKeys().map(k => VICES[k].emoji).join(' ') || 'Nothing'}</i></button>
      <button type="button" class="set" data-a="goals"><span>🎯</span><b>Goals</b></button>
      <button type="button" class="set" data-a="prices"><span>🏷️</span><b>Prices and sizes</b></button>
      <button type="button" class="set" data-a="drinkset"><span>☕</span><b>Drinks</b><i>${S.drinks.length}</i></button>
      <button type="button" class="set" data-a="usual"><span>📏</span><b>My usual day</b><i>for money kept</i></button>
      <button type="button" class="set" data-a="daystart"><span>🌙</span><b>My day starts at</b><i>${ds}</i></button>
    </div>
    <div class="setlist">
      <button type="button" class="set" data-a="lock"><span>🔒</span><b>Passcode</b><i>${S.settings.lock ? 'On' : 'Off'}</i></button>
      <button type="button" class="set" data-a="motion"><span>✨</span><b>Animations</b><i>${calm() ? 'Calm' : 'Full'}</i></button>
    </div>
    <div class="setlist">
      <button type="button" class="set" data-a="backup"><span>💾</span><b>Save a backup file</b></button>
      <label class="set"><span>📂</span><b>Restore from a backup file</b><input type="file" id="restoreIn" accept=".json,application/json" hidden></label>
      <button type="button" class="set" data-a="update"><span>🔄</span><b>Check for updates</b><i>${VERSION}</i></button>
    </div>
    <div class="setlist">
      <button type="button" class="set" data-a="core"><span>🧭</span><b>Summary for Flapjack Core</b><i>Goals and streaks only</i></button>
    </div>
    <div class="setlist"><button type="button" class="set danger" data-a="erase"><span>🧹</span><b>Erase everything</b></button></div>
    <p class="small muted center">Steady ${VERSION}. Your logs stay on this phone. Nothing is sent anywhere.</p>`;
}
$('#view-more').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'track') trackSheet();
  else if (a === 'goals') goalsSheet();
  else if (a === 'prices') pricesSheet();
  else if (a === 'drinkset') drinkSetSheet();
  else if (a === 'usual') usualSheet();
  else if (a === 'daystart') dayStartSheet();
  else if (a === 'lock') lockSheet();
  else if (a === 'motion') { S.settings.motion = calm() ? 'full' : 'calm'; applyLook(); save(); renderMore(); sfx('tap'); }
  else if (a === 'backup') exportBackup();
  else if (a === 'update') checkUpdate();
  else if (a === 'erase') eraseSheet();
  else if (a === 'core') coreSheet();
});
$('#view-more').addEventListener('change', e => { if (e.target.id === 'restoreIn' && e.target.files[0]) readBackup(e.target.files[0]); });
function trackSheet() {
  const c = S.cfg;
  const sh = openSheet(`<h2>What I track</h2>
    <div class="su-pick">${VKEYS.map(k => `<button type="button" class="pk${S.on[k] ? ' on' : ''}" data-on="${k}" style="--c:${VICES[k].color}"><span>${VICES[k].emoji}</span><b>${VICES[k].name}</b><i>✓</i></button>`).join('')}</div>
    ${S.on.weed ? `<p class="lbl">For weed I use</p><div class="chips wrap"><button type="button" class="chip${c.wd.on ? ' on' : ''}" data-wm="wd">Disposables</button><button type="button" class="chip${c.fl.on ? ' on' : ''}" data-wm="fl">Flower (bowls)</button></div>` : ''}
    ${S.on.nic ? `<p class="lbl">My nicotine comes in a</p><div class="chips wrap">${TANK_NAMES.map(n => `<button type="button" class="chip${c.nic.tank === n ? ' on' : ''}" data-tn="${n}">${n}</button>`).join('')}</div>` : ''}
    ${S.on.weed && c.wd.on ? `<p class="lbl">My weed tank is a</p><div class="chips wrap">${['Disposable', 'Cart'].map(n => `<button type="button" class="chip${c.wd.tank === n ? ' on' : ''}" data-wt="${n}">${n}</button>`).join('')}</div>` : ''}
    <p class="small muted">Turning one off hides it. Its history stays.</p>`, {onClose:() => renderAll()});
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.on) S.on[b.dataset.on] = !S.on[b.dataset.on];
    else if (b.dataset.wm) { const o = S.cfg[b.dataset.wm]; o.on = !o.on; if (!c.wd.on && !c.fl.on) c[b.dataset.wm === 'wd' ? 'fl' : 'wd'].on = true; }
    else if (b.dataset.tn) c.nic.tank = b.dataset.tn;
    else if (b.dataset.wt) c.wd.tank = b.dataset.wt;
    else return;
    save(); sfx('tap'); trackSheet();
  };
}
function pricesSheet() {
  const c = S.cfg;
  const shows = {pnic:money, pwd:money, pfl:money, gb:v => `${v} g`, wdg:v => `${v} g`, ml:v => v ? `${v} ml` : 'Skip', str:v => v ? `${v} mg/ml` : 'Skip'};
  const sh = openSheet(`<h2>🏷️ Prices and sizes</h2><p class="muted">These turn what you use into money, so the savings are about right.</p>
    ${S.on.nic ? `<h3>💨 ${esc(c.nic.tank)}</h3><div class="su-q"><b>One costs</b>${stepper('pnic', c.nic.price / 100, {min:0, max:200, step:.5, show:shows.pnic})}
      <b>Liquid in one (for nicotine in mg)</b>${stepper('ml', c.nic.ml, {min:0, max:30, step:.5, show:shows.ml})}
      <b>Strength</b>${stepper('str', c.nic.strength, {min:0, max:60, step:1, show:shows.str})}<small>Leave these at Skip if you don't know. The tank works either way.</small></div>` : ''}
    ${S.on.weed && c.wd.on ? `<h3>🌿 ${esc(c.wd.tank)}</h3><div class="su-q"><b>One costs</b>${stepper('pwd', c.wd.price / 100, {min:0, max:300, step:1, show:shows.pwd})}<b>Size</b>${stepper('wdg', c.wd.g, {min:.5, max:5, step:.5, show:shows.wdg})}</div>` : ''}
    ${S.on.weed && c.fl.on ? `<h3>🌿 Flower</h3><div class="su-q"><b>An eighth costs</b>${stepper('pfl', c.fl.eighth / 100, {min:0, max:200, step:1, show:shows.pfl})}<b>About this much in a bowl</b>${stepper('gb', c.fl.gBowl, {min:.05, max:2, step:.05, show:shows.gb})}</div>` : ''}
    <button type="button" class="btn" data-a="close">Done</button>`, {onClose:() => renderAll()});
  bindSteppers(sh, shows, (id, v) => {
    ({pnic:() => { c.nic.price = Math.round(v * 100); }, pwd:() => { c.wd.price = Math.round(v * 100); }, pfl:() => { c.fl.eighth = Math.round(v * 100); }, gb:() => { c.fl.gBowl = v; }, wdg:() => { c.wd.g = v; }, ml:() => { c.nic.ml = v; }, str:() => { c.nic.strength = v; }}[id] || (() => {}))();
    save();
  });
}
function usualSheet() {
  const us = S.usual, c = S.cfg;
  const shows = {unic:v => `${nice(v)} days`, uwd:v => `${nice(v)} days`, ubw:v => plural(v, 'bowl'), umg:v => `${v} mg`, ucost:money};
  const sh = openSheet(`<h2>📏 My usual day</h2><p class="muted">Where you started. Money kept is your usual day's cost minus what you logged, on the days you opened the app.</p>
    ${S.on.nic ? `<div class="su-q"><b>💨 One ${esc(c.nic.tank.toLowerCase())} used to last</b>${stepper('unic', us.nic, {min:.25, max:30, step:.25, show:shows.unic})}</div>` : ''}
    ${S.on.weed && c.wd.on ? `<div class="su-q"><b>🌿 One ${esc(c.wd.tank.toLowerCase())} used to last</b>${stepper('uwd', us.wd, {min:.25, max:60, step:.25, show:shows.uwd})}</div>` : ''}
    ${S.on.weed && c.fl.on ? `<div class="su-q"><b>🌿 Bowls on a usual day</b>${stepper('ubw', us.bowls, {min:0, max:20, step:1, show:shows.ubw})}</div>` : ''}
    ${S.on.caf ? `<div class="su-q"><b>☕ Caffeine on a usual day</b>${stepper('umg', us.cafMg, {min:0, max:2000, step:25, show:shows.umg})}<b>Spent on it</b>${stepper('ucost', us.cafCost / 100, {min:0, max:100, step:.5, show:shows.ucost})}</div>` : ''}
    <button type="button" class="btn" data-a="close">Done</button>`, {onClose:() => renderAll()});
  bindSteppers(sh, shows, (id, v) => { ({unic:() => { us.nic = v; }, uwd:() => { us.wd = v; }, ubw:() => { us.bowls = v; }, umg:() => { us.cafMg = v; }, ucost:() => { us.cafCost = Math.round(v * 100); }}[id])(); save(); });
}
function drinkSetSheet() {
  const sh = openSheet(`<h2>☕ Drinks</h2><p class="muted">Amounts are from the labels or the brand. The prices are my guesses, so set them to what you pay.</p>
    <div class="rows">${S.drinks.map(d => `<button type="button" class="row btnrow" data-ed="${esc(d.id)}"><span>${d.emoji} ${esc(d.name)}</span><small>${d.mg} mg · ${d.price ? fmt(d.price) : 'free'}</small></button>`).join('')}</div>
    <button type="button" class="btn ghost" data-a="newd">＋ New drink</button>`, {onClose:() => renderAll()});
  sh.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.ed) editDrink(b.dataset.ed); else if (b.dataset.a === 'newd') editDrink(null); };
}
function editDrink(id) {
  const d = id ? S.drinks.find(x => x.id === id) : {id:'d' + uid(), name:'', emoji:'🥤', mg:150, price:300, n:0};
  const tmp = {...d};
  const shows = {dmg:v => `${v} mg`, dpr:v => v ? money(v) : 'Free'};
  const sh = openSheet(`<h2>${id ? 'Edit drink' : 'New drink'}</h2>
    <label class="field"><span>Name</span><input id="dName" type="text" maxlength="40" value="${esc(d.name)}" placeholder="Monster, Celsius, espresso…" autocomplete="off"></label>
    <div class="emojis">${DRINK_EMOJIS.map(x => `<button type="button" data-emo="${x}" class="${x === d.emoji ? 'on' : ''}">${x}</button>`).join('')}</div>
    <div class="su-q"><b>Caffeine</b>${stepper('dmg', d.mg, {min:0, max:1000, step:5, show:shows.dmg})}<b>Price</b>${stepper('dpr', d.price / 100, {min:0, max:30, step:.25, show:shows.dpr})}</div>
    <button type="button" class="btn" data-a="save">Save</button>
    ${id && S.drinks.length > 1 ? `<button type="button" class="btn ghost red" data-a="del">Remove this drink</button>` : ''}`);
  bindSteppers(sh, shows, (k, v) => { if (k === 'dmg') tmp.mg = v; else tmp.price = Math.round(v * 100); });
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.emo) { tmp.emoji = b.dataset.emo; $$('[data-emo]', sh).forEach(x => x.classList.toggle('on', x === b)); sfx('tap'); return; }
    if (b.dataset.a === 'save') {
      const name = $('#dName', sh).value.trim(); if (!name) { cls($('#dName', sh), 'shake', 500); sfx('error'); return; }
      tmp.name = name.slice(0, 40);
      if (id) Object.assign(d, tmp); else S.drinks.push(tmp);
      save(); sfx('chime'); drinkSetSheet(); return;
    }
    if (b.dataset.a === 'del') { S.drinks = S.drinks.filter(x => x.id !== id); save(); sfx('swish'); drinkSetSheet(); }
  };
}
function dayStartSheet() {
  const sh = openSheet(`<h2>🌙 My day starts at</h2><p class="muted">Anything before this counts toward the day before, so a late shift or a late night stays in the same day.</p>
    <div class="chips wrap">${DAYSTARTS.map(([v, l]) => `<button type="button" class="chip${S.settings.dayStart === v ? ' on' : ''}" data-ds="${v}">${l}</button>`).join('')}</div>`, {onClose:() => renderAll()});
  sh.onclick = e => {
    const b = e.target.closest('[data-ds]'); if (!b) return;
    S.settings.dayStart = +b.dataset.ds;
    /* re-file the logs under the new day line */
    S.log.forEach(x => { x.d = dayOf(x.t); }); markSeen(); save(); sfx('tap'); dayStartSheet();
  };
}
function exportBackup() {
  const blob = new Blob([JSON.stringify({app:'steady', version:VERSION, saved:new Date().toISOString(), state:S}, null, 1)], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `steady-backup-${dayStr(Date.now())}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('Backup file saved 💾');
}
async function readBackup(file) {
  try {
    const j = JSON.parse(await file.text());
    const st = j && j.app === 'steady' ? j.state : null;
    if (!st || !Array.isArray(st.log)) throw new Error('not a backup');
    S = normalize(st); await saveNow(); applyLook(); renderAll(); sfx('done'); toast('Restored ✨');
  } catch (e) { sfx('error'); toast("That file isn't a Steady backup"); }
}
function eraseSheet() {
  const sh = openSheet(`<h2>Erase everything?</h2><p>This clears your logs, goals, wins and settings on this phone. Save a backup file first if you might want it back.</p>
    <button type="button" class="btn red" data-a="go">Erase everything</button><button type="button" class="btn ghost" data-a="close">Keep it</button>`);
  sh.onclick = async e => { if (e.target.closest('[data-a="go"]')) { S = blank(); await saveNow(); await closeSheet(); applyLook(); renderAll(); showSetup(); } };
}

/* ---------------- summary for Flapjack Core (1.1.0-core.2) ----------------
   A small, read-only summary that Morning Prep's Companion can show. It holds, for each
   tracked goal, a neutral slot name (Habit 1, Habit 2...), whether today is on track so far,
   and streaks. Which habit each slot is stays in Steady: the summary never names what is
   being cut. No amounts, logs, times, drinks, money, notes or settings. Building it changes
   nothing. (1.1.0-core.2, Dec 19: goal names and ids removed from the summary.) */
const CORE_KIND = 'flapjack-health-summary';
function coreSummary() {
  const t = today(), L = limits(), u = dayUse(t);
  const goals = onKeys().map((k, i) => {
    const quit = S.goals[k].mode === 'quit';
    const s = quit ? freeStreak(k) : streak(k), best = Math.max(s, bestStreak(k, quit));
    return {id:'habit' + 'abcdef'[i], label:'Habit ' + (i + 1), mode:quit ? 'break' : 'cut', today:(quit ? zeroDay(k, u) : underGoal(k, u, L)) ? 'on' : 'over', streak:s, best};
  });
  return {kind:CORE_KIND, v:1, app:'steady', appVersion:VERSION, exportedAt:new Date().toISOString(), day:t, goals};
}
const coreText = () => JSON.stringify(coreSummary());
function coreSheet() {
  const x = coreSummary(), on = x.goals.filter(g => g.today === 'on').length;
  const sh = openSheet(`<h2>🧭 Summary for Flapjack Core</h2>
    <p class="muted">Morning Prep can show how today's goals are going next to your plan. This copies a small summary you paste into Morning Prep (Companion, then Sources), or saves it as a file.</p>
    <div class="card pad core-prev"><b>${x.goals.length ? `${on} of ${plural(x.goals.length, 'goal')} on track today` : 'Nothing tracked yet'}</b>
      ${x.goals.map(g => `<small>${esc(g.label)} · ${g.today === 'on' ? 'on track' : 'over today'} · ${plural(g.streak, 'day')} in a row</small>`).join('')}</div>
    <p class="small muted">Morning Prep sees only Habit 1, Habit 2 and so on, on track or over, and streak days. It never sees which habit is which, amounts, logs, times, money or notes. Nothing is sent anywhere.</p>
    <button type="button" class="btn" data-a="ccopy">Copy summary</button>
    <button type="button" class="btn ghost" data-a="csave">Save as a file</button>`);
  sh.onclick = async e => {
    if (e.target.closest('[data-a="ccopy"]')) {
      const t = coreText();
      try { await navigator.clipboard.writeText(t); toast('Summary copied. Paste it in Morning Prep 📋'); sfx('chime'); }
      catch (err) { const s2 = openSheet(`<h2>Copy this</h2><p class="muted">Press and hold the text to copy it.</p><textarea class="core-ta" readonly>${esc(t)}</textarea>`); const ta = $('.core-ta', s2); ta.focus(); ta.select(); }
    } else if (e.target.closest('[data-a="csave"]')) {
      const blob = new Blob([coreText()], {type:'application/json'});
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `steady-core-summary-${dayStr(Date.now())}.json`;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      toast('Summary file saved');
    }
  };
}

/* ---------------- passcode ---------------- */
async function hashPin(pin, salt) {
  const s = salt + ':' + pin;
  try { if (crypto && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); } } catch (e) {}
  let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return 'd' + h.toString(16);
}
function padHTML(title, sub) {
  return `<div class="lk-t">${esc(title)}</div><div class="lk-s">${esc(sub || '')}</div><div class="lk-dots"><i></i><i></i><i></i><i></i></div>
    <div class="lk-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(n => n === '' ? '<span></span>' : `<button type="button" data-n="${n}">${n}</button>`).join('')}</div>`;
}
function runPad(root, onDone) {
  let code = '';
  const dots = () => $$('.lk-dots i', root).forEach((d, i) => d.classList.toggle('on', i < code.length));
  root.onclick = async e => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    const n = b.dataset.n; sfx('tap');
    if (n === '⌫') code = code.slice(0, -1); else if (code.length < 4) code += n;
    dots();
    if (code.length === 4) { const c = code; code = ''; await wait(120); const ok = await onDone(c); if (ok === false) { cls($('.lk-dots', root), 'shake', 500); sfx('error'); } dots(); }
  };
}
let locked = false;
function showLock() {
  if (!S.settings.lock) return;
  locked = true; const el = $('#lock'); el.classList.remove('hidden'); el.innerHTML = `<div class="lk-box"><div class="lk-art">🌊</div>${padHTML('Steady', 'Enter your passcode')}</div>`;
  runPad(el, async c => {
    const h = await hashPin(c, S.settings.lock.salt);
    if (h !== S.settings.lock.hash) return false;
    locked = false; el.classList.add('hidden'); el.innerHTML = ''; sfx('chime'); flushAwards(); return true;
  });
}
function lockSheet() {
  if (S.settings.lock) {
    const sh = openSheet(`<h2>🔒 Passcode is on</h2><p class="muted">Steady asks for it when it opens. Forgot it? Erase everything is the only way back in, so keep a backup file.</p>
      <button type="button" class="btn ghost red" data-a="off">Turn the passcode off</button>`);
    sh.onclick = e => { if (e.target.closest('[data-a="off"]')) { S.settings.lock = null; save(); closeSheet(); renderMore(); toast('Passcode off'); } };
    return;
  }
  let first = null;
  const sh = openSheet(`<h2>🔒 Set a passcode</h2><div class="lk-in">${padHTML('Pick 4 numbers', 'You enter these when Steady opens')}</div>`);
  runPad($('.lk-in', sh), async c => {
    if (!first) { first = c; $('.lk-t', sh).textContent = 'Once more to be sure'; return true; }
    if (c !== first) { first = null; $('.lk-t', sh).textContent = "Those didn't match. Pick 4 numbers"; return false; }
    const salt = uid(); S.settings.lock = {salt, hash:await hashPin(c, salt)}; save();
    closeSheet(); renderMore(); reward($('#hello')); toast('Passcode on 🔒'); return true;
  });
}

/* ---------------- updates (service worker) ---------------- */
let swReg = null, pendingReload = false, reloading = false;
function maybeReload() { if (pendingReload && !sheetOpen && !reloading && !drag) doReload(); }
async function doReload() { reloading = true; await saveNow(); location.reload(); }
async function checkUpdate() {
  if (!swReg) { toast('Updates work once the app is on its website'); return; }
  toast('Checking…');
  try { await swReg.update(); } catch (e) { toast("Couldn't check right now. Try again with internet."); return; }
  await wait(1200);
  if (swReg.installing || swReg.waiting || pendingReload) toast('Updating… ✨'); else toast(`You're on the newest version (${VERSION})`);
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    pendingReload = true; maybeReload();
  });
  navigator.serviceWorker.register('sw.js', {updateViaCache:'none'}).then(r => { swReg = r; }).catch(() => {});
}

/* ---------------- look: themes, day and night, simple mode ---------------- */
const THEMES = [['sage', 'Sage', '#6f9f86', '#f4f1e8'], ['sea', 'Sea glass', '#4d8fa3', '#e8f6f4'], ['dusk', 'Dusk', '#6c6aa6', '#f3eefc'], ['sand', 'Sand', '#c49a6c', '#fbf4e6']];
const darkMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
const themeName = () => (THEMES.find(t => t[0] === S.settings.theme) || THEMES[0])[1];
function isNight(st = S.settings) { return st.mode === 'night' || (st.mode !== 'day' && !!(darkMQ && darkMQ.matches)); }
function applyLook(st = S.settings) {
  const b = document.body, th = THEMES.some(t => t[0] === st.theme) ? st.theme : 'sage', night = isNight(st);
  THEMES.forEach(t => b.classList.toggle('th-' + t[0], t[0] === th));
  b.classList.toggle('night', night); b.classList.toggle('simple', !!st.simple); b.classList.toggle('calm', st.motion === 'calm');
  const m = $('meta[name="theme-color"]'), c = getComputedStyle(b).getPropertyValue('--meta').trim();
  if (m && c) m.setAttribute('content', c);
  const bg = getComputedStyle(b).getPropertyValue('--bg1').trim(); if (bg) document.documentElement.style.background = bg;
  try { localStorage.setItem('steady-look', JSON.stringify({theme:th, mode:st.mode, simple:!!st.simple, motion:st.motion})); } catch (e) {}
}
try { const l = JSON.parse(localStorage.getItem('steady-look') || 'null'); if (l) applyLook(Object.assign({}, blank().settings, l)); } catch (e) {}
if (darkMQ && darkMQ.addEventListener) darkMQ.addEventListener('change', () => { applyLook(); if (shelfOpen) renderShelf(); });
function changeLook(fn) {
  const go = () => { fn(); save(); applyLook(); renderShelf(); renderAll(); };
  if (!calm() && document.startViewTransition) document.startViewTransition(go); else go();
}
let shelfOpen = false;
function renderShelf() {
  const p = $('#shelfPanel'); if (!p) return;
  const st = S.settings, night = isNight(), t = THEMES.find(x => x[0] === st.theme) || THEMES[0];
  p.innerHTML = `<div class="lookrow">
    <button type="button" class="look mode" data-l="mode"><span class="lk-i"><span class="sun">☀️</span><span class="moon">🌙</span></span><b>${night ? 'Night' : 'Day'}</b><small>${st.mode === 'auto' ? 'Auto' : 'Hold for auto'}</small></button>
    <button type="button" class="look" data-l="theme"><span class="lk-i sw" style="--a:${t[2]};--b:${t[3]}"></span><b>${t[1]}</b><small>${THEMES.map(x => `<i class="${x === t ? 'on' : ''}"></i>`).join('')}</small></button>
    <button type="button" class="look${st.simple ? ' on' : ''}" data-l="simple"><span class="lk-i aa">Aa</span><b>Simple</b><small>${st.simple ? 'On' : 'Off'}</small></button>
    <button type="button" class="look${st.sound ? ' on' : ''}" data-l="sound"><span class="lk-i">${st.sound ? '🔊' : '🔈'}</span><b>Sound</b><small>${st.sound ? 'On' : 'Off'}</small></button>
  </div><button type="button" class="shelf-grab" data-l="close" aria-label="Close"><i></i></button>`;
}
function openShelf() {
  if (shelfOpen) return;
  shelfOpen = true; renderShelf(); const sh = $('#shelf'); sh.classList.remove('hidden'); void sh.offsetWidth; sh.classList.add('on'); sh.setAttribute('aria-hidden', 'false'); sfx('swish');
}
function closeShelf() {
  if (!shelfOpen) return; shelfOpen = false; const sh = $('#shelf'); sh.classList.remove('on'); sh.setAttribute('aria-hidden', 'true');
  setTimeout(() => { if (!shelfOpen) sh.classList.add('hidden'); }, calm() ? 0 : 320);
}
(() => {
  const sh = $('#shelf'), tab = $('#shelfTab');
  tab.addEventListener('click', () => { sfx('tap'); shelfOpen ? closeShelf() : openShelf(); });
  $('#shelfBg').addEventListener('click', closeShelf);
  /* pull the tab (or the greeting) down to open, push the shelf up to close */
  let y0 = null;
  const down = ev => { y0 = ev.touches ? ev.touches[0].clientY : null; };
  const move = ev => { if (y0 == null || !ev.touches) return; const dy = ev.touches[0].clientY - y0; if (!shelfOpen && dy > 36 && window.scrollY <= 2) { y0 = null; openShelf(); } else if (shelfOpen && dy < -36) { y0 = null; closeShelf(); } };
  [tab, $('#hello')].forEach(el => { el.addEventListener('touchstart', down, {passive:true}); el.addEventListener('touchmove', move, {passive:true}); });
  sh.addEventListener('touchstart', down, {passive:true}); sh.addEventListener('touchmove', move, {passive:true});
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { closeShelf(); closeSheet(); } });
  let holdT = null, held = false;
  const p = $('#shelfPanel');
  p.addEventListener('pointerdown', ev => {
    if (!ev.target.closest('[data-l="mode"]')) return; held = false;
    holdT = setTimeout(() => { held = true; changeLook(() => { S.settings.mode = 'auto'; }); sfx('chime'); toast(`Day and night now follow your phone ${isNight() ? '🌙' : '☀️'}`, 2600); }, 650);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => p.addEventListener(n, () => clearTimeout(holdT)));
  p.addEventListener('click', ev => {
    const b = ev.target.closest('[data-l]'); if (!b) return;
    const k = b.dataset.l, st = S.settings;
    if (k === 'close') { closeShelf(); return; }
    if (k === 'mode') { if (held) { held = false; return; } const n = !isNight(); changeLook(() => { st.mode = n ? 'night' : 'day'; }); sfx(n ? 'swish' : 'pop'); }
    else if (k === 'theme') { const i = THEMES.findIndex(t => t[0] === st.theme); changeLook(() => { st.theme = THEMES[(i + 1) % THEMES.length][0]; }); sfx('swish'); toast(themeName(), 1400); }
    else if (k === 'simple') { changeLook(() => { st.simple = !st.simple; }); sfx('pop'); }
    else if (k === 'sound') { st.sound = !st.sound; save(); renderShelf(); if (st.sound) sfx('done'); }
    if (!calm()) cls($(`[data-l="${k}"] .lk-i`, p), 'spin', 500);
  });
})();

/* ---------------- start ---------------- */
function catchUp(first = false) {
  markSeen();
  const eased = easeGoals();
  const r = evaluate();
  if (eased.length) setTimeout(() => toast(`New week, new goal: ${eased.join(', ')}. You've got this.`, 4800), 1200);
  else if (r.sweepY && !first) setTimeout(() => { confetti(90); toast('Yesterday you met every goal 🌟', 3400); }, 900);
}
let hiddenAt = 0;
(async () => {
  const saved = await load();
  S = normalize(saved);
  applyLook();
  document.body.dataset.view = view;
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
  const last = localStorage.getItem('steady-version');
  if (last && last !== VERSION) setTimeout(() => toast(`Updated to ${VERSION} ✨`), 900);
  try { localStorage.setItem('steady-version', VERSION); } catch (e) {}
  if (S.settings.lock) showLock();
  if (!S.setup) showSetup(); else catchUp(true);
  renderAll();
  let lastDay = today();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); if (saveTimer) saveNow(); return; }
    if (S.settings.lock && !locked && hiddenAt && Date.now() - hiddenAt > 60000) showLock();
    if (S.setup) { if (today() !== lastDay) { lastDay = today(); catchUp(); } else markSeen(); }
    renderAll();
  });
  /* keep the "still in you" line and the greeting fresh while the app is open */
  setInterval(() => { if (document.visibilityState === 'visible' && !drag && view === 'today' && !sheetOpen) renderAll(); }, 120000);
})();

// tiny hook for tests
window.__steady = {get S() { return S; }, set S(v) { S = v; }, normalize, dayUse, limits, underGoal, setTank, newTank, addBowl, addDrink, removeLog, savedTotal, savedOn, streak, freeStreak,
  cafNow, cafUnder, evaluate, easeGoals, finishSetup, renderAll, setView, commitTank, award, markSeen, today, dayOf, addDays, suggestGoals, hashPin, coreSummary, VERSION};
})();
