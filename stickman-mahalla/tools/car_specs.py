"""Mashina tavsiflari (o'lchamlar metrda, uzunlik 4.6 m, old tomon +z, haydovchi o'rindig'i x=-0.4)."""
import numpy as np
from carlib import *  # noqa

DARK = (0.02, 0.02, 0.025)

MALIBU = dict(
    id='malibu', name='Malibu', paint=[0.78, 0.80, 0.84], zf=2.3, zr=-2.3,
    hw=[(-2.3, 0.54), (-2.22, 0.69), (-2.05, 0.805), (-1.8, 0.855), (-1.3, 0.88), (-0.6, 0.865), (0.6, 0.865), (1.3, 0.88), (1.8, 0.86), (2.05, 0.82), (2.22, 0.70), (2.3, 0.55)],
    ybot=[(-2.3, 0.34), (-2.2, 0.24), (-2.0, 0.17), (-1.5, 0.16), (1.5, 0.16), (1.95, 0.17), (2.2, 0.22), (2.3, 0.32)],
    ytop=[(-2.3, 0.84), (-2.22, 0.95), (-1.9, 0.99), (-1.5, 0.97), (-1.0, 0.94), (-0.2, 0.93), (0.7, 0.935), (1.0, 0.94), (1.3, 0.90), (1.8, 0.85), (2.1, 0.80), (2.22, 0.74), (2.3, 0.66)],
    rad=[(-2.3, 0.10), (-2.0, 0.13), (0.0, 0.13), (2.0, 0.13), (2.3, 0.10)],
    sill_in=0.05,
    belt=0.90,
    roof=[(-1.95, 0.90), (-1.55, 1.02), (-1.25, 1.18), (-0.95, 1.29), (-0.5, 1.335), (0.0, 1.34), (0.35, 1.325), (0.65, 1.22), (0.95, 1.05), (1.12, 0.94), (1.25, 0.88)],
    cabw=[(-2.0, 0.60), (-1.5, 0.74), (-0.9, 0.81), (0.0, 0.82), (0.6, 0.81), (1.0, 0.79), (1.25, 0.72)],
    tum=0.30,
    wheels=dict(R=0.325, zf=1.38, zr=-1.28, x=0.80, w=0.215, rim=0.215, style='y5', arch=0.04),
    doors=[('doorFP', 1, 0.86, -0.12), ('doorFD', -1, 0.86, -0.12), ('doorRP', 1, -0.17, -1.22), ('doorRD', -1, -0.17, -1.22)],
    win_m={'doorFP': (0.0, 0.06), 'doorFD': (0.0, 0.06), 'doorRP': (0.06, 0.0), 'doorRD': (0.06, 0.0)},
    door_y=(0.21, 1.6),
    handles={'doorFP': (0.84, -0.03), 'doorFD': (0.84, -0.03), 'doorRP': (0.84, -1.0), 'doorRD': (0.84, -1.0)},
    mirror=dict(x=0.97, y=0.99, z=0.74), mirror_on=('doorFP', 'doorFD'),
    hood=dict(z0=1.03, z1=2.10, hx=0.70, hx1=0.60),
    trunk=dict(z0=-1.62, z1=-2.17, hx=0.68),
    wshield=dict(z0=0.40, z1=1.10), rwindow=dict(z0=-1.88, z1=-1.02),
    head=dict(x=0.63, y=0.715, hx=0.22, hy=0.060, zmin=1.7),
    tail=dict(x=0.62, y=0.86, hx=0.22, hy=0.07, zmax=-1.8),
    grille=dict(y=0.555, hx=0.36, hy=0.055),
    plateF=dict(y=0.43, hx=0.26, hy=0.055, r=0.012), plateR=dict(y=0.60, hx=0.26, hy=0.065, r=0.012),
    under=dict(front=0.38, rear=0.40, side=0.27),
    interior=dict(seats=[(-0.40, 0.02), (0.40, 0.02)], rear=-0.92, dash_z=0.86, wheel_z=0.50, wheel_y=0.82,
                  con_z=0.28, con_len=0.45, floor_z=-0.15, floor_hl=1.2, z_lo=-1.5, z_hi=1.05),
)

