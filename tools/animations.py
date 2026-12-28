"""
Packs the CC0 Quaternius animation libraries into one small file the app can sample at any moment.

  python tools/animations.py <UAL1 godot .glb> <UAL2 .glb> <out folder>

Every bone turn is stored in world space, relative to the library skeleton's rest pose, so it can
be put on any person (src/lib/engine/pose.ts). 20 frames a second, 16-bit numbers.
"""
import json, os, struct, sys
import numpy as np

FPS = 20
BONES = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"] + [f"{b}_{s}" for s in "lr" for b in (
    "clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf", "foot", "ball",
    *[f"{f}_0{i}" for f in ("thumb", "index", "middle", "ring", "pinky") for i in (1, 2, 3)])]
GODOT = {"pelvis": "DEF-hips", "neck_01": "DEF-neck", "head": "DEF-head", "clavicle": "DEF-shoulder", "upperarm": "DEF-upper_arm", "lowerarm": "DEF-forearm",
         "hand": "DEF-hand", "thigh": "DEF-thigh", "calf": "DEF-shin", "foot": "DEF-foot", "ball": "DEF-toe"}
# Clips the app uses: library, clip, name in the app, loops
USE = """1 Idle_Loop idle 1|1 Walk_Loop walk 1|1 Walk_Formal_Loop walk_formal 1|1 Jog_Fwd_Loop run 1|1 Sprint_Loop sprint 1|1 Idle_Talking_Loop talk 1
1 Sitting_Enter sit_down 0|1 Sitting_Exit stand_up 0|1 Sitting_Idle_Loop sit 1|1 Sitting_Talking_Loop sit_talk 1|1 Jump_Start jump_start 0|1 Jump_Loop jump_air 1|1 Jump_Land jump_land 0
1 Death01 fall 0|1 Interact open_door 0|1 PickUp_Table pickup 0|1 Punch_Jab punch 0|1 Punch_Cross punch_cross 0|1 Hit_Chest hit 0|1 Hit_Head hit_head 0|1 Dance_Loop dance 1
1 Crouch_Idle_Loop crouch 1|1 Crouch_Fwd_Loop crouch_walk 1|1 Push_Loop push 1|1 Driving_Loop drive 1|1 Fixing_Kneeling kneel 0
2 Idle_FoldArms_Loop fold_arms 1|2 Idle_No_Loop shake_head 1|2 Yes nod 0|2 Idle_TalkingPhone_Loop phone 1|2 Idle_Rail_Call call_out 0|2 Consume drink 0|2 LayToIdle get_up 0
2 OverhandThrow throw 0|2 Walk_Carry_Loop walk_carry 1|2 Zombie_Idle_Loop zombie 1|2 Zombie_Walk_Fwd_Loop zombie_walk 1|2 Chest_Open open_chest 0|2 Hit_Knockback knockback 0"""


def godot(name):
    if name in GODOT:
        return GODOT[name]
    if name.startswith("spine"):
        return "DEF-spine.0" + name[-2:]
    parts = name.rsplit("_", 1)
    base, side = parts[0], parts[1].upper()
    if base in GODOT:
        return f"{GODOT[base]}.{side}"
    f, i = base.rsplit("_", 1)
    return f"DEF-{'' if f == 'thumb' else 'f_'}{f}.{i}.{side}"


def qmul(a, b):
    x1, y1, z1, w1 = np.moveaxis(a, -1, 0)
    x2, y2, z2, w2 = np.moveaxis(b, -1, 0)
    return np.stack([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2], -1)


def qrot(q, v):
    p = np.concatenate([v, np.zeros_like(v[..., :1])], -1)
    return qmul(qmul(q, p), q * np.array([-1, -1, -1, 1]))[..., :3]


class Lib:
    def __init__(self, path):
        b = open(path, "rb").read()
        n = struct.unpack("<I", b[12:16])[0]
        self.j = json.loads(b[20:20 + n])
        self.bin = b[28 + n:]
        self.nodes = self.j["nodes"]
        self.parent = {c: i for i, x in enumerate(self.nodes) for c in x.get("children", [])}
        self.by = {x.get("name", "").lower(): i for i, x in enumerate(self.nodes)}

    def acc(self, i):
        a = self.j["accessors"][i]
        v = self.j["bufferViews"][a["bufferView"]]
        c = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[a["type"]]
        assert a["componentType"] == 5126
        return np.frombuffer(self.bin, "<f4", a["count"] * c, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, c)

    def world(self, idx, loc):
        """World turn and place of a node from local values (dict node -> (t, r, s) over frames)."""
        chain = []
        while idx is not None:
            chain.append(idx)
            idx = self.parent.get(idx)
        q, p, s = np.array([0, 0, 0, 1.0]), np.zeros(3), np.ones(3)
        for i in reversed(chain):
            t, r, sc = loc(i)
            p = p + qrot(q, t * s)
            q = qmul(np.broadcast_to(q, np.broadcast_shapes(q.shape, r.shape)), np.broadcast_to(r, np.broadcast_shapes(q.shape, r.shape)))
            s = s * sc
        return q, p

    def rest(self, i):
        n = self.nodes[i]
        return np.array(n.get("translation", [0, 0, 0]), float), np.array(n.get("rotation", [0, 0, 0, 1]), float), np.array(n.get("scale", [1, 1, 1]), float)


