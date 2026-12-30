"""python training/train.py plain.csv mic.csv   (needs numpy and scipy)

Trains the emotion comparison on pairs of clips by one actor and scores it on 18 actors held out from the start.
"""
import json, sys
import numpy as np
from scipy.optimize import minimize

CODES = ["ANG", "DIS", "FEA", "HAP", "NEU", "SAD"]
load = lambda path: {r[0]: np.array(r[1:], float) for r in (line.strip().split(",") for line in open(path))}
plain, mic = load(sys.argv[1]), load(sys.argv[2])
names = sorted(plain); X = [np.stack([plain[n] for n in names]), np.stack([mic.get(n, plain[n]) for n in names])]
actor = np.array([int(n[:4]) for n in names]); sentence = np.array([n[5:8] for n in names]); y = np.array([CODES.index(n[9:12]) for n in names])
test = np.isin(actor, np.random.RandomState(1).choice(np.unique(actor), 18, replace=False)); train, held = np.where(~test)[0], np.where(test)[0]

# The finest detail in the average tone mostly describes the speaker and the microphone, so it's left out.
use = [i for i in range(79) if i not in {29 + 3 * k for k in range(4, 13)}]
LIMIT = 5.0

def pairs(rows, n, seed, same=None):
    r = np.random.RandomState(seed); groups = {}
    for i in rows: groups.setdefault((actor[i], same[i] if same is not None else 0), []).append(i)
    v = [np.array(g) for g in groups.values() if len(g) > 1]; w = np.array([len(g) for g in v], float); w /= w.sum()
    return np.array([r.choice(v[c], 2, replace=False) for c in r.choice(len(v), n, p=w)])

def centered(M):
    M = M.copy()
    for a in np.unique(actor): M[actor == a] -= M[actor == a].mean(0)
    return M
scale = np.concatenate([centered(M)[train] for M in (X[0], X[1], X[1])])[:, use].std(0)
diff = lambda M, p: np.clip((M[p[:, 0]][:, use] - M[p[:, 1]][:, use]) / scale, -LIMIT, LIMIT)

same, free = pairs(train, 40000, 1, sentence), pairs(train, 20000, 2)
D = np.concatenate([diff(X[0], same), diff(X[1], same), diff(X[0], free)]); Y = np.concatenate([y[same], y[same], y[free]]); n, F = D.shape; e = range(6)

def chances(th, d):
    """A 6 by 6 grid for each pair: how likely each combination of two emotions is."""
    z = d @ th[:-1].reshape(6, F).T; g = z[:, :, None] - z[:, None, :]; g[:, e, e] += th[-1]
    g = g.reshape(len(d), 36); g = np.exp(g - g.max(1, keepdims=True)); return (g / g.sum(1, keepdims=True)).reshape(-1, 6, 6)
def loss(th, keep=2e-3):
    P = chances(th, D); G = -P; G[range(n), Y[:, 0], Y[:, 1]] += 1
    down = np.concatenate([(-((G.sum(2) - G.sum(1)).T @ D) / n).ravel() + 2 * keep * th[:-1], [-G[:, e, e].sum() / n]])
    return -np.log(P[range(n), Y[:, 0], Y[:, 1]] + 1e-12).mean() + keep * (th[:-1] ** 2).sum(), down
th = minimize(loss, np.zeros(6 * F + 1), jac=True, method="L-BFGS-B", options=dict(maxiter=150)).x

p = pairs(held, 12000, 5, sentence); P = chances(th, diff(X[0], p)); L = y[p]; A, B = P.sum(2), P.sum(1)
which = []
for k in e:
    one = (L == k).sum(1) == 1; which.append(((A[one, k] > B[one, k]) == (L[one, 0] == k)).mean())
print(f"which clip had more: {np.mean(which):.3f}", dict(zip(CODES, np.round(which, 2).tolist())))
print(f"named exactly: {((A.argmax(1) == L[:, 0]).mean() + (B.argmax(1) == L[:, 1]).mean()) / 2:.3f}")
short = lambda v: [float(f"{q:.4g}") for q in v]
json.dump(dict(names=["Angry", "Disgusted", "Fearful", "Happy", "Neutral", "Sad"], use=use, scale=short(scale), weights=[short(w) for w in th[:-1].reshape(6, F)], same=float(f"{th[-1]:.4g}"), limit=LIMIT), open("emotion.json", "w"), separators=(",", ":"))
