"""The broadcast player: MakeHuman's body under our pads, helmet and uniform, on our skeleton.

    sh pipeline/anim/fetch_makehuman.sh /tmp/mh        # the CC0 body, its targets and weights (once)
    python3 pipeline/anim/export_glb.py assets/anim --hd /tmp/mh/makehuman/data

The body is MakeHuman's base mesh (CC0 since 2020) shaped as a young, muscular
man by its own macro targets, scaled to 6 ft 2 in. Its skin weights come from
MakeHuman's default rig (also CC0), folded into our 17 bones. The arms and legs
are then posed straight down, which is the rest pose every move in moves3d.py
is written against, and our skeleton (player3d.BONES) is moved onto the body's
own joints, so the same moves drive both the classic and the broadcast player.

Under the uniform the body takes the shape of the gear: shoulder pads broaden
and lift the shoulders, thigh and knee pads fill the pants, the shoes are
built up over the feet. The helmet, facemask, visor and number patches are
rigid pieces on the head and chest, as in player3d.py. Surfaces carry the same
material names the game colors per club, plus `neck` (players: a dark collar
and neck roll; officials: skin).
"""
import json
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

import player3d as P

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


def _shape(V, mh):
    """A young, muscular man: MakeHuman's macro targets mixed as its sliders would."""
    mix = {
        "universal-male-young-averagemuscle-averageweight": 0.15,
        "universal-male-young-maxmuscle-averageweight": 0.45,
        "universal-male-young-maxmuscle-maxweight": 0.4,
        "african-male-young": 1 / 3, "asian-male-young": 1 / 3, "caucasian-male-young": 1 / 3,
    }
    out = V.copy()
    for name, w in mix.items():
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
                return f"{o}.{side}" if o in ("upper_arm", "forearm", "hand", "thigh", "shin", "foot") else o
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
    """The shaped, posed body as arrays, and our skeleton moved onto its joints."""
    V, UV, faces, skel, weights = _read(mh)
    V = _shape(V, mh)
    J = skel["joints"]
    raw = V
    joint = lambda n: raw[J[n]].mean(0)
    # MakeHuman: Y up, facing +Z, its left at +X, in decimetres. Ours: Z up, facing +X, left at +Y, in metres.
    conv = lambda p: np.array([p[..., 2], p[..., 0], p[..., 1]]).transpose() if p.ndim > 1 else np.array([p[2], p[0], p[1]])
    V = conv(V)
    ground = V[:, 2].min()
    scale = HEIGHT / (V[:, 2].max() - ground)
    V = (V - np.array([0, 0, ground])) * scale
    jt = lambda n: (conv(joint(n)) - np.array([0, 0, ground])) * scale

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
    W = _fold(skel, weights, len(V))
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
    # Linear blend skinning with the folded weights.
    posed = np.zeros_like(V)
    for k, name in enumerate(ORDER):
        Rw, T = M[name]
        posed += W[:, k:k + 1] * (V @ Rw.T + T)
    V = posed
    # Feet flat on the ground again.
    V[:, 2] -= V[:, 2].min()
    bones = [(n, tuple(float(x) for x in h[n]), tuple(float(x) for x in t[n]), PARENT[n]) for n in [b[0] for b in P.BONES]]
    return V, UV, faces, W, bones


