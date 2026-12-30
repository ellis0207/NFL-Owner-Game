"""The broadcast player: MakeHuman's body under our pads, helmet and uniform, on our skeleton.

    sh pipeline/anim/fetch_makehuman.sh /tmp/mh        # the CC0 body, its targets and weights (once)
    blender -b -P pipeline/anim/export_glb.py -- assets/anim --hd /tmp/mh/makehuman/data

The body is MakeHuman's base mesh (CC0 since 2020) shaped as a young, muscular
man by its own macro targets, scaled to 6 ft 2 in. Two shape keys carry the
same body built as a lineman (`heavy`) and as a receiver (`lean`); the game
mixes them by each man's real height and weight. Its skin weights come from
MakeHuman's default rig (also CC0), folded into our 17 bones. The arms and legs
are then posed straight down, which is the rest pose every move in moves3d.py
is written against, and our skeleton (player3d.BONES) is moved onto the body's
own joints, so the same moves drive both the classic and the broadcast player.

Under the uniform the body takes the shape of the gear: shoulder pads broaden
and lift the shoulders, thigh and knee pads fill the pants, the shoes are
built up over the feet. Every hem (collar, sleeves, wrists, waist, knees, shoe
tops) is cut into the mesh along its own line, so each piece of the uniform
ends on a clean edge. The numbers are decals laid on the jersey itself (chest,
back with the name over it, and both shoulders), so they wrap with the cloth.
The helmet is a shell with its rubber edge, liner, ear holes and stripe, a
facemask (a skill player's two bars or a lineman's cage; the game shows one),
chin strap and visor; the face under it is the body's own. A towel hangs at
the waist for the men who wear one.
"""
import json
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector

import player3d as P

HEAD = 0.88  # the head's size against MakeHuman's
EYE = 1.745  # where the eyes sit (metres up), once the head is sized
HEIGHT = 1.88  # metres, a 6 ft 2 in player; the game scales each man to his own height

# MakeHuman's bones folded into ours: each MakeHuman bone goes to the first of ours up its chain.
FOLD = {
    "root": "hips", "pelvis": "hips", "spine05": "hips",
    "spine04": "spine", "spine03": "spine",
    "spine02": "chest", "spine01": "chest", "breast": "chest", "clavicle": "chest", "shoulder01": "chest",
    "neck01": "neck", "neck02": "neck", "neck03": "neck", "head": "head",
    "upperarm01": "upper_arm", "upperarm02": "upper_arm", "lowerarm01": "forearm", "lowerarm02": "forearm",
    "wrist": "hand", "upperleg01": "thigh", "upperleg02": "thigh", "lowerleg01": "shin", "lowerleg02": "shin",
    "foot": "foot",
}

ORDER = ["root", "hips", "spine", "chest", "neck", "head"] + [f"{b}.{s}" for s in "LR" for b in ("upper_arm", "forearm", "hand", "thigh", "shin", "foot")]
PARENT = {b[0]: b[3] for b in P.BONES}
LIMBS = ("upper_arm", "forearm", "hand", "thigh", "shin", "foot")

# The builds, as MakeHuman's own sliders would mix them: the middle one (a linebacker or a back, about 240 lb at
# 6 ft 2 in) is the mesh; `heavy` (a lineman, belly and all) and `lean` (a receiver or a corner) are shape keys.
BUILDS = {
    "base": {"universal-male-young-averagemuscle-averageweight": 0.15, "universal-male-young-maxmuscle-averageweight": 0.45,
             "universal-male-young-maxmuscle-maxweight": 0.4},
    "heavy": {"universal-male-young-averagemuscle-maxweight": 0.45, "universal-male-young-maxmuscle-maxweight": 0.55},
    "lean": {"universal-male-young-averagemuscle-averageweight": 0.3, "universal-male-young-maxmuscle-averageweight": 0.6,
             "universal-male-young-maxmuscle-minweight": 0.1},
}
ETHNIC = {"african-male-young": 1 / 3, "asian-male-young": 1 / 3, "caucasian-male-young": 1 / 3}


def _read(mh):
    """Base mesh vertices, UVs and the body's faces; the rig's joints, bones and weights."""
    V, UV, faces, group = [], [], [], None
    for line in open(os.path.join(mh, "3dobjs", "base.obj")):
        if line.startswith("v "):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("vt "):
            UV.append([float(x) for x in line.split()[1:3]])
        elif line.startswith("g "):
            group = line.split()[1]
        elif line.startswith("f ") and group == "body":
            faces.append([tuple(int(x) - 1 for x in c.split("/")[:2]) for c in line.split()[1:]])
    V = np.array(V)
    skel = json.load(open(os.path.join(mh, "rigs", "default.mhskel")))
    weights = json.load(open(os.path.join(mh, "rigs", "default_weights.mhw")))["weights"]
    return V, np.array(UV), faces, skel, weights


def _shape(V, mh, mix):
    """A young man of the given build: MakeHuman's macro targets mixed as its sliders would."""
    out = V.copy()
    for name, w in {**mix, **ETHNIC}.items():
        for line in open(os.path.join(mh, "targets", "macrodetails", name + ".target")):
            if line[:1].isdigit():
                i, x, y, z = line.split()
                out[int(i)] += w * np.array([float(x), float(y), float(z)])
    return out


def _fold(skel, weights, n):
    """Per-vertex weights on our bones (n x 17), each row summing to one."""
    bones = skel["bones"]

    def ours(name):
        b = name
        while b:
            base, _, side = b.partition(".")
            if base in FOLD:
                o = FOLD[base]
                return f"{o}.{side}" if o in LIMBS else o
            if base.startswith(("finger", "metacarpal")):
                return f"hand.{side}"
            if base.startswith("toe"):
                return f"foot.{side}"
            b = bones[b].get("parent")
        return "hips"

    W = np.zeros((n, len(ORDER)))
    for name, pairs in weights.items():
        k = ORDER.index(ours(name))
        for i, w in pairs:
            W[i, k] += w
    s = W.sum(1)
    W[s == 0, ORDER.index("hips")] = 1
    return W / W.sum(1, keepdims=True)


