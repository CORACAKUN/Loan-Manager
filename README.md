# Loan Manager

Loan Manager is a static, browser-based loan tracking app for personal loans. It helps track loan balances, scheduled installments, due dates, payment history, and JSON backups without a backend or database.

The app runs from plain HTML, CSS, and JavaScript. Records are saved in the current browser using `localStorage`.

## Features

- Add, edit, view, and delete loan records.
- Track loan amount, installment amount, optional monthly interest, term, start month, due day, and payment frequency.
- Support monthly and weekly payment schedules.
- Record individual payments with date, amount, method, and note.
- View payment history per loan.
- Track paid installments against total installments.
- See summary totals for:
  - total loans
  - remaining scheduled amount
  - paid amount
  - monthly outgoing estimate
  - overdue loans
  - due-this-month loans
  - fully paid loans
  - scheduled total
- View a six-month payment outlook.
- Search loans by name.
- Filter loans by status.
- Sort by next due date, highest remaining balance, progress, newest, or name.
- Switch between table and card views.
- Export all loan data to JSON.
- Import loan data from JSON.
- Automatically downloads a backup before resetting saved browser data.
- Migrates older `loan_management_records_v1` browser data into the current `loan_management_records_v2` format.

## Tech Stack

- HTML5
- CSS3
- Vanilla JavaScript
- Bootstrap 5 from CDN
- Font Awesome from CDN
- Browser `localStorage`

There is no build step, package manager, server, or framework required.

## Project Structure

```text
Loan-Manager/
|-- index.html
|-- styles.css
|-- script.js
|-- README.md
`-- loan-management-data-2026-08-07.json
```

| File | Purpose |
| --- | --- |
| `index.html` | Main app markup and modal structure. |
| `styles.css` | App layout, responsive styling, cards, tables, modals, and status styles. |
| `script.js` | Loan state, calculations, rendering, import/export, and event handlers. |
| `loan-management-data-2026-08-07.json` | Example/exported loan data backup. Treat this as user data. |

## Getting Started

### Option 1: Open Directly

Open `index.html` in a modern browser.

### Option 2: Serve Locally

If your browser blocks any local-file behavior, serve the folder with a simple static server.

```powershell
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

## Usage

### Add a Loan

1. Click **Add Loan**.
2. Enter the loan name, loan amount, payment amount, term, start month, and due day.
3. Choose monthly or weekly payment frequency.
4. Optionally enter a monthly interest percentage.
5. Enter existing paid installments if the loan is already in progress.
6. Click **Save Loan**.

### Record a Payment

1. Click **Pay** on a loan.
2. Enter the payment date and amount.
3. Optionally enter the payment method and note.
4. Click **Save Payment**.

Payments are stored as dated payment history entries. The app also updates the paid installment count up to the configured loan term.

### View and Edit Loans

- Use **View** to open a detailed loan modal.
- Use **Edit** to update loan details.
- Use **Delete** to remove a loan after confirmation.
- Use the payment history delete button to remove a specific payment entry.

### Search, Filter, and Sort

The saved loan list can be narrowed by:

- search text
- status filter
- sort order
- table or card view

Available statuses are:

- `Active`
- `Due This Month`
- `Overdue`
- `Fully Paid`

## Data Storage

Loan records are stored in browser `localStorage` under:

```text
loan_management_records_v2
```

Older data from this key is also supported and migrated:

```text
loan_management_records_v1
```

Because storage is browser-local:

- Data is not synced between devices.
- Data is not synced between different browsers.
- Clearing browser site data can delete records.
- Private/incognito windows may delete records when closed.

Export JSON backups regularly if the data matters.

## Backup and Restore

### Export

Click **Export** to download a JSON backup of all saved loans.

The exported file uses this naming pattern:

```text
loan-management-data-YYYY-MM-DD.json
```

### Import

Click **Import** and select a JSON backup file.

The file must contain an array of loan records. Imported records are validated and normalized before being saved.

### Reset

Click **Reset** to clear saved browser data. If records exist, the app downloads a backup before clearing `localStorage`.

## Calculation Notes

The app uses installment-based tracking.

- Total installments are calculated from the term and payment frequency.
- Scheduled total is `payment amount x total installments`.
- Paid total is the sum of recorded payment entries.
- Remaining scheduled amount is `scheduled total - paid total`.
- If monthly interest is blank or `0`, the app treats the scheduled total as the total obligation.
- If monthly interest is provided, the app estimates remaining principal by applying the period interest rate before each paid installment.
- Weekly interest is estimated as monthly interest divided by `4`.
- Monthly outgoing estimate counts weekly payments as `payment amount x 4`.

This is a practical tracker, not an amortization-grade accounting system. Use official lender statements for legal, tax, or financial decisions.

## JSON Data Shape

Each loan record follows this general structure:

```json
{
  "id": "uuid",
  "loanName": "Motorcycle Loan",
  "loanAmount": 10000,
  "monthlyPayment": 1000,
  "interestRate": 0,
  "paymentFrequency": "monthly",
  "termValue": 12,
  "termUnit": "month",
  "paymentMonth": "2026-08",
  "paymentDay": 15,
  "paymentsMade": 2,
  "payments": [
    {
      "id": "uuid",
      "date": "2026-08-15",
      "amount": 1000,
      "method": "Cash",
      "note": "Reference number or reminder",
      "createdAt": "2026-08-15T00:00:00.000Z"
    }
  ],
  "createdAt": "2026-08-01T00:00:00.000Z",
  "updatedAt": "2026-08-15T00:00:00.000Z"
}
```

Accepted values:

- `paymentFrequency`: `monthly` or `weekly`
- `termUnit`: `month`, `year`, or `week`
- `paymentMonth`: `YYYY-MM`
- payment dates: `YYYY-MM-DD`

## Browser Support

Use a modern browser with support for:

- `localStorage`
- `crypto.randomUUID`
- modern JavaScript syntax
- HTML date and month inputs

Current Chrome, Edge, Firefox, and Safari versions should work.

## Development

No dependencies are installed locally. Edit the static files directly:

- update markup in `index.html`
- update styles in `styles.css`
- update app behavior in `script.js`

After making changes, refresh the browser page.

## Notes

- The app formats currency as `PHP`.
- Dates are displayed with the `en-PH` locale.
- Bootstrap and Font Awesome are loaded from public CDNs, so icons and Bootstrap styling require internet access on first load.
- The JSON backup file in the repo may contain real or sample loan data. Review it before sharing the repository publicly.
