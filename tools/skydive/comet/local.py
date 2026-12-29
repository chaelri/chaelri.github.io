# Comet's own small model: which known job is this sentence, and how sure is it? One line of JSON in, one line out.
#   {"jobs": [["messenger", "open Messenger", ""], ["play_song", "play a song", "title"]], "ex": [["buksan mo", "messenger"]]}  -> {"ready": tokens}
#   {"id": 1, "q": "open mo yung messenger"}  -> {"id": 1, "job": "messenger", "value": "", "p": 0.98, "ms": 90}
# It never writes freely: it can only name a job from the list or NONE. It ends when Comet does (its input closes).
import copy, json, math, sys, time
import mlx.core as mx
from mlx_lm import load
from mlx_lm.models.cache import make_prompt_cache

model, tok = load(sys.argv[1])
mx.set_cache_limit(128 << 20)
enc = lambda s: tok.encode(s, add_special_tokens=False)
END, NL = "<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n", enc("\n")[0]
STOP = {tok.eos_token_id, NL, *enc("<|im_end|>")}
base, eot_base, stitch_base, tree, slots = None, None, None, {}, {}

RULES = """You route voice commands on Charlie's Mac. He speaks English and Tagalog, and speech recognition often misspells names. Match by sound and meaning.
Known jobs:
{jobs}

Reply with one line only: the job name, then a space and the value if the job has one in <>.
Reply NONE when it is not clearly one of these jobs: other work, questions, building, changing or sending something, two jobs in one, another app or site, chatting with someone, or an unclear sentence. A wrong job is worse than NONE.

Examples:
{ex}"""

EOT_RULES = """Judge if Charlie's spoken utterance (English, Tagalog, or Taglish; Whisper may add a period even mid-sentence) is ready to act on or cut off mid-thought.
Reply with ONE word only:
- DONE: a complete command, request, or question that can be acted on now.
- MORE: clearly unfinished or cut off mid-phrase (dangling conjunction, preposition, article, filler, or incomplete verb phrase waiting for more words).

Examples:
Open YouTube. -> DONE
Open second. -> DONE
Scroll up. -> DONE
Check why the deploy failed. -> DONE
Anong oras na ba? -> DONE
I-check mo yung latest PR ko. -> DONE
Buksan mo yung Messenger. -> DONE
Play Multo by Cup of Joe. -> DONE
Open Chrome and -> MORE
I want you to -> MORE
Can you check -> MORE
Check mo nga yung -> MORE
Pwede mo bang -> MORE
Tell Karla that -> MORE
Sabihin mo kay Karla na -> MORE
Wait, change the color to -> MORE
Tapos i-open mo yung -> MORE
Open YouTube and search -> MORE
Open YouTube and search Cup of Joe. -> DONE"""

STITCH_RULES = """Charlie spoke to Comet (his Mac assistant), paused briefly, and then spoke again without saying Comet's name. His wife Karla may be in the room, or a video may be playing.
Given PREV (what he just said), STATE (done = already executed; working = still running), and NEXT (the new words), reply with ONE word only:
- CONTINUE: NEXT continues PREV (adds a next step, detail, filter, or follow-up like "and play Multo", "sa Staging pala", "tapos check mo yung message").
- REPLACE: NEXT corrects or changes PREV ("no I meant Gmail", "ay hindi yung tab lang", "actually use Claude").
- NEW: NEXT is a separate standalone command unrelated to PREV ("Open third", "Volume up", "Dark mode", "What time is it").
- IGNORE: NEXT is NOT for Comet (talking to Karla/someone else, a reaction, thinking aloud, or video audio).

Examples:
PREV: Open YouTube | STATE: done | NEXT: and play Multo -> CONTINUE
PREV: Open Messenger | STATE: done | NEXT: tapos tingnan mo yung message ni Karla -> CONTINUE
PREV: Check why the deploy failed | STATE: working | NEXT: sa Staging pala -> CONTINUE
PREV: Open second | STATE: done | NEXT: Open third -> NEW
PREV: Open YouTube | STATE: done | NEXT: volume up -> NEW
PREV: Open Messenger | STATE: done | NEXT: no I meant Gmail -> REPLACE
PREV: Close Chrome | STATE: working | NEXT: ay hindi yung tab lang -> REPLACE
PREV: Open YouTube | STATE: done | NEXT: ang ganda nito lovey -> IGNORE
PREV: Check my PR | STATE: working | NEXT: wait lang kumakain ako -> IGNORE
PREV: Open Messenger | STATE: done | NEXT: oh okay thanks -> IGNORE"""

TOK_DONE, TOK_MORE = enc("DONE")[0], enc("MORE")[0]
STITCH_TOKS = {k: enc(k)[0] for k in ("CONTINUE", "REPLACE", "NEW", "IGNORE")}

