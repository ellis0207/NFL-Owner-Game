"""Close-up renders of the broadcast player, to judge the model by eye.

    blender -b -P pipeline/anim/look.py -- <makehuman data> <out.png> [clip:frame ...] [--build heavy|lean[:amount]] [--cam front|side|back|three]

Each clip:frame poses one copy of the player (moves3d.py's own math), side by
side; the uniform is painted in a sample club's colors with the cage or the
two-bar mask, the towel and the head shown, the way the game dresses a man.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
import moves3d  # noqa: E402
import player_hd  # noqa: E402

COLORS = {
    "jersey": (0.55, 0.04, 0.05), "collar": (0.9, 0.9, 0.9), "pants": (0.85, 0.83, 0.78), "socks": (0.55, 0.04, 0.05),
    "arm": (0.36, 0.22, 0.14), "glove": (0.92, 0.92, 0.92), "shoe": (0.04, 0.04, 0.04), "neck": (0.36, 0.22, 0.14),
    "head": (0.36, 0.22, 0.14), "num": (0.95, 0.95, 0.95), "helmet": (0.55, 0.04, 0.05), "stripe": (0.9, 0.9, 0.9),
    "liner": (0.03, 0.03, 0.03), "trim": (0.02, 0.02, 0.02), "mask": (0.75, 0.75, 0.77), "cage": (0.75, 0.75, 0.77),
    "strap": (0.9, 0.9, 0.9), "visor": (0.05, 0.05, 0.06), "towel": (0.95, 0.95, 0.95), "cap": (0.05, 0.05, 0.05),
}


def paint(cage=False, towel=True):
    for m in bpy.data.materials:
        if m.name not in COLORS:
            continue
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Base Color"].default_value = (*COLORS[m.name], 1)
        b.inputs["Roughness"].default_value = 0.25 if m.name in ("helmet", "stripe", "visor") else 0.4 if m.name in ("mask", "cage", "pants") else 0.75
        if m.name in ("helmet", "stripe"):
            b.inputs["Coat Weight"].default_value = 1.0
    hide = {"cap", "num", "mask" if cage else "cage", "visor"} | (set() if towel else {"towel"})
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        for i, slot in enumerate(o.material_slots):
            if slot.material and slot.material.name in hide:
                # Hidden pieces: their faces drop out of the render.
                import bmesh
                bm = bmesh.new(); bm.from_mesh(o.data)
                bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == i], context="FACES")
                bm.to_mesh(o.data); bm.free()


def pose(arm, name, i, build=None):
    frames, fn, _ = moves3d.CLIPS[name]
    p = fn(i)
    G, head, _, d = moves3d.solve(p)
    for pb in arm.pose.bones:
        r = arm.data.bones[pb.name].matrix_local.to_quaternion()
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = r.inverted() @ d[pb.name] @ r
        if pb.name == "root":
            pb.location = arm.data.bones["root"].matrix_local.to_3x3().inverted() @ head["root"]


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    mh, out = args[0], args[1]
    rest = [a for i, a in enumerate(args) if i > 1 and ":" in a and not a.startswith("--") and args[i - 1] != "--build"] \
        or ["ready:0"]
    build = args[args.index("--build") + 1] if "--build" in args else None
    cam_kind = args[args.index("--cam") + 1] if "--cam" in args else "three"
    cage = "--cage" in args
    arm, ball = player_hd.build(mh)
    bpy.data.objects.remove(ball)
    paint(cage=cage)
    body = bpy.data.objects["body"]
    name, _, amount = (build or "").partition(":")
    for key in body.data.shape_keys.key_blocks[1:]:
        key.slider_max = 3.0
        key.value = float(amount or 1) if key.name == name else 0.0
    sc = bpy.context.scene
    objs = [arm] + list(arm.children)
    copies = []
    for k, spec in enumerate(rest):
        name, f = spec.split(":")
        if k == 0:
            a = arm
        else:
            a = arm.copy(); a.data = arm.data; sc.collection.objects.link(a)
            for c in arm.children:
                cc = c.copy(); cc.parent = a; cc.modifiers["skeleton"].object = a; sc.collection.objects.link(cc)
        a.location = (0, -k * 1.3, 0)
        pose(a, name, int(f))
        copies.append(a)
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x, sc.render.resolution_y = int(os.environ.get("LOOK_W", 1400)), int(os.environ.get("LOOK_H", 900))
    world = bpy.data.worlds.new("w")
    sc.world = world
    world.color = (0.55, 0.62, 0.7)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4.0
    sun.rotation_euler = (math.radians(45), math.radians(-25), math.radians(30))
    sc.collection.objects.link(sun)
    fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "SUN"))
    fill.data.energy = 1.2
    fill.rotation_euler = (math.radians(60), math.radians(40), math.radians(200))
    sc.collection.objects.link(fill)
    bpy.ops.mesh.primitive_plane_add(size=40)
    g = bpy.context.object
    gm = bpy.data.materials.new("grass"); gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.12, 0.3, 0.1, 1)
    g.data.materials.append(gm)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    n = len(rest)
    mid = Vector((0, -(n - 1) * 1.3 / 2, float(os.environ.get("LOOK_Z", 1.0))))
    yaw = {"front": 0, "three": 35, "side": 90, "back": 180, "high": 20}[cam_kind]
    dist = float(os.environ.get("LOOK_D", 3.2 + n * 0.9))
    y = math.radians(yaw)
    cam.location = mid + Vector((math.cos(y) * dist, math.sin(y) * dist, 0.25 + (2.2 if cam_kind == "high" else 0)))
    d = mid - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = float(os.environ.get("LOOK_LENS", 50))
    sc.camera = cam
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
