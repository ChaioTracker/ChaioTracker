'use strict';
const API = 'https://script.google.com/macros/s/AKfycbwh554voHTVguNEf1jgPSeSJP5Ei1WJgd-n4Yh1JZSZEGfuM4Fg0ObJYps6IzmQytLaKw/exec';
const RUN_CATS = ['Gas', 'Water', 'Milk', 'Snacks', 'Electricity', 'Rent', 'Salary', 'Repair', 'Misc'];
const UNDO_MS = 5 * 60000;
const DAY = 86400000;

/* ---------- Hindi. Anything missing here stays in English ---------- */
const HI = {
  'Sale': 'बिक्री', 'Expense': 'खर्च', 'Stock': 'स्टॉक', 'Reports': 'रिपोर्ट', 'More': 'और', 'All': 'सभी', 'Cash': 'कैश', 'UPI': 'UPI', 'items': 'आइटम',
  'left': 'बचा', 'Edit': 'बदलें', 'Clear': 'हटाएं', 'Your order': 'ऑर्डर', 'Done': 'हो गया', 'Undo': 'वापस लें', 'Saved': 'सेव हुआ', 'Undone': 'वापस लिया',
  'Bought stock': 'सामान खरीदा', 'Other cost': 'दूसरा खर्च', 'Item': 'आइटम', 'Quantity': 'मात्रा', 'Total paid (₹)': 'कुल दिया (₹)', 'Amount (₹)': 'रकम (₹)',
  'Note (optional)': 'नोट (ज़रूरी नहीं)', 'Paid by': 'कैसे दिया', 'Save': 'सेव करें', 'Today': 'आज', 'Nothing yet today.': 'आज अभी कुछ नहीं।', 'To buy': 'खरीदना है',
  'Everything is in stock.': 'सब सामान है।', 'All stock': 'सारा स्टॉक', 'Wasted': 'खराब', 'Staff use': 'स्टाफ ने लिया', 'Count': 'गिनती', 'Add': 'जोड़ें',
  'How many did you count?': 'गिनकर कितना है?', 'How many?': 'कितना?', 'Daily closing': 'दिन का हिसाब', 'Cash given to owner (₹)': 'मालिक को दिया कैश (₹)',
  'Cash left in drawer (₹)': 'गल्ले में बचा कैश (₹)', 'UPI received (₹)': 'UPI से आया (₹)', 'Close the day': 'दिन बंद करें', 'Today is closed.': 'आज का हिसाब हो गया।',
  'My entries today': 'आज की मेरी एंट्री', 'Log out': 'लॉग आउट', 'Enter your PIN': 'अपना PIN डालें', '4 to 8 digits': '4 से 8 अंक', 'Open': 'खोलें', 'Back': 'वापस',
  'Tea/Coffee': 'चाय/कॉफी', 'Sutta': 'सुट्टा', 'Biscuits': 'बिस्किट', 'Snacks': 'नाश्ता', 'Cups': 'कप', 'Cold Drinks': 'कोल्ड ड्रिंक', 'Other': 'अन्य', 'Raw Material': 'कच्चा माल', 'Gas': 'गैस', 'Water': 'पानी',
  'Milk': 'दूध', 'Electricity': 'बिजली', 'Rent': 'किराया', 'Salary': 'तनख्वाह', 'Repair': 'मरम्मत', 'Misc': 'अन्य', 'waiting': 'बाकी', 'Cancelled': 'रद्द',
  'No items yet. An owner can add them in More.': 'अभी कोई आइटम नहीं। मालिक "और" में जोड़ सकते हैं।', 'Count the drawer first, then fill this in.': 'पहले गल्ला गिनें, फिर भरें।',
  'Cash matches.': 'कैश सही है।', 'Cash is short by': 'कैश कम है', 'Cash is extra by': 'कैश ज़्यादा है', 'Tap again to confirm': 'पक्का करने के लिए फिर दबाएं',
  'Enter the amount': 'रकम डालें', 'Enter the quantity': 'मात्रा डालें', 'Choose an item': 'आइटम चुनें', 'Connect to the internet to do this.': 'इसके लिए इंटरनेट चाहिए।',
  'Items used by': 'इनका सामान भी घटेगा', 'pack': 'पैक', 'Some entries are still being sent. Try again in a moment.': 'कुछ एंट्री भेजी जा रही हैं। थोड़ी देर में फिर करें।',
  'Good morning': 'नमस्ते', 'Not saved': 'सेव नहीं हुआ', 'Fill in all three amounts': 'तीनों रकम भरें'
};

/* ---------- Storage and state ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('chaio3_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('chaio3_' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem('chaio3_' + k); } catch (e) { /* nothing to remove */ } }
};
try { localStorage.removeItem('chaio_cache'); } catch (e) { /* old version's public data */ }

const S = {
  device: store.get('device', ''), ses: store.get('ses', null), boot: store.get('boot', null), out: store.get('out', []), failed: store.get('failed', []),
  lang: store.get('lang', 'en'), tab: 'sale', cat: 'All', cart: {}, exp: { mode: 'purchase', cat: 'Gas', paid: 'Cash' },
  gate: { pin: '' }, rep: { mode: 'day', by: 'q' }, sub: '', busy: false, sending: false
};
let order = []; // tile order, fixed while the app is open so fingers can learn it

const $ = q => document.querySelector(q);
const T = s => (S.lang === 'hi' && HI[s]) || s;
const esc = v => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n2 = n => Math.round((Number(n) || 0) * 100) / 100;
const n3 = n => Math.round((Number(n) || 0) * 1000) / 1000;
const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const inr0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const rs = n => (n < 0 ? '−' : '') + '₹' + inr.format(Math.abs(n2(n)));
const rs0 = n => (Math.round(n) < 0 ? '−' : '') + '₹' + inr0.format(Math.abs(n));
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const day = (ms = Date.now()) => fmt.format(ms);
const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const nice = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const hour = h => (h % 12 || 12) + (h < 12 ? 'am' : 'pm');
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''));
const owner = () => !!S.boot && S.boot.user.role === 'owner';
const items = () => (S.boot ? S.boot.items : []);
const item = id => items().find(i => i.id === id);
const nm = i => (S.lang === 'hi' && i.hi) || i.name;
const left = id => n3((S.boot.stock || {})[id] || 0);
const loggedIn = () => !!(S.ses && S.boot && S.ses.exp > Date.now());

/* ---------- Talking to the Google Sheet ---------- */
async function call(action, data = {}) {
  let res, out;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 45000);
  try {
    res = await fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: stop.signal,
      body: JSON.stringify({ action, d: S.device, s: S.ses && S.ses.t, ...data })
    });
    out = await res.json();
  } catch (e) { throw Object.assign(new Error(T('Connect to the internet to do this.')), { code: 'net' }); } finally { clearTimeout(timer); }
  if (out.version !== 3) throw Object.assign(new Error('The Google Sheet script needs the new version. See the README, step 2.'), { code: 'old' });
  if (!out.ok) {
    if (out.code === 'device') { S.device = ''; store.del('device'); endSession(); }
    if (out.code === 'session') endSession();
    throw Object.assign(new Error(out.error), { code: out.code });
  }
  return out;
}

function useBoot(b) {
  S.boot = { user: b.user, items: b.items, stock: b.stock, entries: b.entries, closed: b.closed, today: b.today, users: b.users, devices: b.devices, settings: b.settings, last: b.last };
  store.set('boot', S.boot);
  S.out.forEach(applyStock); // keep unsent entries in the numbers
}
function endSession() {
  S.ses = null; S.boot = null; S.cart = {}; S.sub = ''; S.tab = 'sale'; S.gate = { pin: '' }; repCache.clear();
  store.del('ses'); store.del('boot');
  closeSheet(); render();
}
async function refresh() {
  if (!loggedIn() || S.busy) return;
  S.busy = true;
  try { const b = await call('boot'); if (S.ses) { useBoot(b); if (!typing()) render(); } } catch (e) { if (e.code === 'old') toast(e.message, true); }
  S.busy = false;
}
const typing = () => { const a = document.activeElement; return !!a && /INPUT|SELECT/.test(a.tagName); };