def step(ids, cache):
    out = model(mx.array([ids]), cache=cache)[0, -1]
    lp = out - mx.logsumexp(out)
    mx.eval(lp)
    return lp

def make_cache(system_text):
    ids = enc(f"<|im_start|>system\n{system_text}<|im_end|>\n<|im_start|>user\n")
    c = make_prompt_cache(model)
    for i in range(0, len(ids), 256): step(ids[i:i + 256], c)
    return c, len(ids)

def setup(jobs, ex):
    global base, eot_base, stitch_base, tree, slots
    slots = {j[0]: j[2] for j in jobs}
    names = "\n".join(f"{n} <{v}>: {a}" if v else f"{n}: {a}" for n, a, v in jobs)
    text = RULES.format(jobs=names, ex="\n".join(f"{q} -> {a}" for q, a in ex))
    tree = {}
    for n in [*slots, "NONE"]:
        at = tree
        for t in enc(n): at = at.setdefault(t, {})
        at[None] = n
    base, n_toks = make_cache(text)
    if eot_base is None: eot_base, _ = make_cache(EOT_RULES)
    if stitch_base is None: stitch_base, _ = make_cache(STITCH_RULES)
    return n_toks

def classify_eot(q):
    cache = copy.deepcopy(eot_base)
    lp = step(enc(q.replace("<|", "") + " ->" + END), cache)
    ld, lm = float(lp[TOK_DONE]), float(lp[TOK_MORE])
    m = max(ld, lm)
    p_done = math.exp(ld - m) / (math.exp(ld - m) + math.exp(lm - m))
    return ("DONE" if p_done >= 0.5 else "MORE"), p_done

def classify_stitch(prev, done, nxt):
    cache = copy.deepcopy(stitch_base)
    st = "done" if done else "working"
    prompt = f"PREV: {prev[:200]} | STATE: {st} | NEXT: {nxt[:250]}".replace("<|", "") + " ->" + END
    lp = step(enc(prompt), cache)
    scores = {k: float(lp[tok_id]) for k, tok_id in STITCH_TOKS.items()}
    m = max(scores.values())
    exps = {k: math.exp(v - m) for k, v in scores.items()}
    tot = sum(exps.values())
    best = max(exps, key=exps.get)
    return best, exps[best] / tot

def only(at):   # the one name still possible, or None
    while len(at) == 1:
        k, v = next(iter(at.items()))
        if k is None: return v
        at = v
    return None

def ask(q):
    cache = copy.deepcopy(base)
    lp, at, p = step(enc(q.replace("<|", "") + " ->" + END), cache), tree, 0.0
    while True:
        # what follows a finished name is the end of the line, or the value
        pick = {k: (float(lp[k]) if k is not None else max(float(lp[t]) for t in STOP)) for k in at}
        k = max(pick, key=pick.get)
        if len(at) > 1: p += pick[k]
        if k is None: name = at[None]; break
        rest = only(at[k])
        if rest and not slots.get(rest): name = rest; break
        at, lp = at[k], step([k], cache)
        if rest: name = rest; break
    value = ""
    if slots.get(name):
        while list(at) != [None]:   # say the rest of the name
            k = next(iter(at)); at, lp = at[k], step([k], cache)
        out = []
        while len(out) < 24:
            k = int(mx.argmax(lp))
            if k in STOP: break
            p += float(lp[k]) / 4; out.append(k); lp = step([k], cache)
        value = tok.decode(out).strip(" :<>\"'.")
    return name, value, math.exp(p)

for line in sys.stdin:
    try:
        m, t = json.loads(line), time.time()
        if "jobs" in m: r = {"ready": setup(m["jobs"], m.get("ex", []))}
        elif "eot" in m:
            lbl, p = classify_eot(m["eot"])
            r = {"id": m["id"], "eot": lbl, "p": round(p, 3), "ms": round((time.time() - t) * 1000)}
        elif "stitch" in m:
            s = m["stitch"]
            lbl, p = classify_stitch(s.get("prev", ""), bool(s.get("done", False)), s.get("next", ""))
            r = {"id": m["id"], "stitch": lbl, "p": round(p, 3), "ms": round((time.time() - t) * 1000)}
        else:
            n, v, p = ask(m["q"])
            r = {"id": m["id"], "job": n, "value": v, "p": round(p, 3), "ms": round((time.time() - t) * 1000)}
    except Exception as e: r = {"id": m.get("id") if isinstance(m, dict) else None, "error": repr(e)[:200]} if "m" in globals() else {"error": repr(e)[:200]}
    print(json.dumps(r), flush=True)
