const API_URL = 'https://script.google.com/macros/s/AKfycbwh554voHTVguNEf1jgPSeSJP5Ei1WJgd-n4Yh1JZSZEGfuM4Fg0ObJYps6IzmQytLaKw/exec';
const LOG_PAGE = 15; // entries shown at a time in the Admin lists

let state = {
  config: [],
  stock: [],
  expenses: [],
  lang: 'en', // 'en' or 'hi' (only affects Murari Quick Log tab)
  activeCat: 'All',
  paidBy: 'Cash',
  selectedItem: null,
  modalType: 'OUT',
  adminUnlocked: false,
  adminPin: '', // kept in memory only while unlocked; the Apps Script checks it
  adminStockType: 'IN',
  logLimit: LOG_PAGE,
  expLimit: LOG_PAGE
};

// Hindi UI Dictionary (ONLY for Murari's Quick Log screen; Sheet entries stay English)
const I18N = {
  en: {
    toggleBtn: 'हिंदी',
    todaySpend: 'Today Spend',
    cash: 'Cash',
    lowStock: 'Low Stock',
    navLog: 'Quick Log',
    usedOut: 'Used / Sold (OUT)',
    restockIn: 'Restock (IN)',
    saveEntry: 'Save Entry',
    all: 'All',
    left: 'left',
    cats: { 'All': 'All', 'Sutta': 'Sutta', 'Tea/Coffee': 'Tea/Coffee', 'Cups': 'Cups', 'Biscuits': 'Biscuits', 'Raw Material': 'Raw Material' }
  },
  hi: {
    toggleBtn: 'EN',
    todaySpend: 'आज का खर्च',
    cash: 'कैश',
    lowStock: 'कम स्टॉक',
    navLog: 'त्वरित एंट्री',
    usedOut: 'बिक्री / इस्तेमाल (OUT)',
    restockIn: 'नया स्टॉक आया (IN)',
    saveEntry: 'सेव करें',
    all: 'सभी',
    left: 'बचा है',
    cats: { 'All': 'सभी', 'Sutta': 'सुट्टा', 'Tea/Coffee': 'चाय/कॉफी', 'Cups': 'कप', 'Biscuits': 'बिस्किट', 'Raw Material': 'कच्चा माल' }
  }
};

const EXPENSE_CATS = ['Milk', 'Gas', 'Water', 'Sutta', 'Biscuits', 'Misc'];

// Sheet text goes into innerHTML, so escape it
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Sends one action to Apps Script; throws with a readable message if it was not saved
async function postAction(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  const out = await res.json();
  if (!out.ok) {
    if (out.pinError) lockAdmin();
    throw new Error(out.error || 'Not saved');
  }
  return out;
}

function saveFailed(err) {
  setSyncText('Save error');
  alert(err instanceof TypeError ? 'Save failed. Check internet connection.' : 'Save failed: ' + err.message);
}

function todayStr() {
  const now = new Date();
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
}

async function init() {
  renderExpenseCats();
  const cached = localStorage.getItem('chaio_cache');
  if (cached) {
    const parsed = JSON.parse(cached);
    state.config = parsed.config || [];
    state.stock = parsed.stock || [];
    state.expenses = parsed.expenses || [];
    renderAll();
  }
  await refreshData();
}