/* Entries are saved on the phone first, then sent. Each has its own id, so sending twice is harmless. */
function queue(en) {
  en.at = Date.now(); en.t = S.ses.t; en.by = S.boot.user.name; en.uid = S.boot.user.id;
  if (!en.id) en.id = uid();
  S.out.push(en);
  if (!store.set('out', S.out)) { S.out.pop(); toast(T('Not saved') + ': phone storage is full', true); return null; }
  applyStock(en);
  send();
  return en;
}
function usesOf(id, q) {
  const i = item(id);
  if (!i) return {};
  if (i.recipe && i.recipe.length) return Object.fromEntries(i.recipe.map(r => [r.id, r.qty * q]));
  return i.track ? { [id]: q } : {};
}
function applyStock(en, dir = 1) {
  if (!S.boot) return;
  const move = (u, k) => Object.keys(u).forEach(id => { S.boot.stock[id] = n3((S.boot.stock[id] || 0) + k * dir * u[id]); });
  if (en.kind === 'sale') en.lines.forEach(l => move(usesOf(l.i, l.q), -1));
  if (en.kind === 'purchase') move({ [en.itemId]: en.qty }, 1);
  if (en.kind === 'stock') {
    if (en.action === 'IN') move({ [en.itemId]: en.qty }, 1);
    if (en.action === 'WASTE') move(usesOf(en.itemId, en.qty), -1);
    if (en.action === 'COUNT' && dir === 1) S.boot.stock[en.itemId] = en.qty;
  }
}
async function send() {
  if (S.sending || !S.out.length || !S.device) return;
  S.sending = true; status();
  try {
    while (S.out.length) {
      const batch = S.out.slice(0, 40);
      const r = await call('sync', { entries: batch });
      const by = Object.fromEntries(r.results.map(x => [x.id, x]));
      const refused = batch.filter(e => by[e.id] && !by[e.id].ok);
      batch.filter(e => by[e.id] && by[e.id].ok).forEach(settle);
      if (refused.length) {
        S.failed = refused.map(e => ({ text: describe(e), why: by[e.id].error, at: e.at })).concat(S.failed).slice(0, 30);
        store.set('failed', S.failed);
        toast(T('Not saved') + ': ' + by[refused[0].id].error, true);
      }
      S.out = S.out.filter(e => !by[e.id]);
      store.set('out', S.out);
      if (S.boot) { S.boot.stock = r.stock; store.set('boot', S.boot); S.out.forEach(e => applyStock(e)); }
      repCache.clear();
    }
    if (!typing() && loggedIn() && S.tab !== 'reports') render();
  } catch (e) { if (e.code === 'old') toast(e.message, true); }
  S.sending = false; status();
}
function settle(e) { // move a sent entry into today's list
  if (!S.boot) return;
  if (e.kind === 'void') { const x = S.boot.entries.find(y => y.id === e.ref); if (x) x.off = true; return; }
  if ((owner() || e.uid === S.boot.user.id) && !S.boot.entries.some(x => x.id === e.id)) S.boot.entries.unshift(view(e));
}
function view(e) {
  const v = { id: e.id, at: day(e.at) + ' ' + clock.format(e.at), by: e.by, uid: e.uid, paid: e.paidBy, sentAt: e.at };
  if (e.kind === 'sale') return { ...v, k: 'sale', text: e.lines.map(l => l.n + ' ×' + l.q).join(', '), amt: e.total };
  if (e.kind === 'stock') return { ...v, k: 'stock', text: e.n + (e.note ? ': ' + e.note : ''), act: e.action, qty: e.qty, unit: e.u };
  return { ...v, k: 'expense', text: (e.n || e.category) + (e.note ? ': ' + e.note : ''), amt: e.amount };
}
const describe = e => (e.kind === 'void' ? 'Undo' : (v => v.text + (v.amt ? ' ' + rs(v.amt) : ''))(view(e)));
function todayList() {
  const undone = S.out.filter(e => e.kind === 'void').map(e => e.ref);
  const waiting = S.out.filter(e => e.kind !== 'void').map(e => ({ ...view(e), wait: true })).reverse();
  return waiting.concat(S.boot.entries.filter(e => e.at.slice(0, 10) === day())).map(e => (undone.includes(e.id) ? { ...e, off: true } : e));
}
function undo(id, rk, reason) {
  const waiting = S.out.find(e => e.id === id);
  if (waiting && !S.sending) {
    S.out = S.out.filter(e => e !== waiting); store.set('out', S.out);
    if (waiting.kind === 'stock' && waiting.action === 'COUNT') refresh(); else applyStock(waiting, -1);
  } else {
    queue({ kind: 'void', ref: id, rk, reason });
    const e = S.boot.entries.find(x => x.id === id); if (e) e.off = true;
  }
  toast(T('Undone')); render();
}

/* ---------- Message at the top, slide-up sheet, sync status ---------- */
let toastTimer;
function toast(msg, bad, undoId, rk) {
  const t = $('#toast');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.innerHTML = `<span>${esc(msg)}</span>${undoId ? `<button data-a="undo" data-v="${esc(undoId)}" data-k="${rk}">${T('Undo')}</button>` : ''}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, bad ? 7000 : 5000);
}
let sheetFn = null;
function openSheet(fn) { sheetFn = fn; drawSheet(); }
function drawSheet() { if (sheetFn) { $('#sheet').innerHTML = `<div role="dialog" aria-modal="true">${sheetFn()}</div>`; $('#sheet').hidden = false; document.body.style.overflow = 'hidden'; } }
function closeSheet() { sheetFn = null; $('#sheet').hidden = true; $('#sheet').innerHTML = ''; document.body.style.overflow = ''; }
const head = (title, sub) => `<div class="row"><div class="grow"><h2>${esc(title)}</h2>${sub ? `<div class="mute">${sub}</div>` : ''}</div><button class="x" data-a="close" aria-label="Close">×</button></div>`;
function status() {
  const b = $('#sync');
  if (!b) return;
  b.className = 'pill' + (S.out.length ? ' wait' : '');
  b.textContent = S.out.length ? S.out.length + ' ' + T('waiting') : '✓';
  b.setAttribute('aria-label', S.out.length ? S.out.length + ' entries waiting to be sent' : 'All entries sent');
}

/* ---------- Login ---------- */
function gate() {
  const g = S.gate;
  if (!S.device) {
    if (g.first) return `<div class="gate"><h1>Set up owner</h1><p>You are the first owner. Choose a name and a PIN only you know.</p>
      <form data-f="first" class="card" style="color:var(--ink)"><label style="color:var(--mute)">Your name<input name="name" maxlength="30" required autocomplete="off"></label>
      <label style="color:var(--mute)">PIN, 6 to 8 digits<input name="pin" type="password" inputmode="numeric" minlength="6" maxlength="8" pattern="[0-9]*" required autocomplete="new-password"></label>
      <label style="color:var(--mute)">PIN again<input name="pin2" type="password" inputmode="numeric" minlength="6" maxlength="8" pattern="[0-9]*" required autocomplete="new-password"></label>
      <button class="btn gold">Start</button></form><div class="err">${esc(g.err)}</div></div>`;
    return `<div class="gate"><h1>Chaio</h1><p>This phone needs approval once. Enter the code from the owner.</p>
      <form data-f="join" style="display:grid;gap:12px"><label>Phone code<input name="code" class="big" value="${esc(g.code)}" autocapitalize="characters" autocomplete="off" maxlength="16" required></label>
      <label>Name for this phone<input name="phone" maxlength="40" placeholder="e.g. Shop phone" value="${esc(g.phone)}"></label><button class="btn gold">Approve this phone</button></form>
      <div class="err">${esc(g.err)}</div></div>`;
  }
  const len = g.pin.length;
  return `<div class="gate"><div class="row"><h1>Chaio</h1><button class="pill" data-a="lang">${S.lang === 'hi' ? 'English' : 'हिंदी'}</button></div>
    <p>${T('Enter your PIN')} (${T('4 to 8 digits')})</p><div class="dots" role="img" aria-label="${len} digits entered">${[...Array(len)].map((_, i) => `<i class="${i < len ? 'on' : ''}"></i>`).join('')}</div><div class="err" role="alert">${esc(g.err)}</div>
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button data-a="key" data-v="${k}">${k}</button>`).join('')}<button data-a="key" data-v="del" aria-label="Delete">⌫</button><button data-a="key" data-v="0">0</button>
    <button class="go" data-a="login" ${len < 4 || S.busy ? 'disabled' : ''}>${S.busy ? '…' : T('Open')}</button></div></div>`;
}
async function login() {
  if (S.busy || S.gate.pin.length < 4) return;
  S.busy = true; S.gate.err = ''; render();
  try {
    const b = await call('login', { pin: S.gate.pin });
    S.ses = { t: b.session, exp: b.exp }; store.set('ses', S.ses);
    useBoot(b); S.gate = { pin: '' }; order = [];
  } catch (e) { S.gate.pin = ''; S.gate.err = e.message; }
  S.busy = false; render(); send();
}
async function join(data) {
  try {
    const r = await call('join', data);
    if (r.needOwner) { S.gate = { ...S.gate, ...data, first: true, err: '', pin: '' }; render(); return; }
    S.device = r.device; store.set('device', r.device);
    S.gate = { pin: '' };
  } catch (e) { S.gate = { ...S.gate, ...data, pin: '', err: e.message }; }
  render();
}
async function checkPhone() { // tells a switched-off phone straight away
  if (!S.device || loggedIn()) return;
  try { await call('names'); } catch (e) { if (e.code !== 'net') { S.gate.err = e.message; render(); } }
}

