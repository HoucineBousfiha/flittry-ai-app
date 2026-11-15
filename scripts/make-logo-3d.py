"""Build the Flittry "Hold & Slide" logo in 3D with Blender, export a GLB and a preview render.

Run:
  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/make-logo-3d.py -- <out_dir>

Axes (Blender): X right, Z up, -Y toward the viewer. Everything faces the front,
so the front view matches the 2D icon and orbiting shows the depth.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector, Matrix

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else os.getcwd()
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


def hexrgb(h, a=1.0):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    # sRGB -> linear
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*c, a)


# ---------------------------------------------------------------- materials
_mats = {}


def mat(name, color, rough=0.35, metal=0.0, trans=0.0, emit=None, emit_str=0.0,
        alpha=1.0, ior=1.45, coat=0.0):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexrgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Transmission Weight"].default_value = trans
    b.inputs["IOR"].default_value = ior
    b.inputs["Coat Weight"].default_value = coat
    if emit:
        b.inputs["Emission Color"].default_value = hexrgb(emit)
        b.inputs["Emission Strength"].default_value = emit_str
    if alpha < 1.0:
        b.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    _mats[name] = m
    return m


GLASS = mat("Frosted glass", "#EDE4FF", rough=0.22, trans=0.85, alpha=0.55, coat=0.6)
GLASS_KEY = mat("Glass key", "#F6F0FF", rough=0.18, trans=0.8, alpha=0.6, coat=0.8)
GLASS_HOT = mat("Glass key hot", "#FFE9E4", rough=0.15, trans=0.75, alpha=0.6, coat=0.8,
                emit="#FF7A4A", emit_str=0.6)
GLASS_ICE = mat("Glass key ice", "#E4F3FF", rough=0.3, trans=0.7, alpha=0.65, coat=0.8,
                emit="#BFE4FF", emit_str=0.15)
ICE = mat("Ice", "#D8F0FF", rough=0.12, trans=0.6, alpha=0.8, coat=1.0, emit="#BFE6FF", emit_str=0.3)
SNOW = mat("Frost", "#F4FBFF", rough=0.6, emit="#E8F6FF", emit_str=0.2)
INK = mat("Face ink", "#2A1240", rough=0.4)
WHITE = mat("Eye white", "#FFFFFF", rough=0.3)
GLOW = mat("Glow", "#FFFFFF", emit="#FFFFFF", emit_str=2.0, rough=0.4)
FLAME_O = mat("Flame outer", "#FF6A1A", emit="#FF5A10", emit_str=4.0, rough=0.5)
FLAME_Y = mat("Flame inner", "#FFD23A", emit="#FFC830", emit_str=6.0, rough=0.5)
BLUSH = mat("Blush", "#FF5C8A", rough=0.5)
HEART = mat("Heart", "#FF6E9A", rough=0.25, coat=1.0, emit="#FF4F86", emit_str=0.3)
TONGUE = mat("Tongue", "#FF7A93", rough=0.35)
MOUTH = mat("Mouth", "#5A0F22", rough=0.5)
SWEAT = mat("Sweat", "#FFB45C", rough=0.15, coat=1.0)
SKIN = mat("Skin", "#F2B79A", rough=0.5)
NAIL = mat("Nail", "#F7CDBE", rough=0.2, coat=1.0)
GLASSES = mat("Glasses", "#C9B8FF", rough=0.2, metal=0.6)

MOOD = {
    "sweet": mat("Sweet", "#F880AE", rough=0.28, coat=1.0),
    "playful": mat("Playful", "#6CD17E", rough=0.28, coat=1.0),
    "sassy": mat("Sassy", "#FA4C60", rough=0.28, coat=1.0, emit="#FA3A40", emit_str=0.25),
    "chill": mat("Chill", "#66BAFA", rough=0.28, coat=1.0),
    "confident": mat("Confident", "#5B39E3", rough=0.28, coat=1.0),
}
LID = {k: m for k, m in MOOD.items()}


# ---------------------------------------------------------------- helpers
def link(obj, parent=None, material=None, smooth=True):
    col.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)
    if smooth and obj.type == "MESH":
        for p in obj.data.polygons:
            p.use_smooth = True
    if parent is not None:
        obj.parent = parent
    return obj


def mesh_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return bpy.data.objects.new(name, me)


def sphere(name, r=1.0, loc=(0, 0, 0), scale=(1, 1, 1), material=None, parent=None, seg=48):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r)
    o = mesh_obj(name, bm)
    o.location = loc
    o.scale = scale
    return link(o, parent, material)


def rounded_box(name, w, h, d, r, loc=(0, 0, 0), material=None, parent=None, bevel_segs=6):
    """Rounded rectangle (w x h, corner r) in the XZ plane, d deep along Y, soft front/back edges."""
    r = min(r, w / 2 - 1e-3, h / 2 - 1e-3)
    bm = bmesh.new()
    vs = []
    seg = 10
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
                       (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            vs.append(bm.verts.new((cx + r * math.cos(a), -d / 2, cz + r * math.sin(a))))
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, d, 0), verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    rim = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-6]
    bmesh.ops.bevel(bm, geom=rim, offset=min(d * 0.45, r * 0.6), segments=bevel_segs,
                    profile=0.5, affect="EDGES", clamp_overlap=True)
    o = mesh_obj(name, bm)
    o.location = loc
    return link(o, parent, material)


def tube(name, pts, radius, material, parent=None, caps=True):
    """A rounded tube along a polyline (built as a curve, then turned into a mesh)."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, v in zip(sp.points, pts):
        p.co = (*v, 1.0)
    o = bpy.data.objects.new(name, cu)
    col.objects.link(o)
    o.data.materials.append(material)
    bpy.context.view_layer.objects.active = o
    for ob in bpy.context.selected_objects:
        ob.select_set(False)
    o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.active_object
    for p in o.data.polygons:
        p.use_smooth = True
    if caps:
        for end in (pts[0], pts[-1]):
            sphere(name + " cap", radius, loc=end, material=material, parent=o, seg=16)
    if parent is not None:
        o.parent = parent  # points are already in the parent's space
    return o


