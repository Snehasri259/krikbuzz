import math
import os
import struct
import zlib

OUT_DIR = r"C:\Users\rgukt\.gemini\antigravity\scratch\krikbuzz-live\krikbuzz-web\public"


def hex_rgba(h: str, a: int = 255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


BG = hex_rgba("#080D19")
BLUE = hex_rgba("#2878FF")
LIVE = hex_rgba("#B7F34A")
BALL = hex_rgba("#FF5263")
WHITE = hex_rgba("#F5F7FB")


def blend(dst, src):
    sa = src[3] / 255.0
    da = dst[3] / 255.0
    out_a = sa + da * (1 - sa)
    if out_a <= 0:
        return (0, 0, 0, 0)
    r = (src[0] * sa + dst[0] * da * (1 - sa)) / out_a
    g = (src[1] * sa + dst[1] * da * (1 - sa)) / out_a
    b = (src[2] * sa + dst[2] * da * (1 - sa)) / out_a
    return (int(round(r)), int(round(g)), int(round(b)), int(round(out_a * 255)))


def sdf_rounded_rect(x, y, cx, cy, hw, hh, r):
    dx = abs(x - cx) - hw + r
    dy = abs(y - cy) - hh + r
    return math.hypot(max(dx, 0.0), max(dy, 0.0)) + min(max(dx, dy), 0.0) - r


def sdf_capsule(x, y, x1, y1, x2, y2, radius):
    pax, pay = x - x1, y - y1
    bax, bay = x2 - x1, y2 - y1
    h = max(0.0, min(1.0, (pax * bax + pay * bay) / (bax * bax + bay * bay)))
    return math.hypot(pax - bax * h, pay - bay * h) - radius


def render_icon(size: int) -> bytes:
    buf = bytearray(size * size * 4)
    scale = size / 192.0

    def draw_px(ix, iy, col):
        idx = (iy * size + ix) * 4
        if col[3] == 255:
            buf[idx : idx + 4] = bytes(col)
        else:
            res = blend((buf[idx], buf[idx + 1], buf[idx + 2], buf[idx + 3]), col)
            buf[idx : idx + 4] = bytes(res)

    for iy in range(size):
        y = (iy + 0.5) / scale
        for ix in range(size):
            x = (ix + 0.5) / scale
            # Rounded square background
            d_bg = sdf_rounded_rect(x, y, 96, 96, 96, 96, 40)
            if d_bg > 1.0:
                continue
            bg_alpha = int(max(0.0, min(1.0, 0.5 - d_bg)) * 255)
            draw_px(ix, iy, (BG[0], BG[1], BG[2], bg_alpha))

            # Speed lines
            for y_line, x1, x2, col in (
                (68, 22, 64, BLUE),
                (96, 14, 56, LIVE),
                (124, 22, 64, BLUE),
            ):
                d = sdf_capsule(x, y, x1, y_line, x2, y_line, 6.2)
                if d < 1.0:
                    a = int(max(0.0, min(1.0, 0.5 - d)) * 255)
                    draw_px(ix, iy, (col[0], col[1], col[2], a))

            # Cricket ball circle
            d_ball = math.hypot(x - 120, y - 96) - 49.0
            if d_ball < 1.0:
                a = int(max(0.0, min(1.0, 0.5 - d_ball)) * 255)
                draw_px(ix, iy, (BALL[0], BALL[1], BALL[2], a))

                # Dashed curved seams inside ball
                for offset in (-12.0, 8.0):
                    # Quadratic bezier approx x(t) = 120 + offset + 18 * (1 - (2t-1)^2)
                    t = (y - 46.0) / 100.0
                    if 0.04 <= t <= 0.96:
                        seam_x = 114.0 + offset + 18.0 * (1.0 - (2.0 * t - 1.0) ** 2)
                        dash_phase = (t * 14.0) % 1.0
                        if dash_phase < 0.58:
                            ds = abs(x - seam_x) - 2.3
                            if ds < 1.0:
                                sa = int(max(0.0, min(1.0, 0.5 - ds)) * 240)
                                draw_px(ix, iy, (WHITE[0], WHITE[1], WHITE[2], sa))

    return bytes(buf)


def encode_png(width: int, height: int, rgba: bytes) -> bytes:
    def chunk(ctype: bytes, data: bytes) -> bytes:
        c = ctype + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(rgba[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), 9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def write_ico(path: str, png32: bytes):
    # ICO container holding a 32x32 PNG image
    header = struct.pack("<HHH", 0, 1, 1)
    entry = struct.pack("<BBBBHHII", 32, 32, 0, 0, 1, 32, len(png32), 6 + 16)
    with open(path, "wb") as f:
        f.write(header + entry + png32)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for sz, name in ((192, "icon-192.png"), (512, "icon-512.png"), (180, "apple-touch-icon.png")):
        rgba = render_icon(sz)
        png = encode_png(sz, sz, rgba)
        out = os.path.join(OUT_DIR, name)
        with open(out, "wb") as f:
            f.write(png)
        print(f"Wrote {out} ({len(png)} bytes)")

    png32 = encode_png(32, 32, render_icon(32))
    ico_path = os.path.join(OUT_DIR, "favicon.ico")
    write_ico(ico_path, png32)
    print(f"Wrote {ico_path} ({os.path.getsize(ico_path)} bytes)")


if __name__ == "__main__":
    main()
