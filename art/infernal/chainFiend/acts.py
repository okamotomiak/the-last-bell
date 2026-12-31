"""The keyed clips. Times are shares of the act; a blow lands at .55, as the game has it.
Turns are [lean forward, turn left, tilt (his left side up)] in degrees. The hook is in his left hand, the winch on his right arm."""
import numpy as np
from core import *
import clips as W
from clips import still, tipped, HOLD, STAND, TOES, LIE
R0 = {'base': [4, 0, 0], 'spine': [4, 0, 0], 'chest': [5, 0, 0], 'head': [-9, 0, 0]}
B0 = [0, -.055, -.005]
def put(n, loop=False, at=None, **tables):
    """tables: base, pelvis (turn), spine, chest, head, handL, handR, poleL, poleR, wristL, wristR, footL, footR, soleL, soleR"""
    t = at if at is not None else np.arange(n) / n if loop else np.linspace(0, 1, n); c = still(n); k = lambda tab: keys(t, tab, loop)
    for name, tab in tables.items():
        v = k(tab)
        if name == 'base': c.base = v
        elif name == 'pelvis': c.R['base'] = euler(v)
        elif name in ('spine', 'chest', 'head'): c.R[name] = euler(v)
        else:
            s = 1 if name[-1] == 'L' else -1; w = name[:-1]
            if w == 'hand': c.hand[s] = v
            elif w == 'pole': c.pole[s] = v
            elif w == 'wrist': c.wrist[s] = euler(v)
            elif w == 'foot': c.foot[s] = v
            elif w == 'sole': c.sole[s] = euler(v)
            elif w == 'kpole': c.kpole[s] = v
    return c, t
HL, HR, FL, FR = HOLD[1].tolist(), HOLD[-1].tolist(), STAND[1].tolist(), STAND[-1].tolist(); SL, SR = [0, TOES[1], 0], [0, TOES[-1], 0]; PL, PR = [.9, -.1, -1], [-.9, -.1, -1]

def overhand():
    """He swings the hook up over his shoulder on its bit of chain and brings it down through the mark, his whole weight behind it."""
    return put(43, base={0: B0, .12: [-.02, -.09, -.03], .28: [-.045, -.05, -.07], .42: [-.01, -.05, .02], .55: [.03, -.17, .13], .66: [.035, -.20, .14], .82: [.01, -.10, .06], 1: B0},
        pelvis={0: R0['base'], .12: [2, 12, 0], .3: [-4, 28, 3], .42: [2, 8, 2], .55: [14, -22, -3], .66: [18, -28, -4], .82: [9, -12, -1], 1: R0['base']},
        spine={0: R0['spine'], .15: [2, 8, 0], .32: [-6, 14, 4], .45: [0, 6, 2], .55: [14, -10, -3], .67: [18, -13, -4], .84: [8, -5, 0], 1: R0['spine']},
        chest={0: R0['chest'], .18: [0, 10, 0], .35: [-12, 20, 9], .46: [-4, 10, 5], .55: [16, -14, -6], .68: [22, -20, -8], .85: [10, -7, -2], 1: R0['chest']},
        head={0: R0['head'], .3: [4, -40, -6], .45: [-2, -14, -4], .56: [-26, 30, 6], .7: [-30, 34, 6], .86: [-16, 12, 2], 1: R0['head']},
        handL={0: HL, .10: [.66, .92, .05], .20: [.80, 1.25, .12], .30: [.66, 1.72, .08], .38: [.50, 1.86, .08], .46: [.42, 1.80, .34], .52: [.32, 1.58, .47], .57: [.22, 1.24, .50], .64: [.06, .98, .42], .74: [.08, .86, .36], .88: [.42, .84, .24], 1: HL},
        poleL={0: PL, .2: [1, -.2, -.6], .36: [1, .1, .1], .5: [1, -.2, .0], .62: [1, .2, -.4], .8: [1, 0, -.8], 1: PL},
        wristL={0: [0, 0, 0], .3: [-30, 0, 0], .44: [-42, 0, 0], .56: [34, 0, 0], .68: [24, 0, 0], 1: [0, 0, 0]},
        handR={0: HR, .3: [-.50, 1.10, .36], .44: [-.52, 1.08, .34], .57: [-.66, .98, .0], .7: [-.66, .94, -.04], 1: HR}, poleR={0: PR, .3: [-1, -.5, -.3], .6: [-1, .2, -1], 1: PR},
        footL={0: FL, .30: FL, .40: [.27, .23, .12], .50: [.27, .125, .21], .74: [.27, .125, .21], .84: [.265, .19, .12], .94: FL, 1: FL}, soleL={0: SL, .3: SL, .40: [8, 8, 0], .49: [-8, 6, 0], .53: [0, 6, 0], .74: [0, 6, 0], .82: [14, 10, 0], .93: SL, 1: SL},
        soleR={0: SR, .3: [0, -30, 0], .44: [10, -24, 0], .56: [32, -8, 0], .7: [34, -6, 0], .9: [4, -18, 0], 1: SR}, footR={0: FR, .4: FR, .57: [-.255, .17, -.06], .7: [-.255, .175, -.055], .9: FR, 1: FR})[0]
