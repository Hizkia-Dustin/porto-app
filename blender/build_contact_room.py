"""Rebuild the contact room from the three Sketchfab assets (CC-BY-4.0).

Run inside Blender (Scripting tab or MCP). It creates/replaces the "ContactRoom" scene,
arranges the assets, recolours them to the portfolio palette, lights the room and
exports public/assets/contact-room/room.glb.

Asset credits (required by CC-BY-4.0, also shown on the site):
  "Stylized Workplace" by SantyFrow, "Retro computer" by Urpo,
  "Handphone Xiaomi Redmi Note 11 3D Model" by fawnswing.
"""
import math
import os

import bpy
from mathutils import Matrix, Vector

ASSETS = os.environ.get(
    "HZ_ASSETS",
    r"C:\Users\User\AppData\Local\Temp\claude\80d90edaf34006fc\2413cef3-1490-4a39-b04d-e53d967c7de2\scratchpad\assets",
)
PROJECT = r"C:\Users\User\Desktop\porto\porto-app"
OUT = os.path.join(PROJECT, "public", "assets", "contact-room")
DESK_Z = 1.25  # desk top height after scaling the workplace to metres

D = bpy.data


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def descendants(obj):
    return [obj] + list(obj.children_recursive)


def bounds(objs):
    pts = [m.matrix_world @ Vector(c) for o in objs for m in descendants(o) if m.type == "MESH" for c in m.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx


def update():
    bpy.context.view_layer.update()


BLEND = os.path.join(PROJECT, "blender", "contact-room-assets.blend")


def checkpoint(label):
    """Save after every stage so a hang or crash never loses the work."""
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    print(f"[saved] {label}", flush=True)


# ---------------------------------------------------------------- scene
# Works headless (blender --background --factory-startup) and in the UI:
# reuse the current scene, empty it, and call it ContactRoom.
sc = bpy.context.scene
for o in list(sc.objects):
    D.objects.remove(o, do_unlink=True)
sc.name = "ContactRoom"


def import_asset(folder):
    before = set(D.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, folder, "scene.gltf"))
    new = [o for o in D.objects if o not in before]
    root = next(o for o in new if o.parent is None)
    root.rotation_mode = "XYZ"  # glTF roots import as quaternions
    return root


room = import_asset("stylized_workplace")
room.name = "asset_room"
comp = import_asset("retro_computer")
comp.name = "hit_computer"
phone = import_asset("handphone_xiaomi_redmi_note_11_3d_model")
phone.name = "hit_phone"
update()
checkpoint("imported")

# ---------------------------------------------------------------- layout
room.scale = tuple(v * 0.01 for v in room.scale)
update()
mn, _ = bounds([room])
room.location.z -= mn.z

comp.scale = tuple(v * 0.38 for v in comp.scale)
comp.rotation_euler.z += math.radians(-90)  # screen faces the camera (-Y)
update()
mn, mx = bounds([comp])
comp.location += Vector((-0.3 - (mn.x + mx.x) / 2, 0.15 - (mn.y + mx.y) / 2, DESK_Z - mn.z))

phone.scale = tuple(v * 1.67 for v in phone.scale)
phone.rotation_euler = (math.pi, 0, math.radians(-16))  # flat, screen up
update()
mn, mx = bounds([phone])
phone.location += Vector((0.22 - (mn.x + mx.x) / 2, -0.12 - (mn.y + mx.y) / 2, DESK_Z + 0.002 - mn.z))
update()

rn = D.objects["RootNode"]  # workplace's own root under the Sketchfab wrappers

# Find the chair parts by their footprint in front of the desk.
chair_parts = []
for o in rn.children:
    if not any(m.type == "MESH" for m in descendants(o)):
        continue
    a, b = bounds([o])
    if a.x > -0.45 and b.x < 0.85 and a.y > -1.85 and b.y < -0.6 and b.z < 1.75:
        chair_parts.append(o)
