#!/usr/bin/env python3
"""Bram + Sable: one first take per sound moment, layered from recordings with Ear Shot (no synth).
usage: python3 build.py [key ...]   -> gem-arena/sfx/bs-<key>.mp3"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
E = os.path.expanduser("~/.local/bin/earshot"); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../gem-arena/sfx")
L = lambda s, **k: {"sound": s, **k}
S = {  # key: (loudness, what it should sound like, layers, space)
 "bmSwing": (-19, "a heavy hammer swung through the air", [L("whoosh_fast/heavy", pitch=-4, cut=[0, .45], fade_out=.15), L("cloth/flag", pitch=-3, gain=-12)], "dry"),
 "bmHit": (-16, "a heavy hammer hitting armour", [L("hit/metal", pitch=-5, cut=[0, .5], fade_out=.2, gain=-4), L("punch/body", pitch=-4)], "dry"),
 "bmSlam": (-14, "a hammer slammed into stone ground", [L("heavy_drop/floor", cut=[0, .8], fade_out=.3), L("break/rock", pitch=-2, gain=-5, at=.02, cut=[0, .7], fade_out=.3)], "room"),
 "bmAfter": (-12, "a huge ground slam with stone cracking and an echo", [L("heavy_drop/floor", pitch=-3), L("break/rock", pitch=-5, gain=-2, at=.03), L("boom/heavy", gain=-5, cut=[0, 1.2], fade_out=.6)], "hall"),
 "bmGrit": (-21, "a short bright metal ring, ready", [L("anvil/strike", pitch=4, cut=[0, .7], fade_out=.45)], "room"),
 "bmCharge": (-16, "a heavy armoured rush forward", [L("whoosh_big/thump", pitch=-3, gain=-3), L("whoosh_fast/heavy", pitch=-7, cut=[0, .6], fade_out=.25), L("rumble/quake", pitch=2, gain=-10, cut=[0, .6], fade_out=.3)], "dry"),
 "bmBash": (-13, "a shield smashing into someone", [L("shield/block", pitch=-5), L("punch/body", pitch=-6, gain=-2), L("heavy_drop/floor", gain=-9, cut=[0, .5], fade_out=.2)], "room"),
 "bmGuard": (-16, "a big shield planted on the ground", [L("land/heavy", pitch=-2), L("shield/block", pitch=-7, gain=-5, at=.05, cut=[0, .7], fade_out=.4)], "room"),
 "bmBlock": (-18, "a blow blocked by a metal shield", [L("shield/block", pitch=-1, cut=[0, .4], fade_out=.2)], "dry"),
 "bmWave": (-13, "a shockwave bursting outward", [L("whoosh_big/thump", pitch=-2), L("boom/heavy", pitch=2, gain=-6, cut=[0, 1], fade_out=.5), L("break/rock", pitch=2, gain=-8, at=.05, cut=[0, .6], fade_out=.3)], "hall"),
 "bmUltCharge": (-16, "the ground rumbling as stones tear loose", [L("rumble/quake", pitch=-2, cut=[0, 1.1], fade_out=.4), L("break/rock", pitch=-6, gain=-8, at=.12), L("break/rock", pitch=-3, gain=-8, at=.4), L("swell/air", gain=-8, cut=[0, 1.1], fade_out=.3)], "hall"),
 "bmUltLeap": (-14, "a giant leap off the ground", [L("heavy_drop/floor", pitch=2, gain=-3, cut=[0, .5], fade_out=.2), L("whoosh_big/thump", pitch=-5, at=.03)], "hall"),
 "bmUltSlam": (-11, "a mountain crashing down, an enormous impact", [L("explosion/near", pitch=-5, gain=-2), L("heavy_drop/floor", pitch=-5), L("break/rock", pitch=-6, gain=-2, at=.05), L("boom/heavy", pitch=-3, gain=-3, cut=[0, 2.2], fade_out=1.2)], "hall"),
 "sbFang": (-21, "a quick light knife swish", [L("knife/swish", pitch=3, cut=[0, .28], fade_out=.1)], "dry"),
 "sbHit": (-18, "a fast knife cut", [L("knife/slice", pitch=1, cut=[0, .3], fade_out=.12), L("punch/body", pitch=5, gain=-10)], "dry"),
 "sbAmbush": (-13, "a deadly stab out of nowhere", [L("knife/slice", pitch=-3), L("sword/draw", pitch=2, gain=-7, cut=[0, .5], fade_out=.25), L("whoosh_big/thump", pitch=1, gain=-5)], "room"),
 "sbStep": (-17, "vanishing in a puff of air", [L("blow/puff", pitch=-4), L("whoosh/airy", pitch=4, gain=-3, cut=[0, .4], fade_out=.15)], "room"),
 "sbStab": (-14, "two blades cutting at once", [L("knife/slice", pitch=-2), L("knife/slice", pitch=3, gain=-4, at=.05), L("punch/body", pitch=-1, gain=-5)], "room"),
 "sbVeil": (-17, "a cloak pulled over, air closing in", [L("cloth/flag", pitch=-3), L("swell/air", gain=-4, cut=[0, .9], fade_out=.4)], "hall"),
 "sbUltRise": (-15, "a dark cymbal swell rising", [L("cymbal/reverse", pitch=-6, cut=[0, .9], fade_out=.12), L("swell/gong", pitch=-3, gain=-6, cut=[0, 1.2], fade_out=.4)], "hall"),
 "sbUltGone": (-15, "someone vanishing with a deep thump", [L("whoosh_big/thump", pitch=-4), L("blow/puff", pitch=-5, gain=-4)], "hall"),
 "sbCut": (-17, "a sword slash", [L("swing/blade", pitch=2, cut=[0, .3], fade_out=.12), L("knife/slice", pitch=2, gain=-5)], "dry"),
 "sbUltBurst": (-11, "glass shattering in a heavy blast", [L("glass/break", pitch=-5), L("explosion/near", pitch=-2, gain=-3, cut=[0, 1.4], fade_out=.7), L("gong/hit", pitch=-5, gain=-9, cut=[0, 2], fade_out=1.2)], "hall"),
}
def go(k):
    lufs, says, layers, space = S[k]; out = os.path.join(OUT, f"bs-{k}.mp3")
    r = subprocess.run([E, "make", "--recipe", "-", "-o", out, "--lufs", str(lufs), "--mono"], input=json.dumps({"name": k.lower(), "says": says, "layers": layers, "space": space}), text=True, capture_output=True)
    return k, r.returncode, (r.stderr or r.stdout).strip()[-220:] if r.returncode else ""
if __name__ == "__main__":
    with ThreadPoolExecutor(4) as p:
        for k, c, m in p.map(go, sys.argv[1:] or S): print("ok " if not c else "BAD", k, m)