def gaff():
    """The other blow: the hook swung low from behind him and up under the ribs."""
    return put(43, base={0: B0, .15: [.01, -.11, -.03], .32: [.035, -.19, -.05], .44: [.03, -.19, .02], .55: [.0, -.07, .11], .66: [-.02, -.03, .10], .84: [0, -.07, .03], 1: B0},
        pelvis={0: R0['base'], .16: [8, 16, 1], .34: [13, 34, 2], .45: [11, 12, 0], .55: [2, -20, -2], .67: [-4, -32, -3], .85: [2, -10, 0], 1: R0['base']},
        spine={0: R0['spine'], .18: [8, 9, -2], .36: [13, 15, -5], .46: [9, 6, -4], .56: [0, -10, 3], .68: [-5, -14, 4], .86: [2, -4, 1], 1: R0['spine']},
        chest={0: R0['chest'], .2: [10, 11, -4], .38: [15, 20, -9], .47: [10, 9, -6], .56: [0, -13, 6], .69: [-8, -20, 9], .87: [2, -6, 2], 1: R0['chest']},
        head={0: R0['head'], .34: [-26, -46, 8], .46: [-24, -18, 6], .56: [-10, 26, -4], .7: [2, 40, -8], .88: [-7, 10, 0], 1: R0['head']},
        handL={0: HL, .14: [.68, .92, -.02], .28: [.76, .98, -.26], .38: [.74, .94, -.24], .47: [.64, .87, .18], .55: [.42, 1.08, .50], .62: [.20, 1.40, .52], .70: [.08, 1.62, .42], .80: [.24, 1.42, .40], .91: [.50, 1.02, .24], 1: HL},
        poleL={0: PL, .3: [1, .3, -.5], .5: [1, -.4, -.5], .68: [1, -.5, .2], .85: [1, -.3, -.5], 1: PL}, wristL={0: [0, 0, 0], .34: [30, 0, 0], .46: [24, 0, 0], .57: [-38, 0, 0], .7: [-30, 0, 0], 1: [0, 0, 0]},
        handR={0: HR, .32: [-.46, 1.08, .40], .45: [-.48, 1.06, .38], .58: [-.64, 1.0, .02], .72: [-.62, 1.04, .04], 1: HR}, poleR={0: PR, .3: [-1, -.4, -.4], .6: [-1, 0, -1], 1: PR},
        footL={0: FL, .30: FL, .39: [.28, .2, .10], .48: [.28, .125, .19], .76: [.28, .125, .19], .86: [.27, .18, .1], .95: FL, 1: FL}, soleL={0: SL, .3: SL, .39: [8, 14, 0], .47: [-6, 16, 0], .52: [0, 16, 0], .76: [0, 16, 0], .84: [12, 14, 0], .94: SL, 1: SL},
        soleR={0: SR, .3: [0, -34, 0], .44: [8, -28, 0], .57: [30, -10, 0], .72: [30, -8, 0], .9: [4, -18, 0], 1: SR})[0]