def _rot(a, b):
    """The shortest turn taking direction a onto direction b."""
    return Vector(a).normalized().rotation_difference(Vector(b).normalized()).to_matrix()


def build_body(mh):
    """Every build of the body, shaped and posed, and our skeleton moved onto the middle build's joints."""
    V0, UV, faces, skel, weights = _read(mh)
    shaped = {k: _shape(V0, mh, mix) for k, mix in BUILDS.items()}
    raw = shaped["base"]
    J = skel["joints"]
    joint = lambda n: raw[J[n]].mean(0)
    # MakeHuman: Y up, facing +Z, its left at +X, in decimetres. Ours: Z up, facing +X, left at +Y, in metres.
    conv = lambda p: np.array([p[..., 2], p[..., 0], p[..., 1]]).transpose() if p.ndim > 1 else np.array([p[2], p[0], p[1]])
    Vb = conv(raw)
    ground = Vb[:, 2].min()
    scale = HEIGHT / (Vb[:, 2].max() - ground)
    place = lambda p: (conv(p) - np.array([0, 0, ground])) * scale
    jt = lambda n: place(joint(n))

    # Our joints on the body, before the limbs are posed.
    hip = {s: jt(f"upperleg01.{s}____head") for s in "LR"}
    h = {"hips": np.array([0, 0, (hip["L"][2] + hip["R"][2]) / 2])}
    t = {"hips": jt("spine04____head") * np.array([0, 0, 1])}
    h["spine"], t["spine"] = t["hips"], jt("spine02____head")
    h["chest"], t["chest"] = t["spine"], jt("neck01____head")
    h["neck"], t["neck"] = t["chest"], jt("head____head")
    h["head"], t["head"] = t["neck"], jt("head____tail")
    h["root"], t["root"] = np.zeros(3), np.array([0, 0, 0.25])
    for s in "LR":
        h[f"upper_arm.{s}"], t[f"upper_arm.{s}"] = jt(f"upperarm01.{s}____head"), jt(f"lowerarm01.{s}____head")
        h[f"forearm.{s}"], t[f"forearm.{s}"] = t[f"upper_arm.{s}"], jt(f"wrist.{s}____head")
        h[f"hand.{s}"], t[f"hand.{s}"] = t[f"forearm.{s}"], jt(f"finger3-1.{s}____head")
        h[f"thigh.{s}"], t[f"thigh.{s}"] = hip[s], jt(f"lowerleg01.{s}____head")
        h[f"shin.{s}"], t[f"shin.{s}"] = t[f"thigh.{s}"], jt(f"foot.{s}____head")
    W = _fold(skel, weights, len(raw))
    V = place(raw)
    for s in "LR":
        # The foot runs from the ankle to the tip of the shoe, low over the ground.
        k = ORDER.index(f"foot.{s}")
        feet = V[W[:, k] > 0.5]
        h[f"foot.{s}"] = t[f"shin.{s}"]
        t[f"foot.{s}"] = np.array([feet[:, 0].max() - 0.03, h[f"foot.{s}"][1], 0.025])

    # Pose the limbs straight down (feet forward), as moves3d.py's rest pose has them; each bone turns about its head
    # and carries its children.
    M = {}  # bone -> (3x3 turn, translation) taking rest-body points to posed points
    for name in ORDER:
        par = PARENT[name]
        R0, T0 = M[par] if par else (np.eye(3), np.zeros(3))
        head = R0 @ h[name] + T0
        tail = R0 @ t[name] + T0
        d = tail - head
        if name.startswith(("upper_arm", "forearm", "hand", "thigh", "shin")):
            want = (0, 0, -1)
        elif name.startswith("foot"):
            want = (d[0], 0, d[2])
        else:
            want = d
        R = np.array(_rot(d, want))
        Rw = R @ R0
        M[name] = (Rw, head - R @ head + R @ T0)
        h[name], t[name] = head, head + R @ d

    def pose(rawV):
        """Linear blend skinning with the folded weights, feet flat on the ground again."""
        Vp = place(rawV)
        out = np.zeros_like(Vp)
        for k, name in enumerate(ORDER):
            Rw, T = M[name]
            out += W[:, k:k + 1] * (Vp @ Rw.T + T)
        out[:, 2] -= out[:, 2].min()
        return out

    posed = {k: pose(v) for k, v in shaped.items()}
    # Under a helmet a big head makes a bobblehead: the head is drawn a little smaller than MakeHuman's, about the
    # top of the neck, so the helmet over it is a real helmet's size beside the pads.
    global EYE
    EYE = float(h["head"][2] + (1.745 - h["head"][2]) * HEAD)
    print("HEAD JOINT", h["head"], "EYE", EYE)
    hw = W[:, ORDER.index("head")][:, None]
    for k in posed:
        posed[k] = posed[k] + hw * ((h["head"] + (posed[k] - h["head"]) * HEAD) - posed[k])
    # A lineman carries a gut and girth over the hips that MakeHuman's heaviest build stops short of.
    posed["heavy"] = posed["heavy"] + _belly(posed["heavy"], W)
    bones = [(n, tuple(float(x) for x in h[n]), tuple(float(x) for x in t[n]), PARENT[n]) for n in [b[0] for b in P.BONES]]
    return posed, UV, faces, W, bones


