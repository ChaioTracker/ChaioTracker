# Chaio Tracker

A fast mobile app for running a tea shop. Workers record sales, expenses, stock and the daily closing. Owners also see best sellers, peak hours, profit and what to buy.

- **App:** GitHub Pages (free). Opens and records entries even without internet.
- **Data:** a private Google Sheet, reached only through `apps-script/Code.gs` (free).
- **Access:** only phones an owner has approved. Each person logs in with just their own PIN, set by an owner.

**Never put a PIN, phone code or shop data in this repository. It is public.**

## Set up

1. Open the Google Sheet, then **Extensions → Apps Script**. Replace everything in `Code.gs` with `apps-script/Code.gs` from here and save.
2. Choose **setup** in the function list, press **Run** and allow the permissions. Google shows a tick box for each one, so tick them all. It adds the tabs it needs and keeps your existing rows.
3. Copy the **owner code** from the Execution log. It works once, for 24 hours. Treat it like a password.
4. **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy.** Keep *Execute as: Me* and *Who has access: Anyone*. The script itself refuses phones that are not approved. The web address stays the same.
5. Open the app, enter the owner code, then choose your name and a 6 to 8 digit PIN.
6. In **More**, add supplies (milk, sugar, cups), what you make (tea, coffee), stock you sell (sutta, biscuits), workers, then their phones. Tea and coffee are sold but never counted as stock.

If you create a new deployment, put its web address in `API` at the top of `js/app.js`.

## Permissions the script asks for

| Permission | Why |
| --- | --- |
| Google Sheets | Save and read shop data, and make a backup copy every Sunday |
| Send email as you | Daily, weekly and monthly reports, only to the address in Shop settings |
| Run when you are not present | The 8 am job for reports, checks and backups |

Backup copies are not deleted automatically. Remove old ones from Google Drive when you like.

## Good to know

- **Lost phone or worker leaving:** More → Phones or Workers → switch off.
- **All owners locked out:** run `newOwnerCode` in Apps Script and use the new code on your phone.
- **No weekly emails or backups:** run `dailyJob` in Apps Script and tick every permission box.
- **Closing after midnight:** up to 4 am counts as the day before.
- **Editing the Sheet by hand:** prices and names are safe to edit. Do not change `id` columns or the header row.
- **After changing `Code.gs`:** repeat step 4.
- **After changing the app:** raise the `v=` numbers in `index.html` and `sw.js`, and the cache name in `sw.js`.