async function refreshData() {
  setSyncText('Syncing...');
  try {
    const res = await fetch(API_URL);
    const data = await res.json();
    if (data.ok) {
      state.config = (data.config || []).filter(i => String(i.active).toUpperCase() !== 'FALSE');
      state.stock = data.stock || [];
      state.expenses = data.expenses || [];
      localStorage.setItem('chaio_cache', JSON.stringify({
        config: state.config,
        stock: state.stock,
        expenses: state.expenses
      }));
      setSyncText('Synced • ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      renderAll();
    }
  } catch (err) {
    setSyncText('Offline mode (cached)');
  }
}

function setSyncText(msg) {
  document.getElementById('syncStatus').textContent = msg;
}

function getBalance(itemId) {
  return state.stock.reduce((sum, row) => {
    if (String(row.itemId) !== String(itemId)) return sum;
    const qty = Number(row.qty) || 0;
    return row.action === 'IN' ? sum + qty : sum - qty;
  }, 0);
}

function toggleLang() {
  state.lang = state.lang === 'en' ? 'hi' : 'en';
  const t = I18N[state.lang];
  document.getElementById('langToggle').textContent = t.toggleBtn;
  document.getElementById('lblTodayExp').textContent = t.todaySpend;
  document.getElementById('lblCashExp').textContent = t.cash;
  document.getElementById('lblLowStock').textContent = t.lowStock;
  document.getElementById('navLblLog').textContent = t.navLog;
  document.getElementById('btnTypeOUT').textContent = t.usedOut;
  document.getElementById('btnTypeIN').textContent = t.restockIn;
  document.getElementById('btnSaveStock').textContent = t.saveEntry;
  renderQuickLog();
}

function switchTab(tab) {
  ['log', 'stock', 'expense', 'admin'].forEach(id => {
    document.getElementById('tab-' + id).classList.toggle('hidden', id !== tab);
    document.getElementById('nav-' + id).className =
      id === tab
        ? 'nav-btn is-active'
        : 'nav-btn';
  });
}

function renderAll() {
  renderStats();
  renderQuickLog();
  renderInventory();
  renderExpenses();
  renderRecentLogs();
}

function renderStats() {
  const today = todayStr();
  const todayExps = state.expenses.filter(e => String(e.date).slice(0, 10) === today);
  const total = todayExps.reduce((s, e) => s + Number(e.amount || 0), 0);
  const cash = todayExps.filter(e => e.paidBy === 'Cash').reduce((s, e) => s + Number(e.amount || 0), 0);
  const lowCount = state.config.filter(i => getBalance(i.id) <= Number(i.minThreshold || 0)).length;

  document.getElementById('statTodayExp').textContent = '₹' + total;
  document.getElementById('statCashExp').textContent = '₹' + cash;
  document.getElementById('statLowStock').textContent = lowCount;
}

// Chai glass that fills with stock: full at 4x the low-stock level
function glass(bal, min, isLow) {
  const pct = Math.max(0, Math.min(1, bal / (Math.max(min, 1) * 4)));
  const h = Math.round(pct * 26);
  return `<svg class="glass ${isLow ? 'is-low' : ''}" viewBox="0 0 28 34" aria-hidden="true">
    <clipPath id="glassClip"><path d="M4 4h20l-3 26H7z"/></clipPath>
    <rect class="glass-tea" x="0" y="${30 - h}" width="28" height="${h}" clip-path="url(#glassClip)"/>
    <path class="glass-rim" d="M4 4h20l-3 26H7z"/></svg>`;
}

function renderQuickLog() {
  const t = I18N[state.lang];
  const cats = ['All', ...new Set(state.config.map(i => i.category))];
  document.getElementById('categoryPills').innerHTML = cats.map(cat => {
    const label = t.cats[cat] || cat;
    const active = state.activeCat === cat;
    return `<button onclick="setCat('${cat}')" class="shrink-0 px-4 h-10 rounded-full text-sm font-semibold border ${
      active ? 'bg-amber-900 text-white border-amber-900' : 'bg-white text-stone-700 border-stone-200'
    }">${label}</button>`;
  }).join('');

  const items = state.activeCat === 'All'
    ? state.config
    : state.config.filter(i => i.category === state.activeCat);

  if (!items.length) {
    document.getElementById('itemGrid').innerHTML =
      `<div class="col-span-2 text-center text-sm text-stone-500 py-8">No items yet. Add them in the Admin tab.</div>`;
    return;
  }

  document.getElementById('itemGrid').innerHTML = items.map(item => {
    const bal = getBalance(item.id);
    const isLow = bal <= Number(item.minThreshold || 0);
    return `
      <button onclick="openModal('${item.id}')"
        class="flex flex-col justify-between bg-white rounded-2xl p-3.5 border-2 text-left active:scale-95 transition ${
          isLow ? 'border-red-400' : 'border-stone-200'
        }">
        <div class="flex justify-between gap-2">
          <div class="min-w-0">
            <div class="text-xs font-semibold text-stone-500">${esc(t.cats[item.category] || item.category)}</div>
            <div class="font-bold text-base leading-snug break-words">${esc(item.name)}</div>
          </div>
          ${glass(bal, Number(item.minThreshold || 0), isLow)}
        </div>
        <div class="mt-1 flex items-baseline gap-1.5">
          <span class="stat-num ${isLow ? 'text-red-600' : 'text-stone-900'}">${bal}</span>
          <span class="text-xs text-stone-500">${esc(item.unit)} ${t.left}</span>
        </div>
      </button>`;
  }).join('');
}

function setCat(cat) {
  state.activeCat = cat;
  renderQuickLog();
}

function openModal(itemId) {
  const item = state.config.find(i => String(i.id) === String(itemId));
  if (!item) return;
  state.selectedItem = item;
  state.modalType = 'OUT';

  document.getElementById('modalItemTitle').textContent = item.name;
  document.getElementById('modalItemSub').textContent =
    `Current: ${getBalance(item.id)} ${item.unit}` + (Number(item.sellPrice) > 0 ? ` • ₹${item.sellPrice}/${item.unit}` : '');
  document.getElementById('modalQty').value = 1;
  setModalType('OUT');

  const pack = Number(item.packSize) || 1;
  const presets = pack > 1 ? [1, 2, 5, pack] : [1, 2, 5, 10];
  document.getElementById('modalPresets').innerHTML = presets.map(p =>
    `<button onclick="document.getElementById('modalQty').value=${p}"
      class="px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
      +${p} ${p === pack && pack > 1 ? '(1 Pack)' : item.unit}
    </button>`
  ).join('');

  document.getElementById('logModal').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('logModal').classList.add('hidden');
}

function setModalType(type) {
  state.modalType = type;
  document.getElementById('btnTypeOUT').className =
    type === 'OUT' ? 'py-2.5 rounded-xl font-bold text-sm bg-red-600 text-white' : 'py-2.5 rounded-xl font-bold text-sm bg-stone-100 text-stone-700';
  document.getElementById('btnTypeIN').className =
    type === 'IN' ? 'py-2.5 rounded-xl font-bold text-sm bg-emerald-600 text-white' : 'py-2.5 rounded-xl font-bold text-sm bg-stone-100 text-stone-700';
}

function adjustQty(delta) {
  const el = document.getElementById('modalQty');
  const next = Math.max(0.5, (Number(el.value) || 0) + delta);
  el.value = next;
}

async function submitStockLog() {
  const item = state.selectedItem;
  const qty = Number(document.getElementById('modalQty').value);
  if (!item || qty <= 0) return;

  const payload = {
    action: 'addStock',
    itemId: item.id,
    itemName: item.name,       // Always English in Sheets
    category: item.category,   // Always English in Sheets
    type: state.modalType,     // IN or OUT
    qty,
    unit: item.unit,
    updatedBy: state.adminUnlocked ? 'Admin' : 'Murari'
  };

  closeModal();
  setSyncText('Saving...');
  try {
    await postAction(payload);
    await refreshData();
  } catch (err) {
    saveFailed(err);
  }
}

function renderInventory() {
  const lows = state.config.filter(i => getBalance(i.id) <= Number(i.minThreshold || 0));
  document.getElementById('lowStockList').innerHTML = lows.length
    ? lows.map(i => `<div>• <b>${esc(i.name)}</b>: ${getBalance(i.id)} ${i.unit} left (min ${i.minThreshold})</div>`).join('')
    : '<div class="text-emerald-700 font-semibold">All items stocked!</div>';

  document.getElementById('fullInventoryList').innerHTML = state.config.map(i => {
    const bal = getBalance(i.id);
    const isLow = bal <= Number(i.minThreshold || 0);
    return `
      <div class="bg-white rounded-xl p-3 shadow-sm flex items-center justify-between">
        <div>
          <div class="font-bold text-sm">${esc(i.name)}</div>
          <div class="text-xs text-stone-500">${esc(i.category)} • Min: ${i.minThreshold} ${i.unit}</div>
        </div>
        <div class="flex items-center gap-3">
          <span class="font-extrabold text-base ${isLow ? 'text-red-600' : 'text-emerald-700'}">${bal} ${i.unit}</span>
          <button onclick="openModal('${i.id}')" class="bg-amber-900 text-white text-sm font-semibold px-3.5 h-10 rounded-lg">Update</button>
        </div>
      </div>`;
  }).join('');
}

function renderExpenseCats() {
  document.getElementById('expCatButtons').innerHTML = EXPENSE_CATS.map((c, idx) =>
    `<button type="button" onclick="selectExpCat('${c}')" data-expcat="${c}"
      class="py-2 rounded-xl text-xs font-semibold border ${idx === 0 ? 'bg-amber-900 text-white' : 'bg-stone-50 text-stone-700'}">${c}</button>`
  ).join('');
}

function selectExpCat(cat) {
  document.getElementById('expCategory').value = cat;
  document.querySelectorAll('[data-expcat]').forEach(btn => {
    btn.className = btn.dataset.expcat === cat
      ? 'py-2 rounded-xl text-xs font-semibold border bg-amber-900 text-white'
      : 'py-2 rounded-xl text-xs font-semibold border bg-stone-50 text-stone-700';
  });
}

function setPaidBy(mode) {
  state.paidBy = mode;
  document.getElementById('btnCash').className =
    mode === 'Cash' ? 'py-2 rounded-xl text-sm font-semibold border bg-amber-900 text-white' : 'py-2 rounded-xl text-sm font-semibold border bg-stone-50 text-stone-700';
  document.getElementById('btnUPI').className =
    mode === 'UPI' ? 'py-2 rounded-xl text-sm font-semibold border bg-amber-900 text-white' : 'py-2 rounded-xl text-sm font-semibold border bg-stone-50 text-stone-700';
}

document.getElementById('expenseForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const amount = Number(document.getElementById('expAmount').value);
  if (amount <= 0) return;

  const payload = {
    action: 'addExpense',
    category: document.getElementById('expCategory').value,
    amount,
    description: document.getElementById('expNote').value.trim(),
    paidBy: state.paidBy,
    updatedBy: state.adminUnlocked ? 'Admin' : 'Murari'
  };

  setSyncText('Saving expense...');
  try {
    await postAction(payload);
    document.getElementById('expAmount').value = '';
    document.getElementById('expNote').value = '';
    await refreshData();
  } catch (err) {
    saveFailed(err);
  }
});