def _belly(V, W):
    """Out at the belly and a little at the flanks and the small of the back, around the navel's height."""
    col = lambda n: W[:, ORDER.index(n)]
    limbs = sum(col(f"{b}.{s}") for b in ("upper_arm", "forearm", "hand", "shin", "foot") for s in "LR")
    keep = np.clip(1 - limbs - 0.6 * (col("thigh.L") + col("thigh.R")), 0, 1)
    x, y, z = V[:, 0], V[:, 1], V[:, 2]
    g = np.exp(-((z - 1.15) / 0.13) ** 2) * keep
    d = np.zeros_like(V)
    d[:, 0] = 0.055 * g * _smooth(x, -0.03, 0.12) - 0.012 * g * _smooth(-x, 0.0, 0.1)
    d[:, 1] = 0.02 * g * np.sign(y) * _smooth(np.abs(y), 0.04, 0.15)
    return d


def _smooth(x, a, b):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


# ---- Where the uniform's pieces begin and end ----

class Hems:
    """The heights (rest pose, metres) where each piece of the uniform ends, and the collar's line."""

    def __init__(self, bones):
        B = {n: (np.array(h), np.array(t)) for n, h, t, _ in bones}
        self.B = B
        elbow = B["forearm.L"][0][2]
        self.shoulder = B["upper_arm.L"][0][2]
        self.sleeve = elbow + 0.17
        self.wrist = B["hand.L"][0][2] + 0.02
        self.waist = B["hips"][1][2] - 0.035
        self.knee = B["shin.L"][0][2] - 0.065
        self.sock = B["foot.L"][0][2] + 0.05
        self.neck = B["neck"][0]
        self.head = B["head"][0]
        # Each arm's line, straight down at rest: the side of the chest under the armpit is shirt, however much of
        # it MakeHuman's weights hang on the arm.
        self.arm = {s: B[f"upper_arm.{s}"][0][:2] for s in "LR"}
        print("HEMS", {k: round(float(getattr(self, k)), 4) for k in ("shoulder", "sleeve", "wrist", "waist", "knee", "sock")}, "NECK", self.neck)

    def collar(self, p):
        """Negative inside the collar: above a line that dips at the throat, within a neck's width of the middle."""
        n = self.neck
        # A round neck, lower at the front: 3.5 cm under the base of the neck at the throat, 2 cm over it at the back.
        x = p[0] - n[0]
        line = n[2] - 0.035 + 0.055 * _smooth(-x, -0.09, 0.08)
        r = math.hypot(x * 0.9, p[1])
        return max(line - p[2], r - 0.082)

    def underarm(self, p):
        """Positive on the chest's side under the armpit: well off the arm's line and inside it."""
        a = self.arm["L" if p[1] > 0 else "R"]
        rad = math.hypot(p[0] - a[0], p[1] - a[1])
        return min(rad - 0.066, abs(a[1]) - abs(p[1]) - 0.03)


def arm_weight(w):
    return sum(w[ORDER.index(f"{b}.{s}")] for b in ("upper_arm", "forearm", "hand") for s in "LR")


def region(p, w, H):
    """Which piece of the uniform a point of the body is in, from where it sits at rest and the bones it follows."""
    if w[ORDER.index("head")] > 0.5:
        return "head"
    if arm_weight(w) > 0.5:
        if p[2] < H.wrist:
            return "glove"
        return "arm" if p[2] < H.sleeve and H.underarm(p) < 0 else "jersey"
    if p[2] > H.neck[2] - 0.1 and H.collar(p) < 0:
        return "neck"
    if p[2] > H.waist:
        return "jersey"
    if p[2] > H.knee:
        return "pants"
    return "socks" if p[2] > H.sock else "shoe"


# ---- Mesh helpers on plain arrays ----

def _edges(faces):
    e = set()
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            e.add((min(a, b), max(a, b)))
    return np.array(sorted(e))


def _normals(V, faces):
    N = np.zeros_like(V)
    for f in faces:
        for k in range(1, len(f) - 1):
            a, b, c = V[f[0]], V[f[k]], V[f[k + 1]]
            n = np.cross(b - a, c - a)
            for i in (f[0], f[k], f[k + 1]):
                N[i] += n
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)


def _relax(V, E, idx, k, n):
    """Laplacian smoothing of the points in idx toward their neighbours' middle."""
    V = V.copy()
    sel = np.zeros(len(V), bool)
    sel[idx] = True
    for _ in range(n):
        acc = np.zeros_like(V)
        cnt = np.zeros(len(V))
        np.add.at(acc, E[:, 0], V[E[:, 1]]); np.add.at(acc, E[:, 1], V[E[:, 0]])
        np.add.at(cnt, E[:, 0], 1); np.add.at(cnt, E[:, 1], 1)
        avg = acc / np.maximum(cnt, 1)[:, None]
        V[sel] += k * (avg[sel] - V[sel])
    return V


# The shoulder pads, as two boxes (metres, at rest; +x is forward): the caps over the shoulders, as wide as real
# pads and only a hand's depth down the arm, and the front and back panels over the chest and shoulder blades,
# down to mid-chest. (x back, x front, half width, top, bottom of the push, height it fades in over)
PAD_CAPS = (-0.150, 0.175, 0.285, 1.585, 1.405, 0.06)
PAD_PANELS = (-0.148, 0.212, 0.192, 1.585, 1.235, 0.07)


def _box_push(V, box):
    """Each point inside the box moved out through its nearest face (top, sides, front or back; the box is open
    below), faded in over the box's bottom edge."""
    x0, x1, yh, top, bottom, fade = box
    x, y, z = V[:, 0], V[:, 1], V[:, 2]
    D = np.stack([x1 - x, x - x0, yh - np.abs(y), top - z], 1)
    inside = (D > 0).all(1)
    k = D.argmin(1)
    m = D.min(1) * inside * _smooth(z, bottom, bottom + fade)
    push = np.zeros_like(V)
    push[k == 0, 0] = m[k == 0]
    push[k == 1, 0] = -m[k == 1]
    push[k == 2, 1] = (np.sign(y) * m)[k == 2]
    push[k == 3, 2] = m[k == 3]
    return push


