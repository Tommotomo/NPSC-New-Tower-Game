#!/usr/bin/env python3
"""Generate aspect-ratio-preserved s/m WebP variants for portraits and portraits-cutout.

Canonical full-size files remain at the root of each directory (used as 'l'),
so existing paths stay backward-compatible without duplicating large assets:
  - dist/assets/portraits/{s,m}/*.webp        (l -> dist/assets/portraits/*.webp)
  - dist/assets/portraits-cutout/{s,m}/*.webp (l -> dist/assets/portraits-cutout/*.webp)
"""

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "dist" / "assets"

TARGETS = [
    ("portraits", {"s": (128, 80), "m": (320, 82)}),
    ("portraits-cutout", {"s": (128, 80), "m": (240, 82)}),
]


def resize_preserve_aspect(img: Image.Image, target_width: int) -> Image.Image:
    w, h = img.size
    if w <= target_width:
        return img.copy()
    new_h = max(1, round(h * target_width / w))
    return img.resize((target_width, new_h), Image.Resampling.LANCZOS)


def main() -> None:
    for folder, sizes in TARGETS:
        src_dir = ASSETS / folder
        if not src_dir.is_dir():
            continue
        files = sorted(p for p in src_dir.iterdir() if p.is_file() and p.suffix.lower() == ".webp")
        orig_bytes = sum(p.stat().st_size for p in files)
        print(f"=== {folder} (l/original: {len(files)} files, {orig_bytes / 1024:.1f} KB) ===")

        for size_name, (target_w, quality) in sizes.items():
            out_dir = src_dir / size_name
            out_dir.mkdir(parents=True, exist_ok=True)
            total_bytes = 0
            sample_dim = None

            for src in files:
                with Image.open(src) as im:
                    has_alpha = im.mode in ("RGBA", "LA") or ("transparency" in im.info)
                    work = im.convert("RGBA" if has_alpha else "RGB")
                    resized = resize_preserve_aspect(work, target_w)
                    if sample_dim is None:
                        sample_dim = resized.size
                    out_path = out_dir / src.name
                    resized.save(out_path, format="WEBP", quality=quality, method=6)
                    total_bytes += out_path.stat().st_size

            avg_kb = (total_bytes / len(files) / 1024) if files else 0.0
            print(
                f"  {size_name}: {len(files)} files, dim~{sample_dim}, "
                f"total={total_bytes / 1024:.1f} KB, avg={avg_kb:.1f} KB"
            )


if __name__ == "__main__":
    main()
