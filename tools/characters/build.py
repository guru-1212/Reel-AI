"""
Builds the app's people (public/models/people/*.glb) from CC0 MakeHuman parts.

  BLENDER_USER_RESOURCES=<folder with the MPFB add-on and its asset packs> \
  python tools/characters/build.py <out folder> [name ...]

Needs Python 3.13 with `bpy` (Blender as a module), numpy and pillow. See ASSET_LICENSES.md.
Each file has one skeleton (Unreal-style bone names), a body with 17 face shapes, clothes, eyes,
teeth, brows, lashes and a few hairstyles as separate meshes ("hair:<name>").
"""
import glob, json, os, sys
import bpy  # must come first: it makes addon_utils importable
import addon_utils
import numpy as np

addon_utils.enable("bl_ext.user_default.mpfb", default_set=True)
from bl_ext.user_default.mpfb.services import ExportService, FaceService, HumanService, LocationService, ObjectService, TargetService  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = LocationService.get_user_data()

# Face shapes the app uses, mixed from ARKit units and mouth shapes.
SHAPES = {
    "blink": {"eyeBlinkLeft": 1, "eyeBlinkRight": 1},
    "aa": {"viseme_aa": 1}, "E": {"viseme_E": 1}, "I": {"viseme_I": 1}, "O": {"viseme_O": 1}, "U": {"viseme_U": 1},
    "PP": {"viseme_PP": 1}, "FF": {"viseme_FF": 1}, "SS": {"viseme_SS": 0.6, "viseme_DD": 0.4},
    "happy": {"mouthSmileLeft": 0.75, "mouthSmileRight": 0.75, "cheekSquintLeft": 0.5, "cheekSquintRight": 0.5, "eyeSquintLeft": 0.25, "eyeSquintRight": 0.25, "browOuterUpLeft": 0.15, "browOuterUpRight": 0.15},
    "sad": {"mouthFrownLeft": 0.75, "mouthFrownRight": 0.75, "browInnerUp": 0.9, "mouthShrugLower": 0.3, "eyeBlinkLeft": 0.15, "eyeBlinkRight": 0.15},
    "angry": {"browDownLeft": 1, "browDownRight": 1, "noseSneerLeft": 0.5, "noseSneerRight": 0.5, "mouthPressLeft": 0.5, "mouthPressRight": 0.5, "eyeSquintLeft": 0.4, "eyeSquintRight": 0.4, "mouthFrownLeft": 0.3, "mouthFrownRight": 0.3},
    "scared": {"eyeWideLeft": 1, "eyeWideRight": 1, "browInnerUp": 1, "browOuterUpLeft": 0.3, "browOuterUpRight": 0.3, "mouthStretchLeft": 0.6, "mouthStretchRight": 0.6, "jawOpen": 0.18},
    "surprised": {"eyeWideLeft": 0.9, "eyeWideRight": 0.9, "browInnerUp": 0.8, "browOuterUpLeft": 0.9, "browOuterUpRight": 0.9, "jawOpen": 0.4, "mouthFunnel": 0.25},
    "confused": {"browDownLeft": 0.8, "browOuterUpRight": 0.9, "browInnerUp": 0.3, "mouthLeft": 0.35, "mouthPucker": 0.2, "eyeSquintLeft": 0.4},
    "crying": {"browInnerUp": 1, "eyeSquintLeft": 0.8, "eyeSquintRight": 0.8, "eyeBlinkLeft": 0.45, "eyeBlinkRight": 0.45, "mouthFrownLeft": 0.9, "mouthFrownRight": 0.9, "mouthStretchLeft": 0.5, "mouthStretchRight": 0.5, "jawOpen": 0.15},
    "laughing": {"mouthSmileLeft": 1, "mouthSmileRight": 1, "jawOpen": 0.4, "cheekSquintLeft": 0.9, "cheekSquintRight": 0.9, "eyeSquintLeft": 0.7, "eyeSquintRight": 0.7, "eyeBlinkLeft": 0.25, "eyeBlinkRight": 0.25},
}


