#!/usr/bin/env python3
"""
Authentic United Imaging uEXPLORER® (Total-Body PET/CT) & uCT 960+ Texture Suite
================================================================================
Crafted to match the exact flagship industrial surface fidelity of `uMR Omega 3.0T`:
  1. `uih_uexplorer_decal.png` (2048x1024 RGBA Alpha-Mask):
     - Band 1: 'UNITED IMAGING' + [U] shield emblem (12 o'clock front & rear medallions)
     - Band 2: 'uEXPLORER' wordmark (upper-left architectural wing)
     - Band 3: 'uCT 960+' wordmark (for `--ct-only` standalone CT derivation)
     - Band 4: 'uAI Total-Body' & 'uAI Vision' wordmarks (4 o'clock right medallion cheek)
     - Band 5: Large minimalist [U] shield emblem (left architectural cabinet wall)
  2. `uexplorer_touchscreen_ui.jpg` (1024x512 RGB):
     - Sleek obsidian-black clinical PET/CT console UI with patient card, dual glowing
       emerald-cyan LYSO/SiPM telemetry bars, and capacitive touch icon bar
  3. `starlight_canopy.jpg` (512x256 RGB):
     - Serene pearl-sky fiber-optic Starlight bore ceiling vault
"""

import math
import os
import random
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "textures")
os.makedirs(OUT_DIR, exist_ok=True)


def get_font(size: int, bold: bool = False):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def draw_uih_shield(draw: ImageDraw.ImageDraw, x: int, y: int, w: int, h: int, color):
    """Draws the authentic United Imaging 'U' geometric shield emblem with precision channels."""
    r = w // 2
    draw.rectangle([(x, y), (x + w, y + h - r)], fill=color)
    draw.pieslice([(x, y + h - 2 * r), (x + w, y + h)], 0, 180, fill=color)
    gap = max(3, int(w * 0.13))
    cx = x + w // 2 - gap // 2
    slot_bottom = y + int(h * 0.66)
    draw.rectangle([(cx, y - 2), (cx + gap, slot_bottom)], fill=(0, 0, 0, 0))
    hy = y + int(h * 0.34)
    draw.rectangle([(cx, hy), (x + w + 2, hy + gap)], fill=(0, 0, 0, 0))


