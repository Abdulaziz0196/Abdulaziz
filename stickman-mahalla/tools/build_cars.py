#!/usr/bin/env python3
"""Mashinalarni protsedura yo'li bilan yasaydi: korpus (SDF) -> bo'laklar (eshik, kapot, bagaj, oyna, chiroq, g'ildirak, salon)
-> SMC1 fayllar (site/models/cars/<nom>.bin).  O'yin shularni yuklaydi.

Ishlatish (kerak: numpy scipy scikit-image meshoptimizer):
    python3 tools/build_cars.py malibu [--glb out.glb] [--h 0.025] [--open]
"""
import sys
import os
import argparse
import time
import numpy as np
from scipy.interpolate import PchipInterpolator

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from carlib import *  # noqa


class Prof:
    """z bo'yicha silliq profil"""

    def __init__(self, pts):
        pts = sorted(pts)
        z, v = zip(*pts)
        self.f = PchipInterpolator(z, v, extrapolate=False)
        self.df = self.f.derivative()
        self.lo, self.hi = z[0], z[-1]

    def __call__(self, z):
        return self.f(np.clip(z, self.lo, self.hi))

    def d(self, z):
        return self.df(np.clip(z, self.lo, self.hi))


from car_specs import *  # noqa


def sphere_cap(x, y, z, c, r):
    return np.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) - r


class Car:
    def __init__(self, s):
        self.s = s
        self.hw, self.ybot, self.ytop, self.rad = Prof(s['hw']), Prof(s['ybot']), Prof(s['ytop']), Prof(s['rad'])
        self.roof, self.cabw = Prof(s['roof']), Prof(s['cabw'])
        self.wh = s['wheels']

    # ---------------------------------------------------------- SDF
    def cabin_hw(self, y, z):
        s = self.s
        roof = self.roof(z)
        t = np.clip((y - s['belt']) / np.maximum(roof - s['belt'], 0.05), 0, 1)
        return self.cabw(z) * (1 - s['tum'] * t ** 1.25)

    def sdf(self, x, y, z):
        s = self.s
        ax = np.abs(x)
        hw, yb, yt, rr = self.hw(z), self.ybot(z), self.ytop(z), self.rad(z)
        axs = ax + s['sill_in'] * np.clip(1 - (y - yb) / 0.45, 0, 1) ** 2
        d_low = rrect(axs, y, 0.0, (yb + yt) / 2, hw, (yt - yb) / 2, rr)
        d_low = np.maximum(d_low, np.maximum(z - s['zf'], s['zr'] - z))
        belt = s['belt']
        roof = self.roof(z)
        slope = self.roof.d(z)
        cw = self.cabin_hw(y, z)
        d_side = (ax - cw) * 0.93
        d_top = (y - roof) / np.sqrt(1 + slope ** 2)
        d_cab = smax(d_side, d_top, s.get('roof_r', 0.11))
        d_cab = np.maximum(d_cab, (belt - 0.2) - y)
        d_cab = np.maximum(d_cab, np.maximum(z - self.roof.hi, self.roof.lo - z))
        d = smin(d_low, d_cab, 0.07)
        for it_ in s.get('add', []):
            fn_, k_ = it_ if isinstance(it_, tuple) else (it_, s.get('add_k', 0.06))
            d = smin(d, fn_(x, y, z), k_)
        for it_ in s.get('cut', []):
            fn_, k_ = it_ if isinstance(it_, tuple) else (it_, 0.02)
            d = smax(d, -fn_(x, y, z), k_)
        w = self.wh
        for zc in (w['zf'], w['zr']):
            Ra = w['R'] + w.get('arch', 0.04)
            arch = np.maximum(np.hypot(y - w['R'], z - zc) - Ra, (w['x'] - w['w'] - 0.045) - ax)
            d = smax(d, -arch, 0.03)
        return d

    def nrm(self, P):
        return grad(self.sdf, P)

    # ---------------------------------------------------------- hududlar (musbat = ichkarida)
    def door_f(self, side, zf, zr):
        s = self.s
        y0, y1 = s['door_y']
        zc, hz, yc, hy = (zf + zr) / 2, (zf - zr) / 2, (y0 + y1) / 2, (y1 - y0) / 2

        def f(P):
            x, y, z = P.T
            n = self.nrm(P)
            poly = -rrect(z, y, zc, yc, hz, hy, 0.05)
            return np.minimum(poly, np.minimum(side * x - 0.3, (side * n[:, 0] - 0.40) * 0.5))
        return f

    def window_f(self, side, zf, zr, mf=0.0, mr=0.05):
        """oyna: old chegarasi (A ustun) normal bilan, orqa chegarasi mr"""
        s = self.s
        zc, hz = (zf + zr) / 2, (zf - zr) / 2
        zf2, zr2 = zf - mf, zr + mr
        zc, hz = (zf2 + zr2) / 2, (zf2 - zr2) / 2
        yb = s['belt'] + s.get('win_lo', 0.035)

        def f(P):
            x, y, z = P.T
            n = self.nrm(P)
            poly = -rrect(z, y, zc, (yb + 1.8) / 2, hz, (1.8 - yb) / 2, 0.035)
            return np.minimum(poly, (side * n[:, 0] - s.get('win_n', 0.52)) * 0.5)
        return f

    def hood_f(self):
        h = self.s['hood']
        zlo, zhi = min(h['z0'], h['z1']), max(h['z0'], h['z1'])

        def f(P):
            x, y, z = P.T
            n = self.nrm(P)
            hx = np.interp(z, [zlo, zhi], [h['hx'], h['hx1']] if h['z0'] < h['z1'] else [h['hx1'], h['hx']])
            dz = np.minimum(z - zlo, zhi - z)
            return np.minimum(np.minimum(hx - np.abs(x), dz), (n[:, 1] - h.get('ny', 0.5)) * 0.4)
        return f

    def trunk_f(self):
        h = self.s['trunk']
        zlo, zhi = min(h['z0'], h['z1']), max(h['z0'], h['z1'])

        def f(P):
            x, y, z = P.T
            n = self.nrm(P)
            dz = np.minimum(z - zlo, zhi - z)
            return np.minimum(np.minimum(h['hx'] - np.abs(x), dz), (n[:, 1] - h.get('ny', 0.45)) * 0.4)
        return f

    def shield_f(self, front=True):
        s = self.s
        c = s['wshield'] if front else s['rwindow']

        def f(P):
            x, y, z = P.T
            n = self.nrm(P)
            roof = self.roof(z)
            zr = np.minimum(z - c['z0'], c['z1'] - z)
            gate = (n[:, 2] - 0.15) if front else (-n[:, 2] - 0.15)
            lat = self.cabin_hw(y, z) - c.get('m', 0.075) - np.abs(x)
            return np.minimum(np.minimum(zr, lat), np.minimum(y - (roof - c.get('dy', 0.11)), gate * 0.4))
        return f

    def lamp_f(self, key, front):
        c = self.s[key]

        def f(P):
            x, y, z = P.T
            n = self.nrm(P)
            ax = np.abs(x)
            poly = -rrect(ax, y, c['x'], c['y'], c['hx'], c['hy'], c.get('r', 0.045))
            if front:
                gate = np.minimum(z - c['zmin'], (n[:, 2] - 0.05) * 0.5)
            else:
                gate = np.minimum(c['zmax'] - z, (-n[:, 2] - 0.05) * 0.5)
            return np.minimum(poly, gate)
        return f

    def box_f(self, c, front=True, zlim=1.8):
        def f(P):
            x, y, z = P.T
            n = self.nrm(P)
            poly = -rrect(x, y, c.get('cx', 0.0), c['y'], c['hx'], c['hy'], c.get('r', 0.04))
            if front:
                g = np.minimum(z - zlim, (n[:, 2] - 0.3) * 0.5)
            else:
                g = np.minimum(-zlim - z, (-n[:, 2] - 0.3) * 0.5)
            return np.minimum(poly, g)
        return f

    def under_f(self):
        """pastki qora qism: tag, old/orqa bamper pastki chegarasi, bo'sag'a"""
        s = self.s
        u = s.get('under', dict(front=0.40, rear=0.36, side=0.27))

        def f(P):
            x, y, z = P.T
            n = self.nrm(P)
            down = (-n[:, 1] - 0.35) * 0.5
            lim = np.where(z > 1.7, u['front'], np.where(z < -1.7, u['rear'], u['side']))
            body_lo = lim - y
            return np.maximum(down, body_lo)
        return f

    def paint_prop(self):
        pass


