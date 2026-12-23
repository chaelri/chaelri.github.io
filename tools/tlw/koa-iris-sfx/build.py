#!/usr/bin/env python3
"""Koa + Iris: one first take per sound moment, layered from recordings with Ear Shot (no synth).
usage: python3 build.py [key ...]   -> gem-arena/sfx/ki-<key>.mp3"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
E = os.path.expanduser("~/.local/bin/earshot"); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../gem-arena/sfx")
L = lambda s, **k: {"sound": s, **k}
S = {  # key: (loudness, what it should sound like, layers, space)
 "koJab":(-21,"a wrapped fist cutting air",[L("whip/swish",pitch=5,cut=[0,.26],fade_out=.08),L("cloth/flag",gain=-8)],"dry"),
 "koHit":(-17,"a short padded impact",[L("punch/body",pitch=3,cut=[0,.33],fade_out=.12)],"dry"),
 "koThird":(-16,"a punch flaring into fire",[L("punch/body",pitch=-3),L("fire/whoosh",pitch=6,gain=-4,cut=[0,.65],fade_out=.3)],"room"),
 "koRush":(-18,"a fast lunging rush",[L("whoosh_fast/heavy",pitch=2),L("cloth/flag",gain=-8)],"dry"),
 "koCross":(-15,"a heavy glove landing",[L("punch/body",pitch=-4),L("whip/crack",gain=-7)],"room"),
 "koLift":(-15,"a rising uppercut",[L("whoosh/airy",pitch=3),L("punch/body",at=.08),L("fire/whoosh",pitch=4,gain=-5,cut=[0,.8],fade_out=.3)],"room"),
 "koWind":(-16,"flames gathering around a fist",[L("fire/whoosh",pitch=-4,cut=[0,1.25],fade_out=.45),L("cymbal/reverse",pitch=3,gain=-6)],"hall"),
 "koSpin":(-17,"a rapid pair of spinning fists",[L("whoosh_fast/heavy",pitch=4),L("whip/swish",at=.16,pitch=2)],"room"),
 "koSun":(-12,"a deep explosive knockout",[L("punch/body",pitch=-6),L("explosion/near",gain=-3,cut=[0,1.6],fade_out=.8),L("gong/hit",gain=-10,cut=[0,2],fade_out=1)],"hall"),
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
