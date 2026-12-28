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
base, tree, slots = None, {}, {}

RULES = """You route voice commands on Charlie's Mac. He speaks English and Tagalog, and speech recognition often misspells names. Match by sound and meaning.
Known jobs:
{jobs}

Reply with one line only: the job name, then a space and the value if the job has one in <>.
Reply NONE when it is not clearly one of these jobs: other work, questions, building, changing or sending something, two jobs in one, another app or site, chatting with someone, or an unclear sentence. A wrong job is worse than NONE.

Examples:
{ex}"""

def step(ids, cache):
    out = model(mx.array([ids]), cache=cache)[0, -1]
    lp = out - mx.logsumexp(out)
    mx.eval(lp)
    return lp

def setup(jobs, ex):
    global base, tree, slots
    slots = {j[0]: j[2] for j in jobs}
    names = "\n".join(f"{n} <{v}>: {a}" if v else f"{n}: {a}" for n, a, v in jobs)
    text = RULES.format(jobs=names, ex="\n".join(f"{q} -> {a}" for q, a in ex))
    tree = {}
    for n in [*slots, "NONE"]:
        at = tree
        for t in enc(n): at = at.setdefault(t, {})
        at[None] = n
    ids = enc(f"<|im_start|>system\n{text}<|im_end|>\n<|im_start|>user\n")
    base = make_prompt_cache(model)
    for i in range(0, len(ids), 256): step(ids[i:i + 256], base)
    return len(ids)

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
        else:
            n, v, p = ask(m["q"])
            r = {"id": m["id"], "job": n, "value": v, "p": round(p, 3), "ms": round((time.time() - t) * 1000)}
    except Exception as e: r = {"id": m.get("id") if isinstance(m, dict) else None, "error": repr(e)[:200]} if "m" in globals() else {"error": repr(e)[:200]}
    print(json.dumps(r), flush=True)