def reel():
    """One quick turn of the wrist and the hook is away (.14). It bites at a third; he drops back on his heels and hauls, twice, the winch taking up what he wins."""
    bL, bR = [.25, .125, .24], [-.31, .125, -.30]
    c, t = put(49, base={0: B0, .07: [-.03, -.08, -.07], .14: [.01, -.09, .09], .24: [.01, -.11, .10], .33: [.0, -.13, .06], .43: [-.02, -.24, -.12], .58: [-.03, -.25, -.19], .68: [-.01, -.20, -.10], .74: [-.01, -.21, -.10], .88: [-.03, -.27, -.20], .95: [-.01, -.20, -.12], 1: [0, -.15, -.07]},
        pelvis={0: R0['base'], .07: [-4, 24, 2], .15: [12, -16, -2], .24: [12, -20, -2], .33: [6, -8, 0], .43: [-17, 6, 0], .58: [-25, 24, 2], .69: [-15, 2, 0], .75: [-16, 4, 0], .88: [-26, 27, 3], 1: [-6, 10, 0]},
        spine={0: R0['spine'], .08: [-6, 12, 2], .16: [8, -9, -2], .25: [9, -11, -2], .33: [6, -4, 0], .45: [-2, 2, 0], .60: [-11, 11, 2], .70: [-1, -1, 0], .76: [-1, 0, 0], .90: [-12, 13, 2], 1: [0, 5, 0]},
        chest={0: R0['chest'], .08: [-10, 18, 5], .17: [14, -14, -5], .26: [14, -16, -5], .33: [10, -6, -2], .45: [5, 0, 0], .61: [-10, 16, 3], .71: [6, -3, 0], .77: [6, -2, 0], .91: [-12, 18, 4], 1: [0, 8, 0]},
        head={0: R0['head'], .08: [4, -34, -4], .17: [-18, 24, 2], .33: [-16, 10, 0], .45: [10, -6, 0], .6: [30, -40, -4], .72: [10, 0, 0], .9: [32, -44, -5], 1: [2, -16, 0]},
        handL={0: HL, .035: [.70, 1.25, .10], .075: [.60, 1.72, .06], .11: [.46, 1.78, .30], .145: [.34, 1.56, .48], .20: [.22, 1.34, .52], .33: [.16, 1.28, .52], .44: [.15, 1.24, .53], .61: [.40, 1.10, .16], .70: [.18, 1.22, .50], .76: [.18, 1.22, .50], .92: [.44, 1.08, .12], 1: [.50, .98, .16]},
        poleL={0: PL, .035: [1, 0, -.6], .08: [1, -.1, -.2], .15: [1, -.2, -.2], .33: [1, -.5, -.4], .6: [1, .1, -1], .73: [1, -.5, -.4], .92: [1, .1, -1], 1: PL}, wristL={0: [0, 0, 0], .08: [-40, 0, 0], .15: [30, 0, 0], .33: [-30, 0, 0], .6: [-46, 0, 0], .73: [-30, 0, 0], .9: [-46, 0, 0], 1: [-10, 0, 0]},
        handR={0: HR, .08: [-.48, 1.10, .36], .17: [-.60, 1.02, .08], .33: [-.40, 1.08, .40], .45: [-.36, 1.10, .42], .61: [-.44, 1.06, .32], .73: [-.36, 1.12, .43], .9: [-.45, 1.06, .30], 1: [-.52, .98, .22]}, poleR={0: PR, .3: [-1, -.5, -.4], .9: [-1, -.5, -.4], 1: PR},
        footL={0: FL, .06: FL, .11: [.26, .22, .15], .165: bL, .97: bL, 1: bL}, soleL={0: SL, .06: SL, .11: [-10, 6, 0], .16: [-14, 4, 0], .2: [0, 4, 0], .34: [0, 4, 0], .43: [-17, 4, 0], .95: [-15, 4, 0], 1: [-6, 6, 0]},
        footR={0: FR, .20: FR, .27: [-.29, .19, -.2], .35: bR, 1: bR}, soleR={0: SR, .14: [16, -14, 0], .22: [14, -18, 0], .34: [0, -46, 0], 1: [0, -46, 0]}, kpoleR={0: [-.42, 0, 1], .35: [-.8, 0, .8], 1: [-.8, 0, .8]})
    c.drum = keys(t, {0: 0, .14: 0, .33: -9, .42: -9.2, .6: -5, .74: -4.8, .92: -.6, 1: 0}); return c
def hurt():
    c, t = put(15, base={0: B0, .2: [-.03, -.10, -.07], .5: [-.02, -.12, -.05], 1: B0}, pelvis={0: R0['base'], .2: [-4, 9, 2], .5: [2, 6, 1], 1: R0['base']}, spine={0: R0['spine'], .2: [-8, 7, 4], .5: [9, 5, 2], 1: R0['spine']}, chest={0: R0['chest'], .2: [-12, 14, 8], .5: [15, 7, 3], 1: R0['chest']},
        head={0: R0['head'], .13: [-24, -12, 9], .4: [16, -8, 4], 1: R0['head']}, handL={0: HL, .25: [.62, 1.05, .22], .5: [.50, 1.05, .27], 1: HL}, handR={0: HR, .25: [-.52, 1.12, .34], .5: [-.46, 1.12, .36], 1: HR})
    return c