MALIBU['bay'] = [
    dict(c=(0, 0.52, 1.55), h=(0.30, 0.13, 0.28), col=(0.10, 0.10, 0.11)),
    dict(c=(0, 0.68, 1.55), h=(0.22, 0.05, 0.20), col=(0.02, 0.02, 0.025)),
    dict(c=(0.45, 0.58, 1.30), h=(0.10, 0.09, 0.08), col=(0.05, 0.05, 0.06)),
    dict(c=(0.50, 0.66, 1.62), h=(0.10, 0.12, 0.20), col=(0.13, 0.13, 0.14)),
    dict(c=(-0.50, 0.66, 1.62), h=(0.10, 0.12, 0.20), col=(0.13, 0.13, 0.14)),
    dict(c=(0, 0.55, 2.02), h=(0.56, 0.20, 0.02), col=(0.03, 0.03, 0.035)),
    dict(c=(0, 0.33, 1.55), h=(0.64, 0.02, 0.5), col=(0.04, 0.04, 0.045)),
    dict(c=(0, 0.60, -1.90), h=(0.64, 0.02, 0.33), col=(0.04, 0.04, 0.045)),
    dict(c=(0, 0.66, -1.90), h=(0.27, 0.05, 0.27), col=(0.02, 0.02, 0.025), r=0.04),
]


# ---------------------------------------------------------------- AMG Project One (o'rta dvigatelli giperkar)
def _fin(x, y, z):
    """dvigatel qopqog'idagi akula suzgichi (alohida detal)"""
    top = 1.06 + (-0.5 - z) * 0.075
    d = np.maximum.reduce([np.abs(x) - 0.017, y - top, z + 0.55, -2.05 - z, 0.74 - y])
    return d


def _snorkel(x, y, z):
    return rbox(x, y, z, (0, 1.12, -0.38), (0.13, 0.075, 0.20), 0.05)


