/**
 * Chaio Tracker backend (version 3).
 * Run setup() once from the Apps Script editor. It prepares the Sheet and prints
 * a one-time owner code in the Execution log. No PIN or password lives in this file.
 */
const SS = SpreadsheetApp.getActiveSpreadsheet();
const TZ = 'Asia/Kolkata';
const VERSION = 3;
const DAY_MS = 86400000;
const UNDO_MS = 5.5 * 60000;
const MAX_PIN_FAILS = 5;

const TABS = {
  Config: ['id', 'name', 'category', 'unit', 'packSize', 'costPrice', 'sellPrice', 'minThreshold', 'active', 'nameHi', 'track'],
  Recipes: ['itemId', 'ingredientId', 'qty'],
  Sales: ['id', 'orderId', 'timestamp', 'date', 'itemId', 'itemName', 'qty', 'price', 'amount', 'cost', 'paidBy', 'uses', 'userId', 'updatedBy', 'status', 'savedAt'],
  Expenses: ['id', 'timestamp', 'date', 'category', 'description', 'amount', 'paidBy', 'updatedBy', 'type', 'itemId', 'qty', 'userId', 'status', 'savedAt'],
  Stock: ['id', 'timestamp', 'date', 'itemId', 'itemName', 'category', 'action', 'qty', 'unit', 'updatedBy', 'note', 'link', 'userId', 'status', 'savedAt'],
  Closings: ['id', 'timestamp', 'date', 'opening', 'cashSales', 'cashOut', 'handed', 'expected', 'counted', 'difference', 'upiSales', 'upiReceived', 'upiDifference', 'updatedBy', 'status'],
  Users: ['id', 'name', 'role', 'salt', 'pinHash', 'ver', 'active'],
  Devices: ['id', 'name', 'tokenHash', 'approvedBy', 'createdAt', 'active'],
  Balances: ['itemId', 'qty'],
  DaySummary: ['date', 'sales', 'orders', 'spend', 'data'],
  ChangeLog: ['timestamp', 'person', 'action', 'entry', 'details'],
  Settings: ['key', 'value']
};
const NUMERIC = ['packSize', 'costPrice', 'sellPrice', 'minThreshold', 'qty', 'price', 'amount', 'cost', 'opening', 'cashSales', 'cashOut',
  'handed', 'expected', 'counted', 'difference', 'upiSales', 'upiReceived', 'upiDifference', 'ver', 'sales', 'orders', 'spend'];
const SETTING_KEYS = ['openingCash', 'cashLimit', 'monthlyTarget', 'monthlyFixed', 'reportEmail'];

/* ---------- One-time setup, run from the editor ---------- */

function setup() {
  Object.keys(TABS).forEach(name => {
    let sheet = SS.getSheetByName(name);
    if (!sheet) sheet = SS.insertSheet(name);
    const width = sheet.getLastColumn();
    const have = width ? sheet.getRange(1, 1, 1, width).getValues()[0].map(String) : [];
    const missing = TABS[name].filter(h => have.indexOf(h) === -1);
    if (missing.length) {
      const short = width + missing.length - sheet.getMaxColumns();
      if (short > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), short);
      sheet.getRange(1, width + 1, 1, missing.length).setValues([missing]);
    }
    // Keep text as text, so Sheets does not turn dates and ids into something else
    have.concat(missing).forEach((h, i) => {
      if (TABS[name].indexOf(h) !== -1 && NUMERIC.indexOf(h) === -1) {
        sheet.getRange(1, i + 1, sheet.getMaxRows(), 1).setNumberFormat('@');
      }
    });
    sheet.setFrozenRows(1);
  });
  secret_();
  clearMeta_();
  rebuildBalances_();
  newOwnerCode();
  try {
    dailyJob();
  } catch (err) {
    console.log('The app is ready to use. Only the 8 am job (weekly and monthly emails, backups) is off, because its permission was not ticked. To turn it on later, run dailyJob and tick every box.');
  }
}

/** Turns on the 8 am job. Safe to run more than once. */
function dailyJob() {
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'morningJob')) {
    ScriptApp.newTrigger('morningJob').timeBased().everyDays(1).atHour(8).inTimezone(TZ).create();
  }
  console.log('The 8 am job is on.');
}

/** Run this if every owner has lost their phone or PIN. */
function newOwnerCode() {
  console.log('OWNER CODE (works once, for 24 hours): ' + makeInvite_('owner'));
}

/* ---------- Web entry points ---------- */

function doGet() {
  return json_({ ok: true, app: 'Chaio Tracker', version: VERSION });
}

function doPost(e) {
  let out;
  try {
    out = route_(JSON.parse(e.postData.contents));
    out.ok = true;
  } catch (err) {
    out = { ok: false, code: err.code || 'error', error: err.message };
  }
  out.version = VERSION;
  return json_(out);
}

function route_(d) {
  if (d.action === 'join') return locked_(() => join_(d));
  const meta = meta_();
  const dev = device_(d, meta);
  if (d.action === 'names') return { names: names_(meta) };
  if (d.action === 'login') return locked_(() => login_(d, dev, meta));
  if (d.action === 'sync') return locked_(() => sync_(d, dev, meta));

  const user = session_(d.s, dev, meta);
  if (d.action === 'boot') return boot_(user, meta);
  if (d.action === 'close') return locked_(() => close_(d, user, meta));

  if (user.role !== 'owner') fail_('denied', 'Only an owner can do this');
  switch (d.action) {
    case 'report': return report_(d);
    case 'entries': return { entries: entriesFor_(date_(d.date), null) };
    case 'log': return { log: tail_('ChangeLog', 60).reverse() };
    case 'saveItem': return locked_(() => saveItem_(d.item || {}, user));
    case 'deleteItem': return locked_(() => deleteItem_(d.id, user));
    case 'saveUser': return locked_(() => saveUser_(d.user || {}, user));
    case 'invite': return locked_(() => ({ code: makeInvite_('phone') }));
    case 'setDevice': return locked_(() => setDevice_(d, user));
    case 'saveSettings': return locked_(() => saveSettings_(d.settings || {}, user));
    case 'reopen': return locked_(() => reopen_(d, user));
  }
  fail_('error', 'Unknown action');
}