# ------------------------------------------------------------------ g'ildirak


def make_wheel(w, h=0.006):
    """aylanish o'qi +x; markaz (0,0,0); +x tashqi tomon."""
    R, ww, rr = w['R'], w['w'], w['rim']
    ext = R + 0.01
    lo = (-ww / 2 - 0.05, -ext, -ext)
    hi = (ww / 2 + 0.03, ext, ext)
    style = w.get('style', 'y5')

    def tire(x, y, z):
        r = np.hypot(y, z)
        d = rrect(r, x, (R + rr) / 2 - 0.004, 0.0, (R - rr) / 2 + 0.004, ww / 2, 0.05)
        # yon devordagi chiziqlar (relef)
        return d

    def rim(x, y, z):
        r = np.hypot(y, z)
        xf = ww / 2 - 0.045
        barrel = np.maximum(np.abs(r - (rr - 0.008)) - 0.010, np.abs(x) - (ww / 2 - 0.03))
        lip = torus_x(x, y, z, (ww / 2 - 0.032, 0, 0), rr - 0.004, 0.012)
        sp = np.full_like(x, 9.0)
        if style == 'y5':
            n, offs, rad = 5, (-0.17, 0.17), 0.017
        elif style == 'multi':
            n, offs, rad = 10, (0.0,), 0.012
        elif style == 'five':
            n, offs, rad = 5, (0.0,), 0.03
        else:  # 'mesh'
            n, offs, rad = 14, (0.0,), 0.0085
        for i in range(n):
            a0 = 2 * np.pi * i / n
            for da in offs:
                a = a0 + da
                ex, ey = np.cos(a) * (rr - 0.012), np.sin(a) * (rr - 0.012)
                sp = np.minimum(sp, capsule(x, y, z, (xf, 0.03 * np.cos(a0), 0.03 * np.sin(a0)), (xf - 0.012, ex, ey), rad))
        if style == 'center':
            hub = np.maximum(r - 0.05, np.abs(x - (xf - 0.005)) - 0.03)
        else:
            hub = np.maximum(r - 0.058, np.abs(x - (xf - 0.005)) - 0.026)
        face = smin(smin(sp, hub, 0.02), np.minimum(barrel, lip), 0.012)
        return face

    def disc(x, y, z):
        r = np.hypot(y, z)
        return np.maximum(np.maximum(r - (rr - 0.055), 0.075 - r), np.abs(x + 0.045) - 0.013)

    def caliper(x, y, z):
        return rbox(x, y, z, (-0.045, 0.11 * rr / 0.215, 0.07), (0.035, 0.05, 0.07), 0.015)

    out = []
    rimc = w.get('rim_color', (0.72, 0.74, 0.78))
    calc = w.get('cal_color', (0.7, 0.05, 0.04))
    for nm, fn_, col, mat in (('tire', tire, (0.025, 0.025, 0.028), 'tire'), ('rim', rim, rimc, 'rim'),
                              ('disc', disc, (0.30, 0.30, 0.32), 'rim'), ('cal', caliper, calc, 'rim')):
        V, F = mesh_sdf(fn_, lo, hi, h)
        N = grad(fn_, V)
        C = np.tile(col, (len(V), 1))
        out.append(dict(name=nm, mat=mat, V=V, N=N, C=C, F=F))
    return out


