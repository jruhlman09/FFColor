#!/usr/bin/env python3
"""Generate anti-aliased RGBA PNG icons for FFColor using Python stdlib only."""

import math
import struct
import zlib
from pathlib import Path


def hsv_to_rgb(h: float, s: float, v: float) -> tuple[float, float, float]:
    h = h % 360.0
    c = v * s
    x = c * (1.0 - abs((h / 60.0) % 2.0 - 1.0))
    m = v - c
    if h < 60:
        r, g, b = c, x, 0.0
    elif h < 120:
        r, g, b = x, c, 0.0
    elif h < 180:
        r, g, b = 0.0, c, x
    elif h < 240:
        r, g, b = 0.0, x, c
    elif h < 300:
        r, g, b = x, 0.0, c
    else:
        r, g, b = c, 0.0, x
    return (r + m) * 255.0, (g + m) * 255.0, (b + m) * 255.0


def dist_to_segment(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
    dx = x2 - x1
    dy = y2 - y1
    denom = dx * dx + dy * dy
    if denom == 0.0:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / denom))
    proj_x = x1 + t * dx
    proj_y = y1 + t * dy
    return math.hypot(px - proj_x, py - proj_y)


def rounded_rect_sdf(px: float, py: float, half_w: float, half_h: float, radius: float) -> float:
    qx = abs(px) - (half_w - radius)
    qy = abs(py) - (half_h - radius)
    outside = math.hypot(max(qx, 0.0), max(qy, 0.0))
    inside = min(max(qx, qy), 0.0)
    return outside + inside - radius


def sample_pixel(nx: float, ny: float) -> tuple[float, float, float, float]:
    """Sample normalized coordinates in [-0.5, 0.5] returning RGBA in [0..255]."""
    sdf_card = rounded_rect_sdf(nx, ny, 0.455, 0.455, 0.115)
    if sdf_card > 0.02:
        return 0.0, 0.0, 0.0, 0.0

    # Background rounded dark slate card (#1e293b -> #0f172a gradient)
    t_diag = max(0.0, min(1.0, (nx + ny + 0.9) / 1.8))
    bg_r = 30.0 * (1.0 - t_diag) + 15.0 * t_diag
    bg_g = 41.0 * (1.0 - t_diag) + 23.0 * t_diag
    bg_b = 59.0 * (1.0 - t_diag) + 42.0 * t_diag

    card_alpha = max(0.0, min(1.0, (0.015 - sdf_card) / 0.03))
    r, g, b = bg_r, bg_g, bg_b

    # Subtle inner border highlight
    if -0.022 < sdf_card < 0.005:
        border_w = 0.25 * max(0.0, 1.0 - abs(sdf_card + 0.008) / 0.014)
        r = r * (1.0 - border_w) + 148.0 * border_w
        g = g * (1.0 - border_w) + 163.0 * border_w
        b = b * (1.0 - border_w) + 184.0 * border_w

    # Color wheel spectrum ring
    rad = math.hypot(nx, ny)
    outer_r = 0.355
    inner_r = 0.235
    if inner_r - 0.02 <= rad <= outer_r + 0.02:
        ring_dist = max(inner_r - rad, rad - outer_r)
        ring_cov = max(0.0, min(1.0, (0.012 - ring_dist) / 0.024))
        if ring_cov > 0.0:
            angle_deg = (math.degrees(math.atan2(ny, nx)) + 90.0) % 360.0
            hr, hg, hb = hsv_to_rgb(angle_deg, 0.88, 0.98)
            r = r * (1.0 - ring_cov) + hr * ring_cov
            g = g * (1.0 - ring_cov) + hg * ring_cov
            b = b * (1.0 - ring_cov) + hb * ring_cov

    # Crisp '#' hex glyph in center
    strokes = [
        (-0.044, -0.115, -0.072, 0.115),
        (0.072, -0.115, 0.044, 0.115),
        (-0.115, -0.044, 0.115, -0.044),
        (-0.125, 0.044, 0.105, 0.044),
    ]
    min_d = min(dist_to_segment(nx, ny, *seg) for seg in strokes)
    half_stroke = 0.021
    glyph_cov = max(0.0, min(1.0, (half_stroke + 0.010 - min_d) / 0.020))
    if glyph_cov > 0.0:
        r = r * (1.0 - glyph_cov) + 248.0 * glyph_cov
        g = g * (1.0 - glyph_cov) + 250.0 * glyph_cov
        b = b * (1.0 - glyph_cov) + 252.0 * glyph_cov

    return r, g, b, card_alpha * 255.0


def render_png(size: int, supersample: int = 3) -> bytes:
    raw_rows = bytearray()
    inv = 1.0 / (size * supersample)
    ss_count = supersample * supersample

    for y in range(size):
        raw_rows.append(0)  # PNG filter type 0 (None)
        for x in range(size):
            acc_r = acc_g = acc_b = acc_a = 0.0
            for sy in range(supersample):
                ny = (y * supersample + sy + 0.5) * inv - 0.5
                for sx in range(supersample):
                    nx = (x * supersample + sx + 0.5) * inv - 0.5
                    pr, pg, pb, pa = sample_pixel(nx, ny)
                    acc_r += pr * (pa / 255.0)
                    acc_g += pg * (pa / 255.0)
                    acc_b += pb * (pa / 255.0)
                    acc_a += pa
            avg_a = acc_a / ss_count
            if avg_a > 0.5:
                weight = avg_a / 255.0 * ss_count
                out_r = max(0, min(255, int(round(acc_r / weight))))
                out_g = max(0, min(255, int(round(acc_g / weight))))
                out_b = max(0, min(255, int(round(acc_b / weight))))
                out_a = max(0, min(255, int(round(avg_a))))
            else:
                out_r = out_g = out_b = out_a = 0
            raw_rows.extend((out_r, out_g, out_b, out_a))

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), level=9)
    return b"".join([
        b"\x89PNG\r\n\x1a\n",
        chunk(b"IHDR", ihdr),
        chunk(b"IDAT", idat),
        chunk(b"IEND", b""),
    ])


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    icons_dir = root / "icons"
    icons_dir.mkdir(parents=True, exist_ok=True)
    for size in (16, 32, 48, 96, 128):
        supersample = 4 if size <= 32 else 3
        out_path = icons_dir / f"icon-{size}.png"
        out_path.write_bytes(render_png(size, supersample=supersample))
        print(f"Generated {out_path} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