def heave():
    """Rubble, a beam, a wreck: down to it with the knees, grip, drive up and on, settle. At .5 the load is at his chest."""
    g = [.27, .80, .46]; m = lambda v: [-v[0], v[1], v[2]]; up = [.27, 1.02, .42]
    return put(46, True, base={0: [0, -.30, -.10], .2: [0, -.34, -.12], .34: [0, -.26, -.06], .5: [0, -.10, .02], .66: [0, -.12, .06], .85: [0, -.24, -.04], 1: [0, -.30, -.10]},
        pelvis={0: [24, 0, 0], .2: [28, 0, 0], .34: [22, 3, 0], .5: [8, 0, 0], .66: [14, -3, 0], .85: [22, 0, 0], 1: [24, 0, 0]}, spine={0: [16, 0, 0], .22: [18, 0, 0], .38: [6, 0, 0], .52: [-2, 0, 0], .68: [6, 0, 0], .87: [15, 0, 0], 1: [16, 0, 0]}, chest={0: [14, 0, 0], .24: [15, 0, 0], .4: [2, 3, 2], .54: [-3, 0, 0], .7: [6, -3, -2], .89: [13, 0, 0], 1: [14, 0, 0]},
        head={0: [-22, 0, 0], .25: [-16, 0, 0], .4: [-26, 0, 0], .55: [-8, 0, 0], .72: [-14, 0, 0], 1: [-22, 0, 0]}, handL={0: g, .3: g, .5: up, .64: [.27, 1.08, .52], .8: [.33, .92, .44], 1: g}, handR={0: m(g), .3: m(g), .5: m(up), .64: [-.27, 1.08, .52], .8: [-.36, .92, .42], 1: m(g)},
        poleL={0: [1, 0, -.6], .5: [1, -.6, -.4], 1: [1, 0, -.6]}, poleR={0: [-1, 0, -.6], .5: [-1, -.6, -.4], 1: [-1, 0, -.6]}, soleR={0: [18, -20, 0], .3: [22, -18, 0], .6: [26, -16, 0], 1: [18, -20, 0]}, footL={0: [.28, .125, .12], 1: [.28, .125, .12]}, footR={0: [-.29, .125, -.2], 1: [-.29, .125, -.2]})[0]
def toss():
    m = lambda v: [-v[0], v[1], v[2]]
    return put(31, base={0: [0, -.10, .02], .32: [-.03, -.22, -.09], .55: [.02, -.06, .10], .72: [.02, -.10, .11], 1: B0}, pelvis={0: [8, 0, 0], .32: [10, 22, 0], .55: [6, -14, 0], .72: [14, -16, 0], 1: R0['base']}, spine={0: [-2, 0, 0], .34: [8, 9, 0], .56: [-4, -8, 0], .74: [12, -8, 0], 1: R0['spine']}, chest={0: [-3, 0, 0], .36: [10, 14, -4], .57: [-6, -10, 3], .76: [16, -10, 0], 1: R0['chest']}, head={0: [-8, 0, 0], .36: [-20, -34, 0], .57: [-4, 22, 0], .8: [-24, 18, 0], 1: R0['head']},
        handL={0: [.27, 1.02, .42], .32: [.40, .84, .30], .55: [.26, 1.42, .52], .72: [.34, 1.36, .50], 1: HL}, handR={0: [-.27, 1.02, .42], .32: [-.14, .86, .44], .55: [-.26, 1.42, .50], .72: [-.36, 1.32, .46], 1: HR}, poleL={0: [1, -.6, -.4], .8: [1, -.4, -.4], 1: PL}, poleR={0: [-1, -.6, -.4], .8: [-1, -.4, -.4], 1: PR}, soleR={0: SR, .4: [4, -24, 0], .56: [26, -12, 0], .8: [20, -14, 0], 1: SR})[0]
def ring():
    """At the bell: both fists on the rope over his head, and his weight off his knees."""
    a, b = [.10, 1.90, .30], [.12, 1.22, .34]
    return put(42, True, base={0: [0, -.02, .0], .12: [0, .0, .01], .40: [0, -.24, -.06], .52: [0, -.26, -.07], .8: [0, -.08, -.01], 1: [0, -.02, 0]}, pelvis={0: [-3, 4, 0], .4: [12, 0, 0], .52: [14, 0, 0], 1: [-3, 4, 0]}, spine={0: [-7, 3, 2], .12: [-9, 3, 3], .42: [10, 0, 0], .55: [13, 0, 0], 1: [-7, 3, 2]}, chest={0: [-9, 5, 4], .14: [-11, 5, 5], .44: [10, 0, 0], .57: [14, 0, 0], 1: [-9, 5, 4]}, head={0: [-14, -6, 0], .14: [-18, -6, 0], .45: [4, 0, 0], .6: [8, 0, 0], 1: [-14, -6, 0]},
        handL={0: a, .12: a, .40: b, .54: [.14, 1.08, .36], .75: [.16, 1.6, .38], 1: a}, handR={0: [-.12, 1.72, .30], .12: [-.12, 1.76, .30], .40: [-.12, 1.08, .36], .54: [-.14, .98, .38], .75: [-.18, 1.44, .40], 1: [-.12, 1.72, .30]}, poleL={0: [1, -.2, .2], .5: [1, -.3, -.4], 1: [1, -.2, .2]}, poleR={0: [-1, -.2, .2], .5: [-1, -.3, -.4], 1: [-1, -.2, .2]}, soleL={0: [6, 14, 0], .1: [10, 14, 0], .35: SL, .75: SL, 1: [6, 14, 0]}, soleR={0: [6, -20, 0], .1: [10, -20, 0], .35: SR, .75: SR, 1: [6, -20, 0]})[0]
