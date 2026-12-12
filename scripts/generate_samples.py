"""Generate 5 realistic PNG test receipts in samples/ using Pillow."""

from __future__ import annotations

import shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SAMPLES_DIR = Path(__file__).resolve().parent.parent / "samples"


def _load_font(size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    for candidate in (
        "consola.ttf",
        "cour.ttf",
        "DejaVuSansMono.ttf",
        "LiberationMono-Regular.ttf",
    ):
        try:
            return ImageFont.truetype(candidate, size=size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def _render_receipt(
    lines: list[tuple[str, int]],
    out_path: Path,
    size: tuple[int, int] = (580, 680),
    bg_color: tuple[int, int, int] = (252, 251, 247),
    ink_color: tuple[int, int, int] = (20, 24, 33),
    blur_radius: float = 0.0,
) -> None:
    img = Image.new("RGB", size, bg_color)
    draw = ImageDraw.Draw(img)

    # Subtle paper border
    draw.rectangle([16, 16, size[0] - 16, size[1] - 16], outline=(226, 232, 240), width=2)

    y = 42
    for text, font_size in lines:
        if text == "---":
            draw.line([36, y + 6, size[0] - 36, y + 6], fill=(148, 163, 184), width=2)
            y += 22
            continue
        font = _load_font(font_size)
        draw.text((36, y), text, fill=ink_color, font=font)
        y += font_size + 14

    if blur_radius > 0:
        img = img.filter(ImageFilter.GaussianBlur(radius=blur_radius))

    img.save(out_path, format="PNG")


def main() -> None:
    SAMPLES_DIR.mkdir(parents=True, exist_ok=True)

    # 1. French cafe receipt
    paris_path = SAMPLES_DIR / "01_bistro_paris_eur.png"
    _render_receipt(
        [
            ("LE PETIT BISTRO", 26),
            ("14 Rue Cler, 75007 Paris", 16),
            ("Date: 2026-11-18", 16),
            ("---", 16),
            ("Steak Frites          24.00 EUR", 18),
            ("Vin Rouge             14.50 EUR", 18),
            ("Cafe Creme             5.59 EUR", 18),
            ("---", 16),
            ("Sous-total:           44.09 EUR", 18),
            ("TVA (10%):             4.41 EUR", 18),
            ("TOTAL:                48.50 EUR", 24),
            ("---", 16),
            ("Merci de votre visite!", 16),
        ],
        paris_path,
    )

    # 2. Tokyo Shinkansen travel receipt
    _render_receipt(
        [
            ("JR CENTRAL SHINKANSEN", 26),
            ("Tokyo -> Kyoto (Nozomi)", 16),
            ("Date: 2026-11-20", 16),
            ("---", 16),
            ("Base Fare              8360 JPY", 18),
            ("Express Surcharge      4522 JPY", 18),
            ("---", 16),
            ("Subtotal:             12882 JPY", 18),
            ("Consumption Tax:       1288 JPY", 18),
            ("TOTAL:                14170 JPY", 24),
            ("---", 16),
            ("Thank you for riding JR", 16),
        ],
        SAMPLES_DIR / "02_tokyo_shinkansen_jpy.png",
    )

    # 3. Blurry, low-contrast, cropped receipt
    _render_receipt(
        [
            ("CORNER MART", 24),
            ("Receipt #9921", 16),
            ("Date:   /  /    ", 16),
            ("---", 16),
            ("Misc Item             ..", 16),
            ("TOTAL: [CROPPED]", 18),
        ],
        SAMPLES_DIR / "03_blurry_damaged_receipt.png",
        size=(480, 300),
        bg_color=(208, 211, 216),
        ink_color=(165, 168, 174),
        blur_radius=3.5,
    )

    # 4. Exact duplicate of #1
    shutil.copyfile(paris_path, SAMPLES_DIR / "04_bistro_paris_duplicate.png")

    # 5. Hardware math error (100 + 8 = 108 != 125)
    _render_receipt(
        [
            ("ACME HARDWARE SUPPLY", 26),
            ("450 Market St, San Francisco", 16),
            ("Date: 2026-11-22", 16),
            ("---", 16),
            ("Power Drill Kit       65.00 USD", 18),
            ("Safety Goggles        35.00 USD", 18),
            ("---", 16),
            ("Subtotal:            100.00 USD", 18),
            ("Tax (8%):              8.00 USD", 18),
            ("TOTAL:               125.00 USD", 24),
            ("---", 16),
            ("Paid via Corporate Card", 16),
        ],
        SAMPLES_DIR / "05_hardware_math_error.png",
    )

    print(f"Generated 5 sample receipts in {SAMPLES_DIR}")


if __name__ == "__main__":
    main()