/* ---------- Sale ---------- */
function sellable() {
  const sell = items().filter(i => i.active && i.price > 0);
  if (order.length !== sell.length || sell.some(i => !order.includes(i.id))) {
    const tally = store.get('tally', {});
    order = sell.slice().sort((a, b) => (tally[b.id] || 0) - (tally[a.id] || 0)).map(i => i.id);
  }
  return order.map(item);
}
const cartIds = () => Object.keys(S.cart).filter(id => S.cart[id] > 0 && item(id));
const cartTotal = () => n2(cartIds().reduce((s, id) => s + item(id).price * S.cart[id], 0));
function chips(list, on, act) { return `<div class="chips">${list.map(c => `<button class="chip ${c === on ? 'on' : ''}" data-a="${act}" data-v="${esc(c)}">${esc(T(c))}</button>`).join('')}</div>`; }
function tile(i) {
  const q = S.cart[i.id] || 0, low = i.track && left(i.id) <= i.min;
  return `<div class="tile ${q ? 'on' : ''}" id="t-${esc(i.id)}"><button data-a="plus" data-v="${esc(i.id)}"><b>${esc(nm(i))}</b><span class="price num">${rs(i.price)}${low ? `<span class="left">${left(i.id)} ${T('left')}</span>` : ''}</span></button>
    ${q ? `<span class="count num">${q}</span><button class="less" data-a="minus" data-v="${esc(i.id)}" aria-label="One less ${esc(i.name)}">−</button>` : ''}</div>`;
}
function cartBar() {
  const n = cartIds().reduce((s, id) => s + S.cart[id], 0);
  return n ? `<div class="cart"><button class="sum" data-a="cart"><b class="num">${rs(cartTotal())}</b><small>${n2(n)} ${T('items')} · ${T('Edit')}</small></button>
    <button class="pay" data-a="pay" data-v="Cash">${T('Cash')}</button><button class="pay upi" data-a="pay" data-v="UPI">UPI</button></div>` : '';
}
function salePage() {
  const all = sellable();
  if (!all.length) return `<div class="empty">${T('No items yet. An owner can add them in More.')}</div>`;
  const cats = ['All', ...new Set(all.map(i => i.cat))];
  if (!cats.includes(S.cat)) S.cat = 'All';
  return (cats.length > 2 ? chips(cats, S.cat, 'cat') : '') + `<div class="tiles">${all.filter(i => S.cat === 'All' || i.cat === S.cat).map(tile).join('')}</div>`;
}
function setQty(id, q) { // redraw only what changed, so tapping stays instant
  S.cart[id] = Math.max(0, Math.min(1000, n2(q)));
  const el = document.getElementById('t-' + id);
  if (el) el.outerHTML = tile(item(id));
  $('#cart').innerHTML = cartBar();
  $('.page').classList.toggle('selling', cartIds().length > 0);
}
const cartSheet = () => head(T('Your order')) + `<div class="list">${cartIds().map(id => `<div class="row"><div class="grow"><b>${esc(nm(item(id)))}</b><div class="mute num">${rs(item(id).price * S.cart[id])}</div></div>
  <button class="step" data-a="cq" data-v="${esc(id)}" data-k="-1" aria-label="Less">−</button><input style="width:72px;text-align:center" type="number" inputmode="decimal" min="0" step="any" value="${S.cart[id]}" data-c="cq" data-v="${esc(id)}" aria-label="${T('Quantity')}">
  <button class="step" data-a="cq" data-v="${esc(id)}" data-k="1" aria-label="More">+</button><button class="step" style="font-size:1rem" data-a="cq" data-v="${esc(id)}" data-k="5">+5</button></div>`).join('')}</div>
  <div class="row"><b style="font-size:1.4rem" class="num">${rs(cartTotal())}</b><button class="small red" data-a="empty">${T('Clear')}</button></div>
  <div class="two"><button class="btn gold" data-a="pay" data-v="Cash">${T('Cash')}</button><button class="btn" data-a="pay" data-v="UPI">UPI</button></div>`;
function pay(how) {
  const ids = cartIds();
  if (!ids.length) return;
  const en = queue({ kind: 'sale', paidBy: how, total: cartTotal(), lines: ids.map(id => ({ i: id, q: S.cart[id], n: item(id).name })) });
  if (!en) return;
  const tally = store.get('tally', {});
  ids.forEach(id => { tally[id] = (tally[id] || 0) + S.cart[id]; });
  store.set('tally', tally);
  S.cart = {}; closeSheet(); render();
  if (navigator.vibrate) navigator.vibrate(25);
  toast(`${T('Saved')} ${rs(en.total)} ${T(how)}`, false, en.id, 'sale');
}

/* ---------- Expense ---------- */
const seg = (act, list, on) => `<div class="seg">${list.map(([v, l]) => `<button type="button" class="${v === on ? 'on' : ''}" data-a="${act}" data-v="${v}" aria-pressed="${v === on}">${esc(T(l))}</button>`).join('')}</div>`;
function expensePage() {
  const x = S.exp, buy = x.mode === 'purchase', stock = items().filter(i => i.active && i.track), it = item(x.item);
  return seg('emode', [['purchase', 'Bought stock'], ['expense', 'Other cost']], x.mode) + `<form class="card" data-f="expense" novalidate>
    ${buy ? `<label>${T('Item')}<select name="item" data-c="eitem"><option value="">${T('Choose an item')}</option>${stock.map(i => `<option value="${esc(i.id)}" ${i.id === x.item ? 'selected' : ''}>${esc(nm(i))} (${esc(i.unit)})</option>`).join('')}</select></label>
      <label>${T('Quantity')}${it ? ` (${esc(it.unit)})` : ''}<input name="qty" type="number" inputmode="decimal" step="any" min="0"></label>
      ${it && it.pack > 1 ? `<div class="wrap">${[1, 2, 5, 10].map(p => `<button type="button" class="small" data-a="packs" data-v="${p * it.pack}">${p} ${T('pack')} = ${p * it.pack}</button>`).join('')}</div>` : ''}`
    : `<div class="wrap">${RUN_CATS.map(c => `<button type="button" class="chip ${c === x.cat ? 'on' : ''}" data-a="ecat" data-v="${c}">${T(c)}</button>`).join('')}</div>`}
    <label>${T(buy ? 'Total paid (₹)' : 'Amount (₹)')}<input class="big num" name="amount" type="number" inputmode="decimal" step="any" min="0" placeholder="0"></label>
    ${seg('epaid', [['Cash', 'Cash'], ['UPI', 'UPI']], x.paid)}
    <label>${T('Note (optional)')}<input name="note" maxlength="120" autocomplete="off"></label><div class="err" role="alert"></div><button class="btn gold">${T('Save')}</button></form>
    <div class="card"><h2>${T('Today')}</h2>${entryList(todayList().filter(e => e.k === 'expense'))}</div>`;
}
function saveExpense(f) {
  const buy = S.exp.mode === 'purchase', amount = Number(f.amount.value), it = buy && item(f.item.value), qty = buy ? Number(f.qty.value) : 0;
  const err = buy && !it ? 'Choose an item' : buy && !(qty > 0) ? 'Enter the quantity' : !(amount > 0) ? 'Enter the amount' : '';
  const btn = f.querySelector('.btn');
  f.querySelector('.err').textContent = T(err);
  if (err) return;
  const odd = amount > 5000 || (owner() && it && it.cost && (amount / qty > it.cost * 1.6 || amount / qty < it.cost * 0.6));
  if (odd && btn.dataset.sure !== amount + '/' + qty) { btn.dataset.sure = amount + '/' + qty; btn.textContent = `${rs(amount)}: ${T('Tap again to confirm')}`; return; }
  const en = queue(buy ? { kind: 'purchase', itemId: it.id, n: it.name, qty, amount, paidBy: S.exp.paid, note: f.note.value.trim() }
    : { kind: 'expense', category: S.exp.cat, amount, paidBy: S.exp.paid, note: f.note.value.trim() });
  if (!en) return;
  document.activeElement.blur(); S.exp.item = '';
  render(); toast(`${T('Saved')} ${rs(amount)}`, false, en.id, 'expense');
}
function entryList(list, all) {
  if (!list.length) return `<div class="empty">${T('Nothing yet today.')}</div>`;
  const can = e => !e.off && (owner() || (e.uid === S.boot.user.id && Date.now() - (e.sentAt || Date.parse(e.at.replace(' ', 'T') + '+05:30')) < UNDO_MS));
  const act = { IN: '+', WASTE: '−', OUT: '−', COUNT: '' };
  return `<div class="list">${list.slice(0, all ? 500 : 30).map(e => `<div class="row"><div class="grow ${e.off ? 'off' : ''}"><div>${esc(T(e.text))}</div>
    <div class="mute num">${e.at.slice(11, 16)} · ${esc(e.by)}${e.paid ? ' · ' + T(e.paid) : ''}${e.wait ? ` · <span class="tag gold">${T('waiting')}</span>` : ''}</div></div>
    <b class="num ${e.off ? 'off' : e.k === 'sale' ? 'ok' : ''}">${e.k === 'stock' ? act[e.act] + e.qty + ' ' + esc(e.unit) : (e.k === 'expense' ? '−' : '') + rs(e.amt)}</b>
    ${can(e) ? `<button class="small red" data-a="${owner() ? 'cancel' : 'undo'}" data-v="${esc(e.id)}" data-k="${e.k}">${owner() ? 'Cancel' : T('Undo')}</button>` : e.off ? `<span class="tag">${T('Cancelled')}</span>` : ''}</div>`).join('')}</div>`;
}

