/* MentaCanela · la bandeja. Una bandeja de haya en perspectiva con los productos exactos del pedido: cada foto va recortada
   (img/bandeja/<foto>.webp, hechas con herramientas/recortes.py), a su tamaño aproximado, apoyada en su sitio y con su sombra.
   La usan la portada, «Mi pedido», la barra de abajo (en pequeño) y la confirmación, donde llega a la mesa.
   Es un dibujo del pedido: la lista accesible está siempre en texto. Sin colocar nada a mano: se reparten solos sin pisarse. */
window.MCBandeja = (() => {
  'use strict';
  const R = window.MC_RECORTES || {};               // foto → alto / ancho del recorte
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  /* medidas sobre img/bandeja-madera.webp, en anchos de bandeja: esquinas del fondo por dentro y alto de la imagen */
  const ALTO = 0.483, ARRIBA = { y: 0.055, x0: 0.108, x1: 0.878 }, ABAJO = { y: 0.402, x0: 0.062, x1: 0.946 };
  const APLASTA = 0.62;                              // un círculo visto desde esta altura mide el 62 % de alto

  /* tamaño real aproximado: 'w' = ancho del recorte y 'h' = alto (en anchos de bandeja) */
  const TAMANOS = [
    [/^te-tetera/, 'w', 0.42], [/^(cafe-vienes|chocolate-nata)/, 'w', 0.25], [/^chocolate-bolleria/, 'w', 0.4], [/^(cafe|capuchino|colacao|chocolate)/, 'w', 0.265],
    [/^desayuno-/, 'w', 0.47], [/^(tabla-quesos|nachos|jamon|mejillones|humus)/, 'w', 0.43], [/^vitrina/, 'w', 0.4],
    [/^(tostada|croissant|bikini|crepe)/, 'w', 0.37], [/^(vino|gin-tonic)/, 'h', 0.42], [/^(whisky|vodka|vermut)/, 'h', 0.23],
    [/^(cerveza-copa|sidra|kombucha|refresco|tinto|ron|cerveza|agua|zumo-envase)/, 'h', 0.4], [/^(zumo|vitamina|batido|merengada|horchata|sorbete)/, 'h', 0.35],
    [/^cookie/, 'w', 0.33], [/^yogur/, 'w', 0.24], [/./, 'w', 0.32],
  ];
  const CALIENTES = /^(cafe|capuchino|colacao|chocolate|te-|desayuno)/;
  function medida(foto) {
    const a = R[foto] || 1, [, eje, v] = TAMANOS.find(([re]) => re.test(foto));
    let w = eje === 'w' ? v : v / a; const h = w * a;
    if (eje === 'h' && w > 0.4) w = 0.4;
    // lo que ocupa en la madera: un plato, casi todo su ancho; un vaso, solo su base
    return { w, a, h, r: eje === 'w' ? w * 0.46 : Math.max(0.055, Math.min(w * 0.42, 0.1)), alto: eje === 'h' || a > 1.15 };
  }
  const azar = (t) => { let h = 7; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) | 0; return ((h >>> 0) % 997) / 997; };

  /** Reparte los productos: círculos que se empujan hasta no pisarse, lo alto hacia el fondo y lo plano delante. */
  function reparte(cosas) {
    const hondo = (ABAJO.y - ARRIBA.y) / APLASTA;    // fondo de la bandeja «visto desde arriba»
    const area = cosas.reduce((s, c) => s + Math.PI * c.m.r * c.m.r, 0);
    const k = Math.min(1, Math.sqrt(0.335 / Math.max(area, 0.01)));   // si no cabe, todo un poco más pequeño
    cosas.forEach((c, i) => {
      c.k = k;
      if (c.x == null) { // sitio libre más ancho de una rejilla: lo nuevo no mueve lo que ya estaba más de lo justo
        let mejor = -1e9;
        for (let gx = 0.14; gx <= 0.87; gx += 0.073) for (let gz = 0.06; gz <= hondo - 0.05; gz += 0.07) {
          let libre = Math.min(gx - 0.08, 0.93 - gx, 0.22);
          for (const o of cosas) if (o !== c && o.x != null) libre = Math.min(libre, Math.hypot(o.x - gx, o.z - gz) - o.m.r * k);
          const p = libre - Math.abs(gz - hondo * (c.m.alto ? 0.25 : 0.66)) * 0.35 - Math.abs(gx - 0.5) * 0.06 + azar(c.k0 + gx + gz) * 0.012;
          if (p > mejor) { mejor = p; c.x = gx; c.z = gz; }
        }
      }
    });
    if (cosas.length === 1) { cosas[0].x = 0.5; cosas[0].z = hondo * 0.55; }
    for (let v = 0; v < 160; v++) {
      for (let i = 0; i < cosas.length; i++) {
        const a = cosas[i];
        for (let j = i + 1; j < cosas.length; j++) {
          const b = cosas[j]; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz) || 0.001, min = (a.m.r + b.m.r) * k * 1.04;
          if (d < min) { const q = (min - d) / d * 0.5; dx *= q; dz *= q; a.x -= dx; a.z -= dz; b.x += dx; b.z += dz; }
        }
        a.x += (0.5 - a.x) * 0.004; a.z += (hondo * (a.m.alto ? 0.3 : 0.62) - a.z) * 0.012;
        const r = a.m.r * k;
        a.z = Math.max(r * 0.75, Math.min(hondo - r * 1.02, a.z));
        const f = a.z / hondo, x0 = ARRIBA.x0 + (ABAJO.x0 - ARRIBA.x0) * f + r, x1 = ARRIBA.x1 + (ABAJO.x1 - ARRIBA.x1) * f - r;
        a.x = Math.max(x0, Math.min(x1, a.x));
      }
    }
    return hondo;
  }

  /** crea(caja, { max, cabeza, boton, sinMadera }) → { pon(lineas, { retardo }), elementos }. Cada línea: { k, foto, cant, id, nombre, precio }. */
  function crea(caja, op = {}) {
    const max = op.max || 9, cabeza = op.cabeza == null ? 0.2 : op.cabeza, total = ALTO + cabeza;
    caja.classList.add('bdj'); caja.style.aspectRatio = `1 / ${total.toFixed(4)}`;
    let madera = caja.querySelector('.bdj-madera');
    if (!madera) { madera = new Image(1200, 580); madera.src = 'img/bandeja-madera.webp'; madera.alt = ''; madera.className = 'bdj-madera'; madera.decoding = 'async'; caja.append(madera); }
    const vivas = new Map();

    function pinta(c, nuevo, retardo) {
      const f = c.z / c.hondo, y = ARRIBA.y + (ABAJO.y - ARRIBA.y) * f, s = c.k * (0.9 + 0.1 * f), w = c.m.w * s, r = c.m.r * s;
      const el = c.el;
      el.style.width = `${(w * 100).toFixed(2)}%`;
      el.style.left = `${((c.x - w / 2) * 100).toFixed(2)}%`;
      el.style.top = `${((cabeza + y + r * APLASTA - w * c.m.a) / total * 100).toFixed(2)}%`;
      el.style.zIndex = String(10 + Math.round(y * 1000));
      el.style.setProperty('--z', (f - 0.5).toFixed(2));
      el.style.setProperty('--sw', `${(r * 2.16 / w * 100).toFixed(1)}%`);
      if (nuevo && !quieto.matches) { if (op.quieta) humo(c, 900); else cae(c, retardo); }
    }
    /* cae con peso: acelera, toca, da un bote mínimo y la bandeja lo nota */
    function cae(c, retardo) {
      const im = c.el.querySelector('img'), so = c.el.querySelector('.bdj-sombra'), o = { duration: 560, delay: retardo, fill: 'backwards' };
      if (!im.animate) return;
      im.animate([
        { transform: 'translateY(-150%) rotate(-3deg)', opacity: 0, easing: 'cubic-bezier(.5,0,.85,.55)' }, { opacity: 1, offset: 0.2 },
        { transform: 'translateY(0) scale(1.03,.96)', opacity: 1, offset: 0.62, easing: 'ease-out' },
        { transform: 'translateY(-5%) scale(1)', offset: 0.78, easing: 'ease-in' }, { transform: 'none', opacity: 1 },
      ], o);
      so.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(1.5)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.62 }, { opacity: 1, transform: 'translate(-50%,-50%)' }], o);
      caja.animate([{ transform: 'none' }, { transform: 'translateY(.7%)', offset: 0.35 }, { transform: 'none' }], { duration: 260, delay: retardo + 330, easing: 'ease-out' });
      humo(c, retardo);
    }
    /* un hilo de vapor sobre lo caliente, unos segundos */
    function humo(c, retardo) { if (CALIENTES.test(c.foto) && !op.mini) { c.el.classList.add('humea'); setTimeout(() => c.el.classList.remove('humea'), retardo + 9000); } }
    function nace(c) {
      const el = document.createElement(op.boton ? 'button' : 'span'); el.className = 'bdj-cosa';
      if (op.boton) { el.type = 'button'; el.dataset.abre = c.id; el.setAttribute('aria-label', `${c.nombre}, ${c.precio}. Ver`); }
      const so = document.createElement('i'); so.className = 'bdj-sombra';
      const im = new Image(); im.alt = ''; im.decoding = 'async'; im.draggable = false;
      if (R[c.foto]) { im.src = `img/bandeja/${encodeURIComponent(c.foto)}.webp`; im.width = 360; im.height = Math.round(360 * c.m.a); }
      else { im.src = `img/fotos/${encodeURIComponent(c.foto)}.webp`; im.width = im.height = 360; el.classList.add('redonda'); }   // producto nuevo del panel, aún sin recortar
      const va = document.createElement('i'); va.className = 'bdj-vapor'; va.append(document.createElement('i'), document.createElement('i'));
      el.append(so, im, va);
      if (op.boton) { const n = document.createElement('span'); n.className = 'bdj-nombre'; n.textContent = c.nombre; const b = document.createElement('b'); b.textContent = c.precio; n.append(b); el.append(n); }
      caja.append(el); return el;
    }
    function pon(lineas, { retardo = 0, paso = 90 } = {}) {
      // cada unidad es una cosa en la bandeja mientras quepan; si hay muchas, una por línea y «×3»
      const n = lineas.reduce((s, l) => s + Math.min(3, l.cant), 0), sueltas = n <= max, quiero = [];
      for (const l of lineas) {
        const u = sueltas ? Math.min(3, l.cant) : 1;
        for (let i = 0; i < u && quiero.length < max; i++) quiero.push({ k0: `${l.k}#${i}`, l, cuantas: i === u - 1 && l.cant > u ? l.cant : 0 });
      }
      const claves = new Set(quiero.map((q) => q.k0));
      for (const [k, c] of vivas) if (!claves.has(k)) {
        vivas.delete(k);
        if (quieto.matches || !c.el.animate) c.el.remove();
        else c.el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-34%)' }], { duration: 240, easing: 'ease-in', fill: 'forwards' }).finished.then(() => c.el.remove(), () => c.el.remove());
      }
      const nuevas = [];
      for (const q of quiero) {
        let c = vivas.get(q.k0);
        if (!c) { c = { k0: q.k0, foto: q.l.foto, id: q.l.id, nombre: q.l.nombre, precio: q.l.precio, m: medida(q.l.foto), x: null, z: null }; vivas.set(q.k0, c); c.el = nace(c); nuevas.push(c); }
        let b = c.el.querySelector('.bdj-x');
        if (q.cuantas) { if (!b) { b = document.createElement('b'); b.className = 'bdj-x'; c.el.append(b); } b.textContent = `×${q.cuantas}`; } else if (b) b.remove();
      }
      const todas = [...vivas.values()], hondo = reparte(todas);
      let t = 0; todas.sort((a, b) => a.z - b.z).forEach((c) => { c.hondo = hondo; const nv = nuevas.includes(c); pinta(c, nv, retardo + (nv ? t++ * paso : 0)); });
      caja.dataset.cosas = String(todas.length);
      return retardo + t * paso + 560;
    }
    // un leve movimiento de profundidad con el ratón (en el móvil, quieta)
    if (!op.mini && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const zona = op.zona || caja;
      zona.addEventListener('pointermove', (e) => { if (quieto.matches) return; const b = caja.getBoundingClientRect(); caja.style.setProperty('--px', ((e.clientX - b.left) / b.width - 0.5).toFixed(3)); caja.style.setProperty('--py', ((e.clientY - b.top) / b.height - 0.5).toFixed(3)); }, { passive: true });
      zona.addEventListener('pointerleave', () => { caja.style.setProperty('--px', '0'); caja.style.setProperty('--py', '0'); });
    }
    return { pon, caja, cosas: vivas };
  }
  return { crea, hay: (f) => !!R[f] };
})();
