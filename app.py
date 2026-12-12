from __future__ import annotations

import hashlib
import mimetypes
import os
import re
from datetime import datetime
from pathlib import Path
from typing import Optional

import pandas as pd
import streamlit as st

from ezceipt_core.exporter import export_to_csv, export_to_pdf
from ezceipt_core.fx_engine import convert_currency
from ezceipt_core.gemini_client import answer_spending_question, parse_receipt
from ezceipt_core.models import (
    ConfidenceLevel,
    ReceiptCategory,
    ReceiptRecord,
    SpendingPolicy,
)
from ezceipt_core.validator import DEFAULT_POLICY, validate_receipts

st.set_page_config(
    page_title="EZceipt — Multilingual Receipt & Expense Agent",
    page_icon="🧾",
    layout="wide",
)

TARGET_CURRENCIES = ["USD", "EUR", "GBP", "INR", "JPY", "CAD", "AUD"]
CATEGORIES: list[ReceiptCategory] = [
    "Meals",
    "Travel",
    "Lodging",
    "Software",
    "Office Supplies",
    "Other",
]
CONFIDENCE_BADGE: dict[ConfidenceLevel, str] = {
    "high": "🟢 High",
    "medium": "🟡 Medium",
    "low": "🔴 Low",
}
SAMPLES_DIR = Path(__file__).resolve().parent / "samples"


def _resolve_api_key() -> str:
    """Resolve GEMINI_API_KEY from st.secrets, env, .env.local, or sidebar override."""
    override = st.session_state.get("api_key_override", "").strip()
    if override:
        return override

    try:
        secret_key = st.secrets.get("GEMINI_API_KEY", "")
        if secret_key:
            return str(secret_key).strip()
    except Exception:
        pass

    env_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if env_key:
        return env_key

    for env_file in (".env.local", ".env"):
        p = Path(__file__).resolve().parent / env_file
        if p.exists():
            for line in p.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if line.startswith("GEMINI_API_KEY="):
                    val = line.split("=", 1)[1].strip().strip('"').strip("'")
                    if val and val != "your_key_here":
                        return val
    return ""


def _init_state() -> None:
    if "receipts" not in st.session_state:
        st.session_state.receipts: list[ReceiptRecord] = []
    if "target_currency" not in st.session_state:
        st.session_state.target_currency = "USD"
    if "policy" not in st.session_state:
        st.session_state.policy = DEFAULT_POLICY.model_copy()
    if "next_id" not in st.session_state:
        st.session_state.next_id = 1
    if "chat_history" not in st.session_state:
        st.session_state.chat_history: list[dict[str, str]] = []
    if "highlighted_id" not in st.session_state:
        st.session_state.highlighted_id: Optional[str] = None
    if "last_errors" not in st.session_state:
        st.session_state.last_errors: list[str] = []


def _week_bucket(date_str: Optional[str]) -> str:
    if not date_str or not re.match(r"^\d{4}-\d{2}-\d{2}$", date_str):
        return "Undated"
    try:
        dt = datetime.strptime(date_str, "%Y-%m-%d")
        monday = dt - pd.Timedelta(days=dt.weekday())
        return f"Week of {monday.strftime('%Y-%m-%d')}"
    except ValueError:
        return "Undated"


def _process_file_batch(items: list[tuple[str, str, bytes]], api_key: str) -> None:
    st.session_state.last_errors = []
    if not api_key:
        st.session_state.last_errors.append(
            "GEMINI_API_KEY is not configured. Add it in Streamlit Secrets, `.env.local`, or the sidebar."
        )
        return

    target_cur = st.session_state.target_currency
    policy = st.session_state.policy
    new_records: list[ReceiptRecord] = []

    progress = st.progress(0.0, text="Starting receipt extraction...")
    for idx, (file_name, mime_type, file_bytes) in enumerate(items):
        progress.progress(
            (idx) / max(len(items), 1),
            text=f"Analyzing {idx + 1} of {len(items)}: {file_name}...",
        )
        try:
            file_hash = hashlib.sha256(file_bytes).hexdigest()
            extracted = parse_receipt(file_bytes, mime_type, api_key)
            conv_total, fx_rate, rate_date = convert_currency(
                extracted.total,
                extracted.currency,
                target_cur,
                extracted.date,
            )

            rec_id = f"R{st.session_state.next_id}"
            st.session_state.next_id += 1

            new_records.append(
                ReceiptRecord(
                    id=rec_id,
                    file_name=file_name,
                    mime_type=mime_type,
                    file_bytes=file_bytes,
                    file_hash=file_hash,
                    merchant=extracted.merchant,
                    date=extracted.date,
                    currency=extracted.currency,
                    subtotal=extracted.subtotal,
                    tax=extracted.tax,
                    total=extracted.total,
                    category=extracted.category,
                    line_items=extracted.line_items,
                    is_unreadable=extracted.is_unreadable,
                    extraction_notes=extracted.extraction_notes,
                    confidence=extracted.confidence,
                    converted_total=conv_total,
                    exchange_rate=fx_rate,
                    rate_date_used=rate_date,
                    target_currency=target_cur,
                )
            )
        except Exception as exc:
            st.session_state.last_errors.append(f"Failed to parse `{file_name}`: {exc}")

    progress.empty()

    if new_records:
        combined = st.session_state.receipts + new_records
        st.session_state.receipts = validate_receipts(combined, policy)