def asset(kind, name, ext):
    hits = glob.glob(f"{DATA}/{kind}/{name}/*{ext}") or glob.glob(f"{DATA}/{kind}/**/{name}{ext}", recursive=True)
    if not hits:
        raise SystemExit(f"missing {kind}/{name}{ext}")
    return hits[0]


def mhmat_texture(path, key="diffuseTexture"):
    for line in open(path, encoding="utf8", errors="ignore"):
        p = line.split()
        if len(p) >= 2 and p[0] == key:
            f = os.path.join(os.path.dirname(path), " ".join(p[1:]))
            return f if os.path.exists(f) else None
    return None


def coords(key):
    a = np.empty(len(key.data) * 3, np.float32)
    key.data.foreach_get("co", a)
    return a


def mix_shapes(obj):
    """Replace the single face units by the app's 17 shapes."""
    sk = obj.data.shape_keys
    if not sk:
        return
    base = coords(sk.key_blocks[0])
    have = {TargetService.decode_shapekey_name(k.name).split("/")[-1].replace(".target", "").lstrip("!"): coords(k) - base for k in sk.key_blocks[1:]}
    obj.shape_key_clear()
    made = {}
    for name, parts in SHAPES.items():
        d = sum((w * have[p] for p, w in parts.items() if p in have), np.zeros_like(base))
        made[name] = d
    if max(np.abs(d).max() for d in made.values()) < 1e-5:
        return
    obj.shape_key_add(name="Basis")
    for name, d in made.items():
        k = obj.shape_key_add(name=name)
        k.data.foreach_set("co", base + d)
        k.value = 0  # new shapes start fully on in Blender 5


