/* MentaCanela · asistente de la carta (en el navegador, sin IA externa: responde con la carta viva de MCWeb).
   Sale del asistente de Kebab San Roque y aplica la Memoria general: primero el 112 ante una reacción (P01), nada de alérgenos
   o «sin gluten» asegurados (P02, C0562, C0879), nunca inventar (P03: tés del día, terraza, wifi o reservas → «no lo tengo»),
   todas las preguntas del mensaje con su precio y total ya calculado (P05, P06, C0561, C0568), «¿y qué lleva?» sobre el último
   (P08), negaciones antes de añadir (P13), nada se cobra desde el chat y «ya he pagado» no se da por hecho (P18, P19),
   quejas con disculpa y persona (P22, P23), y el texto del visitante siempre como texto (W0006). */
(() => {
  'use strict';
  const MC = window.MC, W = () => window.MCWeb;
  if (!MC || !window.FICHA) return;
  const $ = (s, r = document) => r.querySelector(s);
  const F = () => (W() ? W().F() : window.FICHA);
  const euros = MC.euros, norm = MC.norm;
  const tel = () => F().telefono, telHref = () => `tel:+34${String(F().telefono).replace(/\D/g, '')}`;

  // ---------------------------------------------------------------- índice de la carta (se rehace si cambia la carta)
  let firma = '', PLATOS = [], CLAVES = [];
  function indice() {
    const f = F(); const s = JSON.stringify(f.secciones.map((x) => x.platos.map((p) => [p.id, p.nombre, p.precio, p.agotado, p.oculto])));
    if (s === firma) return; firma = s;
    PLATOS = MC.platos(f).filter((p) => !p.oculto);
    const m = new Map();
    for (const p of PLATOS) for (const k of new Set([p.nombre, p.corto, ...(p.claves || [])].filter(Boolean).map(norm))) { if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
    CLAVES = [...m].sort((a, b) => b[0].length - a[0].length);
  }
  const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
  function buscaPlatos(t) {
    t = t.replace(/\bcafes\b/g, 'cafe').replace(/\btartas\b/g, 'tarta').replace(/\btostadas\b/g, 'tostada').replace(/\bcrepes\b/g, 'crepe').replace(/\bbatidos\b/g, 'batido').replace(/\bcervezas\b/g, 'cerveza').replace(/\bcanas\b/g, 'cana');
    const usados = [], res = [];
    const libre = (i, j) => usados.every(([a, b]) => j <= a || i >= b);
    for (const [k, l] of CLAVES) {
      const re = new RegExp(`(?:^| )(${k})s?(?= |$)`, 'g'); let m;
      while ((m = re.exec(t))) {
        const i = m.index + (m[0].startsWith(' ') ? 1 : 0), j = i + m[1].length;
        if (!libre(i, j)) continue; usados.push([i, j]);
        const antes = t.slice(Math.max(0, i - 14), i).trim().split(' ');
        const w = antes.pop(); const explicita = (Number(w) > 0 && Number(w) <= 20) || !!NUM[w]; const cant = Number(w) > 0 && Number(w) <= 20 ? Number(w) : NUM[w] || 1;
        const neg = /\b(no|sin|nada de|ni)$/.test(antes.slice(-2).join(' ')) || w === 'no' || w === 'ni';
        res.push({ i, j, platos: l, cant, neg, explicita });
      }
    }
    res.sort((a, b) => a.i - b.i);
    // «gin tonic de hendricks»: la marca es una opción del mismo producto, no otro producto
    const unidos = [];
    for (const h of res) {
      const prev = unidos[unidos.length - 1];
      const entre = prev ? t.slice(prev.j, h.i) : '';
      if (prev && !h.explicita && h.platos.length === 1 && prev.platos.some((p) => p.id === h.platos[0].id) && !/,| y | e | mas | otro | otra /.test(` ${entre} `) && entre.split(' ').filter(Boolean).length <= 3) {
        prev.platos = h.platos; prev.j = h.j; continue;
      }
      unidos.push(h);
    }
    return unidos;
  }
  /** Saca del texto las opciones de un producto: «café con leche» → tipo-cafe: con-leche; «integral»; «con vodka»… */
  function deduceSel(p, t, desde, hasta) {
    const trozo = t.slice(desde, Math.min(t.length, hasta + 60));
    const sel = {}; const faltan = [];
    for (const gid of p.grupos || []) {
      const g = MC.grupo(F(), gid); if (!g) continue;
      const flex = (x) => x.split(' ').join(' ?'); const hit = g.items.filter((it) => { const n = norm(it.nombre); const corto = n.replace(/^(con|sin|pan|cafe|bebida de) /, ''); return new RegExp(`\\b(${flex(n)}|${flex(corto)})\\b`).test(trozo); });
      let elegidos = hit.map((x) => x.id);
      if (gid === 'vodka') elegidos = /\bcon vodka\b/.test(trozo) ? ['con'] : /\bsin vodka\b/.test(trozo) ? ['sin'] : [];
      if (g.tipo === 'uno') elegidos = elegidos.slice(0, 1);
      if (g.max) elegidos = elegidos.slice(0, g.max);
      if (!elegidos.length && g.tipo === 'uno' && g.obligatorio && g.items.some((i) => i.id === 'blanco')) elegidos = ['blanco'];
      if (!elegidos.length && g.tipo === 'uno' && g.obligatorio && g.items.some((i) => i.id === 'normal')) elegidos = ['normal'];
      if (!elegidos.length && gid === 'vodka') elegidos = ['sin'];
      if (elegidos.length) sel[gid] = elegidos;
      const min = g.tipo === 'uno' ? (g.obligatorio ? 1 : 0) : (g.min || 0);
      if ((sel[gid] || []).length < min) faltan.push(g.nombre.toLowerCase());
    }
    return { sel, faltan };
  }

  // ---------------------------------------------------------------- respuestas
  const R = (texto, extra = {}) => ({ texto, ...extra });
  const btn = (txt, decir) => ({ txt, decir: decir || txt });
  const lnk = (txt, href) => ({ txt, href });
  const accion = (txt, hacer, principal) => ({ txt, hacer, principal });
  const INICIO = () => [btn('¿Qué tartas tenéis?'), btn('¿Qué me recomiendas?'), btn('Desayunos'), btn('Opciones sin gluten', 'sin gluten'), btn('¿Abrís hoy?'), btn('¿Cómo pido desde la mesa?')];
  const tarjeta = (p, nota) => ({ id: p.id, nombre: p.corto || p.nombre, foto: p.foto, precio: MC.desde(F(), p), desde: MC.tieneSuplementos(F(), p), nota: nota ?? p.desc ?? '' });
  const P = (id) => PLATOS.find((p) => p.id === id);
  const sec = (id) => PLATOS.filter((p) => p.sec === id);
  let ultimo = null;

  function horarioDe(t) {
    const f = F(); const e = MC.estado(f); const H = f.horario;
    const conf = f.horarioConfirmado ? '' : '\n\n(Horario sacado de sus fichas públicas: si vas justo de hora, mejor llama antes.)';
    if (/\b(festivo|festivos|navidad|nochebuena|nochevieja|ano nuevo|reyes|puente|semana santa|fiestas)\b/.test(t)) return R(`En festivos el horario puede cambiar y no lo tengo confirmado. Llama al *${tel()}* y te lo dicen al momento.`, { op: [lnk(`Llamar al ${tel()}`, telHref())] });
    let d = MC.DIAS.findIndex((x) => new RegExp(`\\b${x}\\b`).test(t));
    if (/\bmanana\b/.test(t) && !/\bpor la manana\b/.test(t)) d = (e.dia + 1) % 7;
    if (/\b(completo|semana|todos los dias|horarios)\b/.test(t)) return R(`🕐 Horario:\n${H.map((h) => `${h.dia}: *${MC.tramosTxt(h.tramos)}*`).join('\n')}${conf}`);
    if (d >= 0 && d !== e.dia) { const h = H[d]; return R(h.tramos.length ? `El *${h.dia.toLowerCase()}* abren de *${MC.tramosTxt(h.tramos)}*.${conf}` : `El *${h.dia.toLowerCase()}* está *cerrado*.${conf}`, { op: [btn('Ver todo el horario', 'horario completo')] }); }
    const h = H[e.dia];
    if (e.abierto) return R(`Sí, *ahora está abierto* ✅ Hoy (${h.dia.toLowerCase()}): ${MC.tramosTxt(h.tramos)}.${conf}`, { op: [btn('¿Dónde estáis?'), btn('¿Qué me recomiendas?')] });
    return R(`Ahora mismo *está cerrado*.${e.abre ? ` Abre *${e.abre}*.` : ''}${h.tramos.length ? ` Hoy (${h.dia.toLowerCase()}): ${MC.tramosTxt(h.tramos)}.` : ''}${conf}`, { op: [btn('Ver todo el horario', 'horario completo')] });
  }
  function lista(titulo, platos, nota, op) {
    return R(`${titulo}\n${platos.map((p) => `• *${p.corto || p.nombre}*: ${MC.tieneSuplementos(F(), p) ? 'desde ' : ''}${euros(MC.desde(F(), p))}${p.agotado ? ' (agotado ahora)' : ''}`).join('\n')}${nota ? `\n\n${nota}` : ''}`, { cards: platos.filter((p) => !p.agotado).slice(0, 3).map((p) => tarjeta(p)), op });
  }
  function precios(hits, t) {
    const lineas = [], cards = []; let total = 0; let dudas = null;
    for (const h of hits) {
      if (h.platos.length > 1) { dudas = dudas || h.platos; continue; }
      const p = h.platos[0]; const { sel } = deduceSel(p, t, h.i, h.j);
      const u = MC.precioUnidad(F(), p, sel); total += u * h.cant;
      const elec = MC.eleccionTxt(F(), p, sel);
      lineas.push(`${h.cant > 1 ? `${h.cant} × ` : ''}*${p.corto || p.nombre}*${elec ? ` (${elec.replace(/ \(\+[^)]*\)/g, '')})` : ''}: ${euros(u)}${h.cant > 1 ? ` → ${euros(u * h.cant)}` : ''}${p.agotado ? ' · agotado ahora' : ''}`);
      cards.push(tarjeta(p));
      if (hits.length === 1) { ultimo = p; if (p.desc && !elec) lineas.push(p.desc); }
    }
    if (dudas) return R(`Hay ${dudas.length} cosas que encajan, ¿cuál buscas?\n${dudas.slice(0, 6).map((p) => `• *${p.corto || p.nombre}*: ${euros(MC.desde(F(), p))}`).join('\n')}`, { cards: dudas.slice(0, 3).map((p) => tarjeta(p)) });
    const varios = cards.length > 1 || hits.some((h) => h.cant > 1);
    return R(`${lineas.join('\n')}${varios ? `\n\n*Total: ${euros(total)}*` : ''}`, { cards, op: [accion('Añadir al pedido', () => pide(hits, t), true)] });
  }
  /** Añade al pedido lo nombrado; lo que necesita elegir algo abre su ficha. */
  function pide(hits, t) {
    const w = W(); if (!w) return R(`Ahora mismo no puedo tocar el pedido. Pídelo al camarero o llama al *${tel()}*.`);
    const hechos = [], pendientes = [], fallos = [];
    for (const h of hits) {
      if (h.neg) continue;
      if (h.platos.length > 1) { pendientes.push({ p: h.platos[0], varios: h.platos }); continue; }
      const p = h.platos[0];
      const fh = MC.fueraDeHora(p); if (fh) { fallos.push(`${p.corto || p.nombre}: ${fh.toLowerCase()}`); continue; }
      if (p.agotado) { fallos.push(`${p.corto || p.nombre}: agotado ahora mismo`); continue; }
      const { sel, faltan } = deduceSel(p, t, h.i, h.j);
      if (faltan.length) { pendientes.push({ p, faltan }); continue; }
      const r = MC.validaLinea(F(), { id: p.id, cant: h.cant, sel });
      if (r.ok && w.anadeLinea({ id: p.id, cant: h.cant, sel, nota: '' })) hechos.push(r.linea); else fallos.push(r.error);
    }
    const partes = [];
    if (hechos.length) partes.push(`🛒 Añadido a tu pedido:\n${hechos.map((l) => `• ${l.cant} × *${l.nombre}*${l.eleccion ? ` (${l.eleccion})` : ''}: ${euros(l.importe)}`).join('\n')}\n\nTotal del pedido ahora: *${euros(w.totalCarro())}*. Aún no se ha enviado: lo envías tú desde «Mi pedido».`);
    if (fallos.length) partes.push(`No he podido añadir:\n${fallos.map((x) => `• ${x}`).join('\n')}`);
    const op = [];
    if (pendientes.length) {
      const x = pendientes[0];
      if (x.varios) partes.push(`¿Cuál de estos quieres?\n${x.varios.slice(0, 5).map((p) => `• *${p.corto || p.nombre}*: ${euros(MC.desde(F(), p))}`).join('\n')}`);
      else partes.push(`Para *${x.p.corto || x.p.nombre}* me falta saber: ${x.faltan.join(' y ')}. Te abro sus opciones.`);
      if (!x.varios) setTimeout(() => { if (matchMedia('(max-width: 720px)').matches) cerrar(false); w.abreFicha(x.p.id); }, 450);
      (x.varios || []).slice(0, 3).forEach((p) => op.push(accion(p.corto || p.nombre, () => { w.anadir(p.id); return null; })));
    }
    if (hechos.length) op.push(accion('Ver mi pedido', () => { if (matchMedia('(max-width: 720px)').matches) cerrar(false); w.abrePedido(); return null; }, true));
    return R(partes.join('\n\n') || 'Dime qué quieres y lo añado 🙂', { pedido: true, op, cards: (pendientes[0] && pendientes[0].varios ? pendientes[0].varios.slice(0, 3) : []).map((p) => tarjeta(p)) });
  }

  // ---------------------------------------------------------------- llevar a la zona de la página de la que se pregunta
  // Como en el asistente de AJ7: al contestar, la página se coloca en lo que se ha preguntado (el producto, su parte de la
  // carta, el horario, cómo llegar, los alérgenos…) y lo resalta.
  const ZONAS = [
    [/\b(alerg\w*|gluten|celiac\w*|lactosa|intoleran\w*|trazas|vegan\w*|vegetarian\w*)\b/, 'alergenos'],
    [/\b(horario\w*|abr\w+|abierto|cerrad\w*|a que hora|hora|hoy|manana|domingo|lunes|martes|miercoles|jueves|viernes|sabado|festivo\w*)\b/, 'visita'],
    [/\b(donde|direccion|llegar|ubicacion|ubicad\w*|mapa|aparcar|parking|calle|telefono|llamar|facebook)\b/, 'visita'],
    [/\b(qr|codigo|escanear|como pido|pedir desde la mesa|pedir en mesa|pagar|pago|bizum|tarjeta|efectivo)\b/, 'como'],
    [/\b(recomiend\w*|aconsej\w*|sugier\w*|lo mejor|especialidad|primera vez)\b/, 'destacados'],
    [/\b(desayun\w*)\b/, 's-desayunos'], [/\b(tarta\w*|pastel\w*|dulce\w*|postre\w*|crepe\w* dulce|gofre\w*|helado\w*)\b/, 's-dulces'],
    [/\b(zumo\w*|vitamina\w*)\b/, 's-zumos'], [/\b(batido\w*|sorbete\w*|horchata)\b/, 's-batidos'],
    [/\b(copa\w*|ginebra|gin|ron|whisky|vodka|combinado\w*)\b/, 's-copas'], [/\b(cerveza\w*|vino\w*|refresco\w*|bebida\w*)\b/, 's-bebidas'],
    [/\b(picar|compartir|raciones|tabla)\b/, 's-picar'], [/\b(salado\w*|bocadillo\w*|sandwich\w*|tostada\w*)\b/, 's-salados'],
    [/\b(cafe\w*|te|tes|infusion\w*|chocolate\w*)\b/, 's-calientes'],
  ];
  function deduceIr(t, r) {
    if (!r || r.pedido || r.noIr) return null;
    const cs = (r.cards || []).map((c) => MC.plato(F(), c.id)).filter(Boolean);
    if (cs.length === 1) return `p-${cs[0].id}`;
    if (cs.length > 1 && cs.every((p) => p.sec === cs[0].sec)) return `s-${cs[0].sec}`;
    for (const [re, z] of ZONAS) if (re.test(t)) return z;
    return cs.length ? `p-${cs[0].id}` : null;
  }
  function responder(crudo) {
    const r = responder0(crudo);
    if (r && !r.ir) { const z = deduceIr(norm(crudo), r); if (z) r.ir = z; }
    return r;
  }
  function responder0(crudo) {
    indice();
    const f = F(); const t = norm(crudo);
    if (!t) return R('Dime qué te apetece y te ayudo 🙂', { op: INICIO() });
    // seguridad primero
    if (/https?:\/\/|www\.|bit\.ly/i.test(crudo)) return R('Por seguridad no abro enlaces que lleguen por el chat 🔒 ¿Te ayudo con la carta o el horario?', { op: INICIO().slice(0, 3) });
    if (/\b(?:\d[ -]?){13,19}\b/.test(crudo) || /\bES\d{2}[ \d]{10,}/i.test(crudo)) return R('🔒 No escribas aquí números de tarjeta ni de cuenta: no hacen falta. Si pagas con el móvil, se hace en la pasarela del banco, no en este chat.');
    if (/\b(no puedo respirar|me ahogo|se me (ha )?hinchad\w*|hinchazon|reaccion alergica|me ha sentado mal|me he puesto malo|intoxicacion|urgencia|ambulancia|anafila\w*)\b/.test(t)) {
      return R(`⚠️ Si hay *hinchazón de cara o labios, dificultad para respirar* o va a peor, *llama ya al 112*.\n\nDespués avisa al personal del local (o al *${tel()}*). Desde aquí no puedo valorar síntomas.`, { op: [lnk('Llamar al 112', 'tel:112'), lnk('Llamar al local', telHref())] });
    }
    // inglés: lo básico en inglés (P32)
    if (/^(hi|hello|hey there|good morning|good afternoon)\b|\b(english|do you speak|opening hours|menu please|where are you)\b/.test(t)) {
      const e = MC.estado(f);
      return R(`Hi! 👋 This is MentaCanela, a café and tea house at Calle San Roque 8, Guadalajara. ${e.abierto ? `We're open now until ${e.hasta}.` : `We're closed right now${e.abre ? ` (we open ${e.abre.replace('hoy a las', 'today at').replace('mañana a las', 'tomorrow at')})` : ''}.`} You can browse the menu on this page and order from your table with the QR code. Breakfast prices until 12:30.`, { op: [lnk('Google Maps', f.mapa), btn('Carta', 'que hay en la carta')] });
    }
    const hits = buscaPlatos(t);
    const unicos = [...new Set(hits.filter((h) => h.platos.length === 1).map((h) => h.platos[0]))];
    let nombrados = [...new Set(hits.flatMap((h) => h.platos))];
    const anafora = !nombrados.length && ultimo && /^(y |e )?(que|cuanto|cuales|tiene|lleva|alergenos|ingredientes|y eso|de que)\b/.test(t) && t.split(' ').length <= 6;
    if (anafora) {
      nombrados = [ultimo];
      if (/\b(cuanto|precio|vale|cuesta)\b/.test(t)) return precios([{ i: 0, j: 0, platos: [ultimo], cant: 1 }], t);
    }
    // alergias, celíacos, veganos: lo que dice la carta y siempre a la carta de alérgenos (P02)
    if (/\b(alerg\w*|gluten|celiac\w*|lactosa|intoleran\w*|frutos secos|cacahuete\w*|huevo|trazas|soja|sesamo|vegan\w*|vegetarian\w*)\b/.test(t)) {
      const sg = PLATOS.filter((p) => (p.etiquetas || []).includes('singluten'));
      const vegano = /\b(vegan\w*|vegetarian\w*)\b/.test(t);
      const base = vegano ? 'Tienen opciones veganas, pero en la carta no está marcado cuáles: pregúntalo al pedir y te dicen.' : `${sg.length ? `En la carta están marcados como disponibles sin gluten: ${sg.map((p) => `*${p.corto || p.nombre}*`).join(' y ')}.` : ''} Lo que no te puedo asegurar es que algo esté libre de trazas.`;
      return R(`${base}\n\nTienen *carta de alérgenos* en el local: pídela al camarero antes de pedir si tienes una alergia o eres celíaco.`, { cards: vegano ? [] : sg.slice(0, 2).map((p) => tarjeta(p)), op: [lnk(`Llamar al ${tel()}`, telHref())] });
    }
    // quejas y personas (P22, P23)
    if (/\b(queja\w*|reclama\w*|fatal|tardan|tarda mucho|no me han traido|frio|mal servido|cobrado (dos|2) veces|cobrado de mas|vergonzoso|hoja de reclamaciones)\b/.test(t)) {
      return R(`Siento mucho lo que ha pasado. Díselo directamente al personal del local para que lo solucionen ahora${W() && W().mesa() && W().mesa() !== 'barra' ? ', o avisa al camarero con el botón' : ''}, o llama al *${tel()}*.`, { op: [...(W() && W().mesa() && W().mesa() !== 'barra' ? [accion('Llamar al camarero', () => avisaCamarero('camarero'), true)] : []), lnk(`Llamar al ${tel()}`, telHref())] });
    }
    if (/\b(camarero|camarera|persona|humano|alguien del local|atiend\w*)\b/.test(t) && !hits.length) {
      const m = W() && W().mesa();
      if (m && m !== 'barra') return avisaCamarero('camarero');
      return R(`Si estás en el local, haz una seña al camarero o pídelo en barra. Si entraste por el QR de tu mesa, tienes el botón *Llamar al camarero* arriba. Por teléfono: *${tel()}*.`, { op: [lnk(`Llamar al ${tel()}`, telHref())] });
    }
    if (/\b(la cuenta|cobrar|cobra\w*|pagar ya)\b/.test(t) && !hits.length) {
      const m = W() && W().mesa();
      if (m && m !== 'barra') return avisaCamarero('cuenta');
    }
    if (/\b(ya (he|hemos) pagado|ya pague|he hecho (el|un) bizum|te he pagado)\b/.test(t)) return R('El pago lo confirma el banco o el local, no este chat. En «Mi pedido» ves el estado de cada pedido; si algo no cuadra, díselo al camarero.', { op: [accion('Ver mis pedidos', () => { W() && W().abreSeguimiento(); return null; })] });
    if (/\b(mi pedido|como va|cuanto tarda|estado del pedido|donde esta mi|ha llegado)\b/.test(t) && !hits.length) {
      const l = (() => { try { return JSON.parse(localStorage.getItem('mc-mis-pedidos') || '[]').filter((p) => Date.now() - p.ts < 12 * 3600e3); } catch (_) { return []; } })();
      if (!l.length) return R('Aún no has enviado ningún pedido desde este móvil. Añade lo que quieras y envíalo desde «Mi pedido».', { op: [accion('Ver mi pedido', () => { W() && W().abrePedido(); return null; }, true)] });
      return R(l.slice(0, 3).map((p) => `• Pedido *${p.codigo}* (${p.mesa === 'barra' ? 'barra' : `mesa ${p.mesa}`}): *${MC.ESTADOS[p.estado] || 'Recibido'}*`).join('\n'), { op: [accion('Ver el detalle', () => { W() && W().abreSeguimiento(); return null; }, true)] });
    }
    // pedir: «pon 2 cafés con leche», «quiero una red velvet», «añade…» (con negaciones: «no quiero café»)
    const quierePedir = /\b(pon|ponme|ponnos|pongo|añade|anade|anademe|agrega|quiero|queremos|pedir|pido|pedimos|traeme|traenos|me pones|nos pones|apunta|apuntame|para mi|y otro|y otra)\b/.test(t);
    if (quierePedir && hits.length && !/\bcuanto\b/.test(t)) {
      if (hits.every((h) => h.neg)) return R('Vale, no lo añado. ¿Quieres otra cosa?', { op: [btn('¿Qué me recomiendas?')] });
      return pide(hits, t);
    }
    // comparar dos
    if (unicos.length >= 2 && /\b(diferencia\w*|compar\w*|vs|mejor|cual)\b/.test(t)) {
      const [a, b] = unicos; ultimo = b;
      const pa = MC.desde(f, a), pb = MC.desde(f, b); const dif = Math.abs(pa - pb);
      return R(`• *${a.corto || a.nombre}*: ${euros(pa)}${a.desc ? `. ${a.desc}` : ''}\n• *${b.corto || b.nombre}*: ${euros(pb)}${b.desc ? `. ${b.desc}` : ''}\n\n${dif < 0.01 ? 'Cuestan *lo mismo*.' : `*${pa < pb ? a.corto || a.nombre : b.corto || b.nombre}* sale *${euros(dif)} más barato*.`}`, { cards: [tarjeta(a), tarjeta(b)] });
    }
    // qué lleva
    if (/\b(que lleva|que llevan|lleva|ingrediente\w*|de que es|como es|que tiene|que trae)\b/.test(t) && nombrados.length) {
      const p = nombrados[0]; ultimo = p;
      const grupos = (p.grupos || []).map((g) => MC.grupo(f, g)).filter(Boolean);
      return R(`*${p.nombre}* · ${MC.tieneSuplementos(f, p) ? 'desde ' : ''}${euros(MC.desde(f, p))}\n${p.desc || 'En la carta no viene más detalle: pregúntalo al pedir.'}${grupos.length ? `\n\nPuedes elegir: ${grupos.map((g) => `${g.nombre.toLowerCase()} (${g.items.map((i) => i.nombre.toLowerCase()).join(', ')})`).join('; ')}.` : ''}\n\nAlérgenos: pide la carta de alérgenos en el local.`, { cards: [tarjeta(p)] });
    }
    // presupuesto
    const dinero = /(\d+(?:[.,]\d{1,2})?)\s*(?:€|euros?|eur|pavos)\b/.exec(t);
    const gente = (() => { const m = /\b(?:para|somos|seremos)\s+(\d+|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/.exec(t); return m ? Number(m[1]) || NUM[m[1]] || 0 : 0; })();
    if (dinero && /\b(tengo|tenemos|con|presupuesto|hasta|gastar|llevo|llevamos|me llega|da para|que pido|que puedo|entre todos)\b/.test(t)) {
      const euro = Number(dinero[1].replace(',', '.')); const n = Math.max(1, gente); const porCab = euro / n;
      const ahora = MC.ahora();
      const opciones = PLATOS.filter((p) => !p.agotado && !MC.fueraDeHora(p, ahora) && !(p.etiquetas || []).includes('alcohol') && MC.desde(f, p) <= porCab + 1e-6 && p.sec !== 'copas').sort((a, b) => MC.desde(f, b) - MC.desde(f, a));
      const des = opciones.filter((p) => p.sec === 'desayunos').slice(0, 2), dul = opciones.filter((p) => p.sec === 'dulces').slice(0, 2), res = opciones.filter((p) => !['desayunos', 'dulces'].includes(p.sec)).slice(0, 2);
      const top = [...des, ...dul, ...res].slice(0, 5);
      if (!top.length) return R(`Con ${euros(euro)}${n > 1 ? ` para ${n}` : ''} da para poco: lo más económico es el *café* (${euros(MC.desde(f, P('cafe') || PLATOS[0]))}).`);
      const cafe = P('cafe'), tarta = ['red-velvet', 'tarta-zanahoria'].map(P).find((p) => p && !p.agotado);
      const combo = cafe && tarta && MC.desde(f, cafe) + tarta.precio <= porCab + 1e-6 ? `Lo más de la casa: *café + ${tarta.nombre}* por ${euros(MC.desde(f, cafe) + tarta.precio)}${n > 1 ? ' cada uno' : ''}.\n\nOtras ideas:\n` : '';
      return R(`Con ${euros(euro)}${n > 1 ? ` para ${n} (${euros(porCab)} por persona)` : ''}${combo ? '. ' : ' te da para:\n'}${combo}${top.map((p) => `• *${p.corto || p.nombre}*: ${euros(MC.desde(f, p))}`).join('\n')}${des.length ? '\n\nLos desayunos tienen ese precio hasta las 12:30.' : ''}`, { cards: top.slice(0, 3).map((p) => tarjeta(p)) });
    }
    if (gente >= 2 && !hits.length && !/\b(reserv\w*|mesa)\b/.test(t)) {
      const cafe = P('cafe'), tartas = sec('dulces').filter((p) => (p.etiquetas || []).includes('casera') && !p.agotado).slice(0, 2);
      if (!cafe || !tartas.length) return R(`Para ${gente}, lo mejor es preguntar en barra qué tartas hay hoy.`);
      const nt = Math.max(1, Math.ceil(gente / 2)); const total = gente * MC.desde(f, cafe) + nt * tartas[0].precio;
      return R(`Para *${gente}*, una merienda típica de la casa:\n• ${gente} × *café* (${euros(MC.desde(f, cafe))}) o té (${euros((P('te') || cafe).precio)})\n• ${nt} × *${tartas[0].nombre}* para compartir (${euros(tartas[0].precio)})${tartas[1] ? `\n• o cambia alguna por *${tartas[1].nombre}*` : ''}\n\n*Total aproximado con cafés: ${euros(total)}* (${euros(total / gente)} por persona).`, { cards: tartas.map((p) => tarjeta(p)) });
    }
    // horario y sitio
    if (/\b(horario\w*|abierto|abiertos|abris|abre|abren|abrir|cerrado|cerrais|cierra|cierran|hora|hoy|manana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|festivo\w*|navidad|nochebuena|nochevieja|reyes)\b/.test(t) && !hits.length && !/\bdesayun\w*\b/.test(t)) return horarioDe(t);
    if (/\b(donde|direccion|ubicacion|llegar|maps|mapa|calle|estais|aparcar|aparcamiento|parking)\b/.test(t)) {
      return R(`📍 *${f.direccion}*, ${f.ciudad} (${f.zona}).${/\b(aparcar|aparcamiento|parking)\b/.test(t) ? '\n\nSobre aparcamiento no tengo datos del local.' : ''}`, { op: [lnk('Abrir en Google Maps', f.mapa), btn('¿Abrís hoy?')], ir: 'visita' });
    }
    if (/\b(telefono|llamar|contacto|numero|whatsapp|wasap|facebook|instagram|redes)\b/.test(t)) return R(`📞 *${tel()}*\n📍 ${f.direccion}, ${f.ciudad}${/\binstagram\b/.test(t) ? '\n\nInstagram no lo tengo confirmado; su página de Facebook sí.' : ''}`, { op: [lnk('Llamar', telHref()), lnk('Facebook', f.facebook)] });
    if (/\b(como pido|pedir desde la mesa|qr|codigo|escanear|pedir en mesa)\b/.test(t)) return R('Escanea el *QR de tu mesa*: se abre esta carta sabiendo en qué mesa estás. Añades lo que quieras, eliges si pagas *en efectivo* al camarero o *con el móvil*, y el pedido llega a barra al momento con el número de mesa. Desde aquí también puedes llamar al camarero o pedir la cuenta.\n\n(En esta demostración el pago con el móvil es simulado.)', { op: [btn('¿Qué me recomiendas?'), accion('Ver mi pedido', () => { W() && W().abrePedido(); return null; })] });
    if (/\b(bizum|tarjeta|efectivo|datafono|pagar|pago|apple pay|google pay)\b/.test(t)) return R(`Puedes pagar *en efectivo* al camarero cuando te lo traigan o *con el móvil* al enviar el pedido (tarjeta, Apple Pay, Google Pay o Bizum).\n\nEn esta demostración el pago con el móvil es *simulado*: no se cobra nada.`);
    if (/\b(reserv\w*|terraza|wifi|internet|bano|aseo|trona|carrito|accesib\w*|silla de ruedas|perro\w*|mascota\w*|cumpleanos|encargar una tarta|tarta entera|catering|domicilio|a casa|glovo|just eat|para llevar)\b/.test(t)) return R(`Eso no lo tengo en la información del local y no quiero inventármelo. Te lo resuelven al momento en el *${tel()}* o en barra.`, { op: [lnk(`Llamar al ${tel()}`, telHref())] });
    // temas de la casa
    if (/\b(te|tes|infusion\w*|tetera)\b/.test(t) && !/\b(que te|te ayudo|te pido)\b/.test(t)) {
      const te = P('te');
      if (te) { ultimo = te; return R(`🍵 *Tés e infusiones*: ${euros(te.precio)}.\n\nLas variedades cambian: pregunta en barra cuáles hay hoy. Para acompañar, van muy bien la *tarta de zanahoria* o la *Red Velvet*.`, { cards: [tarjeta(te), ...['tarta-zanahoria', 'red-velvet'].map(P).filter(Boolean).map((p) => tarjeta(p))].slice(0, 3), op: [accion('Añadir un té', () => { W() && W().anadir('te'); return null; }, true)] }); }
    }
    if (/\b(tarta|tartas|pastel\w*|dulce|dulces|postre\w*|merienda)\b/.test(t) && !unicos.some((p) => p.sec !== 'dulces' || !/tarta/.test(p.id))) {
      const tartas = sec('dulces').filter((p) => /tarta|red-velvet/.test(p.id));
      if (!tartas.length) return R('Ahora mismo no hay tartas en la carta. Pregunta en barra.');
      return lista('🍰 *Tartas caseras* (todas a 5,00 €):', tartas, 'Qué otras hay hoy en la vitrina te lo dicen en barra.');
    }
    if (/\b(desayun\w*|tostada\w*|almorzar)\b/.test(t) && !unicos.length) {
      const fh = MC.fueraDeHora({ soloHasta: f.desayunosHasta });
      return lista(`☕ *Desayunos* (precio de desayuno hasta las ${f.desayunosHasta}):`, sec('desayunos'), fh ? `Ahora ya han pasado las ${f.desayunosHasta}: las tostadas siguen en *Salados* con su precio normal.` : 'Elige café solo o con leche, Cola Cao o infusión, y pan blanco o integral.');
    }
    if (/\b(recomiend\w*|aconsej\w*|sugier\w*|que pido|que me pido|lo mejor|especialidad|famoso|tipico|primera vez|no se que)\b/.test(t)) {
      const l = ['red-velvet', 'tarta-zanahoria', 'te', 'batido-galleta', 'gofre'].map(P).filter((p) => p && !p.agotado);
      return lista('Lo más de la casa:', l.slice(0, 4), 'Si es por la mañana, los *desayunos* hasta las 12:30 son la opción más económica.', [accion('Añadir una Red Velvet', () => { W() && W().anadir('red-velvet'); return null; }, true)]);
    }
    if (/\b(barat\w*|economic\w*)\b/.test(t)) { const l = PLATOS.filter((p) => !p.agotado && !MC.fueraDeHora(p)).sort((a, b) => MC.desde(f, a) - MC.desde(f, b)).slice(0, 5); return lista('Lo más económico ahora:', l); }
    if (/\b(oferta\w*|promo\w*|descuento\w*)\b/.test(t)) return R(`En la carta no hay ofertas aparte. Lo que sí tiene precio especial son los *desayunos* hasta las ${f.desayunosHasta} (por ejemplo, café con tostada de tomate a ${euros((P('d-tostada-tomate') || { precio: 2.7 }).precio)}).`);
    if (/\b(batido\w*|zumo\w*|cafe|copa\w*|cerveza\w*|vino\w*|crepe\w*|helado\w*|bebida\w*)\b/.test(t) && !hits.length) {
      const m = { batido: 'batidos', zumo: 'zumos', cafe: 'calientes', copa: 'copas', cerveza: 'bebidas', vino: 'bebidas', bebida: 'bebidas', helado: 'dulces' };
      const k = Object.keys(m).find((x) => new RegExp(`\\b${x}`).test(t));
      if (k) { const s = f.secciones.find((x) => x.id === m[k]); return lista(`*${s.nombre}*:`, sec(s.id).slice(0, 10)); }
    }
    if (hits.length) return precios(hits, t);
    if (/\b(carta|menu|precio|precios|cuanto|que teneis|que hay)\b/.test(t)) return R(`La carta tiene *desayunos* (hasta las ${f.desayunosHasta}), *cafés y tés*, *zumos naturales*, *batidos*, *salados y crepes*, cosas *para picar*, *tartas caseras y dulces* y bebidas. ¿Qué te enseño?`, { op: [btn('Desayunos'), btn('Tartas', 'que tartas teneis'), btn('Batidos', 'batidos'), btn('Salados', 'crepes salados')], ir: 'carta' });
    if (/^(hola|buenas|hey|buenos dias|buenas tardes|buenas noches|que tal)\b/.test(t)) return R(`¡Hola! 👋 Soy el asistente de *MentaCanela*. Te digo qué hay y cuánto cuesta, y si quieres te lo añado al pedido: prueba con «pon 2 cafés con leche y una Red Velvet».`, { op: INICIO() });
    if (/\b(gracias|genial|perfecto|vale|ok|guay|adios|hasta luego)\b/.test(t)) return R('¡A ti! Que disfrutes tu rato 🍃');
    return R(`Eso no lo sé responder con la información de la carta 🙏 Puedo ayudarte con lo que hay, los precios, el horario o tu pedido. Si es otra cosa, pregúntalo en barra o al *${tel()}*.`, { op: [...INICIO().slice(0, 3), lnk(`Llamar al ${tel()}`, telHref())], nota: true });
  }
  function avisaCamarero(tipo) {
    const w = W(); const m = w && w.mesa();
    if (!m || m === 'barra') return R('Para avisar desde aquí necesito saber tu mesa: escanea el QR de tu mesa.');
    w.enlace.avisar(m, tipo).then(() => pinta({ quien: 'bot', texto: tipo === 'cuenta' ? `Hecho: hemos pedido la cuenta de la *mesa ${m}*.` : `Hecho: el camarero sabe que le llaman de la *mesa ${m}*.` })).catch(() => pinta({ quien: 'bot', texto: 'No he podido avisar. Haz una seña al camarero, por favor.' }));
    return R(tipo === 'cuenta' ? 'Pidiendo la cuenta…' : 'Avisando al camarero…');
  }

  // ---------------------------------------------------------------- interfaz del chat
  const panel = $('#asis'), boton = $('#asisBtn'), cuerpo = $('#asisCuerpo'), form = $('#asisForm'), entrada = $('#asisTexto');
  if (!panel) return;
  const GUARDA = 'mc-chat';
  let historial = [];
  function conNegritas(el, texto) { String(texto).split(/(\*[^*\n]+\*)/g).forEach((tr) => { if (/^\*[^*]+\*$/.test(tr)) { const b = document.createElement('b'); b.textContent = tr.slice(1, -1); el.append(b); } else if (tr) el.append(document.createTextNode(tr)); }); }
  const esMovil = () => matchMedia('(max-width: 720px)').matches;
  function irA(id, cerrando) {
    const el = document.getElementById(id); if (!el) return;
    // si el buscador lo está ocultando, se limpia la búsqueda
    if (el.closest('.oculto-busqueda') || el.classList.contains('oculto-busqueda')) { const b = $('#buscar'); if (b) { b.value = ''; b.dispatchEvent(new Event('input', { bubbles: true })); } }
    if (cerrando) cerrar(false);
    const producto = /^[pd]-/.test(id);
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: producto ? 'center' : 'start' });
    const marca = producto ? el : (el.querySelector('.bloque-cab, .titulo, h2, h3') || el);
    marca.classList.remove('resalta'); void marca.offsetWidth; marca.classList.add('resalta');
    setTimeout(() => marca.classList.remove('resalta'), 2600);
  }
  const NOMBRE_ZONA = { visita: 'el horario y cómo llegar', como: 'cómo pedir en mesa', alergenos: 'los alérgenos', destacados: 'lo recomendado', carta: 'la carta' };
  function nombreZona(id) {
    if (NOMBRE_ZONA[id]) return NOMBRE_ZONA[id];
    const m = /^s-(.+)$/.exec(id); if (m) { const s = F().secciones.find((x) => x.id === m[1]); if (s) return s.corto || s.nombre; }
    const p = /^[pd]-(.+)$/.exec(id); if (p) { const x = MC.plato(F(), p[1]); if (x) return x.corto || x.nombre; }
    return 'la página';
  }
  function pinta(m) {
    const d = document.createElement('div'); d.className = `msj ${m.quien === 'yo' ? 'yo' : 'bot'}`;
    if (m.quien === 'yo') d.textContent = m.texto; else conNegritas(d, m.texto);
    cuerpo.append(d);
    if (m.cards && m.cards.length) {
      const c = document.createElement('div'); c.className = 'tarjetas-chat';
      for (const x of m.cards) {
        const fila = document.createElement('div'); fila.className = 'tarjeta-chat';
        if (x.foto) { const i = document.createElement('img'); i.src = window.MCPlantillas.foto(x.foto); i.alt = ''; i.width = 48; i.height = 48; i.loading = 'lazy'; fila.append(i); } else { const s = document.createElement('span'); s.className = 'sinfoto'; s.setAttribute('aria-hidden', 'true'); fila.append(s); }
        const tx = document.createElement('button'); tx.type = 'button'; tx.className = 'tx'; tx.style.cssText = 'border:0;background:none;padding:0;text-align:left';
        const b = document.createElement('b'); b.textContent = x.nombre; tx.append(b);
        if (x.nota) { const s = document.createElement('small'); s.textContent = x.nota; tx.append(s); }
        tx.addEventListener('click', () => { if (matchMedia('(max-width: 720px)').matches) cerrar(false); W() && W().abreFicha(x.id); });
        const pr = document.createElement('span'); pr.className = 'pr'; pr.textContent = `${x.desde ? 'desde ' : ''}${euros(x.precio)}`;
        const mas = document.createElement('button'); mas.type = 'button'; mas.className = 'mas'; mas.setAttribute('aria-label', `Añadir ${x.nombre}`); mas.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
        mas.addEventListener('click', () => { if (matchMedia('(max-width: 720px)').matches && (MC.plato(F(), x.id)?.grupos || []).length) cerrar(false); W() && W().anadir(x.id, mas); });
        fila.append(tx, pr, mas); c.append(fila);
      }
      cuerpo.append(c);
    }
    if (m.op && m.op.length) {
      const o = document.createElement('div'); o.className = 'opciones-chat';
      for (const x of m.op) {
        if (x.href) { const a = document.createElement('a'); a.href = x.href; a.textContent = x.txt; if (/^https?:/.test(x.href)) { a.target = '_blank'; a.rel = 'noopener'; } o.append(a); continue; }
        const b = document.createElement('button'); b.type = 'button'; b.textContent = x.txt; if (x.principal) b.className = 'principal';
        b.addEventListener('click', () => {
          if (x.hacer) { const r = x.hacer(); if (r) responde(r); } else enviar(x.decir);
        });
        o.append(b);
      }
      cuerpo.append(o);
    }
    if (m.nota) { const n = document.createElement('div'); n.className = 'msj nota'; n.textContent = 'Demostración: en el local de verdad, una pregunta así la contestaría el personal (en barra o por teléfono).'; cuerpo.append(n); }
    cuerpo.scrollTop = cuerpo.scrollHeight;
  }
  function responde(r) {
    const m = Object.assign({ quien: 'bot' }, r);
    // en el móvil el chat ocupa la pantalla: la página se coloca detrás y un botón lleva a verlo
    if (m.ir && esMovil() && document.getElementById(m.ir)) { const z = m.ir; m.op = [...(m.op || []), accion(`👀 Ver ${nombreZona(z)}`, () => { irA(z, true); return null; })]; }
    const { op, ...guardable } = m; historial.push(Object.assign(guardable, { ir: undefined, op: (op || []).filter((x) => !x.hacer) })); pinta(m); guardaHist();
    if (m.ir) irA(m.ir, false);
  }
  function guardaHist() { try { sessionStorage.setItem(GUARDA, JSON.stringify(historial.slice(-30))); } catch (_) { /* nada */ } }
  let ocupado = false;
  function enviar(texto) {
    texto = String(texto || '').trim().slice(0, 300);
    if (!texto || ocupado) return;
    const visible = texto.replace(/\b(?:\d[ -]?){13,19}\b/g, '•••• (tapado)');
    const yo = { quien: 'yo', texto: visible }; historial.push(yo); pinta(yo);
    ocupado = true;
    const esc = document.createElement('div'); esc.className = 'escribiendo'; esc.setAttribute('aria-label', 'Escribiendo'); esc.innerHTML = '<i></i><i></i><i></i>'; cuerpo.append(esc); cuerpo.scrollTop = cuerpo.scrollHeight;
    setTimeout(() => {
      esc.remove(); let r;
      try { r = responder(texto); } catch (e) { console.error(e); r = R(`Se me ha liado algo 😅 Pregúntalo en barra o al *${tel()}*.`); }
      responde(r); ocupado = false;
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380);
  }
  function bienvenida() { responde(R(`¡Hola! 👋 Soy el asistente de *MentaCanela*. Te digo qué hay, qué lleva y cuánto cuesta, y te lo añado al pedido.\n\nPrueba con «pon 2 cafés con leche y una Red Velvet».`, { op: INICIO() })); }
  let antes = null;
  function abrir(pregunta) {
    antes = document.activeElement; panel.classList.add('abierto'); boton.setAttribute('aria-expanded', 'true'); boton.hidden = true;
    if (!cuerpo.childElementCount) {
      let previo = []; try { previo = JSON.parse(sessionStorage.getItem(GUARDA) || '[]'); } catch (_) { previo = []; }
      if (previo.length) { historial = previo; previo.forEach(pinta); } else bienvenida();
    }
    if (pregunta) enviar(pregunta);
    setTimeout(() => entrada.focus({ preventScroll: true }), 60);
  }
  function cerrar(devolver = true) {
    panel.classList.remove('abierto'); boton.setAttribute('aria-expanded', 'false'); boton.hidden = false;
    if (devolver) (antes && document.contains(antes) ? antes : boton).focus({ preventScroll: true });
  }
  boton.addEventListener('click', () => abrir());
  $('#asisCierra').addEventListener('click', () => cerrar());
  $('#asisNuevo').addEventListener('click', () => { historial = []; cuerpo.innerHTML = ''; guardaHist(); bienvenida(); entrada.focus(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('abierto') && !document.querySelector('dialog[open]')) cerrar(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); const v = entrada.value; entrada.value = ''; enviar(v); });
  document.querySelectorAll('[data-asis]').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.asis)));
  window.MCAsistente = { responder, abrir, cerrar, irA };
})();