# ------------------------------------------------------------------ yordamchi qismlar


def small_part(fn, lo, hi, h):
    V, F = mesh_sdf(fn, lo, hi, h)
    return V, grad(fn, V), F


def make_interior(car, h=0.016):
    it = car.s['interior']
    comps = []  # (fn, color)
    ts = 0.22  # suyanchiq qiyaligi

    def seat(sx, sz):
        def fn(x, y, z):
            zs = z + ts * (y - 0.62)
            cush = rbox(x, y, z, (sx, 0.40, sz), (0.22, 0.065, 0.23), 0.05)
            back = rbox(x, y, zs, (sx, 0.62, sz - 0.20), (0.215, 0.27, 0.06), 0.05)
            head = rbox(x, y, zs, (sx, 0.99, sz - 0.21), (0.09, 0.08, 0.045), 0.04)
            side = rbox(x, y, zs, (sx, 0.55, sz - 0.12), (0.255, 0.16, 0.09), 0.05) if it.get('bolster') else 9.0
            return smin(smin(cush, back, 0.04), smin(head, side, 0.03), 0.03)
        return fn

    seat_col = it.get('seat_color', (0.20, 0.19, 0.17))
    for sx, sz in it['seats']:
        comps.append((seat(sx, sz), seat_col))
    if it.get('rear'):
        rz = it['rear']

        def bench(x, y, z):
            zs = z + ts * (y - 0.62)
            cush = rbox(x, y, z, (0, 0.40, rz), (0.62, 0.065, 0.22), 0.05)
            back = rbox(x, y, zs, (0, 0.62, rz - 0.19), (0.62, 0.27, 0.055), 0.05)
            hr = np.minimum(rbox(x, y, zs, (-0.38, 0.97, rz - 0.20), (0.09, 0.07, 0.04), 0.03),
                            np.minimum(rbox(x, y, zs, (0.38, 0.97, rz - 0.20), (0.09, 0.07, 0.04), 0.03),
                                       rbox(x, y, zs, (0.0, 0.97, rz - 0.20), (0.09, 0.07, 0.04), 0.03)))
            return smin(smin(cush, back, 0.04), hr, 0.03)
        comps.append((bench, seat_col))
    dz = it['dash_z']
    dcol = it.get('dash_color', (0.05, 0.05, 0.055))
    dy = it.get('dash_y', 0.80)
    hwd = it.get('dash_hw', 0.80)

    def dash(x, y, z):
        d = rbox(x, y, z, (0, dy, dz), (hwd, 0.09, 0.15), 0.06)
        for sx, _ in it['seats'][:1]:
            d = smin(d, rbox(x, y, z, (sx, dy + 0.10, dz - 0.10), (0.21, 0.05, 0.07), 0.04), 0.03)
        return d
    comps.append((dash, dcol))

    def console(x, y, z):
        return rbox(x, y, z, (0, 0.41, it.get('con_z', 0.3)), (0.085, 0.10, it.get('con_len', 0.45)), 0.04)
    comps.append((console, dcol))

    def floor(x, y, z):
        return rbox(x, y, z, (0, 0.305, it.get('floor_z', -0.15)), (0.70, 0.018, it.get('floor_hl', 1.2)), 0.012)
    comps.append((floor, (0.035, 0.035, 0.04)))

    # rul
    sx, sz = it['seats'][0]
    wx, wy, wz = sx, it.get('wheel_y', 0.80), it['wheel_z']
    nvec = np.array([0.0, 0.42, -0.91])
    nvec /= np.linalg.norm(nvec)

    def wheel(x, y, z):
        px, py, pz = x - wx, y - wy, z - wz
        a = px * nvec[0] + py * nvec[1] + pz * nvec[2]
        rx, ry, rz2 = px - a * nvec[0], py - a * nvec[1], pz - a * nvec[2]
        rho = np.sqrt(rx * rx + ry * ry + rz2 * rz2)
        ring = np.hypot(rho - 0.17, a) - 0.016
        hub = np.maximum(rho - 0.045, np.abs(a) - 0.02)
        # 3 ta spitsa: ichki qismni to'ldirish (diskka o'xshash yengil)
        spokes = np.maximum(rho - 0.16, np.abs(a) - 0.008)
        cap = capsule(x, y, z, (wx, wy - 0.04, wz + 0.03), (wx, wy - 0.18, wz + 0.17), 0.022)
        return smin(smin(ring, hub, 0.02), np.minimum(cap, np.maximum(spokes, -(rho - 0.05) * 0 + (np.abs(x - wx) - 0.2))), 0.01) if False else smin(smin(ring, hub, 0.02), cap, 0.015)
    comps.append((wheel, (0.025, 0.025, 0.028)))

    lo = (-0.95, 0.28, it.get('z_lo', -1.5))
    hi = (0.95, 1.12, it.get('z_hi', 1.05))

    def union(x, y, z):
        d = comps[0][0](x, y, z)
        for fn, _ in comps[1:]:
            d = smin(d, fn(x, y, z), 0.012)
        return d
    V, F = mesh_sdf(union, lo, hi, h)
    N = grad(union, V)
    ds = np.stack([fn(V[:, 0], V[:, 1], V[:, 2]) for fn, _ in comps], 0)
    idx = ds.argmin(0)
    cols = np.array([c for _, c in comps])
    C = cols[idx]
    return V, N, C, F