/* ---------- Phones, people and PINs ---------- */

function makeInvite_(kind) {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = hash_(Utilities.getUuid() + Utilities.getUuid() + secret_(), true);
  let code = '';
  for (let i = 0; i < 12; i++) code += abc.charAt((bytes[i] + 256) % abc.length);
  props_().setProperty('invite_' + hash_(code), JSON.stringify({ kind: kind, exp: Date.now() + DAY_MS }));
  return code;
}

function join_(d) {
  const code = String(d.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const key = 'invite_' + hash_(code);
  const raw = code && props_().getProperty(key);
  const inv = raw && JSON.parse(raw);
  if (!inv || inv.exp < Date.now()) fail_('invite', 'This code is wrong or has expired. Ask the owner for a new one.');
  let by = 'Setup';
  if (inv.kind === 'owner') {
    if (!text_(d.name, 30)) return { needOwner: true }; // the phone now asks for a name and PIN
    by = text_(d.name, 30);
    uniquePin_(d.pin, '');
    append_('Users', [newUser_(by, 'owner', d.pin)]);
  }
  props_().deleteProperty(key);
  const token = Utilities.getUuid() + Utilities.getUuid();
  append_('Devices', [{
    id: Utilities.getUuid(), name: text_(d.phone, 40) || 'Phone', tokenHash: hash_(token),
    approvedBy: by, createdAt: stamp_(Date.now()), active: 'TRUE'
  }]);
  log_(by, 'Phone approved', '', text_(d.phone, 40));
  clearMeta_();
  return { device: token, names: names_(meta_()) };
}

function newUser_(name, role, pin) {
  const salt = Utilities.getUuid();
  return { id: Utilities.getUuid(), name: name, role: role, salt: salt, pinHash: pinHash_(pin, salt, role), ver: 1, active: 'TRUE' };
}

function pinHash_(pin, salt, role) {
  const p = String(pin || '');
  const min = role === 'owner' ? 6 : 4;
  if (!/^\d+$/.test(p) || p.length < min || p.length > 8) fail_('pin', 'PIN must be ' + min + ' to 8 digits');
  return hash_(salt + p + secret_());
}

function byPin_(pin, meta) {
  const key = secret_();
  return meta.users.find(u => on_(u.active) && hash_(u.salt + String(pin || '') + key) === u.pinHash) || null;
}

function uniquePin_(pin, id) {
  const key = secret_();
  const taken = meta_().users.some(u => u.id !== id && hash_(u.salt + String(pin) + key) === u.pinHash);
  if (taken) fail_('pin', 'Someone else already uses this PIN. Choose a different one.');
}

function names_(meta) {
  return meta.users.filter(u => on_(u.active)).map(u => ({ id: u.id, name: u.name, role: u.role }));
}

function device_(d, meta) {
  const h = d.d ? hash_(String(d.d)) : '';
  const dev = h && meta.devices.find(x => x.tokenHash === h);
  if (!dev || !on_(dev.active)) fail_('device', 'This phone is not approved');
  return dev;
}

function login_(d, dev, meta) {
  const cache = CacheService.getScriptCache();
  const key = 'fails_' + dev.id;
  const fails = Number(cache.get(key)) || 0;
  if (fails >= MAX_PIN_FAILS) fail_('locked', 'Too many wrong PINs. Try again in 15 minutes.');
  const u = byPin_(d.pin, meta); // PINs are unique, so the PIN alone says who this is
  if (!u) {
    cache.put(key, String(fails + 1), 900);
    fail_('pin', 'Wrong PIN');
  }
  cache.remove(key);
  const exp = Date.now() + 14 * 3600000;
  const body = Utilities.base64EncodeWebSafe(JSON.stringify({ u: u.id, d: dev.id, v: Number(u.ver), x: exp }));
  const out = boot_(u, meta);
  out.session = body + '.' + sign_(body);
  out.exp = exp;
  return out;
}

function openToken_(t, dev, meta) {
  const p = String(t || '').split('.');
  if (p.length !== 2 || sign_(p[0]) !== p[1]) fail_('session', 'Please log in again');
  const c = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p[0])).getDataAsString());
  const u = meta.users.find(x => x.id === c.u);
  if (c.d !== dev.id || !u || !on_(u.active)) fail_('session', 'Please log in again');
  return { user: u, exp: c.x, ver: c.v };
}

function session_(t, dev, meta) {
  const s = openToken_(t, dev, meta);
  if (s.exp < Date.now() || s.ver !== Number(s.user.ver)) fail_('session', 'Please log in again');
  return s.user;
}

/* ---------- What the app shows ---------- */

function boot_(user, meta) {
  const owner = user.role === 'owner';
  const today = day_(Date.now());
  const last = lastClosing_();
  const out = {
    user: { id: user.id, name: user.name, role: user.role },
    items: meta.items.filter(i => !gone_(i)).map(i => {
      const o = {
        id: i.id, name: i.name, hi: i.nameHi, cat: i.category, unit: i.unit, pack: Number(i.packSize) || 1,
        price: Number(i.sellPrice) || 0, min: Number(i.minThreshold) || 0, active: on_(i.active), track: tracked_(i, meta)
      };
      if (owner) {
        o.cost = Number(i.costPrice) || 0;
        o.unitCost = unitCost_(i, meta);
        o.recipe = meta.recipes.filter(r => r.itemId === i.id).map(r => ({ id: r.ingredientId, qty: Number(r.qty) }));
      }
      return o;
    }).filter(o => owner || o.active),
    stock: balances_(),
    entries: entriesFor_(today, owner ? null : user.id),
    closed: !!(last && last.date === shopDay_()),
    today: today
  };
  if (owner) {
    out.users = meta.users.map(u => ({ id: u.id, name: u.name, role: u.role, active: on_(u.active) }));
    out.devices = meta.devices.map(x => ({ id: x.id, name: x.name, by: x.approvedBy, at: x.createdAt, active: on_(x.active) }));
    out.settings = meta.settings;
    out.last = last;
  }
  return out;
}