def arc_pts(cx, cz, r, a0, a1, n=24, y=0.0, sx=1.0):
    return [(cx + sx * r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), y,
             cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def on_face(c, R, u, v, lift=0.0):
    """Point on the front of a sphere (center c, radius R) at screen offset u (x), v (z)."""
    yy = -math.sqrt(max(R * R - u * u - v * v, 1e-6))
    n = Vector((u, yy, v)).normalized()
    return Vector(c) + n * (R + lift), n


def face_arc(name, c, R, cx, cz, r, a0, a1, rad, material, parent, sx=1.0, lift=0.02):
    pts = []
    for (x, _, z) in arc_pts(cx, cz, r, a0, a1, sx=sx):
        p, _ = on_face(c, R, x, z, lift)
        pts.append(tuple(p))
    return tube(name, pts, rad, material, parent)


def face_blob(name, c, R, u, v, size, material, parent, lift=0.0, flat=0.45):
    p, n = on_face(c, R, u, v, lift)
    o = sphere(name, 1.0, loc=p, material=material, seg=24)
    o.scale = (size[0], size[1], size[2] * flat) if len(size) == 3 else (size, size, size * flat)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(n)
    mw = o.matrix_world.copy()
    o.parent = parent
    return o


def heart(name, loc, s, material, parent=None, rot=0.0):
    root = bpy.data.objects.new(name, None)
    col.objects.link(root)
    root.location = loc
    root.rotation_euler = (0, math.radians(rot), 0)
    for sx in (-1, 1):
        sphere(name + " lobe", s * 0.55, loc=(sx * s * 0.42, 0, s * 0.18), material=material,
               parent=root, scale=(1, 0.7, 1))
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=s * 0.0, radius2=s * 0.9,
                          depth=s * 1.1)
    o = mesh_obj(name + " tip", bm)
    o.location = (0, 0, -s * 0.38)
    o.scale = (1.0, 0.62, 1.0)
    link(o, root, material)
    if parent:
        root.parent = parent
    return root


