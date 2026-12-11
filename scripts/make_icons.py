"""
Render frontend/public/logo.svg into every icon the app needs, using headless
Chrome/Edge (no extra Python deps). Run from the repo root:

    python scripts/make_icons.py

Outputs (frontend/public/):
  favicon.png (48), favicon.ico (16/32/48), apple-touch-icon.png (180, full-bleed),
  icon-192.png, icon-512.png (rounded), icon-maskable-512.png (full-bleed, 80% safe zone)
"""
import os, re, shutil, struct, subprocess, sys, tempfile
from pathlib import Path

ROOT   = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "frontend" / "public"
SVG    = (PUBLIC / "logo.svg").read_text(encoding="utf-8")

BROWSERS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "google-chrome", "chromium", "chromium-browser", "microsoft-edge",
]


def browser():
    for b in BROWSERS:
        if os.path.isfile(b) or shutil.which(b):
            return b
    sys.exit("No Chrome/Edge found — install one or edit BROWSERS.")


def full_bleed(svg: str, scale: float) -> str:
    """Square background, artwork scaled into the centre (for maskable/iOS icons)."""
    inner = re.search(r"</defs>(.*)</svg>", svg, re.S).group(1)
    inner = re.sub(r'<rect width="512" height="512" rx="118" fill="url\(#(bg|shine)\)"/>', "", inner)
    off = 256 * (1 - scale)
    return (svg.split("</defs>")[0] + "</defs>"
            + '<rect width="512" height="512" fill="url(#bg)"/>'
            + '<rect width="512" height="512" fill="url(#shine)"/>'
            + f'<g transform="translate({off} {off}) scale({scale})">{inner}</g></svg>')


def render(svg: str, size: int, out: Path):
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / "icon.html"
        page.write_text(
            "<html><body style='margin:0;background:transparent'>"
            f"<div style='width:{size}px;height:{size}px'>"
            + svg.replace('width="512" height="512"', f'width="{size}" height="{size}"', 1)
            + "</div></body></html>", encoding="utf-8")
        subprocess.run([browser(), "--headless=new", "--disable-gpu", "--hide-scrollbars",
                        "--default-background-color=00000000", f"--window-size={size},{size}",
                        f"--screenshot={out}", page.as_uri()],
                       check=True, capture_output=True)
    print(f"  {out.name}  {size}x{size}")


def write_ico(pngs, out: Path):
    """ICO container holding PNG frames (supported by every modern browser/OS)."""
    data = [p.read_bytes() for p, _ in pngs]
    header = struct.pack("<HHH", 0, 1, len(pngs))
    offset, entries = 6 + 16 * len(pngs), b""
    for (p, size), d in zip(pngs, data):
        entries += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(d), offset)
        offset += len(d)
    out.write_bytes(header + entries + b"".join(data))
    print(f"  {out.name}  ico")


if __name__ == "__main__":
    bleed = full_bleed(SVG, 0.8)
    render(SVG, 192, PUBLIC / "icon-192.png")
    render(SVG, 512, PUBLIC / "icon-512.png")
    render(bleed, 512, PUBLIC / "icon-maskable-512.png")
    render(full_bleed(SVG, 0.9), 180, PUBLIC / "apple-touch-icon.png")
    render(SVG, 48, PUBLIC / "favicon.png")
    with tempfile.TemporaryDirectory() as tmp:
        frames = []
        for s in (16, 32, 48):
            p = Path(tmp) / f"f{s}.png"; render(SVG, s, p); frames.append((p, s))
        write_ico(frames, PUBLIC / "favicon.ico")
    print("Done.")