def paint(obj, name, texture, size, tint=(1, 1, 1), alpha=False, grey=False, rough=0.7, normal=None):
    """One simple material with a phone-sized texture."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0
    if texture:
        from PIL import Image
        im = Image.open(texture).convert("RGBA")
        im.thumbnail((size, size), Image.LANCZOS)
        a = np.asarray(im).astype(np.float32)
        if grey:  # hair: keep only the strands' light and dark, the app adds the colour
            lum = a[..., :3].mean(-1)
            seen = a[..., 3] > 30
            top = np.percentile(lum[seen], 92) if seen.any() else 255
            lum = np.clip(lum / max(top, 1), 0, 1) ** 0.8 * 235 + 20
            if seen.any():
                lum[~seen] = np.median(lum[seen])  # see-through parts are black in the picture: soft edges would show it
            a[..., :3] = np.clip(lum, 0, 255)[..., None]
        a[..., :3] *= np.array(tint, np.float32)
        out = os.path.join(TMP, f"{name}.{'png' if alpha else 'jpg'}")
        im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")
        im.save(out) if alpha else im.convert("RGB").save(out, quality=88)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(out)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha:
            nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            mat.surface_render_method = "DITHERED"
    if normal:
        from PIL import Image
        im = Image.open(normal).convert("RGB")
        im.thumbnail((size, size), Image.LANCZOS)
        out = os.path.join(TMP, f"{name}_n.jpg")
        im.save(out, quality=88)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(out)
        tex.image.colorspace_settings.name = "Non-Color"
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    mat.use_backface_culling = not alpha
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def two_piece(obj, item):
    """T-shirt and trousers in one mesh: a plain shirt the app can recolour (no logo), and the trousers."""
    from PIL import Image
    folder = os.path.join(DATA, "clothes", item)
    ao = Image.open(os.path.join(folder, f"{item}_ao.png")).convert("L").resize((1024, 1024), Image.LANCZOS)
    a = np.asarray(ao).astype(np.float32) / 255
    a[int(0.95 * 1024):, int(0.8 * 1024):] = 1  # the web address printed in the corner
    rng = np.random.default_rng(7)
    weave = 1 + 0.035 * rng.standard_normal((1024, 1024)) + 0.02 * np.sin(np.arange(1024) * 1.6)[None, :]
    lum = np.clip((0.45 + 0.55 * a) * weave, 0, 1) * 235
    shirt = os.path.join(TMP, f"{item}_shirt.png")
    Image.fromarray(np.repeat(lum[..., None], 3, -1).astype(np.uint8), "RGB").save(shirt)
    paint(obj, "top", shirt, 512, rough=0.9)
    m_top = obj.data.materials[0]
    paint(obj, "bottom", spread(os.path.join(folder, f"{item}_diffuse.png"), os.path.join(TMP, f"{item}_spread.png")), 1024, rough=0.85)
    m_bottom = obj.data.materials[0]
    obj.data.materials.clear()
    obj.data.materials.append(m_top)
    obj.data.materials.append(m_bottom)
    # The shirt and the trousers aren't joined: colour whole pieces, by where most of the piece is in the picture.
    me = obj.data
    group = np.arange(len(me.vertices))

    def root(i):
        while group[i] != i:
            group[i] = group[group[i]]
            i = group[i]
        return i

    for e in me.edges:
        group[root(e.vertices[0])] = root(e.vertices[1])
    uv = me.uv_layers.active.data
    votes = {}
    for f in me.polygons:
        y = 1 - sum(uv[i].uv[1] for i in f.loop_indices) / len(f.loop_indices)
        votes.setdefault(root(f.vertices[0]), []).append(y < 0.405)
    for f in me.polygons:
        v = votes[root(f.vertices[0])]
        f.material_index = 0 if sum(v) / len(v) > 0.4 else 1


def spread(path, out):
    """Fill the flat background of a clothes picture with the nearest cloth, so seams don't show it."""
    from PIL import Image, ImageDraw
    im = Image.open(path).convert("RGB").resize((1024, 1024), Image.LANCZOS)
    a = np.asarray(im).astype(np.int16)
    # Only what is joined to the picture's corners is background: cloth may have the same colour inside.
    mark = im.copy()
    for corner in ((0, 0), (1023, 0), (0, 1023), (1023, 1023)):
        ImageDraw.floodfill(mark, corner, (255, 0, 255), thresh=24)
    empty = (np.asarray(mark) == (255, 0, 255)).all(-1)
    for _ in range(3):  # cloth edges are mixed with the background: take them out too
        empty |= np.roll(empty, 1, 0) | np.roll(empty, -1, 0) | np.roll(empty, 1, 1) | np.roll(empty, -1, 1)
    for _ in range(40):
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            src, was = np.roll(a, step, axis), np.roll(empty, step, axis)
            take = empty & ~was
            a[take] = src[take]
            empty &= ~take
    Image.fromarray(a.astype(np.uint8), "RGB").save(out)
    return out


def recolour(path, out, colour):
    """A bright pink suit becomes a plain one: only the strongly coloured cloth changes."""
    from PIL import Image
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    pink = (np.minimum(a[..., 0], a[..., 2]) - a[..., 1]) > 45
    a[pink] = a[pink].mean(-1, keepdims=True) / 140 * 255 * np.array(colour, np.float32)
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGB").save(out)
    return out