def cower():
    n = 60; t = np.arange(n) / n; w = 2 * np.pi * t; sh = np.sin(2 * w); o = 0 * w
    c, _ = put(n, True, base={0: [0, -.31, -.05], 1: [0, -.31, -.05]}, pelvis={0: [20, 8, 0], 1: [20, 8, 0]}, head={0: [-16, -6, 0], .3: [-20, -12, 0], .36: [-34, -22, 0], .5: [-34, 18, 0], .6: [-18, 4, 0], 1: [-16, -6, 0]}, handL={0: [.16, 1.52, .42], 1: [.16, 1.52, .42]}, handR={0: [-.20, 1.40, .44], 1: [-.20, 1.40, .44]}, poleL={0: [1, -.7, .1], 1: [1, -.7, .1]}, poleR={0: [-1, -.7, .1], 1: [-1, -.7, .1]}, footR={0: [-.27, .125, -.26], 1: [-.27, .125, -.26]}, soleR={0: [34, -14, 0], 1: [34, -14, 0]}, footL={0: [.26, .125, .16], 1: [.26, .125, .16]})
    c.R['spine'] = euler(np.stack([18 + 1.2 * sh, o, o], 1)); c.R['chest'] = euler(np.stack([18 - 2 * sh, o, o], 1)); c.base[:, 1] += .006 * sh; return c
RUNG = .33; RISE = .96
def climb():
    """Hand over hand, each hold carried down past him as he goes up. RISE is the height of one lap."""
    n = 40; t = np.arange(n) / n; c = still(n); hold = .6
    def limb(phase, top, x, out, lift):
        u = (t + phase) % 1; y = np.where(u < hold, top - RISE * u, 0); z = np.full(n, RUNG); k = np.clip((u - hold) / (1 - hold), 0, 1); e = k * k * (3 - 2 * k); y = np.where(u < hold, y, top - RISE * hold + RISE * hold * e); z = z - np.sin(np.pi * k) * out; return np.stack([np.full(n, x) + np.sign(x) * np.sin(np.pi * k) * lift, y, z], 1), k
    w = 2 * np.pi * t; b = np.sin(w + .6)
    c.base = np.stack([.045 * b, -.02 + .018 * np.cos(2 * w), -.05 + .012 * np.cos(2 * w + 1)], 1); c.R['base'] = euler(np.stack([9 + 0 * t, 7 * b, 5 * b], 1)); c.R['spine'] = euler(np.stack([3 + 0 * t, -3 * b, -5 * b], 1)); c.R['chest'] = euler(np.stack([-2 + 2 * np.cos(2 * w), -7 * b, -5 * b], 1)); c.R['head'] = euler(np.stack([-16 + 3 * np.sin(w), 5 * b, 2 * b], 1))
    for s, ph in ((1, 0), (-1, .5)):
        c.hand[s], k = limb(ph, 1.80, .23 * s, .10, .05); c.space[s] = None; c.pole[s] = np.array([[1. * s, -.7, -.35]]).repeat(n, 0); c.wrist[s] = euler(np.stack([-25 + 20 * np.sin(np.pi * k), 0 * t, 0 * t], 1))
        f, k = limb(ph + .5, .66, .19 * s, .20, .06); f[:, 2] -= .10; c.foot[s] = f; c.sole[s] = euler(np.stack([-4 + 22 * np.sin(np.pi * k), 10 * s + 0 * t, 0 * t], 1)); c.kpole[s] = np.array([[.75 * s, 0, 1.]]).repeat(n, 0)
    return c
LOW = .26; REACH = .66
def crawl():
    """On his belly under a beam, elbow and knee. The game lays the body down, so here forward is +Y and the ground is at +Z."""
    n = 40; t = np.arange(n) / n; c = still(n); w = 2 * np.pi * t; b = np.sin(w); hold = .6
    def limb(phase, top, x, wide):
        u = (t + phase) % 1; k = np.clip((u - hold) / (1 - hold), 0, 1); e = k * k * (3 - 2 * k); y = np.where(u < hold, top - REACH * u, top - REACH * hold * (1 - e)); return np.stack([np.sign(x) * (abs(x) + wide * np.sin(np.pi * k)), y, LOW - .085 - .07 * np.sin(np.pi * k)], 1), k
    c.base = np.stack([.03 * b, -.02 + .015 * np.cos(2 * w), np.full(n, .0)], 1); c.R['base'] = euler(np.stack([4 + 0 * t, 6 * b, 7 * b], 1)); c.R['spine'] = euler(np.stack([-8 + 0 * t, -4 * b, -7 * b], 1)); c.R['chest'] = euler(np.stack([-9 + 2 * np.cos(2 * w), -7 * b, -9 * b], 1)); c.R['head'] = euler(np.stack([-46 + 4 * np.cos(2 * w), 8 * b, 6 * b], 1))
    for s, ph in ((1, 0), (-1, .5)):
        c.hand[s], k = limb(ph, 1.86, .36 * s, .08); c.space[s] = None; c.pole[s] = np.array([[1. * s, -.25, -.1]]).repeat(n, 0); c.wrist[s] = euler(np.stack([-20 + 0 * t, 0 * t, 0 * t], 1))
        f, k = limb(ph + .5, .52, .36 * s, .05); f[:, 2] -= .02; c.foot[s] = f; c.kpole[s] = np.array([[1. * s, .1, .12]]).repeat(n, 0); c.sole[s] = euler(np.stack([62 + 0 * t, 30 * s + 0 * t, 0 * t], 1))
    return c
