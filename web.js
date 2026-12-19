/* MentaCanela · la carta en vivo, el pedido en mesa y su seguimiento.
   Reglas de la memoria aplicadas: el total lo recalcula quien recibe el pedido (P21) y aquí solo se enseña; nada sale como
   «Pagado» sin cobro (P19: en la demostración se dice «pago simulado»); desayunos solo hasta su hora; alcohol con aviso de
   +18 (P18); todo lo que escribe el visitante se pinta como texto (W0006); el botón de enviar se bloquea mientras envía (W0005);
   precios con espacio fijo (W0059); si el canal falla, se dice y se ofrece pedirlo al camarero (W0004). */
(() => {
  'use strict';
  const MC = window.MC, P = window.MCPlantillas, F0 = window.FICHA;
  if (!MC || !P || !F0) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cfg = window.MC_CONEXION || { modo: 'local' };
  const enlace = window.MCEnlace.crear(cfg);
  const lee = (k, d, s = localStorage) => { try { const v = s.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } };
  const guarda = (k, v, s = localStorage) => { try { s.setItem(k, JSON.stringify(v)); } catch (_) { /* sin almacenamiento */ } };
  const reducido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let F = F0;

  // ---------------------------------------------------------------- avisos cortos
  let tToast = 0;
  function aviso(txt) { const t = $('#toast'); t.classList.toggle('movimiento', /^(Añadido|Quitado):/.test(txt)); t.textContent = txt; t.hidden = false; clearTimeout(tToast); tToast = setTimeout(() => { t.hidden = true; }, 2800); }

  // ---------------------------------------------------------------- mesa (?mesa=4 desde el QR)
  function leeMesa() {
    const u = new URLSearchParams(location.search).get('mesa');
    if (u !== null) {
      const v = u === 'barra' ? 'barra' : Math.floor(Number(u));
      if (v === 'barra' || (v >= 1 && v <= 80)) { guarda('mc-mesa', { v, ts: Date.now() }, sessionStorage); return v; }
    }
    const s = lee('mc-mesa', null, sessionStorage);
    return s && Date.now() - s.ts < 6 * 3600e3 ? s.v : null;
  }
  let mesa = leeMesa();
  function pintaMesa() {
    const ok = mesa === 'barra' || (mesa >= 1 && mesa <= F.mesas);
    if (!ok) mesa = null;
    $('#mesaBarra').hidden = !mesa;
    document.body.classList.toggle('con-mesa', !!mesa);
    if (mesa) $('#mesaNum').textContent = mesa === 'barra' ? 'En barra' : `Mesa ${mesa}`;
    $$('[data-aviso]').forEach((b) => { b.hidden = mesa === 'barra'; });
  }

  // ---------------------------------------------------------------- abierto / cerrado y horario
  function pintaHorario() {
    const e = MC.estado(F);
    const pil = $('#pildora'); pil.dataset.abierto = e.abierto ? 'si' : 'no'; const pt = pil.lastElementChild; pt.textContent = e.abierto ? 'Abierto' : 'Cerrado'; const lg = document.createElement('span'); lg.className = 'pil-largo'; lg.textContent = e.abierto ? ` hasta las ${e.hasta}` : ' ahora'; pt.append(lg); pil.hidden = false;
    const est = $('#estado'); est.dataset.abierto = e.abierto ? 'si' : 'no';
    const sp = est.lastElementChild; sp.textContent = '';
    const b = document.createElement('b'); b.textContent = e.abierto ? 'Abierto ahora' : 'Cerrado ahora';
    sp.append(b, document.createTextNode(e.abierto ? ` · hasta las ${MC.horaTxt(e.hasta)}` : e.abre ? ` · abre ${e.abre}` : ''));
    $$('.horario tr').forEach((tr) => tr.classList.toggle('hoy', Number(tr.dataset.dia) === e.dia));
    $('#notaHorario').hidden = !!F.horarioConfirmado;
    // desayunos fuera de hora
    $$('.bloque[data-sec]').forEach((s) => { const sec = F.secciones.find((x) => x.id === s.dataset.sec); s.classList.toggle('fuera', !!(sec && sec.soloHasta && MC.ahora().min >= MC.aMin(sec.soloHasta))); });
    ordenaFuera();
  }
  // Pasada la hora, los desayunos bajan al final de la carta (y su botón al final de la barra): primero lo que se puede pedir ya.
  function ordenaFuera() {
    const caja = $('#cartaBloques'), saltos = $('#saltos'); if (!caja) return;
    $$('.bloque.fuera[data-sec]', caja).forEach((b) => { caja.append(b); const a = saltos && saltos.querySelector(`a[href="#${b.id}"]`); if (a) saltos.append(a); });
  }

  // ---------------------------------------------------------------- carta en vivo
  function pintaCarta() {
    $('#cartaBloques').innerHTML = P.cartaHTML(F);
    $('#saltos').innerHTML = P.saltosHTML(F);
    if ($('#destRejilla')) $('#destRejilla').innerHTML = P.destacadosHTML(F);
    $('.horario').innerHTML = P.horarioHTML(F);
    observaSaltos(); filtra(); pintaHorario(); pintaMas();
  }
  let ioSaltos = null;
  function observaSaltos() {
    if (!('IntersectionObserver' in window)) return;
    if (ioSaltos) ioSaltos.disconnect();
    const enlaces = $$('#saltos a');
    ioSaltos = new IntersectionObserver((xs) => xs.forEach((x) => {
      if (!x.isIntersecting) return;
      enlaces.forEach((a) => { const si = a.getAttribute('href') === `#${x.target.id}`; a.setAttribute('aria-current', si ? 'true' : 'false'); if (si) { const c = $('#saltos'); c.scrollTo({ left: a.offsetLeft - c.clientWidth / 2 + a.clientWidth / 2, behavior: reducido() ? 'instant' : 'smooth' }); } });
    }), { rootMargin: '-40% 0px -55% 0px' });
    $$('.bloque').forEach((b) => ioSaltos.observe(b));
  }
  // buscador: nombre, descripción, etiquetas y palabras clave
  function filtra() {
    const q = MC.norm($('#buscar').value);
    let hay = 0;
    $$('#cartaBloques .bloque').forEach((s) => {
      let n = 0;
      $$('[data-id]', s).forEach((el) => {
        const p = MC.plato(F, el.dataset.id); if (!p) return;
        const txt = MC.norm([p.nombre, p.corto, p.desc, ...(p.claves || []), ...(p.etiquetas || []).map((e) => F.etiquetas?.[e]?.txt || '')].join(' '));
        const si = !q || q.split(' ').every((w) => txt.includes(w));
        el.classList.toggle('oculto-busqueda', !si); if (si) n++;
      });
      s.classList.toggle('oculto-busqueda', !n); hay += n;
    });
    $('#sinResultados').hidden = !q || hay > 0;
  }

  // ---------------------------------------------------------------- carrito
  const CARRO = 'mc-carrito';
  let carro = lee(CARRO, []).filter((l) => l && l.id && l.cant > 0);
  const claveLinea = (l) => JSON.stringify([l.id, l.sel || {}, l.nota || '']);
  function guardaCarro() { guarda(CARRO, carro); pintaContador(); pintaMas(); }
  function lineasValidas() { return carro.map((l) => ({ l, r: MC.validaLinea(F, l) })); }
  function totalCarro() { return MC.redondea(lineasValidas().reduce((s, x) => s + (x.r.ok ? x.r.linea.importe : 0), 0)); }
  function pintaContador() {
    const n = carro.reduce((s, l) => s + l.cant, 0);
    const c = $('#cuentaPedido'); c.textContent = n; c.hidden = !n;
    $('#btnPedido').setAttribute('aria-label', n ? `Ver mi pedido: ${n} ${n === 1 ? 'cosa' : 'cosas'}` : 'Ver mi pedido');
    const barra = $('#barraPedido'); barra.hidden = !n;
    document.body.classList.toggle('con-barra', !!n);
    if (n) { $('#barraTxt').textContent = mesa ? `Ver mi pedido · ${n}` : `Ver mi pedido · ${n} · falta tu mesa`; $('#barraTotal').textContent = MC.euros(totalCarro()); }
  }
  // el «+» de cada producto enseña cuántos llevas y aparece un «−» para quitar uno
  const ICO_MAS = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
  const ICO_MENOS = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 12h12"/></svg>';
  function cuantos() { const m = {}; carro.forEach((l) => { m[l.id] = (m[l.id] || 0) + l.cant; }); return m; }
  function pintaMas() {
    const m = cuantos();
    $$('.mas[data-anade]').forEach((b) => {
      const id = b.dataset.anade, n = m[id] || 0, antes = Number(b.dataset.n || 0);
      const p = MC.plato(F, id); const nom = p ? p.corto || p.nombre : '';
      if (n === antes && b.dataset.pintado) return;
      b.dataset.pintado = '1'; b.dataset.n = String(n);
      b.classList.toggle('con-n', n > 0);
      b.innerHTML = n > 0 ? `<span class="mas-n">${n}</span><span class="mas-plus" aria-hidden="true">+</span>` : ICO_MAS;
      b.setAttribute('aria-label', n > 0 ? `Añadir otro ${nom} (llevas ${n})` : `Añadir ${nom}`);
      if (n > antes && antes >= 0 && b.dataset.visto) { b.classList.remove('late'); void b.offsetWidth; b.classList.add('late'); }
      b.dataset.visto = '1';
      let menos = b.previousElementSibling && b.previousElementSibling.matches('.menos') ? b.previousElementSibling : null;
      if (n > 0 && !menos && !b.closest('.tarjeta-chat')) {
        menos = document.createElement('button'); menos.type = 'button'; menos.className = 'menos'; menos.dataset.quita = id; menos.innerHTML = ICO_MENOS;
        b.before(menos);
      }
      if (menos) { if (n > 0) menos.setAttribute('aria-label', `Quitar un ${nom}`); else menos.remove(); }
    });
  }
  function quitaUno(id) {
    for (let i = carro.length - 1; i >= 0; i--) {
      if (carro[i].id !== id) continue;
      if (carro[i].cant > 1) carro[i].cant--; else carro.splice(i, 1);
      guardaCarro(); const p = MC.plato(F, id); aviso(`Quitado: ${p ? p.corto || p.nombre : 'producto'}`); return;
    }
  }
  /** Cambia o quita (cant 0 o null) la línea i del pedido: lo usa el asistente para «mejor 3», «quita la tarta», «con nata». */
  function fijaLinea(i, l) {
    if (i < 0 || i >= carro.length) return false;
    if (!l || l.cant <= 0) { carro.splice(i, 1); guardaCarro(); return true; }
    const r = MC.validaLinea(F, l); if (!r.ok) { aviso(r.error); return false; }
    carro[i] = { id: l.id, cant: Math.min(20, l.cant), sel: l.sel || {}, nota: l.nota || '' };
    const k = claveLinea(carro[i]); const j = carro.findIndex((x, n) => n !== i && claveLinea(x) === k);
    if (j >= 0) { carro[j].cant = Math.min(20, carro[j].cant + carro[i].cant); carro.splice(i, 1); }
    guardaCarro(); return true;
  }
  let origenAnadir = null;
  function anadeLinea(l, callado) {
    const r = MC.validaLinea(F, l);
    if (!r.ok) { if (!callado) aviso(r.error); return false; }
    const k = claveLinea(l); const ya = carro.find((x) => claveLinea(x) === k);
    if (ya) ya.cant = Math.min(20, ya.cant + l.cant); else carro.push({ id: l.id, cant: l.cant, sel: l.sel || {}, nota: l.nota || '' });
    guardaCarro();
    const b = $('#btnPedido'); b.classList.remove('salta'); void b.offsetWidth; b.classList.add('salta');
    if (!callado) aviso(`Añadido: ${l.cant > 1 ? `${l.cant} × ` : ''}${r.linea.nombre}`);
    document.dispatchEvent(new CustomEvent('mc:anadido', { detail: { id: l.id, foto: (MC.plato(F, l.id) || {}).foto || '', origen: origenAnadir } }));
    const origen = origenAnadir?.closest('[data-anade]') || (origenAnadir ? origenFicha : null);
    if (!callado && origen && origen.isConnected) requestAnimationFrame(() => {
      const borde = $('#barraPedido').getBoundingClientRect().top;
      const rect = origen.getBoundingClientRect();
      if (rect.bottom > borde && rect.top < innerHeight) window.scrollBy({top: rect.bottom - borde + 10, behavior: 'instant'});
    });
    origenAnadir = null;
    return true;
  }
  /** Añadir desde la carta o el asistente: si tiene opciones, abre la ficha. */
  function anadir(id, origen) {
    const p = MC.plato(F, id); if (!p) return;
    const fh = MC.fueraDeHora(p); if (fh) { aviso(`${fh}.`); return; }
    if (p.agotado) { aviso(`${p.corto || p.nombre} está agotado ahora mismo.`); return; }
    if ((p.grupos || []).length) abreFicha(id, origen); else { origenAnadir = origen || null; anadeLinea({ id, cant: 1, sel: {}, nota: '' }); }
  }

  // ---------------------------------------------------------------- ficha de un producto
  const ficha = $('#ficha');
  let fichaP = null, fichaCant = 1, origenFicha = null;
  const DEFECTO = new Set(['blanco', 'normal', 'sin']);
  function abreFicha(id, origen) {
    const p = MC.plato(F, id); if (!p) return;
    fichaP = p; fichaCant = 1; origenFicha = origen || document.activeElement;
    const fo = $('#fichaFoto'); fo.innerHTML = ''; fo.classList.toggle('sin', !p.foto);
    if (p.foto) { const i = document.createElement('img'); i.src = P.foto(p.foto); i.alt = p.nombre; i.width = 640; i.height = 640; i.decoding = 'async'; fo.append(i); }
    $('#fichaSec').textContent = p.secNombre;
    $('#fichaNombre').textContent = p.nombre;
    $('#fichaEtq').innerHTML = (p.etiquetas || []).filter((e) => F.etiquetas?.[e]).length ? `<span class="etqs">${(p.etiquetas || []).filter((e) => F.etiquetas?.[e]).map((e) => `<span class="etq etq-${P.esc(e)}">${P.esc(F.etiquetas[e].txt)}</span>`).join('')}</span>` : '';
    $('#fichaDesc').textContent = p.desc || '';
    const al = (p.alergenos || []).filter((x) => P.NOMBRE_AL[x]); const fa = $('.ficha-alerg', ficha);
    if (al.length) fa.innerHTML = `<b>Contiene:</b> ${al.map((x) => `<span class="al-chip"><img src="${P.icoAl(x)}" alt="" width="22" height="22" loading="lazy" decoding="async">${P.esc(P.NOMBRE_AL[x])}</span>`).join('')}<br><small>Lo indica el local. Si tienes una alergia, confírmalo en barra antes de pedir.</small>`;
    else fa.textContent = 'Alérgenos: pide la carta de alérgenos en barra antes de pedir si tienes alguna alergia.';
    const av = $('#fichaAviso'); const fh = MC.fueraDeHora(p);
    av.hidden = !(fh || p.agotado); av.textContent = p.agotado ? 'Agotado ahora mismo.' : fh ? `${fh}.` : '';
    const g = $('#fichaGrupos'); g.innerHTML = '';
    for (const gid of p.grupos || []) {
      const gr = MC.grupo(F, gid); if (!gr) continue;
      const fs = document.createElement('fieldset'); fs.className = 'grupo'; fs.dataset.grupo = gid;
      const lg = document.createElement('legend'); lg.textContent = gr.nombre;
      const req = document.createElement('small'); req.textContent = gr.tipo === 'uno' ? (gr.obligatorio ? 'Elige una' : 'Opcional') : gr.min ? (/\d/.test(gr.nombre) ? 'Obligatorio' : `Elige ${gr.min}`) : `Opcional${gr.max ? ` · hasta ${gr.max}` : ''}`;
      lg.append(' ', req); fs.append(lg);
      const ops = document.createElement('div'); ops.className = 'ops';
      for (const it of gr.items) {
        const lab = document.createElement('label'); lab.className = 'op';
        const inp = document.createElement('input'); inp.type = gr.tipo === 'uno' ? 'radio' : 'checkbox'; inp.name = `g-${gid}`; inp.value = it.id;
        if (gr.tipo === 'uno' && gr.obligatorio && DEFECTO.has(it.id)) inp.checked = true;
        const sp = document.createElement('span'); sp.textContent = it.nombre;
        if (Number(it.precio) > 0) { const sm = document.createElement('small'); sm.textContent = `+${MC.euros(it.precio)}`; sp.append(' ', sm); }
        lab.append(inp, sp); ops.append(lab);
      }
      fs.append(ops); g.append(fs);
    }
    $('#fichaNota').value = '';
    $('#fichaError').hidden = true;
    const puede = !fh && !p.agotado;
    $('#fichaAnadir').disabled = !puede; $('#fichaMenos').disabled = !puede; $('#fichaMas').disabled = !puede;
    pintaFicha();
    if (!ficha.open) ficha.showModal();
    $('.ficha-detalle', ficha).scrollTop = 0;
    $('.hoja-cuerpo', ficha).scrollTop = 0;
    if (location.hash !== `#plato-${p.id}`) history.replaceState(null, '', `#plato-${p.id}`);
  }
  function selFicha() {
    const sel = {};
    $$('.grupo', ficha).forEach((fs) => { const v = $$('input:checked', fs).map((i) => i.value); if (v.length) sel[fs.dataset.grupo] = v; });
    return sel;
  }
  function pintaFicha() {
    if (!fichaP) return;
    // límite de «varios»: al llegar al máximo, se bloquean las demás casillas
    $$('.grupo', ficha).forEach((fs) => { const gr = MC.grupo(F, fs.dataset.grupo); if (gr.tipo !== 'varios' || !gr.max) return; const n = $$('input:checked', fs).length; $$('input', fs).forEach((i) => { i.disabled = !i.checked && n >= gr.max; }); });
    $('#fichaCant').textContent = fichaCant;
    const u = MC.precioUnidad(F, fichaP, selFicha());
    $('#fichaAnadir').textContent = `Añadir · ${MC.euros(u * fichaCant)}`;
  }
  ficha.addEventListener('change', pintaFicha);
  $('#fichaMenos').addEventListener('click', () => { fichaCant = Math.max(1, fichaCant - 1); pintaFicha(); });
  $('#fichaMas').addEventListener('click', () => { fichaCant = Math.min(20, fichaCant + 1); pintaFicha(); });
  $('#fichaAnadir').addEventListener('click', () => {
    const l = { id: fichaP.id, cant: fichaCant, sel: selFicha(), nota: $('#fichaNota').value };
    const r = MC.validaLinea(F, l);
    if (!r.ok) { const e = $('#fichaError'); e.textContent = r.error.replace(/^[^:]+: /, ''); e.hidden = false; return; }
    origenAnadir = $('#fichaFoto img') || $('#fichaAnadir');
    if (anadeLinea(l)) ficha.close('ok');
  });
  ficha.addEventListener('close', () => {
    if (location.hash.startsWith('#plato-')) history.replaceState(null, '', location.pathname + location.search);
    if (origenFicha && document.contains(origenFicha)) origenFicha.focus({ preventScroll: true });
  });
  ficha.addEventListener('click', (e) => { if (e.target === ficha) ficha.close('cancelar'); });

  // clics en la carta (delegados: la carta se repinta con los datos del panel)
  document.addEventListener('click', (e) => {
    const q = e.target.closest('[data-quita]'); if (q) { e.preventDefault(); quitaUno(q.dataset.quita); return; }
    const a = e.target.closest('[data-anade]'); if (a) { e.preventDefault(); anadir(a.dataset.anade, a); return; }
    const b = e.target.closest('[data-abre]'); if (b) { e.preventDefault(); abreFicha(b.dataset.abre, b); }
  });

  // ---------------------------------------------------------------- mi pedido
  const dlgPedido = $('#pedido');
  function opcionesMesa() {
    const s = $('#mesaSelect'); const val = s.value; s.innerHTML = '<option value="">Elige tu mesa</option>';
    for (let i = 1; i <= F.mesas; i++) { const o = document.createElement('option'); o.value = String(i); o.textContent = `Mesa ${i}`; s.append(o); }
    const o = document.createElement('option'); o.value = 'barra'; o.textContent = 'Estoy en la barra'; s.append(o);
    s.value = val;
  }
  // La bandeja: cada cosa pedida aparece en su plato sobre una bandeja de madera; lo recién añadido cae encima.
  let enBandeja = new Set();
  const salto = (t) => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) | 0; return ((h >>> 0) % 1000) / 1000; };
  function pintaBandeja() {
    const b = $('#bandeja'); if (!b) return;
    const piezas = [];
    carro.forEach((l) => { const p = MC.plato(F, l.id); if (!p || !p.foto) return; for (let k = 0; k < l.cant; k++) piezas.push({ clave: `${claveLinea(l)}#${k}`, foto: p.foto }); });
    b.hidden = !piezas.length; b.textContent = '';
    if (!piezas.length) { enBandeja = new Set(); return; }
    const MAX = 10, ver = piezas.slice(0, MAX), resto = piezas.length - ver.length, n = ver.length;
    const cols = n <= 4 ? n : n <= 6 ? 3 : n <= 8 ? 4 : 5, filas = Math.ceil(n / cols);
    const tam = Math.min(0.84 / cols, 0.84 / (2 * filas));
    const nuevos = new Set();
    ver.forEach((x, i) => {
      const fila = Math.floor(i / cols), enFila = fila === filas - 1 ? n - fila * cols : cols, col = i - fila * cols;
      const j = salto(x.clave);
      const el = document.createElement('span'); el.className = 'bocado';
      el.style.setProperty('--x', `${50 + (col - (enFila - 1) / 2) * tam * 105 + (j - 0.5) * 3}%`);
      el.style.setProperty('--y', `${50 + (fila - (filas - 1) / 2) * tam * 210 + (salto(x.clave + 'y') - 0.5) * 5}%`);
      el.style.setProperty('--s', `${tam * 100}%`);
      el.style.setProperty('--r', `${(j - 0.5) * 16}deg`);
      if (!enBandeja.has(x.clave)) { el.classList.add('cae'); el.style.setProperty('--d', `${nuevos.size * 70}ms`); nuevos.add(x.clave); }
      const im = document.createElement('img'); im.src = P.foto(x.foto); im.alt = ''; im.width = 96; im.height = 96; im.decoding = 'async';
      el.append(im); b.append(el);
    });
    if (resto > 0) { const m = document.createElement('span'); m.className = 'bandeja-mas'; m.textContent = `+${resto}`; b.append(m); }
    enBandeja = new Set(piezas.map((x) => x.clave));
  }
  function pintaPedido() {
    pintaBandeja();
    const ul = $('#pedidoLineas'); ul.innerHTML = '';
    const vacio = !carro.length;
    $('#pedidoVacio').hidden = !vacio; $('#pedidoDatos').hidden = vacio; $('#pedidoPie').hidden = vacio;
    lineasValidas().forEach(({ l, r }, i) => {
      const li = document.createElement('li'); li.className = 'linea';
      const p = MC.plato(F, l.id);
      if (p && p.foto) { const im = document.createElement('img'); im.className = 'linea-foto'; im.src = P.foto(p.foto); im.alt = ''; im.width = 56; im.height = 56; im.loading = 'lazy'; im.decoding = 'async'; li.append(im); li.classList.add('con-foto'); }
      const n = document.createElement('span'); n.className = 'linea-n'; n.textContent = p ? p.corto || p.nombre : 'Producto que ya no está';
      const pr = document.createElement('span'); pr.className = 'linea-pr'; pr.textContent = r.ok ? MC.euros(r.linea.importe) : '—';
      li.append(n, pr);
      const ex = [r.ok ? r.linea.eleccion : r.error, l.nota ? `«${l.nota}»` : ''].filter(Boolean).join(' · ');
      if (ex) { const e = document.createElement('span'); e.className = 'linea-e'; e.textContent = ex; if (!r.ok) e.style.color = 'var(--rojo)'; li.append(e); }
      const ctl = document.createElement('div'); ctl.className = 'linea-ctl';
      const menos = document.createElement('button'); menos.type = 'button'; menos.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 12h12"/></svg>'; menos.setAttribute('aria-label', 'Quitar uno');
      const out = document.createElement('output'); out.textContent = l.cant;
      const mas = document.createElement('button'); mas.type = 'button'; mas.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg>'; mas.setAttribute('aria-label', 'Añadir uno');
      const quitar = document.createElement('button'); quitar.type = 'button'; quitar.className = 'quitar'; quitar.textContent = 'Quitar';
      menos.addEventListener('click', () => { if (l.cant > 1) l.cant--; else carro.splice(i, 1); guardaCarro(); pintaPedido(); });
      mas.addEventListener('click', () => { l.cant = Math.min(20, l.cant + 1); guardaCarro(); pintaPedido(); });
      quitar.addEventListener('click', () => { carro.splice(i, 1); guardaCarro(); pintaPedido(); });
      ctl.append(menos, out, mas, quitar); li.append(ctl); ul.append(li);
    });
    // mesa
    const fija = $('#mesaFija');
    if (mesa) { fija.hidden = false; fija.textContent = mesa === 'barra' ? 'Estás en la barra' : `Mesa ${mesa} · te lo llevamos aquí`; $('#mesaElegir').hidden = true; }
    else { fija.hidden = true; $('#mesaElegir').hidden = false; opcionesMesa(); }
    // pagos disponibles
    $$('#pagos input').forEach((i) => { const ok = !!(F.pagos || {})[i.value]; i.disabled = !ok; i.closest('.pago').hidden = !ok; if (!ok) i.checked = false; });
    const vp = lineasValidas();
    $('#avisoAlcohol').hidden = !vp.some((x) => x.r.ok && x.r.linea.alcohol);
    const e = MC.estado(F);
    const ah = $('#avisoHorario');
    ah.hidden = e.abierto;
    if (!e.abierto) ah.textContent = `Ahora el local está cerrado${e.abre ? ` (abre ${e.abre})` : ''}. En esta demostración puedes probar el pedido igualmente.`;
    $('#pedidoTotal').textContent = MC.euros(totalCarro());
    pintaMisPedidosEnlace();
  }
  function abrePedido() { $('#pedidoError').hidden = true; pintaPedido(); if (!dlgPedido.open) dlgPedido.showModal(); }
  $('#btnPedido').addEventListener('click', () => { if (!carro.length && misPedidos().length) abreSeguimiento(); else abrePedido(); });
  $('#barraBtn').addEventListener('click', abrePedido);
  $('#irCarta').addEventListener('click', () => { dlgPedido.close(); $('#carta').scrollIntoView({ behavior: reducido() ? 'auto' : 'smooth' }); });
  dlgPedido.addEventListener('click', (e) => { if (e.target === dlgPedido) dlgPedido.close('cancelar'); });
  function pintaMisPedidosEnlace() {
    let a = $('#verMisPedidos');
    const hay = misPedidos().length;
    if (!hay) { if (a) a.remove(); return; }
    if (!a) { a = document.createElement('button'); a.type = 'button'; a.id = 'verMisPedidos'; a.className = 'boton boton-sec'; a.style.marginTop = '10px'; a.addEventListener('click', () => { dlgPedido.close(); abreSeguimiento(); }); $('#pedidoTitulo').after(a); }
    a.textContent = hay === 1 ? 'Ver cómo va mi pedido' : `Ver cómo van mis ${hay} pedidos`;
  }

  let enviando = false;
  $('#mesaSelect').addEventListener('change', () => { $('#mesaSelect').removeAttribute('aria-invalid'); const e = $('#pedidoError'); if (e.textContent === 'Elige tu mesa') e.hidden = true; });
  async function enviar(pagoDemo) {
    if (enviando) return;
    const err = $('#pedidoError'); err.hidden = true;
    const mesaElegida = mesa || ($('#mesaSelect').value === 'barra' ? 'barra' : Number($('#mesaSelect').value) || null);
    const pago = ($('#pagos input:checked') || {}).value || null;
    const r = MC.validaPedido(F, { mesa: mesaElegida, pago, nota: $('#pedidoNota').value, lineas: carro });
    if (!r.ok) {
      err.textContent = r.errores[0]; err.hidden = false;
      // sin mesa no se puede llevar el pedido: se señala el desplegable y se lleva el foco allí
      if (!mesaElegida && !$('#mesaElegir').hidden) { const s = $('#mesaSelect'); s.setAttribute('aria-invalid', 'true'); s.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); s.focus({ preventScroll: true }); }
      return;
    }
    if (pago === 'movil' && !pagoDemo) {
      // el cobro real (Redsys) va en un servidor; sin él, en producción no se simula nada (P19)
      if (enlace.modo === 'supabase') { err.textContent = 'El pago con el móvil aún no está activo. Elige «En efectivo» y paga al camarero.'; err.hidden = false; return; }
      abrePago(r.pedido.total); return;
    }
    enviando = true;
    const btn = $('#pedidoEnviar'); const txt = btn.textContent; btn.disabled = true; btn.textContent = 'Enviando…';
    try {
      const metodo = pagoDemo ? (($('input[name="metodo"]:checked') || {}).value || 'tarjeta') : '';
      const res = await enlace.enviarPedido(Object.assign({}, r.pedido, { pagoDemo: !!pagoDemo, metodo }));
      const mio = { id: res.id, codigo: res.codigo, token: res.token, mesa: r.pedido.mesa, total: res.total ?? r.pedido.total, pago, pagoDemo: !!pagoDemo, ts: Date.now(), estado: 'nuevo', pagado: false,
        resumen: r.pedido.lineas.map((l) => `${l.cant} × ${l.nombre}`).join(', ') };
      const l = misPedidos(); l.unshift(mio); guarda('mc-mis-pedidos', l.slice(0, 12));
      carro = []; guardaCarro(); $('#pedidoNota').value = '';
      if (!mesa && mesaElegida) { mesa = mesaElegida; guarda('mc-mesa', { v: mesa, ts: Date.now() }, sessionStorage); pintaMesa(); pintaContador(); }
      dlgPedido.close('ok');
      sigue(mio); abreSeguimiento();
    } catch (e) {
      err.textContent = 'No se ha podido enviar el pedido. Comprueba la conexión y vuelve a intentarlo; si sigue fallando, pídeselo al camarero.';
      err.hidden = false;
    } finally { enviando = false; btn.disabled = false; btn.textContent = txt; }
  }
  $('#pedidoEnviar').addEventListener('click', () => enviar(false));

  // ---------------------------------------------------------------- pago simulado (demostración)
  const dlgPago = $('#pago');
  function abrePago(total) {
    $('#pagoImporte').textContent = MC.euros(total); $('#pagoEstado').textContent = '';
    $('#pagoConfirmar').disabled = false; $('#pagoConfirmar').textContent = 'Pagar (simulado)';
    dlgPago.showModal();
  }
  $('#pagoCancelar').addEventListener('click', () => dlgPago.close('cancelar'));
  $('#pagoConfirmar').addEventListener('click', () => {
    const b = $('#pagoConfirmar'); b.disabled = true; b.textContent = 'Procesando…'; $('#pagoEstado').textContent = 'Conectando con el banco (simulado)…';
    setTimeout(() => { $('#pagoEstado').textContent = 'Pago simulado aceptado. Enviando tu pedido…'; setTimeout(() => { dlgPago.close('ok'); enviar(true); }, reducido() ? 0 : 500); }, reducido() ? 0 : 1100);
  });

  // ---------------------------------------------------------------- seguimiento de mis pedidos
  const dlgSeg = $('#seguimiento');
  function misPedidos() {
    const lista = lee('mc-mis-pedidos', []);
    if (!Array.isArray(lista)) return [];
    const vivos = lista.filter((p) => p && p.id && Date.now() - p.ts < 12 * 3600e3);
    if (vivos.length !== lista.length) guarda('mc-mis-pedidos', vivos);
    return vivos;
  }
  const seguidos = new Map();
  function sigue(p) {
    if (seguidos.has(p.id)) return;
    seguidos.set(p.id, enlace.seguirPedido(p.id, p.token, ({ estado, pagado }) => {
      const l = lee('mc-mis-pedidos', []); const x = l.find((y) => y.id === p.id); if (!x) return;
      const cambio = x.estado !== estado || x.pagado !== pagado;
      x.estado = estado; x.pagado = pagado; guarda('mc-mis-pedidos', l);
      if (cambio) { if (dlgSeg.open) pintaSeguimiento(); if (estado === 'preparando') aviso(`Tu pedido ${x.codigo} ya se está preparando`); if (estado === 'servido') aviso(`Pedido ${x.codigo} servido. ¡Que aproveche!`); }
    }));
  }
  function pintaSeguimiento() {
    const c = $('#segLista'); c.innerHTML = '';
    const l = misPedidos();
    $('#segTitulo').textContent = l.length ? (l.some((p) => p.estado !== 'servido' && p.estado !== 'cancelado') ? 'Tu pedido está en barra' : 'Tus pedidos de hoy') : 'Aún no has pedido nada';
    for (const p of l) {
      const d = document.createElement('div'); d.className = 'seg';
      const cab = document.createElement('div'); cab.className = 'seg-cab';
      const cod = document.createElement('span'); cod.className = 'seg-cod'; cod.textContent = `Pedido ${p.codigo}`;
      const me = document.createElement('span'); me.className = 'seg-mesa'; me.textContent = p.mesa === 'barra' ? 'En barra' : `Mesa ${p.mesa}`;
      cab.append(cod, me); d.append(cab);
      if (p.estado === 'cancelado') { const x = document.createElement('p'); x.className = 'seg-anulado'; x.textContent = 'El local ha anulado este pedido. Pregunta en barra.'; d.append(x); }
      else {
        const ol = document.createElement('ol'); ol.className = 'seg-pasos';
        const orden = ['nuevo', 'preparando', 'servido']; const i = Math.max(0, orden.indexOf(p.estado));
        orden.forEach((k, j) => { const li = document.createElement('li'); li.textContent = MC.ESTADOS[k]; if (j < i) li.className = 'hecho'; if (j === i) li.className = j === 2 ? 'hecho' : 'ahora'; ol.append(li); });
        d.append(ol);
      }
      const res = document.createElement('p'); res.className = 'seg-res';
      const pagoTxt = p.pago === 'movil' ? (p.pagoDemo ? 'Pago simulado con el móvil (demostración, no se ha cobrado nada)' : 'Pago con el móvil pendiente') : p.pagado ? 'Pagado en efectivo' : 'Pagas en efectivo al camarero';
      res.textContent = `${p.resumen} · ${MC.euros(p.total)} · ${pagoTxt}`;
      d.append(res); c.append(d);
    }
  }
  function abreSeguimiento() { misPedidos().forEach(sigue); pintaSeguimiento(); if (!dlgSeg.open) dlgSeg.showModal(); setTimeout(() => $('#segCuerpo').focus({ preventScroll: true }), 50); }
  $('#segMas').addEventListener('click', () => { dlgSeg.close(); $('#carta').scrollIntoView({ behavior: reducido() ? 'auto' : 'smooth' }); });
  dlgSeg.addEventListener('click', (e) => { if (e.target === dlgSeg) dlgSeg.close(); });

  // ---------------------------------------------------------------- llamar al camarero / pedir la cuenta
  const ultimoAviso = {};
  $$('[data-aviso]').forEach((b) => b.addEventListener('click', async () => {
    const tipo = b.dataset.aviso;
    if (!mesa || mesa === 'barra') return;
    if (Date.now() - (ultimoAviso[tipo] || 0) < 30000) { aviso('Ya hemos avisado: enseguida vienen.'); return; }
    b.disabled = true;
    try { await enlace.avisar(mesa, tipo); ultimoAviso[tipo] = Date.now(); aviso(tipo === 'cuenta' ? `Hemos pedido la cuenta de la mesa ${mesa}.` : `Hemos avisado al camarero: mesa ${mesa}.`); }
    catch (_) { aviso('No se ha podido avisar. Haz una seña al camarero, por favor.'); }
    finally { b.disabled = false; }
  }));

  // En móvil el mismo botón del asistente viaja a la cabecera. El carrito queda libre.
  const enCabecera = matchMedia('(max-width: 720px)');
  function colocaChat() {
    const boton = $('#asisBtn');
    if (enCabecera.matches) $('#btnPedido').before(boton);
    else $('#flotantes').append(boton);
  }
  colocaChat();
  enCabecera.addEventListener('change', colocaChat);

  // ---------------------------------------------------------------- atajos flotantes: cómo llegar y Facebook
  $$('[data-atajo]').forEach((b) => b.addEventListener('click', () => {
    const d = document.getElementById(b.dataset.atajo); if (!d) return;
    if (d.id === 'dlgMapa') {
      const e = MC.estado(F); const est = $('#mapaEstado'); est.dataset.abierto = e.abierto ? 'si' : 'no';
      const sp = est.lastElementChild; sp.textContent = ''; const x = document.createElement('b'); x.textContent = e.abierto ? 'Abierto ahora' : 'Cerrado ahora';
      sp.append(x, document.createTextNode(e.abierto ? ` · hasta las ${MC.horaTxt(e.hasta)}` : e.abre ? ` · abre ${e.abre}` : ''));
    }
    d.showModal();
  }));
  $$('.hoja-atajo').forEach((d) => {
    d.addEventListener('click', (e) => { if (e.target === d) d.close('cancelar'); });
    $$('a[target="_blank"]', d).forEach((a) => a.addEventListener('click', () => setTimeout(() => d.close('ok'), 150)));
  });

  // ---------------------------------------------------------------- cabecera, datos y arranque
  function datos() {
    $('#dMapa').href = F.mapa; $('#dFace').href = F.facebook; $('#dOpi').href = F.opiniones; $('#dOpi2').href = F.opiniones;
    $('#mapaVer').href = F.mapa; $('#faceIr').href = F.facebook;
    if (F.coords) $('#mapaIr').href = `https://www.google.com/maps/dir/?api=1&destination=${F.coords[0]},${F.coords[1]}`;
    $('#mapaDir').textContent = `${F.direccion} · ${F.ciudad}`; if (F.zona) $('#mapaZona').textContent = F.zona;
    $('#dTel').href = `tel:+34${String(F.telefono).replace(/\D/g, '')}`; $('#dTel').textContent = F.telefono;
    const panel = $('.demo-franja a'); if (panel && cfg.panel) panel.href = cfg.panel;
  }
  const cab = $('#cab'), portada = $('#inicio');
  if ('IntersectionObserver' in window) new IntersectionObserver(([x]) => cab.classList.toggle('solida', !x.isIntersecting), { rootMargin: '-80px 0px 0px 0px' }).observe(portada);
  $('#buscar').addEventListener('input', filtra);
  function abreDesdeHash() { const m = /^#plato-([a-z0-9-]+)$/.exec(location.hash); if (m && MC.plato(F, m[1])) abreFicha(m[1]); }
  window.addEventListener('hashchange', abreDesdeHash);

  async function carga() {
    const parche = await enlace.cargarCarta();
    if (parche) { const C = enlace.modo === 'supabase' ? parche : MC.aplicaParche(F0, parche); if (MC.cartaValida(C)) { F = C; pintaCarta(); pintaMesa(); pintaContador(); } }
  }
  enlace.alCambiarCarta((parche) => { const C = MC.aplicaParche(F0, parche); if (MC.cartaValida(C)) { F = C; pintaCarta(); pintaMesa(); pintaContador(); } });

  datos(); pintaMesa(); pintaContador(); pintaMas(); observaSaltos(); pintaHorario(); filtra();
  setInterval(pintaHorario, 60000);
  misPedidos().forEach(sigue);
  carga().finally(abreDesdeHash);

  // para el asistente y las pruebas
  window.MCWeb = { anadir, anadeLinea, quitaUno, fijaLinea, abreFicha, abrePedido, abreSeguimiento, F: () => F, carro: () => carro, mesa: () => mesa, enlace, totalCarro, cuantos };
})();