function renderExpenses() {
  const today = todayStr();
  const list = state.expenses
    .filter(e => String(e.date).slice(0, 10) === today)
    .reverse();

  document.getElementById('todayExpensesList').innerHTML = list.length
    ? list.map(e => `
        <div class="py-2 flex justify-between items-center">
          <div>
            <div class="font-semibold">${esc(e.category)} <span class="text-xs text-stone-400">(${esc(e.paidBy)})</span></div>
            <div class="text-xs text-stone-500">${esc(e.description || '-')} • ${String(e.timestamp).slice(11, 16)}</div>
          </div>
          <div class="font-bold text-stone-900">₹${esc(e.amount)}</div>
        </div>`).join('')
    : '<div class="py-4 text-center text-xs text-stone-400">No expenses logged today.</div>';
}

async function unlockAdmin() {
  const input = document.getElementById('adminPinInput');
  const btn = document.getElementById('btnUnlock');
  const pin = input.value;
  if (!pin) return;
  btn.disabled = true;
  btn.textContent = 'Checking...';
  try {
    await postAction({ action: 'verifyPin', pin });
    state.adminUnlocked = true;
    state.adminPin = pin;
    input.value = '';
    document.getElementById('adminLockCard').classList.add('hidden');
    document.getElementById('adminPanel').classList.remove('hidden');
  } catch (err) {
    alert(err instanceof TypeError ? 'Could not check the PIN. Check internet connection.' : err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Unlock';
  }
}

function lockAdmin() {
  state.adminUnlocked = false;
  state.adminPin = '';
  document.getElementById('adminPinInput').value = '';
  document.getElementById('adminLockCard').classList.remove('hidden');
  document.getElementById('adminPanel').classList.add('hidden');
}

document.getElementById('addItemForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    action: 'addConfigItem',
    pin: state.adminPin,
    name: document.getElementById('newItemName').value.trim(),
    category: document.getElementById('newItemCat').value,
    unit: document.getElementById('newItemUnit').value.trim(),
    packSize: document.getElementById('newPackSize').value,
    costPrice: document.getElementById('newCostPrice').value,
    sellPrice: document.getElementById('newSellPrice').value,
    minThreshold: document.getElementById('newMinThreshold').value
  };

  setSyncText('Adding item...');
  try {
    await postAction(payload);
    e.target.reset();
    await refreshData();
  } catch (err) {
    saveFailed(err);
  }
});

