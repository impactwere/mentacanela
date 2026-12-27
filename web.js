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
  // el almacén va por su nombre: con las cookies bloqueadas, solo mencionar localStorage ya da error y dejaba la página sin carta
  const lee = (k, d, s = 'localStorage') => { try { const v = window[s].getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } };
  const guarda = (k, v, s = 'localStorage') => { try { window[s].setItem(k, JSON.stringify(v)); } catch (_) { /* sin almacenamiento */ } };
  const reducido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let F = F0;

  // ---------------------------------------------------------------- avisos cortos
  let tToast = 0;
  function aviso(txt) { const t = $('#toast'); t.classList.toggle('movimiento', /^(Añadido|Quitado):/.test(txt)); t.textContent = txt; t.hidden = false; clearTimeout(tToast); tToast = setTimeout(() => { t.hidden = true; }, 2800); }

  // ---------------------------------------------------------------- mesa (?mesa=4 desde el QR)
  // En la versión real el QR lleva además la clave de su mesa (?mesa=4#k=…) y sin ella la base de datos no acepta el pedido. Va detrás
  // de «#» para que no llegue al alojamiento, y se quita de la dirección para que no se comparta sin querer al pasar el enlace.
  const REAL = enlace.modo === 'supabase'; let claveMesa = null;
  function leeMesa() {
    const k = REAL ? (/^#k=([0-9a-f]{32})$/.exec(location.hash) || [])[1] : null;
    const u = new URLSearchParams(location.search).get('mesa');
    if (u !== null) {
      const v = u === 'barra' ? 'barra' : Math.floor(Number(u));
      if (v === 'barra' || (v >= 1 && v <= 80)) {
        if (!REAL) { guarda('mc-mesa', { v, ts: Date.now() }, 'sessionStorage'); return v; }
        if (k) {
          claveMesa = k; guarda('mc-mesa', { v, k, ts: Date.now() }, 'sessionStorage');
          if ((lee('mc-mesa', null, 'sessionStorage') || {}).k === k) history.replaceState(null, '', location.pathname + location.search); // si no se ha podido guardar, se deja: al recargar hará falta
          return v;
        }
      }
    }
    const s = lee('mc-mesa', null, 'sessionStorage');
    if (!s || !(Date.now() - s.ts < 6 * 3600e3) || (REAL && (!s.k || (u !== null && String(s.v) !== u)))) return null;
    claveMesa = s.k || null; return s.v;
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
    $$('.bloque[data-sec]').forEach((s) => { const sec = F.secciones.find((x) => x.id === s.dataset.sec); s.classList.toggle('fuera', !!MC.fueraDeHora(sec)); });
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
  // Quien escribe una frase («quiero un crepe de cuatro quesos») busca lo mismo que quien escribe dos palabras.
  const VACIAS = new Set('a al algo alguna alguno con cual cuales de del dame el en es esa ese eso hay la las lo los me mi muy ni nos o para pero plato plus pon ponme por porfa favor que quiero queremos quisiera se si sin su te tenei teneis tiene tienes tienen un una unas unos y ya'.split(' '));
  // Palabras con las que se busca una parte de la carta aunque no salgan en el nombre del producto («postres», «bebidas», «zumos»…).
  const BUSCA_SEC = { dulces: 'dulce postre merienda', salados: 'salado', picar: 'picar picoteo tapa racion compartir', copas: 'copa cubata combinado alcohol', zumos: 'zumo bebida', batidos: 'bebida', calientes: 'bebida caliente', bebidas: 'bebida' };
  const BUSCA_ID = { 'tercio-mahou': 'cerveza', alhambra: 'cerveza', 'arriaca-ipa': 'cerveza', 'arriaca-rubia': 'cerveza', verdejo: 'vino', ribera: 'vino', 'croissant-dulce': 'croissant cruasan', 'crepe-platano': 'crepe', 'crepe-manzana': 'crepe', 'crepe-almendras': 'crepe' };
  // «croissants» = «croissant», «cafés» = «café»; y se mira por el principio de la palabra: «dulce» no es «agridulce»
  const raiz = (w) => (w.length > 2 ? w.replace(/([rnldzjh])es$|([^su])s$/, '$1$2') : w);
  const casa = (texto, w) => { const r = raiz(w); return r.length < 3 ? texto.includes(` ${r} `) || texto.includes(` ${r}s `) : texto.includes(` ${r}`); };
  const SIN_NADA = $('#sinResultados').textContent;
  function filtra() {
    const LARGO = 120, escrito = $('#buscar').value; const q = MC.norm(escrito.slice(0, LARGO)); // un texto enorme pegado congelaba la página
    const utiles = q.split(' ').filter((w) => !VACIAS.has(w)); const palabras = utiles.length && !/\bsin\b/.test(q) ? utiles : q.split(' ');
    const opciones = (p) => (p.grupos || []).flatMap((g) => (MC.grupo(F, g)?.items || []).map((it) => it.nombre));
    const textos = new Map(MC.platos(F).map((p) => [p.id, ` ${MC.norm([p.nombre, p.corto, p.desc, ...(p.claves || []), ...opciones(p), BUSCA_SEC[p.sec], BUSCA_ID[p.id], ...(p.etiquetas || []).map((e) => F.etiquetas?.[e]?.txt || '')].filter(Boolean).join(' '))} `]));
    const cuantas = (id) => palabras.filter((w) => casa(textos.get(id), w)).length;
    // si nada lo tiene todo, vale lo que más se acerca, siempre que coincidan dos palabras o más
    // («cerveza nachos» son dos productos: si todas las palabras existen por separado, salen los de cada una)
    // (con una dieta o una alergia de por medio, nunca: enseñaría como válido algo que no lo es)
    const dieta = /\b(sin|gluten|celiac\w*|lactosa|leche|alerg\w*|intoleran\w*|vegan\w*|vegetarian\w*|huevo|frutos|nueces)\b/.test(q); const mejor = q && !dieta && escrito.length <= LARGO ? Math.max(0, ...[...textos.keys()].map(cuantas)) : 0; const pide = mejor >= 2 ? mejor : q && !dieta && palabras.length > 1 && palabras.every((w) => w.length > 2 && [...textos.values()].some((x) => casa(x, w))) ? 1 : palabras.length;
    let hay = 0;
    $$('#cartaBloques .bloque').forEach((s) => {
      let n = 0;
      $$('[data-id]', s).forEach((el) => {
        if (!textos.has(el.dataset.id)) return;
        const si = !q || cuantas(el.dataset.id) >= pide;
        el.classList.toggle('oculto-busqueda', !si); if (si) n++;
      });
      s.classList.toggle('oculto-busqueda', !n); hay += n;
    });
    $('#sinResultados').hidden = $('#buscaAsis').hidden = !q || hay > 0;
    // quien busca por una alergia: ni «no hay nada con ese nombre» ni una lista que parezca una garantía
    const alergia = /\b(sin|gluten|celiac\w*|lactosa|alerg\w*|intoleran\w*|trazas|frutos secos)\b/.test(q);
    $('#sinResultados').textContent = alergia ? 'Para alergias e intolerancias, pide la carta de alérgenos en barra antes de pedir.' : SIN_NADA;
    $('#cuantosHay').hidden = !q || !hay; $('#cuantosHay').textContent = q && hay ? `${hay} ${hay === 1 ? 'producto' : 'productos'} con «${escrito.trim().slice(0, 40)}»${alergia ? '. Si tienes alergia, pide antes la carta de alérgenos en barra' : ''}` : '';
  }

  // ---------------------------------------------------------------- carrito
  const CARRO = 'mc-carrito';
  const leeCarro = () => { const v = lee(CARRO, []); return (Array.isArray(v) ? v : []).filter((l) => l && typeof l.id === 'string' && l.cant >= 1 && l.cant <= 20).map((l) => Object.assign({}, l, { cant: Math.floor(l.cant), sel: l.sel && typeof l.sel === 'object' ? l.sel : {}, nota: typeof l.nota === 'string' ? l.nota : '' })); };
  let carro = leeCarro();
  // otra pestaña del mismo móvil ha cambiado o enviado el pedido: aquí se ve igual y no se manda dos veces
  window.addEventListener('storage', (e) => { if (e.key !== CARRO || enviando) return; carro = leeCarro(); pintaContador(); pintaMas(); if (dlgPedido.open) pintaPedido(); });
  const claveLinea = (l) => JSON.stringify([l.id, l.sel || {}, l.nota || '']);
  /** Lo que queda en la bolsa cuando el pedido ya ha salido: lo que se haya añadido mientras se enviaba (o se pagaba) no se pierde. */
  function quitaEnviado(enviado) {
    const clave = (l) => JSON.stringify([l.id, l.sel, l.nota || '']), v = Array.isArray(enviado) ? carro.map((l) => Object.assign({}, l)) : [];
    for (const e of enviado || []) { const l = v.find((x) => x.cant > 0 && clave(x) === clave(e)); if (l) l.cant -= e.cant; }
    carro = v.filter((l) => l.cant > 0); guardaCarro();
  }
  function guardaCarro() { guarda(CARRO, carro); pintaContador(); pintaMas(); }
  function lineasValidas() { return carro.map((l) => ({ l, r: MC.validaLinea(F, l) })); }
  let enviando = false;
  /** El botón dice que se paga y cuánto (art. 98.2 de la Ley de Consumidores): «Enviar pedido» no bastaba. */
  const textoPedir = () => (carro.length ? `Pedir y pagar ${MC.euros(totalCarro())}` : 'Pedir y pagar');
  function totalCarro() { return MC.redondea(lineasValidas().reduce((s, x) => s + (x.r.ok ? x.r.linea.importe : 0), 0)); }
  function pintaContador() {
    const n = carro.reduce((s, l) => s + l.cant, 0);
    const c = $('#cuentaPedido'); c.textContent = n; c.hidden = !n;
    $('#btnPedido').setAttribute('aria-label', n ? `Ver mi pedido: ${n} ${n === 1 ? 'cosa' : 'cosas'}` : 'Ver mi pedido');
    const barra = $('#barraPedido'); barra.hidden = !n;
    document.body.classList.toggle('con-barra', !!n);
    pintaChica(document.body.classList.contains('volando') ? 420 : 0);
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
    document.body.classList.toggle('volando', !!origenAnadir && !reducido()); guardaCarro(); document.body.classList.remove('volando');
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
  // previo: lo que ya se le ha dicho al asistente ({ cant, sel, nota }), para no tener que repetirlo en la ficha
  function abreFicha(id, origen, previo) {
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
    $('#fichaNota').value = previo?.nota || '';
    if (previo) { fichaCant = Math.max(1, Math.min(20, previo.cant || 1)); for (const [gid, ids] of Object.entries(previo.sel || {})) for (const inp of g.querySelectorAll('input')) if (inp.name === `g-${gid}` && ids.includes(inp.value)) inp.checked = true; }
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
    // la foto sigue a lo elegido (pan integral, guacamole, sabor…): cambia al momento con un pop corto
    const im = $('#fichaFoto img');
    if (im && fichaP.variantes) {
      const src = P.foto(MC.fotoSel(fichaP, selFicha()));
      if (im.dataset.pedida !== src && im.getAttribute('src') !== src) {
        im.dataset.pedida = src;
        const pre = new Image(); pre.src = src;
        (pre.decode ? pre.decode() : Promise.resolve()).catch(() => {}).then(() => {
          if (im.dataset.pedida !== src) return; // ya se eligió otra cosa
          im.src = src; im.classList.remove('cambia'); void im.offsetWidth; im.classList.add('cambia');
        });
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
        e.textContent = gr.tipo === 'uno' ? /^¿/.test(gr.nombre) ? 'Elige una opción para seguir.' : `Elige una opción de ${gr.nombre.toLowerCase()} para seguir.` : `Elige al menos ${gr.min} para seguir.`;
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
  // La bandeja (bandeja.js): los productos exactos del pedido, recortados, apoyados en una bandeja de madera.
  const enBandeja = () => carro.map((l) => ({ l, p: MC.plato(F, l.id) })).filter((x) => x.p && x.p.foto)
    .map(({ l, p }) => ({ k: claveLinea(l), id: l.id, foto: MC.fotoSel(p, l.sel), cant: l.cant }));
  let grande = null, chica = null;
  function pintaBandeja() {
    const b = $('#bandeja'); if (!b || !window.MCBandeja) return;
    const ls = enBandeja(); b.hidden = !ls.length;
    grande = grande || MCBandeja.crea(b, { max: 9 });
    grande.pon(ls, { retardo: grande.cosas.size ? 0 : 180 });
  }
  function pintaChica(retardo) { // la de la barra de abajo: se va llenando mientras eliges
    const b = $('#barraBandeja'); if (!b || !window.MCBandeja) return;
    chica = chica || MCBandeja.crea(b, { max: 6, mini: true, cabeza: 0.16 });
    chica.pon(enBandeja(), { retardo });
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
    $('#pedidoResumen').textContent = vacio ? '' : `${cosas} · ${mesa ? (mesa === 'barra' ? 'en la barra' : `mesa ${mesa}`) : REAL ? 'escanea el QR de tu mesa' : 'elige tu mesa'}`;
    $('#pedidoCuantos').textContent = vacio ? '' : cosas;
    // mesa
    const fija = $('#mesaFija');
    if (mesa) { fija.hidden = false; fija.textContent = mesa === 'barra' ? 'Estás en la barra' : `Mesa ${mesa} · te lo llevamos aquí`; $('#mesaElegir').hidden = true; }
    else if (REAL) { fija.hidden = false; fija.textContent = 'Para pedir, escanea el QR de tu mesa con la cámara del móvil. Lo que has elegido no se pierde.'; $('#mesaElegir').hidden = true; }
    else { fija.hidden = true; $('#mesaElegir').hidden = false; opcionesMesa(); }
    // pagos disponibles
    $$('#pagos input').forEach((i) => { const ok = !!(F.pagos || {})[i.value] && !(i.value === 'movil' && REAL && !pasarela.activa); /* sin pasarela no se ofrece */ i.disabled = !ok; i.closest('.pago').hidden = !ok; if (!ok) i.checked = false; });
    const vp = lineasValidas();
    $('#avisoAlcohol').hidden = !vp.some((x) => x.r.ok && x.r.linea.alcohol);
    const e = MC.estado(F);
    const ah = $('#avisoHorario');
    ah.hidden = e.abierto;
    if (!e.abierto) ah.textContent = `Ahora el local está cerrado${e.abre ? ` (abre ${e.abre})` : ''}. ${enlace.modo === 'supabase' ? 'Podrás pedir cuando abra.' : 'En esta demostración puedes probar el pedido igualmente.'}`;
    $('#pedidoTotal').textContent = MC.euros(totalCarro()); if (!enviando) $('#pedidoEnviar').textContent = textoPedir();
  }
  function abrePedido() { $('#pedidoError').hidden = true; pintaPedido(); if (!dlgPedido.open) dlgPedido.showModal(); }
  $('#btnPedido').addEventListener('click', abrePedido);
  $('#barraBtn').addEventListener('click', abrePedido);
  $('#irCarta').addEventListener('click', () => { dlgPedido.close(); $('#carta').scrollIntoView({ behavior: reducido() ? 'auto' : 'smooth' }); });
  dlgPedido.addEventListener('click', (e) => { if (e.target === dlgPedido) dlgPedido.close('cancelar'); });
  $('#pagos').addEventListener('change', () => { $('#pagos').classList.remove('falta'); const e = $('#pedidoError'); if (e.textContent === 'Elige cómo vas a pagar') e.hidden = true; });
  // se guarda por si recarga mientras se envía. Mismo id y código al reintentar el mismo pedido (si el primero llegó y se perdió la respuesta, el panel no lo duplica)
  let intento = lee('mc-intento', null);
  if (intento && !(Date.now() - intento.ts < 15 * 60e3)) { intento = null; guarda('mc-intento', null); } // lleva las notas del pedido: al caducar se borra
  $('#mesaSelect').addEventListener('change', () => { $('#mesaSelect').removeAttribute('aria-invalid'); const e = $('#pedidoError'); if (e.textContent === 'Elige tu mesa') e.hidden = true; });
  $('#mesaSelect').addEventListener('change', () => { const v = $('#mesaSelect').value, n = carro.reduce((t, l) => t + l.cant, 0); if (n) $('#pedidoResumen').textContent = `${n} ${n === 1 ? 'producto' : 'productos'} · ${v === 'barra' ? 'en la barra' : v ? `mesa ${v}` : 'elige tu mesa'}`; });
  // la cabecera de «Mi pedido» se separa del contenido con una línea solo cuando hay algo debajo
  $('#pedido .hoja-cuerpo').addEventListener('scroll', (e) => { $('#pedido .hoja-cab').classList.toggle('con-borde', e.currentTarget.scrollTop > 4); }, { passive: true });
  async function enviar(pagoDemo) {
    if (enviando) return;
    const err = $('#pedidoError'); err.hidden = true;
    const mesaElegida = mesa || ($('#mesaSelect').value === 'barra' ? 'barra' : Number($('#mesaSelect').value) || null);
    if (cobro) { miraCobro(''); return; } // hay un pedido a medio pagar: primero, saber qué ha sido de él
    let pago = ($('#pagos input:checked') || {}).value || null;
    if (REAL && !mesa && carro.length) { err.textContent = 'Para pedir, escanea el QR de tu mesa con la cámara del móvil. Si no puedes, pídeselo al camarero.'; err.hidden = false; return; }
    const r = MC.validaPedido(F, { mesa: mesaElegida, pago, nota: $('#pedidoNota').value, lineas: carro });
    if (!r.ok) {
      err.textContent = r.errores[0]; err.hidden = false;
      // sin mesa no se puede llevar el pedido: se señala el desplegable y se lleva el foco allí
      if (!mesaElegida && !$('#mesaElegir').hidden) { const s = $('#mesaSelect'); s.setAttribute('aria-invalid', 'true'); s.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); s.focus({ preventScroll: true }); }
      // sin forma de pago: en el móvil las opciones quedaban debajo, fuera de la vista; se llevan arriba (con su pregunta) y se marcan
      else if (!pago && carro.length) { const c = $('#pagos'); c.classList.add('falta'); c.closest('fieldset').scrollIntoView({ block: 'start', behavior: reducido() ? 'auto' : 'smooth' }); $('input', c).focus({ preventScroll: true }); }
      return;
    }
    if (pago === 'movil' && !pagoDemo && !REAL) { abrePago(r.pedido.total); return; } // en la versión real no se simula nada (P19): se va al banco
    enviando = true; const enviado = carro.map((l) => Object.assign({}, l));
    const btn = $('#pedidoEnviar'); btn.disabled = true; btn.classList.add('cargando'); btn.textContent = 'Enviando…';
    try {
      const metodo = pagoDemo ? (($('input[name="metodo"]:checked') || {}).value || 'tarjeta') : '';
      const real = enlace.modo === 'supabase', nota = r.pedido.nota || '';
      const firma = real ? JSON.stringify([r.pedido.mesa, r.pedido.lineas.map((l) => [l.id, l.cant, l.sel, l.nota])]) : JSON.stringify([r.pedido, pagoDemo, metodo]);
      // en la versión real el id se mantiene aunque cambie el pedido: si el anterior sí llegó, el servidor lo dice en vez de apuntar dos
      if (!intento || !intento.id || !(Date.now() - intento.ts < 15 * 60e3) || (!real && intento.firma !== firma)) intento = { firma, nota, id: MC.uuid(), codigo: MC.codigo(), ts: Date.now() };
      const otro = !!intento.otro || intento.firma !== firma || !!(nota && nota !== intento.nota); // se recuerda: con dos respuestas perdidas ya no se sabe cuál llegó
      Object.assign(intento, { firma, nota, otro }); guarda('mc-intento', intento);
      const res = await enlace.enviarPedido(Object.assign({}, r.pedido, { pagoDemo: !!pagoDemo, metodo, id: intento.id, codigo: intento.codigo, clave: claveMesa }));
      if (res.repetido && res.esperando && otro) { intento = null; enviando = false; return await enviar(pagoDemo); } // el anterior se iba a pagar con el móvil y la barra no lo ha visto: caduca solo y va el de ahora
      if (res.repetido && res.esperando && pago !== 'movil') await enlace.pago.aEfectivo(res); // igual, pero ahora lo paga en efectivo: hasta esto la barra no lo ve
      if (res.repetido && !res.esperando && REAL && !otro) pago = res.pagado ? 'movil' : 'efectivo'; // ya estaba en la barra: no se cobra otra vez
      const alCobro = REAL && pago === 'movil' && !res.pagado;
      intento = null; guarda('mc-intento', null);
      if (res.repetido && otro) { err.textContent = `Tu pedido anterior sí llegó a la barra (código ${res.codigo}, ${MC.euros(res.total)}). Lo de ahora no se ha enviado: deja solo lo que quieras añadir y vuelve a enviarlo.`; err.hidden = false; return; }
      ultimo = { codigo: res.codigo, mesa: r.pedido.mesa, total: res.total ?? r.pedido.total, pago, cobrado: !!res.pagado, pagoDemo: !!pagoDemo, metodo, lineas: r.pedido.lineas.map((l, i) => ({ k: `${l.id}-${i}`, id: l.id, cant: l.cant, nombre: l.nombre, eleccion: l.eleccion, importe: l.importe, foto: MC.fotoSel(MC.plato(F, l.id), l.sel) })), ts: Date.now() };
      // el pedido está guardado, pero la barra no lo ve hasta que el banco confirme el cobro: ni se vacía la bolsa ni se dice «enviado»
      if (alCobro) { cobro = Object.assign({ id: res.id, token: res.token, enviado }, ultimo); guarda(COBRO, cobro); await alBanco(); return; }
      quitaEnviado(enviado); $('#pedidoNota').value = '';
      if (!mesa && mesaElegida) { mesa = mesaElegida; guarda('mc-mesa', { v: mesa, ts: Date.now() }, 'sessionStorage'); pintaMesa(); pintaContador(); }
      dlgPedido.close('ok');
      abreConfirmacion();
    } catch (e) {
      if (e && e.motivo) { intento = null; guarda('mc-intento', null); await carga().catch(() => {}); pintaPedido(); err.textContent = `${e.message}.`; }
      else err.textContent = 'No se ha podido enviar el pedido. Comprueba la conexión y vuelve a intentarlo; si sigue fallando, pídeselo al camarero.';
      err.hidden = false;
    } finally { enviando = false; btn.disabled = false; btn.classList.remove('cargando'); btn.textContent = textoPedir(); }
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

  // ---------------------------------------------------------------- pago de verdad (Redsys): la tarjeta se escribe en la página del banco
  // Quien dice si se ha cobrado es la base de datos, con la firma del banco. La dirección con la que se vuelve («?pago=ok») no se cree.
  const COBRO = 'mc-cobro', dlgCobro = $('#cobro'); let pasarela = { activa: false }, mirando = 0, turno = 0;
  let cobro = lee(COBRO, null); if (cobro && !(REAL && cobro.id && Date.now() - cobro.ts < 40 * 60e3)) { cobro = null; guarda(COBRO, null); }
  const MOTIVO_BANCO = { 101: 'La tarjeta está caducada', 116: 'No hay saldo suficiente', 129: 'El código de seguridad (CVV) no es correcto', 184: 'No se ha confirmado el pago en tu banco', 191: 'La fecha de caducidad no es correcta', 195: 'No se ha confirmado el pago en tu banco', 9915: 'Has cancelado el pago' };
  function pintaCobro(como, titulo, texto, otra = 'Probar otra vez') {
    dlgCobro.dataset.como = como; const espera = como !== 'no'; // «espera», «tarda» (se puede cerrar y se sigue mirando) o «no»
    $('#cobroTitulo').textContent = titulo; $('#cobroSub').textContent = `Pedido ${cobro.codigo} · ${MC.euros(cobro.total)}`; $('#cobroEstado').textContent = texto;
    $('#cobroProceso').hidden = !espera; $('#cobroPie').hidden = espera; $('#cobroCambia').hidden = como === 'espera'; $('#cobroCambia').textContent = espera ? 'Ver la carta' : 'Cambiar el pedido'; $('#cobroOtra').textContent = otra; $('#cobroEfectivo').hidden = !(F.pagos || {}).efectivo;
    if (dlgPedido.open) dlgPedido.close('ok'); if (!dlgCobro.open) dlgCobro.showModal();
  }
  function cobrado(v) { // ya está en la barra: pagado, o para pagar en efectivo
    if (!cobro) return; turno++; clearTimeout(mirando); ultimo = Object.assign({}, cobro, { pago: v.pagado ? 'movil' : 'efectivo', cobrado: !!v.pagado, prueba: !!v.prueba, ts: Date.now() }); delete ultimo.token; delete ultimo.enviado;
    const { enviado } = cobro; cobro = null; guarda(COBRO, null); quitaEnviado(enviado); $('#pedidoNota').value = ''; pintaContador(); if (dlgCobro.open) dlgCobro.close('ok'); abreConfirmacion();
  }
  function anulado(v) { // la barra lo ha anulado mientras se pagaba: decir «ya lo tienen en la barra» sería mentira
    const cod = cobro.codigo; turno++; clearTimeout(mirando); cobro = null; guarda(COBRO, null); if (dlgCobro.open) dlgCobro.close('cancelar'); abrePedido();
    const e = $('#pedidoError'); e.textContent = `La barra ha anulado tu pedido ${cod}.${v.pagado ? ' Como ya estaba pagado, te devuelven el dinero.' : ''} Pregunta al camarero antes de volver a pedir.`; e.hidden = false;
  }
  async function alBanco() {
    turno++; clearTimeout(mirando); pintaCobro('espera', 'Abriendo la página del banco', 'Pagas en la página segura del banco y vuelves aquí.');
    try {
      const r = await enlace.pago.abre(cobro); if (r.pagado) { cobrado({ pagado: true }); return; }
      if (!/^https:\/\/sis(-t)?\.redsys\.es(:25443)?\/sis\/realizarPago$/.test(r.url)) throw new Error('dirección no válida');
      const f = document.createElement('form'); f.method = 'post'; f.action = r.url; f.hidden = true; for (const [k, v] of Object.entries(r.campos)) { const i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = v; f.append(i); }
      document.body.append(f); f.submit(); f.remove();
    } catch (e) { pintaCobro('no', 'No se ha abierto la página del banco', e && e.motivo ? `${e.message}.` : 'Comprueba la conexión y prueba otra vez. No se ha cobrado nada.'); }
  }
  /** Al volver del banco (o al volver a abrir la carta con un pedido a medio pagar): pregunta hasta saber si se ha cobrado, también con el «sin pagar» a la vista. */
  function miraCobro(dice) {
    if (!cobro) return; const t0 = Date.now(), yo = ++turno; let dicho = ''; clearTimeout(mirando);
    const di = (clave, ...que) => { if (dicho !== clave) { dicho = clave; pintaCobro(...que); } }; // solo cuando cambia: ni se mueve el foco ni se lee dos veces
    const pregunta = async () => {
      let v = null; try { v = await enlace.pago.mira(cobro); } catch (_) { /* sin red: se vuelve a preguntar */ }
      if (!cobro || yo !== turno) return; const van = Date.now() - t0, banco = (v && v.banco) || {};
      if (v && v.estado === 'cancelado') { anulado(v); return; }
      if (v && v.esperando === false) { cobrado(v); return; }
      if (banco.estado === 'denegado') di('denegado', 'no', 'No se ha cobrado', `${MOTIVO_BANCO[Number(banco.respuesta)] || 'El banco no lo ha autorizado'}. Tu pedido aún no ha llegado a la barra.`);
      else if (v && !banco.estado) di('sin', 'no', 'Tu pedido está sin pagar', 'Aún no ha llegado a la barra. Puedes pagarlo ahora o en efectivo.', 'Pagar ahora');
      else if (v && dice !== 'ok' && van > 8000) di('sin', 'no', dice === 'ko' ? 'No se ha cobrado' : 'Tu pedido está sin pagar', 'Aún no ha llegado a la barra. Si acabas de pagar, espera un momento: se sigue comprobando. Si no, págalo ahora o en efectivo.', 'Pagar ahora'); // el aviso del banco puede tardar
      else if (van > 45000) di(v ? 'tarda' : 'red', 'tarda', v ? 'El banco aún no lo ha confirmado' : 'No se puede comprobar el pago', `${v ? '' : 'No hay conexión. '}Si ya has pagado, no pagues otra vez: enseña el pedido ${cobro.codigo} en la barra y lo miran contigo. Aquí se sigue comprobando.`);
      mirando = setTimeout(pregunta, van > 45000 || dicho ? 5000 : 1500);
    };
    pintaCobro('espera', 'Comprobando tu pago', 'Tarda unos segundos. No cierres esta página.'); pregunta();
  }
  if (REAL) {
    enlace.pago.estado().then((p) => { pasarela = { activa: p.activa === true, prueba: p.prueba === true }; $('#pagos input[value=movil]').closest('.pago').querySelector('small').textContent = pasarela.prueba ? 'PRUEBA: no se cobra nada.' : 'Pagas ahora, en la página segura del banco.'; if (dlgPedido.open) pintaPedido(); }).catch(() => {});
    $('#cobroOtra').addEventListener('click', alBanco);
    $('#cobroEfectivo').addEventListener('click', async () => { const b = $('#cobroEfectivo'); b.disabled = true; try { cobrado(await enlace.pago.aEfectivo(cobro)); } catch (e) { $('#cobroEstado').textContent = e && e.motivo ? `${e.message}.` : 'No se ha podido enviar. Comprueba la conexión y vuelve a pulsar.'; } b.disabled = false; });
    $('#cobroCambia').addEventListener('click', () => { if (dlgCobro.dataset.como === 'tarda') { dlgCobro.close('luego'); return; } turno++; clearTimeout(mirando); cobro = null; guarda(COBRO, null); dlgCobro.close('cancelar'); abrePedido(); }); // ese pedido no llega a la barra: caduca solo
    dlgCobro.addEventListener('cancel', (e) => e.preventDefault()); // Esc o «atrás» no dejan a nadie sin saber si ha pagado
    const q = new URLSearchParams(location.search), dice = q.get('pago');
    if (dice) { // el banco puede devolver el resultado firmado en la dirección: vale por si su aviso se retrasa. Y la dirección se limpia
      const campos = {}; for (const k of ['Ds_SignatureVersion', 'Ds_MerchantParameters', 'Ds_Signature']) if (q.get(k)) campos[k] = q.get(k);
      if (campos.Ds_Signature) enlace.pago.vuelta(campos).catch(() => {}); history.replaceState(null, '', location.pathname);
    }
    if (cobro) setTimeout(() => miraCobro(dice === 'ok' ? 'ok' : dice === 'ko' ? 'ko' : ''), 0);
    window.addEventListener('pageshow', (e) => { if (e.persisted && cobro) miraCobro(''); }); // «atrás» desde el banco: la página vuelve como estaba
  }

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
      const tx = document.createElement('span'); tx.className = 'ok-l-tx'; tx.textContent = `${l.cant}\u00a0${l.nombre}`;
      if (l.eleccion) { const e = document.createElement('small'); e.textContent = l.eleccion; tx.append(e); }
      const pr = document.createElement('span'); pr.className = 'ok-l-pr'; pr.textContent = l.importe != null ? MC.euros(l.importe) : '';
      li.append(tx, pr); ul.append(li);
    });
    $('#okHora').textContent = `Enviado a las ${new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date(p.ts))}`;
    $('#okTotal').textContent = MC.euros(p.total);
    $('#okPago').textContent = p.cobrado ? (p.prueba ? 'Pago de prueba: el banco lo ha aceptado, pero no se ha cobrado nada.' : 'Ya está pagado: el banco lo ha confirmado.') : p.pago === 'movil'
      ? `Pago simulado con ${METODOS[p.metodo] || 'el móvil'}: es una demostración, no se ha cobrado nada.`
      : p.mesa === 'barra' ? 'Pagas en efectivo en la barra al recogerlo.' : 'Pagas en efectivo al camarero cuando te lo traiga.';
    $('#okCartel').textContent = p.mesa === 'barra' ? 'Barra' : String(p.mesa); $('#okCartelT').hidden = p.mesa === 'barra';
    if (!dlgOk.open) dlgOk.showModal();
    // la bandeja llega a la mesa con lo que has pedido y, cuando se para, sale el tique
    if (window.MCBandeja) {
      const eb = $('#okBandeja'); eb.textContent = ''; const conFoto = p.lineas.filter((l) => l.foto); eb.hidden = !conFoto.length;
      MCBandeja.crea(eb, { max: 9, quieta: true, zona: $('.ok-escena') }).pon(conFoto);
    }
    dlgOk.classList.remove('llega'); void dlgOk.offsetWidth; dlgOk.classList.add('llega');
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
    $('#pieTel').href = $('#dTel').href; $('#pieTel').textContent = F.telefono; $('#pieDir').textContent = `${F.direccion} · ${F.ciudad}`;
    const panel = $('.demo-franja a'); if (panel && cfg.panel) panel.href = cfg.panel;
  }
  const cab = $('#cab'), portada = $('#inicio');
  if ('IntersectionObserver' in window) new IntersectionObserver(([x]) => cab.classList.toggle('solida', !x.isIntersecting), { rootMargin: '-80px 0px 0px 0px' }).observe(portada);
  $('#buscar').addEventListener('input', filtra);
  // Con una búsqueda puesta, «Zumos» lleva a una parte escondida y la página se iba arriba del todo: quien toca una sección quiere verla
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]'), s = a && a.hash.length > 1 && document.getElementById(a.hash.slice(1));
    if (!s || !s.closest('.oculto-busqueda')) return;
    // la carta entera vuelve a aparecer y todo cambia de sitio: se coloca primero (offsetHeight) y se salta sin animación (con ella se pasaba de largo)
    e.preventDefault(); $('#buscar').value = ''; filtra(); void s.offsetHeight; s.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, true);
  // Intro dentro de la ficha o de «Mi pedido» cerraba la ventana sin añadir ni enviar nada: ahora guarda la nota y esconde el teclado
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches?.('dialog form[method="dialog"] input')) return; e.preventDefault();
    if (/^(radio|checkbox)$/.test(e.target.type)) e.target.click(); else if (matchMedia('(pointer: coarse)').matches) e.target.blur();
  });
  // Intro (o «Buscar» en el teclado del móvil): se esconde el teclado y se va a lo encontrado
  $('#buscar').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.value.trim()) return; e.preventDefault();
    const b = $('#cartaBloques .bloque:not(.oculto-busqueda)'); if (!b) return;
    e.target.blur(); b.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  $('#buscaAsis').addEventListener('click', () => { const x = $('#buscar').value.trim().slice(0, 120); if (window.MCAsistente) window.MCAsistente.abrir(x.split(/\s+/).length > 3 ? x : `¿Tenéis ${x}?`); });
  function abreDesdeHash() { const m = /^#plato-([a-z0-9-]+)$/.exec(location.hash); if (m && MC.plato(F, m[1])) abreFicha(m[1]); }
  window.addEventListener('hashchange', abreDesdeHash);
  // escanear otra vez el QR en la misma pestaña solo cambia lo de detrás de «#»: hay que volver a leer la mesa
  if (REAL) {
    window.addEventListener('hashchange', () => { if (location.hash.startsWith('#k=')) { mesa = leeMesa(); pintaMesa(); pintaPedido(); } });
    $('#comoMesa').textContent = 'Escanea su QR: así sabemos dónde estás y te lo llevamos sin preguntar.'; $('#comoQR').textContent = 'Apunta con la cámara del móvil y la carta se abre sabiendo tu mesa.';
  }

  async function carga() {
    const parche = await enlace.cargarCarta();
    if (parche) { const C = enlace.modo === 'supabase' ? parche : MC.aplicaParche(F0, parche); if (MC.cartaValida(C) && JSON.stringify(C) !== JSON.stringify(F)) { F = C; pintaCarta(); pintaMesa(); pintaContador(); if (dlgPedido.open) pintaPedido(); } }
  }
  // en la versión real la carta puede cambiar con la página abierta (agotados, precios): se vuelve a mirar
  if (enlace.modo === 'supabase') { setInterval(() => { if (!document.hidden) carga(); }, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) carga(); }); }
  enlace.alCambiarCarta((parche) => { const C = MC.aplicaParche(F0, parche); if (MC.cartaValida(C)) { F = C; pintaCarta(); pintaMesa(); pintaContador(); if (dlgPedido.open) pintaPedido(); } });

  datos(); pintaMesa(); pintaContador(); pintaMas(); observaSaltos(); pintaHorario(); filtra();
  setInterval(pintaHorario, 60000);
  carga().finally(abreDesdeHash);
  // la madera de la bandeja se pide cuando la página ya está quieta: así, al añadir lo primero, no aparece tarde
  addEventListener('load', () => (window.requestIdleCallback || setTimeout)(() => { new Image().src = 'img/bandeja-madera.webp'; }), { once: true });

  // para el asistente y las pruebas
  window.MCWeb = { anadir, anadeLinea, quitaUno, fijaLinea, abreFicha, abrePedido, abreConfirmacion, ultimo: () => ultimo, F: () => F, carro: () => carro, mesa: () => mesa, enlace, totalCarro, cuantos };
})();