function entriesFor_(date, userId) {
  const mine = r => r.date === date && (!userId || r.userId === userId);
  const list = [];
  const orders = {};
  since_('Sales', date).filter(mine).forEach(r => {
    let o = orders[r.orderId];
    if (!o) {
      o = orders[r.orderId] = { k: 'sale', id: r.orderId, at: r.timestamp, text: [], amt: 0, paid: r.paidBy, by: r.updatedBy, uid: r.userId, off: r.status === 'void' };
      list.push(o);
    }
    o.text.push(r.itemName + ' ×' + r.qty);
    o.amt += Number(r.amount);
  });
  list.forEach(o => { o.text = o.text.join(', '); o.amt = r2_(o.amt); });
  since_('Expenses', date).filter(mine).forEach(r => list.push({
    k: 'expense', id: r.id, at: r.timestamp, text: r.category + (r.description ? ': ' + r.description : ''),
    amt: Number(r.amount), paid: r.paidBy, by: r.updatedBy, uid: r.userId, off: r.status === 'void'
  }));
  since_('Stock', date).filter(r => mine(r) && !r.link).forEach(r => list.push({
    k: 'stock', id: r.id, at: r.timestamp, text: r.itemName + (r.note ? ': ' + r.note : ''), act: r.action, qty: Number(r.qty),
    unit: r.unit, by: r.updatedBy, uid: r.userId, off: r.status === 'void'
  }));
  return list.sort((a, b) => (a.at < b.at ? 1 : -1));
}

/* ---------- Saving entries sent by phones ---------- */

function sync_(d, dev, meta) {
  const entries = (d.entries || []).slice(0, 60);
  const ctx = { meta: meta, buf: { Sales: [], Expenses: [], Stock: [] }, bal: balances_(), seen: recentIds_(), now: Date.now(), dirty: {}, late: [], prices: false };
  const results = entries.map(en => {
    try {
      const s = openToken_(en.t, dev, meta);
      const at = Number(en.at);
      if (!(at > ctx.now - 7 * DAY_MS && at < ctx.now + 10 * 60000)) fail_('time', 'The phone date or time is wrong, or the entry is over 7 days old');
      if (at > s.exp + 60000) fail_('session', 'Saved after the login had ended');
      if (en.kind === 'void') { flush_(ctx); void_(en, s.user, ctx); return { id: en.id, ok: true }; }
      if (!/^[\w-]{8,60}$/.test(String(en.id))) fail_('bad', 'Bad entry id');
      if (ctx.seen[en.id]) return { id: en.id, ok: true, repeat: true };
      const base = {
        timestamp: stamp_(at), date: day_(at), userId: s.user.id, updatedBy: s.user.name, status: 'ok', savedAt: stamp_(ctx.now)
      };
      if (en.kind === 'sale') sale_(en, base, ctx);
      else if (en.kind === 'expense') expense_(en, base, ctx);
      else if (en.kind === 'purchase') purchase_(en, base, ctx);
      else if (en.kind === 'stock') stock_(en, base, ctx, s.user);
      else fail_('bad', 'Unknown entry');
      ctx.seen[en.id] = 1;
      if (base.date !== day_(ctx.now)) { ctx.dirty[base.date] = 1; ctx.late.push([s.user.name, en.id, base.timestamp]); }
      return { id: en.id, ok: true };
    } catch (err) {
      return { id: en.id, ok: false, code: err.code || 'error', error: err.message };
    }
  });
  flush_(ctx);
  saveBalances_(ctx.bal);
  markDirty_(Object.keys(ctx.dirty));
  ctx.late.forEach(l => log_(l[0], 'Late entry', l[1], 'Made at ' + l[2] + ', received later'));
  if (ctx.prices) clearMeta_();
  return { results: results, stock: ctx.bal };
}

function sale_(en, base, ctx) {
  const paid = paid_(en.paidBy);
  const lines = en.lines || [];
  if (!lines.length || lines.length > 40) fail_('bad', 'No items in this sale');
  const rows = lines.map((l, n) => {
    const item = item_(l.i, ctx.meta);
    const qty = num_(l.q, 0.01, 1000, 'quantity');
    const price = Number(item.sellPrice) || 0;
    return Object.assign({}, base, {
      id: en.id + '-' + n, orderId: en.id, itemId: item.id, itemName: item.name, qty: qty, price: price, amount: r2_(price * qty),
      cost: r2_(unitCost_(item, ctx.meta) * qty), paidBy: paid, uses: JSON.stringify(uses_(item, qty, ctx.meta))
    });
  });
  rows.forEach(r => { move_(ctx.bal, JSON.parse(r.uses), -1); ctx.buf.Sales.push(r); });
}

function expense_(en, base, ctx) {
  ctx.buf.Expenses.push(Object.assign({}, base, {
    id: en.id, category: text_(en.category, 30) || 'Misc', description: text_(en.note, 120), amount: num_(en.amount, 0.01, 1000000, 'amount'),
    paidBy: paid_(en.paidBy), type: 'running'
  }));
}

function purchase_(en, base, ctx) {
  const item = item_(en.itemId, ctx.meta);
  const qty = num_(en.qty, 0.001, 100000, 'quantity');
  const amount = num_(en.amount, 0.01, 1000000, 'amount');
  const paid = paid_(en.paidBy);
  ctx.buf.Expenses.push(Object.assign({}, base, {
    id: en.id, category: item.name, description: text_(en.note, 120), amount: amount, paidBy: paid, type: 'purchase', itemId: item.id, qty: qty
  }));
  ctx.buf.Stock.push(stockRow_(base, item, 'IN', qty, { id: en.id + '-s', link: en.id, note: 'Purchase' }));
  move_(ctx.bal, single_(item.id, qty), 1);
  // Follow the latest price, but do not let one typing mistake change every profit figure
  const unit = r4_(amount / qty);
  const old = Number(item.costPrice) || 0;
  if (unit !== old) {
    if (!old || (unit > old * 0.6 && unit < old * 1.6)) {
      patch_('Config', 'id', item.id, { costPrice: unit });
      item.costPrice = unit;
      ctx.prices = true;
      if (old) log_(base.updatedBy, 'Buy price changed', en.id, item.name + ': ' + old + ' to ' + unit);
    } else {
      log_(base.updatedBy, 'Check buy price', en.id, item.name + ' cost ' + unit + ' each, usually ' + old + '. Price not changed.');
    }
  }
}