// ---------- Admin: add / remove stock ----------
function setAdminStockType(type) {
  state.adminStockType = type;
  const on = type === 'IN' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white';
  ['IN', 'OUT'].forEach(t => {
    document.getElementById('btnAdmin' + t).className =
      'py-2.5 rounded-xl font-bold text-sm ' + (t === type ? on : 'bg-stone-100 text-stone-700');
  });
  const save = document.getElementById('btnAdminStockSave');
  save.textContent = type === 'IN' ? '+ Add Stock' : '- Remove Stock';
  save.className = 'w-full font-bold py-3 rounded-xl active:scale-95 ' + on;
}

function renderAdminStockItems() {
  const sel = document.getElementById('adminStockItem');
  const keep = sel.value;
  sel.innerHTML = state.config.length
    ? state.config.map(i => `<option value="${esc(i.id)}">${esc(i.name)} (${getBalance(i.id)} ${esc(i.unit)})</option>`).join('')
    : '<option value="">No items yet. Add one below.</option>';
  if (state.config.some(i => String(i.id) === keep)) sel.value = keep;
}

document.getElementById('adminStockForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const item = state.config.find(i => String(i.id) === document.getElementById('adminStockItem').value);
  const qtyEl = document.getElementById('adminStockQty');
  const noteEl = document.getElementById('adminStockNote');
  const qty = Number(qtyEl.value);
  if (!item || !(qty > 0)) return;

  const type = state.adminStockType;
  if (type === 'OUT' && qty > getBalance(item.id)) {
    alert(`Only ${getBalance(item.id)} ${item.unit} of ${item.name} left. You cannot remove ${qty}.`);
    return;
  }

  const btn = document.getElementById('btnAdminStockSave');
  btn.disabled = true;
  setSyncText('Saving...');
  try {
    await postAction({
      action: 'addStock',
      itemId: item.id,
      itemName: item.name,
      category: item.category,
      type,
      qty,
      unit: item.unit,
      updatedBy: 'Admin',
      note: noteEl.value.trim()
    });
    qtyEl.value = '';
    noteEl.value = '';
    await refreshData();
  } catch (err) {
    saveFailed(err);
  } finally {
    btn.disabled = false;
  }
});

