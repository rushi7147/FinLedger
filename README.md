# FinLedger — Classic Modern Personal Expense Tracker with UPI Integration

A production-oriented, full-stack personal expense tracker with integer-paise monetary precision, NPCI-standard UPI Intent / Deep Linking & QR payments, HMAC-signed payment gateway webhook verification, OCR receipt scanning, voice expense entry, financial analytics, and multi-format exports (Excel, PDF, CSV).

---

## Architecture & Tech Stack

- **Frontend (`client/`)**: React 19, Vite, Tailwind CSS v4, React Router, Recharts, Lucide React, Axios, `qrcode.react`
- **Backend (`server/`)**: Node.js, Express.js, JWT Authentication, `bcryptjs`, Zod validation, Helmet, CORS, Express Rate Limit, Multer, Tesseract.js (OCR), QRCode
- **Database (`server/prisma/`)**: SQLite with Prisma ORM (foreign keys & WAL enabled, integer paise storage)
- **Exports**: `exceljs` (5-sheet formatted `.xlsx`), `pdfkit` (vector chart + printable `.pdf`), `json2csv` (`.csv`)

---

## Project Structure

```
expense-tracker/
├── client/
│   ├── src/
│   │   ├── components/    # Reusable UI modals, badges, protected routes
│   │   ├── context/       # AuthContext & ToastContext
│   │   ├── layouts/       # Responsive DashboardLayout with sidebar & notifications
│   │   ├── pages/         # Dashboard, Transactions, Wallets, Merchants/UPI, Reports, etc.
│   │   ├── services/      # Axios API client with JWT interceptors
│   │   └── utils/         # INR currency formatters & voice transcript parser
│   └── vercel.json
├── server/
│   ├── config/            # Environment config, Prisma singleton, default categories
│   ├── controllers/       # Route handlers per domain
│   ├── middleware/        # JWT auth, Zod validation, Multer receipt upload, error handler
│   ├── prisma/            # schema.prisma, migrations, optional seed.js
│   ├── routes/            # Modular Express REST routers
│   ├── services/          # Exports, OCR, AI Assistant, Recurring engine, Notifications
│   ├── utils/             # Integer paise helpers, UPI URI & HMAC webhook verifier
│   └── server.js
├── .env.example
└── README.md
```

---

## Local Setup & Installation

### 1. Prerequisites
- Node.js 20+ and npm 10+

### 2. Configure Environment Variables
Copy `.env.example` to `server/.env` and customize secrets:
```bash
cp .env.example server/.env
```

### 3. Setup Backend & Database
```bash
cd server
npm install
npx prisma generate
npx prisma migrate deploy
```

#### Optional: Seed Demo Data
If you want sample data for evaluation (creates `demo@finledger.in` / `Demo@1234`):
```bash
npm run prisma:seed
```

Start the backend server:
```bash
npm run dev
# Server runs at http://localhost:5000
```

### 4. Setup Frontend
```bash
cd client
npm install
npm run dev
# Frontend runs at http://localhost:5173
```

---

## UPI Payment Integration Design

- **Standard UPI URI**: Generates `upi://pay?pa=<upiId>&pn=<name>&am=<amount>&cu=INR&tr=<trRef>&tn=<note>`, plus app-specific URIs (`tez://`, `phonepe://`, `paytmmp://`, `bhim://`, and Android `intent://` links) and scannable QR codes.
- **Honest Verification Lifecycle**:
  - Launching a UPI app or returning to the browser **never** marks a payment as successful.
  - Payment attempts are stored separately in `PaymentAttempt` (`PENDING`, `VERIFICATION_REQUIRED`, `SUCCESS`, `FAILED`, `CANCELLED`).
  - Manual UTR entry (`POST /api/payments/:id/utr`) sets status to `VERIFICATION_REQUIRED` for reconciliation — it is never treated as automatically verified.
  - Automatic verification uses `POST /api/payments/webhook` protected by `x-upi-signature` (HMAC-SHA256 using `UPI_WEBHOOK_SECRET`).
  - Duplicate payment attempts are prevented via `trRef` uniqueness and `idempotencyKey`.

---

## Deployment Guide

### Frontend (Vercel)
1. Import the repository into Vercel and set the **Root Directory** to `client`.
2. Build Command: `npm run build` | Output Directory: `dist`.
3. Set environment variable:
   - `VITE_API_URL=https://your-backend-domain.up.railway.app/api`
4. `client/vercel.json` is preconfigured for client-side React Router rewrites.

### Backend & SQLite (Railway / Persistent Node Host)
1. Deploy the `server/` directory as a **single-instance** Node.js service (`npm start`).
2. Attach a **persistent volume** (e.g., mounted at `/data`) so the SQLite database survives restarts/redeploys.
3. Configure environment variables:
   - `NODE_ENV=production`
   - `PORT=5000`
   - `CLIENT_URL=https://your-vercel-app.vercel.app`
   - `DATABASE_URL=file:/data/expense_tracker.db`
   - `JWT_SECRET=<strong-64-char-random-secret>`
   - `UPI_WEBHOOK_SECRET=<strong-webhook-signing-secret>`
4. Run `npx prisma migrate deploy` during release/start so schema migrations apply safely.

> **Important Concurrency Note**: SQLite requires a single coordinated writer instance. Do not scale SQLite horizontally across multiple ephemeral containers with separate local files.

### Future Migration Path to PostgreSQL
When scaling beyond single-node SQLite concurrency:
1. Update `datasource db { provider = "postgresql" url = env("DATABASE_URL") }` in `server/prisma/schema.prisma`.
2. Remove SQLite `PRAGMA` statements in `server/config/prisma.js`.
3. Generate fresh PostgreSQL migrations with `npx prisma migrate dev` and connect a managed PostgreSQL instance.
