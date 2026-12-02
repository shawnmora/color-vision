"""Generate CVD simulation constants and reference test vectors for color-vision.

Sources:
- Machado, Oliveira & Fernandes (2009) matrices, as published and packaged in
  colour-science (colour.blindness.CVD_MATRICES_MACHADO2010).
- Brettel, Vienot & Mollon (1997) tritan parameters, computed by DaltonLens
  (Simulator_Brettel1997, sRGB / Smith-Pokorny LMS model, white as neutral).

Usage:
  python -m venv .venv && . .venv/bin/activate
  pip install -r tools/requirements.txt
  python tools/generate_cvd_data.py            # writes data/ and test/fixtures/
  python tools/generate_cvd_data.py --check    # runs every check, writes nothing

Every check runs before anything is written. If one fails, the script exits
with status 1 and leaves the existing files untouched.
"""
import argparse
import contextlib
import io
import json
import re
import sys
from pathlib import Path

import numpy as np
from colour.blindness import CVD_MATRICES_MACHADO2010
from daltonlens import simulate

ROOT = Path(__file__).resolve().parent.parent
CONSTANTS_PATH = ROOT / "data" / "cvd-constants.json"
VECTORS_PATH = ROOT / "test" / "fixtures" / "cvd-reference-vectors.json"

TOLERANCE = 1  # max difference per 8-bit channel against the reference library
GRID = [round(0.1 * i, 1) for i in range(11)]
GRID_CHECK = [0.3, 0.6, 1.0]  # grid strengths compared with DaltonLens
OFF_GRID = [0.05, 0.53, 0.55, 0.95]  # strengths between grid points
TYPES = ["protan", "deutan", "tritan"]

COLORS = {
    "red": [255, 0, 0], "green": [0, 255, 0], "blue": [0, 0, 255],
    "yellow": [255, 255, 0], "cyan": [0, 255, 255], "magenta": [255, 0, 255],
    "white": [255, 255, 255], "black": [0, 0, 0], "mid-gray": [128, 128, 128],
    "orange": [255, 128, 0], "purple": [128, 0, 128], "brown": [139, 69, 19],
    "pink": [255, 182, 193], "leaf-green": [34, 139, 34], "sky-blue": [135, 206, 235],
    "marker-red": [220, 20, 60],
}


# ---------- constants ----------

def machado(kind):
    table = CVD_MATRICES_MACHADO2010[kind]
    return [np.asarray(table[s]).round(6).tolist() for s in GRID]


def brettel_tritan():
    sim = simulate.Simulator_Brettel1997()
    sim.dumpPrecomputedValues = True
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        sim.simulate_cvd(np.zeros((1, 1, 3), dtype=np.uint8), simulate.Deficiency.TRITAN, 1.0)
    block = buf.getvalue().split("brettel_tritan_params")[1]
    nums = [float(x) for x in re.findall(r"-?\d+\.\d+", block)]
    model = sim.color_model
    return {
        "lmsFromLinearRgb": np.asarray(model.LMS_from_linearRGB).round(6).tolist(),
        "linearRgbFromLms": np.asarray(model.linearRGB_from_LMS).round(6).tolist(),
        "lmsElementToProject": 2,
        "projectionOnPlane1": nums[0:3],
        "projectionOnPlane2": nums[3:6],
        "separationPlaneNormal": nums[6:9],
    }


# ---------- our pipeline (the one the app must match) ----------

