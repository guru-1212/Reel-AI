"""
Makes the app's own voices ready to be packed into the app: python tools/voices/pack.py public/voice
(needs: pip install onnx numpy)

Downloads Supertonic 3 (Supertone Inc., OpenRAIL-M licence) at a fixed version, checks every file, and
stores the big weights as 8-bit numbers with one scale per channel. The engine turns them back into
floats when it loads them, so only the size changes much: 398 MB becomes 102 MB.
"""
import hashlib, json, os, sys, time, urllib.request
import numpy as np, onnx
from onnx import helper, numpy_helper

BASE = "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/"
MODELS = ["duration_predictor", "text_encoder", "vector_estimator", "vocoder"]
VOICES = ["M1", "M2", "M3", "M4", "M5", "F1", "F2", "F3", "F4", "F5"]
SHA256 = json.load(open(os.path.join(os.path.dirname(__file__), "sha256.json")))


def get(path, folder):
    dst = os.path.join(folder, os.path.basename(path))
    for attempt in range(5):
        if not os.path.exists(dst):
            try:
                request = urllib.request.Request(BASE + path, headers={"User-Agent": "asset-fetch/1.0"})
                with urllib.request.urlopen(request, timeout=120) as r, open(dst + ".part", "wb") as f:
                    while piece := r.read(1 << 20):
                        f.write(piece)
                os.replace(dst + ".part", dst)
            except OSError as e:
                print("again:", path, e, flush=True)
                time.sleep(5 * (attempt + 1))
                continue
        if hashlib.sha256(open(dst, "rb").read()).hexdigest() == SHA256[path]:
            return dst
        os.remove(dst)
    sys.exit(f"{path} could not be downloaded, or is not the file it should be")


def shrink(src, dst):
    model = onnx.load(src)
    g = model.graph
    second = {n.input[1] for n in g.node if n.op_type == "MatMul"}
    unpack, kept = [], []
    for t in g.initializer:
        a = numpy_helper.to_array(t)
        if a.dtype != np.float32 or a.size < 4096 or a.ndim < 2:
            kept.append(t)
            continue
        axis = a.ndim - 1 if t.name in second else 0
        scale = np.maximum(np.abs(a).max(axis=tuple(i for i in range(a.ndim) if i != axis)), 1e-9) / 127
        shape = [1] * a.ndim
        shape[axis] = -1
        q = np.clip(np.round(a / scale.reshape(shape)), -127, 127).astype(np.int8)
        kept += [numpy_helper.from_array(q, t.name + "_q"), numpy_helper.from_array(scale.astype(np.float32), t.name + "_s"), numpy_helper.from_array(np.zeros(scale.shape, np.int8), t.name + "_z")]
        unpack.append(helper.make_node("DequantizeLinear", [t.name + x for x in ("_q", "_s", "_z")], [t.name], axis=axis))
    nodes = unpack + list(g.node)
    del g.node[:]
    g.node.extend(nodes)
    del g.initializer[:]
    g.initializer.extend(kept)
    onnx.save(model, dst)
    print(f"{os.path.basename(dst)}: {os.path.getsize(src) / 1e6:.0f} -> {os.path.getsize(dst) / 1e6:.0f} MB", flush=True)


def main(out, cache):
    os.makedirs(out, exist_ok=True)
    os.makedirs(cache, exist_ok=True)
    for m in MODELS:
        shrink(get(f"onnx/{m}.onnx", cache), os.path.join(out, f"{m}.onnx"))
    # All voices in one file: 50x256 numbers for the sound, then 8x16 for the timing, for each voice.
    parts = []
    for v in VOICES:
        j = json.load(open(get(f"voice_styles/{v}.json", cache)))
        assert j["style_ttl"]["dims"] == [1, 50, 256] and j["style_dp"]["dims"] == [1, 8, 16]
        parts += [np.array(j[k]["data"], "<f4").ravel() for k in ("style_ttl", "style_dp")]
    np.concatenate(parts).tofile(os.path.join(out, "voices.bin"))
    for path, name in (("onnx/unicode_indexer.json", "letters.json"), ("LICENSE", "LICENSE.txt")):
        with open(get(path, cache), "rb") as a, open(os.path.join(out, name), "wb") as b:
            b.write(a.read())


main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.expanduser("~"), ".cache", "reelstory-voices"))