PONE = dict(
    id='pone', name='Project One', paint=[0.86, 0.87, 0.89], zf=2.3, zr=-2.3,
    hw=[(-2.3, 0.40), (-2.2, 0.60), (-2.0, 0.78), (-1.6, 0.90), (-1.0, 0.975), (-0.2, 0.96), (0.6, 0.95), (1.2, 0.95), (1.6, 0.93), (1.95, 0.80), (2.15, 0.60), (2.3, 0.42)],
    ybot=[(-2.3, 0.36), (-2.1, 0.22), (-1.7, 0.15), (-1.0, 0.12), (1.0, 0.12), (1.7, 0.10), (2.15, 0.11), (2.3, 0.18)],
    ytop=[(-2.3, 0.78), (-2.1, 0.87), (-1.6, 0.88), (-1.0, 0.86), (-0.3, 0.76), (0.4, 0.68), (1.0, 0.68), (1.4, 0.68), (1.8, 0.58), (2.1, 0.46), (2.3, 0.34)],
    rad=[(-2.3, 0.12), (-2.0, 0.17), (0.0, 0.17), (2.0, 0.14), (2.3, 0.10)],
    sill_in=0.045,
    belt=0.69,
    roof=[(-1.9, 0.82), (-1.45, 0.93), (-1.0, 1.04), (-0.55, 1.12), (-0.1, 1.175), (0.25, 1.17), (0.5, 1.12), (0.78, 0.99), (1.0, 0.84), (1.14, 0.74)],
    cabw=[(-1.9, 0.60), (-1.4, 0.76), (-0.9, 0.84), (-0.2, 0.80), (0.4, 0.78), (0.8, 0.74), (1.14, 0.66)],
    tum=0.42, roof_r=0.14,
    wheels=dict(R=0.335, zf=1.42, zr=-1.2, x=0.94, w=0.245, rim=0.238, style='center', arch=0.05, rim_color=(0.16, 0.16, 0.17), cal_color=(0.05, 0.05, 0.06)),
    doors=[('doorFP', 1, 0.90, -0.34), ('doorFD', -1, 0.90, -0.34)],
    win_m={'doorFP': (0.0, 0.10), 'doorFD': (0.0, 0.10)},
    door_y=(0.22, 1.5),
    handles={'doorFP': (0.74, -0.18), 'doorFD': (0.74, -0.18)},
    mirror=dict(x=0.99, y=0.86, z=0.72), mirror_on=('doorFP', 'doorFD'),
    hood=dict(z0=1.20, z1=2.14, hx=0.52, hx1=0.40, ny=0.55),
    trunk=dict(z0=-0.62, z1=-2.12, hx=0.60, ny=0.30),
    wshield=dict(z0=0.52, z1=1.16, m=0.04, dy=0.08),
    head=dict(x=0.66, y=0.50, hx=0.22, hy=0.040, zmin=1.9, r=0.03),
    tail=dict(x=0.58, y=0.80, hx=0.38, hy=0.040, zmax=-1.95, r=0.03),
    grille=dict(y=0.27, hx=0.52, hy=0.085, r=0.05),
    plateF=dict(y=0.36, hx=0.24, hy=0.05, r=0.012), plateR=dict(y=0.62, hx=0.24, hy=0.06, r=0.012),
    under=dict(front=0.26, rear=0.50, side=0.22),
    add=[(_snorkel, 0.08)],
    extras=[dict(name='fin', fn=_fin, box=((-0.05, 0.72, -2.1), (0.05, 1.3, -0.5)), mat='paint', color=(1, 1, 1), h=0.005, n=500, n1=120, far=(1,))],
    interior=dict(seats=[(-0.40, 0.04), (0.40, 0.04)], rear=None, dash_z=0.86, dash_y=0.64, dash_hw=0.78, wheel_z=0.56, wheel_y=0.66,
                  con_z=0.3, con_len=0.4, floor_z=0.05, floor_hl=0.9, z_lo=-0.75, z_hi=1.0, seat_color=(0.12, 0.12, 0.13), bolster=True),
)
PONE['bay'] = [
    dict(c=(0, 0.33, 1.65), h=(0.5, 0.02, 0.45), col=(0.04, 0.04, 0.045)),
    dict(c=(0, 0.42, 1.72), h=(0.30, 0.08, 0.22), col=(0.1, 0.1, 0.11)),
    dict(c=(0, 0.33, -1.2), h=(0.62, 0.02, 0.7), col=(0.04, 0.04, 0.045)),
    dict(c=(0, 0.55, -1.30), h=(0.32, 0.17, 0.55), col=(0.16, 0.16, 0.18), r=0.06),
    dict(c=(0, 0.74, -1.30), h=(0.26, 0.05, 0.40), col=(0.55, 0.05, 0.05), r=0.03),
    dict(c=(0.33, 0.60, -1.5), h=(0.05, 0.09, 0.25), col=(0.08, 0.08, 0.09)),
    dict(c=(-0.33, 0.60, -1.5), h=(0.05, 0.09, 0.25), col=(0.08, 0.08, 0.09)),
]


def _side_box(zc, hz, yc, hy, nx=0.5, r=0.04):
    """yon sirtdagi (ikki tomonda ham) qora havo kirishi"""
    def mk(car):
        def f(P):
            x, y, z = P.T
            n = car.nrm(P)
            poly = -rrect(z, y, zc, yc, hz, hy, r)
            return np.minimum(poly, (np.abs(n[:, 0]) - nx) * 0.5)
        return f
    return mk


def _front_box(cx, y, hx, hy, r=0.04, zlim=1.8):
    return lambda car: car.box_f(dict(cx=cx, y=y, hx=hx, hy=hy, r=r), True, zlim)