def srgb_to_linear(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c):
    c = np.clip(np.asarray(c, dtype=np.float64), 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def to8(lin):
    return np.round(linear_to_srgb(lin) * 255).astype(int).tolist()


def machado_matrix(mats, s):
    lo = int(np.floor(s * 10 + 1e-9))
    hi = min(lo + 1, 10)
    t = s * 10 - lo
    return (1 - t) * np.asarray(mats[lo]) + t * np.asarray(mats[hi])


def tritan_full_linear(lin, p):
    lms = np.asarray(p["lmsFromLinearRgb"]) @ lin
    row = p["projectionOnPlane1"] if np.dot(lms, p["separationPlaneNormal"]) >= 0 else p["projectionOnPlane2"]
    lms = lms.copy()
    lms[2] = np.dot(row, lms)
    return np.asarray(p["linearRgbFromLms"]) @ lms


def simulate_linear(rgb8, kind, s, data):
    lin = srgb_to_linear(np.asarray(rgb8) / 255.0)
    if kind == "tritan":
        return s * tritan_full_linear(lin, data["tritan"]) + (1 - s) * lin
    return machado_matrix(data[kind], s) @ lin


def ours(rgb8, kind, s, data):
    return to8(simulate_linear(rgb8, kind, s, data))


# ---------- checks ----------

def run_checks(data):
    """Return (vectors, report, failures). Writes nothing."""
    failures, vectors = [], []
    report = {"grid_max_diff": 0, "off_grid_cases": 0, "zero_cases": 0}

    # 1. Grid strengths against the independent DaltonLens implementation.
    refs = {
        "protan": (simulate.Simulator_Machado2009(), simulate.Deficiency.PROTAN),
        "deutan": (simulate.Simulator_Machado2009(), simulate.Deficiency.DEUTAN),
        "tritan": (simulate.Simulator_Brettel1997(), simulate.Deficiency.TRITAN),
    }
    for s in GRID_CHECK:
        for name, rgb in COLORS.items():
            px = np.array([[rgb]], dtype=np.uint8)
            for kind in TYPES:
                sim, deficiency = refs[kind]
                got = ours(rgb, kind, s, data)
                ref = sim.simulate_cvd(px, deficiency, s)[0, 0].astype(int).tolist()
                diff = max(abs(a - b) for a, b in zip(got, ref))
                report["grid_max_diff"] = max(report["grid_max_diff"], diff)
                if diff > TOLERANCE:
                    failures.append(f"grid {kind} s={s} {name}: ours {got} vs DaltonLens {ref} (diff {diff})")
                vectors.append({"check": "grid", "type": kind, "strength": s, "name": name,
                                "input": rgb, "expected": got})

    # 2. Off-grid strengths. DaltonLens blends Machado matrices incorrectly between
    #    grid points, so these are checked against the interpolation identity instead:
    #    the result in linear light must equal (1 - t) * result(lo) + t * result(hi).
    for s in OFF_GRID:
        lo = np.floor(s * 10 + 1e-9) / 10
        hi = min(lo + 0.1, 1.0)
        t = (s - lo) / (hi - lo) if hi > lo else 0.0
        for name, rgb in COLORS.items():
            for kind in TYPES:
                mid = simulate_linear(rgb, kind, s, data)
                a = simulate_linear(rgb, kind, lo, data)
                b = simulate_linear(rgb, kind, hi, data)
                if not np.allclose(mid, (1 - t) * a + t * b, atol=1e-9):
                    failures.append(f"off-grid {kind} s={s} {name}: not the linear blend of {lo} and {hi}")
                got, ga, gb = to8(mid), to8(a), to8(b)
                for ch in range(3):
                    lo_v, hi_v = sorted((ga[ch], gb[ch]))
                    if not (lo_v - TOLERANCE <= got[ch] <= hi_v + TOLERANCE):
                        failures.append(f"off-grid {kind} s={s} {name} channel {ch}: {got[ch]} outside [{lo_v}, {hi_v}]")
                report["off_grid_cases"] += 1
                vectors.append({"check": "off-grid", "type": kind, "strength": s, "name": name,
                                "input": rgb, "expected": got})

    # 3. Zero strength must return the original color exactly.
    for name, rgb in COLORS.items():
        for kind in TYPES:
            got = ours(rgb, kind, 0.0, data)
            if got != rgb:
                failures.append(f"zero {kind} {name}: {got} is not the original {rgb}")
            report["zero_cases"] += 1
            vectors.append({"check": "zero", "type": kind, "strength": 0.0, "name": name,
                            "input": rgb, "expected": rgb})

    return vectors, report, failures


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="run every check and write nothing")
    args = parser.parse_args()

    data = {
        "source": {
            "protan_deutan": "Machado, Oliveira & Fernandes 2009, via colour-science CVD_MATRICES_MACHADO2010",
            "tritan": "Brettel, Vienot & Mollon 1997, parameters computed by DaltonLens Simulator_Brettel1997",
            "space": "All matrices act on linear-light sRGB (decode sRGB first, encode after, clamp to [0,1])",
        },
        "strengths": GRID,
        "protan": machado("Protanomaly"),
        "deutan": machado("Deuteranomaly"),
        "tritan": brettel_tritan(),
    }

    vectors, report, failures = run_checks(data)
    print(f"grid: max difference vs DaltonLens {report['grid_max_diff']} (tolerance {TOLERANCE})")
    print(f"off-grid cases: {report['off_grid_cases']}, zero-strength cases: {report['zero_cases']}")
    if failures:
        print(f"FAILED: {len(failures)} check(s). Nothing was written.", file=sys.stderr)
        for f in failures[:20]:
            print("  " + f, file=sys.stderr)
        sys.exit(1)
    if args.check:
        print("All checks passed. --check given, so nothing was written.")
        return

    CONSTANTS_PATH.parent.mkdir(parents=True, exist_ok=True)
    VECTORS_PATH.parent.mkdir(parents=True, exist_ok=True)
    CONSTANTS_PATH.write_text(json.dumps(data, indent=2) + "\n")
    VECTORS_PATH.write_text(json.dumps({
        "tolerance": TOLERANCE,
        "note": "8-bit sRGB in and out. Each channel may differ by at most `tolerance`, except 'zero' cases, which must match exactly.",
        "checks": {
            "grid": "matched against DaltonLens at strengths 0.3, 0.6, 1.0",
            "off-grid": "strengths 0.05, 0.53, 0.55, 0.95; verified by the interpolation identity, not DaltonLens",
            "zero": "strength 0 returns the input exactly",
        },
        "vectors": vectors,
    }, indent=1) + "\n")
    print(f"All checks passed. Wrote {len(vectors)} vectors.")


if __name__ == "__main__":
    main()