FALL, DEATH, RISE_S = 1.25, 1.9, 1.4
def over(n, seconds, table): return keys(np.linspace(0, seconds, n), table)
def fall():
    """Knees go, he throws his hands out, lands flat, his chest bounces once. Posed by how far over he is: 0 on his feet, 1 on his face."""
    n = 39; u = over(n, FALL, {0: 0, .16: .05, .34: .24, .5: .58, .66: 1, .76: .955, .88: 1, FALL: 1})
    c, t = put(n, at=u, base={0: B0, .25: [0, -.22, .02], .6: [0, -.12, .0], 1: [0, -.03, .0]}, pelvis={0: R0['base'], .3: [-6, 6, 0], .7: [-2, 5, -2], 1: [2, 6, -3]}, spine={0: R0['spine'], .3: [8, 0, 0], .7: [-6, 0, 0], 1: [-3, 2, 0]}, chest={0: R0['chest'], .3: [6, 0, 0], .75: [-8, 0, 0], 1: [-3, 0, 2]}, head={0: R0['head'], .3: [-6, 0, 0], .8: [-34, 6, 0], 1: [-8, 40, 6]},
        handL={0: HL, .3: [.48, 1.20, .42], .7: [.44, 1.62, .42], 1: [.52, 1.72, .18]}, handR={0: HR, .3: [-.50, 1.10, .42], .7: [-.56, 1.36, .40], 1: [-.66, 1.06, .16]}, poleL={0: PL, .6: [1, -.4, -.4], 1: [1, -.5, .1]}, poleR={0: PR, 1: [-1, .1, .0]},
        footL={0: FL, .35: [.27, .22, -.08], .7: [.26, .24, -.06], 1: [.33, .30, .13]}, footR={0: FR, .35: [-.27, .14, -.12], .7: [-.26, .13, .0], 1: [-.27, .09, .15]}, soleL={0: SL, .5: [30, 14, 0], 1: [66, 30, 0]}, soleR={0: SR, .5: [24, -18, 0], 1: [70, -24, 0]}, kpoleL={0: [.42, 0, 1], .6: [.8, 0, 1], 1: [1, .1, .5]}, kpoleR={0: [-.42, 0, 1], 1: [-.6, 0, 1]})
    # his chest stops first and his shins fly up behind him
    t = np.linspace(0, FALL, n)
    for f, k in ((1, 1.), (-1, .72)): c.foot[f][:, 2] -= k * keys(t, {0: 0, .56: 0, .69: .26, .80: .20, .95: 0, FALL: 0}); c.foot[f][:, 1] += k * keys(t, {0: 0, .56: 0, .69: .06, .95: 0, FALL: 0})
    c.over = u * np.pi / 2; return c
