#!/usr/bin/env python3
"""Screenshot renderer for Comet Kart.

The build VM's headless Chrome is blocked by a WebGL domain policy, so the
four dossier screenshots are rendered here with PIL from the exact race
states the game's own simulation produces (tools/shot-state.mjs exports
them; ?shot= in the browser stages the identical moments). Same track
geometry, same kart positions/laps/items, same HUD layout as render.js and
hud.js — only the rasteriser differs.

Usage: node tools/shot-state.mjs > tools/shot-state.json && python3 tools/shots.py
"""
import json
import math
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1280, 800
DATA = json.load(open(os.path.join(ROOT, "tools", "shot-state.json")))
TRACK = DATA["track"]
POINTS = TRACK["points"]

FONT_DIRS = ["/usr/share/fonts/truetype/dejavu", "/usr/share/fonts/truetype/noto"]


def font(size, bold=True):
    names = ["DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf",
             "NotoSans-Bold.ttf" if bold else "NotoSans-Regular.ttf"]
    for d in FONT_DIRS:
        for n in names:
            p = os.path.join(d, n)
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


class Cam:
    def __init__(self, spec):
        self.x, self.y = spec["x"], spec["y"]
        self.zoom = spec["zoom"] * min(W / 1180, H / 760) / 1.0
        # shot-state zoom already carries the staging factor; match hud scale
        self.zoom = spec["zoom"] * (W / 1280) * 1.19

    def __call__(self, x, y):
        return (W / 2 + (x - self.x) * self.zoom,
                H / 2 + (y - self.y) * self.zoom)

    def s(self, v):
        return v * self.zoom


def ribbon(extra):
    left = [(p["x"] + p["nx"] * (p["width"] / 2 + extra),
             p["y"] + p["ny"] * (p["width"] / 2 + extra)) for p in POINTS]
    right = [(p["x"] - p["nx"] * (p["width"] / 2 + extra),
              p["y"] - p["ny"] * (p["width"] / 2 + extra)) for p in POINTS][::-1]
    return left + right


def poly(draw, cam, pts, fill=None, outline=None, width=1):
    sp = [cam(x, y) for x, y in pts]
    draw.polygon(sp, fill=fill, outline=outline, width=max(1, round(width)))


def line(draw, cam, pts, fill, width, closed=False):
    sp = [cam(x, y) for x, y in pts]
    if closed:
        sp = sp + [sp[0]]
    draw.line(sp, fill=fill, width=max(1, round(width)), joint="curve")


def rot_pts(cx, cy, angle, local):
    ca, sa = math.cos(angle), math.sin(angle)
    return [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in local]


def draw_world(img, shot):
    d = ImageDraw.Draw(img, "RGBA")
    cam = Cam(shot["cam"])
    # Water and island.
    d.rectangle([0, 0, W, H], fill=(10, 46, 74))
    for i in range(46):
        x = -1750 + (i * 389) % 3400
        y = -1370 + (i * 613) % 2800
        a, b = cam(x, y), cam(x + 74, y)
        d.line([a, b], fill=(255, 190, 110, 52), width=4)
    for (x, y, ang, c) in [(-260, 900, 0.3, "#e8b04b"), (180, 940, -0.2, "#d95f4b"),
                           (640, 900, 0.15, "#4ba3e8"), (-820, 860, 0.5, "#7ac74f")]:
        poly(d, cam, rot_pts(x, y, ang, [(-52, 0), (40, -17), (62, 0), (40, 17)]),
             fill=hex_rgb(c))
        poly(d, cam, rot_pts(x, y, ang, [(2, 0), (-30, -26), (-30, 4)]),
             fill=(244, 234, 210))
        line(d, cam, rot_pts(x, y, ang, [(2, -30), (2, 8)]), (90, 58, 22), cam.s(3.4))
        cx, cy = cam(x + 6, y)
        r = cam.s(7)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 243, 196))
    # Sand rim + grass with mown stripes.
    for inset, color, rad in [(0, (185, 141, 90), 260), (46, (28, 101, 68), 220)]:
        x0, y0 = cam(-1250 + inset, -950 + inset)
        x1, y1 = cam(1450 - inset, 950 - inset)
        d.rounded_rectangle([x0, y0, x1, y1], radius=cam.s(rad), fill=color)
    for x in range(-1250, 1450, 190):
        x0, y0 = cam(x, -950)
        x1, y1 = cam(x + 95, 950)
        d.rectangle([x0, y0, x1, y1], fill=(255, 255, 255, 15))
    for i in range(90):
        x = -1250 + 70 + (i * 521) % 2560
        y = -950 + 70 + (i * 887) % 1760
        cx, cy = cam(x, y)
        rx, ry = cam.s(52 + (i % 5) * 16), cam.s(26 + (i % 3) * 11)
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry],
                  fill=(10, 60, 36, 33) if i % 2 else (70, 170, 100, 20))
    flower = [(255, 210, 62), (255, 143, 179), (255, 255, 255), (255, 179, 71)]
    for i in range(700):
        x = -1250 + 56 + (i * 613) % 2588
        y = -950 + 56 + (i * 977) % 1788
        cx, cy = cam(x, y)
        r = cam.s(2.6 if i % 9 == 0 else 1.8)
        d.ellipse([cx - r, cy - r, cx + r, cy + r],
                  fill=flower[i % 4] if i % 9 == 0 else (190, 255, 205, 41))
    # Shortcut dirt ribbon + sign.
    sc = TRACK["shortcut"]
    left, right = [], []
    for i, p in enumerate(sc):
        q = sc[min(i + 1, len(sc) - 1)]
        r = sc[max(i - 1, 0)]
        a = math.atan2(q["y"] - r["y"], q["x"] - r["x"])
        left.append((p["x"] - math.sin(a) * 34, p["y"] + math.cos(a) * 34))
        right.append((p["x"] + math.sin(a) * 34, p["y"] - math.cos(a) * 34))
    poly(d, cam, left + right[::-1], fill=(185, 138, 82))
    mid = sc[20]
    sx, sy = cam(mid["x"] - 66, mid["y"] - 58)
    d.rounded_rectangle([sx - 62, sy - 20, sx + 62, sy + 18], radius=7,
                        fill=(255, 210, 62))
    d.text((sx, sy - 1), "SHORTCUT >", font=font(19), fill=(74, 44, 0), anchor="mm")
    # Kerbs then asphalt.
    poly(d, cam, ribbon(11), fill=(217, 59, 59))
    for side in (1, -1):
        pts = [(p["x"] + p["nx"] * side * (p["width"] / 2 + 5),
                p["y"] + p["ny"] * side * (p["width"] / 2 + 5)) for p in POINTS]
        for i in range(0, len(pts), 6):
            seg = pts[i:i + 4]
            if len(seg) > 1:
                line(d, cam, seg, (247, 247, 242), cam.s(15))
    poly(d, cam, ribbon(0), fill=(63, 70, 92))
    line(d, cam, [(p["x"], p["y"]) for p in POINTS], (12, 14, 22, 51),
         cam.s(40), closed=True)
    for i in range(0, len(POINTS), 2):
        p = POINTS[i]
        off = (i * 37) % 81 - 40
        cx, cy = cam(p["x"] + p["nx"] * off, p["y"] + p["ny"] * off)
        r = cam.s(2.1)
        d.ellipse([cx - r, cy - r, cx + r, cy + r],
                  fill=(255, 255, 255, 18) if i % 4 else (0, 0, 0, 41))
    for side in (1, -1):
        pts = [(p["x"] + p["nx"] * side * (p["width"] / 2 - 5),
                p["y"] + p["ny"] * side * (p["width"] / 2 - 5)) for p in POINTS]
        line(d, cam, pts, (255, 255, 255, 190), cam.s(4), closed=True)
    for i in range(0, len(POINTS), 10):
        seg = [(p["x"], p["y"]) for p in POINTS[i:i + 6]]
        if len(seg) > 1:
            line(d, cam, seg, (255, 210, 62, 128), cam.s(5))
    draw_start(d, cam)
    draw_lantern_string(d, cam)
    draw_pads_boxes(d, cam, shot)
    draw_decor(d, cam)
    for slick in shot["slicks"]:
        cx, cy = cam(slick["x"], slick["y"])
        d.ellipse([cx - cam.s(25), cy - cam.s(17), cx + cam.s(25), cy + cam.s(17)],
                  fill=(18, 18, 26, 225))
        d.ellipse([cx - cam.s(14), cy - cam.s(9), cx - cam.s(2), cy - cam.s(2)],
                  fill=(140, 200, 255, 128))
    for comet in shot["comets"]:
        draw_comet(d, cam, comet)
    for kart in sorted(shot["karts"], key=lambda k: k["y"]):
        draw_kart(d, cam, kart)
    return cam


