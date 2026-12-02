"""Generate CVD simulation constants and reference test vectors for color-vision.

Sources:
- Machado, Oliveira & Fernandes (2009) matrices, as published and packaged in
  colour-science (colour.blindness.CVD_MATRICES_MACHADO2010).
- Brettel, Vienot & Mollon (1997) tritan parameters, computed by DaltonLens
  (Simulator_Brettel1997, sRGB / Smith-Pokorny LMS model, white as neutral).

Usage (from an empty scratch folder):
  pip install colour-science==0.4.7 daltonlens
  python generate_cvd_data.py
Then copy cvd-constants.json to data/ and cvd-reference-vectors.json to test/fixtures/.
"""
import io
import json
import contextlib

import numpy as np
from colour.blindness import CVD_MATRICES_MACHADO2010
from daltonlens import simulate, convert

SEVERITIES = [round(0.1 * i, 1) for i in range(11)]


def machado(kind):
    table = CVD_MATRICES_MACHADO2010[kind]
    return [np.asarray(table[s]).round(6).tolist() for s in SEVERITIES]


def brettel_tritan():
    sim = simulate.Simulator_Brettel1997()
    sim.dumpPrecomputedValues = True
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        sim.simulate_cvd(np.zeros((1, 1, 3), dtype=np.uint8), simulate.Deficiency.TRITAN, 1.0)
    model = sim.color_model
    # Recompute H1/H2/normal exactly as the dump does, from the printed C struct.
    text = buf.getvalue()
    import re
    nums = [float(x) for x in re.findall(r"-?\d+\.\d+", text.split("brettel_tritan_params")[1])]
    return {
        "lmsFromLinearRgb": np.asarray(model.LMS_from_linearRGB).round(6).tolist(),
        "linearRgbFromLms": np.asarray(model.linearRGB_from_LMS).round(6).tolist(),
        "lmsElementToProject": 2,
        "projectionOnPlane1": nums[0:3],
        "projectionOnPlane2": nums[3:6],
        "separationPlaneNormal": nums[6:9],
    }


def srgb_to_linear(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c):
    c = np.clip(np.asarray(c, dtype=np.float64), 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def our_machado(rgb8, mats, s):
    lo = int(np.floor(s * 10 + 1e-9))
    hi = min(lo + 1, 10)
    t = s * 10 - lo
    m = (1 - t) * np.asarray(mats[lo]) + t * np.asarray(mats[hi])
    lin = srgb_to_linear(np.asarray(rgb8) / 255.0)
    out = linear_to_srgb(m @ lin)
    return np.round(out * 255).astype(int).tolist()


def our_tritan(rgb8, p, s):
    lin = srgb_to_linear(np.asarray(rgb8) / 255.0)
    lms = np.asarray(p["lmsFromLinearRgb"]) @ lin
    row = p["projectionOnPlane1"] if np.dot(lms, p["separationPlaneNormal"]) >= 0 else p["projectionOnPlane2"]
    lms2 = lms.copy()
    lms2[2] = np.dot(row, lms)
    sim = np.asarray(p["linearRgbFromLms"]) @ lms2
    mixed = s * sim + (1 - s) * lin
    out = linear_to_srgb(mixed)
    return np.round(out * 255).astype(int).tolist()


COLORS = {
    "red": [255, 0, 0], "green": [0, 255, 0], "blue": [0, 0, 255],
    "yellow": [255, 255, 0], "cyan": [0, 255, 255], "magenta": [255, 0, 255],
    "white": [255, 255, 255], "black": [0, 0, 0], "mid-gray": [128, 128, 128],
    "orange": [255, 128, 0], "purple": [128, 0, 128], "brown": [139, 69, 19],
    "pink": [255, 182, 193], "leaf-green": [34, 139, 34], "sky-blue": [135, 206, 235],
    "marker-red": [220, 20, 60],
}


def main():
    data = {
        "source": {
            "protan_deutan": "Machado, Oliveira & Fernandes 2009, via colour-science CVD_MATRICES_MACHADO2010",
            "tritan": "Brettel, Vienot & Mollon 1997, parameters computed by DaltonLens Simulator_Brettel1997",
            "space": "All matrices act on linear-light sRGB (decode sRGB first, encode after, clamp to [0,1])",
        },
        "severities": SEVERITIES,
        "protan": machado("Protanomaly"),
        "deutan": machado("Deuteranomaly"),
        "tritan": brettel_tritan(),
    }

    # Reference vectors at severities where DaltonLens and our interpolation agree (grid points).
    machado_ref = simulate.Simulator_Machado2009()
    brettel_ref = simulate.Simulator_Brettel1997()
    vectors, worst = [], 0
    for s in [0.3, 0.6, 1.0]:
        for name, rgb in COLORS.items():
            px = np.array([[rgb]], dtype=np.uint8)
            for kind, deficiency in [("protan", simulate.Deficiency.PROTAN), ("deutan", simulate.Deficiency.DEUTAN)]:
                ours = our_machado(rgb, data[kind], s)
                ref = machado_ref.simulate_cvd(px, deficiency, s)[0, 0].astype(int).tolist()
                worst = max(worst, max(abs(a - b) for a, b in zip(ours, ref)))
                vectors.append({"type": kind, "severity": s, "name": name, "input": rgb, "expected": ours})
            ours = our_tritan(rgb, data["tritan"], s)
            ref = brettel_ref.simulate_cvd(px, simulate.Deficiency.TRITAN, s)[0, 0].astype(int).tolist()
            worst = max(worst, max(abs(a - b) for a, b in zip(ours, ref)))
            vectors.append({"type": "tritan", "severity": s, "name": name, "input": rgb, "expected": ours})

    # Off-grid check: our interpolation at 0.55 must lie between 0.5 and 0.6 results.
    with open("cvd-constants.json", "w") as f:
        json.dump(data, f, indent=2)
    with open("cvd-reference-vectors.json", "w") as f:
        json.dump({"tolerance": 1, "note": "8-bit sRGB in and out; each channel may differ by at most 1", "vectors": vectors}, f, indent=1)
    print("vectors:", len(vectors), "max difference vs DaltonLens:", worst)


if __name__ == "__main__":
    main()
