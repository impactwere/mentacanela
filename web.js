/* MentaCanela · la carta en vivo, el pedido en mesa y su confirmación.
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
    document.documentElement.classList.remove('mesa-pronto'); // desde aquí manda web.js (ver mesa-pronto.js)
    document.body.classList.toggle('con-mesa', !!mesa); document.documentElement.classList.toggle('con-mesa', !!mesa);
    if (mesa) $('#mesaNum').textContent = mesa === 'barra' ? 'En barra' : `Mesa ${mesa}`;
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
    if (n) { $('#barraTxt').textContent = mesa ? `Ver mi pedido · ${n}` : `Ver mi pedido · ${n} · falta tu mesa`; const bt = $('#barraTotal'), nt = MC.euros(totalCarro()); if (bt.textContent !== nt) { bt.textContent = nt; bt.classList.remove('cifra'); void bt.offsetWidth; bt.classList.add('cifra'); } }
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
      const chat = !!b.closest('.tarjeta-chat');
      // en la carta: «− 1 +» (el número entre los dos botones); en las tarjetas del asistente, el número en el botón
      b.innerHTML = chat && n > 0 ? `<span class="mas-n">${n}</span><span class="mas-plus" aria-hidden="true">+</span>` : ICO_MAS;
      b.setAttribute('aria-label', n > 0 ? `Añadir otro ${nom} (llevas ${n})` : `Añadir ${nom}`);
      let cuenta = b.previousElementSibling && b.previousElementSibling.matches('.mas-cuenta') ? b.previousElementSibling : null;
      if (n > 0 && !chat) {
        if (!cuenta) { cuenta = document.createElement('output'); cuenta.className = 'mas-cuenta'; cuenta.setAttribute('aria-hidden', 'true'); b.before(cuenta); }
        cuenta.textContent = n;
      } else if (cuenta) { cuenta.remove(); cuenta = null; }
      if (n !== antes && b.dataset.visto) { const x = cuenta || b; x.classList.remove('late'); void x.offsetWidth; x.classList.add('late'); }
      b.dataset.visto = '1';
      const ancla = cuenta || b;
      let menos = ancla.previousElementSibling && ancla.previousElementSibling.matches('.menos') ? ancla.previousElementSibling : null;
      if (n > 0 && !menos && !chat) {
        menos = document.createElement('button'); menos.type = 'button'; menos.className = 'menos'; menos.dataset.quita = id; menos.innerHTML = ICO_MENOS;
        ancla.before(menos);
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
    document.dispatchEvent(new CustomEvent('mc:anadido', { detail: { id: l.id, foto: MC.fotoSel(MC.plato(F, l.id), l.sel), origen: origenAnadir } }));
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
    // las variantes (pan integral, otra salsa, otro sabor…) se precargan para que el cambio de foto sea al momento
    for (const v of p.variantes || []) if (v.foto) { const pre = new Image(); pre.decoding = 'async'; pre.src = P.foto(v.foto); }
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
    limpiaFalta();
    const puede = !fh && !p.agotado;
    $('#fichaAnadir').disabled = !puede; $('#fichaMenos').disabled = !puede; $('#fichaMas').disabled = !puede;
    // si ya va marcada una opción por defecto (p. ej. Mahou Sin), la ficha abre con su foto, sin fundido
    const im0 = $('img', fo); if (im0 && p.variantes) im0.src = P.foto(MC.fotoSel(p, selFicha()));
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
    // la foto sigue a lo elegido (pan integral, guacamole, sabor…)
    // fundido: la nueva se revela desde el centro sobre la anterior, de borrosa a nítida, y la anterior se retira al acabar
    const fo = $('#fichaFoto'), im = fo && fo.querySelector('img:last-of-type');
    if (im && fichaP.variantes) {
      const src = P.foto(MC.fotoSel(fichaP, selFicha()));
      if (im.getAttribute('src') !== src) {
        const nu = im.cloneNode(); nu.classList.remove('entra', 'sale'); nu.src = src;
        const entra = () => {
          if (!nu.isConnected) return;
          const antes = () => { const v = []; for (let x = nu.previousElementSibling; x; x = x.previousElementSibling) if (x.tagName === 'IMG') v.push(x); return v; };
          antes().forEach((x) => { x.classList.remove('entra'); x.classList.add('sale'); });
          nu.classList.add('entra');
          // solo retira las anteriores: si mientras tanto se eligió otra opción, esa sigue su propio fundido
          nu.addEventListener('animationend', () => { antes().forEach((x) => x.remove()); nu.classList.remove('entra'); }, { once: true });
        };
        nu.style.opacity = '0'; fo.append(nu);
        (nu.decode ? nu.decode() : Promise.resolve()).catch(() => {}).then(() => { nu.style.opacity = ''; entra(); });
      }
    }
    const u = MC.precioUnidad(F, fichaP, selFicha());
    $('#fichaAnadir').textContent = `Añadir · ${MC.euros(u * fichaCant)}`;
  }
  // Si falta elegir algo, se marca en su propio grupo (no en un cartel fijo junto al botón) y se quita al elegir.
  function limpiaFalta() {
    $$('.grupo.falta', ficha).forEach((fs) => { fs.classList.remove('falta'); const e = $('.grupo-error', fs); if (e) e.remove(); });
    $('#fichaError').hidden = true;
  }
  function grupoQueFalta() {
    return $$('.grupo', ficha).find((fs) => {
      const gr = MC.grupo(F, fs.dataset.grupo); if (!gr) return false;
      const n = $$('input:checked', fs).length;
      return n < (gr.tipo === 'uno' ? (gr.obligatorio ? 1 : 0) : (gr.min || 0));
    });
  }
  ficha.addEventListener('change', () => { limpiaFalta(); pintaFicha(); });
  $('#fichaMenos').addEventListener('click', () => { fichaCant = Math.max(1, fichaCant - 1); pintaFicha(); });
  $('#fichaMas').addEventListener('click', () => { fichaCant = Math.min(20, fichaCant + 1); pintaFicha(); });
  $('#fichaAnadir').addEventListener('click', () => {
    const l = { id: fichaP.id, cant: fichaCant, sel: selFicha(), nota: $('#fichaNota').value };
    const r = MC.validaLinea(F, l);
    if (!r.ok) {
      limpiaFalta();
      const fs = grupoQueFalta();
      if (fs) {
        const gr = MC.grupo(F, fs.dataset.grupo);
        const e = document.createElement('p'); e.className = 'grupo-error'; e.setAttribute('role', 'alert');
        e.textContent = gr.tipo === 'uno' ? `Elige una opción de ${gr.nombre.toLowerCase()} para seguir.` : `Elige al menos ${gr.min} para seguir.`;
        fs.classList.add('falta'); fs.append(e);
        fs.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        const i = $('input', fs); if (i) i.focus({ preventScroll: true });
      } else { const e = $('#fichaError'); e.textContent = r.error.replace(/^[^:]+: /, ''); e.hidden = false; }
      return;
    }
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
  // La bandeja: cada línea del pedido es un plato sobre una bandeja de madera; si llevas varios, se apilan y lo dice («×2»).
  // Los platos se conservan entre repintados para que se deslicen a su nuevo sitio; lo nuevo cae, lo que se quita se levanta.
  const SITIOS = [ // centro (x, y en %) y diámetro (en % del alto de la bandeja), colocados a mano para que no parezca una rejilla
    [], [[50, 50, 92]], [[30, 52, 84], [70, 48, 84]], [[17, 55, 72], [50, 44, 72], [83, 55, 72]],
    [[20, 30, 62], [55, 25, 62], [37, 75, 62], [74, 70, 62]], [[13, 30, 56], [45, 24, 56], [79, 31, 56], [28, 75, 56], [63, 74, 56]],
    [[12, 29, 54], [44, 23, 54], [77, 29, 54], [21, 75, 54], [53, 77, 54], [86, 72, 54]],
  ];
  const platosB = new Map(); // clave de línea → elemento
  const giro = (t) => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) | 0; return ((h >>> 0) % 1000) / 1000; };
  function pintaBandeja() {
    const b = $('#bandeja'), cont = $('#bandejaPlatos'); if (!b || !cont) return;
    const lineas = carro.map((l) => ({ l, p: MC.plato(F, l.id), k: claveLinea(l) })).filter((x) => x.p && x.p.foto);
    b.hidden = !lineas.length;
    const MAX = 6, ver = lineas.length > MAX ? lineas.slice(0, MAX - 1) : lineas, resto = lineas.length - ver.length;
    const sitios = SITIOS[ver.length + (resto ? 1 : 0)] || [];
    const vivos = new Set();
    ver.forEach((x, i) => {
      vivos.add(x.k);
      let el = platosB.get(x.k); const nuevo = !el;
      if (nuevo) {
        el = document.createElement('span'); el.className = 'plato-b';
        el.innerHTML = '<span class="pila pila-2"></span><span class="pila pila-1"></span><span class="ceramica"><span class="comida"><img alt="" width="160" height="160" decoding="async"></span></span><b class="plato-x"></b>';
        el.querySelector('img').src = P.foto(MC.fotoSel(x.p, x.l.sel));
        el.style.setProperty('--r', `${(giro(x.k) - 0.5) * 24}deg`);
        platosB.set(x.k, el); cont.append(el);
        if (!reducido()) { el.classList.add('cae'); el.addEventListener('animationend', () => el.classList.remove('cae'), { once: true }); }
      }
      const [cx, cy, d] = sitios[i];
      el.style.setProperty('--x', `${cx}%`); el.style.setProperty('--y', `${cy}%`); el.style.setProperty('--d', `${(d * 0.433).toFixed(1)}%`);
      const antes = Number(el.dataset.cant || 0), cant = x.l.cant;
      el.dataset.cant = String(cant); el.dataset.pila = String(Math.min(3, cant));
      el.querySelector('.plato-x').textContent = cant > 1 ? `×${cant}` : '';
      if (!nuevo && cant !== antes && !reducido()) { el.classList.remove('late'); void el.offsetWidth; el.classList.add('late'); }
    });
    for (const [k, el] of platosB) if (!vivos.has(k)) {
      platosB.delete(k);
      if (reducido() || b.hidden) el.remove(); else { el.classList.add('se-va'); setTimeout(() => el.remove(), 320); }
    }
    let mas = $('.bandeja-mas', cont);
    if (resto) {
      if (!mas) { mas = document.createElement('span'); mas.className = 'bandeja-mas'; cont.append(mas); }
      const [cx, cy, d] = sitios[sitios.length - 1];
      mas.style.setProperty('--x', `${cx}%`); mas.style.setProperty('--y', `${cy}%`); mas.style.setProperty('--d', `${(d * 0.433).toFixed(1)}%`);
      mas.textContent = `+${resto}`;
    } else if (mas) mas.remove();
  }
  const ICO_PAPELERA = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5M13.5 10.5v5"/></svg>';
  /** Quita una línea con una pequeña salida (la fila se pliega) antes de repintar. */
  function quitaLinea(i, li) {
    if (!li || reducido()) { carro.splice(i, 1); guardaCarro(); pintaPedido(); return; }
    li.style.height = `${li.offsetHeight}px`; li.classList.add('sale');
    requestAnimationFrame(() => { li.style.height = '0px'; });
    setTimeout(() => { carro.splice(i, 1); guardaCarro(); pintaPedido(); }, 260);
  }
  function pintaPedido() {
    pintaBandeja();
    const ul = $('#pedidoLineas'); ul.innerHTML = '';
    const vacio = !carro.length;
    $('#pedidoVacio').hidden = !vacio; $('#pedidoDatos').hidden = vacio; $('#pedidoPie').hidden = vacio;
    lineasValidas().forEach(({ l, r }, i) => {
      const li = document.createElement('li'); li.className = 'linea'; li.dataset.clave = claveLinea(l);
      const p = MC.plato(F, l.id); const nom = p ? p.corto || p.nombre : 'Producto que ya no está';
      if (p && p.foto) { const im = document.createElement('img'); im.className = 'linea-foto'; im.src = P.foto(MC.fotoSel(p, l.sel)); im.alt = ''; im.width = 56; im.height = 56; im.loading = 'lazy'; im.decoding = 'async'; li.append(im); li.classList.add('con-foto'); }
      const info = document.createElement('div'); info.className = 'linea-info';
      const n = document.createElement('span'); n.className = 'linea-n'; n.textContent = nom; info.append(n);
      const ex = [r.ok ? r.linea.eleccion : r.error, l.nota ? `«${l.nota}»` : ''].filter(Boolean).join(' · ');
      if (ex) { const e = document.createElement('span'); e.className = 'linea-e'; e.textContent = ex; if (!r.ok) e.classList.add('mal'); info.append(e); }
      if (r.ok && l.cant > 1) { const u = document.createElement('span'); u.className = 'linea-u'; u.textContent = `${l.cant} × ${MC.euros(r.linea.unidad)}`; info.append(u); }
      const dcha = document.createElement('div'); dcha.className = 'linea-dcha';
      const pr = document.createElement('span'); pr.className = 'linea-pr'; pr.textContent = r.ok ? MC.euros(r.linea.importe) : '—';
      const paso = document.createElement('div'); paso.className = 'cantidad'; paso.setAttribute('role', 'group'); paso.setAttribute('aria-label', `Cantidad de ${nom}`);
      const menos = document.createElement('button'); menos.type = 'button'; menos.className = 'paso-menos';
      menos.innerHTML = l.cant > 1 ? '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 12h12"/></svg>' : ICO_PAPELERA;
      menos.setAttribute('aria-label', l.cant > 1 ? `Quitar un ${nom}` : `Quitar ${nom} del pedido`);
      if (l.cant === 1) menos.classList.add('borra');
      const out = document.createElement('output'); out.textContent = l.cant;
      const mas = document.createElement('button'); mas.type = 'button'; mas.className = 'paso-mas'; mas.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg>'; mas.setAttribute('aria-label', `Añadir otro ${nom}`);
      if (l.cant >= 20) mas.disabled = true;
      const reenfoca = (sel) => { const o = $(`#pedidoLineas li[data-clave="${CSS.escape(claveLinea(l))}"] ${sel}`); if (o) { o.focus({ preventScroll: true }); const c = $('output', o.parentElement); if (c && !reducido()) c.classList.add('late'); } };
      menos.addEventListener('click', () => { if (l.cant > 1) { l.cant--; guardaCarro(); pintaPedido(); reenfoca('.paso-menos'); } else quitaLinea(i, li); });
      mas.addEventListener('click', () => { l.cant = Math.min(20, l.cant + 1); guardaCarro(); pintaPedido(); reenfoca('.paso-mas'); });
      paso.append(menos, out, mas); dcha.append(pr, paso);
      li.append(info, dcha); ul.append(li);
    });
    const nTot = carro.reduce((s, l) => s + l.cant, 0);
    const cosas = `${nTot} ${nTot === 1 ? 'producto' : 'productos'}`;
    $('#pedidoResumen').textContent = vacio ? '' : `${cosas} · ${mesa ? (mesa === 'barra' ? 'en la barra' : `mesa ${mesa}`) : 'elige tu mesa'}`;
    $('#pedidoCuantos').textContent = vacio ? '' : cosas;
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
  }
  function abrePedido() { $('#pedidoError').hidden = true; pintaPedido(); if (!dlgPedido.open) dlgPedido.showModal(); }
  $('#btnPedido').addEventListener('click', abrePedido);
  $('#barraBtn').addEventListener('click', abrePedido);
  $('#irCarta').addEventListener('click', () => { dlgPedido.close(); $('#carta').scrollIntoView({ behavior: reducido() ? 'auto' : 'smooth' }); });
  dlgPedido.addEventListener('click', (e) => { if (e.target === dlgPedido) dlgPedido.close('cancelar'); });
  let enviando = false;
  let intento = null; // mismo id y código al reintentar el mismo pedido (si el primero llegó y se perdió la respuesta, el panel no lo duplica)
  $('#mesaSelect').addEventListener('change', () => { $('#mesaSelect').removeAttribute('aria-invalid'); const e = $('#pedidoError'); if (e.textContent === 'Elige tu mesa') e.hidden = true; });
  $('#mesaSelect').addEventListener('change', () => { const v = $('#mesaSelect').value, n = carro.reduce((t, l) => t + l.cant, 0); if (n) $('#pedidoResumen').textContent = `${n} ${n === 1 ? 'producto' : 'productos'} · ${v === 'barra' ? 'en la barra' : v ? `mesa ${v}` : 'elige tu mesa'}`; });
  // la cabecera de «Mi pedido» se separa del contenido con una línea solo cuando hay algo debajo
  $('#pedido .hoja-cuerpo').addEventListener('scroll', (e) => { $('#pedido .hoja-cab').classList.toggle('con-borde', e.currentTarget.scrollTop > 4); }, { passive: true });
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
    const btn = $('#pedidoEnviar'); const txt = btn.textContent; btn.disabled = true; btn.classList.add('cargando'); btn.textContent = 'Enviando…';
    try {
      const metodo = pagoDemo ? (($('input[name="metodo"]:checked') || {}).value || 'tarjeta') : '';
      const firma = JSON.stringify([r.pedido, pagoDemo, metodo]);
      if (!intento || intento.firma !== firma) intento = { firma, id: MC.uuid(), codigo: MC.codigo() };
      const res = await enlace.enviarPedido(Object.assign({}, r.pedido, { pagoDemo: !!pagoDemo, metodo, id: intento.id, codigo: intento.codigo }));
      intento = null;
      ultimo = { codigo: res.codigo, mesa: r.pedido.mesa, total: res.total ?? r.pedido.total, pago, pagoDemo: !!pagoDemo, metodo, lineas: r.pedido.lineas.map((l) => ({ cant: l.cant, nombre: l.nombre, eleccion: l.eleccion, importe: l.importe, foto: MC.fotoSel(MC.plato(F, l.id), l.sel) })), ts: Date.now() };
      carro = []; guardaCarro(); $('#pedidoNota').value = '';
      if (!mesa && mesaElegida) { mesa = mesaElegida; guarda('mc-mesa', { v: mesa, ts: Date.now() }, sessionStorage); pintaMesa(); pintaContador(); }
      dlgPedido.close('ok');
      abreConfirmacion();
    } catch (e) {
      err.textContent = 'No se ha podido enviar el pedido. Comprueba la conexión y vuelve a intentarlo; si sigue fallando, pídeselo al camarero.';
      err.hidden = false;
    } finally { enviando = false; btn.disabled = false; btn.classList.remove('cargando'); btn.textContent = txt; }
  }
  $('#pedidoEnviar').addEventListener('click', () => enviar(false));

  // ---------------------------------------------------------------- pago simulado (demostración)
  const dlgPago = $('#pago');
  let pagando = false;
  function abrePago(total) {
    pagando = false; dlgPago.classList.remove('procesando', 'aceptado');
    $('#pagoImporte').textContent = MC.euros(total); $('#pagoEstado').textContent = ''; $('#pagoProceso').hidden = true;
    const b = $('#pagoConfirmar'); b.disabled = false; b.classList.remove('cargando'); b.textContent = 'Pagar (simulado)'; $('#pagoCancelar').disabled = false;
    dlgPago.showModal();
  }
  $('#pagoCancelar').addEventListener('click', () => { if (!pagando) dlgPago.close('cancelar'); });
  dlgPago.addEventListener('cancel', (e) => { if (pagando) e.preventDefault(); }); // con Esc no se corta un pago a medias
  $('#pagoConfirmar').addEventListener('click', () => {
    if (pagando) return; pagando = true;
    const b = $('#pagoConfirmar'), q = reducido();
    b.disabled = true; b.classList.add('cargando'); b.textContent = 'Procesando…'; $('#pagoCancelar').disabled = true;
    dlgPago.classList.add('procesando'); $('#pagoProceso').hidden = false;
    $('#pagoEstado').textContent = 'Conectando con el banco (simulado)…';
    setTimeout(() => {
      dlgPago.classList.add('aceptado'); b.classList.remove('cargando'); b.textContent = 'Aceptado';
      $('#pagoEstado').textContent = 'Pago simulado aceptado. Enviando tu pedido…';
      setTimeout(() => { pagando = false; dlgPago.close('ok'); enviar(true); }, q ? 0 : 700);
    }, q ? 0 : 1200);
  });

  // ---------------------------------------------------------------- confirmación: el pedido ha llegado a la barra
  // Solo se enseña cuando el canal ha aceptado el pedido (si no, enviar() ya ha dicho que no ha salido).
  const dlgOk = $('#confirmacion');
  let ultimo = null;
  const METODOS = { tarjeta: 'tarjeta', bizum: 'Bizum', wallet: 'Apple Pay / Google Pay' };
  function abreConfirmacion() {
    if (!ultimo) return;
    const p = ultimo;
    $('#okSub').textContent = p.mesa === 'barra' ? 'Ya lo tienen en la barra. Te avisan para recogerlo.' : `Ya lo tienen en la barra. Te lo llevan a la mesa\u00a0${p.mesa}.`;
    $('#okCodigo').textContent = p.codigo;
    const ul = $('#okLineas'); ul.innerHTML = '';
    p.lineas.forEach((l, i) => {
      const li = document.createElement('li'); li.style.setProperty('--i', i);
      if (l.foto) { const im = document.createElement('img'); im.src = P.foto(l.foto); im.alt = ''; im.width = 40; im.height = 40; im.decoding = 'async'; li.append(im); }
      const tx = document.createElement('span'); tx.className = 'ok-l-tx'; tx.textContent = `${l.cant} × ${l.nombre}`;
      if (l.eleccion) { const e = document.createElement('small'); e.textContent = l.eleccion; tx.append(e); }
      const pr = document.createElement('span'); pr.className = 'ok-l-pr'; pr.textContent = l.importe != null ? MC.euros(l.importe) : '';
      li.append(tx, pr); ul.append(li);
    });
    $('#okHora').textContent = `Enviado a las ${new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date(p.ts))}`;
    $('#okTotal').textContent = MC.euros(p.total);
    $('#okPago').textContent = p.pago === 'movil'
      ? `Pago simulado con ${METODOS[p.metodo] || 'el móvil'}: es una demostración, no se ha cobrado nada.`
      : p.mesa === 'barra' ? 'Pagas en efectivo en la barra al recogerlo.' : 'Pagas en efectivo al camarero cuando te lo traiga.';
    if (!dlgOk.open) dlgOk.showModal();
    setTimeout(() => $('#okCuerpo').focus({ preventScroll: true }), 50);
  }
  $('#okMas').addEventListener('click', () => { dlgOk.close(); $('#carta').scrollIntoView({ behavior: reducido() ? 'auto' : 'smooth' }); });
  dlgOk.addEventListener('click', (e) => { if (e.target === dlgOk) dlgOk.close(); });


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
  carga().finally(abreDesdeHash);

  // para el asistente y las pruebas
  window.MCWeb = { anadir, anadeLinea, quitaUno, fijaLinea, abreFicha, abrePedido, abreConfirmacion, ultimo: () => ultimo, F: () => F, carro: () => carro, mesa: () => mesa, enlace, totalCarro, cuantos };
})();
