from __future__ import annotations

import io
from datetime import date
import pandas as pd
from fpdf import FPDF

from ezceipt_core.models import ReceiptRecord


def _latin1_safe(text: str) -> str:
    """Sanitize text for built-in PDF Helvetica font."""
    return text.encode("latin-1", errors="replace").decode("latin-1")


def export_to_csv(receipts: list[ReceiptRecord], target_currency: str) -> bytes:
    """Generate an itemized CSV expense report as UTF-8 bytes."""
    rows = []
    for r in receipts:
        rows.append(
            {
                "Receipt ID": r.id,
                "File Name": r.file_name,
                "Merchant": r.merchant or "",
                "Date": r.date or "",
                "Category": r.category,
                "Original Currency": r.currency or "",
                "Subtotal": f"{r.subtotal:.2f}" if r.subtotal is not None else "",
                "Tax": f"{r.tax:.2f}" if r.tax is not None else "",
                "Original Total": f"{r.total:.2f}" if r.total is not None else "",
                "FX Rate": f"{r.exchange_rate:.6f}" if r.exchange_rate is not None else "",
                f"Converted Total ({target_currency})": (
                    f"{r.converted_total:.2f}" if r.converted_total is not None else ""
                ),
                "Flags": " | ".join(f"{f.type}: {f.message}" for f in r.flags),
                "Line Items": "; ".join(
                    f"{item.description} ({item.amount:.2f})" for item in r.line_items
                ),
            }
        )

    df = pd.DataFrame(rows)
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    return buf.getvalue().encode("utf-8")


def export_to_pdf(receipts: list[ReceiptRecord], target_currency: str) -> bytes:
    """Generate a branded EZceipt PDF report with summary, FX rates, and itemized table."""
    pdf = FPDF(orientation="L", unit="pt", format="A4")
    pdf.set_auto_page_break(auto=True, margin=36)
    pdf.add_page()

    page_w = pdf.w

    # Dark Slate Header Banner
    pdf.set_fill_color(15, 23, 42)
    pdf.rect(0, 0, page_w, 64, style="F")

    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", style="B", size=18)
    pdf.set_xy(36, 16)
    pdf.cell(200, 22, "EZceipt")

    pdf.set_font("Helvetica", size=9.5)
    pdf.set_text_color(148, 163, 184)
    pdf.set_xy(36, 38)
    pdf.cell(300, 14, "Multilingual Receipt & Expense Report")

    pdf.set_text_color(226, 232, 240)
    pdf.set_xy(page_w - 300, 24)
    pdf.cell(
        264,
        16,
        f"Generated: {date.today().isoformat()}  |  Target: {target_currency}",
        align="R",
    )

    # Summary Section
    total_converted = sum(r.converted_total or 0.0 for r in receipts)
    total_tax = sum(
        (r.tax * r.exchange_rate)
        for r in receipts
        if r.tax is not None and r.exchange_rate is not None
    )
    flagged_count = sum(1 for r in receipts if r.flags)

    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", style="B", size=11)
    pdf.set_xy(36, 80)
    pdf.cell(200, 16, "Report Summary")

    pdf.set_font("Helvetica", size=9.5)
    pdf.set_xy(36, 98)
    pdf.cell(
        page_w - 72,
        16,
        (
            f"Receipts: {len(receipts)}    |    "
            f"Total Converted Spend: {total_converted:.2f} {target_currency}    |    "
            f"Est. Converted Tax: {total_tax:.2f} {target_currency}    |    "
            f"Flagged Receipts: {flagged_count}"
        ),
    )

    # Table Header
    col_widths = [40, 155, 72, 90, 95, 65, 105, 148]
    headers = [
        "ID",
        "Merchant",
        "Date",
        "Category",
        "Original",
        "FX Rate",
        f"Converted ({target_currency})",
        "Flags",
    ]

    pdf.set_xy(36, 124)
    pdf.set_fill_color(15, 23, 42)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", style="B", size=8.5)
    for w, h in zip(col_widths, headers):
        pdf.cell(w, 22, _latin1_safe(h), border=1, align="L", fill=True)
    pdf.ln()

    # Table Rows
    pdf.set_font("Helvetica", size=8.5)
    for idx, r in enumerate(receipts):
        if idx % 2 == 0:
            pdf.set_fill_color(248, 250, 252)
        else:
            pdf.set_fill_color(255, 255, 255)
        pdf.set_text_color(15, 23, 42)

        orig_str = (
            f"{r.total:.2f} {r.currency}"
            if r.total is not None and r.currency
            else "N/A"
        )
        rate_str = f"{r.exchange_rate:.4f}" if r.exchange_rate is not None else "N/A"
        conv_str = (
            f"{r.converted_total:.2f} {target_currency}"
            if r.converted_total is not None
            else "N/A"
        )
        flags_str = (
            ", ".join(f.type.replace("_", " ") for f in r.flags)
            if r.flags
            else "Clean"
        )
        merchant_str = (r.merchant or "Unknown")[:26]

        row_vals = [
            r.id,
            merchant_str,
            r.date or "N/A",
            r.category,
            orig_str,
            rate_str,
            conv_str,
            flags_str[:26],
        ]

        pdf.set_x(36)
        for w, val in zip(col_widths, row_vals):
            pdf.cell(w, 20, _latin1_safe(val), border=1, align="L", fill=True)
        pdf.ln()

    raw = pdf.output()
    return bytes(raw)