def flame(name, loc, h, w, material, parent=None, lean=0.0, y=0.0):
    """Teardrop flame: a sphere whose upper half tapers into a curling tip."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=24, radius=1.0)
    for v in bm.verts:
        z = v.co.z
        if z > 0:
            t = z
            k = (1 - t) ** 1.4
            v.co.x *= k
            v.co.y *= k
            v.co.z = z * 2.4
            v.co.x += lean * t * t * 0.8
    o = mesh_obj(name, bm)
    o.location = loc
    o.scale = (w, w * 0.6, h / 3.4)
    return link(o, parent, material)


def cone(name, loc, r, depth, material, parent=None, down=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=r, radius2=0.0, depth=depth)
    o = mesh_obj(name, bm)
    o.location = loc
    if down:
        o.rotation_euler = (math.pi, 0, 0)
    return link(o, parent, material)


def empty(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    col.objects.link(e)
    e.location = loc
    e.rotation_euler = rot
    if parent:
        e.parent = parent
    return e


ROOT = empty("Flittry logo")

# ---------------------------------------------------------------- keyboard
kb = empty("Keyboard", parent=ROOT)
rounded_box("Keyboard plate", 8.8, 3.6, 0.35, 1.1, loc=(0, 0.25, -2.35), material=GLASS, parent=kb)
# a soft rim light inside the plate
rounded_box("Keyboard rim", 8.9, 3.7, 0.08, 1.15, loc=(0, 0.45, -2.35), material=mat(
    "Rim", "#C9B5FF", emit="#D9C8FF", emit_str=0.8, alpha=0.5, rough=0.4), parent=kb)

KEY_D = 0.32
row1 = [(-3.45, 1.0), (-2.2, 1.0), (-1.05, 0.85), (0.0, 0.85), (1.05, 0.85), (2.2, 1.0), (3.45, 1.0)]
for i, (x, w) in enumerate(row1):
    rounded_box(f"Key r1 {i}", w, 0.72, KEY_D, 0.16, loc=(x, -0.05, -1.25), material=GLASS_KEY, parent=kb)
for i, x in enumerate((-3.75, -2.85, 2.85, 3.75)):
    rounded_box(f"Key r2 {i}", 0.75, 0.72, KEY_D, 0.15, loc=(x, -0.05, -2.2), material=GLASS_KEY, parent=kb)
for i, x in enumerate((-3.3, 3.3)):
    rounded_box(f"Key r3 {i}", 1.15, 0.72, KEY_D, 0.15, loc=(x, -0.05, -3.15), material=GLASS_KEY, parent=kb)
space = rounded_box("Space bar", 4.6, 1.5, 0.42, 0.3, loc=(0, -0.1, -2.65), material=GLASS_KEY, parent=kb)

# press ripple around the finger tip
for i, (r, s) in enumerate(((0.38, 1.5), (0.58, 0.8))):
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, segments=48, radius=r)
    me_o = mesh_obj(f"Ripple {i}", bm)
    link(me_o, kb, mat(f"Ripple {i}", "#FFFFFF", emit="#FFFFFF", emit_str=s, alpha=0.7))
    me_o.location = (0.55, -0.33, -2.55)
    me_o.rotation_euler = (math.pi / 2, 0, 0)
    # turn the circle into a thin ring tube
    mod = me_o.modifiers.new("skin", "SKIN")
    for sv in me_o.data.skin_vertices[0].data:
        sv.radius = (0.025, 0.025)
    me_o.modifiers.new("smooth", "SUBSURF").levels = 1

# finger pressing the space bar, coming from the bottom right toward the viewer
finger = empty("Finger", loc=(0.55, -0.55, -2.6), rot=(math.radians(-25), math.radians(-18), 0), parent=ROOT)
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=False, segments=40, radius1=0.42, radius2=0.36, depth=2.2)
fo = mesh_obj("Finger body", bm)
fo.location = (0, 0, -1.1)
link(fo, finger, SKIN)
sphere("Finger tip", 0.36, loc=(0, 0, 0), material=SKIN, parent=finger)
nail = sphere("Nail", 0.3, loc=(0, -0.2, -0.25), scale=(0.95, 0.35, 1.25), material=NAIL, parent=finger)

# ---------------------------------------------------------------- slide arrow
arrow = empty("Slide arrow", parent=ROOT)
pts = arc_pts(0, -6.0, 6.5, 114, 66, n=48, y=-0.3)
tube("Arrow arc", pts, 0.06, GLOW, arrow)
for end, nxt in ((pts[0], pts[1]), (pts[-1], pts[-2])):
    d = (Vector(end) - Vector(nxt)).normalized()
    h = cone("Arrow head", end, 0.2, 0.42, GLOW, arrow, down=False)
    h.rotation_mode = "QUATERNION"
    h.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
    h.location = Vector(end) + d * 0.12

# ---------------------------------------------------------------- moods
MOODS = [
    # name, x, z, tilt(deg), keycap w, h, ball r, glass
    ("sweet", -3.75, 0.55, -18, 1.45, 1.75, 0.6, GLASS_KEY),
    ("playful", -2.05, 1.2, -9, 1.5, 1.8, 0.62, GLASS_KEY),
    ("sassy", 0.0, 1.75, 0, 1.75, 2.15, 0.78, GLASS_HOT),
    ("chill", 2.05, 1.2, 9, 1.5, 1.8, 0.62, GLASS_ICE),
    ("confident", 3.75, 0.55, 18, 1.45, 1.75, 0.6, GLASS_KEY),
]

for name, x, z, tilt, kw, kh, R, gm in MOODS:
    k = empty(f"Mood {name}", loc=(x, 0, z), rot=(0, math.radians(tilt), 0), parent=ROOT)
    rounded_box(f"{name} keycap", kw, kh, 0.55, 0.32, loc=(0, 0.12, 0), material=gm, parent=k)
    c = (0, -0.12, -0.05)
    ball = sphere(f"{name} ball", R, loc=c, material=MOOD[name], parent=k, seg=64)
    face = k  # face parts in keycap space

    if name == "sweet":
        # closed happy eyes ^ ^, little smile, heart blush, heart on top
        for sx in (-1, 1):
            face_arc("eye", c, R, sx * 0.22 * R / 0.6, 0.03, 0.11, 20, 160, 0.028, INK, face)
            hb = heart("blush heart", on_face(c, R, sx * 0.37, -0.15, 0.02)[0], 0.1, BLUSH, face)
        face_arc("smile", c, R, 0.0, -0.06, 0.09, 200, 340, 0.025, INK, face)
        heart("top heart", (-0.55, 0.0, 0.95), 0.28, HEART, k, rot=-18)

    elif name == "playful":
        # squeezed laughing eyes > <, open mouth, tongue out
        for sx in (-1, 1):
            ex = sx * 0.22
            pts = [on_face(c, R, ex - sx * 0.1, 0.17, 0.02)[0],
                   on_face(c, R, ex + sx * 0.06, 0.12, 0.02)[0],
                   on_face(c, R, ex - sx * 0.1, 0.07, 0.02)[0]]
            tube("eye", [tuple(p) for p in pts], 0.028, INK, face)
        face_blob("mouth", c, R, 0.0, -0.13, (0.24, 0.17, 1.0), MOUTH, face, lift=-0.01, flat=0.3)
        t = face_blob("tongue", c, R, 0.04, -0.24, (0.11, 0.15, 1.0), TONGUE, face, lift=0.03, flat=0.55)

    elif name == "sassy":
        # half-lidded smirk eyes, one raised brow, smirk, sweat drop, flames
        for sx in (-1, 1):
            ex = sx * 0.28
            face_blob("eye white", c, R, ex, 0.1, (0.17, 0.1, 1.0), WHITE, face, lift=0.0, flat=0.35)
            face_blob("pupil", c, R, ex + 0.04, 0.07, (0.065, 0.06, 1.0), INK, face, lift=0.035, flat=0.4)
            # heavy lid: a line on top of the eye
            face_arc("lid", c, R, ex, 0.04, 0.17, 20, 160, 0.03, INK, face, sx=1.0)
        face_arc("brow", c, R, 0.3, 0.2, 0.16, 40, 140, 0.03, INK, face)
        face_arc("brow flat", c, R, -0.28, 0.42, 0.25, 250, 290, 0.03, INK, face)
        face_arc("smirk", c, R, 0.1, -0.05, 0.22, 205, 310, 0.03, INK, face)
        sweat = sphere("sweat", 0.055, loc=on_face(c, R, 0.27, -0.33, 0.04)[0], material=SWEAT, parent=k,
                       scale=(1, 0.8, 1.3))
        # flames over the keycap
        for i, (fx, fh, fw, lean) in enumerate(((-0.5, 0.55, 0.13, -0.3), (0.0, 0.95, 0.24, 0.25),
                                               (0.25, 0.75, 0.17, -0.2), (0.62, 0.5, 0.11, 0.3))):
            flame(f"flame {i}", (fx, 0.1, kh / 2 + 0.05), fh, fw, FLAME_O, k, lean=lean)
            flame(f"flame core {i}", (fx, 0.0, kh / 2 + 0.02), fh * 0.55, fw * 0.55, FLAME_Y, k, lean=lean)
        # soft glow halo behind the keycap
        rounded_box("hot halo", kw + 0.25, kh + 0.25, 0.05, 0.4, loc=(0, 0.45, 0),
                    material=mat("Halo", "#FF7A50", emit="#FF6A40", emit_str=2.5, alpha=0.35), parent=k)

    elif name == "chill":
        # sleepy relaxed eyes, small smile, frost cap and icicles
        for sx in (-1, 1):
            ex = sx * 0.22
            face_blob("eye white", c, R, ex, 0.08, (0.13, 0.07, 1.0), WHITE, face, flat=0.35)
            face_blob("pupil", c, R, ex - 0.02, 0.06, (0.05, 0.045, 1.0), INK, face, lift=0.03, flat=0.4)
            face_arc("lid", c, R, ex, 0.02, 0.13, 20, 160, 0.026, INK, face)
        face_arc("smile", c, R, 0.03, -0.02, 0.13, 235, 305, 0.025, INK, face)
        rounded_box("frost cap", kw + 0.06, 0.18, 0.62, 0.09, loc=(0, 0.12, kh / 2), material=SNOW, parent=k)
        for i, (ix, il) in enumerate(((-0.6, 0.35), (-0.38, 0.22), (-0.15, 0.42), (0.1, 0.25),
                                      (0.32, 0.38), (0.55, 0.2))):
            cone(f"icicle top {i}", (ix, -0.12, kh / 2 - il / 2), 0.06, il, ICE, k)
        for i, (ix, il) in enumerate(((-0.45, 0.3), (-0.25, 0.42), (-0.05, 0.22))):
            cone(f"icicle bottom {i}", (ix, -0.05, -kh / 2 - il / 2 + 0.02), 0.055, il, ICE, k)

    elif name == "confident":
        # glasses, raised brow, smug smirk
        for sx in (-1, 1):
            ex = sx * 0.22
            face_blob("eye white", c, R, ex, 0.08, (0.12, 0.07, 1.0), WHITE, face, flat=0.35)
            face_blob("pupil", c, R, ex - 0.03, 0.06, (0.05, 0.045, 1.0), INK, face, lift=0.03, flat=0.4)
            face_arc("lid", c, R, ex, 0.02, 0.12, 20, 160, 0.024, INK, face)
            ring = [tuple(on_face(c, R, ex + 0.17 * math.cos(a), 0.07 + 0.13 * math.sin(a), 0.07)[0])
                    for a in [i * 2 * math.pi / 40 for i in range(41)]]
            tube("glasses rim", ring, 0.022, GLASSES, face, caps=False)
        tube("glasses bridge", [tuple(on_face(c, R, x2, 0.1, 0.08)[0]) for x2 in (-0.06, 0.0, 0.06)],
             0.02, GLASSES, face)
        face_arc("brow", c, R, 0.24, 0.17, 0.15, 40, 140, 0.026, INK, face)
        face_arc("smirk", c, R, 0.08, -0.06, 0.16, 215, 315, 0.024, INK, face)

# ---------------------------------------------------------------- lights, camera (for the preview)
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = hexrgb("#EAD9FA")
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9

for nm, loc, energy, color in (("Key", (-4, -8, 6), 900, "#FFFFFF"), ("Fill", (6, -6, 1), 400, "#E8DDFF"),
                                ("Back", (0, 6, 4), 600, "#F0C8FF")):
    ld = bpy.data.lights.new(nm, "AREA")
    ld.energy = energy
    ld.size = 6
    ld.color = hexrgb(color)[:3]
    lo = bpy.data.objects.new(nm, ld)
    col.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

cam_d = bpy.data.cameras.new("Camera")
cam_d.lens = 70
cam = bpy.data.objects.new("Camera", cam_d)
col.objects.link(cam)
cam.location = (3.5, -21, 3.0)
cam.rotation_euler = (Vector((0, 0, -0.6)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam

scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1200
scene.render.resolution_y = 1200
scene.render.film_transparent = False
scene.view_settings.view_transform = "Standard"
scene.render.filepath = os.path.join(OUT, "flittry-logo-3d-preview.png")

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "flittry-logo-3d.blend"))

# ---------------------------------------------------------------- export (model only)
for ob in bpy.data.objects:
    ob.select_set(ob.type in {"MESH", "EMPTY"})
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, "flittry-logo-3d.glb"),
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_lights=False,
    export_cameras=False,
)
bpy.ops.render.render(write_still=True)
print("DONE", OUT)
