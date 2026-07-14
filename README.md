# PWFMS Frontend

Deployable static frontend for the Pure Sachet Water Factory Management System.

## What It Connects To

This frontend talks to the backend API:

```text
https://pwfms-realbackend.onrender.com
```

Your deployed backend URL is:

```text
https://pwfms-realbackend.onrender.com
```

You can paste the backend URL on the login screen.

If the login screen still shows `http://localhost:4000`, replace it with:

```text
https://pwfms-realbackend.onrender.com
```

The browser remembers the last API URL you used.

Deploy the backend update first, then redeploy this frontend. The frontend expects these backend routes:

```text
PATCH /sales-orders/:id/cancel
PATCH /sales-orders/:id/close-dispatch
PATCH /sales-orders/:id/credit-payment
GET /reports/daily-sales
GET /reports/user-activity
```

## Demo Login

```text
admin / 1234
warehouse / 1234
sales / 1234
operator / 1234
```

## Local Preview

From this folder:

```bash
python -m http.server 8800
```

Then open:

```text
http://localhost:8800
```

## Deploy On Netlify

1. Push this folder to GitHub.
2. Create a Netlify site from GitHub.
3. Set publish directory to:

```text
outputs/pwfms-frontend
```

4. No build command is needed.

## Deploy On Render Static Site

1. Create **New Static Site**.
2. Connect GitHub repo.
3. Set root directory to:

```text
outputs/pwfms-frontend
```

4. Build command:

```text
echo static
```

5. Publish directory:

```text
.
```

## Optional Hardcoded API URL

Edit `config.js`:

```js
window.PWFMS_API_URL = "https://your-pwfms-backend.onrender.com";
```

## Latest Role Rules

- Admin can monitor every module and view daily sales.
- Sales manager sees sales/order work and daily sales, not raw material operations.
- Warehouse manager sees inventory, raw materials, production receipts, and order fulfillment.
- Machine operator sees raw material requests/returns and production only.

## Dispatch Driver Flow

1. Sales manager raises a dispatch driver order.
2. Warehouse manager fulfills the order, which releases bags to the driver.
3. The order becomes `dispatched`, not sold.
4. At day end, sales manager closes the driver report with:
   - Cash sold bags
   - Credit sold bags
   - Returned bags
   - Damaged bags
   - Destroyed/linkage bags
5. The system updates warehouse stock, cash sales, credit sales, and outstanding credit.
6. Later credit collection is recorded using **Redeem credit**.
