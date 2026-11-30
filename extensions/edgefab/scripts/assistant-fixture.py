# F3d's stand-in for an assistant driving Blender through a Blender MCP server (docs/testing.md, "F3d: Assistants in
# Blender", part A). Blender MCP add-ons run the assistant's Python on Blender's main thread from a timer, without a 3D
# view's context, so this does the same: bpy.app.timers, the data API (no bpy.ops.mesh), bpy.ops.wm.save_mainfile().
# Run by scripts/assistant-check.mjs after Edit in Blender's script, in Blender's window:
#   blender edit.blend --disable-autoexec --python edit_in_blender.py --python assistant-fixture.py -- <edit.blend> ...
# Its log (one JSON line per step) goes to the file named by EDGEFAB_ASSISTANT_LOG. Between saves it waits for
# EDGEfab's record of the last save (edit_last.json), as an assistant asks fab_edit 'last'.
import bpy, bmesh, json, os, sys, time
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
blend = args[0]
last_file = os.path.join(os.path.dirname(blend), "edit_last.json")
log_file = os.environ["EDGEFAB_ASSISTANT_LOG"]


def log(**kw):
    with open(log_file, "a", encoding="utf-8") as f:
        f.write(json.dumps(kw) + "\n")


def same(a, b):
    return os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b))


def world_box(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    return Vector([min(p[i] for p in pts) for i in range(3)]), Vector([max(p[i] for p in pts) for i in range(3)])


def material(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = color
    return m


def box_object(name, lo, hi, mat, uvs=True):
    # A box from lo to hi (world, metres), with UVs unless told otherwise, and its material.
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    if uvs:
        bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_cube(bm, size=1.0, calc_uvs=uvs)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.location = (lo + hi) / 2
    o.scale = hi - lo
    return o


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == "MESH" and o.visible_get()]


def step_check():
    log(step="check", file_ok=same(bpy.data.filepath, blend), filepath=bpy.data.filepath, objects=sorted(o.name for o in meshes()))


def step_handles():
    # "Add a handle on each side": against the prop's sides, two thirds of the way up, one shared material.
    lo, hi = world_box(meshes())
    z = lo.z + 0.66 * (hi.z - lo.z)
    mat = material("handles", (0.3, 0.3, 0.32, 1))
    for side, x in (("left", lo.x), ("right", hi.x)):
        out = -1 if side == "left" else 1
        a = Vector((x, -0.08, z - 0.02))
        b = Vector((x + out * 0.05, 0.08, z + 0.02))
        box_object("handle_" + side, Vector([min(a[i], b[i]) for i in range(3)]), Vector([max(a[i], b[i]) for i in range(3)]), mat)


def step_badge():
    # A slip: a badge meant for the front, left 30 cm in front of it.
    lo, hi = world_box(meshes())
    y = lo.y - 0.30
    box_object("badge", Vector((-0.05, y - 0.01, 0.4)), Vector((0.05, y, 0.5)), material("badge", (0.9, 0.8, 0.1, 1)))


def step_toofine():
    # A slip the game can't take: the body smoothed five times over, past its vertices per part.
    sub = bpy.data.objects["body"].modifiers.new("smooth", "SUBSURF")
    sub.levels = 5
    sub.render_levels = 5


def step_big():
    # Slips the game takes: the smoothing down to four (much heavier than before), and everything twice as big.
    sub = bpy.data.objects["body"].modifiers["smooth"]
    sub.levels = 4
    sub.render_levels = 4
    for o in [o for o in bpy.context.scene.objects if o.parent is None]:
        o.matrix_world = Matrix.Scale(2.0, 4) @ o.matrix_world


def step_nouv():
    # A part without UVs: EDGEfab refuses the save, and the prop stays as it was.
    lo, hi = world_box(meshes())
    box_object("sticker", Vector((hi.x - 0.1, lo.y, hi.z)), Vector((hi.x, lo.y + 0.1, hi.z + 0.02)), material("sticker", (1, 0, 1, 1)), uvs=False)


plan = [("check", step_check, False), ("handles", step_handles, True), ("badge", step_badge, True), ("toofine", step_toofine, True), ("big", step_big, True), ("nouv", step_nouv, True)]
state = {"wait": None}


def mtime():
    return os.path.getmtime(last_file) if os.path.exists(last_file) else 0.0


def tick():
    w = state["wait"]
    if w:
        name, before, t0 = w
        if mtime() <= before and time.time() - t0 < 300:
            return 0.5
        last = None
        if mtime() > before:
            with open(last_file, encoding="utf-8") as f:
                last = json.load(f)
        log(step=name, last=last, seconds=round(time.time() - t0, 1))
        state["wait"] = None
        return 0.5
    if not plan:
        bpy.ops.wm.quit_blender()
        return None
    name, run, save = plan.pop(0)
    try:
        run()
    except Exception as e:
        log(step=name, error=str(e))
        return 0.5
    if save:
        state["wait"] = (name, mtime(), time.time())
        bpy.ops.wm.save_mainfile()
    return 0.5


bpy.app.timers.register(tick, first_interval=3.0)
