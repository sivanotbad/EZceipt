# EZceipt — Multilingual Receipt & Expense Agent

**EZceipt** is a production-ready AI Expense & Receipt Agent built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **Google Gemini 2.5 Flash (`@google/genai`)**, and the **Frankfurter FX API**.

---

## The Problem

Finance teams and travelers deal with receipts in multiple languages, currencies, and varying print quality. Naive LLM wrappers often:
- **Hallucinate missing numbers** on blurry or cropped receipts.
- **Miscompute currency conversions** using LLM arithmetic instead of historical market rates.
- **Miss duplicate submissions, math mismatches, or policy violations** across a batch.

**EZceipt** separates **AI perception** from **deterministic financial logic**:
1. **Gemini 2.5 Flash Structured Outputs** extracts fields and per-field confidence (`high`, `medium`, `low`) with strict instructions to return `null` rather than guess illegible values.
2. **Deterministic TypeScript Engines** handle historical FX conversion (Frankfurter API), SHA-256 + signature deduplication, math verification, policy enforcement, and CSV/PDF reporting.

---

## Architecture

```text
app/
├── api/
│   ├── parse-receipt/route.ts   # Gemini 2.5 Flash multimodal structured extraction
│   └── chat/route.ts            # Grounded Spending Q&A with [R#] citations
├── layout.tsx                   # EZceipt metadata & global layout
└── page.tsx                     # Main interactive dashboard
components/
├── KpiCharts.tsx                # 4 KPI cards + Spend by Category & Week bar charts
├── ReceiptCard.tsx              # Human-in-the-loop editable card + confidence colors
└── SpendingChat.tsx             # Grounded Q&A drawer with clickable [R#] pills
lib/
├── fx.ts                        # Frankfurter API historical FX + JS multiplication
├── validator.ts                 # Batch duplicate, math, readability & policy checks
└── exporter.ts                  # Branded ezceipt-report.csv & ezceipt-report.pdf
types/
└── receipt.ts                   # ReceiptData, SpendingPolicy, ConfidenceLevel types
scripts/
└── generate-samples.mjs         # Generates 5 PNG test receipts in public/samples/
```

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env.local` and add your Gemini API key:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   GEMINI_API_KEY=your_key_here
   ```

3. **Run the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

4. **Production build**
   ```bash
   npm run build
   npm start
   ```

---

## Sample Test Receipts (`public/samples/`)

Click **"Load Sample Receipts"** in the dashboard to test all 5 scenarios at once (or regenerate them anytime with `node scripts/generate-samples.mjs`):

| File | Scenario | Expected Behavior |
| --- | --- | --- |
| `01_bistro_paris_eur.png` | French café receipt (`Le Petit Bistro`, `2026-11-18`, `48.50 EUR`, includes `Vin Rouge`) | Extracts French items, converts EUR → target currency using historical rate, flags `policy_violation` for restricted keyword (`wine`). |
| `02_tokyo_shinkansen_jpy.png` | Japanese rail receipt (`JR Central Shinkansen`, `2026-11-20`, `14170 JPY`) | Extracts JPY travel expense and converts to target currency via Frankfurter API. |
| `03_blurry_damaged_receipt.png` | Low-contrast, blurred, cropped receipt | Sets `isUnreadable: true`, leaves missing fields `null` with `low` confidence, flags `unreadable` and `missing_fields`. |
| `04_bistro_paris_duplicate.png` | Byte-for-byte copy of #1 | Triggers `duplicate` flag via browser SHA-256 hash match. |
| `05_hardware_math_error.png` | `100.00` subtotal + `8.00` tax, printed total `125.00 USD` | Triggers `math_mismatch` flag (`108.00 != 125.00`). |