# The chair only blocked the desk and read as a red blob in the foreground: remove it.
for o in chair_parts:
    for m in reversed(descendants(o)):
        D.objects.remove(m, do_unlink=True)
update()
checkpoint("layout")

# ---------------------------------------------------------------- hotspots
pins = [o.name for o in rn.children if o.name.startswith("Cylinder.0") and o.name[-3:].isdigit() and 14 <= int(o.name[-3:]) <= 29]
groups = {
    "hit_lamp": ["Cylinder.007", "Cylinder.008", "Cylinder.009", "Cylinder.010", "Cube.037", "Cube.038", "Cube.039", "Icosphere"],
    "hit_envelope": ["Cube.040", "Cube.042"],
    "hit_poster_linkedin": ["Cube.041", "Cube.043"],
    "hit_poster_github": ["Plane", "Cube.005", "Cylinder.006", "Circle.001", "Circle.002", "Circle.003", "Elbow Joint.001",
                          "Bolt.006", "Cube.035", "Cylinder.004", "Cylinder.005", "Cube.033", "Cube.034", "Plane.002"],
    "hit_poster_instagram": ["Cube.026", "Cube.027", "Plane.004", "Plane.005", "Plane.006", "Plane.007", "Plane.008",
                             "Plane.009", "Plane.010"] + pins,
}
for name, members in groups.items():
    objs = [D.objects[m] for m in members if m in D.objects]
    a, b = bounds(objs)
    empty = D.objects.new(name, None)
    sc.collection.objects.link(empty)
    empty.parent = rn
    empty.matrix_parent_inverse = rn.matrix_world.inverted()
    empty.matrix_world.translation = (a + b) / 2
    update()
    for o in objs:
        mw = o.matrix_world.copy()
        o.parent = empty
        o.matrix_world = mw
update()
checkpoint("hotspots")

# ---------------------------------------------------------------- screens (filled by canvas textures on the web)
def screen_plane(name, loc, rot, size):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    p = bpy.context.active_object
    p.name = name
    p.scale = (size[0], size[1], 1)
    bpy.ops.object.transform_apply(scale=True)
    m = D.materials.get("hz_screen_canvas") or D.materials.new("hz_screen_canvas")
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.008, 0, 0, 1)
    bsdf.inputs["Emission Color"].default_value = (*lin("#f40c3f"), 1)
    bsdf.inputs["Emission Strength"].default_value = 2
    p.data.materials.append(m)
    for c in p.users_collection:
        c.objects.unlink(p)
    sc.collection.objects.link(p)
    return p