def draw_start(d, cam):
    p = POINTS[TRACK["startIndex"]]
    half, cell = p["width"] / 2, 15
    for row in range(2):
        y = -half
        while y < half:
            dark = (row + round((y + half) / cell)) % 2 == 0
            pts = rot_pts(p["x"], p["y"], p["angle"],
                          [(row * cell - cell, y), (row * cell, y),
                           (row * cell, min(y + cell, half)),
                           (row * cell - cell, min(y + cell, half))])
            poly(d, cam, pts, fill=(20, 22, 28) if dark else (247, 247, 242))
            y += cell
    a = (p["x"] + p["nx"] * (half + 26), p["y"] + p["ny"] * (half + 26))
    b = (p["x"] - p["nx"] * (half + 26), p["y"] - p["ny"] * (half + 26))
    line(d, cam, [a, b], (34, 48, 62), cam.s(15))
    for i in range(14):
        t0 = i / 14
        gx, gy = a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0
        seg = rot_pts(gx, gy, p["angle"],
                      [(0, -5), ((half * 2 + 52) / 14, -5),
                       ((half * 2 + 52) / 14, 5), (0, 5)])
        poly(d, cam, seg, fill=(247, 247, 242) if i % 2 else (20, 22, 28))
    for post in (a, b):
        px, py = cam(*post)
        r = cam.s(13)
        d.ellipse([px - r, py - r, px + r, py + r], fill=(255, 166, 66))
        r = cam.s(6)
        d.ellipse([px - r, py - r, px + r, py + r], fill=(255, 220, 150))
    # Grid slots.
    for slot in range(8):
        row, col = divmod(slot, 2)
        idx = (TRACK["startIndex"] - 6 - row * 7) % len(POINTS)
        gp = POINTS[idx]
        lat = -27 if col == 0 else 27
        gx, gy = gp["x"] + gp["nx"] * lat, gp["y"] + gp["ny"] * lat
        pts = rot_pts(gx, gy, gp["angle"],
                      [(-24, -17), (24, -17), (24, 17), (-24, 17)])
        sp = [cam(x, y) for x, y in pts]
        d.line(sp + [sp[0]], fill=(255, 255, 255, 140), width=2)


