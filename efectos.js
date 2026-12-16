/* MentaCanela · efectos de la página: vídeo de la portada, hojas de menta y canela que flotan, vapor sobre el té (WebGL,
   el mismo humo de la web de Kebab San Roque en modo «vapor»), apariciones al bajar y el producto que vuela al pedido.
   Todo es decoración: sin JavaScript la página se ve entera y quieta. Con «reducir movimiento» no se mueve nada, y con
   ahorro de datos no se descarga el vídeo. Nada de esto toca la carta ni el pedido. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const movil = matchMedia('(max-width: 720px)');
  const conn = navigator.connection || {};
  const ahorro = !!conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '');
  const raiz = document.documentElement;
  raiz.classList.add('fx');

  /* ------------------------------------------------------------------ vídeo de la portada */
  // Clips generados en Dreamina desde las fotos de la portada (Vídeos/clips-ia). Entran fundidos sobre la foto cuando ya
  // se están reproduciendo; fuera de la portada o con la pestaña oculta se paran.
  const vid = $('#portadaVideo');
  if (vid && !quieto.matches && !ahorro) {
    const src = movil.matches ? vid.dataset.movil : vid.dataset.ordenador;
    let puesto = false, visible = true;
    const pon = () => { if (puesto) return; puesto = true; vid.src = src; vid.load(); };
    const juega = () => { if (!puesto || document.hidden || !visible) { vid.pause(); return; } const p = vid.play(); if (p && p.catch) p.catch(() => {}); };
    vid.addEventListener('playing', () => vid.classList.add('listo'), { once: true });
    vid.addEventListener('canplay', juega);
    // se pide cuando la página ya ha pintado lo importante
    const arranca = () => { pon(); juega(); };
    if (document.readyState === 'complete') setTimeout(arranca, 400); else addEventListener('load', () => setTimeout(arranca, 400), { once: true });
    if ('IntersectionObserver' in window) new IntersectionObserver(([x]) => { visible = x.isIntersecting; juega(); }).observe(vid.parentElement);
    document.addEventListener('visibilitychange', juega);
  }

  /* ------------------------------------------------------------------ hojas que flotan */
  // Hojitas de menta, ramas de canela y anís estrellado dibujadas en SVG; derivan despacio y se desplazan un poco con el
  // scroll (paralaje). Pocas piezas y solo transform/opacity.
  const PIEZAS = {
    menta: '<svg viewBox="0 0 40 40"><path fill="#2E9E5B" d="M20 3c9 6 13 15 9 24-2 5-6 8-9 10-3-2-7-5-9-10C7 18 11 9 20 3Z"/><path fill="none" stroke="#1A6B3C" stroke-width="1.4" stroke-linecap="round" d="M20 7v29M20 15l-5-4m5 9 6-5m-6 11-5-4m5 9 6-5"/></svg>',
    menta2: '<svg viewBox="0 0 40 40"><path fill="#5DB97F" d="M20 4c8 5 12 13 9 21-2 6-6 9-9 11-3-2-7-5-9-11C8 17 12 9 20 4Z"/><path fill="none" stroke="#2E7D4F" stroke-width="1.3" stroke-linecap="round" d="M20 8v27M20 16l-4-3m4 9 5-4"/></svg>',
    canela: '<svg viewBox="0 0 60 20"><rect x="2" y="5" width="56" height="10" rx="5" fill="#A0612F"/><rect x="2" y="5" width="56" height="4" rx="2" fill="#C07A41"/><path d="M8 5v10M50 5v10" stroke="#7A451E" stroke-width="1.4"/></svg>',
    anis: '<svg viewBox="0 0 40 40"><g fill="#7A451E" transform="translate(20 20)">' + Array.from({ length: 8 }, (_, i) => `<ellipse rx="4" ry="11" transform="rotate(${i * 45}) translate(0 -8)"/>`).join('') + '<circle r="4" fill="#B8783F"/></g></svg>',
  };
  const TIPOS = { portada: ['menta', 'menta2', 'canela', 'menta', 'anis', 'menta2'], suave: ['menta2', 'canela', 'menta', 'anis'] };
  function hojas(caja) {
    const tipos = TIPOS[caja.dataset.hojas] || TIPOS.suave;
    const n = movil.matches ? Math.min(4, tipos.length) : tipos.length;
    const piezas = [];
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i'); el.innerHTML = PIEZAS[tipos[i]];
      const z = 0.6 + ((i * 37) % 10) / 10; // profundidad 0,6 … 1,5
      el.style.cssText = `left:${(8 + ((i * 53) % 84))}%;top:${(10 + ((i * 29) % 75))}%;--z:${z};--t:${14 + ((i * 7) % 10)}s;--d:${-i * 3.1}s;--g:${((i * 67) % 120) - 60}deg`;
      if (z < 0.85) el.className = 'lejos'; if (z > 1.3) el.className = 'cerca';
      caja.append(el); piezas.push({ el, z });
    }
    if (quieto.matches) return;
    let rafId = 0;
    const mueve = () => { rafId = 0; const r = caja.getBoundingClientRect(); const k = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; piezas.forEach((p) => p.el.style.setProperty('--py', `${(-k * 60 * p.z).toFixed(1)}px`)); };
    addEventListener('scroll', () => { if (!rafId) rafId = requestAnimationFrame(mueve); }, { passive: true });
    mueve();
  }
  // cajas extra en las secciones con aire
  ['#destacados', '#como', '#visita'].forEach((sel) => { const s = $(sel); if (!s) return; const c = document.createElement('div'); c.className = 'hojas-flotan'; c.setAttribute('aria-hidden', 'true'); c.dataset.hojas = 'suave'; s.prepend(c); });
  $$('[data-hojas]').forEach(hojas);

  /* ------------------------------------------------------------------ vapor sobre el té (WebGL) */
  // Ruido fractal deformado que sube, de la web de Kebab San Roque (preset «vapor»), pintado a baja resolución y a 30 fps
  // como mucho, solo cuando se ve. Sin WebGL no pasa nada.
  const FRAG = `precision mediump float;
uniform vec2 r; uniform float t;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 R = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += a * n(p); p = R * p * 2.03; a *= 0.5; } return v; }
void main(){
  vec2 uv = gl_FragCoord.xy / r;
  vec2 p = uv * vec2(r.x / r.y, 1.0) * 2.6;
  float tt = t * 0.1;
  p.y -= tt * 1.6;
  vec2 q = vec2(fbm(p + vec2(0.0, tt)), fbm(p + vec2(5.2, 1.3) - tt * 0.6));
  vec2 w = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2) + tt * 0.9), fbm(p + 3.0 * q + vec2(8.3, 2.8)));
  float f = fbm(p + 3.2 * w);
  float masc = smoothstep(0.98, 0.35, uv.y) * smoothstep(0.0, 0.3, uv.y) * (1.0 - smoothstep(0.12, 0.42, abs(uv.x - 0.5)));
  float a = smoothstep(0.45, 0.98, f) * 0.62 * masc;
  vec3 col = vec3(1.0, 0.985, 0.96);
  gl_FragColor = vec4(col * a, a);
}`;
  function vapor(lienzo) {
    let gl;
    try { gl = lienzo.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, powerPreference: 'low-power' }); } catch (_) { gl = null; }
    if (!gl) return;
    const sh = (tipo, src) => { const o = gl.createShader(tipo); gl.shaderSource(o, src); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; };
    const vs = sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }'), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(pr, 'r'), uT = gl.getUniformLocation(pr, 't');
    const t0 = performance.now() - Math.random() * 20000;
    const pinta = (ahora) => {
      const w = Math.max(2, Math.round(lienzo.clientWidth * 0.45)), hh = Math.max(2, Math.round(lienzo.clientHeight * 0.45));
      if (lienzo.width !== w || lienzo.height !== hh) { lienzo.width = w; lienzo.height = hh; gl.viewport(0, 0, w, hh); }
      gl.uniform2f(uR, w, hh); gl.uniform1f(uT, (ahora - t0) / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    lienzo.classList.add('listo');
    if (quieto.matches) { requestAnimationFrame(pinta); return; }
    let vivo = false, id = 0, ultimo = 0;
    const paso = (ahora) => { id = 0; if (!vivo) return; id = requestAnimationFrame(paso); if (ahora - ultimo < 33 || document.hidden) return; ultimo = ahora; pinta(ahora); };
    new IntersectionObserver(([x]) => { if (x.isIntersecting) { if (!vivo) { vivo = true; id = requestAnimationFrame(paso); } } else { vivo = false; if (id) cancelAnimationFrame(id); id = 0; } }, { rootMargin: '80px' }).observe(lienzo);
  }
  function ponVapor() {
    // sobre la tetera de la tarjeta destacada del té (la carta se repinta con los datos del panel: se vuelve a poner)
    $$('#d-te .plato-abre, #p-te .plato-abre').forEach((b) => { if ($('canvas.vapor', b)) return; const c = document.createElement('canvas'); c.className = 'vapor'; c.setAttribute('aria-hidden', 'true'); b.append(c); vapor(c); });
  }
  if ('IntersectionObserver' in window) {
    ponVapor();
    const rej = $('#destRejilla'); if (rej) new MutationObserver(ponVapor).observe(rej, { childList: true });
    const cb = $('#cartaBloques'); if (cb) new MutationObserver(ponVapor).observe(cb, { childList: true });
  }

  /* ------------------------------------------------------------------ apariciones al bajar */
  if (!quieto.matches && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((xs) => xs.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('rv-in'); io.unobserve(x.target); } }), { rootMargin: '0px 0px -8% 0px' });
    const marca = (el, i = 0) => { if (el.getBoundingClientRect().top < innerHeight * 0.9) return; el.classList.add('rv'); el.style.setProperty('--rv', `${Math.min(i, 6) * 70}ms`); io.observe(el); };
    $$('.titulo, main .antetitulo:not(.portada .antetitulo), .como-foto, .visita-tarjeta, .horario, .bloque-cab, .alerg-cab').forEach((el) => marca(el));
    $$('.pasos, .dest-rejilla, .tarjetas, .alerg-lista').forEach((g) => [...g.children].forEach((el, i) => marca(el, i)));
  }

  /* ------------------------------------------------------------------ el producto vuela al pedido */
  document.addEventListener('mc:anadido', (e) => {
    if (quieto.matches) return;
    const { foto, origen } = e.detail || {};
    const barra = $('#barraPedido'); const destino = barra && !barra.hidden && movil.matches ? $('#barraBtn') : $('#btnPedido');
    if (!destino || !origen || !document.contains(origen)) return;
    const a = origen.getBoundingClientRect(), b = destino.getBoundingClientRect();
    if (!a.width || a.bottom < 0 || a.top > innerHeight) return;
    const el = document.createElement(foto ? 'img' : 'span'); el.className = 'vuela'; el.setAttribute('aria-hidden', 'true');
    if (foto) { el.src = `img/fotos/${encodeURIComponent(foto)}.webp`; el.alt = ''; }
    const tam = 46; el.style.cssText = `left:${a.left + a.width / 2 - tam / 2}px;top:${a.top + a.height / 2 - tam / 2}px;width:${tam}px;height:${tam}px`;
    document.body.append(el);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const anim = el.animate([
      { transform: 'translate(0,0) scale(.6)', opacity: 0 },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 90}px) scale(1.15)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: 0.2 },
    ], { duration: 720, easing: 'cubic-bezier(.45,.05,.35,1)' });
    anim.onfinish = () => el.remove(); anim.oncancel = () => el.remove();
  });
})();
