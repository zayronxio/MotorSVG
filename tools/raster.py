#!/usr/bin/env python3
"""Rasteriza frames.json (lista de dibujo) a PNG con Pillow, con
supermuestreo para antialias. La geometría es la misma que el SVG."""
import json, sys, os
from PIL import Image, ImageDraw, ImageFont

SS = 2  # supermuestreo
src = sys.argv[1]
outdir = sys.argv[2]
os.makedirs(outdir, exist_ok=True)
data = json.load(open(src))
W, H = data["W"], data["H"]
fonts = {}
def font(size, bold):
    key = (size, bold)
    if key not in fonts:
        path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold \
            else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
        fonts[key] = ImageFont.truetype(path, int(size * SS))
    return fonts[key]

def col(c):
    return tuple(int(max(0, min(255, x))) for x in c)

for i, frame in enumerate(data["frames"]):
    img = Image.new("RGBA", (W * SS, H * SS), (252, 240, 214, 255))
    dr = ImageDraw.Draw(img, "RGBA")
    for d in frame:
        t = d["type"]
        if t == "poly":
            pts = [(x * SS, y * SS) for x, y in d["pts"]]
            dr.polygon(pts, fill=col(d["fill"]),
                       outline=col(d["stroke"]) if d.get("stroke") else None,
                       width=int(d.get("width", 2) * SS))
        elif t == "line":
            pts = [(x * SS, y * SS) for x, y in d["pts"]]
            w = int(d["width"] * SS)
            dr.line(pts, fill=col(d["stroke"]), width=w, joint="curve")
            r = w / 2
            for x, y in (pts[0], pts[-1]):
                dr.ellipse([x - r, y - r, x + r, y + r], fill=col(d["stroke"]))
        elif t == "circle":
            cx, cy = d["c"][0] * SS, d["c"][1] * SS
            r = d["r"] * SS
            dr.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col(d["fill"]),
                       outline=col(d["stroke"]) if d.get("stroke") else None,
                       width=int(d.get("width", 4) * SS))
        elif t == "text":
            f = font(d["size"], d.get("bold", False))
            anchor = "mm" if d.get("align") == "center" else "lm"
            # y en la lista es línea base aprox; se centra verticalmente
            dr.text((d["x"] * SS, (d["y"] - d["size"] * 0.36) * SS), d["str"],
                    font=f, fill=col(d["fill"]), anchor=anchor)
    img = img.convert("RGB").resize((W, H), Image.LANCZOS)
    img.save(f"{outdir}/frame-{i:04d}.png")
print(f"OK {len(data['frames'])} PNG en {outdir}")