def _smooth(x, a, b):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def dress(V, W, bones, normals):
    """Moves the body's surface out over the gear, and picks each face's material by where it is."""
    B = {n: (np.array(h), np.array(t)) for n, h, t, _ in bones}
    col = {n: W[:, ORDER.index(n)] for n in ORDER}
    arm = sum(col[f"{b}.{s}"] for b in ("upper_arm", "forearm", "hand") for s in "LR")
    leg = sum(col[f"{b}.{s}"] for b in ("thigh", "shin", "foot") for s in "LR")
    sh_z = B["upper_arm.L"][0][2]
    sh_y = abs(B["upper_arm.L"][0][1])
    out = np.zeros(len(V))
    x, y, z = V[:, 0], V[:, 1], V[:, 2]
    # Shoulder pads: a boxy shell over the shoulders and upper chest and back, open at the neck. Every point of the
    # body inside it is pushed out to its surface, so the shirt stretches over the pads the way it does on the field.
    zc = sh_z - 0.05
    a_, b_, c_ = 0.185, 0.29, 0.16
    neck = col["neck"] + col["head"]
    lower = (np.abs(y) / b_) ** 3 + (np.abs(x) / a_) ** 3
    shell_c = c_ * (0.55 + 0.45 * _smooth(np.abs(y), 0.07, 0.17))
    dz = z - zc
    F = lower + (np.maximum(dz, 0) / shell_c) ** 3
    # Below the middle the pads hang straight down for a hand's width, then stop.
    inside = (F < 1) & (dz > -0.2) & (neck < 0.5) & ((col["hand.L"] + col["hand.R"] + col["forearm.L"] + col["forearm.R"]) < 0.3)
    k = np.where(inside, np.power(np.maximum(lower + (np.maximum(dz, 0) / shell_c) ** 3, 1e-6), -1 / 3) - 1, 0)
    fade = np.where(dz < -0.12, _smooth(dz, -0.2, -0.12), 1.0)
    push = np.zeros((len(V), 3))
    push[:, 0] = x * k * fade
    push[:, 1] = y * k * fade
    push[:, 2] = np.maximum(dz, 0) * k * fade
    padded = np.linalg.norm(push, axis=1)
    # The shirt over the chest and belly, a little loose.
    torso = (1 - arm - leg).clip(0, 1)
    out += 0.012 * torso * (z > B["hips"][0][2])
    # Pants: thigh and knee pads, and the hips' girdle.
    th = sum(col[f"thigh.{s}"] for s in "LR")
    sn = sum(col[f"shin.{s}"] for s in "LR")
    knee = B["shin.L"][0][2]
    out += 0.016 * th + 0.012 * sn * (z > knee - 0.08)
    # Socks over shin guards, shoes built up over the foot.
    ft = sum(col[f"foot.{s}"] for s in "LR")
    out += 0.008 * sn * (z <= knee - 0.08) + 0.03 * ft
    # Gloves.
    hd = sum(col[f"hand.{s}"] for s in "LR")
    out += 0.004 * hd
    V2 = V + push + normals * out[:, None]
    _ = padded
    V2[:, 2] = np.maximum(V2[:, 2], 0)
    return V2


def material_of(c, w, bones):
    """Which surface a face is, from where its middle sits on the rest pose and the bones it follows."""
    B = {n: (np.array(h), np.array(t)) for n, h, t, _ in bones}
    get = lambda *names: sum(w[ORDER.index(f"{n}.{s}")] for n in names for s in "LR")
    z = c[2]
    elbow = B["forearm.L"][0][2]
    knee = B["shin.L"][0][2]
    ankle = B["foot.L"][0][2]
    waist = B["hips"][1][2] - 0.04
    if w[ORDER.index("head")] > 0.5:
        return "head"
    if get("upper_arm", "forearm", "hand") > 0.5:
        # Short sleeves over the pads, a compression sleeve to the wrist, gloves.
        if get("hand") > 0.5 or z < B["hand.L"][0][2] + 0.03:
            return "glove"
        return "jersey" if z > elbow + 0.13 else "sleeve"
    if w[ORDER.index("neck")] + w[ORDER.index("head")] > 0.4 and z > B["neck"][0][2] - 0.03:
        return "neck"
    if z > waist:
        return "jersey"
    if z > knee - 0.08:
        return "pants"
    return "socks" if z > ankle + 0.035 else "shoe"


NAMES = ["jersey", "pants", "socks", "sleeve", "glove", "shoe", "neck", "head"]