def dress(V, W, H, normals, regions):
    """Moves the body's surface out over the gear."""
    col = {n: W[:, ORDER.index(n)] for n in ORDER}
    arm = sum(col[f"{b}.{s}"] for b in ("upper_arm", "forearm", "hand") for s in "LR")
    leg = sum(col[f"{b}.{s}"] for b in ("thigh", "shin", "foot") for s in "LR")
    out = np.zeros(len(V))
    z = V[:, 2]
    # The shirt over the chest and belly, a little loose.
    torso = (1 - arm - leg).clip(0, 1)
    out += 0.012 * torso * (z > H.waist)
    # Pants: thigh and knee pads, and the hips' girdle.
    th = sum(col[f"thigh.{s}"] for s in "LR")
    sn = sum(col[f"shin.{s}"] for s in "LR")
    knee = H.B["shin.L"][0][2]
    out += 0.016 * th + 0.014 * sn * (z > knee - 0.08)
    # Socks over shin guards, shoes built up over the foot.
    ft = sum(col[f"foot.{s}"] for s in "LR")
    out += 0.008 * sn * (z <= knee - 0.08) + 0.03 * ft
    # Gloves.
    hd = sum(col[f"hand.{s}"] for s in "LR")
    out += 0.004 * hd
    V2 = V + normals * out[:, None]
    # Shoulder pads: the shirt over them stretches flat across their tops and straight down their caps, and the
    # sleeves hang off the caps. The arms ride under the caps only; the neck and collar stay clear.
    free = (regions != "neck") & (regions != "head") & ((col["neck"] + col["head"]) < 0.3) & \
        ((col["hand.L"] + col["hand.R"] + col["forearm.L"] + col["forearm.R"]) < 0.3)
    caps = _box_push(V2, PAD_CAPS)
    panels = _box_push(V2, PAD_PANELS) * (arm < 0.5)[:, None]
    big = np.linalg.norm(caps, axis=1) >= np.linalg.norm(panels, axis=1)
    V2 = V2 + np.where(big[:, None], caps, panels) * free[:, None]
    V2[:, 2] = np.maximum(V2[:, 2], 0)
    return V2


def _drape(V, faces, E, regions, names=("jersey",), n=14):
    """Cloth drawn tight over the pads and the body: smoothed toward its neighbours, but never in under where the
    gear put it, so it bridges the hollows (under the chest, the small of the back, between the glutes over the
    girdle) the way stretched cloth does."""
    N = _normals(V, faces)
    idx = np.nonzero(np.isin(regions, names))[0]
    V0 = V.copy()
    for _ in range(n):
        V = _relax(V, E, idx, 0.5, 1)
        d = ((V - V0) * N).sum(1)
        V -= np.minimum(d, 0)[:, None] * N
    return V


def _soft_hips(W, V, E):
    """Spreads the weights where the hips meet the thighs and the spine, so a deep bend at the hip (a lineman's
    stance, a tackle) folds the seat and the belly smoothly instead of crumpling it."""
    keys = [ORDER.index(n) for n in ("hips", "spine", "thigh.L", "thigh.R")]
    arm = sum(W[:, ORDER.index(f"{b}.{s}")] for b in ("upper_arm", "forearm", "hand") for s in "LR")
    sel = (W[:, keys].sum(1) > 0.05) & (V[:, 2] > 0.72) & (V[:, 2] < 1.25) & (arm < 0.05)
    W = W.copy()
    for _ in range(10):
        acc = np.zeros_like(W)
        cnt = np.zeros(len(W))
        np.add.at(acc, E[:, 0], W[E[:, 1]]); np.add.at(acc, E[:, 1], W[E[:, 0]])
        np.add.at(cnt, E[:, 0], 1); np.add.at(cnt, E[:, 1], 1)
        avg = acc / np.maximum(cnt, 1)[:, None]
        W[sel] += 0.5 * (avg[sel] - W[sel])
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)


def _shoes(V, W, regions, H):
    """Each shoe as one smooth, rounded last over the foot, toes and all."""
    V = V.copy()
    for s in "LR":
        k = ORDER.index(f"foot.{s}")
        idx = np.nonzero((regions == "shoe") & (W[:, k] + W[:, ORDER.index(f"shin.{s}")] > 0.5))[0]
        if not len(idx):
            continue
        P_ = V[idx]
        lo, hi = P_.min(0), P_.max(0)
        c = (lo + hi) / 2
        c[2] = lo[2] + 0.04
        ax = np.array([(hi[0] - lo[0]) / 2 - 0.005, (hi[1] - lo[1]) / 2 - 0.004, 0.056])
        top = H.B["foot.L"][0][2] + 0.035
        d = (P_ - c) / ax
        r = ((np.abs(d) ** 2.6).sum(1)) ** (1 / 2.6)
        r = np.maximum(r, 1e-6)
        q = c + (P_ - c) / r[:, None]
        # Up the ankle the shoe keeps the leg's own shape.
        k2 = 1 - _smooth(P_[:, 2], top - 0.06, top)
        q = P_ + (q - P_) * k2[:, None]
        q[:, 2] = np.maximum(q[:, 2], 0.0)
        V[idx] = q
    return V


def _dressed(V, faces, E, W, H, regions):
    """One build of the body with its cloth smoothed over the muscle and pushed out over the gear."""
    # Cloth and leather smooth over the muscle underneath: the shirt and pants a little, the shoes over the toes a lot.
    for names, k, n in ((("jersey", "pants"), 0.5, 3), (("shoe",), 0.6, 4), (("glove",), 0.3, 2)):
        V = _relax(V, E, np.nonzero(np.isin(regions, names))[0], k, n)
    N = _normals(V, faces)
    V = dress(V, W, H, N, regions)
    V = _drape(V, faces, E, regions)
    V = _drape(V, faces, E, regions, ("pants",), 24)
    return _shoes(V, W, regions, H)