def make_mirror(car, side):
    m = car.s['mirror']
    cx, cy, cz = side * m['x'], m['y'], m['z']

    def fn(x, y, z):
        hous = ellipsoid(x, y, z, (cx, cy, cz), (0.048, 0.05, 0.088))
        stalk = capsule(x, y, z, (side * (m['x'] - 0.11), cy - 0.075, cz + 0.035), (cx - side * 0.02, cy - 0.015, cz + 0.01), 0.011)
        return smin(hous, stalk, 0.02)
    lo = (min(cx, side * (m['x'] - 0.13)) - 0.03, cy - 0.12, cz - 0.12)
    hi = (max(cx, side * (m['x'] - 0.13)) + 0.03, cy + 0.08, cz + 0.12)
    V, F = mesh_sdf(fn, lo, hi, 0.005)
    N = grad(fn, V)
    C = np.ones((len(V), 3))
    glass = (N[:, 2] < -0.55) & (np.abs(V[:, 0] - cx) < 0.04)
    C[glass] = (0.04, 0.05, 0.065)
    return V, N, C, F


def surface_x(car, y, z, side):
    lo, hi = 0.2, 1.4
    for _ in range(40):
        mid = (lo + hi) / 2
        d = car.sdf(np.array([mid]), np.array([y]), np.array([z]))[0]
        if d > 0:
            hi = mid
        else:
            lo = mid
    return side * (lo + hi) / 2


def make_handle(car, side, y, z):
    sx = surface_x(car, y, z, side)
    cx = sx - side * 0.004

    def fn(x, y_, z_):
        return rbox(x, y_, z_, (cx, y, z), (0.018, 0.013, 0.07), 0.011)
    V, F = mesh_sdf(fn, (cx - 0.04, y - 0.04, z - 0.1), (cx + 0.04, y + 0.04, z + 0.1), 0.004)
    # korpus ichidagi qismini kesamiz (faqat tashqariga chiqqan qism kerak)
    keep = car.sdf(V[:, 0], V[:, 1], V[:, 2]) > -0.002
    fkeep = keep[F].all(1)
    m = Mesh(V, F[fkeep]).compact()
    if m.tris == 0:
        return None
    N = grad(fn, m.V)
    return m.V, N, np.ones((len(m.V), 3)), m.F




def make_bay(car, h=0.012):
    """kapot ostidagi va bagajdagi sodda tafsilotlar"""
    comps = car.s.get('bay', [])
    if not comps:
        return None

    def mk(c):
        return lambda x, y, z: rbox(x, y, z, c['c'], c['h'], c.get('r', 0.03))
    fns = [(mk(c), c['col']) for c in comps]

    def union(x, y, z):
        d = fns[0][0](x, y, z)
        for f, _ in fns[1:]:
            d = np.minimum(d, f(x, y, z))
        return d
    lo = np.min([np.array(c['c']) - np.array(c['h']) for c in comps], 0) - 0.03
    hi = np.max([np.array(c['c']) + np.array(c['h']) for c in comps], 0) + 0.03
    V, F = mesh_sdf(union, tuple(lo), tuple(hi), h)
    N = grad(union, V)
    ds = np.stack([f(V[:, 0], V[:, 1], V[:, 2]) for f, _ in fns], 0)
    C = np.array([c for _, c in fns])[ds.argmin(0)]
    return V, N, C, F


# ------------------------------------------------------------------ AO


def wheel_sdf(car):
    w = car.wh

    def f(x, y, z):
        d = np.full_like(x, 9.0)
        for sx in (1, -1):
            for zc in (w['zf'], w['zr']):
                cxw = sx * (w['x'] - w['w'] / 2)
                q = np.maximum(np.hypot(y - w['R'], z - zc) - w['R'], np.abs(x - cxw) - w['w'] / 2)
                d = np.minimum(d, q)
        return d
    return f


def ao_colors(car, V, N, strength=0.55):
    wsd = wheel_sdf(car)

    def field(x, y, z):
        return np.minimum(np.minimum(car.sdf(x, y, z), y), wsd(x, y, z))
    occ = np.zeros(len(V))
    tot = 0.0
    for dd, wt in ((0.035, 1.0), (0.08, 0.8), (0.16, 0.6), (0.3, 0.4)):
        P = V + N * dd
        d = field(P[:, 0], P[:, 1], P[:, 2])
        occ += wt * np.clip((dd - d) / dd, 0, 1)
        tot += wt
    occ /= tot
    return np.clip(1.0 - strength * occ * 1.6, 0.25, 1.0)


# ------------------------------------------------------------------ bo'laklar


def livery(car, V):
    f = car.s.get('livery')
    return f(V) if f else 1.0


def interior_color(Ninner):
    c = np.tile((0.05, 0.05, 0.055), (len(Ninner), 1))
    up = Ninner[:, 1] < -0.5
    c[up] = (0.40, 0.38, 0.34)
    return c


def simp(mesh, ratio, err=0.002, minTris=60, n=None, lock=True, sloppy=False):
    if mesh.tris <= minTris:
        return mesh
    tgt = n if n is not None else max(minTris, int(mesh.tris * ratio))
    V, F = simplify(mesh.V, mesh.F, tgt, err, lock)
    if sloppy and len(F) > 2 * tgt + 40:
        V2, F2 = simplify_sloppy(mesh.V, mesh.F, tgt)
        if len(F2) < len(F):
            return Mesh(V2, F2)
    return Mesh(V, F)