def rise():
    """The way up again, by the same measure: 1 on his face, then fists under him, a knee, a hand on it, up."""
    n = 43; u = over(n, 1, {0: 1, .14: .93, .42: .6, .7: .24, .88: .05, 1: 0})
    c, t = put(n, at=u, base={0: B0, .2: [.02, -.20, -.02], .45: [.02, -.34, -.06], .7: [0, -.26, -.10], 1: [0, -.03, .0]}, pelvis={0: R0['base'], .2: [24, 0, 0], .45: [28, 0, 0], .7: [24, 0, 0], 1: [2, 6, -3]}, spine={0: R0['spine'], .25: [16, 0, 0], .7: [2, 0, 0], 1: [-3, 2, 0]}, chest={0: R0['chest'], .25: [14, 0, 0], .7: [-4, 0, 0], 1: [-3, 0, 2]}, head={0: R0['head'], .25: [-10, 0, 0], .7: [-30, 0, 0], 1: [-8, 40, 6]},
        handL={0: HL, .25: [.32, .86, .40], .5: [.40, .98, .46], .75: [.44, 1.24, .40], 1: [.52, 1.72, .18]}, handR={0: HR, .25: [-.46, .84, .34], .5: [-.46, .98, .44], .75: [-.48, 1.16, .38], 1: [-.66, 1.06, .16]}, poleL={0: PL, .5: [1, -.3, -.8], 1: [1, -.5, .1]}, poleR={0: PR, .5: [-1, -.3, -.8], 1: [-1, .1, 0]},
        footL={0: FL, .25: [.27, .125, .25], .5: [.28, .19, .27], .75: [.30, .30, .12], 1: [.33, .30, .13]}, footR={0: FR, .25: [-.27, .125, -.36], .5: [-.27, .13, -.30], .75: [-.27, .14, -.02], 1: [-.27, .09, .15]}, soleL={0: SL, .5: [10, 14, 0], 1: [66, 30, 0]}, soleR={0: SR, .3: [46, -14, 0], .5: [58, -14, 0], 1: [70, -24, 0]}, kpoleL={0: [.42, 0, 1], .6: [.8, 0, 1], 1: [1, .1, .5]}, kpoleR={0: [-.42, 0, 1], 1: [-.6, 0, 1]})
    # once he is off his belly both feet stand on the ground, the left flat and the right on its toes
    a = u * np.pi / 2; w = np.clip((.8 - u) / .22, 0, 1); w = w * w * (3 - 2 * w)
    for f, h, lean in ((1, 0 * u + .125, 0 * u), (-1, *(keys(u, {0: x, .12: x, .3: y, .6: z, 1: z}) for x, y, z in ((.125, .20, .21), (0, 50, 62))))):
        y = (h - LIE * (1 - np.cos(a)) + c.foot[f][:, 2] * np.sin(a)) / np.maximum(np.cos(a), .2); c.foot[f][:, 1] += w * (y - c.foot[f][:, 1])
        yaw = (SL if f > 0 else SR)[1]; c.sole[f] = slerp(c.sole[f], axis('x', np.radians(lean) - a) @ euler([0, yaw, 0]), w)
    c.over = u * np.pi / 2; return c
def death():
    """The hook drops, his knees give, he kneels there swaying, then goes over on his face and does not catch himself."""
    from scipy.spatial.transform import Rotation as Q, Slerp
    n = 58; T1 = DEATH; end = fall(); L = solve(end); eb = tipped(L, end.base, end.over)[-1]; X = axis('x', np.pi / 2)
    P = lambda v: X @ v + LIE * np.array([0, 1., -1.])           # the lying pose of the fall, seen from the ground
    t = np.linspace(0, T1, n); g = lambda tab: keys(t, tab); c = still(n)
    top = g({0: 0, .5: 0, .8: .03, .98: .14, 1.12: .42, 1.27: 1, 1.36: .965, 1.46: 1, T1: 1}) * np.pi / 2
    knee = {1: np.array([.24, .125, -.32]), -1: np.array([-.25, .125, -.42])}
    c.base = g({0: B0, .12: [.02, -.10, -.07], .28: [-.03, -.13, .03], .46: [-.01, -.34, -.02], .56: [0, -.415, -.02], .64: [0, -.385, -.02], .78: [.02, -.405, -.03], .95: [0, -.41, .03], 1.12: [0, -.50, .28], 1.27: eb.tolist(), 1.36: (eb + [0, .02, 0]).tolist(), 1.46: eb.tolist(), T1: eb.tolist()})
    c.R['base'] = axis('x', top) @ euler(g({0: R0['base'], .12: [-8, 12, 4], .28: [10, 4, -3], .5: [8, 2, 2], .8: [-2, -6, 3], 1.0: [4, 0, 0], 1.27: [2, 6, -3], T1: [2, 6, -3]}))
    c.R['spine'] = euler(g({0: R0['spine'], .14: [-9, 6, 4], .32: [16, 2, -2], .56: [20, 0, 3], .8: [10, -4, 4], 1.0: [12, 0, 0], 1.3: [-3, 2, 0], T1: [-3, 2, 0]}))
    c.R['chest'] = euler(g({0: R0['chest'], .14: [-13, 12, 8], .32: [18, 4, -2], .58: [24, 0, 4], .82: [8, -6, 6], 1.0: [10, 0, 0], 1.3: [-3, 0, 2], T1: [-3, 0, 2]}))
    c.R['head'] = euler(g({0: R0['head'], .11: [-24, -10, 8], .32: [18, -4, -2], .6: [30, 4, 4], .84: [-14, 10, 8], 1.02: [8, 4, 2], 1.24: [-20, 30, 6], 1.34: [2, 40, 6], 1.44: [-8, 40, 6], T1: [-8, 40, 6]}))
    c.hand[1] = g({0: HL, .14: [.70, 1.06, .16], .34: [.54, .92, .30], .6: [.52, .78, .20], .84: [.56, .84, .10], 1.05: [.60, 1.0, .12], 1.28: [.52, 1.72, .18], T1: [.52, 1.72, .18]})
    c.hand[-1] = g({0: HR, .14: [-.30, 1.16, .36], .34: [-.14, 1.12, .32], .62: [-.13, 1.08, .30], .84: [-.16, 1.08, .29], 1.05: [-.40, .96, .24], 1.28: [-.66, 1.06, .16], T1: [-.66, 1.06, .16]})
    c.pole[1] = g({0: PL, .6: [1, -.2, -.6], 1.28: [1, -.5, .1], T1: [1, -.5, .1]}); c.pole[-1] = g({0: PR, .6: [-1, -.3, -.3], 1.28: [-1, .1, .0], T1: [-1, .1, 0]})
    for s, S, F in ((1, SL, FL), (-1, SR, FR)):
        a = .1 if s < 0 else 0
        e = P(end.foot[s][-1]); lift = .05
        c.foot[s] = g({0: F, .22 + a: F, .36 + a: [F[0], .17, (F[2] + knee[s][2]) / 2], .52 + a / 2: (knee[s] + [0, .08, 0]).tolist(), .98: (knee[s] + [0, .08, 0]).tolist(), 1.14: (knee[s] * .5 + e * .5 + [0, lift, 0]).tolist(), 1.28: e.tolist(), T1: e.tolist()})
        turn = lambda *v: euler(np.array(v, float)); m = np.stack([turn(*S), turn(*S), turn(76, S[1], 0), turn(80, S[1], 0), X @ end.sole[s][-1], X @ end.sole[s][-1]])
        c.sole[s] = Slerp([0, .22 + a, .52 + a / 2, .98, 1.28, T1], Q.from_matrix(m))(t).as_matrix()
        c.kpole[s] = g({0: [.42 * s, 0, 1], .5: [.2 * s, -.3, 1], .98: [.2 * s, -.6, 1], 1.28: (X @ end.kpole[s][-1]).tolist(), T1: (X @ end.kpole[s][-1]).tolist()})
    for f, k in ((1, .8), (-1, 1.)): c.foot[f][:, 1] += k * keys(t, {0: 0, 1.18: 0, 1.31: .20, 1.41: .15, 1.55: 0, T1: 0})
    return c