# CRT glass measured from a front render + ray grid: x -0.475..-0.125, z 1.49..1.785, tilted ~6.4 deg back.
# Oversized on purpose: the bezel sits in front of the plane and hides its edges, so no glass shows.
screen_plane("screen_monitor", (-0.296, 0.066, 1.636), (math.radians(83.6), 0, 0), (0.38, 0.32))
mn, mx = bounds([phone])
screen = screen_plane("screen_phone", ((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mx.z + 0.0015), (0, 0, math.radians(-16)), (0.105, 0.235))
mw = screen.matrix_world.copy()
screen.parent = phone
screen.matrix_world = mw
checkpoint("screens")

# ---------------------------------------------------------------- palette
def recolor(name, hexc):
    m = D.materials.get(name)
    if not m or not m.use_nodes:
        return
    bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return
    inp = bsdf.inputs["Base Color"]
    for link in list(inp.links):
        m.node_tree.links.remove(link)
    inp.default_value = (*lin(hexc), 1)


for k, v in {
    "base": "#5a0614", "floor": "#1a1210", "wood": "#7a4e36", "wood.001": "#6a422d", "desk": "#2a1d19",
    "blue": "#edddd4", "chair": "#e20b3a", "chairMetal": "#2b2624", "metal": "#3a3230", "green": "#e20b3a",
    "greenPlastic.001": "#f40c3f", "greenPlastic.002": "#edddd4", "lamp": "#e20b3a", "clock": "#15100e",
    "blackPlastic": "#15100e",
}.items():
    recolor(k, v)
for m in D.materials:
    if hasattr(m, "surface_render_method"):
        m.surface_render_method = "DITHERED"
    if hasattr(m, "blend_method"):
        m.blend_method = "OPAQUE"
checkpoint("palette")

# ---------------------------------------------------------------- lights (mirrored in ContactRoom.jsx)
def light(name, kind, loc, energy, color, size=0.1, target=None, spot=None, blend=0.35):
    data = D.lights.new(name, kind)
    data.energy = energy
    data.color = color
    if kind in ("POINT", "SPOT"):
        data.shadow_soft_size = size
    if kind == "AREA":
        data.size = size
    if spot:
        data.spot_size = spot
        data.spot_blend = blend
    o = D.objects.new(name, data)
    sc.collection.objects.link(o)
    o.location = loc
    if target:
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


bulb = D.objects["Icosphere"].matrix_world.translation.copy()
light("L_lamp", "SPOT", bulb + Vector((0.05, -0.05, -0.04)), 220, (1, 0.78, 0.55), 0.04, target=(-0.4, -0.25, DESK_Z), spot=math.radians(95))
light("L_window", "SPOT", (-4.2, -1.2, 3.0), 6000, (1, 0.72, 0.6), 0.06, target=(0.6, 0.7, 1.6), spot=math.radians(28), blend=0.2)
light("L_rim", "AREA", (3.0, -3.0, 2.6), 180, (1, 0.25, 0.35), 2.0, target=(0.3, 0.3, 1.4))
light("L_fill", "AREA", (0.5, -3.5, 1.8), 40, (0.85, 0.75, 0.8), 3.0, target=(0.3, 0.3, 1.3))

# Off-camera window blinds: only there to cut the window light into stripes.
blind_mat = D.materials.get("hz_blind") or D.materials.new("hz_blind")
for i in range(14):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-2.4, -1.0, 1.3 + i * 0.13))
    o = bpy.context.active_object
    o.name = f"blind_{i:02d}"
    o.scale = (0.05, 1.6, 0.04)
    o.rotation_euler = (0, math.radians(-30), 0)
    o.data.materials.append(blind_mat)
    o.visible_camera = False

sc.world = D.worlds.get("hz_world") or D.worlds.new("hz_world")
sc.world.use_nodes = True
bg = next(n for n in sc.world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value = (*lin("#160000"), 1)
bg.inputs[1].default_value = 0.5

cam = D.objects.new("cam_contact", D.cameras.new("cam_contact"))
sc.collection.objects.link(cam)
cam.data.lens = 30
cam.location = (0.55, -3.1, 2.15)
cam.rotation_euler = (Vector((0.25, 0.05, 1.45)) - cam.location).to_track_quat("-Z", "Y").to_euler()
sc.camera = cam
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
try:
    sc.render.engine = "BLENDER_EEVEE"
except TypeError:
    pass
checkpoint("lights")

# ---------------------------------------------------------------- export
# Keep the web payload small: cap every texture at 1024 px before export.
for img in D.images:
    if img.size[0] > 1024 or img.size[1] > 1024:
        f = 1024 / max(img.size)
        img.scale(max(1, int(img.size[0] * f)), max(1, int(img.size[1] * f)))

os.makedirs(OUT, exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for o in sc.objects:
    if o.type in ("MESH", "EMPTY") and not o.name.startswith("blind_"):
        o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, "room.glb"),
    export_format="GLB",
    use_selection=True,
    use_active_scene=True,
    export_yup=True,
    export_apply=True,
    export_animations=False,
    export_image_format="WEBP",
    export_draco_mesh_compression_enable=False,
)
checkpoint("exported")
print("contact room built:", [(f, os.path.getsize(os.path.join(OUT, f))) for f in os.listdir(OUT)])