function stock_(en, base, ctx, user) {
  const item = item_(en.itemId, ctx.meta);
  const note = text_(en.note, 120);
  if (en.action === 'COUNT') {
    if (!tracked_(item, ctx.meta)) fail_('bad', 'This item has no stock count');
    const diff = r3_(num_(en.qty, 0, 100000, 'count') - (ctx.bal[item.id] || 0));
    ctx.buf.Stock.push(stockRow_(base, item, 'COUNT', diff, { id: en.id, note: note || 'Counted ' + en.qty }));
    move_(ctx.bal, single_(item.id, diff), 1);
    return;
  }
  const qty = num_(en.qty, 0.001, 100000, 'quantity');
  if (en.action === 'IN') {
    if (user.role !== 'owner') fail_('denied', 'Only an owner can add stock without a purchase');
    ctx.buf.Stock.push(stockRow_(base, item, 'IN', qty, { id: en.id, note: note }));
    move_(ctx.bal, single_(item.id, qty), 1);
    return;
  }
  if (en.action !== 'WASTE') fail_('bad', 'Unknown stock action');
  const uses = uses_(item, qty, ctx.meta); // a wasted chai uses its milk, tea and cup
  const ids = Object.keys(uses);
  if (!ids.length) fail_('bad', 'This item has no stock to reduce');
  ids.forEach((id, n) => {
    const ing = item_(id, ctx.meta);
    ctx.buf.Stock.push(stockRow_(base, ing, 'WASTE', uses[id], {
      id: n ? en.id + '-' + n : en.id, link: n ? en.id : '', note: (id === item.id ? '' : item.name + ' ×' + qty + ' ') + note
    }));
  });
  move_(ctx.bal, uses, -1);
}

function stockRow_(base, item, action, qty, extra) {
  return Object.assign({}, base, { itemId: item.id, itemName: item.name, category: item.category, unit: item.unit, action: action, qty: qty }, extra);
}

function void_(en, user, ctx) {
  const tab = { sale: 'Sales', expense: 'Expenses', stock: 'Stock' }[en.rk];
  if (!tab) fail_('bad', 'Unknown entry');
  const rows = findRows_(tab, tab === 'Sales' ? 'orderId' : 'id', en.ref);
  if (!rows.length) fail_('missing', 'Entry not found');
  const first = rows[0].obj;
  if (first.status === 'void') return;
  if (user.role !== 'owner') {
    if (first.userId !== user.id) fail_('denied', 'You can only undo your own entries');
    if (ctx.now - parse_(first.savedAt) > UNDO_MS) fail_('denied', 'Undo works for 5 minutes. Ask the owner to cancel it.');
  }
  setStatus_(tab, rows, 'void');
  if (tab === 'Sales') rows.forEach(r => move_(ctx.bal, JSON.parse(r.obj.uses || '{}'), 1));
  const linked = tab === 'Sales' ? [] : findRows_('Stock', 'link', en.ref);
  if (linked.length) setStatus_('Stock', linked, 'void');
  (tab === 'Stock' ? rows : []).concat(linked).forEach(r => move_(ctx.bal, single_(r.obj.itemId, signed_(r.obj)), -1));
  if (first.date !== day_(ctx.now)) ctx.dirty[first.date] = 1;
  log_(user.name, 'Cancelled ' + en.rk, en.ref, (text_(en.reason, 120) || 'Undo') + ' | ' + first.timestamp + ' | ' +
    rows.map(r => (r.obj.itemName || r.obj.category) + ' ' + (r.obj.amount || r.obj.qty)).join(', '));
}

function flush_(ctx) {
  Object.keys(ctx.buf).forEach(tab => { append_(tab, ctx.buf[tab]); ctx.buf[tab] = []; });
}

/* ---------- Daily closing ---------- */

function shopDay_() {
  return day_(Date.now() - 4 * 3600000); // closing up to 4 am belongs to the day before
}

function lastClosing_() {
  return tail_('Closings', 40).filter(c => c.status !== 'void').pop() || null;
}

function close_(d, user, meta) {
  const date = shopDay_();
  const last = lastClosing_();
  if (last && last.date === date) fail_('closed', 'Today is already closed. An owner can reopen it.');
  const handed = num_(d.handed, 0, 10000000, 'cash handed over');
  const counted = num_(d.counted, 0, 10000000, 'cash counted');
  const upi = num_(d.upi, 0, 10000000, 'UPI received');
  // Everything saved after the last closing, so late entries are counted exactly once
  const from = last ? last.timestamp : '';
  const fresh = r => r.status === 'ok' && r.savedAt > from;
  const day = from ? from.slice(0, 10) : '';
  const sales = since_('Sales', day).filter(fresh);
  const spend = since_('Expenses', day).filter(fresh);
  const sum = (rows, how) => r2_(rows.filter(r => r.paidBy === how).reduce((s, r) => s + Number(r.amount), 0));
  const opening = last ? Number(last.counted) : Number(meta.settings.openingCash) || 0;
  const row = {
    id: Utilities.getUuid(), timestamp: stamp_(Date.now()), date: date, opening: opening, cashSales: sum(sales, 'Cash'), cashOut: sum(spend, 'Cash'),
    handed: handed, counted: counted, upiSales: sum(sales, 'UPI'), upiReceived: upi, updatedBy: user.name, status: 'ok'
  };
  row.expected = r2_(opening + row.cashSales - row.cashOut - handed);
  row.difference = r2_(counted - row.expected);
  row.upiDifference = r2_(upi - row.upiSales);
  append_('Closings', [row]);
  try { mailDay_(row, meta); } catch (err) { log_('System', 'Email failed', '', err.message); }
  return { closing: row };
}

