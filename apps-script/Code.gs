const SS = SpreadsheetApp.getActiveSpreadsheet();

function doGet() {
  const config = sheetToJson('Config');
  const stock = sheetToJson('Stock');
  const expenses = sheetToJson('Expenses');
  return jsonResponse({ ok: true, config, stock, expenses });
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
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
  }
}

function sheetToJson(name) {
  const sheet = SS.getSheetByName(name);
  if (!sheet) return [];
  const rows = sheet.getDataRange().getValues();
  if (rows.length < 2) return [];
  const headers = rows[0];
  return rows.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