// ---------- Admin: entry lists with delete ----------
function deleteButton(sheet, id) {
  return `<button type="button" onclick="deleteEntry(this)" data-sheet="${sheet}" data-id="${esc(id)}"
    class="shrink-0 px-3 h-10 rounded-lg border border-red-200 text-red-600 font-semibold">Delete</button>`;
}

// First tap asks, second tap within 4 seconds deletes
async function deleteEntry(btn) {
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1';
    btn.textContent = 'Sure?';
    btn.classList.add('bg-red-600', 'text-white');
    btn.classList.remove('text-red-600');
    setTimeout(() => {
      if (btn.disabled) return;
      delete btn.dataset.armed;
      btn.textContent = 'Delete';
      btn.classList.remove('bg-red-600', 'text-white');
      btn.classList.add('text-red-600');
    }, 4000);
    return;
  }
  btn.disabled = true;
  btn.textContent = '...';
  setSyncText('Deleting...');
  try {
    await postAction({ action: 'deleteEntry', sheet: btn.dataset.sheet, id: btn.dataset.id, pin: state.adminPin });
  } catch (err) {
    alert(err instanceof TypeError ? 'Delete failed. Check internet connection.' : 'Delete failed: ' + err.message);
  }
  renderRecentLogs();
  await refreshData();
}

function showMore(key) {
  state[key] += 25;
  renderRecentLogs();
}

function moreButton(key, total) {
  return total > state[key]
    ? `<button type="button" onclick="showMore('${key}')" class="w-full py-2.5 text-center font-semibold text-amber-900">Show older (${total - state[key]})</button>`
    : '';
}

function renderRecentLogs() {
  renderAdminStockItems();

  const logs = [...state.stock].reverse().slice(0, state.logLimit);
  document.getElementById('recentLogList').innerHTML = logs.length
    ? logs.map(r => `
        <div class="py-2 flex justify-between items-center gap-2">
          <div class="min-w-0">
            <b>${esc(r.itemName)}</b>
            <span class="font-bold ${r.action === 'IN' ? 'text-emerald-600' : 'text-red-600'}">${esc(r.action)} ${esc(r.qty)}</span> ${esc(r.unit)}
            <div class="text-xs text-stone-500">${esc(r.timestamp)} • ${esc(r.updatedBy)}${r.note ? ' • ' + esc(r.note) : ''}</div>
          </div>
          ${deleteButton('Stock', r.id)}
        </div>`).join('') + moreButton('logLimit', state.stock.length)
    : '<div class="py-3 text-center text-stone-400">No stock entries yet.</div>';

  const exps = [...state.expenses].reverse().slice(0, state.expLimit);
  document.getElementById('adminExpenseList').innerHTML = exps.length
    ? exps.map(r => `
        <div class="py-2 flex justify-between items-center gap-2">
          <div class="min-w-0">
            <b>${esc(r.category)}</b> <span class="font-bold">₹${esc(r.amount)}</span> (${esc(r.paidBy)})
            <div class="text-xs text-stone-500">${esc(r.timestamp)} • ${esc(r.updatedBy)}${r.description ? ' • ' + esc(r.description) : ''}</div>
          </div>
          ${deleteButton('Expenses', r.id)}
        </div>`).join('') + moreButton('expLimit', state.expenses.length)
    : '<div class="py-3 text-center text-stone-400">No expenses yet.</div>';
}

init();