function reopen_(d, user) {
  const rows = findRows_('Closings', 'id', d.id);
  const last = lastClosing_();
  if (!rows.length || !last || last.id !== d.id) fail_('bad', 'Only the latest closing can be reopened');
  setStatus_('Closings', rows, 'void');
  log_(user.name, 'Reopened closing', d.id, last.date + ', difference was ' + last.difference);
  return {};
}

/* ---------- Reports ---------- */

function report_(d) {
  const from = date_(d.from), to = date_(d.to), today = day_(Date.now());
  const want = [];
  for (let t = Date.parse(from); t <= Date.parse(to) && want.length < 400; t += DAY_MS) want.push(new Date(t).toISOString().slice(0, 10));
  const past = want.filter(x => x < today);
  const saved = {};
  read_('DaySummary').forEach(r => { if (r.data) saved[r.date] = r.data; });
  const missing = past.filter(x => !saved[x]);
  if (missing.length) {
    const made = summarise_(missing);
    locked_(() => {
      const known = {};
      read_('DaySummary').forEach(r => { known[r.date] = 1; });
      const fresh = [];
      missing.forEach(x => {
        const row = { date: x, sales: made[x].s, orders: made[x].o, spend: r2_(made[x].buy + made[x].run), data: JSON.stringify(made[x]) };
        saved[x] = row.data;
        if (known[x]) patch_('DaySummary', 'date', x, row); else fresh.push(row);
      });
      append_('DaySummary', fresh);
    });
  }
  const days = {};
  past.forEach(x => { days[x] = JSON.parse(saved[x]); });
  if (want.indexOf(today) !== -1) days[today] = summarise_([today])[today];
  return { days: days, closings: read_('Closings').filter(c => c.status !== 'void' && c.date >= from && c.date <= to) };
}

function summarise_(dates) {
  const meta = meta_();
  const out = {};
  dates.forEach(x => { out[x] = { s: 0, o: 0, cash: 0, upi: 0, c: 0, items: {}, hours: {}, buy: 0, run: 0, cats: {}, buys: {}, waste: 0, lost: 0, u: {} }; });
  const first = dates.slice().sort()[0];
  const add = (o, k, v) => { o[k] = r3_((o[k] || 0) + v); };
  const live = r => out[r.date] && r.status !== 'void';
  const seen = {};
  since_('Sales', first).filter(live).forEach(r => {
    const x = out[r.date], amt = Number(r.amount), h = Number(r.timestamp.slice(11, 13));
    const hour = x.hours[h] = x.hours[h] || [0, 0];
    if (!seen[r.orderId]) { seen[r.orderId] = 1; x.o++; hour[0]++; }
    hour[1] = r2_(hour[1] + amt);
    add(x, 's', amt); add(x, r.paidBy === 'UPI' ? 'upi' : 'cash', amt); add(x, 'c', Number(r.cost) || 0);
    const it = x.items[r.itemId] = x.items[r.itemId] || { n: r.itemName, q: 0, a: 0, c: 0 };
    add(it, 'q', Number(r.qty)); add(it, 'a', amt); add(it, 'c', Number(r.cost) || 0);
    const uses = JSON.parse(r.uses || '{}');
    Object.keys(uses).forEach(id => add(x.u, id, uses[id]));
  });
  since_('Expenses', first).filter(live).forEach(r => {
    const x = out[r.date], amt = Number(r.amount) || 0;
    if (r.type === 'purchase') {
      add(x, 'buy', amt);
      const b = x.buys[r.itemId] = x.buys[r.itemId] || { n: r.category, q: 0, a: 0 };
      add(b, 'q', Number(r.qty)); add(b, 'a', amt);
    } else { add(x, 'run', amt); add(x.cats, r.category, amt); }
  });
  since_('Stock', first).filter(live).forEach(r => {
    const item = meta.items.find(i => i.id === r.itemId);
    const cost = (item ? Number(item.costPrice) || 0 : 0) * Number(r.qty);
    if (r.action === 'WASTE') { add(out[r.date], 'waste', cost); add(out[r.date].u, r.itemId, Number(r.qty)); }
    if (r.action === 'COUNT') add(out[r.date], 'lost', -cost);
  });
  return out;
}

function profit_(x, meta, date) {
  const fixed = Number(meta.settings.monthlyFixed) || 0;
  const p = date.split('-').map(Number);
  const share = fixed / new Date(Date.UTC(p[0], p[1], 0)).getUTCDate();
  // Rent and salary are already in the monthly figure, so do not subtract them twice
  const twice = fixed ? (x.cats.Rent || 0) + (x.cats.Salary || 0) : 0;
  return r2_(x.s - x.c - x.waste - x.lost - (x.run - twice) - share);
}

/* ---------- Emails and the morning job ---------- */

function mailDay_(c, meta) {
  const to = meta.settings.reportEmail;
  if (!to) return;
  const x = summarise_([c.date])[c.date];
  const items = Object.keys(x.items).map(k => x.items[k]).sort((a, b) => b.q - a.q).slice(0, 5);
  const hours = Object.keys(x.hours).sort((a, b) => x.hours[b][1] - x.hours[a][1]).slice(0, 2);
  const low = lowItems_(meta);
  const limit = Number(meta.settings.cashLimit) || 50;
  const flag = Math.abs(c.difference) > limit ? 'CHECK CASH: ' : '';
  MailApp.sendEmail(to, flag + 'Chaio ' + c.date + ': sales ₹' + x.s, [
    'Sales: ₹' + x.s + ' from ' + x.o + ' orders (Cash ₹' + x.cash + ', UPI ₹' + x.upi + ')',
    'Purchases: ₹' + x.buy + '   Running costs: ₹' + x.run,
    'Estimated profit: ₹' + profit_(x, meta, c.date),
    '', 'Cash difference: ₹' + c.difference + '   UPI difference: ₹' + c.upiDifference + '   Closed by ' + c.updatedBy,
    'Handed to owner: ₹' + c.handed + '   Left in drawer: ₹' + c.counted,
    '', 'Best sellers: ' + (items.map(i => i.n + ' (' + i.q + ')').join(', ') || 'none'),
    'Busiest: ' + (hours.map(h => h + ':00 (₹' + x.hours[h][1] + ')').join(', ') || 'none'),
    '', 'To buy: ' + (low.join(', ') || 'nothing')
  ].join('\n'));
}