def _wing(yc, zc, hz, hx, strut_x, strut_h, ep=0.10, thick=0.016, zs=None):
    zs = zc if zs is None else zs

    def f(x, y, z):
        pl = rbox(x, y, z, (0, yc, zc), (hx, thick, hz), 0.012)
        fl = rbox(x, y, z, (0, yc + 0.045, zc - hz * 0.55), (hx * 0.97, thick * 0.8, hz * 0.45), 0.010)
        d = np.minimum(pl, fl)
        for sx in (-1, 1):
            d = np.minimum(d, rbox(x, y, z, (sx * (hx + 0.005), yc + 0.02, zc), (0.012, ep, hz + 0.03), 0.01))
            d = np.minimum(d, rbox(x, y, z, (sx * strut_x, (yc - strut_h / 2 - thick), zs), (0.016, strut_h / 2, 0.05), 0.01))
        return d
    return f


def _splitter(y, zc, hz, hx, ep=0.06):
    def f(x, y_, z):
        d = rbox(x, y_, z, (0, y, zc), (hx, 0.011, hz), 0.007)
        for sx in (-1, 1):
            d = np.minimum(d, rbox(x, y_, z, (sx * (hx - 0.01), y + 0.04, zc - 0.02), (0.010, ep, hz - 0.05), 0.007))
        return d
    return f


# ---- dekor chiziqlari: (nom, f(car)->f(P) musbat=ichkarida, material, rang)
def _st(fn):
    """fn(x,y,z) -> musbat ichkarida"""
    def mk(car):
        return lambda P: fn(P[:, 0], P[:, 1], P[:, 2])
    return mk


CARBON = (0.03, 0.03, 0.035)
RED = (0.75, 0.04, 0.04)
YELLOW = (0.95, 0.74, 0.05)