# ---- Cutting the hems ----

def cut(bm, field, where=lambda v: True):
    """Splits the mesh along field(v) = 0 (where `where` holds for both ends of an edge), so a material can end there."""
    val = {v: field(v) for v in bm.verts if where(v)}
    on = {v for v, f in val.items() if abs(f) < 1e-7}
    for e in list(bm.edges):
        a, b = e.verts
        if a not in val or b not in val:
            continue
        fa, fb = val[a], val[b]
        if (fa < 0) == (fb < 0) or abs(fa) < 1e-7 or abs(fb) < 1e-7:
            continue
        t = fa / (fa - fb)
        _, nv = bmesh.utils.edge_split(e, a, t)
        val[nv] = 0.0
        on.add(nv)
    for f in list(bm.faces):
        pts = [v for v in f.verts if v in on]
        if len(pts) != 2:
            continue
        a, b = pts
        if any(e.other_vert(a) is b for e in a.link_edges):
            continue
        try:
            bmesh.utils.face_split(f, a, b)
        except ValueError:
            pass


NAMES = ["jersey", "collar", "pants", "socks", "arm", "glove", "shoe", "neck", "head", "num"]


def body_object(builds, UV, faces, W, bones):
    """The body mesh: its middle build with the other two as shape keys, cut at the hems, dressed and numbered."""
    H = Hems(bones)
    base = builds["base"]
    used = sorted({i for f in faces for i, _ in f})
    E = _edges([[i for i, _ in f] for f in faces])
    live = set(used)
    regions = np.array([region(base[i], W[i], H) if i in live else "" for i in range(len(base))])
    plain = [[i for i, _ in f] for f in faces]
    dressed = {k: _dressed(v, plain, E, W, H, regions) for k, v in builds.items()}
    # The regions above are read from MakeHuman's own weights; the mesh goes out with the hips' softened.
    W = _soft_hips(W, base, E)

    me = bpy.data.meshes.new("body")
    ob = bpy.data.objects.new("body", me)
    bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    dl = bm.verts.layers.deform.verify()
    rest = [bm.verts.layers.shape.new(n) for n in ("rest", "heavy", "lean")]
    remap = {}
    for i in used:
        v = bm.verts.new(tuple(dressed["base"][i]))
        # The undressed rest pose rides along (for the hems' heights), and the other builds as shape layers.
        v[rest[0]] = Vector(base[i])
        v[rest[1]] = Vector(dressed["heavy"][i])
        v[rest[2]] = Vector(dressed["lean"][i])
        for k in np.nonzero(W[i] > 0.003)[0]:
            if ORDER[k] != "root":
                v[dl][int(k)] = float(W[i, k])
        remap[i] = v
    bm.verts.index_update()
    for f in faces:
        try:
            face = bm.faces.new([remap[i] for i, _ in f])
        except ValueError:
            continue
        for loop, (_, ti) in zip(face.loops, f):
            loop[uv].uv = tuple(UV[ti])

    R = lambda v: v[rest[0]]
    wt = lambda v, *names: sum(v[dl].get(ORDER.index(n), 0.0) for n in names)
    arms = lambda v: wt(v, *[f"{b}.{s}" for b in ("upper_arm", "forearm", "hand") for s in "LR"]) > 0.5
    body_ = lambda v: not arms(v) and wt(v, "head") < 0.5
    # The hems, each on its own line: sleeves and gloves on the arms, the waist, knees and shoe tops on the legs, and
    # the collar (with its trim band a finger's width below it).
    cut(bm, lambda v: R(v).z - H.sleeve, arms)
    cut(bm, lambda v: H.underarm(R(v)), lambda v: arms(v) and H.wrist < R(v).z < H.sleeve + 0.02)
    cut(bm, lambda v: R(v).z - H.wrist, arms)
    cut(bm, lambda v: R(v).z - H.waist, body_)
    cut(bm, lambda v: R(v).z - H.knee, body_)
    cut(bm, lambda v: R(v).z - H.sock, body_)
    near_neck = lambda v: body_(v) and R(v).z > H.neck[2] - 0.12
    cut(bm, lambda v: H.collar(R(v)), near_neck)
    cut(bm, lambda v: H.collar(R(v)) - 0.022, near_neck)

    for m in NAMES:
        me.materials.append(_mat(m))
    for face in bm.faces:
        c = np.mean([np.array(R(v)) for v in face.verts], axis=0)
        w = np.zeros(len(ORDER))
        for v in face.verts:
            for k, x in v[dl].items():
                w[k] += x / len(face.verts)
        name = region(c, w, H)
        if name == "jersey" and arm_weight(w) < 0.5 and c[2] > H.neck[2] - 0.12 and H.collar(c) < 0.022:
            name = "collar"
        face.material_index = NAMES.index(name)
        face.smooth = True

    numbers(bm, uv, dl, H)

    # Out to the mesh, then the builds as shape keys and the weights as vertex groups.
    coords = {n: np.array([v[layer][:] for v in bm.verts]) for n, layer in zip(("rest", "heavy", "lean"), rest)}
    wts = [dict(v[dl].items()) for v in bm.verts]
    for layer in rest:
        bm.verts.layers.shape.remove(layer)
    # The weights go out with the mesh, so its vertex groups are made first, in the deform layer's own order.
    for name in ORDER:
        ob.vertex_groups.new(name=name)
    bm.to_mesh(me)
    bm.free()
    ob.shape_key_add(name="Basis")
    for n in ("heavy", "lean"):
        key = ob.shape_key_add(name=n)
        key.data.foreach_set("co", coords[n].ravel())
        key.value = 0.0  # the middle build unless the game mixes one in
    D = np.array([v.co[:] for v in me.vertices])
    return ob, D, coords["rest"], wts