function lowItems_(meta) {
  const bal = balances_();
  return meta.items.filter(i => on_(i.active) && tracked_(i, meta) && (bal[i.id] || 0) <= (Number(i.minThreshold) || 0))
    .map(i => i.name + ' (' + (bal[i.id] || 0) + ' ' + i.unit + ')');
}

function morningJob() {
  const meta = meta_();
  const now = Date.now(), yesterday = day_(now - DAY_MS);
  locked_(() => rebuildBalances_());
  cleanInvites_();
  const weekday = Number(Utilities.formatDate(new Date(now), TZ, 'u')); // 1 = Monday
  const to = meta.settings.reportEmail;
  if (weekday === 7) SS.copy('Chaio Tracker backup ' + day_(now));
  if (!to) return;
  const last = lastClosing_();
  const y = summarise_([yesterday])[yesterday];
  if (y.o && (!last || last.date < yesterday)) MailApp.sendEmail(to, 'Chaio: ' + yesterday + ' was not closed', 'There were sales of ₹' + y.s + ' but nobody did the daily closing.');
  if (weekday === 1) mailPeriod_('week', day_(now - 7 * DAY_MS), yesterday, day_(now - 14 * DAY_MS), day_(now - 8 * DAY_MS), meta);
  if (day_(now).slice(8) === '01') {
    const before = day_(Date.parse(yesterday.slice(0, 8) + '01') - DAY_MS);
    mailPeriod_('month', yesterday.slice(0, 8) + '01', yesterday, before.slice(0, 8) + '01', before, meta);
  }
}

function mailPeriod_(name, from, to, pFrom, pTo, meta) {
  const total = (a, b) => {
    const days = report_({ from: a, to: b }).days;
    const t = { s: 0, o: 0, buy: 0, run: 0, p: 0, items: {} };
    Object.keys(days).forEach(k => {
      const x = days[k];
      ['s', 'o', 'buy', 'run'].forEach(f => { t[f] = r2_(t[f] + x[f]); });
      t.p = r2_(t.p + profit_(x, meta, k));
      Object.keys(x.items).forEach(i => { t.items[x.items[i].n] = r2_((t.items[x.items[i].n] || 0) + x.items[i].q); });
    });
    return t;
  };
  const a = total(from, to), b = total(pFrom, pTo);
  const best = Object.keys(a.items).sort((x, y) => a.items[y] - a.items[x]).slice(0, 7).map(n => n + ' (' + a.items[n] + ')');
  MailApp.sendEmail(meta.settings.reportEmail, 'Chaio ' + name + ' report: sales ₹' + a.s, [
    from + ' to ' + to + ' (the ' + name + ' before in brackets)', '',
    'Sales: ₹' + a.s + ' (₹' + b.s + ')', 'Orders: ' + a.o + ' (' + b.o + ')', 'Purchases: ₹' + a.buy + ' (₹' + b.buy + ')',
    'Running costs: ₹' + a.run + ' (₹' + b.run + ')', 'Estimated profit: ₹' + a.p + ' (₹' + b.p + ')',
    '', 'Best sellers: ' + (best.join(', ') || 'none'), '', 'Open the app for peak hours and full details.'
  ].join('\n'));
}

/* ---------- Owner settings ---------- */

function saveItem_(i, user) {
  const row = {
    name: text_(i.name, 40), nameHi: text_(i.hi, 40), category: text_(i.cat, 30), unit: text_(i.unit, 12), packSize: num_(i.pack || 1, 0.001, 100000, 'pack size'),
    costPrice: num_(i.cost || 0, 0, 1000000, 'buy price'), sellPrice: num_(i.price || 0, 0, 1000000, 'sell price'),
    minThreshold: num_(i.min || 0, 0, 1000000, 'alert level'), active: i.active === false ? 'FALSE' : 'TRUE', track: i.track ? 'TRUE' : 'FALSE'
  };
  if (!row.name || !row.unit) fail_('bad', 'Name and unit are needed');
  const meta = meta_();
  const recipe = (i.recipe || []).filter(r => Number(r.qty) > 0);
  recipe.forEach(r => {
    item_(r.id, meta);
    if (r.id === i.id) fail_('bad', 'An item cannot be its own ingredient');
    if (meta.recipes.some(x => x.itemId === r.id)) fail_('bad', 'An ingredient cannot have its own recipe');
  });
  let id = i.id;
  if (id) {
    const old = item_(id, meta);
    if (recipe.length && meta.recipes.some(x => x.ingredientId === id)) fail_('bad', 'This item is an ingredient, so it cannot have a recipe');
    patch_('Config', 'id', id, row);
    log_(user.name, 'Item changed', id, row.name + ': sell ' + old.sellPrice + ' to ' + row.sellPrice + ', buy ' + old.costPrice + ' to ' + row.costPrice);
  } else {
    id = 'item_' + Utilities.getUuid().slice(0, 13);
    append_('Config', [Object.assign({ id: id }, row)]);
    log_(user.name, 'Item added', id, row.name);
  }
  findRows_('Recipes', 'itemId', id).reverse().forEach(r => SS.getSheetByName('Recipes').deleteRow(r.row));
  append_('Recipes', recipe.map(r => ({ itemId: id, ingredientId: r.id, qty: num_(r.qty, 0.0001, 10000, 'recipe quantity') })));
  clearMeta_();
  return boot_(user, meta_());
}

// Hides the item but keeps its row, so old sales and reports stay correct
function deleteItem_(id, user) {
  const meta = meta_();
  const item = item_(id, meta);
  const usedIn = meta.recipes.filter(r => r.ingredientId === item.id).map(r => item_(r.itemId, meta)).filter(i => !gone_(i)).map(i => i.name);
  if (usedIn.length) fail_('bad', item.name + ' is used in the recipe of ' + usedIn.join(', ') + '. Remove it there first.');
  patch_('Config', 'id', item.id, { active: 'DELETED' });
  log_(user.name, 'Item deleted', item.id, item.name);
  clearMeta_();
  return boot_(user, meta_());
}

