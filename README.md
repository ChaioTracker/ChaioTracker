# Chaio Stock & Daily Expense Tracker

A lightweight, mobile-first static web app built for **Chaio** to track daily stock (`IN` / `OUT`), low-stock restock alerts, daily expenses (`Cash` / `UPI`), and Sutta/item catalog pricing.

- **Frontend:** Static HTML + Tailwind CSS (CDN) + Vanilla JS (hosted free on **GitHub Pages**)
- **Backend / Database:** **Google Sheets + Google Apps Script** Web App (100% free, syncs across phones)
- **Language Support:** `EN` / `हिंदी` toggle in the top bar for **Murari's Quick Log tab** (all entries saved to Google Sheets remain in **English**)
- **Timestamps:** Automatic IST (`Asia/Kolkata`) timestamp and date recorded for every stock and expense entry.

---

## Folder Structure

```text
chaio-tracker/
├── index.html              # Mobile-first UI (4 bottom tabs)
├── css/
│   └── style.css           # Minimal mobile styling helpers
├── js/
│   └── app.js              # App logic, Google Sheets API sync, Hindi toggle
├── apps-script/
│   └── Code.gs             # Google Apps Script backend code
└── README.md               # Setup & deployment guide
```

---

## Step-by-Step Setup Guide

### 1. Create the Google Sheet
1. Go to [Google Sheets](https://sheets.google.com) and create a new spreadsheet named **`Chaio Tracker`**.
2. Create **3 tabs** at the bottom with these **exact names** and Row 1 column headers:

#### Tab 1: `Config`
| id | name | category | unit | packSize | costPrice | sellPrice | minThreshold | active |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |

#### Tab 2: `Stock`
| id | timestamp | date | itemId | itemName | category | action | qty | unit | updatedBy | note |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |

#### Tab 3: `Expenses`
| id | timestamp | date | category | description | amount | paidBy | updatedBy |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |

---

### 2. Deploy the Google Apps Script Backend
1. In your Google Sheet, click **Extensions → Apps Script**.
2. Delete any default code in `Code.gs`.
3. Copy and paste the contents of `apps-script/Code.gs` from this folder.
4. Click **Save** (`Ctrl+S`).
5. Click **Deploy → New deployment**:
   - Select type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Click **Deploy**, authorize permissions if prompted, and copy the generated **Web App URL** (`https://script.google.com/macros/s/.../exec`).

---

### 3. Configure the Frontend
1. Open `js/app.js`.
2. Replace `YOUR_APPS_SCRIPT_URL_HERE` with your Web App URL:
   ```javascript
   const API_URL = 'https://script.google.com/macros/s/YOUR_ID/exec';
   ```
3. Set the Admin PIN in Apps Script, not in this code (the repository is public): **Project Settings (gear) → Script Properties → Add script property**, name `ADMIN_PIN`, value your PIN. Admin stays locked until this is set.

---

### 4. Host on GitHub Pages (Free)
1. Create a new repository on GitHub (e.g. `chaio-tracker`).
2. Upload the contents of this folder (`index.html`, `css/`, `js/`, `README.md`, and optionally `apps-script/`).
3. Go to **Repository Settings → Pages**.
4. Under **Build and deployment → Source**, select **Deploy from a branch** → branch **`main`** / folder **`/ (root)`** → click **Save**.
5. Wait ~1 minute and open your live URL: `https://<your-username>.github.io/chaio-tracker/`

---

### 5. Use on Mobile (Add to Home Screen)
1. Open the live GitHub Pages link in Chrome (Android) or Safari (iOS) on your phone and Murari's phone.
2. Tap the browser menu (**⋮** or Share icon) → **Add to Home Screen**.
3. Open the app from the home screen like a native app.

### Adding New Items / Sutta Brands
1. Tap the **Admin** tab (`⚙`).
2. Enter your PIN (the `ADMIN_PIN` script property).
3. Fill in the item name, category (`Sutta`, `Tea/Coffee`, `Cups`, `Biscuits`, `Raw Material`), unit, pack size, buy/sell price, and low-stock alert threshold.
4. Tap **+ Save Item to Sheet** — it immediately appears as a tap tile on Murari's Quick Log screen.

### Admin: Stock and Entries
- **Add / Remove Stock:** pick the item, enter a quantity and optional note. You cannot remove more than is left.
- **Delete an entry:** tap **Delete** next to a stock or expense entry, then tap **Sure?**. Balances update straight away. This removes the row from the Google Sheet.

After changing `apps-script/Code.gs`, go to **Deploy → Manage deployments → Edit → New version → Deploy** so the Web App URL stays the same.
