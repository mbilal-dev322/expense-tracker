# Expense Tracker browser extension

A Manifest V3 extension for quick expense entry and at-a-glance monthly spending, budgets and recent expenses. It talks to the Expense Tracker API (`/api/...`).

## Load unpacked

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this `extension/` folder.
4. Open the popup, enter your server URL (for example `http://127.0.0.1:3000` or your deployed app URL), and sign in with your Expense Tracker account.

Chrome asks for permission the first time you connect to a server other than `localhost:3000` or `127.0.0.1:3000`.

## Features

- Sign in / sign out; server URL stored in `chrome.storage.sync`, token and username in `chrome.storage.local`.
- This month, all-time and expense-count stats.
- Monthly budget progress with over-budget warning.
- Quick add expense (title, amount, date, category, notes) and delete recent expenses.
- Options page (`chrome://extensions` → Details → Extension options) to change the server URL or sign out.

## Notes

- The extension needs the server to allow the extension origin. The bundled Django API allows authenticated token requests from other origins; if you restrict CORS in deployment, allow `chrome-extension://` origins.
- Reload the extension from `chrome://extensions` after changing files in this folder.