def draw_lantern_string(d, cam):
    cols = [(255, 179, 71), (255, 122, 89), (255, 210, 62), (255, 93, 143)]
    for i in range(0, len(POINTS), 7):
        p = POINTS[i]
        for side in (1, -1):
            x = p["x"] + p["nx"] * side * (p["width"] / 2 + 30)
            y = p["y"] + p["ny"] * side * (p["width"] / 2 + 30)
            cx, cy = cam(x, y)
            halo = cam.s(27)
            d.ellipse([cx - halo, cy - halo, cx + halo, cy + halo],
                      fill=(255, 180, 90, 24))
            rx, ry = cam.s(9.5), cam.s(12.5)
            d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry],
                      fill=cols[(i // 7) % len(cols)])
            rx, ry = cam.s(4.4), cam.s(7.4)
            d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry],
                      fill=(255, 244, 200))
            d.rectangle([cx - cam.s(4.5), cy - cam.s(15), cx + cam.s(4.5),
                         cy - cam.s(11.6)], fill=(90, 58, 22))
            d.rectangle([cx - cam.s(4.5), cy + cam.s(11.6), cx + cam.s(4.5),
                         cy + cam.s(15)], fill=(90, 58, 22))


def draw_pads_boxes(d, cam, shot):
    for pad in shot["pads"]:
        pts = rot_pts(pad["x"], pad["y"], pad["angle"],
                      [(-28, -38), (28, -38), (28, 38), (-28, 38)])
        poly(d, cam, pts, fill=(24, 20, 34, 184))
        sp = [cam(x, y) for x, y in pts]
        d.line(sp + [sp[0]], fill=(255, 140, 26), width=max(2, round(cam.s(4))))
        inner = rot_pts(pad["x"], pad["y"], pad["angle"],
                        [(-24, -34), (24, -34), (24, 34), (-24, 34)])
        poly(d, cam, inner, fill=(255, 122, 26, 107))
        for dx in (-14, 8):
            chev = rot_pts(pad["x"], pad["y"], pad["angle"],
                           [(dx - 10, -24), (dx + 12, 0), (dx - 10, 24)])
            line(d, cam, chev, (255, 243, 196), cam.s(8))
    for box in shot["boxes"]:
        cx, cy = cam(box["x"], box["y"])
        s = cam.s(20)
        d.ellipse([cx - s, cy + s * 0.7, cx + s, cy + s * 1.15],
                  fill=(0, 0, 0, 70))
        d.rounded_rectangle([cx - s, cy - s, cx + s, cy + s], radius=8,
                            fill=(46, 168, 255), outline=(255, 255, 255), width=3)
        d.text((cx, cy + 1), "?", font=font(30), fill=(255, 255, 255), anchor="mm")