def numbers(bm, uv, dl, H):
    """The numbers as decals on the jersey: chest, back (name over number) and both shoulders, a few millimetres
    proud of the cloth so they move and stretch with it. The game's number texture has the name in a strip over its
    top 52 of 220 rows; the chest and shoulders show only the number below it."""
    jersey = NAMES.index("jersey")
    top = 1 - 52 / 220
    bm.normal_update()
    chest_z = H.B["chest"][0][2] + (H.B["chest"][1][2] - H.B["chest"][0][2]) * 0.4
    arm = lambda f: sum(v[dl].get(ORDER.index(f"{b}.{s}"), 0) for v in f.verts for b in ("upper_arm",) for s in "LR") / len(f.verts)
    # (which faces, how a point maps to the texture's (u, v) in Blender's v-up terms)
    sheets = [
        # Chest: the number, 21 cm tall, 26 cm wide, its middle a hand under the collar.
        (lambda c, n: n.x > 0.35 and abs(c.y) < 0.2 and abs(c.z - (chest_z - 0.02)) < 0.15,
         lambda p: (0.5 + p.y / 0.26, top * (0.5 + (p.z - (chest_z - 0.02)) / 0.21)), top),
        # Back: the name and the number, 36 cm in all, 31 cm wide.
        (lambda c, n: n.x < -0.35 and abs(c.y) < 0.24 and abs(c.z - (chest_z + 0.0)) < 0.22,
         lambda p: (0.5 - p.y / 0.31, 0.5 + (p.z - chest_z) / 0.36), 1.0),
    ]
    for s, sign in (("L", 1), ("R", -1)):
        # The shoulders: the number on the outside of each pad's cap, 12 cm tall.
        zc = H.shoulder - 0.0
        sheets.append((lambda c, n, sign=sign: n.y * sign > 0.5 and c.y * sign > 0.12 and abs(c.x) < 0.11 and abs(c.z - zc) < 0.1,
                       lambda p, sign=sign, zc=zc: (0.5 - sign * p.x / 0.13, top * (0.5 + (p.z - zc) / 0.12)), top))
    faces = [f for f in bm.faces if f.material_index == jersey]
    restL = bm.verts.layers.shape["rest"]
    # A face takes the decal only where all of it falls on the texture: past its edges the texture would smear its
    # border (or show the chest the name strip).
    on = lambda f, mapping, vmax: all(-0.01 <= u <= 1.01 and -0.01 <= w <= vmax + 0.01 for u, w in (mapping(v[restL]) for v in f.verts))
    for pick, mapping, vmax in sheets:
        sel = []
        for f in faces:
            r = Vector(np.mean([np.array(v[restL]) for v in f.verts], axis=0))
            if pick(r, f.normal) and arm(f) < 0.6 and on(f, mapping, vmax):
                sel.append(f)
        if not sel:
            continue
        out = bmesh.ops.duplicate(bm, geom=sel)
        new_faces = [g for g in out["geom"] if isinstance(g, bmesh.types.BMFace)]
        new_verts = [g for g in out["geom"] if isinstance(g, bmesh.types.BMVert)]
        for v in new_verts:
            n = v.normal.copy()
            v.co += n * 0.004
            for name in ("heavy", "lean"):
                layer = bm.verts.layers.shape[name]
                v[layer] = v[layer] + n * 0.004
        for f in new_faces:
            f.material_index = NAMES.index("num")
            for loop in f.loops:
                loop[uv].uv = mapping(loop.vert[restL])


def _mat(name):
    P.MATERIALS.setdefault(name, (0.3, 0.22, 0.18))
    return P.material(name)


# ---- The helmet ----

def smax(a, b, k):
    return (a + b + math.sqrt((a - b) ** 2 + k * k)) / 2


class Helmet:
    """The shell's shape about its own middle (x forward, y to his left, z up), sized to the head under it."""

    def __init__(self, D, W):
        head = D[W[:, ORDER.index("head")] > 0.6]
        lo, hi = head.min(0), head.max(0)
        self.hc = (lo + hi) / 2 + np.array([-0.008, 0, 0.004])
        half = (hi - lo) / 2
        self.rx, self.ry, self.rz = half[0] * 1.36, half[1] * 1.42, half[2] * 1.14
        self.half, self.top = half, float(hi[2])
        # The face: brow line over the eyes (MakeHuman's eyes sit 1.745 m up at 1.88 m), the opening's half-width
        # as an angle from the front, and the jaw where the shell's flaps end.
        self.brow = EYE + 0.03 - self.hc[2]
        self.open = math.radians(52)
        self.jaw = -self.rz * 0.9

    def surface(self, n):
        """A point of the shell from a direction on the unit sphere: a dome, longer at the back, the sides straight
        down to the jaw and flared a little at the bottom of the back."""
        nx, ny, nz = n
        hz = math.hypot(nx, ny) or 1e-9
        m = 2.0 if nz > 0 else 3.2
        rh = (1 - abs(nz) ** m) ** (1 / m)
        x, y = nx / hz * rh * self.rx, ny / hz * rh * self.ry
        z = nz * self.rz
        if x < 0:
            x *= 1.06 + 0.07 * max(0.0, -nz)
        if x > 0 and nz > 0:
            x *= 1 - 0.07 * nz
        return Vector((x, y, z))

    def az(self, p):
        return math.atan2(p.y / self.ry, p.x / self.rx)

    def opening(self, p):
        """Negative inside the face opening: under the brow, within the opening's width, rounded at the corners."""
        a = abs(self.az(p))
        return smax((a - self.open) * 0.13, p.z - self.brow, 0.03)

    def bottom(self, p):
        """Negative where the shell is: over the edge that runs low along the jaw flaps and rises at the back."""
        a = abs(self.az(p))
        edge = self.jaw * (1 - 0.13 * _smooth(np.array(a), math.radians(100), math.radians(160)).item())
        return edge - p.z