GT3 = dict(
    id='gt3a', name='AMG GT3', paint=[0.92, 0.93, 0.95], zf=2.3, zr=-2.3,
    hw=[(-2.3, 0.56), (-2.2, 0.72), (-2.0, 0.85), (-1.7, 0.95), (-1.25, 0.995), (-0.6, 0.96), (0.2, 0.94), (0.9, 0.96), (1.35, 0.985), (1.75, 0.95), (2.05, 0.82), (2.2, 0.66), (2.3, 0.52)],
    ybot=[(-2.3, 0.34), (-2.1, 0.22), (-1.7, 0.17), (-1.0, 0.15), (1.0, 0.15), (1.6, 0.13), (2.15, 0.12), (2.3, 0.15)],
    ytop=[(-2.3, 0.80), (-2.1, 0.88), (-1.7, 0.90), (-1.2, 0.90), (-0.6, 0.86), (0.2, 0.82), (0.9, 0.83), (1.3, 0.84), (1.7, 0.78), (2.0, 0.68), (2.2, 0.58), (2.3, 0.46)],
    rad=[(-2.3, 0.12), (-2.0, 0.15), (0.0, 0.15), (2.0, 0.14), (2.3, 0.10)],
    sill_in=0.045,
    belt=0.835,
    roof=[(-1.55, 0.97), (-1.2, 1.09), (-0.8, 1.20), (-0.35, 1.265), (0.05, 1.285), (0.40, 1.26), (0.62, 1.17), (0.82, 1.03), (1.00, 0.89), (1.12, 0.84)],
    cabw=[(-1.55, 0.58), (-1.1, 0.74), (-0.4, 0.79), (0.2, 0.795), (0.65, 0.77), (0.95, 0.72), (1.12, 0.68)],
    tum=0.36, roof_r=0.12,
    wheels=dict(R=0.345, zf=1.42, zr=-1.2, x=0.965, w=0.29, rim=0.25, style='center', arch=0.05, rim_color=(0.10, 0.10, 0.11), cal_color=(0.75, 0.62, 0.05)),
    doors=[('doorFP', 1, 0.92, -0.52), ('doorFD', -1, 0.92, -0.52)],
    win_m={'doorFP': (0.0, 0.10), 'doorFD': (0.0, 0.10)},
    door_y=(0.23, 1.6),
    handles={'doorFP': (0.88, -0.30), 'doorFD': (0.88, -0.30)},
    mirror=dict(x=1.00, y=0.98, z=0.78), mirror_on=('doorFP', 'doorFD'),
    hood=dict(z0=1.08, z1=2.12, hx=0.66, hx1=0.50, ny=0.55),
    trunk=dict(z0=-1.55, z1=-2.12, hx=0.66, ny=0.35),
    wshield=dict(z0=0.34, z1=1.14, m=0.06),
    rwindow=dict(z0=-1.50, z1=-0.88, m=0.10, dy=0.12),
    head=dict(x=0.70, y=0.57, hx=0.22, hy=0.05, zmin=1.85, r=0.035),
    tail=dict(x=0.70, y=0.86, hx=0.24, hy=0.045, zmax=-1.95, r=0.03),
    grille=dict(y=0.40, hx=0.30, hy=0.10, r=0.05),
    regions=[('fintakeL', _front_box(0.62, 0.30, 0.20, 0.09), 'trim', DARK), ('fintakeR', _front_box(-0.62, 0.30, 0.20, 0.09), 'trim', DARK),
             ('sideV', _side_box(-0.95, 0.20, 0.60, 0.11), 'trim', DARK)],
    plateF=dict(y=0.27, hx=0.2, hy=0.05, r=0.012), plateR=dict(y=0.62, hx=0.24, hy=0.06, r=0.012),
    under=dict(front=0.30, rear=0.44, side=0.24),
    extras=[dict(name='wing', fn=_wing(1.285, -2.12, 0.17, 0.96, 0.42, 0.46), box=((-1.1, 0.9, -2.4), (1.1, 1.5, -1.8)), mat='trim', color=(0.02, 0.02, 0.025), h=0.006, n=2400, n1=700, n2=120),
            dict(name='splitter', fn=_splitter(0.118, 2.14, 0.20, 0.93), box=((-1.05, 0.0, 1.85), (1.05, 0.25, 2.45)), mat='trim', color=(0.02, 0.02, 0.025), h=0.006, n=900, n1=260, n2=40)],
    interior=dict(seats=[(-0.40, 0.0), (0.40, 0.0)], rear=None, dash_z=0.84, dash_y=0.72, dash_hw=0.82, wheel_z=0.54, wheel_y=0.78,
                  con_z=0.28, con_len=0.4, floor_z=-0.1, floor_hl=0.95, z_lo=-0.85, z_hi=1.05, seat_color=(0.07, 0.07, 0.08), bolster=True),
)
GT3['bay'] = [
    dict(c=(0, 0.33, 1.6), h=(0.62, 0.02, 0.5), col=(0.04, 0.04, 0.045)),
    dict(c=(0, 0.52, 1.62), h=(0.34, 0.14, 0.38), col=(0.13, 0.13, 0.14), r=0.05),
    dict(c=(0, 0.69, 1.62), h=(0.26, 0.04, 0.30), col=(0.55, 0.05, 0.05), r=0.03),
    dict(c=(0.5, 0.55, 1.45), h=(0.10, 0.12, 0.2), col=(0.08, 0.08, 0.09)),
    dict(c=(-0.5, 0.55, 1.45), h=(0.10, 0.12, 0.2), col=(0.08, 0.08, 0.09)),
    dict(c=(0, 0.60, -1.85), h=(0.66, 0.02, 0.30), col=(0.04, 0.04, 0.045)),
    dict(c=(0, 0.68, -1.85), h=(0.30, 0.07, 0.22), col=(0.02, 0.02, 0.025), r=0.04),
]
GT3A = dict(GT3, id='gt3a', name='AMG GT3', stripes=[
    ('roof', _st(lambda x, y, z: y - 1.16), 'trim', CARBON),
    ('stripeF', _st(lambda x, y, z: np.minimum.reduce([0.075 - np.abs(x), y - 0.55, z - 1.0])), 'trim', CARBON),
    ('stripeR', _st(lambda x, y, z: np.minimum.reduce([0.075 - np.abs(x), y - 0.6, -1.5 - z])), 'trim', CARBON),
])
GT3B = dict(GT3, id='gt3b', name='AMG GT3 Evo', stripes=[
    ('hoodC', _st(lambda x, y, z: np.minimum.reduce([0.60 - np.abs(x), y - 0.62, z - 1.1])), 'trim', CARBON),
    ('roof', _st(lambda x, y, z: y - 1.2), 'trim', CARBON),
    ('skirtR', _st(lambda x, y, z: np.minimum.reduce([np.abs(x) - 0.7, 0.42 - y, y - 0.34, 1.05 - z, z + 1.7])), 'trim', RED),
])
GT3B['extras'] = GT3['extras'] + [dict(name='canardL', fn=lambda x, y, z: rbox(x, y, z, (0.86, 0.30, 2.05), (0.07, 0.008, 0.07), 0.006), box=((0.7, 0.2, 1.9), (1.05, 0.4, 2.2)), mat='trim', color=CARBON, h=0.005, n=200, far=()),
                                  dict(name='canardR', fn=lambda x, y, z: rbox(x, y, z, (-0.86, 0.30, 2.05), (0.07, 0.008, 0.07), 0.006), box=((-1.05, 0.2, 1.9), (-0.7, 0.4, 2.2)), mat='trim', color=CARBON, h=0.005, n=200, far=())]
