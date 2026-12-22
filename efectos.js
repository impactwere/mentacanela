/* MentaCanela · efectos de la página: vídeo de la portada, vapor sobre el té (WebGL,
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
  // Bucle de 4 s hecho desde los clips de Dreamina (Vídeos/montaje/bucle.py). La foto de debajo es su primer fotograma, así
  // que cuando el vídeo arranca no hay salto: se pide en cuanto se puede, sin fundidos. Fuera de la portada o con la pestaña
  // oculta se para. Con «reducir movimiento» o ahorro de datos se queda la foto (que es el mismo fotograma).
  const vid = $('#portadaVideo');
  if (vid && !quieto.matches && !ahorro) {
    let visible = true;
    vid.src = movil.matches ? vid.dataset.movil : vid.dataset.ordenador;
    const juega = () => { if (document.hidden || !visible) { vid.pause(); return; } const p = vid.play(); if (p && p.catch) p.catch(() => {}); };
    vid.addEventListener('canplay', juega);
    vid.addEventListener('error', () => vid.remove());
    if ('IntersectionObserver' in window) new IntersectionObserver(([x]) => { visible = x.isIntersecting; juega(); }).observe(vid.parentElement);
    document.addEventListener('visibilitychange', juega);
  } else if (vid) vid.remove();

  /* ------------------------------------------------------------------ atajos flotantes que se apartan */
  // En «Visítanos» y en el pie ya hay botones de Maps y Facebook; en el móvil, además, tapaban el texto de la portada y el
  // «+» de los productos de la carta. Allí se esconden (queda el del asistente) y vuelven a entrar al seguir bajando.
  {
    const zonas = new Set();
    const portada = $('.portada'), carta = $('#carta');
    const aplica = () => {
      const enPortada = movil.matches && portada && portada.getBoundingClientRect().bottom > innerHeight * 0.55;
      const enCarta = movil.matches && carta && zonas.has(carta);   // en el móvil tapaban el «+» de los productos
      document.body.classList.toggle('atajos-fuera', enPortada || enCarta || [...zonas].some((z) => z !== carta));
      document.body.classList.toggle('flot-portada', !!enPortada);   // en la portada del móvil, ni el del asistente: tapaba el texto
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((xs) => { xs.forEach((x) => x.isIntersecting ? zonas.add(x.target) : zonas.delete(x.target)); aplica(); }, { rootMargin: '0px 0px -12% 0px' });
      ['#visita', '.pie', '#carta'].forEach((s) => { const e = $(s); if (e) io.observe(e); });
    }
    addEventListener('scroll', aplica, { passive: true }); movil.addEventListener('change', aplica); aplica();

    // En el móvil todos los flotantes (también el del asistente) se apartan mientras bajas leyendo, para no tapar el «+» de
    // los productos, y vuelven al subir un poco o al pararte un momento.
    let ultimo = scrollY, quieto2 = 0;
    const fl = $('#flotantes');
    addEventListener('scroll', () => {
      if (!fl || !movil.matches) return;
      const y = scrollY, d = y - ultimo; ultimo = y;
      if (d > 6 && y > 120) fl.classList.add('aparta'); else if (d < -6) fl.classList.remove('aparta');
      clearTimeout(quieto2); quieto2 = setTimeout(() => fl.classList.remove('aparta'), 1400);
    }, { passive: true });
  }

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
    // Primero se leen todas las posiciones y después se escribe: leer y escribir alternando obligaba al navegador a
    // recalcular la página entera (unos 100 elementos) una vez por elemento y bloqueaba el móvil al cargar.
    const cands = [];
    $$('.titulo, .como-foto, .visita-tarjeta').forEach((el) => cands.push([el, 0]));
    const limite = innerHeight * 0.9;
    // Si su sección entera empieza más abajo, no hace falta medir cada tarjeta.
    const bajo = (el) => { const b = el.closest('.bloque'); return (b && b.getBoundingClientRect().top >= limite) || el.getBoundingClientRect().top >= limite; };
    cands.filter(([el]) => bajo(el))
      .forEach(([el, i]) => { el.classList.add('rv'); el.style.setProperty('--rv', `${Math.min(i, 6) * 70}ms`); io.observe(el); });
  }

  /* ------------------------------------------------------------------ la comida entra enfocándose */
  // Las fotos que aún no han llegado empiezan desenfocadas y se enfocan al cargarse (sin JavaScript se ven normales).
  function decora() {
    if (quieto.matches) return;
    $$('.plato:not([data-fx])').forEach((p) => {
      p.dataset.fx = '1';
      const img = p.querySelector('.plato-abre img');
      if (!img || img.complete) return;
      img.classList.add('enfoca');
      const fin = () => requestAnimationFrame(() => requestAnimationFrame(() => img.classList.toggle('enfoca', false)));
      img.addEventListener('load', fin, { once: true }); img.addEventListener('error', fin, { once: true });
    });
  }
  decora();
  let pendiente = 0;
  new MutationObserver(() => { if (!pendiente) pendiente = requestAnimationFrame(() => { pendiente = 0; decora(); }); })
    .observe(document.querySelector('main') || document.body, { childList: true, subtree: true });

  /* ------------------------------------------------------------------ el producto vuela al pedido */
  document.addEventListener('mc:anadido', (e) => {
    if (quieto.matches) return;
    const { foto, origen } = e.detail || {};
    const chica = $('#barraBandeja'), destino = chica && chica.offsetWidth && !$('#barraPedido').hidden ? $('#barraBtn') : $('#btnPedido');
    if (!destino || !origen || !document.contains(origen)) return;
    const a = origen.getBoundingClientRect(), b = (destino.id === 'barraBtn' ? chica : destino).getBoundingClientRect();
    if (!a.width || a.bottom < 0 || a.top > innerHeight) return;
    // el producto recortado sale de su foto y cae en la bandeja pequeña: sube, gira un poco y se encoge al alejarse
    const recorte = foto && window.MCBandeja && MCBandeja.hay(foto), el = document.createElement(foto ? 'img' : 'span'); el.className = recorte ? 'vuela vuela-recorte' : 'vuela'; el.setAttribute('aria-hidden', 'true');
    const tam = recorte ? 92 : 46;
    if (foto) { el.width = tam; el.height = tam; el.src = recorte ? `img/bandeja/${encodeURIComponent(foto)}.webp` : `img/fotos/${encodeURIComponent(foto)}.webp`; el.alt = ''; }
    el.style.cssText = `left:${a.left + a.width / 2 - tam / 2}px;top:${a.top + a.height / 2 - tam / 2}px;width:${tam}px;height:${tam}px`;
    document.body.append(el);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), g = dx > 0 ? 9 : -9;
    const anim = el.animate([
      { transform: 'translate(0,0) scale(.7)', opacity: 0, easing: 'cubic-bezier(.2,.7,.3,1)' },
      { transform: `translate(${dx * 0.3}px, ${Math.min(-70, dy * 0.12 - 70)}px) rotate(${g}deg) scale(1.1)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(.55,0,.8,.5)' },
      { transform: `translate(${dx}px, ${dy}px) rotate(0) scale(.28)`, opacity: 1, offset: 0.97 }, { transform: `translate(${dx}px, ${dy}px) scale(.26)`, opacity: 0 },
    ], { duration: 640 });
    // al llegar, el botón «recibe» el producto con un pequeño empujón (así se ve dónde ha ido)
    anim.onfinish = () => { el.remove(); destino.classList.remove('recibe'); void destino.offsetWidth; destino.classList.add('recibe'); }; anim.oncancel = () => el.remove();
  });
})();