def gear(D, W):
    """Helmet (shell, rubber edge, liner, stripe, ear holes), both facemasks, chin strap and visor."""
    hm = Helmet(D, W)
    names = ["helmet", "stripe", "liner", "trim", "mask", "cage", "strap", "visor"]
    hc = Vector(hm.hc)

    def build(bm, uv):
        tag = lambda fs, m: [setattr(f, "material_index", names.index(m)) for f in fs]
        sph = bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=1.0)
        for v in sph["verts"]:
            v.co = hm.surface(v.co.normalized())
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        # Clean edges: the face opening, the bottom edge, the stripe down the middle, the ear holes.
        ear = lambda p: math.hypot(p.x + 0.01, p.z + hm.rz * 0.28) - 0.017 if abs(p.y) > hm.ry * 0.7 else 1.0
        cut(bm, lambda v: hm.opening(v.co))
        cut(bm, lambda v: hm.bottom(v.co))
        cut(bm, lambda v: abs(v.co.y) - 0.022)
        cut(bm, lambda v: ear(v.co))
        drop = [f for f in bm.faces if hm.opening(f.calc_center_median()) < 0 or hm.bottom(f.calc_center_median()) > 0]
        bmesh.ops.delete(bm, geom=drop, context="FACES")
        shell = list(bm.faces)
        for f in shell:
            c = f.calc_center_median()
            f.material_index = names.index("stripe" if abs(c.y) < 0.022 else "liner" if ear(c) < 0 else "helmet")
        # Thickness: a liner inside, joined to the shell round every edge by the rubber trim.
        bm.normal_update()
        outer = {v for f in shell for v in f.verts}
        dup = bmesh.ops.duplicate(bm, geom=shell)
        vmap = {a: b for a, b in dup["vert_map"].items() if a in outer}
        inner = [g for g in dup["geom"] if isinstance(g, bmesh.types.BMFace)]
        for v_old, v_new in vmap.items():
            v_new.co = v_old.co - v_old.normal * 0.012
        bmesh.ops.reverse_faces(bm, faces=inner)
        tag(inner, "liner")
        rim = [e for e in bm.edges if len(e.link_faces) == 1 and e.verts[0] in vmap and e.verts[1] in vmap]
        for e in rim:
            a, b = e.verts
            try:
                f = bm.faces.new((b, a, vmap[a], vmap[b]))
                f.material_index = names.index("trim")
            except ValueError:
                pass
        # The facemask: a skill player's two bars with a drop in the middle, or a lineman's cage; both are built and
        # the game shows one. Bars stand a few centimetres off the opening and bow forward at the middle.
        def at(a, z, out=0.0):
            k = math.cos(a) ** 2
            return Vector((math.cos(a) * hm.rx * 1.0 + 0.045 * k + out, math.sin(a) * hm.ry * 0.97, z))

        def bar(pts, mat, r=0.0075):
            before = set(bm.faces)
            P._tube(bm, [tuple(p) for p in pts], r, 8)
            tag([f for f in bm.faces if f not in before], mat)

        A, zb, zj = hm.open + math.radians(6), hm.brow - 0.012, hm.jaw + 0.01
        span = lambda z, a0, n=17, drop=0.0: [at(a0 * (2 * i / (n - 1) - 1), z - drop * math.cos(math.pi * (i / (n - 1) - 0.5)) ** 4) for i in range(n)]
        for mat, rows, posts in (("mask", (zb - 0.07, zj + 0.03), (0.0,)), ("cage", (zb - 0.03, zb - 0.085, zj + 0.03), (-0.3, 0.0, 0.3))):
            # The frame: down each side from the brow clip to the jaw clip.
            for s in (1, -1):
                bar([at(s * A, zb - 0.01), at(s * (A - 0.05), (zb + zj) / 2), at(s * (A - 0.12), zj + 0.03)], mat)
            for k, z in enumerate(rows):
                bar(span(z, A - (0.12 if z < zb - 0.1 else 0.02), drop=0.018 if k == len(rows) - 1 else 0.0), mat)
            for a in posts:
                bar([at(a, rows[0]), at(a, (rows[0] + rows[-1]) / 2, 0.004), at(a, rows[-1] - (0.018 if a == 0 else 0.008))], mat)
        # Chin strap: a cup under the chin and a strap up each side to the shell.
        chin = Vector((hm.rx * 0.62, 0, hm.jaw - 0.012))
        cup = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1.0)
        for v in cup["verts"]:
            v.co = chin + Vector((v.co.x * 0.03, v.co.y * 0.038, v.co.z * 0.022))
        tag(list({f for v in cup["verts"] for f in v.link_faces}), "strap")
        for s in (1, -1):
            bar([chin + Vector((0, s * 0.03, 0.005)), Vector((hm.rx * 0.45, s * hm.ry * 0.86, hm.jaw * 0.6)), Vector((hm.rx * 0.2, s * hm.ry * 0.99, hm.jaw * 0.45))], "strap", 0.005)
        # A tinted visor across the eyes, inside the mask.
        before = set(bm.faces)
        vz = EYE - hm.hc[2]
        P._sphere(bm, (0.0, 0, 0.0), (hm.rx * 0.96, hm.ry * 0.93, hm.rz * 0.98), 32, 20,
                  keep=lambda p: abs(math.atan2(p.y, p.x)) < hm.open - 0.05 and vz - 0.035 < p.z < hm.brow - 0.004 and p.x > 0)
        tag([f for f in bm.faces if f not in before], "visor")
        for v in bm.verts:
            v.co += hc

    for n, c in (("liner", (0.05, 0.05, 0.05)), ("trim", (0.03, 0.03, 0.03)), ("cage", (0.6, 0.6, 0.62)), ("strap", (0.9, 0.9, 0.9)), ("visor", (0.05, 0.05, 0.06))):
        P.MATERIALS.setdefault(n, c)
    return P._piece("gear", build, names), hm