def draw_decor(d, cam):
    placed = 0
    for i in range(260):
        if placed >= 110:
            break
        x = -1250 + 90 + (i * 733) % (2700 - 180)
        y = -950 + 90 + (i * 1049) % (1900 - 180)
        if any((POINTS[k]["x"] - x) ** 2 + (POINTS[k]["y"] - y) ** 2 < 130 ** 2
               for k in range(0, len(POINTS), 9)):
            continue
        placed += 1
        cx, cy = cam(x, y)
        if i % 4 == 0:
            halo = cam.s(46)
            d.ellipse([cx - halo, cy - cam.s(22) - halo,
                       cx + halo, cy - cam.s(22) + halo],
                      fill=(255, 170, 80, 24))
            d.line([cx, cy + cam.s(16), cx, cy - cam.s(14)],
                   fill=(74, 53, 32), width=3)
            r = cam.s(12)
            d.ellipse([cx - r, cy - cam.s(36), cx + r, cy - cam.s(8)],
                      fill=(255, 166, 66))
            d.ellipse([cx - r / 2, cy - cam.s(30), cx + r / 2, cy - cam.s(14)],
                      fill=(255, 220, 150))
        else:
            d.ellipse([cx - cam.s(26) + 8, cy - cam.s(11) + 11,
                       cx + cam.s(26) + 8, cy + cam.s(11) + 11],
                      fill=(0, 0, 0, 56))
            d.rectangle([cx - cam.s(3), cy + cam.s(8), cx + cam.s(3),
                         cy + cam.s(22)], fill=(90, 58, 22))
            base = (18, 73, 42) if i % 3 else (23, 92, 51)
            for ox, oy, rr in [(-13, 5, 16), (13, 5, 16), (0, -9, 19), (0, 8, 17)]:
                r = cam.s(rr)
                d.ellipse([cx + cam.s(ox) - r, cy + cam.s(oy) - r,
                           cx + cam.s(ox) + r, cy + cam.s(oy) + r], fill=base)
            for ox, oy, rr in [(-9, -6, 8.5), (8, -11, 7.5), (1, 2, 8.5)]:
                r = cam.s(rr)
                d.ellipse([cx + cam.s(ox) - r, cy + cam.s(oy) - r,
                           cx + cam.s(ox) + r, cy + cam.s(oy) + r],
                          fill=(35, 122, 70))
            for dd in range(5):
                px = cx + cam.s(-12 + (i * 7 + dd * 11) % 25)
                py = cy + cam.s(-14 + (i * 5 + dd * 9) % 22)
                r = cam.s(1.9)
                d.ellipse([px - r, py - r, px + r, py + r],
                          fill=(190, 255, 205, 128))
    # Tyre stacks on corner outsides.
    for i in range(20, len(POINTS), 44):
        p = POINTS[i]
        if abs(p.get("curve", 0)) < 0.004:
            continue
        side = -1 if p["curve"] > 0 else 1
        for s_idx in range(3):
            q = POINTS[(i + s_idx * 2) % len(POINTS)]
            x = q["x"] + q["nx"] * side * (q["width"] / 2 + 54)
            y = q["y"] + q["ny"] * side * (q["width"] / 2 + 54)
            cx, cy = cam(x, y)
            for rr, col in [(11, (242, 242, 234) if s_idx % 2 else (217, 59, 59)),
                            (7, (28, 31, 38)), (3, (74, 80, 100))]:
                r = cam.s(rr)
                d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
    # Lighthouse at the hairpin.
    hp = POINTS[TRACK["hairpin"]]
    lx, ly = cam(hp["x"] - 190, hp["y"] - 150)
    for band in range(5):
        w = cam.s(24 - band * 2.6)
        y0 = ly - cam.s(band * 24)
        d.rectangle([lx - w, y0 - cam.s(24), lx + w, y0],
                    fill=(242, 242, 234) if band % 2 else (217, 59, 59))
    d.rectangle([lx - cam.s(15), ly - cam.s(132), lx + cam.s(15), ly - cam.s(120)],
                fill=(34, 48, 62))
    r = cam.s(9)
    d.ellipse([lx - r, ly - cam.s(112) - r, lx + r, ly - cam.s(112) + r],
              fill=(255, 233, 138))
    # Grandstand: stepped tiers, two-tone crowd, bunting, flag poles.
    gx, gy = cam(120, 790)
    gw, gh = cam.s(500), cam.s(92)
    d.rounded_rectangle([gx - gw / 2 + cam.s(2), gy - gh / 2 + cam.s(8),
                         gx + gw / 2 + cam.s(2), gy + gh / 2 + cam.s(8)],
                        radius=10, fill=(0, 0, 0, 71))
    d.rounded_rectangle([gx - gw / 2, gy - gh / 2, gx + gw / 2, gy + gh / 2],
                        radius=10, fill=(43, 58, 74))
    for r_, col in enumerate([(58, 76, 97), (51, 68, 90), (45, 62, 82)]):
        y0 = gy - cam.s(14) + r_ * cam.s(20)
        d.rectangle([gx - cam.s(244), y0, gx + cam.s(244), y0 + cam.s(19)],
                    fill=col)
        d.rectangle([gx - cam.s(244), y0, gx + cam.s(244), y0 + cam.s(2.4)],
                    fill=(255, 255, 255, 33))
    d.rounded_rectangle([gx - gw / 2, gy - gh / 2, gx + gw / 2, gy - gh / 2 + cam.s(27)],
                        radius=8, fill=(255, 210, 62))
    d.text((gx, gy - gh / 2 + cam.s(13)), "* COMET KART GRAND PRIX *",
           font=font(max(13, round(cam.s(19)))), fill=(34, 48, 62), anchor="mm")
    crowd = ["#ff5d8f", "#3e9b4f", "#7a5cff", "#ff8c1a",
             "#12b5a5", "#f2c418", "#e23b3b", "#1e7bff"]
    skin = [(242, 196, 155), (201, 138, 90), (138, 90, 58), (247, 215, 181)]
    for r_ in range(3):
        for c in range(34):
            if (c * 7 + r_ * 13) % 17 == 0:
                continue
            cx = gx - cam.s(232) + c * cam.s(14) + (r_ % 2) * cam.s(5)
            cy = gy - cam.s(6) + r_ * cam.s(20)
            rr = cam.s(5.6)
            d.pieslice([cx - rr, cy + cam.s(5.5) - rr, cx + rr,
                        cy + cam.s(5.5) + rr], 180, 360,
                       fill=hex_rgb(crowd[(r_ * 34 + c * 3) % 8]))
            rr = cam.s(3.9)
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr],
                      fill=skin[(c + r_ * 2) % 4])
    for c in range(25):
        bx = gx - cam.s(240) + c * cam.s(20)
        by = gy - cam.s(18)
        d.polygon([(bx, by), (bx + cam.s(15), by),
                   (bx + cam.s(7.5), by + cam.s(11))],
                  fill=hex_rgb(crowd[c % 8]))
    for side in (-1, 1):
        fx = gx + side * cam.s(242)
        d.line([fx, gy - cam.s(44), fx, gy - cam.s(86)],
               fill=(223, 233, 242), width=max(2, round(cam.s(3.4))))
        d.polygon([(fx, gy - cam.s(86)), (fx - side * cam.s(34), gy - cam.s(78)),
                   (fx, gy - cam.s(68))],
                  fill=(226, 59, 59) if side < 0 else (30, 123, 255))


def draw_comet(d, cam, comet):
    cx, cy = cam(comet["x"], comet["y"])
    flame = rot_pts(comet["x"], comet["y"], comet["angle"],
                    [(-12, -8), (-46, 0), (-12, 8)])
    poly(d, cam, flame, fill=(255, 122, 26, 220))
    r = cam.s(15)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 210, 62),
              outline=(184, 134, 11), width=3)
    d.text((cx, cy), "*", font=font(22), fill=(122, 74, 0), anchor="mm")