def part(car, mesh, name, mat, group, color=None, ao=True, ratio=0.3, err=0.002, extra=None):
    if mesh.tris == 0:
        return []
    m = simp(mesh, ratio, err)
    V = m.V
    N = car.nrm(V)
    C = np.tile(color if color is not None else (1, 1, 1), (len(V), 1)).astype(float)
    if ao:
        C = C * ao_colors(car, V, N)[:, None]
    return [dict(name=name, mat=mat, group=group, V=V, N=N, C=C, F=m.F)]


def shell(car, mesh, name, group, t=0.04, ratio=0.3, err=0.002, extra=None, keep=None):
    """tashqi bo'lak (paint) + ichki qobiq + qirralar. extra: [(V,N,C,F)] paint ga qo'shiladigan mayda qismlar"""
    out = []
    if mesh.tris == 0:
        return out
    m = simp(mesh, ratio, err)
    V = m.V
    N = car.nrm(V)
    C = (ao_colors(car, V, N) * livery(car, V))[:, None] * np.ones((1, 3))
    Vi, Ni, Fi, Vs, Ns, Fs = thicken(V, N, m.F, t, keep)
    ex = extra or []
    pv, pn, pc, pf = merge([(V, N, C, m.F)] + [e for e in ex])
    out.append(dict(name=name + '_paint', mat='paint', group=group, V=pv, N=pn, C=pc, F=pf))
    # ichki qobiq: chegarasi qotirilgan holda yanada soddalashtiriladi
    mi = simp(Mesh(Vi, Fi), 0.3, 0.004, minTris=40)
    Ni2 = grad_union(Vi, Ni, mi.V)
    out.append(dict(name=name + '_in', mat='trim', group=group, V=mi.V, N=Ni2, C=interior_color(Ni2), F=mi.F))
    if len(Fs):
        out.append(dict(name=name + '_edge', mat='trim', group=group, V=Vs, N=Ns, C=np.tile((0.03, 0.03, 0.035), (len(Vs), 1)), F=Fs))
    return out


def carve(car, rest, f, band=0.010):
    fn = car.sdf
    inner, rest = clip_by(rest, f, -band, fn)
    piece, bnd = clip_by(inner, f, 0.0, fn)
    return rest, piece, bnd


GLASS = (0.05, 0.07, 0.09)
DARK = (0.02, 0.02, 0.025)


def region_list(car, spec):
    """(nom, f, mat, rang) -- korpus yuzasidagi tuzilmalar (ustuvorlik tartibida)"""
    R = []
    for nm, side, zf, zr in spec['doors']:
        R.append((nm + '_glass', car.window_f(side, zf, zr, *spec.get('win_m', {}).get(nm, (0.0, 0.05))), 'glass', GLASS))
    R += [('wshield', car.shield_f(True), 'glass', GLASS)]
    if 'rwindow' in spec:
        R.append(('rwindow', car.shield_f(False), 'glass', GLASS))
    R += [('headL', car.lamp_f('head', True), 'lamp', (0.9, 0.92, 0.95)), ('tailL', car.lamp_f('tail', False), 'lamp', (0.6, 0.02, 0.02))]
    for nm, mk, mat, col in spec.get('regions', []):
        R.append((nm, mk(car), mat, col))
    if 'grille' in spec:
        R.append(('grille', car.box_f(spec['grille'], True, 1.8), 'trim', DARK))
    for key, which in (('intake', True), ('intakeR', False)):
        if key in spec:
            R.append((key, car.box_f(spec[key], which, 1.7 if which else -1.7), 'trim', DARK))
    for key, which in (('plateF', True), ('plateR', False)):
        if key in spec:
            R.append((key, car.box_f(spec[key], which, 2.0 if which else -2.0), 'trim', (0.85, 0.85, 0.82)))
    return R


def apply_stripes(car, mesh, nm, group, q, err):
    """bo'yoq/dekor chiziqlari: mesh dan aniq iso-chiziq bo'yicha kesib alohida (trim) bo'lak qiladi"""
    out = []
    for sn, mk, mat, col in car.s.get('stripes', []):
        piece, mesh = clip_by(mesh, mk(car), 0.0, car.sdf)
        if piece.tris:
            out += part(car, piece, nm + '_' + sn, mat, group, col, ratio=0.3 * q, err=err)
    return mesh, out