def towel(bones):
    """A towel tucked into the front of the pants, hanging over the right thigh (the game shows it on some men)."""
    B = {n: (np.array(h), np.array(t)) for n, h, t, _ in bones}
    waist = B["hips"][1][2] - 0.035
    hip = B["thigh.R"][0]

    def build(bm, uv):
        rows = []
        for i in range(7):
            k = i / 6
            z = waist + 0.02 - k * 0.27
            x = 0.155 - 0.02 * k + 0.012 * math.sin(k * 3)
            rows.append([bm.verts.new((x + 0.01 * abs(s), hip[1] + 0.02 + s * 0.055, z)) for s in (-1, -0.33, 0.33, 1)])
        for r0, r1 in zip(rows, rows[1:]):
            for a in range(3):
                bm.faces.new((r0[a], r0[a + 1], r1[a + 1], r1[a]))
    P.MATERIALS.setdefault("towel", (0.95, 0.95, 0.95))
    ob = P._piece("towel", build, ["towel"])
    me = ob.data
    hips_g = ob.vertex_groups.new(name="hips")
    thigh_g = ob.vertex_groups.new(name="thigh.R")
    for v in me.vertices:
        k = float(_smooth(np.array(waist - v.co.z), 0.03, 0.22))
        hips_g.add([v.index], 1 - k * 0.7, "REPLACE")
        thigh_g.add([v.index], k * 0.7, "REPLACE")
    return ob


def cap(hm):
    """An official's cap, fitted to the head: a crown over the top of the skull and a brim over the brow."""
    hc, half, top = hm.hc, hm.half, hm.top
    cx, cz = float(hc[0]) + 0.012, top - 0.075
    rx, ry = float(half[0]) * 1.06, float(half[1]) * 1.1

    def build(bm, uv):
        crown = P._sphere(bm, (cx, 0, cz), (rx, ry, 0.088), 20, 12, keep=lambda c: c.z > cz - 0.012)
        for f in crown:
            f.material_index = 0
        front, lip = cx + rx * 0.82, cx + rx + 0.075
        b = P._quad(bm, [(front, -ry * 0.82, cz - 0.004), (lip, -ry * 0.62, cz - 0.022), (lip, ry * 0.62, cz - 0.022), (front, ry * 0.82, cz - 0.004)])
        b.material_index = 0
    return P._piece("cap", build, ["cap"])


# How dark the baked shading goes where the body hides itself (1 is the full occlusion, 0 none), and how far a
# ray looks for something in the way (metres).
AO_STRENGTH, AO_DISTANCE = 0.72, 0.16


def bake_ao(arm, hide=()):
    """
    Shading baked into every piece's vertices as `ao`: the creases under the pads, the armpits, between the legs,
    inside the collar and the helmet, where light from the sky can't get in. It is baked with the arms out from the
    sides and the feet apart, so the rest pose's arms against the body leave no dark bands down the ribs. The game
    multiplies each surface's color by it.
    """
    import moves3d
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 64
    if scene.world is None:
        scene.world = bpy.data.worlds.new("sky")
    scene.world.light_settings.distance = AO_DISTANCE
    p = moves3d.stand(armL=(0, 38, 0), armR=(0, 38, 0), elbL=8, elbR=8, legL=(0, 7, 0), legR=(0, 7, 0))
    _, head, _, d = moves3d.solve(p)
    for pb in arm.pose.bones:
        r = arm.data.bones[pb.name].matrix_local.to_quaternion()
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = r.inverted() @ d[pb.name] @ r
    bpy.context.view_layer.update()
    for o in hide:
        o.hide_render = True
    meshes = [o for o in arm.children if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        attr = o.data.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
        o.data.color_attributes.active_color = attr
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    for o in meshes:
        a = o.data.color_attributes["ao"]
        c = np.empty(len(a.data) * 4, dtype=np.float32)
        a.data.foreach_get("color", c)
        c = c.reshape(-1, 4)
        k = 1.0 - AO_STRENGTH * (1.0 - np.clip(c[:, 0], 0.0, 1.0))
        c[:, 0] = c[:, 1] = c[:, 2] = k
        c[:, 3] = 1.0
        a.data.foreach_set("color", c.ravel())
    for o in hide:
        o.hide_render = False
    for pb in arm.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0)
    bpy.context.view_layer.update()


def build(mh):
    """The broadcast player in a fresh scene, on our skeleton moved to the body's joints."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    builds, UV, faces, W, bones = build_body(mh)
    P.BONES[:] = bones
    P.BONE.clear()
    P.BONE.update({b[0]: b for b in bones})
    arm = P.armature()
    body, D, rest, wts = body_object(builds, UV, faces, W, bones)
    body.parent = arm
    mod = body.modifiers.new("skeleton", "ARMATURE")
    mod.object = arm
    Wd = np.zeros((len(D), len(ORDER)))
    for i, w in enumerate(wts):
        for k, x in w.items():
            Wd[i, k] = x
    g, hm = gear(D, Wd)
    P.skin(g, arm, rigid=lambda p: "head")
    tw = towel(bones)
    tw.parent = arm
    tm = tw.modifiers.new("skeleton", "ARMATURE")
    tm.object = arm
    c = cap(hm)
    P.skin(c, arm, rigid=lambda p: "head")
    ball = P.football()
    ball.location = (0, 1.2, 0.3)
    bake_ao(arm, hide=(ball,))
    return arm, ball
