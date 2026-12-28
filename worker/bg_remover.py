"""Lightweight offline background removal helper for LocalKit.

Uses onnxruntime + numpy + Pillow directly with u2netp.onnx (~4.7 MB) so it
stays fast and low-RAM on CPU-only machines (e.g. Celeron / small VPS) without
requiring numba/llvmlite/scipy. Falls back to rembg if installed for other models.
"""

from __future__ import annotations

import os
from pathlib import Path
from PIL import Image

_ORT_SESSIONS: dict[str, object] = {}
_REMBG_SESSIONS: dict[str, object] = {}


def _default_models_dir() -> Path:
    env_dir = os.environ.get("LOCALKIT_MODELS_DIR")
    if env_dir:
        return Path(env_dir)
    return Path(__file__).resolve().parent.parent / "models"


def _u2netp_path(models_dir: Path | None = None) -> Path:
    base = Path(models_dir) if models_dir else _default_models_dir()
    u2_home = os.environ.get("U2NET_HOME")
    candidates = [base / "u2net" / "u2netp.onnx"]
    if u2_home:
        candidates.insert(0, Path(u2_home) / "u2netp.onnx")
    for c in candidates:
        if c.is_file() and c.stat().st_size > 1_000_000:
            return c
    return candidates[0]


def _run_u2netp_ort(pil_img: Image.Image, model_path: Path) -> Image.Image:
    import numpy as np
    import onnxruntime as ort

    key = str(model_path.resolve())
    session = _ORT_SESSIONS.get(key)
    if session is None:
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = max(1, min(2, int(os.environ.get("OMP_NUM_THREADS", "2"))))
        opts.inter_op_num_threads = 1
        session = ort.InferenceSession(key, sess_options=opts, providers=["CPUExecutionProvider"])
        _ORT_SESSIONS[key] = session

    orig_w, orig_h = pil_img.size
    rgb = pil_img.convert("RGB")
    resized = rgb.resize((320, 320), Image.Resampling.BILINEAR)
    arr = np.asarray(resized, dtype=np.float32) / 255.0
    # ImageNet normalization used by U2-Net-P
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    arr = (arr - mean) / std
    inp = np.transpose(arr, (2, 0, 1))[np.newaxis, :, :, :]

    input_name = session.get_inputs()[0].name
    outputs = session.run(None, {input_name: inp})
    pred = np.squeeze(outputs[0])
    if pred.ndim == 3:
        pred = pred[0]
    p_min = float(pred.min())
    p_max = float(pred.max())
    if p_max - p_min > 1e-6:
        mask = (pred - p_min) / (p_max - p_min)
    else:
        mask = np.zeros_like(pred)
    mask_img = Image.fromarray((np.clip(mask, 0.0, 1.0) * 255.0).astype(np.uint8), mode="L")
    mask_full = mask_img.resize((orig_w, orig_h), Image.Resampling.BILINEAR)

    rgba = pil_img.convert("RGBA")
    rgba.putalpha(mask_full)
    return rgba


def remove_background(
    pil_img: Image.Image,
    model_name: str = "u2netp",
    models_dir: str | Path | None = None,
) -> Image.Image:
    """Return an RGBA copy of pil_img with its background removed offline."""
    model = (model_name or "u2netp").strip().lower()
    if model not in ("u2netp", "isnet-general-use", "u2net"):
        model = "u2netp"

    # Prefer lightweight direct ONNXRuntime for u2netp
    if model == "u2netp":
        mp = _u2netp_path(Path(models_dir) if models_dir else None)
        if mp.is_file() and mp.stat().st_size > 1_000_000:
            try:
                return _run_u2netp_ort(pil_img, mp)
            except ImportError:
                pass

    # Fallback to rembg library (also handles isnet-general-use / u2net)
    try:
        from rembg import new_session, remove
    except ImportError as exc:
        raise RuntimeError(
            "Modul Remove Background (u2netp.onnx + onnxruntime) belum siap. "
            "Jalankan: npm run setup:ai -- rembg"
        ) from exc

    base = Path(models_dir) if models_dir else _default_models_dir()
    os.environ["U2NET_HOME"] = str(base / "u2net")
    sess = _REMBG_SESSIONS.get(model)
    if sess is None:
        sess = new_session(model)
        _REMBG_SESSIONS[model] = sess
    return remove(pil_img.convert("RGBA"), session=sess)
