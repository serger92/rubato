#!/usr/bin/env python3
"""Draws icons/*.png (no dependencies). Bars whose spacing stretches and tightens: rubato."""
import os, struct, zlib
OUT = os.path.join(os.path.dirname(__file__), "..", "icons")
DECK, AMBER, TEAL = (0x1d, 0x20, 0x27), (0xff, 0xb5, 0x47), (0x4f, 0xd8, 0xc4)
# x centre, height (fractions of the drawing area), colour
BARS = [(.05, .30, AMBER), (.165, .62, AMBER), (.30, 1.0, AMBER), (.48, .74, TEAL), (.70, .92, AMBER), (.95, .42, AMBER)]
W = .085

def rrect(px, py, cx, cy, w, h, r):  # signed distance to a rounded rectangle
    dx, dy = abs(px - cx) - w / 2 + r, abs(py - cy) - h / 2 + r
    return (max(dx, 0) ** 2 + max(dy, 0) ** 2) ** .5 + min(max(dx, dy), 0) - r

def draw(size, tile, radius, art):
    """tile: side of the dark tile, art: side of the bars area (fractions of the icon)."""
    c, rows = size / 2, []
    side, a = tile * size, art * size
    for y in range(size):
        row = bytearray(b"\0")
        for x in range(size):
            px, py = x + .5, y + .5
            alpha = 1 if tile >= 1 and not radius else min(1, max(0, .5 - rrect(px, py, c, c, side, side, radius * side)))
            col = DECK
            for bx, h, k in BARS:
                m = min(1, max(0, .5 - rrect(px, py, c + (bx - .5) * a, c, W * a, h * a * .9, W * a / 2)))
                if m: col = tuple(round(o + (n - o) * m) for o, n in zip(col, k))
            row += bytes((*col, round(alpha * 255)))
        rows.append(bytes(row))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b"")

for name, *a in [("icon-192", 192, .92, .22, .56), ("icon-512", 512, .92, .22, .56), ("maskable-512", 512, 1, 0, .5), ("apple-touch-icon", 180, 1, 0, .58), ("favicon-48", 48, 1, .22, .7)]:
    with open(os.path.join(OUT, name + ".png"), "wb") as f: f.write(draw(*a))