def generate_decal_atlas():
    """
    Generates a 2048x1024 high-DPI RGBA alpha-clipped metallic silver-gray decal atlas.
    Note: PIL y=0 is top (glTF UV v=1.0), PIL y=1024 is bottom (UV v=0.0).
    """
    w, h = 2048, 1024
    img = Image.new("RGBA", (w, h), (115, 122, 132, 0))
    draw = ImageDraw.Draw(img)

    ink_dark = (94, 101, 112, 255)
    ink_soft = (118, 126, 138, 255)

    # Band 1 (PIL y: 50..290 -> UV v: 0.710..0.950, x: 328..1065 -> UV u: 0.160..0.520):
    # 12 o'clock 'UNITED / IMAGING' + [U] Shield (exact match to uMR Omega!)
    f_uih = get_font(92, bold=True)
    b1 = draw.textbbox((0, 0), "UNITED", font=f_uih)
    b2 = draw.textbbox((0, 0), "IMAGING", font=f_uih)
    right_x = 820
    draw.text((right_x - (b1[2] - b1[0]), 64), "UNITED", fill=ink_dark, font=f_uih)
    draw.text((right_x - (b2[2] - b2[0]), 172), "IMAGING", fill=ink_dark, font=f_uih)
    draw_uih_shield(draw, x=868, y=72, w=156, h=202, color=ink_dark)

    # Band 2 (PIL y: 380..520 -> UV v: 0.492..0.629, x: 100..940 -> UV u: 0.049..0.459):
    # Upper-left architectural wing 'uEXPLORER'
    f_reg = get_font(108, bold=False)
    f_bold = get_font(108, bold=True)
    draw.text((116, 396), "u", fill=ink_soft, font=f_reg)
    bu = draw.textbbox((0, 0), "u", font=f_reg)
    draw.text((116 + (bu[2] - bu[0]) + 6, 396), "EXPLORER", fill=ink_dark, font=f_bold)

    # Band 3 (PIL y: 580..720 -> UV v: 0.297..0.434, x: 100..780 -> UV u: 0.049..0.381):
    # Upper-left wing 'uCT 960+' (for --ct-only)
    draw.text((116, 596), "uCT", fill=ink_soft, font=f_reg)
    bc = draw.textbbox((0, 0), "uCT", font=f_reg)
    draw.text((116 + (bc[2] - bc[0]) + 18, 596), "960+", fill=ink_dark, font=f_bold)

    # Band 4A (PIL y: 790..930 -> UV v: 0.092..0.228, x: 100..780 -> UV u: 0.049..0.381):
    # 4 o'clock right medallion cheek 'uAI Total-Body' (for uEXPLORER)
    f_ai = get_font(84, bold=True)
    f_sub = get_font(58, bold=True)
    draw.text((116, 812), "uAI", fill=ink_dark, font=f_ai)
    bai = draw.textbbox((0, 0), "uAI", font=f_ai)
    draw.text((116 + (bai[2] - bai[0]) + 20, 834), "Total-Body", fill=ink_soft, font=f_sub)

    # Band 4B (PIL y: 790..930 -> UV v: 0.092..0.228, x: 880..1380 -> UV u: 0.430..0.674):
    # 4 o'clock right medallion cheek 'uAI Vision' (for uCT 960+)
    draw.text((896, 812), "uAI", fill=ink_dark, font=f_ai)
    draw.text((896 + (bai[2] - bai[0]) + 20, 834), "Vision", fill=ink_soft, font=f_sub)

    # Band 5 (PIL y: 180..640 -> UV v: 0.375..0.824, x: 1520..1880 -> UV u: 0.742..0.918):
    # Large Side-Wall [U] Shield Emblem
    draw_uih_shield(draw, x=1540, y=190, w=320, h=440, color=ink_soft)

    out_path = os.path.join(OUT_DIR, "uih_uexplorer_decal.png")
    img.save(out_path, optimize=True)
    print(f"[Texture] Saved {out_path}")