def build(spec, h=0.025, q=1.0):
    t0 = time.time()
    car = Car(spec)
    fn = car.sdf
    V, F = mesh_sdf(fn, (-1.25, 0.0, -2.5), (1.25, 1.75, 2.5), h)
    print('korpus', len(V), 'vertex', len(F), 'tri', '%.1fs' % (time.time() - t0))
    M0 = Mesh(V, F)
    rest = M0
    parts = []
    gap = 0.004
    panels = []
    for nm, side, zf, zr in spec['doors']:
        panels.append((nm, car.door_f(side, zf, zr)))
    panels.append(('hood', car.hood_f()))
    panels.append(('trunk', car.trunk_f()))
    patches = {}
    for nm, f in panels:
        inside, rest = clip_by(rest, f, 0.0, fn)
        patch, _g = clip_by(inside, f, gap, fn)
        patches[nm] = patch

    R0, E0 = 0.3 * q, 0.0022   # LOD0 soddalashtirish
    meta = dict(panels={})
    # --- eshiklar
    for nm, side, zf, zr in spec['doors']:
        p = patches[nm]
        wf = car.window_f(side, zf, zr, *spec.get('win_m', {}).get(nm, (0.0, 0.05)))
        inner, p = clip_by(p, wf, -0.012, fn)
        glass, band = clip_by(inner, wf, 0.0, fn)
        parts += part(car, glass, nm + '_glass', 'glass', nm, GLASS, ratio=0.15 * q, err=E0)
        parts += part(car, band, nm + '_band', 'trim', nm, DARK, ratio=0.3 * q, err=E0)
        p, sp_ = apply_stripes(car, p, nm, nm, q, E0)
        parts += sp_
        extra = []
        hd = spec.get('handles', {}).get(nm)
        if hd:
            hh = make_handle(car, side, hd[0], hd[1])
            if hh:
                extra.append(shrink(hh, 0.25))
        if nm in spec.get('mirror_on', ()):
            extra.append(shrink(make_mirror(car, side), 0.25))
        parts += shell(car, p, nm, nm, ratio=R0, err=E0, extra=extra, keep=lambda mid, wf=wf: wf(mid) < -0.03)
        zf_v = patches[nm].V
        near = np.abs(zf_v[:, 2] - zf) < 0.03
        xo = np.abs(zf_v[near, 0]).max() if near.any() else 0.85
        meta['panels'][nm] = dict(kind='door', pivot=[round(side * (xo - 0.03), 4), 0.8, zf], axis=[0, 1, 0], angle=round(-side * 1.15, 3))
    for nm in ('hood', 'trunk'):
        pp, sp_ = apply_stripes(car, patches[nm], nm, nm, q, E0)
        parts += sp_
        parts += shell(car, pp, nm, nm, ratio=R0, err=E0)
    hz = spec['hood']
    hv = patches['hood'].V
    meta['panels']['hood'] = dict(kind='hood', pivot=[0, round(float(hv[:, 1].max()) - 0.02, 4), hz['z0']], axis=[1, 0, 0], angle=-0.95)
    tv = patches['trunk'].V
    tz = spec['trunk']
    meta['panels']['trunk'] = dict(kind='trunk', pivot=[0, round(float(tv[:, 1].max()) - 0.02, 4), tz['z0']], axis=[1, 0, 0], angle=1.1)

    # --- korpus tuzilmalari
    for nm, f, mat, col in region_list(car, spec):
        if nm.startswith('door'):
            continue
        rest, piece, bnd = carve(car, rest, f)
        parts += part(car, piece, nm, mat, 'body', col, ao=(mat != 'lamp'), ratio=(0.15 if mat == 'glass' else 0.3) * q, err=E0)
        parts += part(car, bnd, nm + '_band', 'trim', 'body', DARK, ratio=0.4 * q, err=E0)
    rest, sp_ = apply_stripes(car, rest, 'body', 'body', q, E0)
    parts += sp_
    under, rest = clip_by(rest, car.under_f(), 0.0, fn)
    parts += part(car, under, 'under', 'trim', 'body', (0.03, 0.03, 0.035), ratio=0.06 * q, err=0.006)
    pf_list = [f for _, f in panels]
    parts += shell(car, rest, 'body', 'body', ratio=R0, err=E0, keep=lambda mid: np.max([f(mid) for f in pf_list], 0) > -0.03)

    # salon va kapot ostidagi narsalar
    iv, inn, ic, ifc = make_interior(car)
    m = simp(Mesh(iv, ifc, inn), 1, 0.006, n=int(3000 * q))
    interior = dict(name='interior', mat='trim', group='body', V=m.V, N=grad_union(iv, inn, m.V), C=nearest_color(iv, ic, m.V), F=m.F)
    parts.append(interior)
    bay = make_bay(car)
    if bay is not None:
        bv, bn, bc, bf = bay
        m = simp(Mesh(bv, bf, bn), 1, 0.006, n=int(1200 * q))
        parts.append(dict(name='bay', mat='trim', group='body', V=m.V, N=grad_union(bv, bn, m.V), C=nearest_color(bv, bc, m.V), F=m.F))

    ex_full = []
    for ex in spec.get('extras', []):
        lo, hi = ex['box']
        V_, F_ = mesh_sdf(ex['fn'], lo, hi, ex.get('h', 0.006))
        N_ = grad(ex['fn'], V_)
        m_ = simp(Mesh(V_, F_, N_), 1, 0.003, minTris=60, n=ex.get('n', 2500))
        C_ = np.tile(ex.get('color', (0.02, 0.02, 0.025)), (len(m_.V), 1))
        parts.append(dict(name=ex['name'], mat=ex.get('mat', 'trim'), group='body', V=m_.V, N=grad(ex['fn'], m_.V), C=C_, F=m_.F))
        ex_full.append((ex, V_, F_))
    # g'ildiraklar
    wheel = make_wheel(spec['wheels'])
    wparts = []
    WT0 = dict(tire=1400, rim=2600, disc=220, cal=140)
    for w in wheel:
        m = simp(Mesh(w['V'], w['F']), 1, 0.01, minTris=40, n=int(WT0[w['name']] * q))
        wparts.append(dict(name=w['name'], mat=w['mat'], group='wheel', V=m.V, N=grad_union(w['V'], w['N'], m.V), C=nearest_color(w['V'], w['C'], m.V), F=m.F))
    print('LOD0 tayyor %.1fs  parts=%d tris=%d (g\'ildirak %d)' % (time.time() - t0, len(parts), sum(len(p['F']) for p in parts), sum(len(p['F']) for p in wparts)))
    return dict(car=car, M0=M0, ex_full=ex_full, parts=parts, wparts=wparts, meta=meta, interior=interior, wheel_full=wheel)