def draw_kart(d, cam, kart, scale=1.0, at=None, angle=None):
    x, y = at if at else (kart["x"], kart["y"])
    ang = kart["angle"] if angle is None else angle
    z = cam.zoom * scale

    ks = (1.36 if kart.get("isPlayer") else 1.26) if at is None else 1.0

    def P(local):
        return [(W / 2 + (px - cam.x) * cam.zoom if at is None else x + (px - kart["x"]) * scale,
                 H / 2 + (py - cam.y) * cam.zoom if at is None else y + (py - kart["y"]) * scale)
                for px, py in rot_pts(kart["x"], kart["y"], ang,
                                      [(lx * ks, ly * ks) for lx, ly in local])]

    if at is None:
        # Headlight cone + player gold ring, mirroring render.js.
        d.polygon(P([(24, -6), (94, -21), (94, 21), (24, 6)]),
                  fill=(255, 236, 170, 22))
        if kart.get("isPlayer"):
            cx, cy = P([(0, 4)])[0]
            rx, ry = 40 * z * ks, 28.5 * z * ks
            d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry],
                      outline=(255, 210, 62), width=max(3, round(4.4 * z)))
            rx, ry = 45 * z * ks, 32.5 * z * ks
            d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry],
                      outline=(255, 255, 255, 217), width=max(2, round(2 * z)))
        if abs(kart.get("speed", 0)) > 255 or kart.get("boostT", 0) > 0:
            ln = 20 + abs(kart["speed"]) * 0.11
            for oy, lw, shrink in [(-19, 3.4, 0), (0, 2.6, 14), (19, 3.4, 6)]:
                a_, b_ = P([(-30, oy), (-30 - ln + shrink, oy)])
                d.line([a_, b_], fill=(255, 255, 255, 66),
                       width=max(2, round(lw * z)))
    if kart.get("smoke", 0) > 0.05 or kart.get("drifting"):
        for side in (-1, 1):
            cx, cy = P([(-22, side * 15)])[0]
            r = 16 * z
            d.ellipse([cx - r, cy - r * 0.55, cx + r, cy + r * 0.55],
                      fill=(240, 240, 240, 105))
            if kart.get("driftTier", 0) > 0:
                d.ellipse([cx - 6 * z, cy - 6 * z, cx + 6 * z, cy + 6 * z],
                          fill=(255, 140, 26) if kart["driftTier"] >= 2 else (55, 200, 232))
    if kart.get("boostT", 0) > 0:
        d.polygon(P([(-24, -9), (-62, 0), (-24, 9)]), fill=(255, 90, 26, 235))
        d.polygon(P([(-24, -5), (-48, 0), (-24, 5)]), fill=(255, 210, 62))
    # Shadow, wheels, body, stripe, nose, spoiler.
    cx, cy = P([(3, 6)])[0]
    d.ellipse([cx - 27 * z, cy - 18 * z, cx + 27 * z, cy + 18 * z],
              fill=(0, 0, 0, 82))
    for wx, wy, front in [(16, -16, 1), (16, 16, 1), (-16, -18, 0), (-16, 18, 0)]:
        ww, wh = (15, 10.5) if front else (19, 13.5)
        d.polygon(P([(wx - ww / 2, wy - wh / 2), (wx + ww / 2, wy - wh / 2),
                     (wx + ww / 2, wy + wh / 2), (wx - ww / 2, wy + wh / 2)]),
                  fill=(20, 22, 28))
        hx2, hy2 = P([(wx, wy)])[0]
        r = (3 if front else 4) * z
        d.ellipse([hx2 - r, hy2 - r, hx2 + r, hy2 + r], fill=(199, 210, 221))
    body = P([(-24, -14), (-4, -17), (14, -13), (26, -6), (33, 0),
              (26, 6), (14, 13), (-4, 17), (-24, 14), (-26, 0)])
    if kart.get("isPlayer") and at is None:
        d.line(body + [body[0]], fill=(255, 255, 255),
               width=max(3, round(6.5 * z)), joint="curve")
    d.polygon(body, fill=hex_rgb(kart["color"]))
    d.line(body + [body[0]], fill=(10, 16, 26), width=max(2, round(2.8 * z)),
           joint="curve")
    for side in (-1, 1):
        pod = P([(-9 + 10.5 * math.cos(t / 8 * math.pi * 2),
                  side * 11.5 + 4.4 * math.sin(t / 8 * math.pi * 2))
                 for t in range(8)])
        d.polygon(pod, fill=(34, 48, 62))
    d.polygon(P([(-22, -3.4), (20, -3.4), (20, 3.4), (-22, 3.4)]),
              fill=hex_rgb(kart["accent"]))
    d.polygon(P([(25, -15), (31.5, -15), (31.5, 15), (25, 15)]),
              fill=(34, 48, 62))
    for side in (-1, 1):
        ex, ey = P([(-26, side * 7)])[0]
        r = 3.1 * z
        d.ellipse([ex - r, ey - r, ex + r, ey + r], fill=(154, 165, 177))
    d.polygon(P([(-31, -19), (-23.5, -19), (-23.5, 19), (-31, 19)]),
              fill=(34, 48, 62))
    for y0, y1 in [(-19, -13), (13, 19)]:
        d.polygon(P([(-31, y0), (-23.5, y0), (-23.5, y1), (-31, y1)]),
                  fill=hex_rgb(kart["accent"]))
    # Seat, arms, steering wheel, striped helmet, number roundel.
    d.polygon(P([(-15, -11.5), (6, -11.5), (6, 11.5), (-15, 11.5)]),
              fill=(34, 48, 62))
    for side in (-1, 1):
        a_, b_ = P([(-4, side * 8), (7, side * 4.5)])
        d.line([a_, b_], fill=hex_rgb(kart["accent"]),
               width=max(2, round(4.4 * z)))
    hx, hy = P([(-4, 0)])[0]
    r = 10.4 * z
    d.ellipse([hx - r, hy - r, hx + r, hy + r], fill=hex_rgb(kart["accent"]))
    r = 9.4 * z
    d.ellipse([hx - r, hy - r, hx + r, hy + r], fill=hex_rgb(kart["color"]))
    d.polygon(P([(-13.2, -1.9), (5.2, -1.9), (5.2, 1.9), (-13.2, 1.9)]),
              fill=hex_rgb(kart["accent"]))
    vx, vy = P([(2.2, 0)])[0]
    d.ellipse([vx - 4.0 * z, vy - 5.6 * z, vx + 4.0 * z, vy + 5.6 * z],
              fill=(191, 233, 255))
    nx, ny = P([(20, 0)])[0]
    r = 7.4 * z
    d.ellipse([nx - r, ny - r, nx + r, ny + r], fill=(255, 255, 255))
    d.text((nx, ny), str(kart["number"]), font=font(max(10, round(11 * z))),
           fill=(34, 48, 62), anchor="mm")
    if kart.get("shieldT", 0) > 0:
        cx, cy = P([(0, 0)])[0]
        r = 34 * z
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(120, 225, 255, 56),
                  outline=(190, 245, 255), width=3)
    if kart.get("isPlayer") and at is None:
        cx, cy = P([(0, 0)])[0]
        d.polygon([(cx, cy - 40 * z), (cx - 10 * z, cy - 54 * z),
                   (cx + 10 * z, cy - 54 * z)], fill=(255, 210, 62),
                  outline=(34, 48, 62), width=2)
        d.rounded_rectangle([cx - 28 * z, cy - 82 * z, cx + 28 * z, cy - 54 * z],
                            radius=round(9 * z), fill=(255, 210, 62),
                            outline=(34, 48, 62), width=2)
        d.text((cx, cy - 68 * z), "YOU", font=font(max(13, round(19 * z))),
               fill=(34, 48, 62), anchor="mm")


