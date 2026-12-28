"""
Downloads furniture and surfaces from Poly Haven (CC0) and makes them phone-sized.

  python tools/places/fetch.py <download folder> <public folder> textures|<model group number>

Models: at most MAX_TRIS triangles and 512 px pictures, one .glb each, standing on the floor and
centred. Surfaces: 1024 px colour and 512 px normal .jpg. Needs `bpy`, numpy and pillow.
"""
import concurrent.futures as cf, json, os, sys, urllib.request

MODELS = """SchoolChair_01 SchoolDesk_01 ArmChair_01 Sofa_01 GothicBed_01 GothicCabinet_01 WoodenTable_01 painted_wooden_chair_02
modern_ceiling_lamp_01 hanging_industrial_lamp industrial_wall_lamp wooden_bookshelf_worn metal_office_desk wall_clock potted_plant_04 fancy_picture_frame_01
painted_wooden_bench street_lamp_02 covered_car vintage_day_bed wooden_picnic_table cardboard_box_01 modern_wooden_cabinet side_table_01
desk_lamp_arm_01 modern_coffee_table_01 television_02 rock_moss_set_01 planter_box_01 wheelchair_01 vintage_telephone_wall_clock wooden_lantern_01""".split()
TEXTURES = """decrepit_wallpaper old_wood_floor white_plaster_02 laminate_floor_02 long_white_tiles floor_tiles_06 red_brick_03 asphalt_02 concrete_tiles_02
leafy_grass forest_leaves_02 mud_forest rubber_tiles clay_plaster yellow_plaster beige_wall_001 dark_wooden_planks bark_brown_02 clay_roof_tiles_02 concrete_floor_02 blue_plaster_weathered""".split()
MAX_TRIS = 3500
UA = {"User-Agent": "asset-fetch/1.0"}


def get(url, path=None):
    if path and os.path.exists(path):
        return path
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        b = r.read()
    if not path:
        return b
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "wb").write(b)
    return path


def files(i):
    return json.loads(get(f"https://api.polyhaven.com/files/{i}"))


def texture(i, dl, out):
    from PIL import Image
    f = files(i)
    for key, name, size in (("Diffuse", "", 1024), ("nor_gl", "_n", 512)):
        u = f[key]["1k"]["jpg"]["url"]
        p = get(u, os.path.join(dl, "tex", f"{i}{name}.jpg"))
        im = Image.open(p).convert("RGB")
        im.thumbnail((size, size), Image.LANCZOS)
        im.save(os.path.join(out, "surfaces", f"{i}{name}.jpg"), quality=80)
    return i


def model(i, dl, out):
    import bpy
    from mathutils import Vector
    g = files(i)["gltf"]["1k"]["gltf"]
    d = os.path.join(dl, "models", i)
    main = get(g["url"], os.path.join(d, os.path.basename(g["url"])))
    with cf.ThreadPoolExecutor(6) as ex:
        list(ex.map(lambda kv: get(kv[1]["url"], os.path.join(d, kv[0])), g["include"].items()))
    bpy.ops.wm.read_homefile(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=main)
    ms = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in ms:
        o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > MAX_TRIS:
        m = o.modifiers.new("d", "DECIMATE")
        m.ratio = MAX_TRIS / n
        bpy.ops.object.modifier_apply(modifier="d")
    vs = [v.co for v in o.data.vertices]
    lo = Vector(min(v[k] for v in vs) for k in range(3))
    hi = Vector(max(v[k] for v in vs) for k in range(3))
    off = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    for v in o.data.vertices:
        v.co -= off
    for im in bpy.data.images:
        if im.size[0] > 512:
            im.scale(512, max(1, int(im.size[1] * 512 / im.size[0])))
    for x in list(bpy.data.objects):
        if x is not o:
            bpy.data.objects.remove(x)
    o.name = i
    path = os.path.join(out, "models", "props", f"{i}.glb")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_animations=False, export_image_format="JPEG", export_image_quality=80)
    s = hi - lo
    print("PROP", i, n, "->", sum(len(p.vertices) - 2 for p in o.data.polygons), f"{os.path.getsize(path) // 1024} KB", f"w{s.x:.2f} d{s.y:.2f} h{s.z:.2f}", flush=True)


if __name__ == "__main__":
    dl, out, what = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]), sys.argv[3]
    if what == "textures":
        os.makedirs(os.path.join(out, "surfaces"), exist_ok=True)
        with cf.ThreadPoolExecutor(6) as ex:
            for t, r in [(t, ex.submit(texture, t, dl, out)) for t in TEXTURES]:
                try:
                    r.result()
                except Exception as e:
                    print("FAILED", t, repr(e)[:120])
        print("surfaces", len(os.listdir(os.path.join(out, "surfaces"))))
    else:
        for i in MODELS[int(what)::3]:
            try:
                model(i, dl, out)
            except Exception as e:
                print("FAILED", i, repr(e)[:200], flush=True)