def run():
    n = 32; m = W.cycle('35_17', 70, 162, n); LEG = .751; c = still(n); k = W.STRIDE / (m['travel'][0] * LEG); hip = m['hip'] - m['hip'].mean(0)
    c.base[:, 0] = hip[:, 0] * LEG * .8; c.base[:, 1] = -.10 + hip[:, 1] * LEG * .55; c.base[:, 2] = .02
    for s, side in ((-1, 'Right'), (1, 'Left')):
        f = m[side + 'Foot'] - m['hip'] * [1, 0, 1]; c.foot[s][:, 0] = .19 * s + (f[:, 0] - f[:, 0].mean()) * LEG * .8; c.foot[s][:, 1] = .125 + (f[:, 1] - f[:, 1].min()) * LEG * .62; c.foot[s][:, 2] = (f[:, 2] - (m['LeftFoot'] + m['RightFoot'] - 2 * m['hip'])[:, 2].mean() / 2) * LEG * k - .04
        c.sole[s] = euler([0, 10 * s, 0]) @ W.level(m['r' + side + 'Foot'], .85); c.kpole[s] = np.array([[.3 * s, 0, 1.]]).repeat(n, 0)
        w = m[side + 'Hand'] - m[side + 'Arm']; w = w - w.mean(0); c.hand[s] = np.array([.56 * s, 1.0, .22]) + w * LEG * np.array([.3, .45, .45])
    c.R['base'] = euler([11, 0, 0]) @ W.level(m['rHips'], .9); sp = T(m['rHips']) @ m['rSpine1']; c.R['spine'] = euler([5, 0, 0]) @ W.level(sp, .35); c.R['chest'] = euler([6, 0, 0]) @ W.level(sp, .4); c.R['head'] = T(c.R['base'] @ c.R['spine'] @ c.R['chest']) @ euler([2, 0, 0])[None]; return c

def make(add):
    add('Run', run(), True, seconds=.72)
    add('Strike', overhand(), seconds=1.38, limit=62); add('Gaff', gaff(), seconds=1.38, limit=62); r = reel(); r.dig = keys(np.linspace(0, 1, r.n), {0: 0, .3: 0, .42: 1, .92: 1, 1: 0}); add('Hook', r, seconds=1., limit=62)
    add('Hit', hurt(), seconds=.45, limit=30); add('Push', heave(), True, seconds=1.5); add('Throw', toss(), seconds=1., limit=55); add('Ring', ring(), True, seconds=1.43); add('Crouch', cower(), True, seconds=3.)
    add('Climb', climb(), True, seconds=1.2, flat=False, ground=None); add('Crawl', crawl(), True, seconds=.93, extra=np.array([[0, 0, G]]).repeat(40, 0), flat=False, ground=(np.array([0, 0, -1.]), -LOW))
    c = fall(); add('Fall', c, seconds=FALL, over=c.over, rests=True); c = rise(); add('Rise', c, seconds=RISE_S, over=c.over, rests=True); add('Death', death(), seconds=DEATH, flat=False, rests=True)