TWO_PIECE = ("male_casualsuit02", "male_casualsuit04", "male_casualsuit06", "female_casualsuit01", "female_casualsuit02", "female_sportsuit01")


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def build(name, r, out):
    bpy.ops.wm.read_homefile(use_empty=True)
    addon_utils.enable("bl_ext.user_default.mpfb", default_set=True)
    macro = {"gender": r["gender"], "age": r["age"], "muscle": r["muscle"], "weight": r["weight"], "proportions": 0.6, "height": r["height"], "cupsize": 0.45, "firmness": 0.6,
             "race": dict(zip(("asian", "caucasian", "african"), r["race"]))}
    body = HumanService.create_human(macro_detail_dict=macro)
    TargetService.bake_targets(body)
    HumanService.add_builtin_rig(body, "game_engine")
    parts = {}

    def wear(kind, item, tag):
        o = HumanService.add_mhclo_asset(asset(kind, item, ".mhclo"), body, asset_type=kind, subdiv_levels=0, material_type="MAKESKIN")
        parts[tag] = (o, kind, item)
        return o

    wear("eyes", "low-poly", "eyes")
    wear("teeth", "teeth_base", "teeth")
    wear("tongue", "tongue01", "tongue")
    wear("eyebrows", r["eyebrows"], "brows")
    wear("eyelashes", "eyelashes02", "lashes")
    for c in r["clothes"]:
        wear("clothes", c, f"wear:{c}")
    for h in r["hair"]:
        wear("hair", h, f"hair:{h}")
    if r.get("beard"):
        wear("clothes", r["beard"], "beard")
    wear("clothes", "kwnet_at_optical_glasses", "glasses")

    FaceService.load_targets(body, load_microsoft_visemes=False, load_meta_visemes=True, load_arkit_faceunits=True)
    FaceService.interpolate_targets(body)
    ExportService.bake_modifiers_remove_helpers(body, bake_masks=True, bake_subdiv=False, remove_helpers=True)

    mix_shapes(body)
    skin = asset("skins", r["skin"], ".mhmat")
    paint(body, "skin", mhmat_texture(skin), 1024, r["tint"], rough=0.55)
    body.name = "body"
    for tag, (o, kind, item) in parts.items():
        for m in [m for m in o.modifiers if m.type != "ARMATURE"]:
            o.modifiers.remove(m)
        if tag in ("eyes", "teeth", "tongue", "brows", "lashes", "beard"):
            mix_shapes(o)
        elif o.data.shape_keys:
            o.shape_key_clear()
        mats = glob.glob(f"{DATA}/{kind}/{item}/*.mhmat")
        tex = mhmat_texture(mats[0]) if mats else None
        nrm = mhmat_texture(mats[0], "normalmapTexture") if mats else None
        if tag == "eyes":
            paint(o, "eyes", mhmat_texture(f"{DATA}/eyes/materials/brown.mhmat"), 512, alpha=False, rough=0.12)
        elif tag.startswith("hair:"):
            paint(o, tag, tex, 1024, alpha=True, grey=True, rough=0.62)
        elif tag in ("brows", "lashes", "beard"):
            paint(o, tag, tex, 256 if tag != "beard" else 512, alpha=True, grey=tag != "lashes", rough=0.8)
        elif item in TWO_PIECE:
            two_piece(o, item)
        elif tag.startswith("wear:"):
            if item in r.get("recolour", {}):
                tex = recolour(tex, os.path.join(TMP, f"{item}_plain.png"), r["recolour"][item])
            paint(o, tag, tex, 1024, alpha=False, rough=0.85, normal=nrm)
        else:
            paint(o, tag, tex, 512, alpha=tag == "glasses", rough=0.4)
        o.name = tag

    rig = body.parent
    rig.name = "rig"
    for o in bpy.data.objects:
        o.select_set(True)
    path = os.path.join(out, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=False, export_animations=False, export_morph=True, export_morph_normal=False, export_skins=True,
                              export_def_bones=False, export_image_format="AUTO", export_yup=True, export_try_sparse_sk=True, export_influence_nb=4, export_all_influences=False)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    print("BUILT", name, f"{os.path.getsize(path) / 1e6:.1f} MB", f"height {max(v.co.z for v in body.data.vertices):.2f} m",
          {o.name: tris(o) for o in meshes}, "shapes", len(body.data.shape_keys.key_blocks) - 1, flush=True)


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    TMP = os.path.join(out, "_tmp", str(os.getpid()))
    os.makedirs(TMP, exist_ok=True)
    recipes = json.load(open(os.path.join(HERE, "recipes.json"), encoding="utf8"))
    for n in sys.argv[2:] or recipes:
        build(n, recipes[n], out)