def body_object(V, UV, faces, W, bones):
    me = bpy.data.meshes.new("body")
    ob = bpy.data.objects.new("body", me)
    bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new()
    vs = [bm.verts.new(tuple(p)) for p in V]
    bm.verts.index_update()
    bm.verts.ensure_lookup_table()
    uv = bm.loops.layers.uv.new("UVMap")
    for f in faces:
        try:
            face = bm.faces.new([vs[i] for i, _ in f])
        except ValueError:
            continue
        for loop, (_, ti) in zip(face.loops, f):
            loop[uv].uv = tuple(UV[ti])
    for n in NAMES:
        mat = P.material(n) if n in P.MATERIALS else _mat(n)
        me.materials.append(mat)
    for face in bm.faces:
        c = np.mean([V[v.index] for v in face.verts], axis=0)
        w = np.mean([W[v.index] for v in face.verts], axis=0)
        face.material_index = NAMES.index(material_of(c, w, bones))
        face.smooth = True
    # Cloth and leather smooth over the muscle underneath: the shirt and pants a little, the shoes over the toes a lot.
    def verts_of(*mats):
        ids = {NAMES.index(m) for m in mats}
        return list({v for f in bm.faces if f.material_index in ids for v in f.verts})
    for mats, k, n in ((("jersey", "pants"), 0.5, 3), (("shoe",), 0.6, 4), (("glove",), 0.3, 2)):
        vs_ = verts_of(*mats)
        for _ in range(n):
            bmesh.ops.smooth_vert(bm, verts=vs_, factor=k, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    N = np.array([v.normal[:] for v in bm.verts])
    cur = np.array([v.co[:] for v in bm.verts])
    D = dress(cur, W, bones, N)
    for v, p in zip(bm.verts, D):
        v.co = tuple(p)
    _shoes(bm, W, bones, [NAMES.index("shoe")])
    D = np.array([v.co[:] for v in bm.verts])
    bm.to_mesh(me)
    bm.free()
    for k, name in enumerate(ORDER):
        if name == "root":
            continue
        g = ob.vertex_groups.new(name=name)
        for i in np.nonzero(W[:, k] > 0.003)[0]:
            g.add([int(i)], float(W[i, k]), "REPLACE")
    return ob, D, W


def _shoes(bm, W, bones, shoe):
    """Each shoe as one smooth, rounded last over the foot, toes and all."""
    B = {n: (np.array(h), np.array(t)) for n, h, t, _ in bones}
    for s in "LR":
        k = ORDER.index(f"foot.{s}")
        vs = list({v for f in bm.faces if f.material_index in shoe for v in f.verts if W[v.index, k] + W[v.index, ORDER.index(f"shin.{s}")] > 0.5})
        if not vs:
            continue
        P_ = np.array([v.co[:] for v in vs])
        lo, hi = P_.min(0), P_.max(0)
        c = (lo + hi) / 2
        c[2] = lo[2] + 0.04
        ax = np.array([(hi[0] - lo[0]) / 2 - 0.005, (hi[1] - lo[1]) / 2 - 0.004, 0.056])
        top = B["foot.L"][0][2] + 0.035
        for v, p in zip(vs, P_):
            d = (p - c) / ax
            r = (np.abs(d) ** 2.6).sum() ** (1 / 2.6)
            if r < 1e-6:
                continue
            q = c + (p - c) / r
            # Up the ankle the shoe keeps the leg's own shape.
            k2 = 1 - _smooth(p[2], top - 0.06, top)
            q = p + (q - p) * k2
            q[2] = max(q[2], 0.0)
            v.co = tuple(q)


def _mat(name):
    P.MATERIALS.setdefault(name, (0.3, 0.22, 0.18))
    return P.material(name)


def gear(D, W, bones):
    """Helmet, facemask, visor, chin strap and number patches, sized to this body."""
    B = {n: (Vector(h), Vector(t)) for n, h, t, _ in bones}
    head = D[W[:, ORDER.index("head")] > 0.6]
    lo, hi = head.min(0), head.max(0)
    hc = ((lo + hi) / 2 + np.array([-0.01, 0, 0.012]))
    half = (hi - lo) / 2
    sx, sy, sz = half[0] * 1.32, half[1] * 1.36, half[2] * 1.12
    jersey = D[(W[:, ORDER.index("chest")] > 0.5)]
    names = ["helmet", "stripe", "mask", "face", "visor", "jersey", "num"]
    chest_z = float(B["chest"][0].z + (B["chest"][1].z - B["chest"][0].z) * 0.45)
    band = jersey[np.abs(jersey[:, 2] - chest_z) < 0.04]
    front = float(band[:, 0].max()) + 0.006
    back = float(band[:, 0].min()) - 0.006
    top = D[(np.abs(D[:, 1]) > 0.1) & (np.abs(D[:, 1]) < 0.2) & (np.abs(D[:, 0]) < 0.05)]
    pad_z = float(top[:, 2].max()) + 0.004 if len(top) else float(B["neck"][0].z)

    def build(bm, uv):
        def tag(fs, mat):
            for f in fs:
                f.material_index = names.index(mat)
        c = tuple(hc)
        # The shell: rounder at the crown, longer at the back, open at the face, its jaw flaps down over the ears.
        def keep(p):
            dx, dz = p.x - c[0], p.z - c[2]
            if dx > sx * 0.35 and -sz * 0.62 < dz < sz * 0.38:
                return False
            return dz > -sz * (0.95 if dx > -sx * 0.2 else 0.62)
        shell = P._sphere(bm, c, (sx, sy, sz), 32, 20, keep=keep)
        for f in shell:
            for v in f.verts:
                if v.co.x < c[0] - sx * 0.3:
                    v.co.x -= 0.012 * max(0.0, (c[2] - v.co.z) / sz + 0.4)
        tag(shell, "helmet")
        stripe = P._sphere(bm, (c[0], 0, c[2] + 0.002), (sx * 1.012, sy * 0.16, sz * 1.012), 32, 20,
                           keep=lambda p: (p.z > c[2] - sz * 0.05 or p.x < c[0] - sx * 0.4) and p.z > c[2] - sz * 0.6)
        tag(stripe, "stripe")
        face = P._sphere(bm, (c[0] + sx * 0.35, 0, c[2] - sz * 0.15), (sx * 0.55, sy * 0.72, sz * 0.7), 14, 9)
        tag(face, "face")
        # A tinted visor across the eyes.
        visor = P._sphere(bm, c, (sx * 0.985, sy * 0.95, sz * 0.985), 32, 20,
                          keep=lambda p: p.x > c[0] + sx * 0.4 and -sz * 0.22 < p.z - c[2] < sz * 0.36)
        tag(visor, "visor")
        # The facemask: bars round the front and up the middle, and the chin strap.
        before = set(bm.verts)
        fx = sx * 1.0
        for k, dz in enumerate((-0.6, -0.36, -0.12)):
            r = 1 - k * 0.03
            arc = [(c[0] + fx * r * math.cos(a) * 0.95, sy * 1.05 * r * math.sin(a), c[2] + sz * dz) for a in [math.radians(d) for d in range(-80, 81, 10)]]
            P._tube(bm, arc, 0.0075, 8)
        for yy in (-0.04, 0.04):
            P._tube(bm, [(c[0] + fx * 0.95, yy, c[2] - sz * 0.62), (c[0] + fx * 0.97, yy, c[2] - sz * 0.36), (c[0] + fx * 0.93, yy, c[2] - sz * 0.05)], 0.0075, 8)
        for s in (1, -1):
            P._tube(bm, [(c[0] + fx * 0.6, s * sy * 0.92, c[2] - sz * 0.12), (c[0] + fx * 0.82, s * sy * 0.98, c[2] - sz * 0.36), (c[0] + fx * 0.9, s * sy * 0.95, c[2] - sz * 0.6)], 0.0075, 8)
        tag([f for f in bm.faces if any(v not in before for v in f.verts)], "mask")
        before = set(bm.verts)
        P._tube(bm, [(c[0] + sx * 0.55, -sy * 0.8, c[2] - sz * 0.75), (c[0] + sx * 0.95, 0, c[2] - sz * 0.92), (c[0] + sx * 0.55, sy * 0.8, c[2] - sz * 0.75)], 0.012, 6)
        tag([f for f in bm.faces if any(v not in before for v in f.verts)], "face")

        def patch(center, right, upv, w, h):
            cc, r, u = Vector(center), Vector(right) * (w / 2), Vector(upv) * (h / 2)
            f = P._quad(bm, [cc - r - u, cc + r - u, cc + r + u, cc - r + u])
            for loop, (s, t) in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
                loop[uv].uv = (s, t)
            f.material_index = names.index("num")
        patch((back, 0, chest_z - 0.01), (0, -1, 0), (0, 0, 1), 0.27, 0.22)
        patch((front, 0, chest_z - 0.03), (0, 1, 0), (0, 0, 1), 0.2, 0.16)
        for s in (1, -1):
            patch((0, s * 0.19, pad_z), (0, -1, 0), (1, 0, 0), 0.1, 0.085)

    P.MATERIALS.setdefault("visor", (0.05, 0.05, 0.06))
    return P._piece("gear", build, names), (hc, half, float(hi[2]))


def cap(head):
    """An official's cap, fitted to the head: a crown over the top of the skull and a brim over the brow."""
    hc, half, top = head
    cx, cz = float(hc[0]), top - 0.075
    rx, ry = float(half[0]) * 1.06, float(half[1]) * 1.1

    def build(bm, uv):
        crown = P._sphere(bm, (cx, 0, cz), (rx, ry, 0.088), 20, 12, keep=lambda c: c.z > cz - 0.012)
        for f in crown:
            f.material_index = 0
        front, lip = cx + rx * 0.82, cx + rx + 0.075
        b = P._quad(bm, [(front, -ry * 0.82, cz - 0.004), (lip, -ry * 0.62, cz - 0.022), (lip, ry * 0.62, cz - 0.022), (front, ry * 0.82, cz - 0.004)])
        b.material_index = 0
    return P._piece("cap", build, ["cap"])


def build(mh, decimate=0.7):
    """The broadcast player in a fresh scene, on our skeleton moved to the body's joints."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    V, UV, faces, W, bones = build_body(mh)
    P.BONES[:] = bones
    P.BONE.clear()
    P.BONE.update({b[0]: b for b in bones})
    arm = P.armature()
    body, D, W = body_object(V, UV, faces, W, bones)
    body.parent = arm
    mod = body.modifiers.new("skeleton", "ARMATURE")
    mod.object = arm
    if decimate < 1:
        bpy.context.view_layer.objects.active = body
        dm = body.modifiers.new("lighter", "DECIMATE")
        dm.ratio = decimate
        # The body gives up detail where it is smooth; the head keeps all of its own, because the officials wear
        # caps, not helmets, and a thinned head reads as a lump on the broadcast.
        dm.vertex_group = "head"
        dm.invert_vertex_group = True
        dm.vertex_group_factor = 10.0
        bpy.ops.object.modifier_move_to_index(modifier="lighter", index=0)
        bpy.ops.object.modifier_apply(modifier="lighter")
    g, head = gear(D, W, bones)
    P.skin(g, arm, rigid=lambda p: "head" if p.z > bones[ORDER.index("neck")][1][2] + 0.05 else "chest")
    c = cap(head)
    P.skin(c, arm, rigid=lambda p: "head")
    ball = P.football()
    ball.location = (0, 1.2, 0.3)
    return arm, ball
