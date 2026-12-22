"""Asl mashinalar uchun panel qutilari (eshik, kapot, bagaj) va o'lchamlar.
Koordinata: x - yon (haydovchi tomoni x<0), y - tepaga, z - oldinga (old = +z). Birlik: metr (asl masshtab)."""

OPEN_DOOR = 1.15


def door(name, side, z_front, z_back, ylo=0.30, yhi=1.45, xin=0.60, xp=0.97):
    lo = (min(side * xin, side * 1.4), ylo, z_back)
    hi = (max(side * xin, side * 1.4), yhi, z_front)
    return (name, (lo, hi), (side * xp, 0.8, z_front), (0, 1, 0), -side * OPEN_DOOR)


def hood(z0, z1, hw=0.66, ylo=0.45, piv_y=0.9):
    return ('hood', ((-hw, ylo, z0), (hw, 1.45, z1)), (0, piv_y, z0), (1, 0, 0), -0.95)


def trunk(z0, z1, hw=0.66, ylo=0.55, piv_y=0.9):
    return ('trunk', ((-hw, ylo, z0), (hw, 1.45, z1)), (0, piv_y, z1), (1, 0, 0), 1.1)


SPECS = {
    'malibu': dict(roof=1.336, zf=1.36, zr=-1.34, panels=[
        door('doorFD', -1, 0.86, -0.20), door('doorFP', 1, 0.86, -0.20),
        door('doorRD', -1, -0.20, -1.15), door('doorRP', 1, -0.20, -1.15),
        hood(0.95, 1.85, 0.7, 0.45, 0.82), trunk(-2.15, -1.4, 0.62, 0.6, 0.95)]),
    'pone': dict(roof=1.175, zf=1.34, zr=-1.34, panels=[
        door('doorFD', -1, 0.95, -0.35, xin=0.62), door('doorFP', 1, 0.95, -0.35, xin=0.62),
        hood(1.0, 1.9, 0.62, 0.35, 0.75)]),
    'gt3a': dict(roof=1.2, zf=1.41, zr=-1.26, panels=[
        door('doorFD', -1, 0.85, -0.70, xin=0.60), door('doorFP', 1, 0.85, -0.70, xin=0.60),
        hood(0.95, 1.85, 0.66, 0.5, 0.85), trunk(-2.0, -1.45, 0.6, 0.7, 1.0)]),
    'rbr': dict(roof=1.209, zf=1.36, zr=-1.28, panels=[
        door('doorFD', -1, 0.80, -0.70, xin=0.60), door('doorFP', 1, 0.80, -0.70, xin=0.60),
        hood(0.95, 1.85, 0.66, 0.5, 0.85)]),
}
SPECS['gt3b'] = SPECS['gt3a']
