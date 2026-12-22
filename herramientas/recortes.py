"""Fotos de la bandeja: recorta cada producto de img/fotos/ (con su plato o su vaso) y deja img/bandeja/<foto>.webp transparente.
   python herramientas/recortes.py                → recorta las que falten (hace falta: pip install rembg onnxruntime pillow)
   python herramientas/recortes.py --de <carpeta> → usa recortes PNG ya hechos en esa carpeta
Escribe recortes.js con la proporción de cada recorte (la usa bandeja.js para colocarlos). Es un programa del equipo: la web no lo usa."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

AQUI = Path(__file__).resolve().parent.parent
FOTOS, SAL = AQUI / 'img' / 'fotos', AQUI / 'img' / 'bandeja'


# Platos que el recorte automático pierde (crema sobre madera clara): centro y radios en una foto de 320 px. Se ajustan solos al borde.
PLATOS = {
    'brownie': (160, 187, 166, 118), 'crepe-almendras': (160, 172, 162, 121), 'crepe-salmon': (160, 169, 158, 117), 'gofre': (155, 190, 138, 78),
    'tostada-aceite-tomate': (160, 197, 157, 93), 'tostada-mermelada': (164, 178, 132, 94), 'tostada-tomate': (153, 206, 147, 94),
    'desayuno-mermelada': (152, 203, 150, 93), 'desayuno-miel': (148, 213, 144, 84), 'desayuno-salmorejo': (153, 210, 149, 92),
    'desayuno-jamon': (152, 206, 150, 94), 'cookie': (163, 183, 162, 118), 'tostada-jamon': (157, 185, 145, 97), 'crepe-manchego': (156, 174, 129, 89),
    'desayuno-croissant-mixto': (150, 207, 148, 83), 'yogur-muesli': (161, 130, 156, 97),
}
CUENCO = {'yogur-muesli': (162, 265, 72, 32)}                        # base del cuenco: se une con el borde
TROZOS = {'tostada-tomate': (165, 0, 320, 125), 'vitrina-tartas': (100, 138, 246, 276)}   # algo que hay que recortar aparte


def plato(rgb, p, mascara):
    """Busca, cerca de la elipse marcada, la que mejor sigue el borde del plato (donde más cambia el color de dentro a fuera)."""
    import cv2
    k = rgb.shape[0] / 320
    lab = cv2.GaussianBlur(cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB), (0, 0), 1.6).astype(np.float32)
    t = np.linspace(0, 2 * np.pi, 220, endpoint=False); alto, ancho = lab.shape[:2]

    def borde(q, d):
        cx, cy, rx, ry, g = q; x, y = (rx + d) * np.cos(t), (ry + d) * np.sin(t)
        return cx + x * np.cos(g) - y * np.sin(g), cy + x * np.sin(g) + y * np.cos(g)

    def nota(q):
        (x1, y1), (x2, y2) = borde(q, -5), borde(q, 5)
        ok = (x2 > 1) & (x2 < ancho - 2) & (y2 > 1) & (y2 < alto - 2) & (x1 > 1) & (x1 < ancho - 2)
        a, b = lab[y1[ok].astype(int), x1[ok].astype(int)], lab[y2[ok].astype(int), x2[ok].astype(int)]
        return np.minimum(np.linalg.norm(a - b, axis=1), 38).mean()

    azar = np.random.default_rng(4); q = np.array([*[v * k for v in p], 0.0]); mejor = nota(q); paso = np.array([7, 7, 7, 7, 0.03])
    for i in range(5000):
        r = q + azar.normal(size=5) * paso * (1 - i / 5200); n = nota(r)
        if abs(r[4]) < 0.09 and np.all(np.abs(r[:4] - np.array(p) * k) < 22) and n > mejor: q, mejor = r, n
    if not mascara: q[2] = min(q[2], q[0] - 1, ancho - 1 - q[0])      # si la foto corta el plato, se redondea por donde sí se ve
    m = np.zeros((alto * 4, ancho * 4), np.uint8)
    cv2.ellipse(m, (int(q[0] * 4), int(q[1] * 4)), (int((q[2] - .5) * 4), int((q[3] - .5) * 4)), float(np.degrees(q[4])), 0, 360, 255, -1)
    if mascara:
        cx, cy, rx, ry = (v * k * 4 for v in mascara); cv2.ellipse(m, (int(cx), int(cy)), (int(rx), int(ry)), 0, 0, 360, 255, -1)
        c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.fillConvexPoly(m, cv2.convexHull(np.vstack(c)), 255)
    return cv2.resize(m, (ancho, alto), interpolation=cv2.INTER_AREA)


def limpia(im):
    """Fuera las motas sueltas y el velo casi transparente que deja el recorte; se ajusta al producto."""
    import cv2
    a = np.asarray(im).copy(); alfa = a[..., 3].astype(np.float32)
    alfa = np.clip((alfa - 26) / 215, 0, 1)
    n, et, st, _ = cv2.connectedComponentsWithStats((alfa > 0.25).astype(np.uint8), connectivity=8)
    if n > 2:
        mayor = st[1:, cv2.CC_STAT_AREA].max()
        for k in range(1, n):
            if st[k, cv2.CC_STAT_AREA] < mayor * 0.012: alfa[et == k] = 0
    solido = cv2.dilate((alfa > 0.25).astype(np.uint8), np.ones((5, 5), np.uint8))
    a[..., 3] = (alfa * solido * 255).astype(np.uint8)
    ys, xs = np.where(a[..., 3] > 40)
    return Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1])


def main():
    SAL.mkdir(exist_ok=True)
    de = Path(sys.argv[sys.argv.index('--de') + 1]) if '--de' in sys.argv else None
    sesion, datos = None, {}

    def recorta(im):
        nonlocal sesion
        from rembg import new_session, remove
        sesion = sesion or new_session('isnet-general-use')
        return remove(im, session=sesion)
    for f in sorted(FOTOS.glob('*.webp')):
        s = SAL / f.name
        if not s.exists() or (de and (de / f'{f.stem}.png').exists()):
            if de:
                p = de / f'{f.stem}.png'
                if not p.exists(): continue
                r = Image.open(p).convert('RGBA')
            else:
                r = recorta(Image.open(f).convert('RGB'))
            base, foto = f.stem.split('--')[0], Image.open(f).convert('RGB')
            if base in PLATOS or base in TROZOS:
                rgb = np.asarray(foto); alfa = np.asarray(r)[..., 3].copy()
                if base == 'vitrina-tartas': alfa[:] = 0
                alfa[alfa < 150] = 0
                if base in PLATOS: alfa = np.maximum(alfa, plato(rgb, PLATOS[base], CUENCO.get(base)))
                if base in TROZOS:
                    z = [round(v * rgb.shape[0] / 320) for v in TROZOS[base]]; q = np.asarray(recorta(foto.crop(z)))[..., 3]
                    alfa[z[1]:z[3], z[0]:z[2]] = np.maximum(alfa[z[1]:z[3], z[0]:z[2]], q)
                r = Image.fromarray(np.dstack([rgb, alfa]))
            r = limpia(r); r.thumbnail((420, 420), Image.LANCZOS); r.save(s, quality=82, method=6, alpha_quality=90)
        w, h = Image.open(s).size
        datos[f.stem] = round(h / w, 3)
    (AQUI / 'recortes.js').write_text('/* Generado por herramientas/recortes.py: no editar a mano. */\nwindow.MC_RECORTES = ' + json.dumps(datos, separators=(',', ':')) + ';\n', encoding='utf-8', newline='\n')
    print(len(datos), 'recortes ·', sum(p.stat().st_size for p in SAL.glob('*.webp')) // 1024, 'KB')


if __name__ == '__main__':
    main()