def generate_touchscreen_ui():
    """
    Generates the sleek obsidian-black clinical console UI matching `uMR Omega`'s
    precision layout, tailored for Total-Body Dynamic PET/CT workflow.
    """
    w, h = 1024, 512
    img = Image.new("RGB", (w, h), (8, 10, 14))
    draw = ImageDraw.Draw(img)

    x0, y0, x1, y1 = 168, 46, 856, 466
    draw.rounded_rectangle([(x0, y0), (x1, y1)], radius=14, fill=(13, 18, 26), outline=(34, 44, 60), width=2)

    f_name = get_font(34, bold=False)
    f_meta = get_font(19, bold=False)
    f_sm = get_font(16, bold=False)
    f_bold = get_font(17, bold=True)

    draw.text((x0 + 36, y0 + 52), "Elena Vance", fill=(238, 243, 250), font=f_name)
    draw.text((x0 + 36, y0 + 110), "Female / 42Y     TB-8840219504", fill=(146, 158, 176), font=f_meta)
    draw.text((x0 + 36, y0 + 152), "uEXPLORER  ·  194cm 8-Ring 4D  ·  505ps TOF", fill=(78, 182, 248), font=f_sm)
    draw.text((x0 + 36, y0 + 186), "18F-FDG Whole-Body  ·  Low-Dose 160-Slice CT", fill=(118, 134, 154), font=get_font(14))

    bar_y = y1 - 72
    draw.line([(x0 + 3, bar_y), (x1 - 3, bar_y)], fill=(28, 38, 52), width=2)

    # Right vertical uAI / 8-Ring readiness telemetry pill (matches uMR Omega console style!)
    rx0, ry0, rx1, ry1 = x1 - 126, y0 + 32, x1 - 30, bar_y - 24
    draw.rounded_rectangle([(rx0, ry0), (rx1, ry1)], radius=10, fill=(10, 14, 20), outline=(32, 42, 58), width=1)
    draw.text((rx0 + 22, ry0 + 14), "uAI", fill=(135, 150, 170), font=f_sm)
    # Dual glowing emerald & cyan readiness bars (8-Ring PET + Helical CT)
    draw.rounded_rectangle([(rx0 + 22, ry0 + 48), (rx0 + 38, ry0 + 146)], radius=5, fill=(20, 48, 36))
    draw.rounded_rectangle([(rx0 + 22, ry0 + 70), (rx0 + 38, ry0 + 146)], radius=5, fill=(34, 197, 94))
    draw.rounded_rectangle([(rx0 + 56, ry0 + 48), (rx0 + 72, ry0 + 146)], radius=5, fill=(18, 42, 58))
    draw.rounded_rectangle([(rx0 + 56, ry0 + 62), (rx0 + 72, ry0 + 146)], radius=5, fill=(56, 189, 248))
    draw.text((rx0 + 15, ry1 - 34), "194 cm", fill=(185, 220, 248), font=f_bold)

    # Bottom capacitive touch icon strip
    draw.text((x0 + 28, bar_y + 22), "Elena Vance", fill=(178, 190, 206), font=f_sm)
    draw.text((x0 + 28, bar_y + 44), "76 cm Bore", fill=(110, 126, 146), font=get_font(13))

    icon_x_start = x0 + 206
    for i in range(6):
        ix = icon_x_start + i * 50
        iy = bar_y + 36
        col = (78, 196, 255) if i in (1, 2) else (192, 204, 218)
        draw.ellipse([(ix - 12, iy - 12), (ix + 12, iy + 12)], outline=col, width=2)
        draw.ellipse([(ix - 3, iy - 3), (ix + 3, iy + 3)], fill=col)

    draw.text((x1 - 124, bar_y + 26), "1280 mm", fill=(178, 190, 206), font=f_sm)

    out_path = os.path.join(OUT_DIR, "uexplorer_touchscreen_ui.jpg")
    img.save(out_path, quality=94, optimize=True)
    print(f"[Texture] Saved {out_path}")


def generate_starlight_canopy():
    w, h = 512, 256
    buf = bytearray(w * h * 3)
    idx = 0
    for y in range(h):
        ny2 = (((y / h) * 2.0 - 1.0) ** 2) * 1.9
        for x in range(w):
            nx2 = (((x / w) * 2.0 - 1.0) ** 2) * 1.4
            glow = math.exp(-(nx2 + ny2))
            buf[idx] = min(255, int(212 + glow * 32))
            buf[idx + 1] = min(255, int(232 + glow * 20))
            buf[idx + 2] = min(255, int(249 + glow * 6))
            idx += 3
    img = Image.frombytes("RGB", (w, h), bytes(buf))
    draw = ImageDraw.Draw(img)
    rng = random.Random(2026)
    for _ in range(145):
        sx, sy = rng.randint(8, w - 8), rng.randint(8, h - 8)
        r = rng.choice([1, 1, 2])
        c = (255, 255, 255) if rng.random() > 0.35 else (120, 215, 255)
        draw.ellipse([(sx - r, sy - r), (sx + r, sy + r)], fill=c)
    out_path = os.path.join(OUT_DIR, "starlight_canopy.jpg")
    img.save(out_path, quality=92, optimize=True)
    print(f"[Texture] Saved {out_path}")


if __name__ == "__main__":
    generate_decal_atlas()
    generate_touchscreen_ui()
    generate_starlight_canopy()
    print("[Texture] Flagship uEXPLORER & uCT 960+ textures ready.")