ORDINAL = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"]
ITEM_LABEL = {
    "chili": ("CHILI", "Chili Turbo", (232, 65, 44)),
    "triple": ("CHILI", "Triple Chili", (255, 122, 26)),
    "shield": ("BUBBLE", "Bubble Shield", (55, 200, 232)),
    "oil": ("OIL", "Oil Slick", (207, 233, 255)),
    "comet": ("COMET", "Comet Shell", (255, 210, 62)),
}


def panel(d, x, y, w, h, fill=(16, 28, 40, 199)):
    d.rounded_rectangle([x, y, x + w, y + h], radius=14, fill=fill,
                        outline=(255, 255, 255, 90), width=2)


def fmt_time(sec):
    if sec is None:
        return "--:--.-"
    return f"{int(sec // 60)}:{sec % 60:04.1f}"


def draw_hud(d, shot, minimap=True):
    karts = {k["name"]: k for k in shot["karts"]}
    player = next(k for k in shot["karts"] if k["isPlayer"])
    panel(d, 18, 16, 238, 92)
    d.text((36, 34), f"LAP {min(player['lap'], 3)}/3", font=font(40),
           fill=(255, 210, 62))
    d.text((36, 78), fmt_time(shot["time"]), font=font(22), fill=(207, 233, 255))
    if player["bestLap"]:
        d.text((150, 80), f"best {fmt_time(player['bestLap'])}", font=font(18),
               fill=(159, 232, 177))
    panel(d, W - 196, 16, 178, 92)
    d.text((W - 107, 58), ORDINAL[player["rank"] - 1], font=font(52),
           fill=(255, 210, 62) if player["rank"] == 1 else (255, 255, 255),
           anchor="mm")
    d.text((W - 107, 92), f"of {len(shot['karts'])} karts", font=font(18),
           fill=(207, 233, 255), anchor="mm")
    # Standings.
    x, y = W - 196, 118
    panel(d, x, y, 178, 44 + len(shot["karts"]) * 27)
    d.text((x + 16, y + 8), "STANDINGS", font=font(16), fill=(159, 198, 232))
    for i, name in enumerate(shot["standings"]):
        kart = karts[name]
        row_y = y + 52 + i * 27
        if kart["isPlayer"]:
            d.rounded_rectangle([x + 7, row_y - 19, x + 171, row_y + 6],
                                radius=7, fill=(255, 210, 62, 72))
        d.ellipse([x + 14, row_y - 14, x + 30, row_y + 2],
                  fill=hex_rgb(kart["color"]))
        d.text((x + 38, row_y - 9), f"{i + 1}. {name}", font=font(18),
               fill=(255, 210, 62) if kart["isPlayer"] else (255, 255, 255))
        if kart["finished"]:
            d.text((x + 162, row_y - 9), "FIN", font=font(14),
                   fill=(255, 255, 255), anchor="ra")
    draw_item_slot(d, player)
    draw_speed(d, player)
    if minimap:
        draw_minimap(d, shot)
    if player.get("drifting"):
        w, x, y = 300, W // 2 - 150, H - 64
        panel(d, x, y, w, 44)
        d.text((x + 16, y + 11), "DRIFT", font=font(18), fill=(159, 198, 232))
        d.rounded_rectangle([x + 92, y + 14, x + 280, y + 30], radius=8,
                            fill=(255, 255, 255, 46))
        frac = min(1.0, player["driftCharge"] / 1.55)
        color = (255, 140, 26) if player["driftTier"] >= 2 else (55, 200, 232)
        d.rounded_rectangle([x + 92, y + 14, x + 92 + 188 * frac, y + 30],
                            radius=8, fill=color)
        d.text((W // 2, y - 14), "release: BIG boost!", font=font(20),
               fill=(255, 140, 26), anchor="mm")
    if shot["banner"]:
        d.text((W // 2, H * 0.3), shot["banner"], font=font(76),
               fill=(255, 210, 62), anchor="mm", stroke_width=8,
               stroke_fill=(34, 48, 62))


def draw_item_slot(d, player):
    x, y, size = 18, H - 150, 118
    panel(d, x, y, size, size + 14, fill=(16, 28, 40, 217))
    d.text((x + size / 2, y + 16), "ITEM", font=font(17),
           fill=(159, 198, 232), anchor="mm")
    if player["item"]:
        icon, name, color = ITEM_LABEL[player["item"]]
        d.text((x + size / 2, y + 58), icon, font=font(23 if len(icon) > 6 else 29),
               fill=color, anchor="mm")
        d.text((x + size / 2, y + 94), name, font=font(17), fill=color,
               anchor="mm")
        if player["itemCount"] > 1:
            bx, by = x + size - 2, y + 34
            d.ellipse([bx - 16, by - 16, bx + 16, by + 16],
                      fill=(255, 210, 62), outline=(34, 48, 62), width=2)
            d.text((bx, by), f"x{player['itemCount']}", font=font(19),
                   fill=(34, 48, 62), anchor="mm")
        d.text((x + size / 2, y + 118), "SPACE to use", font=font(14),
               fill=(159, 198, 232), anchor="mm")
    else:
        d.text((x + size / 2, y + 62), "?", font=font(54),
               fill=(255, 255, 255, 90), anchor="mm")
        d.text((x + size / 2, y + 104), "grab a ? box", font=font(14),
               fill=(159, 198, 232), anchor="mm")
    for label, dy, color, size_ in [("shield up", -16, (143, 232, 255), 19),
                                    ("BOOST!", -44, (255, 140, 26), 22)]:
        key = "shieldT" if label == "shield up" else "boostT"
        if player.get(key, 0) > 0:
            d.rounded_rectangle([x + 6, y + dy - 15, x + size - 6, y + dy + 15],
                                radius=9, fill=(16, 28, 40, 210))
            d.text((x + size / 2, y + dy), label, font=font(size_),
                   fill=color, anchor="mm")


def draw_speed(d, player):
    kmh = round(abs(player["speed"]) * 0.36)
    x, y = W - 218, H - 118
    panel(d, x, y, 200, 100)
    d.text((x + 118, y + 52), str(kmh), font=font(58),
           fill=(255, 140, 26) if kmh > 130 else (255, 255, 255), anchor="rm")
    d.text((x + 186, y + 60), "km/h", font=font(21), fill=(159, 198, 232),
           anchor="rm")
    d.rounded_rectangle([x + 16, y + 78, x + 184, y + 89], radius=6,
                        fill=(255, 255, 255, 46))
    frac = min(1.0, kmh / 165)
    if frac > 0.02:
        d.rounded_rectangle([x + 16, y + 78, x + 16 + 168 * frac, y + 89],
                            radius=6,
                            fill=(255, 93, 44) if kmh > 130 else (55, 200, 232))


def draw_minimap(d, shot):
    xs = [p["x"] for p in POINTS]
    ys = [p["y"] for p in POINTS]
    w, h, x, y = 236, 176, W // 2 - 118, 14
    panel(d, x, y, w, h, fill=(10, 34, 52, 184))
    s = min((w - 26) / (max(xs) - min(xs)), (h - 26) / (max(ys) - min(ys)))
    ox = x + w / 2 - (min(xs) + max(xs)) / 2 * s
    oy = y + h / 2 - (min(ys) + max(ys)) / 2 * s
    sc = [(ox + p["x"] * s, oy + p["y"] * s) for p in TRACK["shortcut"]]
    d.line(sc, fill=(185, 138, 82), width=4)
    pts = [(ox + p["x"] * s, oy + p["y"] * s) for p in POINTS]
    d.line(pts + [pts[0]], fill=(232, 244, 255), width=7, joint="curve")
    st = POINTS[TRACK["startIndex"]]
    sx, sy = ox + st["x"] * s, oy + st["y"] * s
    d.rectangle([sx - 5, sy - 5, sx + 5, sy + 5], fill=(255, 210, 62))
    for kart in shot["karts"]:
        mx, my = ox + kart["x"] * s, oy + kart["y"] * s
        r = 7 if kart["isPlayer"] else 5.4
        d.ellipse([mx - r, my - r, mx + r, my + r], fill=hex_rgb(kart["color"]),
                  outline=(255, 210, 62) if kart["isPlayer"] else (16, 32, 46),
                  width=3 if kart["isPlayer"] else 2)
    d.text((x + w / 2, y + h - 12), "LANTERN HARBOR", font=font(13),
           fill=(159, 198, 232), anchor="mm")


def draw_countdown(d, shot):
    cx, cy = W // 2, max(int(H * 0.26), 252)
    panel(d, cx - 150, cy - 58, 300, 116, fill=(16, 28, 40, 225))
    for i in range(3):
        lit = i < 2
        d.ellipse([cx - 78 + i * 78 - 30, cy - 38, cx - 78 + i * 78 + 30, cy + 22],
                  fill=(255, 59, 48) if lit else (255, 255, 255, 56),
                  outline=(12, 22, 32), width=4)
    d.text((cx, cy + 42), "GET READY...", font=font(24), fill=(255, 210, 62),
           anchor="mm")
    d.text((cx, 62), "COMET KART", font=font(58), fill=(255, 210, 62),
           anchor="mm", stroke_width=8, stroke_fill=(34, 48, 62))
    d.text((cx, 104),
           "Lantern Harbor Grand Prix - 8 karts, 3 laps, items & drift boost",
           font=font(20), fill=(207, 233, 255), anchor="mm",
           stroke_width=4, stroke_fill=(34, 48, 62))
    for i in range(28):
        d.rectangle([cx - 210 + i * 15, 114, cx - 195 + i * 15, 123],
                    fill=(247, 247, 242) if i % 2 else (20, 22, 28))


def draw_finish(img, shot):
    d = ImageDraw.Draw(img, "RGBA")
    d.rectangle([0, 0, W, H], fill=(8, 24, 40, 148))
    conf = [(255, 210, 62), (255, 93, 143), (55, 200, 232),
            (122, 199, 79), (255, 140, 26), (255, 255, 255)]
    for i in range(130):
        fx = (i * 173) % W + math.sin(12.5 * 1.7 + i * 2.3) * 14
        fy = (i * 291 + 12.5 * (46 + (i % 5) * 13)) % (H + 30) - 15
        ang = 12.5 * (1.4 + (i % 4) * 0.5) + i
        pts = [(fx + dx * math.cos(ang) - dy * math.sin(ang),
                fy + dx * math.sin(ang) + dy * math.cos(ang))
               for dx, dy in [(-5, -2.4), (5, -2.4), (5, 2.4), (-5, 2.4)]]
        d.polygon(pts, fill=conf[i % 6])
    karts = {k["name"]: k for k in shot["karts"]}
    player = next(k for k in shot["karts"] if k["isPlayer"])
    cx = W // 2
    if player["rank"] == 1:
        headline = "YOU WIN THE GRAND PRIX!"
    elif player["rank"] <= 3:
        headline = f"{ORDINAL[player['rank'] - 1]} - on the podium!"
    else:
        headline = f"Finished {ORDINAL[player['rank'] - 1]}"
    d.text((cx, H * 0.085), headline, font=font(50), fill=(255, 210, 62),
           anchor="mm", stroke_width=6, stroke_fill=(34, 48, 62))
    podium = [karts[n] for n in shot["standings"][:3]]
    base_y = H * 0.455
    steps = [(podium[1], cx - 210, 92, "2", (199, 210, 221)),
             (podium[0], cx, 138, "1", (242, 196, 24)),
             (podium[2], cx + 210, 62, "3", (217, 154, 91))]
    cam = Cam(shot["cam"])
    for kart, sx, hgt, label, color in steps:
        d.rounded_rectangle([sx - 88, base_y - hgt, sx + 88, base_y],
                            radius=10, fill=color, outline=(20, 30, 44, 115),
                            width=3)
        for i in range(11):
            d.rectangle([sx - 88 + i * 16, base_y - 14, sx - 72 + i * 16, base_y],
                        fill=(247, 247, 242) if i % 2 else (20, 22, 28))
        d.text((sx, base_y - hgt / 2), label, font=font(56),
               fill=(20, 30, 44, 190), anchor="mm")
        ghost = dict(kart, smoke=0, boostT=0, shieldT=0, spinT=0,
                     drifting=False, isPlayer=False)
        draw_kart(d, cam, ghost, scale=1.85, at=(sx, base_y - hgt - 40),
                  angle=-math.pi / 2)
        if label == "1":
            tx, ty = sx + 84, base_y - hgt - 66
            d.polygon([(tx - 17, ty - 20), (tx + 17, ty - 20),
                       (tx + 12, ty + 4), (tx + 4, ty + 10), (tx + 4, ty + 18),
                       (tx - 4, ty + 18), (tx - 4, ty + 10), (tx - 12, ty + 4)],
                      fill=(255, 210, 62), outline=(168, 123, 0), width=2)
            d.arc([tx - 28, ty - 20, tx - 12, ty - 4], 90, 270,
                  fill=(168, 123, 0), width=3)
            d.arc([tx + 12, ty - 20, tx + 28, ty - 4], 270, 90,
                  fill=(168, 123, 0), width=3)
            d.rectangle([tx - 13, ty + 18, tx + 13, ty + 24],
                        fill=(255, 210, 62), outline=(168, 123, 0), width=2)
        panel(d, sx - 56, base_y - hgt - 126, 112, 34, fill=(16, 28, 40, 209))
        d.text((sx, base_y - hgt - 109), kart["name"], font=font(24),
               fill=(255, 210, 62) if kart["isPlayer"] else (255, 255, 255),
               anchor="mm")
    table_w, table_x, table_y = 560, cx - 280, H * 0.495
    panel(d, table_x, table_y, table_w, 46 + len(shot["karts"]) * 31,
          fill=(10, 28, 44, 230))
    d.text((cx, table_y + 26), "RESULTS - Lantern Harbor GP", font=font(23),
           fill=(255, 210, 62), anchor="mm")
    for i, name in enumerate(shot["standings"]):
        kart = karts[name]
        y = table_y + 66 + i * 31
        if kart["isPlayer"]:
            d.rounded_rectangle([table_x + 12, y - 24, table_x + table_w - 12, y + 8],
                                radius=8, fill=(255, 210, 62, 66))
        d.ellipse([table_x + 34, y - 17, table_x + 54, y + 3],
                  fill=hex_rgb(kart["color"]))
        d.text((table_x + 68, y - 11), f"{i + 1}.  {name}", font=font(23),
               fill=(255, 210, 62) if kart["isPlayer"] else (255, 255, 255))
        if kart["bestLap"]:
            d.text((table_x + table_w - 190, y - 9),
                   f"best {fmt_time(kart['bestLap'])}", font=font(18),
                   fill=(159, 232, 177), anchor="ra")
        detail = fmt_time(kart["finishTime"]) if kart["finished"] else "still racing"
        d.text((table_x + table_w - 30, y - 11), detail, font=font(21),
               fill=(207, 233, 255), anchor="ra")
    by = H * 0.955
    d.rounded_rectangle([cx - 200, by - 32, cx + 200, by + 32], radius=16,
                        fill=(255, 140, 26))
    d.text((cx, by), "RACE AGAIN  (Enter / R)", font=font(28),
           fill=(255, 255, 255), anchor="mm")


def render(name, filename):
    shot = DATA["shots"][name]
    img = Image.new("RGB", (W, H), (10, 46, 74))
    draw_world(img, shot)
    # Dusk vignette, mirroring render.js.
    vig = Image.new("L", (W // 4, H // 4), 0)
    vd = ImageDraw.Draw(vig)
    for i in range(60):
        a = round(107 * (i / 60) ** 2)
        vd.ellipse([-i * 3, -i * 2, W // 4 + i * 3, H // 4 + i * 2],
                   outline=a, width=4)
    vig = vig.resize((W, H)).filter(__import__("PIL.ImageFilter", fromlist=["x"]).GaussianBlur(60))
    img = Image.composite(Image.new("RGB", (W, H), (4, 12, 28)), img, vig)
    d = ImageDraw.Draw(img, "RGBA")
    if shot["screen"] == "finished":
        draw_finish(img, shot)
    else:
        draw_hud(d, shot, minimap=shot["screen"] != "countdown")
        if shot["screen"] == "countdown":
            draw_countdown(d, shot)
    out = os.path.join(ROOT, "screenshots", filename)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.save(out, quality=88)
    print(out, os.path.getsize(out))


if __name__ == "__main__":
    render("grid", "1-grid.jpg")
    render("race", "2-race.jpg")
    render("item", "3-items.jpg")
    render("finish", "4-finish.jpg")