/* ---------- Stock ---------- */
function glass(have, min) { // a chai glass, full at four times the alert level
  const h = Math.max(0, Math.min(26, 26 * have / (Math.max(min, 1) * 4))), low = have <= min;
  const w = 7 * h / 26 * 0.43;
  return `<svg class="glass" viewBox="0 0 28 34" aria-hidden="true"><path d="M7 30h14l${w.toFixed(1)}-${h.toFixed(1)}H${(7 - w).toFixed(1)}z" fill="${low ? '#D9573A' : '#F2A900'}"/><path d="M4 4h20l-3 26H7z" fill="none" stroke="${low ? '#B8341A' : '#12372A'}" stroke-width="2" stroke-linejoin="round"/></svg>`;
}
function stockPage() {
  const all = items().filter(i => i.active && i.track), low = all.filter(i => left(i.id) <= i.min);
  return `<div class="${low.length ? 'warn' : 'note'}"><h2>${T('To buy')}</h2>${low.length ? low.map(i => `<div class="row"><span>${esc(nm(i))}</span><b class="num">${left(i.id)} ${esc(i.unit)}</b></div>`).join('') : `<p>${T('Everything is in stock.')}</p>`}</div>
    <div class="card"><h2>${T('All stock')}</h2><div class="list">${all.map(i => `<button class="row" data-a="stock" data-v="${esc(i.id)}">${glass(left(i.id), i.min)}<span class="grow"><b>${esc(nm(i))}</b><span class="mute" style="display:block">${esc(T(i.cat))}${owner() ? ' · ' + rs(left(i.id) * i.cost) : ''}</span></span>
    <b class="num ${left(i.id) <= i.min ? 'bad' : ''}">${left(i.id)} ${esc(i.unit)}</b></button>`).join('') || `<div class="empty">${T('No items yet. An owner can add them in More.')}</div>`}</div>${owner() ? `<div class="two"><button class="btn soft" data-a="additem" data-v="ready">+ Item to sell</button><button class="btn soft" data-a="additem" data-v="used">+ Supply</button></div>` : ''}</div>`;
}
function stockSheet(id, mode = 'WASTE', other) {
  const i = item(id), made = items().filter(x => x.active && !x.track && x.price > 0);
  openSheet(() => head(nm(i), `${left(id)} ${esc(i.unit)} ${T('left')}`) + seg('smode', [['WASTE', 'Wasted'], ['STAFF', 'Staff use'], ['COUNT', 'Count'], ...(owner() ? [['IN', 'Add']] : [])], mode) +
    `<form data-f="stock" data-id="${esc(id)}" data-m="${mode}" style="display:grid;gap:12px" novalidate>${mode !== 'COUNT' && mode !== 'IN' && made.length ? `<label>${T('Item')}<select name="what"><option value="${esc(id)}">${esc(nm(i))}</option>${made.map(m => `<option value="${esc(m.id)}">${esc(nm(m))}</option>`).join('')}</select></label>` : ''}
    <label>${T(mode === 'COUNT' ? 'How many did you count?' : 'How many?')}<input class="big num" name="qty" type="number" inputmode="decimal" step="any" min="0"></label>
    <label>${T('Note (optional)')}<input name="note" maxlength="100" autocomplete="off"></label><div class="err" role="alert"></div><button class="btn gold">${T('Save')}</button></form>${owner() ? `<button class="btn soft" data-a="item" data-v="${esc(id)}">Edit or delete ${esc(i.name)}</button>` : ''}`);
}
function saveStock(f) {
  const m = f.dataset.m, id = f.what ? f.what.value : f.dataset.id, qty = Number(f.qty.value), i = item(id);
  if (f.qty.value === '' || !(m === 'COUNT' ? qty >= 0 : qty > 0)) { f.querySelector('.err').textContent = T('Enter the quantity'); return; }
  const note = [m === 'STAFF' ? 'Staff use' : m === 'WASTE' ? 'Wasted' : '', f.note.value.trim()].filter(Boolean).join(', ');
  const en = queue({ kind: 'stock', action: m === 'STAFF' ? 'WASTE' : m, itemId: id, n: i.name, u: i.unit, qty, note });
  if (!en) return;
  closeSheet(); render(); toast(T('Saved'), false, en.id, 'stock');
}

/* ---------- More ---------- */
function morePage() {
  if (S.sub && owner() && subs[S.sub]) return `<div class="row"><button class="small" style="background:#fff" data-a="sub" data-v="">‹ Back</button><h2 class="grow">${subs[S.sub][0]}</h2></div>` + subs[S.sub][1]();
  const c = S.boot.closed;
  return (S.failed.length ? `<div class="warn"><div class="row"><h2>${T('Not saved')}</h2><button class="small" data-a="clearfail">${T('Clear')}</button></div>${S.failed.map(x => `<p class="mute">${esc(x.text)}: ${esc(x.why)}</p>`).join('')}</div>` : '') +
    (c ? `<div class="card"><h2>${T('Daily closing')}</h2><p>${T('Today is closed.')}</p>${owner() && S.boot.last ? closingInfo(S.boot.last) + `<button class="btn soft" data-a="reopen" data-v="${esc(S.boot.last.id)}">Reopen today</button>` : ''}</div>`
      : `<form class="card" data-f="close" novalidate><div><h2>${T('Daily closing')}</h2><p class="mute">${T('Count the drawer first, then fill this in.')}</p></div>
      <label>${T('Cash given to owner (₹)')}<input name="handed" type="number" inputmode="decimal" step="any" min="0"></label><label>${T('Cash left in drawer (₹)')}<input name="counted" type="number" inputmode="decimal" step="any" min="0"></label>
      <label>${T('UPI received (₹)')}<input name="upi" type="number" inputmode="decimal" step="any" min="0"></label><div class="err" role="alert"></div><button class="btn gold">${T('Close the day')}</button></form>`) +
    (owner() ? `<div class="card"><div class="list">${Object.keys(subs).map(k => `<button class="row" data-a="sub" data-v="${k}"><b class="grow">${subs[k][0]}</b><span class="mute">›</span></button>`).join('')}</div></div>` : `<div class="card"><h2>${T('My entries today')}</h2>${entryList(todayList())}</div>`) +
    `<div class="two"><button class="btn soft" style="background:#fff" data-a="lang">${S.lang === 'hi' ? 'English' : 'हिंदी'}</button><button class="btn soft" style="background:#fff" data-a="logout">${T('Log out')}</button></div>`;
}
const diffText = d => (Math.abs(d) < 1 ? T('Cash matches.') : `${T(d < 0 ? 'Cash is short by' : 'Cash is extra by')} ${rs(Math.abs(d))}`);
const closingInfo = c => `<div class="mute num">Opening ${rs(c.opening)} + cash sales ${rs(c.cashSales)} − cash spent ${rs(c.cashOut)} − given to owner ${rs(c.handed)} = ${rs(c.expected)}. Counted ${rs(c.counted)}.</div>
  <b class="${Math.abs(c.difference) < 1 ? 'ok' : 'bad'}">${diffText(c.difference)}</b><div class="mute num">UPI received ${rs(c.upiReceived)}, recorded ${rs(c.upiSales)}</div>`;