def _reconvert_all(new_currency: str) -> None:
    st.session_state.target_currency = new_currency
    updated: list[ReceiptRecord] = []
    for r in st.session_state.receipts:
        conv_total, fx_rate, rate_date = convert_currency(
            r.total, r.currency, new_currency, r.date
        )
        updated.append(
            r.model_copy(
                update={
                    "converted_total": conv_total,
                    "exchange_rate": fx_rate,
                    "rate_date_used": rate_date,
                    "target_currency": new_currency,
                }
            )
        )
    st.session_state.receipts = validate_receipts(updated, st.session_state.policy)


def _revalidate_all() -> None:
    st.session_state.receipts = validate_receipts(
        st.session_state.receipts, st.session_state.policy
    )


def _apply_field_edit(rec_id: str, **changes: object) -> None:
    target_cur = st.session_state.target_currency
    updated_list: list[ReceiptRecord] = []

    for r in st.session_state.receipts:
        if r.id != rec_id:
            updated_list.append(r)
            continue

        conf = r.confidence.model_copy()
        for field_name in ("merchant", "date", "currency", "subtotal", "tax", "total"):
            if field_name in changes:
                setattr(conf, field_name, "high")

        merged = r.model_copy(update={**changes, "confidence": conf})

        if any(k in changes for k in ("total", "currency", "date")):
            conv_total, fx_rate, rate_date = convert_currency(
                merged.total, merged.currency, target_cur, merged.date
            )
            merged = merged.model_copy(
                update={
                    "converted_total": conv_total,
                    "exchange_rate": fx_rate,
                    "rate_date_used": rate_date,
                    "target_currency": target_cur,
                }
            )

        updated_list.append(merged)

    st.session_state.receipts = validate_receipts(updated_list, st.session_state.policy)


