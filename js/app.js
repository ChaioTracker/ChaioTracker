const API_URL = 'https://script.google.com/macros/s/AKfycbwh554voHTVguNEf1jgPSeSJP5Ei1WJgd-n4Yh1JZSZEGfuM4Fg0ObJYps6IzmQytLaKw/exec';
const ADMIN_PIN = '1234';

let state = {
  config: [],
  stock: [],
  expenses: [],
  lang: 'en', // 'en' or 'hi' (only affects Murari Quick Log tab)
  activeCat: 'All',
  paidBy: 'Cash',
  selectedItem: null,
  modalType: 'OUT',
  adminUnlocked: false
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
        ? 'py-2.5 text-amber-900 flex flex-col items-center'
        : 'py-2.5 text-stone-500 flex flex-col items-center';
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

function renderQuickLog() {
  const t = I18N[state.lang];
  const cats = ['All', ...new Set(state.config.map(i => i.category))];
  document.getElementById('categoryPills').innerHTML = cats.map(cat => {
    const label = t.cats[cat] || cat;
    const active = state.activeCat === cat;
    return `<button onclick="setCat('${cat}')" class="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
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
        class="bg-white rounded-2xl p-3.5 shadow-sm border-2 text-left active:scale-95 transition ${
          isLow ? 'border-red-400' : 'border-transparent'
        }">
        <div class="text-[11px] font-semibold text-amber-800">${item.category}</div>
        <div class="font-bold text-sm mt-0.5 leading-snug">${item.name}</div>
        <div class="mt-2 flex items-baseline justify-between">
          <span class="text-lg font-extrabold ${isLow ? 'text-red-600' : 'text-stone-900'}">${bal}</span>
          <span class="text-[11px] text-stone-500">${item.unit} ${t.left}</span>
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
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const out = await res.json();
    if (out.ok) {
      await refreshData();
    }
  } catch (e) {
    alert('Save failed. Check internet connection.');
    setSyncText('Save error');
  }
}

function renderInventory() {
  const lows = state.config.filter(i => getBalance(i.id) <= Number(i.minThreshold || 0));
  document.getElementById('lowStockList').innerHTML = lows.length
    ? lows.map(i => `<div>• <b>${i.name}</b>: ${getBalance(i.id)} ${i.unit} left (min ${i.minThreshold})</div>`).join('')
    : '<div class="text-emerald-700 font-semibold">All items stocked!</div>';

  document.getElementById('fullInventoryList').innerHTML = state.config.map(i => {
    const bal = getBalance(i.id);
    const isLow = bal <= Number(i.minThreshold || 0);
    return `
      <div class="bg-white rounded-xl p-3 shadow-sm flex items-center justify-between">
        <div>
          <div class="font-bold text-sm">${i.name}</div>
          <div class="text-[11px] text-stone-500">${i.category} • Min: ${i.minThreshold} ${i.unit}</div>
        </div>
        <div class="flex items-center gap-3">
          <span class="font-extrabold text-base ${isLow ? 'text-red-600' : 'text-emerald-700'}">${bal} ${i.unit}</span>
          <button onclick="openModal('${i.id}')" class="bg-amber-900 text-white text-xs px-3 py-1.5 rounded-lg">Update</button>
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
    await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    document.getElementById('expAmount').value = '';
    document.getElementById('expNote').value = '';
    await refreshData();
  } catch {
    alert('Could not save expense.');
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
            <div class="font-semibold">${e.category} <span class="text-xs text-stone-400">(${e.paidBy})</span></div>
            <div class="text-[11px] text-stone-500">${e.description || '-'} • ${String(e.timestamp).slice(11, 16)}</div>
          </div>
          <div class="font-bold text-stone-900">₹${e.amount}</div>
        </div>`).join('')
    : '<div class="py-4 text-center text-xs text-stone-400">No expenses logged today.</div>';
}

function unlockAdmin() {
  if (document.getElementById('adminPinInput').value === ADMIN_PIN) {
    state.adminUnlocked = true;
    document.getElementById('adminLockCard').classList.add('hidden');
    document.getElementById('adminPanel').classList.remove('hidden');
  } else {
    alert('Wrong PIN');
  }
}

function lockAdmin() {
  state.adminUnlocked = false;
  document.getElementById('adminPinInput').value = '';
  document.getElementById('adminLockCard').classList.remove('hidden');
  document.getElementById('adminPanel').classList.add('hidden');
}

document.getElementById('addItemForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    action: 'addConfigItem',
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
    await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    e.target.reset();
    await refreshData();
  } catch {
    alert('Failed to add item.');
  }
});

function renderRecentLogs() {
  const recent = [...state.stock].reverse().slice(0, 15);
  document.getElementById('recentLogList').innerHTML = recent.length
    ? recent.map(r => `
        <div class="py-2 flex justify-between">
          <div>
            <b>${r.itemName}</b> (${r.action} ${r.qty} ${r.unit})
            <div class="text-[10px] text-stone-400">${r.timestamp} • ${r.updatedBy}</div>
          </div>
          <span class="font-bold ${r.action === 'IN' ? 'text-emerald-600' : 'text-red-600'}">${r.action}</span>
        </div>`).join('')
    : '<div class="py-3 text-center text-stone-400">No stock entries yet.</div>';
}

init();
