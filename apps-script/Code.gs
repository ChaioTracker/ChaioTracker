const SS = SpreadsheetApp.getActiveSpreadsheet();

// These need the admin PIN. The PIN is kept in Project Settings > Script Properties
// as ADMIN_PIN, never in code, because the GitHub repository is public.
const ADMIN_ACTIONS = ['verifyPin', 'addConfigItem', 'deleteEntry'];
const DELETABLE_SHEETS = ['Stock', 'Expenses'];
const MAX_PIN_FAILS = 10;

function doGet() {
  const config = sheetToJson('Config');
  const stock = sheetToJson('Stock');
  const expenses = sheetToJson('Expenses');
  return jsonResponse({ ok: true, config, stock, expenses });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const data = JSON.parse(e.postData.contents);
    // One write at a time, so ids stay unique and row numbers can't shift mid-delete
    lock.waitLock(15000);

    if (ADMIN_ACTIONS.indexOf(data.action) !== -1) {
      const pinError = checkAdminPin(data.pin);
      if (pinError) return jsonResponse({ ok: false, error: pinError, pinError: true });
    }
    if (data.action === 'verifyPin') return jsonResponse({ ok: true });
    if (data.action === 'deleteEntry') return deleteEntry(data.sheet, data.id);

    const now = new Date();
    const timestamp = Utilities.formatDate(now, 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss');
    const date = Utilities.formatDate(now, 'Asia/Kolkata', 'yyyy-MM-dd');
    const id = String(now.getTime());

    if (data.action === 'addStock') {
      const sheet = SS.getSheetByName('Stock');
      sheet.appendRow([
        id,
        timestamp,
        date,
        data.itemId,
        data.itemName,
        data.category,
        data.type, // IN or OUT
        Number(data.qty),
        data.unit,
        data.updatedBy || 'Murari',
        data.note || ''
      ]);
      return jsonResponse({ ok: true, id, timestamp, date });
    }

    if (data.action === 'addExpense') {
      const sheet = SS.getSheetByName('Expenses');
      sheet.appendRow([
        id,
        timestamp,
        date,
        data.category,
        data.description || '',
        Number(data.amount),
        data.paidBy || 'Cash',
        data.updatedBy || 'Murari'
      ]);
      return jsonResponse({ ok: true, id, timestamp, date });
    }

    if (data.action === 'addConfigItem') {
      const sheet = SS.getSheetByName('Config');
      const itemId = 'item_' + id;
      sheet.appendRow([
        itemId,
        data.name,
        data.category,
        data.unit,
        Number(data.packSize) || 1,
        Number(data.costPrice) || 0,
        Number(data.sellPrice) || 0,
        Number(data.minThreshold) || 0,
        'TRUE'
      ]);
      return jsonResponse({ ok: true, itemId });
    }

    return jsonResponse({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

// Returns an error message, or '' when the PIN is right
function checkAdminPin(pin) {
  const saved = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  if (!saved) return 'Admin PIN is not set. Add ADMIN_PIN in Apps Script > Project Settings > Script Properties.';
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('pinFails')) || 0;
  if (fails >= MAX_PIN_FAILS) return 'Too many wrong PINs. Try again in 10 minutes.';
  if (String(pin) !== String(saved).trim()) {
    cache.put('pinFails', String(fails + 1), 600);
    return 'Wrong PIN';
  }
  cache.remove('pinFails');
  return '';
}

function deleteEntry(sheetName, id) {
  if (DELETABLE_SHEETS.indexOf(sheetName) === -1) return jsonResponse({ ok: false, error: 'Cannot delete from this sheet' });
  if (!id) return jsonResponse({ ok: false, error: 'Missing entry id' });
  const sheet = SS.getSheetByName(sheetName);
  const rows = sheet.getDataRange().getValues();
  const idCol = rows[0].indexOf('id');
  for (let r = 1; r < rows.length; r++) {
    if (String(rows[r][idCol]) === String(id)) {
      sheet.deleteRow(r + 1);
      return jsonResponse({ ok: true, deleted: String(id) });
    }
  }
  return jsonResponse({ ok: false, error: 'Entry not found. It may already be deleted.' });
}

function sheetToJson(name) {
  const sheet = SS.getSheetByName(name);
  if (!sheet) return [];
  const rows = sheet.getDataRange().getValues();
  if (rows.length < 2) return [];
  const headers = rows[0];
  const tz = SS.getSpreadsheetTimeZone();
  return rows.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = cellValue(h, row[i], tz));
    return obj;
  });
}

// Sheets turns date text into Date objects, which JSON would send as UTC (the previous day in IST)
function cellValue(header, value, tz) {
  if (!(value instanceof Date)) return value;
  return Utilities.formatDate(value, tz, header === 'date' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm:ss');
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
