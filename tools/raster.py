#!/usr/bin/env python3
"""Rasteriza frames.json (lista de dibujo) a PNG con Pillow, con
supermuestreo para antialias. La geometría es la misma que el SVG.

La rasterización se reparte por fotogramas entre procesos (fork: la
lista de dibujo se hereda en memoria compartida de solo lectura y cada
trabajador recibe solo el índice). El orden lo fija el nombre de
archivo, así que la salida es idéntica a la secuencial. Si un
trabajador falla o se cuelga, se termina el pool y los fotogramas que
faltan se rasterizan en secuencial en este proceso.
"""
import argparse, json, multiprocessing, os, sys, time
from PIL import Image, ImageDraw, ImageFont

SS = 2  # supermuestreo por defecto (calidad actual)
_data = None
_outdir = None
_ss = SS
_fonts = {}


def _font(size, bold):
    key = (size, bold, _ss)
    if key not in _fonts:
        path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold \
            else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
        _fonts[key] = ImageFont.truetype(path, int(size * _ss))
    return _fonts[key]


def _col(c):
    return tuple(int(max(0, min(255, x))) for x in c)


def render_frame(i):
    """Rasteriza el fotograma i de _data a _outdir/frame-XXXX.png."""
    W, H = _data["W"], _data["H"]
    ss = _ss
    img = Image.new("RGBA", (W * ss, H * ss), (252, 240, 214, 255))
    dr = ImageDraw.Draw(img, "RGBA")
    for d in _data["frames"][i]:
        t = d["type"]
        if t == "poly":
            pts = [(x * ss, y * ss) for x, y in d["pts"]]
            dr.polygon(pts, fill=_col(d["fill"]),
                       outline=_col(d["stroke"]) if d.get("stroke") else None,
                       width=int(d.get("width", 2) * ss))
        elif t == "line":
            pts = [(x * ss, y * ss) for x, y in d["pts"]]
            w = int(d["width"] * ss)
            dr.line(pts, fill=_col(d["stroke"]), width=w, joint="curve")
            r = w / 2
            for x, y in (pts[0], pts[-1]):
                dr.ellipse([x - r, y - r, x + r, y + r], fill=_col(d["stroke"]))
        elif t == "circle":
            cx, cy = d["c"][0] * ss, d["c"][1] * ss
            r = d["r"] * ss
            dr.ellipse([cx - r, cy - r, cx + r, cy + r], fill=_col(d["fill"]),
                       outline=_col(d["stroke"]) if d.get("stroke") else None,
                       width=int(d.get("width", 4) * ss))
        elif t == "text":
            f = _font(d["size"], d.get("bold", False))
            anchor = "mm" if d.get("align") == "center" else "lm"
            # y en la lista es línea base aprox; se centra verticalmente
            dr.text((d["x"] * ss, (d["y"] - d["size"] * 0.36) * ss), d["str"],
                    font=f, fill=_col(d["fill"]), anchor=anchor)
    img = img.convert("RGB").resize((W, H), Image.LANCZOS)
    # compress_level=1: píxeles idénticos, PNG intermedio algo mayor
    # pero guardado mucho más rápido (medido en docs/benchmark-*.md).
    img.save(f"{_outdir}/frame-{i:04d}.png", compress_level=1)
    return i


def _worker(task):
    # _fail/_sleep solo existen para las pruebas de fallback; la CLI
    # nunca los activa.
    i, fail, sleep = task
    if sleep:
        time.sleep(sleep)
    if fail:
        raise RuntimeError(f"fallo inyectado en fotograma {i}")
    return render_frame(i)


def default_workers(n_frames):
    if n_frames < 8:
        return 1
    # 2 por defecto: medido más rápido que 4 en CPU compartida
    # (docs/benchmark-parallel-render.md); --workers permite subirlo
    # en máquinas con núcleos reales libres.
    return max(1, min(2, os.cpu_count() or 1, n_frames))


def render_frames(data, outdir, workers=None, ss=SS, timeout=60.0,
                  _fail_indices=frozenset(), _sleep_indices=None):
    """Rasteriza todos los fotogramas. Devuelve (hechos, modo) donde
    modo es 'secuencial', 'paralelo' o 'paralelo+fallback'."""
    global _data, _outdir, _ss, _fonts
    _data, _outdir, _ss, _fonts = data, outdir, ss, {}
    os.makedirs(outdir, exist_ok=True)
    n = len(data["frames"])
    if workers is None:
        workers = default_workers(n)
    workers = max(1, min(workers, os.cpu_count() or 1, max(1, n)))
    if workers == 1 or "fork" not in multiprocessing.get_all_start_methods():
        for i in range(n):
            render_frame(i)
        return n, "secuencial"

    sleep_map = _sleep_indices or {}
    ctx = multiprocessing.get_context("fork")
    pool = ctx.Pool(workers)
    done = set()
    try:
        pending = {
            pool.apply_async(_worker, ((i, i in _fail_indices,
                                        sleep_map.get(i, 0)),)): i
            for i in range(n)
        }
        deadline = time.monotonic() + timeout
        while pending:
            ready = [r for r in pending if r.ready()]
            if not ready:
                if time.monotonic() > deadline:
                    raise TimeoutError(
                        f"sin fotogramas completados en {timeout} s")
                time.sleep(0.01)
                continue
            for r in ready:
                i = pending.pop(r)
                r.get()  # propaga el fallo del trabajador
                done.add(i)
            deadline = time.monotonic() + timeout
        pool.close()
        pool.join()
        return n, "paralelo"
    except Exception as exc:
        pool.terminate()
        pool.join()
        missing = [i for i in range(n) if i not in done]
        print(f"aviso: rasterización paralela interrumpida ({exc}); "
              f"{len(missing)} fotogramas en secuencial", file=sys.stderr)
        for i in missing:
            render_frame(i)
        return n, "paralelo+fallback"


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("src", help="frames.json de entrada")
    p.add_argument("outdir", help="directorio de salida para los PNG")
    p.add_argument("--workers", type=int, default=None,
                   help="procesos de rasterización (defecto: 2; "
                        "1 = secuencial)")
    p.add_argument("--ss", type=int, default=SS,
                   help="supermuestreo (defecto: 2, la calidad actual)")
    p.add_argument("--timeout", type=float, default=60.0,
                   help="segundos sin completar fotogramas antes de "
                        "caer a secuencial (defecto: 60)")
    args = p.parse_args(argv)
    with open(args.src) as f:
        data = json.load(f)
    n, modo = render_frames(data, args.outdir, workers=args.workers,
                            ss=args.ss, timeout=args.timeout)
    print(f"OK {n} PNG en {args.outdir} ({modo})")


if __name__ == "__main__":
    main()
