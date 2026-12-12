<<<<<<< HEAD
# EZceipt — Multilingual Receipt & Expense Agent (Streamlit)

**EZceipt** is a production-ready AI Expense & Receipt Agent built with **Python**, **Streamlit**, **Google Gemini 2.5 Flash (`google-genai`)**, **Pydantic v2**, and the **Frankfurter FX API**, structured for zero-friction deployment on **Streamlit Community Cloud**.

---

## Architecture

```text
app.py                          # Main Streamlit dashboard & Grounded Spending Q&A
ezceipt_core/
├── models.py                   # Pydantic v2 schemas (ReceiptExtraction, ReceiptRecord, SpendingPolicy)
├── gemini_client.py            # Gemini 2.5 Flash Structured Outputs & grounded Q&A
├── fx_engine.py                # Deterministic historical FX via Frankfurter API
├── validator.py                # Batch SHA-256 deduplication, math, readability & policy checks
└── exporter.py                 # CSV (pandas) & PDF (fpdf2) report generators
scripts/
└── generate_samples.py         # Generates 5 PNG test receipts in samples/ using Pillow
samples/                        # 5 pre-generated PNG test receipts
requirements.txt                # Pure Python dependencies (zero system packages)
.streamlit/config.toml          # Clean light theme for Streamlit Community Cloud
```

---

## Local Setup

1. **Create a virtual environment & install dependencies**
   ```bash
   python -m venv .venv
   # Windows:
   .venv\Scripts\activate
   # macOS/Linux:
   source .venv/bin/activate

   pip install -r requirements.txt
   ```

2. **Configure `GEMINI_API_KEY`**
   Add your key to `.streamlit/secrets.toml` (recommended for Streamlit):
   ```toml
   GEMINI_API_KEY = "your_key_here"
   ```
   Or set `GEMINI_API_KEY` in `.env.local` or your environment variables.

3. **Run the app**
   ```bash
   streamlit run app.py
   ```

---

## Deploy on Streamlit Community Cloud

1. Push this repository to GitHub.
2. Go to [share.streamlit.io](https://share.streamlit.io) and click **New app**.
3. Select your repository, branch, and set **Main file path** to `app.py`.
4. Open **Advanced settings → Secrets** and add:
   ```toml
   GEMINI_API_KEY = "your_key_here"
   ```
5. Click **Deploy** — `requirements.txt` contains only pure-Python wheels, so deployment requires zero `packages.txt` system dependencies.

---

## Sample Test Receipts (`samples/`)

Click **"✨ Load Sample Receipts"** in the dashboard to test all 5 scenarios (or regenerate them anytime with `python scripts/generate_samples.py`):

| File | Scenario | Expected Behavior |
| --- | --- | --- |
| `01_bistro_paris_eur.png` | French café receipt (`Le Petit Bistro`, `2026-11-18`, `48.50 EUR`, includes `Vin Rouge`) | Extracts French items, converts EUR → target currency, flags `policy_violation` for restricted keyword (`wine`). |
| `02_tokyo_shinkansen_jpy.png` | Japanese rail receipt (`JR Central Shinkansen`, `2026-11-20`, `14170 JPY`) | Extracts JPY travel expense and converts via Frankfurter historical FX. |
| `03_blurry_damaged_receipt.png` | Low-contrast, blurred, cropped receipt | Sets `is_unreadable: true`, leaves missing fields `null` with `low` confidence, flags `unreadable` & `missing_fields`. |
| `04_bistro_paris_duplicate.png` | Byte-for-byte copy of #1 | Triggers `duplicate` flag via SHA-256 hash match. |
| `05_hardware_math_error.png` | `100.00` subtotal + `8.00` tax, printed total `125.00 USD` | Triggers `math_mismatch` flag (`108.00 != 125.00`). |
=======
# EZceipt
>>>>>>> 73cfa0c9469d1076d6a1a8111b212d0efa12bc6d