def main() -> None:
    _init_state()
    api_key = _resolve_api_key()

    # ---------------- Sidebar ----------------
    with st.sidebar:
        st.markdown("## 🧾 EZceipt")
        st.caption("Multilingual Receipt & Expense Agent")
        st.divider()

        selected_currency = st.selectbox(
            "Target Currency",
            options=TARGET_CURRENCIES,
            index=TARGET_CURRENCIES.index(st.session_state.target_currency),
        )
        if selected_currency != st.session_state.target_currency:
            with st.spinner(f"Converting batch to {selected_currency}..."):
                _reconvert_all(selected_currency)
            st.rerun()

        with st.expander("⚙️ Spending Policy Rules", expanded=False):
            max_meal = st.number_input(
                f"Max Meal Limit ({st.session_state.target_currency})",
                min_value=0.0,
                value=float(st.session_state.policy.max_meal_amount),
                step=5.0,
            )
            kw_str = st.text_input(
                "Restricted Keywords (comma-separated)",
                value=", ".join(st.session_state.policy.blocked_keywords),
            )
            new_keywords = [k.strip() for k in kw_str.split(",") if k.strip()]
            if (
                max_meal != st.session_state.policy.max_meal_amount
                or new_keywords != st.session_state.policy.blocked_keywords
            ):
                st.session_state.policy = SpendingPolicy(
                    max_meal_amount=max_meal,
                    blocked_keywords=new_keywords,
                )
                _revalidate_all()

        st.divider()
        st.markdown("### 📤 Export Reports")
        receipts = st.session_state.receipts
        if receipts:
            csv_bytes = export_to_csv(receipts, st.session_state.target_currency)
            pdf_bytes = export_to_pdf(receipts, st.session_state.target_currency)
            st.download_button(
                "Download CSV (`ezceipt-report.csv`)",
                data=csv_bytes,
                file_name="ezceipt-report.csv",
                mime="text/csv",
                use_container_width=True,
            )
            st.download_button(
                "Download PDF (`ezceipt-report.pdf`)",
                data=pdf_bytes,
                file_name="ezceipt-report.pdf",
                mime="application/pdf",
                use_container_width=True,
            )
        else:
            st.info("Upload receipts to enable CSV & PDF export.")

        st.divider()
        with st.expander("🔑 Gemini API Key", expanded=not bool(api_key)):
            st.text_input(
                "GEMINI_API_KEY (override)",
                type="password",
                key="api_key_override",
                help="Used if not set in Streamlit Secrets or .env.local.",
            )
            if api_key:
                st.success("Gemini API key configured.")
            else:
                st.warning("No GEMINI_API_KEY detected.")

        if receipts and st.button("🗑️ Clear All Receipts", use_container_width=True):
            st.session_state.receipts = []
            st.session_state.next_id = 1
            st.session_state.chat_history = []
            st.session_state.highlighted_id = None
            st.rerun()

    # ---------------- Header & Upload ----------------
    st.title("EZceipt")
    st.caption(
        "Gemini 2.5 Flash Structured Extraction · Deterministic Frankfurter Historical FX · Batch Policy Auditor"
    )

    upload_col, demo_col = st.columns([3, 1], vertical_alignment="bottom")
    with upload_col:
        uploaded_files = st.file_uploader(
            "Upload multilingual receipts (JPG, PNG, WEBP, PDF)",
            type=["jpg", "jpeg", "png", "webp", "pdf"],
            accept_multiple_files=True,
        )
    with demo_col:
        load_samples = st.button(
            "✨ Load Sample Receipts",
            type="primary",
            use_container_width=True,
        )

    if uploaded_files and st.button("🚀 Analyze Uploaded Receipts"):
        batch = []
        for uf in uploaded_files:
            mime = uf.type or mimetypes.guess_type(uf.name)[0] or "image/png"
            batch.append((uf.name, mime, uf.getvalue()))
        _process_file_batch(batch, api_key)
        st.rerun()

    if load_samples:
        sample_files = sorted(SAMPLES_DIR.glob("*.png"))
        if not sample_files:
            st.session_state.last_errors = [
                "No sample PNGs found in `samples/`. Run `python scripts/generate_samples.py`."
            ]
        else:
            batch = [(p.name, "image/png", p.read_bytes()) for p in sample_files]
            _process_file_batch(batch, api_key)
            st.rerun()

    if st.session_state.last_errors:
        for err in st.session_state.last_errors:
            st.error(err)
        if st.button("Dismiss Errors"):
            st.session_state.last_errors = []
            st.rerun()

    receipts = st.session_state.receipts
    target_cur = st.session_state.target_currency

    # ---------------- KPI Cards ----------------
    total_spend = sum(r.converted_total or 0.0 for r in receipts)
    total_tax = sum(
        (r.tax * r.exchange_rate)
        for r in receipts
        if r.tax is not None and r.exchange_rate is not None
    )
    flagged_receipts = sum(1 for r in receipts if r.flags)
    total_flags = sum(len(r.flags) for r in receipts)

    k1, k2, k3, k4 = st.columns(4)
    k1.metric("Total Converted Spend", f"{total_spend:,.2f} {target_cur}")
    k2.metric(
        "Receipt Count",
        str(len(receipts)),
        delta=f"{len(receipts) - flagged_receipts} clean",
    )
    k3.metric(
        "Flagged Issues",
        str(total_flags),
        delta=f"{flagged_receipts} receipt(s)" if flagged_receipts else "All clean",
        delta_color="inverse" if total_flags else "normal",
    )
    k4.metric("Total Tax (Converted)", f"{total_tax:,.2f} {target_cur}")

    # ---------------- Charts ----------------
    if receipts:
        c1, c2 = st.columns(2)
        with c1:
            st.subheader(f"Spend by Category ({target_cur})")
            cat_df = pd.DataFrame(
                [
                    {"Category": r.category, "Spend": r.converted_total or 0.0}
                    for r in receipts
                ]
            )
            cat_summary = cat_df.groupby("Category", as_index=True)["Spend"].sum()
            st.bar_chart(cat_summary)

        with c2:
            st.subheader(f"Spend by Week ({target_cur})")
            week_df = pd.DataFrame(
                [
                    {"Week": _week_bucket(r.date), "Spend": r.converted_total or 0.0}
                    for r in receipts
                ]
            )
            week_summary = week_df.groupby("Week", as_index=True)["Spend"].sum()
            st.bar_chart(week_summary)

    st.divider()

    # ---------------- Main Workspace: Cards + Grounded Q&A ----------------
    cards_col, chat_col = st.columns([2.1, 1], gap="large")

    with cards_col:
        st.subheader(f"Extracted Receipts ({len(receipts)})")
        if not receipts:
            st.info(
                'No receipts loaded yet. Upload files above or click **"Load Sample Receipts"** to test all 5 multilingual & edge-case scenarios.'
            )
        else:
            for r in receipts:
                is_hl = st.session_state.highlighted_id == r.id
                with st.container(border=True):
                    if is_hl:
                        st.info(f"🔎 Focused from Q&A citation: **{r.id}**")

                    img_col, form_col = st.columns([1, 2.2], gap="medium")

                    with img_col:
                        if r.mime_type == "application/pdf":
                            st.markdown(f"📄 **PDF Document**\n\n`{r.file_name}`")
                        else:
                            st.image(r.file_bytes, caption=r.file_name, use_container_width=True)

                    with form_col:
                        top_l, top_r = st.columns([1.4, 1])
                        with top_l:
                            st.markdown(f"### `{r.id}` · {r.merchant or 'Unknown Merchant'}")
                        with top_r:
                            conv_text = (
                                f"**{r.converted_total:,.2f} {r.target_currency}**"
                                if r.converted_total is not None
                                else f"— {r.target_currency}"
                            )
                            rate_text = (
                                f"1 {r.currency} = {r.exchange_rate:.4f} {r.target_currency}"
                                if r.exchange_rate is not None and r.currency
                                else "FX pending"
                            )
                            st.markdown(f"{conv_text}\n\n`{rate_text}`")

                        # Active flags
                        for flag in r.flags:
                            if flag.type in ("unreadable", "missing_fields"):
                                st.error(f"**{flag.type.replace('_', ' ').title()}**: {flag.message}")
                            else:
                                st.warning(f"**{flag.type.replace('_', ' ').title()}**: {flag.message}")

                        if r.is_unreadable:
                            if st.button("Mark Legible", key=f"legible_{r.id}"):
                                _apply_field_edit(r.id, is_unreadable=False)
                                st.rerun()

                        # Editable fields (Human-in-the-Loop)
                        f1, f2, f3 = st.columns(3)
                        with f1:
                            new_merchant = st.text_input(
                                f"Merchant ({CONFIDENCE_BADGE[r.confidence.merchant]})",
                                value=r.merchant or "",
                                key=f"merchant_{r.id}",
                            )
                        with f2:
                            new_date = st.text_input(
                                f"Date YYYY-MM-DD ({CONFIDENCE_BADGE[r.confidence.date]})",
                                value=r.date or "",
                                key=f"date_{r.id}",
                            )
                        with f3:
                            new_currency = st.text_input(
                                f"Currency ISO ({CONFIDENCE_BADGE[r.confidence.currency]})",
                                value=r.currency or "",
                                max_chars=3,
                                key=f"currency_{r.id}",
                            ).upper()

                        n1, n2, n3, n4 = st.columns(4)
                        with n1:
                            new_sub_str = st.text_input(
                                f"Subtotal ({CONFIDENCE_BADGE[r.confidence.subtotal]})",
                                value="" if r.subtotal is None else f"{r.subtotal:.2f}",
                                key=f"sub_{r.id}",
                            )
                        with n2:
                            new_tax_str = st.text_input(
                                f"Tax ({CONFIDENCE_BADGE[r.confidence.tax]})",
                                value="" if r.tax is None else f"{r.tax:.2f}",
                                key=f"tax_{r.id}",
                            )
                        with n3:
                            new_tot_str = st.text_input(
                                f"Total ({CONFIDENCE_BADGE[r.confidence.total]})",
                                value="" if r.total is None else f"{r.total:.2f}",
                                key=f"tot_{r.id}",
                            )
                        with n4:
                            new_cat = st.selectbox(
                                "Category",
                                options=CATEGORIES,
                                index=CATEGORIES.index(r.category),
                                key=f"cat_{r.id}",
                            )

                        # Detect edits
                        def _parse_opt_float(val: str) -> Optional[float]:
                            val = val.strip()
                            if not val:
                                return None
                            try:
                                return float(val)
                            except ValueError:
                                return None

                        parsed_sub = _parse_opt_float(new_sub_str)
                        parsed_tax = _parse_opt_float(new_tax_str)
                        parsed_tot = _parse_opt_float(new_tot_str)

                        pending_changes: dict[str, object] = {}
                        if (new_merchant or None) != r.merchant:
                            pending_changes["merchant"] = new_merchant.strip() or None
                        if (new_date or None) != r.date:
                            pending_changes["date"] = new_date.strip() or None
                        if (new_currency or None) != r.currency:
                            pending_changes["currency"] = new_currency.strip() or None
                        if parsed_sub != r.subtotal:
                            pending_changes["subtotal"] = parsed_sub
                        if parsed_tax != r.tax:
                            pending_changes["tax"] = parsed_tax
                        if parsed_tot != r.total:
                            pending_changes["total"] = parsed_tot
                        if new_cat != r.category:
                            pending_changes["category"] = new_cat

                        btn_l, btn_r = st.columns([3, 1])
                        with btn_l:
                            if pending_changes and st.button(
                                "💾 Save & Recalculate", key=f"save_{r.id}"
                            ):
                                _apply_field_edit(r.id, **pending_changes)
                                st.rerun()
                        with btn_r:
                            if st.button("Remove", key=f"del_{r.id}"):
                                st.session_state.receipts = validate_receipts(
                                    [x for x in st.session_state.receipts if x.id != r.id],
                                    st.session_state.policy,
                                )
                                st.rerun()

                        if r.extraction_notes:
                            st.caption(f"Notes: {r.extraction_notes}")

                        if r.line_items:
                            with st.expander(f"View {len(r.line_items)} line item(s)"):
                                for item in r.line_items:
                                    st.write(
                                        f"- **{item.description}**: {item.amount:.2f} {r.currency or ''}"
                                    )

    with chat_col:
        st.subheader("💬 Grounded Spending Q&A")
        st.caption("Answers cite exact receipt IDs like `[R1]`.")

        starter_cols = st.columns(1)
        with starter_cols[0]:
            for prompt in (
                "Spend by category?",
                "Which receipts have flags?",
                "Highest expense?",
            ):
                if st.button(prompt, key=f"chip_{prompt}", use_container_width=True):
                    if not api_key:
                        st.error("GEMINI_API_KEY is required for Q&A.")
                    else:
                        st.session_state.chat_history.append(
                            {"role": "user", "content": prompt}
                        )
                        with st.spinner("Analyzing receipts..."):
                            ans = answer_spending_question(
                                prompt, receipts, target_cur, api_key
                            )
                        st.session_state.chat_history.append(
                            {"role": "assistant", "content": ans}
                        )
                        st.rerun()

        with st.container(border=True, height=420):
            if not st.session_state.chat_history:
                st.caption("Ask a question below or click a starter prompt above.")
            for msg in st.session_state.chat_history:
                with st.chat_message(msg["role"]):
                    st.markdown(msg["content"])
                    if msg["role"] == "assistant":
                        cited = sorted(set(re.findall(r"\[(R\d+)\]", msg["content"])))
                        if cited:
                            pill_cols = st.columns(len(cited))
                            for p_col, cid in zip(pill_cols, cited):
                                if p_col.button(
                                    f"Jump to {cid}",
                                    key=f"jump_{cid}_{len(msg['content'])}_{id(msg)}",
                                ):
                                    st.session_state.highlighted_id = cid
                                    st.rerun()

        with st.form("qa_form", clear_on_submit=True):
            user_q = st.text_input("Ask about spend, flags, taxes...")
            submitted = st.form_submit_button("Ask EZceipt", use_container_width=True)
            if submitted and user_q.strip():
                if not api_key:
                    st.error("GEMINI_API_KEY is required for Q&A.")
                else:
                    st.session_state.chat_history.append(
                        {"role": "user", "content": user_q.strip()}
                    )
                    with st.spinner("Analyzing receipts..."):
                        ans = answer_spending_question(
                            user_q.strip(), receipts, target_cur, api_key
                        )
                    st.session_state.chat_history.append(
                        {"role": "assistant", "content": ans}
                    )
                    st.rerun()


if __name__ == "__main__":
    main()