function saveUser_(u, user) {
  const name = text_(u.name, 30);
  const role = u.role === 'owner' ? 'owner' : 'worker';
  if (!name) fail_('bad', 'Name is needed');
  if (u.pin) uniquePin_(u.pin, u.id);
  if (u.id) {
    const old = meta_().users.find(x => x.id === u.id);
    if (!old) fail_('missing', 'Person not found');
    if (u.id === user.id && (u.active === false || role !== 'owner')) fail_('denied', 'You cannot switch off your own owner login');
    if (role === 'owner' && old.role !== 'owner' && !u.pin) fail_('pin', 'Set a new 6 to 8 digit PIN for an owner');
    const row = { name: name, role: role, active: u.active === false ? 'FALSE' : 'TRUE' };
    if (u.pin) row.pinHash = pinHash_(u.pin, old.salt, role);
    if (u.pin || u.active === false || role !== old.role) row.ver = Number(old.ver) + 1;
    patch_('Users', 'id', u.id, row);
  } else {
    append_('Users', [newUser_(name, role, u.pin)]);
  }
  log_(user.name, u.id ? 'Person changed' : 'Person added', '', name + ' (' + role + (u.active === false ? ', switched off' : '') + (u.id && u.pin ? ', new PIN' : '') + ')');
  clearMeta_();
  return boot_(user, meta_());
}

function setDevice_(d, user) {
  patch_('Devices', 'id', d.id, { active: d.active ? 'TRUE' : 'FALSE' });
  log_(user.name, d.active ? 'Phone switched on' : 'Phone switched off', d.id, '');
  clearMeta_();
  return boot_(user, meta_());
}

function saveSettings_(s, user) {
  if (s.reportEmail && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s.reportEmail)) fail_('bad', 'Enter one valid email address');
  SETTING_KEYS.filter(k => k in s).forEach(k => {
    const v = k === 'reportEmail' ? text_(s[k], 80) : num_(s[k] || 0, 0, 100000000, 'amount');
    if (findRows_('Settings', 'key', k).length) patch_('Settings', 'key', k, { value: v }); else append_('Settings', [{ key: k, value: v }]);
  });
  log_(user.name, 'Settings changed', '', '');
  clearMeta_();
  return boot_(user, meta_());
}

/* ---------- Stock helpers ---------- */

function item_(id, meta) {
  const i = meta.items.find(x => x.id === String(id));
  if (!i) fail_('missing', 'Item not found');
  return i;
}
function recipe_(item, meta) { return meta.recipes.filter(r => r.itemId === item.id); }
// Tea and coffee are made to order, so they are sold but never counted as stock
function tracked_(item, meta) {
  if (item.category === 'Tea/Coffee' && Number(item.sellPrice) > 0) return false;
  return !recipe_(item, meta).length && String(item.track).toUpperCase() !== 'FALSE';
}
function unitCost_(item, meta) {
  const r = recipe_(item, meta);
  if (!r.length) return Number(item.costPrice) || 0;
  return r4_(r.reduce((s, x) => { const g = meta.items.find(i => i.id === x.ingredientId); return s + (g ? Number(g.costPrice) || 0 : 0) * Number(x.qty); }, 0));
}
function uses_(item, qty, meta) {
  const out = {};
  const r = recipe_(item, meta);
  if (r.length) r.forEach(x => { out[x.ingredientId] = r4_((out[x.ingredientId] || 0) + Number(x.qty) * qty); });
  else if (tracked_(item, meta)) out[item.id] = qty;
  return out;
}
function single_(id, qty) { const o = {}; o[id] = qty; return o; }
function move_(bal, uses, dir) { Object.keys(uses).forEach(id => { bal[id] = r3_((bal[id] || 0) + dir * uses[id]); }); }
function signed_(r) { const q = Number(r.qty) || 0; return r.action === 'IN' || r.action === 'COUNT' ? q : -q; }

function balances_() {
  const out = {};
  read_('Balances').forEach(r => { out[r.itemId] = Number(r.qty) || 0; });
  return out;
}
function saveBalances_(bal) {
  const sheet = SS.getSheetByName('Balances');
  const rows = Object.keys(bal).map(id => [id, bal[id]]);
  if (!rows.length) return;
  room_(sheet, rows.length + 1);
  sheet.getRange(2, 1, rows.length, 2).setValues(rows);
}
function rebuildBalances_() {
  const bal = {};
  meta_().items.forEach(i => { bal[i.id] = 0; });
  Object.keys(balances_()).forEach(id => { bal[id] = 0; });
  read_('Stock').filter(r => r.status !== 'void').forEach(r => move_(bal, single_(r.itemId, signed_(r)), 1));
  read_('Sales').filter(r => r.status !== 'void').forEach(r => move_(bal, JSON.parse(r.uses || '{}'), -1));
  saveBalances_(bal);
}

/* ---------- Sheet helpers ---------- */

