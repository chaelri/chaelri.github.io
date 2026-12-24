#!/usr/bin/env python3
"""Koa + Iris: one first take per sound moment, layered from recordings with Ear Shot (no synth).
usage: python3 build.py [key ...]   -> gem-arena/sfx/ki-<key>.mp3"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
E = os.path.expanduser("~/.local/bin/earshot"); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../gem-arena/sfx")
L = lambda s, **k: {"sound": s, **k}
S = {  # key: (loudness, what it should sound like, layers, space)
 "koJab":(-21,"a big glove swung through spray",[L("whip/swish",pitch=1,cut=[0,.28],fade_out=.1),L("water/plop",gain=-9,pitch=4,at=.03)],"dry"),
 "koHit":(-16,"a wet slap of a heavy glove",[L("punch/body",pitch=1,cut=[0,.36],fade_out=.12),L("hit/slap",gain=-7,pitch=-3),L("splash/small",gain=-9,cut=[0,.4],fade_out=.2)],"dry"),
 "koBreak":(-15,"a short wave breaking off both fists",[L("punch/body",pitch=-4),L("splash/small",pitch=-2,gain=-1,at=.03),L("whoosh_big/thump",gain=-7)],"room"),
 "koBite":(-20,"a quick crunching bite",[L("apple/bite",pitch=-4,cut=[0,.32],fade_out=.1),L("bubble/rise",gain=-10,at=.04)],"dry"),
 "koDive":(-15,"a body plunging under",[L("splash/plunge",pitch=1),L("whoosh/airy",gain=-9,pitch=-2)],"room"),
 "koSwim":(-24,"something moving fast just under the surface",[L("underwater/deep",cut=[0,.55],fade_out=.25,pitch=5),L("water/plop",gain=-6,at=.05)],"dry"),
 "koBreach":(-13,"bursting up out of the water with a hit",[L("splash/big",pitch=2,cut=[0,1.2],fade_out=.6),L("punch/body",pitch=-3,at=.05),L("whoosh_big/thump",gain=-6)],"room"),
 "koSurf":(-15,"a wave picking up and rushing past",[L("waves/rocks",pitch=3,cut=[0,1.1],fade_out=.45),L("whoosh_fast/heavy",gain=-5,pitch=-3)],"room"),
 "koWipe":(-12,"a wave slamming into a wall",[L("splash/big",pitch=-3,cut=[0,1.5],fade_out=.8),L("boom/heavy",gain=-5,cut=[0,.8],fade_out=.4),L("break/rock",gain=-8,at=.03)],"hall"),
 "koRoar":(-15,"deep water opening under everything",[L("underwater/deep",pitch=-3,cut=[0,1.5],fade_out=.6),L("rumble/quake",gain=-6,cut=[0,1.4],fade_out=.7)],"hall"),
 "koCircle":(-17,"something huge turning below",[L("underwater/deep",pitch=-6,cut=[0,.9],fade_out=.3),L("bubble/rise",gain=-5,pitch=-6),L("cymbal/reverse",gain=-9,pitch=-4,cut=[0,.7],fade_out=.1)],"hall"),
 "koMega":(-11,"the sea bursting open and jaws slamming shut",[L("splash/big",pitch=-5,cut=[0,2],fade_out=1),L("rumble/quake",gain=-5,cut=[0,1.1],fade_out=.6),L("break/rock",pitch=-5,at=.24,gain=-1,cut=[0,.7],fade_out=.4),L("boom/heavy",at=.24,gain=-3,cut=[0,1],fade_out=.6)],"hall"),
 "koFall":(-13,"tons of it falling back in",[L("splash/plunge",pitch=-6),L("splash/big",pitch=-3,at=.05,cut=[0,1.8],fade_out=1),L("whoosh_big/thump",gain=-4,pitch=-4)],"hall"),
 "irShot":(-20,"a light rifle snap with glass resonance",[L("gunshot/rifle",pitch=6,cut=[0,.42],fade_out=.23),L("glass/tap",gain=-7)],"dry"),
 "irHit":(-22,"a crystal round striking armour",[L("glass/knock",pitch=4,cut=[0,.28],fade_out=.11),L("metal/drop",gain=-9,cut=[0,.25],fade_out=.1)],"dry"),
 "irPierce":(-17,"a sharp glass slug",[L("gunshot/rifle",pitch=1,cut=[0,.7],fade_out=.35),L("glass/break",pitch=5,gain=-6)],"room"),
 "irPair":(-19,"a quick repeater shot",[L("cap_gun/shot",pitch=-4),L("gunshot/rifle",pitch=4,gain=-5,cut=[0,.32],fade_out=.16)],"dry"),
 "irKick":(-16,"a rifle bucking backwards",[L("gunshot/rifle",pitch=-3,cut=[0,.9],fade_out=.5),L("whoosh_big/thump",gain=-3)],"room"),
 "irLoad":(-18,"a heavy round sliding home",[L("gun/reload",pitch=-3),L("glass/clink",gain=-8,at=.23)],"dry"),
 "irFocus":(-17,"a lens ringing as it opens",[L("glass/cheers",pitch=3),L("cymbal/reverse",pitch=4,gain=-4,cut=[0,.8],fade_out=.18)],"hall"),
 "irPrism":(-13,"a large crystal cannon fired outdoors",[L("gunshot/rifle",pitch=-5),L("glass/break",gain=-5,at=.06),L("explosion/near",gain=-7,cut=[0,1.7],fade_out=.8)],"hall"),
}
def go(k):
    lufs, says, layers, space = S[k]; out = os.path.join(OUT, f"ki-{k}.mp3")
    r = subprocess.run([E, "make", "--recipe", "-", "-o", out, "--lufs", str(lufs), "--mono"], input=json.dumps({"name": k.lower(), "says": says, "layers": layers, "space": space}), text=True, capture_output=True)
    return k, r.returncode, (r.stderr or r.stdout).strip()[-220:] if r.returncode else ""
if __name__ == "__main__":
    with ThreadPoolExecutor(4) as p:
        for k, c, m in p.map(go, sys.argv[1:] or S): print("ok " if not c else "BAD", k, m)