GT3B['wheels'] = dict(GT3['wheels'], rim_color=(0.62, 0.50, 0.12), cal_color=(0.05, 0.05, 0.06), style='five')


# ---------------------------------------------------------------- "Red Bull" giperkari (ochiq g'ildirakli, katta qanot)
RBR = dict(
    id='rbr', name='Red Bull AMG', paint=[0.06, 0.10, 0.34], zf=2.3, zr=-2.3,
    hw=[(-2.3, 0.44), (-2.2, 0.58), (-1.9, 0.84), (-1.5, 0.99), (-1.2, 1.01), (-0.8, 0.91), (-0.2, 0.86), (0.5, 0.86), (1.0, 0.90), (1.4, 1.01), (1.8, 0.92), (2.1, 0.66), (2.3, 0.46)],
    ybot=[(-2.3, 0.34), (-2.0, 0.20), (-1.6, 0.12), (1.6, 0.10), (2.1, 0.10), (2.3, 0.13)],
    ytop=[(-2.3, 0.70), (-2.0, 0.84), (-1.4, 0.87), (-0.8, 0.76), (0.0, 0.66), (0.8, 0.68), (1.2, 0.74), (1.6, 0.64), (2.0, 0.47), (2.3, 0.30)],
    rad=[(-2.3, 0.12), (-2.0, 0.16), (0.0, 0.18), (2.0, 0.15), (2.3, 0.10)],
    sill_in=0.05,
    belt=0.66,
    roof=[(-2.0, 0.85), (-1.5, 0.96), (-1.0, 1.07), (-0.5, 1.16), (0.0, 1.21), (0.4, 1.19), (0.7, 1.10), (0.95, 0.95), (1.18, 0.77)],
    cabw=[(-2.0, 0.45), (-1.4, 0.64), (-0.8, 0.76), (-0.1, 0.77), (0.5, 0.75), (0.9, 0.68), (1.18, 0.60)],
    tum=0.40, roof_r=0.15,
    wheels=dict(R=0.345, zf=1.42, zr=-1.22, x=0.99, w=0.27, rim=0.25, style='center', arch=0.055, rim_color=(0.62, 0.52, 0.14), cal_color=(0.72, 0.04, 0.04)),
    doors=[('doorFP', 1, 0.92, -0.34), ('doorFD', -1, 0.92, -0.34)],
    win_m={'doorFP': (0.0, 0.10), 'doorFD': (0.0, 0.10)},
    door_y=(0.22, 1.5),
    handles={'doorFP': (0.76, -0.18), 'doorFD': (0.76, -0.18)},
    mirror=dict(x=0.99, y=0.88, z=0.72), mirror_on=('doorFP', 'doorFD'),
    hood=dict(z0=1.22, z1=2.12, hx=0.50, hx1=0.36, ny=0.55),
    trunk=dict(z0=-0.66, z1=-2.12, hx=0.58, ny=0.30),
    wshield=dict(z0=0.50, z1=1.2, m=0.04, dy=0.08),
    head=dict(x=0.70, y=0.52, hx=0.24, hy=0.04, zmin=1.95, r=0.03),
    tail=dict(x=0.50, y=0.78, hx=0.30, hy=0.035, zmax=-2.0, r=0.03),
    grille=dict(y=0.28, hx=0.56, hy=0.08, r=0.05),
    regions=[('sideVL', _side_box(-0.96, 0.22, 0.52, 0.10), 'trim', DARK)],
    plateF=dict(y=0.38, hx=0.22, hy=0.05, r=0.012), plateR=dict(y=0.58, hx=0.24, hy=0.06, r=0.012),
    under=dict(front=0.26, rear=0.50, side=0.24),
    extras=[dict(name='wing', fn=_wing(1.17, -2.17, 0.19, 0.93, 0.30, 0.40, ep=0.14), box=((-1.1, 0.8, -2.45), (1.1, 1.5, -1.8)), mat='trim', color=(0.02, 0.02, 0.03), h=0.006, n=2600, n1=700, n2=120),
            dict(name='splitter', fn=_splitter(0.108, 2.12, 0.22, 0.96, ep=0.09), box=((-1.1, 0.0, 1.8), (1.1, 0.3, 2.45)), mat='trim', color=(0.02, 0.02, 0.025), h=0.006, n=900, n1=260, n2=40)],
    stripes=[
        ('nose', _st(lambda x, y, z: np.minimum(z - 1.92, 0.55 - y)), 'trim', CARBON),
        ('skirt', _st(lambda x, y, z: np.minimum.reduce([np.abs(x) - 0.80, 0.42 - y, y - 0.34, 1.0 - np.abs(z)])), 'trim', RED),
        ('sunL', _st(lambda x, y, z: np.minimum(0.10 - np.hypot(z - 0.35, y - 0.52), x - 0.6)), 'trim', YELLOW),
        ('sunR', _st(lambda x, y, z: np.minimum(0.10 - np.hypot(z - 0.35, y - 0.52), -x - 0.6)), 'trim', YELLOW),
        ('spine', _st(lambda x, y, z: np.minimum.reduce([0.045 - np.abs(x), y - 0.6, -0.7 - z])), 'trim', RED),
    ],
    interior=dict(seats=[(-0.40, 0.06), (0.40, 0.06)], rear=None, dash_z=0.88, dash_y=0.66, dash_hw=0.80, wheel_z=0.58, wheel_y=0.68,
                  con_z=0.32, con_len=0.38, floor_z=0.05, floor_hl=0.9, z_lo=-0.75, z_hi=1.02, seat_color=(0.07, 0.07, 0.09), bolster=True),
)
RBR['bay'] = [
    dict(c=(0, 0.33, 1.65), h=(0.5, 0.02, 0.45), col=(0.04, 0.04, 0.045)),
    dict(c=(0, 0.43, 1.72), h=(0.28, 0.07, 0.22), col=(0.1, 0.1, 0.11)),
    dict(c=(0, 0.33, -1.2), h=(0.64, 0.02, 0.7), col=(0.04, 0.04, 0.045)),
    dict(c=(0, 0.56, -1.30), h=(0.34, 0.17, 0.55), col=(0.16, 0.16, 0.18), r=0.06),
    dict(c=(0, 0.76, -1.30), h=(0.26, 0.05, 0.40), col=(0.60, 0.05, 0.05), r=0.03),
]
SPECS = dict(malibu=MALIBU, pone=PONE, gt3a=GT3A, gt3b=GT3B, rbr=RBR)