def shrink(t, ratio):
    V, N, C, F = t
    m = simp(Mesh(V, F, N), ratio, 0.004, minTris=40)
    return m.V, grad_union(V, N, m.V), nearest_color(V, C, m.V), m.F


def build_far(B, spec, q=1.0):
    """LOD1 va LOD2: yopiq mashina (bo'laksiz), materiallar bo'yicha birlashtirilgan"""
    car = B['car']
    fn = car.sdf
    rest = B['M0']
    pieces = []   # (mat, color, Mesh)
    for nm, f, mat, col in region_list(car, spec):
        piece, rest = clip_by(rest, f, 0.0, fn)
        pieces.append((mat, col, piece, nm))
    for sn, mk, mat, col in spec.get('stripes', []):
        piece, rest = clip_by(rest, mk(car), 0.0, fn)
        pieces.append((mat, col, piece, sn))
    under, rest = clip_by(rest, car.under_f(), 0.0, fn)
    # tagi (yer tomonga qaragan tekis qism) ko'rinmaydi: uzoq LOD larda tashlab yuboramiz
    Pu = under.V[under.F]
    nu = np.cross(Pu[:, 1] - Pu[:, 0], Pu[:, 2] - Pu[:, 0])
    nu /= np.linalg.norm(nu, axis=1, keepdims=True) + 1e-12
    keep = ~((nu[:, 1] < -0.6) & (Pu[:, :, 1].mean(1) < 0.45))
    under = Mesh(under.V, under.F[keep]).compact()
    pieces.append(('trim', (0.03, 0.03, 0.035), under, 'under'))
    pieces.append(('paint', (1, 1, 1), rest, 'paint'))
    cfg = {1: dict(paint=6500, glass=450, lamp=160, trim=700, err=0.003, lock=True),
           2: dict(paint=900, glass=70, lamp=26, trim=140, err=0.02, lock=False)}
    res = {1: [], 2: []}
    for lod in (1, 2):
        c = cfg[lod]
        tot = {}
        for mat, col, m, pn in pieces:
            tot[mat] = tot.get(mat, 0) + m.tris
        merged = {}
        for mat, col, m, pn in pieces:
            if m.tris == 0:
                continue
            tgt = max(6, int(c[mat] * q * m.tris / tot[mat]))
            ms = simp(m, 1, c['err'], minTris=4, n=tgt, lock=c['lock'], sloppy=(mat == 'trim' and (lod == 2 or pn == 'under')))
            V = ms.V
            N = car.nrm(V)
            C = np.tile(col, (len(V), 1)).astype(float)
            if mat != 'lamp':
                C = C * ao_colors(car, V, N)[:, None]
            if mat == 'paint':
                C = C * np.asarray(livery(car, V)).reshape(-1, 1)
            merged.setdefault(mat, []).append((V, N, C, ms.F))
        for mat, lst in merged.items():
            V, N, C, F = merge(lst)
            res[lod].append(dict(name='%s%d' % (mat, lod), mat=mat, group='closed', lod=lod, V=V, N=N, C=C, F=F))
    for ex, V_, F_ in B['ex_full']:
        for lod, n_ in ((1, ex.get('n1', 350)), (2, ex.get('n2', 70))):
            if lod not in ex.get('far', (1, 2)):
                continue
            ms = simp(Mesh(V_, F_), 1, 0.05, minTris=8, n=n_, lock=False, sloppy=True)
            Nn = grad(ex['fn'], ms.V)
            Cc = np.tile(ex.get('color', (0.02, 0.02, 0.025)), (len(ms.V), 1)).astype(float)
            res[lod].append(dict(name=ex['name'] + str(lod), mat=ex.get('mat', 'trim'), group='closed', lod=lod, V=ms.V, N=Nn, C=Cc, F=ms.F))
    it = B['interior']
    m = simp(Mesh(it['V'], it['F']), 1, 0.01, minTris=40, n=int(900 * q))
    m1 = dict(name='interior1', mat='trim', group='closed', lod=1, V=m.V, N=grad_union(it['V'], it['N'], m.V), C=nearest_color(it['V'], it['C'], m.V), F=m.F)
    # trim1 ga qo'shamiz
    for p in res[1]:
        if p['mat'] == 'trim':
            V, N, C, F = merge([(p['V'], p['N'], p['C'], p['F']), (m1['V'], m1['N'], m1['C'], m1['F'])])
            p.update(V=V, N=N, C=C, F=F)
    wl = {1: [], 2: []}
    WT = {1: dict(tire=450, rim=900, disc=100, cal=40), 2: dict(tire=90, rim=110)}
    for lod in (1, 2):
        for w in B['wparts']:
            if w['name'] not in WT[lod]:
                continue
            m = simp(Mesh(w['V'], w['F']), 1, 0.05, minTris=12, n=int(WT[lod][w['name']] * q), lock=False)
            wl[lod].append(dict(name=w['name'], mat=w['mat'], group='wheel', lod=lod, V=m.V, N=grad_union(w['V'], w['N'], m.V), C=nearest_color(w['V'], w['C'], m.V), F=m.F))
    for lod in (1, 2):
        print(' LOD%d: %d tri (+g\'ildirak %d)' % (lod, sum(len(p['F']) for p in res[lod]), sum(len(p['F']) for p in wl[lod])))
    return res, wl


def nearest_color(V0, C0, V):
    """eng yaqin vertex rangini olish (grid hash orqali sodda)"""
    from scipy.spatial import cKDTree
    t = cKDTree(V0)
    _, i = t.query(V)
    return C0[i]


def grad_union(V0, N0, V):
    from scipy.spatial import cKDTree
    t = cKDTree(V0)
    _, i = t.query(V)
    return N0[i]


