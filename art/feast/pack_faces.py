"""Pack fitted camera-space fields for the campaign. Inputs stay in the private faces study."""
import gzip
import json
import sys
from pathlib import Path
import numpy as np

maps = Path(sys.argv[1]) / "maps"
root = Path(__file__).resolve().parents[2] / "public/campaign"
target = root / "faces"
target.mkdir(exist_ok=True)
support = dict(Guard="footman", Sentry="guard", Hedda="goodwife", Tam="villager")
eyes = json.loads((maps / "lids.json").read_text())
for name, lids in eyes.items():
    file = support.get(name, name.lower())
    model = (root / "detail" / (file + ".glb")).read_bytes()
    mesh = json.loads(model[20:20 + int.from_bytes(model[12:16], "little")])
    count = mesh["accessors"][0]["count"]
    rows = np.fromfile(maps / (name + ".bin"), "<f4").reshape(-1,116)
    ids = rows[:,0].astype("<u4")
    assert np.isfinite(rows).all() and ids[-1] < count and (np.diff(ids.astype(int)) > 0).all()
    # Each signed channel spans its own range, so tiny lid motion gets
    # the same precision as broad cheek motion and normal perturbations.
    data = rows[:,1:].T.copy()
    steps = np.maximum(abs(data).max(axis=1,keepdims=True)/127, 1e-12)
    packed = np.rint(data/steps).astype("i1")
    err = (packed*steps-data).reshape(23,5,-1)[:,:3]
    print(name, len(ids), "RMS micrometres", np.sqrt(np.mean(err**2))*1e6)
    with gzip.GzipFile(str(target / (name + ".bin")), "wb", mtime=0) as out:
        out.write(np.array([1,count,len(ids),23], "<u4").tobytes())
        out.write(np.array(lids,"<f4").tobytes())
        out.write(steps.astype("<f4").tobytes())
        out.write(ids.tobytes())
        out.write(packed.tobytes())