def sample(times, vals, t, quat):
    i = np.clip(np.searchsorted(times, t, "right") - 1, 0, len(times) - 1)
    k = np.minimum(i + 1, len(times) - 1)
    d = times[k] - times[i]
    f = np.where(d > 0, (t - times[i]) / np.where(d > 0, d, 1), 0)[:, None]
    a, b = vals[i], vals[k]
    if quat:
        b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b)
    v = a + (b - a) * np.clip(f, 0, 1)
    return v / np.linalg.norm(v, axis=-1, keepdims=True) if quat else v


def main(p1, p2, out):
    libs = {"1": Lib(p1), "2": Lib(p2)}
    head = {"fps": FPS, "bones": BONES, "rests": {}, "clips": {}}
    data, at = [], 0
    children = {"pelvis": "spine_01", "spine_01": "spine_02", "spine_02": "spine_03", "spine_03": "neck_01", "neck_01": "head"}
    for s in "lr":
        for a, b in (("clavicle", "upperarm"), ("upperarm", "lowerarm"), ("lowerarm", "hand"), ("hand", "middle_01"), ("thigh", "calf"), ("calf", "foot"), ("foot", "ball")):
            children[f"{a}_{s}"] = f"{b}_{s}"
        for f in ("thumb", "index", "middle", "ring", "pinky"):
            children[f"{f}_01_{s}"], children[f"{f}_02_{s}"] = f"{f}_02_{s}", f"{f}_03_{s}"
    rests = {}
    for k, L in libs.items():
        idx = {b: L.by[(godot(b) if k == "1" else b).lower()] for b in BONES}
        W = {b: L.world(idx[b], L.rest) for b in BONES}
        dirs = {b: (lambda d: (d / np.linalg.norm(d)).round(5).tolist())(W[c][1] - W[b][1]) for b, c in children.items()}
        rests[k] = (idx, W)
        head["rests"][k] = {"dirs": dirs, "hip": float(W["pelvis"][1][1])}
    anims = {k: {a["name"]: a for a in L.j["animations"]} for k, L in libs.items()}
    for row in USE.replace("\n", "|").split("|"):
        k, clip, name, loop = row.split()
        L, (idx, W) = libs[k], rests[k]
        an = anims[k][clip]
        dur = max(float(L.acc(s["input"])[-1, 0]) for s in an["samplers"])
        n = max(2, round(dur * FPS) + 1)
        t = np.linspace(0, dur, n)
        ch = {(c["target"]["node"], c["target"]["path"]): an["samplers"][c["sampler"]] for c in an["channels"]}

        def loc(i):
            T, R, S = L.rest(i)
            if (i, "translation") in ch:
                s = ch[i, "translation"]
                T = sample(L.acc(s["input"])[:, 0], L.acc(s["output"]), t, False)
            if (i, "rotation") in ch:
                s = ch[i, "rotation"]
                R = sample(L.acc(s["input"])[:, 0], L.acc(s["output"]), t, True)
            return T, R, S

        q = np.empty((n, len(BONES), 4))
        for bi, b in enumerate(BONES):
            wq, wp = L.world(idx[b], loc)
            inv = W[b][0] * np.array([-1, -1, -1, 1])
            q[:, bi] = qmul(np.broadcast_to(wq, (n, 4)), np.broadcast_to(inv, (n, 4)))
            if b == "pelvis":
                hip = (np.broadcast_to(wp, (n, 3)) - W[b][1]) / W[b][1][1]
        for f in range(1, n):
            flip = (q[f] * q[f - 1]).sum(-1) < 0
            q[f][flip] *= -1
        block = np.concatenate([np.clip(hip, -2, 2) / 2, q.reshape(n, -1)], 1)
        raw = np.round(np.clip(block, -1, 1) * 32767).astype("<i2").tobytes()
        head["clips"][name] = {"rest": k, "at": at, "frames": n, "dur": round(dur, 4), "loop": loop == "1"}
        data.append(raw)
        at += len(raw)
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, "moves.bin"), "wb").write(b"".join(data))
    json.dump(head, open(os.path.join(out, "moves.json"), "w"), separators=(",", ":"))
    print(len(head["clips"]), "clips", at // 1024, "KB", {k: round(v["hip"], 3) for k, v in head["rests"].items()})


main(*sys.argv[1:4])