def debug_glb(B, path, open_state=None, paint=(0.75, 0.08, 0.08), far=None):
    car, parts, wparts, meta = B['car'], B['parts'], B['wparts'], B['meta']
    open_state = open_state or {}
    dbg = []
    use = parts if far is None else far[0]
    for p in use:
        q = dict(p)
        if q['mat'] == 'paint':
            q['C'] = q['C'] * np.array(paint)
        g = q['group']
        if g in meta['panels'] and open_state.get(g):
            pm = meta['panels'][g]
            a = pm['angle'] * open_state[g]
            Rm = rot_axis(pm['axis'], a)
            piv = np.array(pm['pivot'])
            q['V'] = (q['V'] - piv) @ Rm.T + piv
            q['N'] = q['N'] @ Rm.T
        dbg.append(q)
    wh = car.wh
    wl = wparts if far is None else far[1]
    for sx in (1, -1):
        for zc in (wh['zf'], wh['zr']):
            for w in wl:
                V = w['V'] * np.array([sx, 1, 1]) + np.array([sx * (wh['x'] - wh['w'] / 2), wh['R'], zc])
                Fq = w['F'] if sx > 0 else w['F'][:, ::-1]
                N = w['N'] * np.array([sx, 1, 1])
                dbg.append(dict(name=w['name'], mat='trim' if w['mat'] == 'tire' else 'rim', V=V, N=N, C=w['C'], F=Fq))
    write_debug_glb(dbg, path)


def rot_axis(axis, a):
    ax = np.array(axis, float)
    ax /= np.linalg.norm(ax)
    c, s = np.cos(a), np.sin(a)
    x, y, z = ax
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
                     [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
                     [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def merge_parts(parts, lod):
    """(group, mat) bo'yicha birlashtirish -> draw call kamayadi"""
    buckets = {}
    for p in parts:
        buckets.setdefault((p['group'], p['mat']), []).append(p)
    out = []
    for (g, mat), lst in buckets.items():
        V, N, C, F = merge([(p['V'], p['N'], p['C'], p['F']) for p in lst])
        nm = g + '_' + mat
        out.append(dict(name=nm, mat=mat, group=g, lod=lod, V=V, N=N, C=C, F=F))
    return out


def export(B, far, spec, path_near, path_far):
    car = B['car']
    roof = float(max(y for _, y in spec['roof'])) - 0.01
    wl0 = [dict(name=w['name'], mat='rim' if w['mat'] == 'rim' else 'tire', group='wheel', lod=0, V=w['V'], N=w['N'], C=w['C'], F=w['F']) for w in B['wparts']]
    near = merge_parts(B['parts'], 0)
    near += merge_wheel(wl0, 0)
    farp = []
    for lod in (1, 2):
        farp += merge_parts(far[0][lod], lod)
        farp += merge_wheel(far[1][lod], lod)
    h = roof
    sc = min(0.7, (h - 0.35) / 1.85)
    w = car.wh
    meta = dict(id=spec['id'], name=spec['name'], len=2.3, width=float(max(p['V'][:, 0].max() for p in B['parts'] if p['group'] == 'body')) * 2,
                height=round(h, 3), sc=round(sc, 3), by=0.3, camY=round(0.3 + 1.7 * sc, 3),
                paint=spec.get('paint', [0.8, 0.1, 0.1]),
                wheels=dict(R=w['R'], zf=w['zf'], zr=w['zr'], x=w['x'], w=w['w']),
                panels=B['meta']['panels'])
    n1 = pack_parts(near, path_near, dict(meta, kind='near'))
    n2 = pack_parts(farp, path_far, dict(meta, kind='far'))
    print('yozildi: %s (%.0f KB)  %s (%.0f KB)' % (path_near, n1 / 1024, path_far, n2 / 1024))


def merge_wheel(ws, lod):
    """tire va rim (disc+caliper rim ichiga) -> ikkita bo'lak"""
    tire = [w for w in ws if w['mat'] == 'tire']
    rim = [w for w in ws if w['mat'] == 'rim']
    out = []
    for nm, lst in (('tire', tire), ('rim', rim)):
        if not lst:
            continue
        V, N, C, F = merge([(w['V'], w['N'], w['C'], w['F']) for w in lst])
        out.append(dict(name='wheel_' + nm, mat=nm, group='wheel', lod=lod, V=V, N=N, C=C, F=F))
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('kind')
    ap.add_argument('--h', type=float, default=0.025)
    ap.add_argument('--glb')
    ap.add_argument('--open', default='')
    ap.add_argument('--lod', type=int, default=0)
    ap.add_argument('--paint', default='0.75,0.08,0.08')
    ap.add_argument('--out')
    ap.add_argument('--q', type=float, default=1.0)
    ap.add_argument('--outdir')
    a = ap.parse_args()
    spec = SPECS[a.kind]
    B = build(spec, a.h, a.q)
    far = build_far(B, spec, a.q) if (a.lod or a.outdir) else None
    if a.outdir:
        os.makedirs(a.outdir, exist_ok=True)
        export(B, far, spec, os.path.join(a.outdir, spec['id'] + '_near.bin'), os.path.join(a.outdir, spec['id'] + '_far.bin'))
    if a.glb:
        st = {}
        for k in filter(None, a.open.split(',')):
            st[k] = 1.0
        if 'all' in st:
            st = {k: 1.0 for k in B['meta']['panels']}
        use = None
        if a.lod:
            use = (far[0][a.lod], far[1][a.lod])
        debug_glb(B, a.glb, st, tuple(float(v) for v in a.paint.split(',')), use)