async function closeDay(f) {
  const err = f.querySelector('.err'), v = k => f[k].value;
  if ([v('handed'), v('counted'), v('upi')].some(x => x === '' || !(Number(x) >= 0))) { err.textContent = T('Fill in all three amounts'); return; }
  const btn = f.querySelector('.btn'); btn.disabled = true; err.textContent = '';
  try {
    await send();
    if (S.out.length) throw new Error(T('Some entries are still being sent. Try again in a moment.'));
    const r = await call('close', { handed: v('handed'), counted: v('counted'), upi: v('upi') });
    S.boot.closed = true; S.boot.last = r.closing; store.set('boot', S.boot); render();
    openSheet(() => head(T('Today is closed.')) + `<p style="font-size:1.3rem;font-weight:700" class="${Math.abs(r.closing.difference) < 1 ? 'ok' : 'bad'}">${diffText(r.closing.difference)}</p><button class="btn" data-a="close">${T('Done')}</button>`);
  } catch (e) { btn.disabled = false; err.textContent = e.message; }
}
const subs = {
  items: ['Menu, stock and prices', () => Object.keys(KINDS).map(k => { const list = items().filter(i => kindOf(i) === k);
    return `<div class="card"><h2>${KINDS[k].title}</h2>${list.length ? `<div class="list">${list.map(i => `<button class="row" data-a="item" data-v="${esc(i.id)}"><span class="grow ${i.active ? '' : 'off'}"><b>${esc(i.name)}</b><span class="mute num" style="display:block">${[i.price ? 'Sell ' + rs(i.price) : '', 'cost ' + rs(i.unitCost) + ' per ' + esc(i.unit)].filter(Boolean).join(' · ')}</span></span><span class="mute">Edit ›</span></button>`).join('')}</div>` : `<p class="mute">${KINDS[k].help}</p>`}<button class="btn soft" data-a="additem" data-v="${k}">${KINDS[k].add}</button></div>`; }).join('')],
  entries: ['All entries', () => `<label>Date<input type="date" value="${S.entDate || day()}" max="${day()}" data-c="entdate"></label><div class="card">${S.entDate && S.entDate !== day() ? (S.entList ? entryList(S.entList, true) : '<div class="empty">Loading…</div>') : entryList(todayList(), true)}</div>`],
  people: ['Workers and owners', () => `<button class="btn" data-a="person" data-v="">+ Add person</button><div class="card"><div class="list">${S.boot.users.map(u => `<button class="row" data-a="person" data-v="${esc(u.id)}"><b class="grow ${u.active ? '' : 'off'}">${esc(u.name)}</b><span class="tag">${u.role}</span></button>`).join('')}</div></div>`],
  phones: ['Phones', () => `<button class="btn" data-a="invite">+ Approve a new phone</button><div class="card"><div class="list">${S.boot.devices.map(x => `<div class="row"><div class="grow ${x.active ? '' : 'off'}"><b>${esc(x.name)}</b><div class="mute">Added ${esc(x.at.slice(0, 10))}</div></div><button class="small ${x.active ? 'red' : ''}" data-a="device" data-v="${esc(x.id)}" data-k="${x.active ? '' : '1'}">${x.active ? 'Switch off' : 'Switch on'}</button></div>`).join('')}</div></div>`],
  settings: ['Shop settings', () => { const s = S.boot.settings, f = (k, l, h) => `<label>${l}<input name="${k}" type="number" inputmode="decimal" step="any" min="0" value="${esc(s[k])}">${h ? `<span class="mute" style="font-weight:400">${h}</span>` : ''}</label>`;
    return `<form class="card" data-f="settings" novalidate>${f('monthlyFixed', 'Rent and salaries per month (₹)', 'Spread over the month when working out profit.')}${f('monthlyTarget', 'Monthly sales target (₹)')}${f('cashLimit', 'Alert if cash differs by more than (₹)', 'Uses ₹50 if empty.')}${f('openingCash', 'Cash in drawer on the first day (₹)', 'Only used until the first daily closing.')}
    <label>Email for daily, weekly and monthly reports<input name="reportEmail" type="email" value="${esc(s.reportEmail)}" autocomplete="email"></label><div class="err" role="alert"></div><button class="btn gold">Save</button></form>`; }],
  log: ['Change history', () => `<div class="card"><div class="list">${S.log ? S.log.map(l => `<div><b>${esc(l.action)}</b> · ${esc(l.person)}<div class="mute">${esc(l.timestamp.slice(0, 16))}${l.details ? ' · ' + esc(l.details) : ''}</div></div>`).join('') || '<div class="empty">No changes yet.</div>' : '<div class="empty">Loading…</div>'}</div></div>`]
};
const KINDS = {
  made: { tab: 'We make it', title: 'Tea, coffee and food we make', add: '+ Add tea, coffee or food', cats: ['Tea/Coffee', 'Snacks'], unit: 'cup', help: 'Made fresh and sold, such as tea, black tea or lemon tea. It has no stock count.' },
  ready: { tab: 'We buy and sell', title: 'Stock we sell', add: '+ Add stock item', cats: ['Sutta', 'Biscuits', 'Snacks', 'Cold Drinks', 'Other'], unit: 'packet', help: 'Bought ready-made and sold, such as sutta or biscuits. Its stock is counted.' },
  used: { tab: 'We use it', title: 'Supplies we use', add: '+ Add supply', cats: ['Raw Material', 'Cups'], unit: 'L', help: 'Used to make tea and coffee, such as milk, sugar or cups. Its stock is counted, but it is not sold.' }
};
const kindOf = i => (!i.track ? 'made' : i.price > 0 ? 'ready' : 'used');
function itemSheet(id, kind) {
  const i = id ? item(id) : { name: '', hi: '', cat: '', unit: '', pack: 1, price: '', cost: '', min: '', active: true, recipe: [] };
  const now = kind || kindOf(i), k = KINDS[now], made = now === 'made', cats = k.cats.includes(i.cat) || !id || kindOf(i) !== now ? k.cats : [i.cat, ...k.cats];
  const ing = items().filter(x => x.id !== id && x.active && kindOf(x) === 'used'), rec = Object.fromEntries((i.recipe || []).map(r => [r.id, r.qty]));
  const num = (n, l, v, ph) => `<label>${l}<input name="${n}" type="number" inputmode="decimal" step="any" min="0" value="${v || ''}" placeholder="${ph || ''}"></label>`;
  const typed = $('#sheet form[data-f=item]') ? Object.fromEntries([...$('#sheet form').elements].filter(x => x.name).map(x => [x.name, x.value])) : null;
  openSheet(() => head(id ? i.name : k.add.slice(2)) + seg('kind', Object.keys(KINDS).map(x => [x, KINDS[x].tab]), now) + `<p class="mute">${k.help}</p>
    <form data-f="item" data-id="${esc(id)}" data-kind="${now}" style="display:grid;gap:12px" novalidate>
    <div class="two"><label>Name<input name="name" value="${esc(i.name)}" maxlength="40" autocomplete="off" placeholder="${made ? 'e.g. Lemon tea' : now === 'ready' ? 'e.g. Goodday' : 'e.g. Milk'}"></label><label>Hindi name<input name="hi" value="${esc(i.hi)}" maxlength="40" autocomplete="off"></label></div>
    <div class="two"><label>Category<select name="cat">${cats.map(c => `<option ${c === i.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label>Unit<input name="unit" value="${esc(i.unit)}" maxlength="12" placeholder="${k.unit}" autocapitalize="none"></label></div>
    ${now === 'used' ? num('cost', 'Buy price per unit (₹)', i.cost) : `<div class="two">${num('price', 'Sell price (₹)', i.price)}${num('cost', made ? 'Cost to make one (₹)' : 'Buy price per unit (₹)', i.cost, made ? 'if no recipe' : '')}</div>`}
    ${made ? '' : `<div class="two">${num('pack', 'Units in a pack', i.pack)}${num('min', 'Alert when stock is', i.min)}</div>`}
    ${made ? (ing.length ? `<details ${Object.keys(rec).length ? 'open' : ''}><summary style="font-weight:700;padding:8px 0">Recipe (optional): what one ${esc(i.name || 'cup')} uses</summary><p class="mute" style="margin-bottom:8px">Each sale then reduces your milk, sugar and cups. Leave it empty if you don't want this.</p><div style="display:grid;gap:8px">${ing.map(x => `<label class="row" style="display:flex">${esc(x.name)} (${esc(x.unit)})<input style="width:110px;flex:none" type="number" inputmode="decimal" step="any" min="0" data-r="${esc(x.id)}" value="${rec[x.id] || ''}"></label>`).join('')}</div></details>` : '<p class="mute">Tip: add milk, sugar and cups under "We use it" first if you want each sale to reduce them.</p>') : ''}
    ${id ? `<label class="check"><input type="checkbox" name="active" ${i.active ? 'checked' : ''}>In use (untick to hide it for a while)</label>` : ''}<div class="err" role="alert"></div><button class="btn gold">Save</button>
    ${id ? `<button type="button" class="btn soft" style="color:var(--bad)" data-a="delitem" data-v="${esc(id)}">Delete ${esc(i.name)}</button>` : ''}</form>`);
  if (typed) ['name', 'hi', 'unit', 'price', 'cost', 'pack', 'min'].forEach(n => { const el = $(`#sheet [name=${n}]`); if (el && typed[n]) el.value = typed[n]; });
}
function personSheet(id) {
  const u = id ? S.boot.users.find(x => x.id === id) : { name: '', role: 'worker', active: true };
  openSheet(() => head(id ? u.name : 'Add person') + `<form data-f="person" data-id="${esc(id)}" style="display:grid;gap:12px" novalidate><label>Name<input name="name" value="${esc(u.name)}" maxlength="30" autocomplete="off"></label>
    <label>Role<select name="role"><option value="worker" ${u.role === 'worker' ? 'selected' : ''}>Worker: records entries only</option><option value="owner" ${u.role === 'owner' ? 'selected' : ''}>Owner: sees and changes everything</option></select></label>
    <label>${id ? 'New PIN (leave empty to keep)' : 'PIN'}<input name="pin" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"><span class="mute" style="font-weight:400">This is all they need to log in. Worker 4 to 8 digits, owner 6 to 8. Everyone needs a different PIN.</span></label>
    ${id ? `<label class="check"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}>Can log in</label>` : ''}<div class="err" role="alert"></div><button class="btn gold">Save</button></form>`);
}
async function ownerSave(f, action, data, done = 'Saved') { // needs internet, so the owner knows it is really saved
  const btn = f.querySelector('.btn'), err = f.querySelector('.err');
  btn.disabled = true; err.textContent = '';
  try { useBoot(await call(action, data)); order = []; repCache.clear(); closeSheet(); render(); toast(done); } catch (e) { btn.disabled = false; err.textContent = e.message; const d = f.querySelector('[data-a=delitem]'); if (d) { d.disabled = false; delete d.dataset.sure; d.textContent = 'Delete'; } }
}

/* ---------- Reports ---------- */
const repCache = new Map();
function range() {
  const t = day(), m = S.rep.mode;
  if (m === 'day') { const d = S.rep.date || t; return { from: d, to: d, pf: addDays(d, -7), pt: addDays(d, -7), vs: 'same day last week' }; }
  if (m === 'week') return { from: addDays(t, -6), to: t, pf: addDays(t, -13), pt: addDays(t, -7), vs: 'the 7 days before' };
  if (m === 'month') {
    const from = t.slice(0, 8) + '01', pf = addDays(from, -1).slice(0, 8) + '01', end = addDays(from, -1), same = addDays(pf, Number(t.slice(8)) - 1);
    return { from, to: t, pf, pt: same < end ? same : end, vs: 'the same days last month' };
  }
  const from = S.rep.from || addDays(t, -29), to = S.rep.to || t, n = Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
  return { from, to, pf: addDays(from, -n), pt: addDays(from, -1), vs: `the ${n} days before` };
}
async function loadReport() {
  const r = range(), t = day(), from = [r.pf, addDays(t, -7)].sort()[0], key = from + r.to;
  if (repCache.has(key)) return;
  S.rep.err = '';
  try { repCache.set(key, await call('report', { from, to: r.to > t ? r.to : t })); } catch (e) { S.rep.err = e.message; }
  if (S.tab === 'reports') render();
}
function sum(days, from, to) {
  const o = { s: 0, o: 0, cash: 0, upi: 0, c: 0, buy: 0, run: 0, waste: 0, lost: 0, p: 0, items: {}, hours: {}, cats: {}, buys: {}, u: {}, days: [], heat: {} };
  const fixed = Number(S.boot.settings.monthlyFixed) || 0;
  Object.keys(days).filter(d => d >= from && d <= to).sort().forEach(d => {
    const x = days[d], [y, m] = d.split('-').map(Number), wd = new Date(d + 'T00:00:00Z').getUTCDay();
    ['s', 'o', 'cash', 'upi', 'c', 'buy', 'run', 'waste', 'lost'].forEach(k => { o[k] = n2(o[k] + x[k]); });
    const p = x.s - x.c - x.waste - x.lost - x.run + (fixed ? (x.cats.Rent || 0) + (x.cats.Salary || 0) : 0) - fixed / new Date(Date.UTC(y, m, 0)).getUTCDate();
    o.p = n2(o.p + p); o.days.push({ d, s: x.s, p: n2(p), o: x.o });
    Object.entries(x.items).forEach(([k, v]) => { const i = o.items[k] = o.items[k] || { n: v.n, q: 0, a: 0, c: 0 }; i.q = n3(i.q + v.q); i.a = n2(i.a + v.a); i.c = n2(i.c + v.c); });
    Object.entries(x.hours).forEach(([h, v]) => { const a = o.hours[h] = o.hours[h] || [0, 0]; a[0] += v[0]; a[1] = n2(a[1] + v[1]); o.heat[wd + '-' + h] = (o.heat[wd + '-' + h] || 0) + v[1]; });
    Object.entries(x.cats).forEach(([k, v]) => { o.cats[k] = n2((o.cats[k] || 0) + v); });
    Object.entries(x.buys).forEach(([k, v]) => { const b = o.buys[k] = o.buys[k] || { n: v.n, q: 0, a: 0 }; b.q = n3(b.q + v.q); b.a = n2(b.a + v.a); });
    Object.entries(x.u).forEach(([k, v]) => { o.u[k] = n3((o.u[k] || 0) + v); });
  });
  return o;
}
const change = (a, b, good = 1) => { if (!b) return ''; const p = Math.round((a - b) / Math.abs(b) * 100); return `<span class="${p * good >= 0 ? 'ok' : 'bad'}">${p > 0 ? '▲' : p < 0 ? '▼' : ''} ${Math.abs(p)}%</span>`; };
function bars(list, sel, act) { // list: [label, value]
  const max = Math.max(1, ...list.map(x => x[1])), step = Math.ceil(list.length / 8);
  return `<div class="bars">${list.map((x, n) => `<button class="${x[1] === max ? 'peak' : ''} ${n === sel ? 'sel' : ''}" data-a="${act}" data-v="${n}" aria-label="${esc(x[2] || x[0])}: ${rs0(x[1])}"><i style="height:${Math.max(0, x[1] / max * 100)}%"></i><em>${n % step ? '' : esc(x[0])}</em></button>`).join('')}</div>`;
}
const hbars = list => { const max = Math.max(1, ...list.map(x => x[1])); return `<div class="list">${list.map(x => `<div><div class="row"><span class="grow">${esc(x[0])}</span><b class="num">${x[2]}</b></div><div class="hbar"><i style="width:${Math.max(0, x[1] / max * 100)}%"></i></div>${x[3] ? `<div class="mute num" style="margin-top:4px">${x[3]}</div>` : ''}</div>`).join('')}</div>`; };
function reportsPage() {
  const m = S.rep.mode, r = range(), t = day();
  const top = seg('rmode', [['day', 'Day'], ['week', '7 days'], ['month', 'Month'], ['custom', 'Dates']], m) +
    (m === 'day' ? `<label>Date<input type="date" value="${r.from}" max="${t}" data-c="rdate"></label>` : m === 'custom' ? `<div class="two"><label>From<input type="date" value="${r.from}" max="${r.to}" data-c="rfrom"></label><label>To<input type="date" value="${r.to}" min="${r.from}" max="${t}" data-c="rto"></label></div>` : '');
  const data = repCache.get([r.pf, addDays(t, -7)].sort()[0] + r.to);
  if (!data) { if (!S.rep.err) loadReport(); return top + `<div class="empty">${S.rep.err ? `${esc(S.rep.err)}<br><br><button class="small" style="background:#fff" data-a="retry">Try again</button>` : 'Adding up your numbers…'}</div>`; }
  const a = sum(data.days, r.from, r.to), b = sum(data.days, r.pf, r.pt), wk = sum(data.days, addDays(t, -7), addDays(t, -1));
  const by = S.rep.by, val = i => (by === 'q' ? i.q : by === 'a' ? i.a : n2(i.a - i.c));
  const best = Object.entries(a.items).map(([id, i]) => ({ id, ...i })).sort((x, y) => val(y) - val(x));
  const hs = Object.keys(a.hours).map(Number), h0 = Math.min(...hs), h1 = Math.max(...hs), hrs = hs.length ? [...Array(h1 - h0 + 1)].map((_, k) => h0 + k) : [];
  const hourList = hrs.map(h => [hour(h), (a.hours[h] || [0, 0])[1]]), peak = hourList.reduce((x, y, n) => (y[1] > (hourList[x] || [0, 0])[1] ? n : x), 0);
  const hsel = S.rep.h < hrs.length && S.rep.h >= 0 ? S.rep.h : peak, dsel = S.rep.d < a.days.length && S.rep.d >= 0 ? S.rep.d : a.days.length - 1;
  const cats = Object.entries(a.cats).map(([k, v]) => [k, v, rs0(v), b.cats[k] ? `Before: ${rs0(b.cats[k])}` : '']).sort((x, y) => y[1] - x[1]);
  const buys = Object.entries(a.buys).map(([k, v]) => { const u = v.a / v.q, o = b.buys[k] && b.buys[k].a / b.buys[k].q; return [v.n, v.a, rs0(v.a), `${v.q} at ${rs(u)} each${o ? ` · before ${rs(o)}` : ''}`]; }).sort((x, y) => y[1] - x[1]);
  const runOut = items().filter(i => i.active && i.track && wk.u[i.id] > 0).map(i => { const use = wk.u[i.id] / 7; return { i, use, d: Math.max(0, left(i.id)) / use }; }).sort((x, y) => x.d - y.d).slice(0, 8);
  const worth = items().filter(i => i.track).reduce((s, i) => s + Math.max(0, left(i.id)) * i.cost, 0);
  const none = m === 'month' || m === 'custom' ? items().filter(i => i.active && i.price > 0 && !a.items[i.id]) : [];
  const moves = m === 'day' ? [] : [...new Set([...Object.keys(a.items), ...Object.keys(b.items)])].map(k => ({ n: (a.items[k] || b.items[k]).n, now: (a.items[k] || { q: 0 }).q, was: (b.items[k] || { q: 0 }).q })).filter(x => x.was && x.now !== x.was).sort((x, y) => Math.abs(y.now - y.was) - Math.abs(x.now - x.was)).slice(0, 6);
  const goal = Number(S.boot.settings.monthlyTarget) || 0, closes = data.closings.filter(c => c.date >= r.from && c.date <= r.to), limit = Number(S.boot.settings.cashLimit) || 50;
  const open = a.days.filter(x => x.d < t && x.o && !data.closings.some(c => c.date === x.d));
  const heatMax = Math.max(1, ...Object.values(a.heat)), wds = [1, 2, 3, 4, 5, 6, 0], wn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const card = (h, body, extra = '') => `<div class="card"><div class="row"><h2>${h}</h2>${extra}</div>${body}</div>`;
  return top + `<div class="hero"><span class="mute">Sales, ${r.from === r.to ? nice(r.from) : nice(r.from) + ' to ' + nice(r.to)}${r.to === t ? ' (so far)' : ''}</span><b class="num">${rs0(a.s)}</b>${b.s ? `<span class="mute num">${a.s >= b.s ? '▲' : '▼'} ${Math.abs(Math.round((a.s - b.s) / b.s * 100))}% against ${r.vs} (${rs0(b.s)})</span>` : `<span class="mute">No sales to compare with ${r.vs}</span>`}
    <div class="split num"><span><small>Cash</small>${rs0(a.cash)}</span><span><small>UPI</small>${rs0(a.upi)}</span><span><small>Orders</small>${a.o}${a.o ? ` · ${rs0(a.s / a.o)} each` : ''}</span></div></div>
    ${goal && m === 'month' ? card('Monthly target', `<div class="hbar" style="margin:0"><i style="width:${Math.min(100, a.s / goal * 100)}%"></i></div><div class="mute num">${rs0(a.s)} of ${rs0(goal)} (${Math.round(a.s / goal * 100)}%)</div>`) : ''}
    ${open.length ? `<div class="warn"><b>Not closed:</b> ${open.length > 5 ? open.length + ' days, latest ' + nice(open[open.length - 1].d) : open.map(x => nice(x.d)).join(', ')}</div>` : ''}
    <div class="kpis num"><div class="kpi"><span class="mute">Estimated profit</span><b class="${a.p < 0 ? 'bad' : ''}">${rs0(a.p)}</b>${change(a.p, b.p)}</div><div class="kpi"><span class="mute">Cost of items sold</span><b>${rs0(a.c)}</b>${change(a.c, b.c, -1)}</div>
    <div class="kpi"><span class="mute">Stock bought</span><b>${rs0(a.buy)}</b>${change(a.buy, b.buy, -1)}</div><div class="kpi"><span class="mute">Other costs</span><b>${rs0(a.run)}</b>${change(a.run, b.run, -1)}</div></div>
    ${m !== 'day' && a.days.length > 1 ? card('Sales by day', bars(a.days.map(x => [String(Number(x.d.slice(8))), x.s, nice(x.d)]), dsel, 'rd') + `<div class="mute num">${wn[new Date(a.days[dsel].d + 'T00:00:00Z').getUTCDay()]} ${nice(a.days[dsel].d)}: ${rs0(a.days[dsel].s)} sales, ${rs0(a.days[dsel].p)} profit</div>`) : ''}
    ${card('Best sellers', best.length ? seg('rby', [['q', 'Quantity'], ['a', 'Sales'], ['p', 'Profit']], by) + hbars(best.slice(0, 10).map(i => [i.n, val(i), by === 'q' ? inr.format(i.q) : rs0(val(i)), by === 'p' && i.a ? Math.round((i.a - i.c) / i.a * 100) + '% of its price' : ''])) : '<div class="empty">No sales yet.</div>')}
    ${card('Peak hours', hrs.length ? bars(hourList, hsel, 'rh') + `<div class="mute num">${hsel === peak ? 'Busiest: ' : ''}${hour(hrs[hsel])} to ${hour((hrs[hsel] + 1) % 24)}: ${rs0(hourList[hsel][1])}, ${(a.hours[hrs[hsel]] || [0])[0]} orders</div>` : '<div class="empty">No sales yet.</div>')}
    ${m !== 'day' && hrs.length ? card('Busy days and hours', `<div class="heat" style="grid-template-columns:30px repeat(${hrs.length},1fr)"><span></span>${hrs.map((h, n) => `<span>${n % Math.ceil(hrs.length / 7) ? '' : h % 12 || 12}</span>`).join('')}${wds.map(w => `<span>${wn[w]}</span>` + hrs.map(h => { const v = a.heat[w + '-' + h] || 0; return `<i ${v ? `style="background:color-mix(in srgb,#12372A ${Math.round(12 + 88 * v / heatMax)}%,#EFF3EC)"` : ''} title="${wn[w]} ${hour(h)}: ${rs0(v)}"></i>`; }).join('')).join('')}</div><div class="mute">Darker means more sales. Hours run from ${hour(h0)} to ${hour(h1)}.</div>`) : ''}
    ${moves.length ? card('Rising and falling', `<div class="list">${moves.map(x => `<div class="row"><span class="grow">${esc(x.n)}</span><span class="mute num">${inr.format(x.was)} → ${inr.format(x.now)}</span>${change(x.now, x.was)}</div>`).join('')}</div>`) : ''}
    ${none.length ? card('No sales in this period', `<p>${none.map(i => esc(i.name)).join(', ')}</p>`) : ''}
    ${cats.length ? card('Other costs', hbars(cats)) : ''}${buys.length ? card('Stock bought', hbars(buys)) : ''}
    ${runOut.length ? card('Days of stock left', `<div class="list">${runOut.map(x => `<div class="row"><span class="grow">${esc(x.i.name)}<span class="mute num" style="display:block">Uses ${inr.format(n2(x.use))} ${esc(x.i.unit)} a day · buy ${inr.format(Math.max(0, Math.ceil((x.use * 7 - left(x.i.id)) / x.i.pack) * x.i.pack))} for a week</span></span><b class="num ${x.d < 2 ? 'bad' : ''}">${x.d < 10 ? n2(Math.round(x.d * 10) / 10) : Math.round(x.d)} days</b></div>`).join('')}</div>`) : ''}
    ${card('Stock value and losses', `<div class="list num"><div class="row"><span>Stock now, at buy price</span><b>${rs0(worth)}</b></div><div class="row"><span>Wasted or used by staff</span><b>${rs0(a.waste)}</b></div><div class="row"><span>Missing when counted</span><b class="${a.lost > 0 ? 'bad' : ''}">${rs0(a.lost)}</b></div></div>`)}
    ${closes.length ? card('Daily closings', `<div class="list">${closes.slice().reverse().map(c => `<div class="row"><div class="grow">${nice(c.date)} · ${esc(c.updatedBy)}<div class="mute num">Given to owner ${rs0(c.handed)}</div></div><div style="text-align:right" class="num"><b class="${Math.abs(c.difference) > limit ? 'bad' : 'ok'}">Cash ${rs(c.difference)}</b><div class="${Math.abs(c.upiDifference) > limit ? 'bad' : 'mute'}">UPI ${rs(c.upiDifference)}</div></div></div>`).join('')}</div>`) : ''}
    <button class="btn soft" style="background:#fff" data-a="csv">Download for Excel</button><p class="mute">Profit is an estimate: sales minus the cost of items sold, waste, other costs and a daily share of rent and salaries. It depends on correct buy prices and recipes.</p>`;
}
function csv() {
  const r = range(), a = sum(repCache.get([r.pf, addDays(day(), -7)].sort()[0] + r.to).days, r.from, r.to);
  const q = v => { let s = String(v); if (/^[=+@\t\r]/.test(s) || (/^-/.test(s) && isNaN(s))) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const rows = [['Date', 'Orders', 'Sales', 'Estimated profit'], ...a.days.map(x => [x.d, x.o, x.s, x.p]), [], ['Item', 'Quantity', 'Sales', 'Cost', 'Profit'], ...Object.values(a.items).map(i => [i.n, i.q, i.a, i.c, n2(i.a - i.c)]), [], ['Hour', 'Orders', 'Sales'], ...Object.entries(a.hours).map(([h, v]) => [h + ':00', v[0], v[1]]), [], ['Cost', 'Amount'], ...Object.entries(a.cats), [], ['Stock bought', 'Quantity', 'Amount'], ...Object.values(a.buys).map(b => [b.n, b.q, b.a])];
  const l = document.createElement('a');
  l.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(x => x.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
  l.download = `chaio_${r.from}_to_${r.to}.csv`; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000);
}

/* ---------- Drawing ---------- */
const ICON = {
  sale: '<path d="M6 5h12l-2 14H8z M7 10h10"/>', expense: '<path d="M7 5h10M7 9h10M7 5h3a4 4 0 0 1 0 8H7l7 7"/>', stock: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8"/>',
  reports: '<path d="M5 20V11M12 20V4M19 20v-6"/>', more: '<path d="M4 7h16M4 12h16M4 17h16"/>'
};
function render() {
  const app = $('#app');
  if (!loggedIn()) { app.innerHTML = gate(); return; }
  const tabs = [['sale', 'Sale'], ['expense', 'Expense'], ['stock', 'Stock'], ...(owner() ? [['reports', 'Reports']] : []), ['more', 'More']];
  const page = { sale: salePage, expense: expensePage, stock: stockPage, reports: reportsPage, more: morePage }[S.tab];
  const selling = S.tab === 'sale' && cartIds().length;
  app.innerHTML = `<header class="top"><div class="grow"><h1>${T(tabs.find(t => t[0] === S.tab)[1])}</h1><div class="who">${esc(S.boot.user.name)}</div></div><button class="pill" data-a="lang">${S.lang === 'hi' ? 'EN' : 'हिं'}</button><button id="sync" class="pill" data-a="sync"></button></header>
    <main class="page ${selling ? 'selling' : ''}">${page()}</main><div id="cart">${S.tab === 'sale' ? cartBar() : ''}</div>
    <nav class="nav">${tabs.map(([k, l]) => `<button data-a="tab" data-v="${k}" class="${k === S.tab ? 'on' : ''}" ${k === S.tab ? 'aria-current="page"' : ''}><span><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg></span>${T(l)}</button>`).join('')}</nav>`;
  status();
}
const keep = fn => { const y = scrollY; fn(); scrollTo(0, y); };

/* ---------- Taps, typing and forms ---------- */
const act = {
  close: closeSheet, login, csv, lang() { S.lang = S.lang === 'hi' ? 'en' : 'hi'; store.set('lang', S.lang); render(); },
  key(v) { const g = S.gate; g.pin = v === 'del' ? g.pin.slice(0, -1) : (g.pin + v).slice(0, 8); g.err = ''; render(); },
  tab(v) { S.tab = v; S.sub = ''; if (v === 'reports') S.rep.err = ''; render(); scrollTo(0, 0); },
  cat(v) { S.cat = v; keep(render); }, plus(v) { setQty(v, (S.cart[v] || 0) + 1); }, minus(v) { setQty(v, (S.cart[v] || 0) - 1); },
  cart() { openSheet(cartSheet); }, cq(v, k) { setQty(v, (S.cart[v] || 0) + Number(k)); if (cartIds().length) drawSheet(); else closeSheet(); },
  empty() { S.cart = {}; closeSheet(); render(); }, pay, undo(v, k) { $('#toast').hidden = true; undo(v, k); },
  emode(v) { S.exp.mode = v; render(); }, ecat(v, k, el) { S.exp.cat = v; el.parentNode.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === el)); },
  epaid(v, k, el) { S.exp.paid = v; el.parentNode.querySelectorAll('button').forEach(c => c.classList.toggle('on', c === el)); }, packs(v) { $('[name=qty]').value = v; },
  stock(v) { stockSheet(v); }, smode(v) { stockSheet($('#sheet form').dataset.id, v); },
  sub(v) { S.sub = v; if (v === 'log') { S.log = null; load('log', r => { S.log = r.log; }); } if (v === 'entries') S.entDate = ''; render(); scrollTo(0, 0); },
  item(v) { itemSheet(v); }, additem(v) { closeSheet(); itemSheet('', v); }, kind(v) { itemSheet($('#sheet form').dataset.id, v); },
  delitem(v, k, el) { sure(el, () => ownerSave(el.form, 'deleteItem', { id: v }, 'Deleted')); }, person: personSheet, clearfail() { S.failed = []; store.set('failed', []); render(); },
  cancel(v, k) { openSheet(() => head('Cancel this entry?', 'It stays in the Sheet, marked as cancelled.') + `<form data-f="cancel" data-id="${esc(v)}" data-k="${esc(k)}" style="display:grid;gap:12px"><label>Reason<input name="reason" maxlength="100" required autocomplete="off"></label><button class="btn red">Cancel entry</button></form>`); },
  async invite(v, k, el) {
    el.disabled = true;
    try {
      const { code } = await call('invite'), link = location.origin + location.pathname + '#join=' + code;
      openSheet(() => head('Approve a new phone') + `<p>Open this link on the new phone. It works once, for 24 hours.</p><p style="overflow-wrap:anywhere" class="note">${esc(link)}</p><p>Or open the app there and type:</p><b style="font-size:1.5rem;letter-spacing:.06em">${esc(code.match(/.{4}/g).join(' '))}</b><button class="btn gold" data-a="share" data-v="${esc(link)}">Share link</button>`);
    } catch (e) { toast(e.message, true); }
    el.disabled = false;
  },
  async share(v) { try { if (navigator.share) await navigator.share({ title: 'Chaio Tracker', url: v }); else { await navigator.clipboard.writeText(v); toast('Link copied'); } } catch (e) { /* closed by the user */ } },
  device(v, k, el) { sure(el, () => ownerCall('setDevice', { id: v, active: !!k })); },
  reopen(v, k, el) { sure(el, async () => { try { await call('reopen', { id: v }); S.boot.closed = false; render(); refresh(); } catch (e) { toast(e.message, true); } }); },
  rmode(v) { S.rep = { ...S.rep, mode: v, h: -1, d: -1, err: '' }; render(); }, rby(v) { S.rep.by = v; keep(render); }, rh(v) { S.rep.h = Number(v); keep(render); }, rd(v) { S.rep.d = Number(v); keep(render); },
  retry() { S.rep.err = ''; render(); },
  sync() { if (S.out.length) toast(`${S.out.length} ${T('waiting')}`); repCache.clear(); send(); refresh(); },
  logout() { endSession(); checkPhone(); }
};
function sure(el, fn) { if (el.dataset.sure) { el.disabled = true; fn(); } else { el.dataset.sure = '1'; el.textContent = T('Tap again to confirm'); } }
async function ownerCall(action, data) { try { useBoot(await call(action, data)); if (loggedIn()) render(); } catch (e) { toast(e.message, true); render(); } }
async function load(action, use, data) { try { use(await call(action, data)); } catch (e) { toast(e.message, true); } if (S.tab === 'more') render(); }