const heads = {};
function head_(tab) {
  if (!heads[tab]) {
    const sheet = SS.getSheetByName(tab);
    if (!sheet || !sheet.getLastColumn()) fail_('setup', 'Run setup() in the Apps Script editor first');
    heads[tab] = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  }
  return heads[tab];
}
function rows_(tab, start, count) {
  if (count < 1) return [];
  const h = head_(tab);
  return SS.getSheetByName(tab).getRange(start, 1, count, h.length).getValues().map(v => {
    const o = {};
    h.forEach((k, i) => { o[k] = cell_(k, v[i]); });
    return o;
  });
}
function read_(tab) { head_(tab); return rows_(tab, 2, SS.getSheetByName(tab).getLastRow() - 1); }
function tail_(tab, n) {
  head_(tab);
  const last = SS.getSheetByName(tab).getLastRow();
  const start = Math.max(2, last - n + 1);
  return rows_(tab, start, last - start + 1);
}
// Reads upwards in blocks and stops at rows that reached the Sheet before this date
function since_(tab, date) {
  head_(tab);
  let end = SS.getSheetByName(tab).getLastRow();
  let out = [];
  while (end >= 2) {
    const start = Math.max(2, end - 999);
    const block = rows_(tab, start, end - start + 1);
    out = block.concat(out);
    const top = block[0];
    if (date && String(top.savedAt || top.date).slice(0, 10) < date) break;
    end = start - 1;
  }
  return out;
}
function append_(tab, objs) {
  if (!objs.length) return;
  const h = head_(tab);
  const sheet = SS.getSheetByName(tab);
  const at = sheet.getLastRow() + 1;
  room_(sheet, at + objs.length - 1);
  sheet.getRange(at, 1, objs.length, h.length).setValues(objs.map(o => h.map(k => safe_(o[k]))));
}
function room_(sheet, need) {
  const max = sheet.getMaxRows();
  if (need > max) sheet.insertRowsAfter(max, need - max + 500);
}
function findRows_(tab, key, value) {
  const col = head_(tab).indexOf(key) + 1;
  const sheet = SS.getSheetByName(tab);
  const n = sheet.getLastRow() - 1;
  if (n < 1 || !value) return [];
  const out = [];
  sheet.getRange(2, col, n, 1).getValues().forEach((v, i) => {
    if (String(v[0]) === String(value)) out.push({ row: i + 2, obj: rows_(tab, i + 2, 1)[0] });
  });
  return out;
}
function patch_(tab, key, value, change) {
  const h = head_(tab);
  const hit = findRows_(tab, key, value)[0];
  if (!hit) fail_('missing', 'Not found');
  Object.keys(change).forEach(k => { hit.obj[k] = change[k]; });
  SS.getSheetByName(tab).getRange(hit.row, 1, 1, h.length).setValues([h.map(k => safe_(hit.obj[k]))]);
}
function setStatus_(tab, rows, status) {
  const col = head_(tab).indexOf('status') + 1;
  rows.forEach(r => SS.getSheetByName(tab).getRange(r.row, col).setValue(status));
}
function markDirty_(dates) {
  dates.forEach(x => { if (findRows_('DaySummary', 'date', x).length) patch_('DaySummary', 'date', x, { data: '' }); });
}
function recentIds_() {
  const seen = {};
  [['Sales', 'orderId'], ['Expenses', 'id'], ['Stock', 'id']].forEach(p => {
    const col = head_(p[0]).indexOf(p[1]) + 1;
    const sheet = SS.getSheetByName(p[0]);
    const last = sheet.getLastRow();
    const start = Math.max(2, last - 7999);
    if (last >= 2) sheet.getRange(start, col, last - start + 1, 1).getValues().forEach(v => { seen[v[0]] = 1; });
  });
  return seen;
}
function log_(person, action, entry, details) {
  append_('ChangeLog', [{ timestamp: stamp_(Date.now()), person: person, action: action, entry: entry, details: details }]);
}
// A value starting with = would run as a formula, so mark it as plain text
function safe_(v) {
  if (v === undefined || v === null) return '';
  return typeof v === 'string' && /^[=+\-@']/.test(v) ? "'" + v : v;
}
function cell_(key, v) {
  if (v instanceof Date) return Utilities.formatDate(v, SS.getSpreadsheetTimeZone(), key === 'date' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm:ss');
  return NUMERIC.indexOf(key) === -1 ? String(v) : v;
}

/* ---------- Small helpers ---------- */

function meta_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('meta');
  if (hit) return JSON.parse(hit);
  const settings = {};
  read_('Settings').forEach(r => { settings[r.key] = r.value; });
  const m = { items: read_('Config').filter(i => i.id && i.name), recipes: read_('Recipes'), users: read_('Users'), devices: read_('Devices'), settings: settings };
  const s = JSON.stringify(m);
  if (s.length < 30000) cache.put('meta', s, 600);
  return m;
}
function clearMeta_() { CacheService.getScriptCache().remove('meta'); }
function onEdit() { try { clearMeta_(); } catch (err) { /* the cache clears itself in 10 minutes */ } }
function cleanInvites_() {
  const all = props_().getProperties();
  Object.keys(all).filter(k => k.indexOf('invite_') === 0 && JSON.parse(all[k]).exp < Date.now()).forEach(k => props_().deleteProperty(k));
}
let holding = false;
function locked_(fn) {
  if (holding) return fn();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('busy', 'The Sheet is busy. Trying again.');
  holding = true;
  try { const out = fn(); SpreadsheetApp.flush(); return out; } finally { holding = false; lock.releaseLock(); }
}
function props_() { return PropertiesService.getScriptProperties(); }
function secret_() {
  let s = props_().getProperty('SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props_().setProperty('SECRET', s); }
  return s;
}
function hash_(s, raw) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8);
  return raw ? b : Utilities.base64EncodeWebSafe(b);
}
function sign_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret_())); }
function stamp_(ms) { return Utilities.formatDate(new Date(ms), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function day_(ms) { return stamp_(ms).slice(0, 10); }
function parse_(s) { return Date.parse(String(s).replace(' ', 'T') + '+05:30'); }
function date_(s) { if (!/^\d{4}-\d\d-\d\d$/.test(String(s))) fail_('bad', 'Bad date'); return String(s); }
function on_(v) { return ['FALSE', 'DELETED'].indexOf(String(v).toUpperCase()) === -1; }
function gone_(i) { return String(i.active).toUpperCase() === 'DELETED'; }
function text_(v, max) { return String(v === undefined || v === null ? '' : v).trim().slice(0, max); }
function paid_(v) { if (v !== 'Cash' && v !== 'UPI') fail_('bad', 'Choose Cash or UPI'); return v; }
function num_(v, min, max, what) {
  const n = typeof v === 'string' && !v.trim() ? NaN : Number(v);
  if (!(n >= min && n <= max)) fail_('bad', 'Check the ' + what);
  return n;
}
function r2_(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function r3_(n) { return Math.round(n * 1000) / 1000; }
function r4_(n) { return Math.round(n * 10000) / 10000; }
function fail_(code, message) { const e = new Error(message); e.code = code; throw e; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