document.addEventListener('click', e => {
  if (e.target.id === 'sheet') { closeSheet(); return; }
  const el = e.target.closest('[data-a]');
  if (el && !el.disabled) act[el.dataset.a](el.dataset.v, el.dataset.k, el);
});
document.addEventListener('change', e => {
  const c = e.target.dataset.c, v = e.target.value;
  if (c === 'cq') { setQty(e.target.dataset.v, Number(v) || 0); if (cartIds().length) drawSheet(); else closeSheet(); }
  if (c === 'eitem') { S.exp.item = v; const f = e.target.form, a = f.amount.value, q = f.qty.value, n = f.note.value; render(); const g = $('[data-f=expense]'); g.amount.value = a; g.qty.value = q; g.note.value = n; }
  if (c === 'entdate' && v) { S.entDate = v; S.entList = null; render(); if (v !== day()) load('entries', r => { S.entList = r.entries; }, { date: v }); }
  if (c === 'rdate' && v) { S.rep.date = v; S.rep.err = ''; render(); }
  if (c === 'rfrom' && v) { S.rep.from = v; S.rep.err = ''; render(); }
  if (c === 'rto' && v) { S.rep.to = v; S.rep.err = ''; render(); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, id = f.dataset.id;
  const v = k => (f[k] ? f[k].value.trim() : '');
  ({
    join: () => { const b = f.querySelector('.btn'); b.disabled = true; join({ code: v('code'), phone: v('phone') || 'Phone' }); },
    first: () => {
      if (v('pin') !== v('pin2')) { S.gate.err = 'The two PINs are different.'; $('.err').textContent = S.gate.err; return; }
      f.querySelector('.btn').disabled = true; join({ code: S.gate.code, phone: S.gate.phone, name: v('name'), pin: v('pin') });
    },
    expense: () => saveExpense(f), stock: () => saveStock(f), close: () => closeDay(f),
    cancel: () => { const past = S.entList && S.entList.find(x => x.id === id); if (past) past.off = true; closeSheet(); undo(id, f.dataset.k, v('reason')); },
    item: () => { if (f.dataset.kind !== 'used' && !(Number(v('price')) > 0)) { f.querySelector('.err').textContent = 'Enter the sell price'; return; } ownerSave(f, 'saveItem', { item: { id, name: v('name'), hi: v('hi'), cat: v('cat'), unit: v('unit') || (f.dataset.kind === 'made' ? 'cup' : ''), pack: v('pack') || 1, cost: v('cost'), price: v('price'), min: v('min'), track: f.dataset.kind !== 'made', active: f.active ? f.active.checked : true,
      recipe: [...f.querySelectorAll('[data-r]')].filter(x => Number(x.value) > 0).map(x => ({ id: x.dataset.r, qty: Number(x.value) })) } }); },
    person: () => ownerSave(f, 'saveUser', { user: { id, name: v('name'), role: v('role'), pin: v('pin'), active: f.active ? f.active.checked : true } }),
    settings: () => ownerSave(f, 'saveSettings', { settings: Object.fromEntries(['monthlyFixed', 'monthlyTarget', 'cashLimit', 'openingCash', 'reportEmail'].map(k => [k, v(k)])) })
  })[f.dataset.f]();
});

/* ---------- Start ---------- */
const code = /^#join=([A-Za-z0-9]+)/.exec(location.hash);
if (code) { S.gate.code = code[1]; history.replaceState(null, '', location.pathname); }
if (S.ses && S.ses.exp <= Date.now()) { S.ses = null; store.del('ses'); store.del('boot'); S.boot = null; }
render();
if (S.boot) S.out.forEach(e => applyStock(e));
if (loggedIn()) refresh(); else checkPhone();
send();
addEventListener('online', () => { send(); refresh(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (S.boot && !loggedIn()) endSession(); send(); refresh(); } });
setInterval(() => { if (S.boot && !loggedIn()) endSession(); send(); }, 30000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
