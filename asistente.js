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
  // Plurales: «croissants mixtos» = «croissant mixto». El texto se pasa a singular sin cambiar su largo (rellena con espacios),
  // así las posiciones valen para el texto original y las claves se buscan con « +» entre palabras.
  const SIN_PLURAL = new Set(['tres', 'seis', 'mas', 'menos', 'antes', 'despues', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'gracias', 'buenas', 'buenos', 'somos', 'vamos', 'tenemos', 'queremos', 'pedimos', 'unos', 'unas', 'ademas', 'hummus', 'nos', 'los', 'las']);
  const sing = (w) => (w.length < 4 || SIN_PLURAL.has(w) ? w : /[rnldzj]es$/.test(w) && w.length > 4 ? w.slice(0, -2) : /[^su]s$/.test(w) ? w.slice(0, -1) : w);
  const singTxt = (t) => t.split(' ').map((w) => { const x = sing(w); return x + ' '.repeat(w.length - x.length); }).join(' ');
  const singK = (k) => k.split(' ').filter(Boolean).map(sing).join(' ');
  const VACIAS = new Set(['de', 'del', 'con', 'la', 'el', 'los', 'las', 'al', 'a', 'un', 'una', 'uno', 'unos', 'unas', 'y', 'e', 'en', 'por', 'favor', 'para', 'mi', 'me', 'nos', 'o', 'pon', 'ponme', 'tambien', 'otro', 'otra', 'que', 'sea', 'bebida']);
  const fichas = (p) => new Set([p.nombre, p.corto, ...(p.claves || [])].filter(Boolean).flatMap((x) => singK(norm(x)).split(' ')).filter((w) => w && !VACIAS.has(w)));
  let firma = '', PLATOS = [], CLAVES = [], TOK = new Map(), VOCAB = new Set();
  function indice() {
    const f = F(); const s = JSON.stringify(f.secciones.map((x) => x.platos.map((p) => [p.id, p.nombre, p.precio, p.agotado, p.oculto])));
    if (s === firma) return; firma = s;
    PLATOS = MC.platos(f).filter((p) => !p.oculto);
    TOK = new Map(PLATOS.map((p) => [p.id, fichas(p)]));
    const m = new Map();
    for (const p of PLATOS) for (const k of new Set([p.nombre, p.corto, ...(p.claves || [])].filter(Boolean).map((x) => singK(norm(x))))) { if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
    CLAVES = [...m].sort((a, b) => b[0].length - a[0].length);
    VOCAB = new Set(CLAVES.flatMap(([k]) => k.split(' ')).filter((w) => w.length >= 3));
  }
  // ---------------------------------------------------------------- faltas de ortografía e inglés básico
  const COMUNES = new Set('tarda tardan tardais tardar falta faltan queda quedan esta estas sale salen traer traigo pague pagado mismo amiga amigo novia novio madre padre hijo hija primero segundo tercero ultimo quiero queremos quisiera ponme ponla ponlo ponnos tienes teneis tienen tiene cuanto cuesta cuestan mejor gracias favor puedes podeis puede hacer haceis tambien ademas otro otra otros otras quita quitame pagar cuenta camarero camarera buenas buenos hola vale pues ahora luego entonces alguna alguno algo nada mucho mucha poco solo doble grande pequeno caliente frio fria natural sabor sabores carta pedido olvidalo vacia vaciar cambia cambialo mismo misma igual menos hasta desde donde cuando porque sobre entre tengo tenemos somos estoy estamos alergia quiere quieres prefiero traes traeme cobra cobrar horario abierto cerrado sabado domingo lunes martes miercoles jueves viernes manana tarde noche hora horas personas gente amigos total todo todos todas venga claro perfecto genial bueno buena mesa llevar lleva llevan precio precios euros recomiendas recomienda tenéis hacéis'.split(' '));
  const NO_CARTA = /^(tortilla\w*|patata\w*|churro\w*|porra\w*|pizza\w*|hamburguesa\w*|ensalada\w*|paella\w*|bocadillo\w*|pincho\w*|tapa\w*|racion\w*|caldo\w*|sopa\w*|cocido\w*|menu\w*|torrija\w*|magdalena\w*|donut\w*|napolitana\w*|palmera\w*|tortita\w*)$/;
  const INGLES = [[/\bhow much is (it|that|everything|all|the total)\b/g, 'cuanto es todo'], [/\bcoffees? with milk\b/g, 'cafes con leche'], [/\bcarrot cakes?\b/g, 'tarta de zanahoria'], [/\bblack coffees?\b/g, 'cafe solo'], [/\borange juice\b/g, 'zumo de naranja'], [/\boat milk\b/g, 'bebida de avena'], [/\bsoy milk\b/g, 'leche de soja'], [/\b(i want|i would like|i d like|id like|can i have|can i get|could i have|we want|we would like)\b/g, 'quiero'], [/\bhow much\b/g, 'cuanto'], [/\bdo you have\b/g, 'teneis'], [/\bcoffees?\b/g, 'cafe'], [/\bteas?\b/g, 'te'], [/\bbeers?\b/g, 'cana'], [/\bwater\b/g, 'agua'], [/\bjuice\b/g, 'zumo'], [/\bcakes?\b/g, 'tarta'], [/\btoasts?\b/g, 'tostada'], [/\bmilkshakes?\b/g, 'batido'], [/\bice cream\b/g, 'helado'], [/\bplease\b/g, 'por favor'], [/\bwith\b/g, 'con'], [/\bwithout\b/g, 'sin'], [/\bmilk\b/g, 'leche'], [/\bone\b/g, 'un'], [/\btwo\b/g, 'dos'], [/\bthree\b/g, 'tres'], [/\band\b/g, 'y'], [/\bthe bill\b/g, 'la cuenta'], [/\bwaiter\b/g, 'camarero']];
  const esIngles = (t) => (t.match(/\b(the|please|with|coffee|tea|how|much|i want|i would|do you|can i|have|and|one|two|milk|bill|thanks|thank you|is|it|what|is it)\b/g) || []).length >= 2;
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[b.length];
  }
  /** «kiero 1 cafe kon leche», «2 kñas», «tostda», «kombuxa» → lo que quería decir. Solo cambia palabras que no existen y se parecen mucho a una de la carta. */
  function corrige(t) {
    if (esIngles(t) || /\b(coffees?|please|can i|could i|i d like|carrot cake|do you have)\b/.test(t)) {
      t = t.replace(/^(hi|hello|good morning|good afternoon) /, '');
      for (const [re, x] of INGLES) t = t.replace(re, x);
    }
    return t.split(' ').map((w) => {
      if (w.length < 3 || /\d/.test(w) || COMUNES.has(w) || VOCAB.has(sing(w))) return w;
      const k = w.replace(/^kn/, 'can').replace(/^kñ/, 'cañ').replace(/kñ/g, 'cañ').replace(/k(?=[eiy])/g, 'qu').replace(/k/g, 'c').replace(/x/g, 'ch');
      const fijos = { quiero: 1, con: 1, que: 1, quiere: 1, queremos: 1, quisiera: 1, porque: 1 };
      if (k !== w && (VOCAB.has(sing(k)) || fijos[k] || COMUNES.has(k))) return k;
      const kk = w.replace(/x/g, 'ch');
      if (kk !== w && VOCAB.has(sing(kk))) return kk;
      if (w.length < 5 || NO_CARTA.test(w)) return w;
      const lim = w.length >= 7 ? 2 : 1; let mejor = null, d0 = 9, empate = false;
      for (const v of VOCAB) { if (v.length < 4) continue; const d = Math.min(lev(sing(w), v), lev(sing(k), v)); if (d < d0) { d0 = d; mejor = v; empate = false; } else if (d === d0 && v !== mejor) empate = true; }
      return mejor && d0 <= lim && !empate ? mejor : w;
    }).join(' ');
  }
  /** «pon 2 cafés… no, mejor uno solo y uno con leche»: vale lo que va después de la corrección. */
  const CORRIGE = /(?:^|[ ,.]+)(no,? mejor|no no|perdon|perdona|mejor dicho|digo|bueno no|no espera|espera no|no, mejor)(?:[ ,.]+|$)/g;
  function trasCorreccion(t) {
    let m, ult = null; CORRIGE.lastIndex = 0; while ((m = CORRIGE.exec(t))) ult = m;
    if (!ult) return { t };
    const antes = t.slice(0, ult.index), despues = t.slice(ult.index + ult[0].length).trim();
    if (!despues) return { t };
    const ha = buscaPlatos(antes); const hd = buscaPlatos(despues);
    if (!ha.length) return { t: despues, sobreUltima: !antes.trim() };
    if (hd.length) return { t: /\b(pon|ponme|quiero|anade|traeme)\b/.test(despues) ? despues : `pon ${despues}` };
    const base = ha[ha.length - 1]; const pal = (base.clave || '').split(' ')[0] || singK(norm(base.platos[0].corto || base.platos[0].nombre)).split(' ')[0];
    const trozos = despues.split(/ y |, ?/).map((x) => x.trim()).filter(Boolean).map((x) => { const r = /^(\d+|un|una|uno|dos|tres|cuatro|cinco|seis)\b ?(.*)$/.exec(x); return r ? `${r[1]} ${pal} ${r[2]}`.trim() : `${pal} ${x}`; });
    return { t: `pon ${trozos.join(' y ')}` };
  }

  const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
  const SEP = /,|\.| y | e | mas | ademas | tambien | otro | otra | luego | para mi | para el | para ella /;
  /** Entre varios productos que encajan: fuera de hora no cuenta el desayuno; si quedan la versión de desayuno y la de carta, se pregunta. */
  function afina(l) {
    const ok = l.filter((p) => !MC.fueraDeHora(p));
    return ok.length ? ok : l;
  }
  function buscaPlatos(t0) {
    const t = singTxt(t0);
    const usados = [], res = [];
    const libre = (i, j) => usados.every(([a, b]) => j <= a || i >= b);
    for (const [k, l] of CLAVES) {
      const re = new RegExp(`(?:^| )(${k.split(' ').join(' +')})(?= |$)`, 'g'); let m;
      while ((m = re.exec(t))) {
        const i = m.index + (m[0].startsWith(' ') ? 1 : 0), j = i + m[1].length;
        if (!libre(i, j)) continue; usados.push([i, j]);
        const antes = t.slice(Math.max(0, i - 14), i).trim().split(/ +/);
        const w = antes.pop(); const explicita = (Number(w) > 0 && Number(w) <= 20) || !!NUM[w]; const cant = Number(w) > 0 && Number(w) <= 20 ? Number(w) : NUM[w] || 1;
        const neg = /\b(no|sin|nada de|ni)$/.test(antes.slice(-2).join(' ')) || w === 'no' || w === 'ni';
        res.push({ i, j, platos: l, cant, neg, explicita, clave: k });
      }
    }
    res.sort((a, b) => a.i - b.i);
    // «tostada de jamón», «tostada de mermelada»: la palabra general y lo que va detrás eligen el producto concreto
    for (let n = 0; n < res.length; n++) {
      const h = res[n]; if (h.borrado) continue;
      const resto = t.slice(h.j); const corte = resto.search(SEP); const ventana = (corte >= 0 ? resto.slice(0, corte) : resto);
      const palabras = ventana.split(/ +/).filter(Boolean).slice(0, 4);
      const contenido = palabras.filter((w) => !VACIAS.has(w));
      if (!contenido.length) continue;
      const base = h.clave.split(' ').filter((w) => !VACIAS.has(w));
      let mejor = [], nota = -1e9;
      const ahoraSi = PLATOS.filter((p) => !MC.fueraDeHora(p) && TOK.get(p.id) && base.every((w) => TOK.get(p.id).has(w)) && contenido.some((w) => TOK.get(p.id).has(w)));
      for (const p of (ahoraSi.length ? ahoraSi : PLATOS)) {
        const tk = TOK.get(p.id);
        if (!base.every((w) => tk.has(w))) continue;
        const usa = contenido.filter((w) => tk.has(w)).length; if (!usa) continue;
        const fuerte = (p.claves || []).some((c) => { const x = singK(norm(c)).split(' ').filter((w) => !VACIAS.has(w)); return x.length > base.length && x.every((w) => base.includes(w) || contenido.includes(w)); });
        const extra = singK(norm(p.corto || p.nombre)).split(' ').filter((w) => !VACIAS.has(w) && !base.includes(w) && !contenido.includes(w)).length;
        const v = usa * 10 + (fuerte ? 5 : 0) - extra;
        if (v > nota) { nota = v; mejor = [p]; } else if (v === nota) mejor.push(p);
      }
      if (!mejor.length || (mejor.length === h.platos.length && mejor.every((p) => h.platos.includes(p)))) continue;
      // se queda con lo que usa más palabras; la versión de desayuno y la de carta (si las dos valen) van juntas para preguntar
      let l = afina(mejor);
      const des = l.filter((p) => p.sec === 'desayunos'), otros = l.filter((p) => p.sec !== 'desayunos');
      if (des.length && !otros.length) {
        const gemelo = PLATOS.find((p) => p.sec !== 'desayunos' && base.every((w) => TOK.get(p.id).has(w)) && contenido.every((w) => TOK.get(p.id).has(w)));
        if (gemelo && !MC.fueraDeHora(des[0])) l = [des[0], gemelo];
      }
      const usadas = palabras.reduce((acc, w, k) => (contenido.includes(w) && l.some((p) => TOK.get(p.id).has(w)) ? k + 1 : acc), 0);
      const fin = h.j + (usadas ? resto.indexOf(palabras[usadas - 1]) + palabras[usadas - 1].length : 0);
      h.platos = l; const viejaJ = h.j; h.j = Math.max(h.j, fin);
      for (const o of res) if (o !== h && o.i >= viejaJ && o.i < h.j) o.borrado = true;
    }
    let lista = res.filter((h) => !h.borrado).map((h) => Object.assign(h, { platos: h.platos.length > 1 ? afina(h.platos) : h.platos }));
    // «sorbete con vodka», «cookie con helado», «tortitas con nata»: lo de detrás es una opción del mismo producto, no otro producto
    lista = lista.filter((h, n) => {
      const prev = lista[n - 1]; if (!prev || prev.platos.length !== 1 || h.explicita) return true;
      const entre = t.slice(prev.j, h.i); if (SEP.test(` ${entre} `) || entre.split(/ +/).filter(Boolean).length > 4) return true;
      const opciones = (prev.platos[0].grupos || []).map((g) => MC.grupo(F(), g)).filter(Boolean).flatMap((g) => g.items.map((it) => singK(norm(it.nombre))));
      return !opciones.some((o) => ` ${o} `.includes(` ${h.clave} `));
    });
    // «gin tonic de hendricks»: la marca es una opción del mismo producto, no otro producto
    const unidos = [];
    for (const h of lista) {
      const prev = unidos[unidos.length - 1];
      const entre = prev ? t.slice(prev.j, h.i) : '';
      if (prev && !h.explicita && h.platos.length === 1 && prev.platos.some((p) => p.id === h.platos[0].id) && !SEP.test(` ${entre} `) && entre.split(/ +/).filter(Boolean).length <= 3) {
        prev.platos = h.platos; prev.j = h.j; if (h.clave && h.clave.length >= (prev.clave || '').length) prev.clave = h.clave; continue;
      }
      unidos.push(h);
    }
    // hasta dónde llega cada uno (para leer sus opciones sin pisar al siguiente: «un café, un cortado»)
    unidos.forEach((h, n) => { h.fin = n + 1 < unidos.length ? unidos[n + 1].i : t.length; });
    return unidos;
  }
  function sinExtra(texto, item) {
    const nombre = singK(norm(item.nombre)).replace(/^(bebida de|anadir) /, '');
    return (' ' + texto + ' ').includes(' sin ' + nombre + ' ');
  }
  /** Saca del texto las opciones de un producto: «café con leche» → tipo-cafe: con-leche; «integral»; «con vodka»… */
  function deduceSel(p, t, desde, hasta, fin, porDefecto = true) {
    const trozo = singTxt(t.slice(desde, Math.min(t.length, fin ?? hasta + 60, hasta + 60)));
    const sel = {}; const faltan = [];
    for (const gid of p.grupos || []) {
      const g = MC.grupo(F(), gid); if (!g) continue;
      const flex = (x) => x.split(' ').join(' ?'); const hit = g.items.filter((it) => { const n = singK(norm(it.nombre)); const corto = n.replace(/^(con|sin|pan|cafe|bebida de|anadir) /, ''); const clave = corto.split(' ')[0]; const unaSola = clave.length > 3 && g.items.filter((o) => singK(norm(o.nombre)).replace(/^(con|sin|pan|cafe|bebida de|anadir) /, '').split(' ')[0] === clave).length === 1; return new RegExp(`\\b(${flex(n)}|${flex(corto)}${unaSola && corto !== clave ? `|(con |de )?${clave}` : ''})\\b`).test(trozo); });
      let elegidos = hit.filter((it) => g.tipo === 'uno' || !sinExtra(trozo, it)).map((x) => x.id);
      if (gid === 'vodka') elegidos = /\bcon vodka\b/.test(trozo) ? ['con'] : /\bsin vodka\b/.test(trozo) ? ['sin'] : [];
      if (g.tipo === 'uno') elegidos = elegidos.slice(0, 1);
      if (g.max) elegidos = elegidos.slice(0, g.max);
      if (porDefecto && !elegidos.length && g.tipo === 'uno' && g.obligatorio && g.items.some((i) => i.id === 'blanco')) elegidos = ['blanco'];
      if (porDefecto && !elegidos.length && g.tipo === 'uno' && g.obligatorio && g.items.some((i) => i.id === 'normal')) elegidos = ['normal'];
      if (porDefecto && !elegidos.length && gid === 'vodka') elegidos = ['sin'];
      if (elegidos.length) sel[gid] = elegidos;
      const min = g.tipo === 'uno' ? (g.obligatorio ? 1 : 0) : (g.min || 0);
      if ((sel[gid] || []).length < min) faltan.push(g.nombre.toLowerCase());
    }
    return { sel, faltan };
  }

  // ---------------------------------------------------------------- respuestas
  const R = (texto, extra = {}) => { if (extra.cards && extra.cards.length) ultimaLista = extra.cards.map((c) => c.id); return { ...extra, texto }; };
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
      const p = h.platos[0]; const { sel } = deduceSel(p, t, h.i, h.j, h.fin);
      const u = MC.precioUnidad(F(), p, sel); total += u * h.cant;
      const elec = MC.eleccionTxt(F(), p, sel);
      lineas.push(`${h.cant > 1 ? `${h.cant} × ` : ''}*${p.corto || p.nombre}*${elec ? ` (${elec.replace(/ \(\+[^)]*\)/g, '')})` : ''}: ${euros(u)}${h.cant > 1 ? ` → ${euros(u * h.cant)}` : ''}${p.agotado ? ' · agotado ahora' : ''}`);
      if (!cards.some((c) => c.id === p.id)) cards.push(tarjeta(p));
      if (hits.length === 1) {
        ultimo = p;
        if (p.desc && !elec) lineas.push(p.desc);
        if (!p.desc && /\b(lleva|incluye|ingredientes|contiene|trae)\b/.test(t)) lineas.push('En la carta solo figura el nombre. Pregunta en barra por los ingredientes antes de pedir.');
      }
    }
    if (dudas) return R(`Hay ${dudas.length} cosas que encajan, ¿cuál buscas?\n${dudas.slice(0, 6).map((p) => `• *${p.corto || p.nombre}*: ${euros(MC.desde(F(), p))}`).join('\n')}`, { cards: dudas.slice(0, 3).map((p) => tarjeta(p)) });
    const varios = cards.length > 1 || hits.some((h) => h.cant > 1);
    return R(`${lineas.join('\n')}${varios ? `\n\n*Total: ${euros(total)}*` : ''}`, { cards, op: [accion('Añadir al pedido', () => pide(hits, t), true)] });
  }
  // Fuera de la hora del desayuno: lo mismo de la carta normal (para ofrecerlo en vez de solo decir que no).
  const ALTERNATIVA = { 'd-tostada-tomate': ['tostada-tomate'], 'd-tostada-mermelada': ['tostada-mermelada'], 'd-tostada-miel': ['tostada-tomate'], 'd-tostada-jamon': ['tostada-jamon'], 'd-tostada-salmorejo': ['tostada-jamon'], 'd-croissant-mixto': ['croissant-mixto'], 'd-croissant-mermelada': ['croissant-dulce'], 'd-zumo': ['vitamina-naranja'], 'd-tarta': ['tarta-zanahoria', 'red-velvet'] };
  // bebida del desayuno según lo que se ha pedido: café solo / con leche / cortado, Cola Cao o infusión
  const BEBIDA_DES = { solo: 'cafe-solo', 'con-leche': 'cafe-leche', cortado: 'cortado' };
  const QUITA = /\b(quita\w*|quitame|borra\w*|elimina\w*|cancela\w*|vacia\w*|olvida\w*|dejalo|empieza\w* de nuevo|ya no quiero|sin el|sin la|fuera el|fuera la|no quiero (el|la|los|las|ese|esa))\b/;
  let ultimaLinea = null;
  let pendiente = null; // { x, cola, id }: pregunta de opción sin contestar
  let ultimaLista = []; // productos de la última respuesta con tarjetas: «el primero», «ponme eso»
  let nPregunta = 0;
  let alergia = ''; // si el cliente dijo que tiene alguna alergia, se le recuerda al añadir cosas // { id, sel, cant, nota } de lo último añadido: «otra», «mejor 3», «con nata», «quita eso»
  const nombreL = (l) => { const r = MC.validaLinea(F(), l); return r.ok ? `${r.linea.nombre}${r.linea.eleccion ? ` (${r.linea.eleccion})` : ''}` : (MC.plato(F(), l.id) || {}).nombre || l.id; };
  function textoAnadido(hechos) {
    const w = W();
    return `🛒 Añadido a tu pedido:\n${hechos.map((l) => `• ${l.cant} × *${l.nombre}*${l.eleccion ? ` (${l.eleccion})` : ''}${l.nota ? ` · «${l.nota}»` : ''}: ${euros(l.importe)}`).join('\n')}\n\nTotal del pedido: *${euros(w.totalCarro())}* · aún no se ha enviado (se envía desde «Mi pedido»).`;
  }
  const verPedido = () => accion('Ver mi pedido', () => { if (esMovil()) cerrar(false); W().abrePedido(); return null; }, true);
  /** Añade una línea ya completa; devuelve la línea calculada o el error. */
  function meteLinea(l) {
    const r = MC.validaLinea(F(), l);
    if (!r.ok) return { error: r.error };
    if (!W().anadeLinea({ id: l.id, cant: l.cant, sel: l.sel, nota: l.nota || '' }, true)) return { error: r.error || 'no se ha podido añadir' };
    ultimaLinea = { id: l.id, cant: l.cant, sel: l.sel, nota: l.nota || '' }; ultimo = MC.plato(F(), l.id);
    return { linea: r.linea };
  }
  /** Pregunta en el chat lo que falta (una elección de una lista corta) con un botón por opción; si es más, abre la ficha. */
  function preguntaOpcion(x, cola) {
    const g = x.grupo;
    const nom = x.p.corto || x.p.nombre;
    if (!g || g.tipo !== 'uno' || g.items.length > 8) {
      setTimeout(() => { if (esMovil()) cerrar(false); W().abreFicha(x.p.id); }, 450);
      return R(`Para *${nom}* tienes que elegir ${x.faltan.join(' y ')}: te abro sus opciones.`);
    }
    const pregunta = /^[¿]/.test(g.nombre) ? g.nombre : `${g.nombre}:`;
    const id = ++nPregunta; pendiente = { x, cola, id };
    return R(`${x.cant > 1 ? `${x.cant} × ` : ''}*${nom}* · ${pregunta}`, {
      pedido: true, unaVez: true,
      op: g.items.map((it) => accion(`${it.nombre}${Number(it.precio) ? ` (+${euros(it.precio)})` : ''}`, () => {
        if (!pendiente || pendiente.id !== id) return R('Eso ya lo habías elegido 🙂 Si quieres cambiar algo, dímelo o míralo en «Mi pedido».', { op: [verPedido()] });
        pendiente = null;
        const sel = Object.assign({}, x.sel, { [g.id]: [it.id] });
        const { faltan, grupo } = faltaDe(x.p, sel);
        if (faltan.length) return preguntaOpcion(Object.assign({}, x, { sel, faltan, grupo }), cola);
        const r = meteLinea({ id: x.p.id, cant: x.cant, sel, nota: x.nota });
        const sig = cola.shift();
        const txt = r.linea ? textoAnadido([r.linea]) : `No he podido añadirlo: ${r.error}`;
        if (sig) { const q = preguntaOpcion(sig, cola); return R(`${txt}\n\n${q.texto}`, q); }
        return R(txt, { pedido: true, op: [verPedido()] });
      })),
    });
  }
  function faltaDe(p, sel) {
    for (const gid of p.grupos || []) {
      const g = MC.grupo(F(), gid); if (!g) continue;
      const min = g.tipo === 'uno' ? (g.obligatorio ? 1 : 0) : (g.min || 0);
      if ((sel[gid] || []).length < min) return { faltan: [g.nombre.toLowerCase()], grupo: Object.assign({ id: gid }, g) };
    }
    return { faltan: [], grupo: null };
  }
  /** Por la mañana, un café (o Cola Cao, o té) y una tostada o croissant del desayuno van juntos como desayuno: sale más barato. */
  function juntaDesayunos(hits, t) {
    const bebidas = hits.filter((h) => !h.neg && h.platos.length === 1 && ['cafe', 'colacao', 'te'].includes(h.platos[0].id));
    const GEMELO = { 'tostada-tomate': 'd-tostada-tomate', 'tostada-mermelada': 'd-tostada-mermelada', 'tostada-jamon': 'd-tostada-jamon', 'croissant-mixto': 'd-croissant-mixto', 'croissant-dulce': 'd-croissant-mermelada' };
    const desDe = (h) => h.platos.find((p) => p.sec === 'desayunos' && p.id !== 'd-zumo' && !MC.fueraDeHora(p)) || h.platos.map((p) => P(GEMELO[p.id])).find((d) => d && !d.agotado && !MC.fueraDeHora(d));
    const comidas = hits.filter((h) => !h.neg && desDe(h));
    if (!bebidas.length || !comidas.length) return { hits, juntos: [] };
    const juntos = [];
    for (const c of comidas) {
      const b = bebidas.find((x) => !x.usada); if (!b) break;
      const d = desDe(c);
      let bebida = null;
      if (b.platos[0].id === 'colacao') bebida = 'colacao'; else if (b.platos[0].id === 'te') bebida = 'infusion';
      else { const { sel } = deduceSel(b.platos[0], t, b.i, b.j, b.fin); bebida = BEBIDA_DES[(sel['tipo-cafe'] || [])[0]] || null; if ((sel['tipo-cafe'] || [])[0] === 'americano') continue; }
      const cant = Math.max(1, Math.min(b.cant, c.cant));
      b.usada = true; c.usada = true;
      const { sel } = deduceSel(d, t, c.i, c.j, c.fin);
      if (bebida) sel['bebida-desayuno'] = [bebida];
      juntos.push({ p: d, cant, sel, resto: { b: b.cant - cant, c: c.cant - cant } });
      if (b.cant > cant) { b.usada = false; b.cant -= cant; }
      if (c.cant > cant) { c.usada = false; c.cant -= cant; c.platos = c.platos.filter((p) => p.sec !== 'desayunos').length ? c.platos.filter((p) => p.sec !== 'desayunos') : c.platos; }
    }
    return { hits: hits.filter((h) => !h.usada), juntos };
  }
  /** Añade al pedido lo nombrado. Lo que necesita elegir algo se pregunta en el chat con botones. */
  function pide(hits, t) {
    const w = W(); if (!w) return R(`Ahora mismo no puedo tocar el pedido. Pídelo al camarero o llama al *${tel()}*.`);
    const hechos = [], pendientes = [], fallos = [], alternativas = [], varios = [];
    const propios = hits.map((h) => ({ ...h, platos: h.platos.map((p) => {
      // Fuera de desayuno solo vale la misma tostada suelta, nunca un sustituto.
      if (!/\bdesayunos?\b/.test(t) && /^d-tostada-/.test(p.id) && MC.fueraDeHora(p)) return P(p.id.slice(2)) || p;
      return p;
    }) }));
    const { hits: sueltos, juntos } = juntaDesayunos(propios, t);
    const avisoDes = juntos.length ? `☕ Te lo pongo como *desayuno* (bebida + ${juntos.length > 1 ? 'tostadas' : juntos[0].p.id.includes('croissant') ? 'croissant' : 'tostada'}), que hasta las ${F().desayunosHasta} sale más barato que por separado.` : '';
    const items = [...juntos.map((j) => ({ p: j.p, cant: j.cant, sel: j.sel, nota: '' })), ...sueltos.filter((h) => !h.neg).map((h) => {
      if (h.platos.length > 1) return { varios: h.platos, cant: h.cant };
      const p = h.platos[0];
      const variedad = p.id === 'te' && !/^(te|tes|infusion|infusione|infusiones|te e infusione)$/.test(h.clave) ? h.clave : '';
      return { p, cant: h.cant, sel: deduceSel(p, t, h.i, h.j, h.fin).sel, nota: variedad };
    })];
    for (const x of items) {
      if (x.varios) { varios.push(x); continue; }
      const p = x.p;
      const fh = MC.fueraDeHora(p);
      if (fh) { fallos.push(`${p.corto || p.nombre}: ${fh.toLowerCase()}`); (ALTERNATIVA[p.id] || []).map(P).filter((a) => a && !a.agotado).forEach((a) => { if (!alternativas.some((q) => q.id === a.id)) alternativas.push({ ...a, _cant: x.cant }); }); continue; }
      if (p.agotado) { fallos.push(`${p.corto || p.nombre}: agotado ahora mismo`); continue; }
      const { faltan, grupo } = faltaDe(p, x.sel);
      if (faltan.length) { pendientes.push({ p, cant: x.cant, sel: x.sel, nota: x.nota, faltan, grupo }); continue; }
      const r = meteLinea({ id: p.id, cant: x.cant, sel: x.sel, nota: x.nota });
      if (r.linea) hechos.push(r.linea); else fallos.push(r.error);
    }
    const partes = [];
    if (hechos.length) partes.push(`${avisoDes && hechos.some((l) => l.id.startsWith('d-')) ? `${avisoDes}\n\n` : ''}${textoAnadido(hechos)}`);
    if (fallos.length) partes.push(`No he podido añadir:\n${fallos.map((x) => `• ${x}`).join('\n')}${alternativas.length ? `\n\nAhora tienes en la carta: ${[...new Set(alternativas)].map((a) => `*${a.corto || a.nombre}* (${euros(MC.desde(F(), a))})`).join(', ')}.` : ''}`);
    let op = [], cards = [];
    if (pendientes.length) {
      if (avisoDes && !hechos.some((l) => l.id.startsWith('d-')) && pendientes.some((x) => x.p.sec === 'desayunos')) partes.unshift(avisoDes);
      const vieja = pendiente && pendiente.x; if (vieja) pendientes.push(vieja, ...(pendiente.cola || []));
      const q = preguntaOpcion(pendientes[0], pendientes.slice(1));
      partes.push(q.texto); op = q.op || [];
    } else if (varios.length) {
      const x = varios[0];
      partes.push(`¿Cuál quieres${x.cant > 1 ? ` (${x.cant})` : ''}?\n${x.varios.slice(0, 5).map((p) => `• *${p.corto || p.nombre}*: ${euros(MC.desde(F(), p))}${p.sec === 'desayunos' ? ' (desayuno con bebida)' : ''}`).join('\n')}`);
      op = x.varios.slice(0, 4).map((p) => accion(p.corto || p.nombre, () => pide([{ i: 0, j: 0, fin: 0, platos: [p], cant: x.cant, clave: '' }], '')));
      cards = x.varios.slice(0, 3).map((p) => tarjeta(p));
    }
    if (!pendientes.length && !varios.length) {
      [...new Set(alternativas)].slice(0, 2).forEach((a) => op.push(accion(`Añadir ${a._cant > 1 ? `${a._cant} × ` : ''}${a.corto || a.nombre}`, () => pide([{ i: 0, j: 0, fin: 0, platos: [a], cant: a._cant || 1, clave: '' }], ''))));
      if (hechos.length) op.push(verPedido());
    }
    if (alergia && hechos.length) partes.push(`⚠️ Como me has dicho que tienes ${alergia === 'alergia' || alergia === 'una reacción' ? 'una alergia' : `alergia o intolerancia (${alergia})`}: *confírmalo con el camarero antes de que te lo sirvan*. Yo no puedo garantizar ingredientes ni trazas.`);
    return R(partes.join('\n\n') || 'Dime qué quieres y lo añado 🙂', { pedido: true, op, cards, unaVez: pendientes.length > 0 || varios.length > 0 });
  }
  function buscaLinea(carro, hits, t) {
    // Si hay dos cafés, «quita el solo» debe conservar el cortado.
    const indices = [];
    carro.forEach((l, i) => {
      if (hits.some((h) => {
        const claves = h.clave.split(' ').filter((w) => !VACIAS.has(w));
        if (!h.platos.some((p) => p.id === l.id) && !(claves.length && claves.every((w) => TOK.get(l.id)?.has(w)))) return false;
        const p = MC.plato(F(), l.id);
        if (!p) return false;
        const { sel } = deduceSel(p, t, h.i, h.j, h.fin, false);
        return Object.keys(sel).every((g) => sel[g].every((v) => l.sel?.[g]?.includes(v)));
      })) indices.push(i);
    });
    return indices.length > 1 ? -3 : indices[0] ?? -1;
  }
  const precisaLinea = () => R('Hay varias opciones en tu pedido. Dime cuál quieres cambiar o elígela en «Mi pedido».', { op: [verPedido()] });
  /** «otra», «lo mismo», «mejor 3», «quita la tarta», «con nata», «pan integral»: sobre el pedido y lo último añadido. */
  function cambiaPedido(t, hits) {
    const w = W(); if (!w) return null;
    const carro = w.carro();
    const idxUlt = () => (ultimaLinea ? carro.findIndex((l) => l.id === ultimaLinea.id && JSON.stringify(l.sel || {}) === JSON.stringify(ultimaLinea.sel || {}) && (l.nota || '') === (ultimaLinea.nota || '')) : -1);
    const quita = QUITA.test(t);
    if (quita) {
      const olvida = /\b(olvida\w*|dejalo|da igual|nada nada)\b/.test(t) && !hits.length;
      if (!carro.length) return R(olvida ? 'Vale, olvidado 🙂 ¿Te apetece otra cosa?' : 'Tu pedido está vacío: no hay nada que quitar.', { op: INICIO().slice(0, 2) });
      if (/\b(vacia\w*|borra\w* todo|quita\w* todo|empieza\w* de nuevo|empezar de nuevo|todo el pedido|cancela\w* (el|todo el) pedido)\b/.test(t)) { for (let k = carro.length - 1; k >= 0; k--) w.fijaLinea(k, null); ultimaLinea = null; return R('Hecho: he vaciado tu pedido. ¿Empezamos de nuevo?', { pedido: true, op: [btn('¿Qué me recomiendas?')] }); }
      if (olvida && !ultimaLinea) return R('Vale, olvidado 🙂 Tu pedido sigue como estaba.', { pedido: true, op: [verPedido()] });
      let i = -1;
      if (hits.length) i = buscaLinea(carro, hits, t);
      else if (/\b(eso|esto|lo ultimo|el ultimo|la ultima|lo de antes|todo|olvida\w*|dejalo)\b/.test(t)) i = /\btodo\b/.test(t) ? -2 : (idxUlt() >= 0 ? idxUlt() : carro.length - 1);
      if (i === -3) return precisaLinea();
      if (i === -2) { for (let k = carro.length - 1; k >= 0; k--) w.fijaLinea(k, null); ultimaLinea = null; return R('Hecho: he vaciado tu pedido. ¿Empezamos de nuevo?', { pedido: true, op: [btn('¿Qué me recomiendas?')] }); }
      if (i < 0) return R(`${hits.length ? `*${hits[0].platos[0].corto || hits[0].platos[0].nombre}* no está` : 'Eso no lo veo'} en tu pedido. Ahora llevas:\n${carro.map((l) => `• ${l.cant} × ${nombreL(l)}`).join('\n')}`, { pedido: true, op: [verPedido()] });
      const l = carro[i]; const n = hits.find((h) => h.explicita);
      const menos = n ? Math.min(l.cant, n.cant) : /\b(las|los|todas|todos|todo)\b/.test(t) || !hits.length ? l.cant : 1;
      w.fijaLinea(i, l.cant - menos > 0 ? Object.assign({}, l, { cant: l.cant - menos }) : null);
      if (idxUlt() < 0) ultimaLinea = null;
      return R(`Quitado: ${menos} × *${nombreL(l)}*.\n\nTotal del pedido: *${euros(w.totalCarro())}*.`, { pedido: true, op: w.carro().length ? [verPedido()] : [] });
    }
    const mcH = hits.length === 1 && /^(mejor|que sean|pon|ponme|cambia a|solo|al final|son|seran)\s+(\d+|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/.exec(t);
    if (mcH && /^(mejor|que sean|cambia a|al final|son|seran|solo)$/.test(mcH[1])) {
      const n = Number(mcH[2]) || NUM[mcH[2]];
      const k = buscaLinea(carro, hits, t);
      if (k === -3) return precisaLinea();
      if (k >= 0 && n > 0 && n <= 20) { const l = carro[k]; w.fijaLinea(k, Object.assign({}, l, { cant: n })); ultimaLinea = { id: l.id, cant: n, sel: l.sel, nota: l.nota || '' }; return R(`Hecho: *${n} × ${nombreL(l)}*.\n\nTotal del pedido: *${euros(w.totalCarro())}*.`, { pedido: true, op: [verPedido()] }); }
    }
    if (hits.length || !ultimaLinea) return null;
    const i = idxUlt(); if (i < 0) return null;
    const l = carro[i];
    // «otra», «otro igual», «lo mismo», «uno más», «repite»
    if (/^(y )?(otr[oa]s?( igual| mas| de lo mismo)?|lo mismo( otra vez)?|uno mas|una mas|repite|repiteme|otra vez|igual|ponme otr[oa]|pon otr[oa]|otr[oa] por favor|lo mismo|otro igual|otra igual)( para (mi|el|ella|la|mi \w+|el \w+|la \w+)| tambien| por favor| igual)*$/.test(t)) {
      const r = meteLinea({ id: l.id, cant: /lo mismo/.test(t) && !/\bpara\b/.test(t) ? ultimaLinea.cant : 1, sel: l.sel, nota: l.nota });
      return r.linea ? R(textoAnadido([r.linea]), { pedido: true, op: [verPedido()] }) : R(`No he podido añadirlo: ${r.error}`);
    }
    // «mejor 3», «que sean 2», «pon 3», «solo uno»
    const mc = /^(mejor|que sean|pon|ponme|cambia a|cambialo a|solo|al final|son|seran)\s+(\d+|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)(?: por favor)?$/.exec(t);
    const despues = /^(\d+|dos|tres|cuatro|cinco|seis)\s+(mejor|entonces)$/.exec(t);
    if (mc || despues) {
      const valor = mc ? mc[2] : despues[1];
      const n = Number(valor) || NUM[valor];
      if (n > 0 && n <= 20) { w.fijaLinea(i, Object.assign({}, l, { cant: n })); ultimaLinea.cant = n; return R(`Hecho: *${n} × ${nombreL(l)}*.\n\nTotal del pedido: *${euros(w.totalCarro())}*.`, { pedido: true, op: [verPedido()] }); }
    }
    // «con nata», «con avena», «integral», «mejor con leche», «de fresa», «sin vodka»: una opción de lo último
    const p = MC.plato(F(), l.id);
    const pideOpcion = /^(y )?(con|sin|de|mejor con|pero con|que sea con|que sea de)\s+\w+/.test(t) && t.split(' ').length <= 5;
    const otraVersion = () => { const pal = singK(norm(p.corto || p.nombre)).split(' ')[0]; const extra = singTxt(t).split(/ +/).filter((x) => x && !VACIAS.has(x) && x !== 'mejor' && x !== 'pero'); return extra.length ? PLATOS.find((q) => q.id !== p.id && TOK.get(q.id).has(pal) && extra.every((x) => TOK.get(q.id).has(x))) : null; };
    const noHay = () => {
      const q = otraVersion();
      if (!q) return noHay0();
      return R(`Esa opción no está en la ficha de *${p.corto || p.nombre}*. Puedes ver *${q.corto || q.nombre}* (${euros(MC.desde(F(), q))}) y decidir si lo prefieres.`, { cards: [tarjeta(q)], op: [verPedido()] });
    };
    const noHay0 = () => R(`*${p.corto || p.nombre}* no tiene esa opción en la carta.${/avena|soja|vegetal|lactosa/.test(t) ? ' La bebida de avena solo aparece en los desayunos y en los batidos.' : ''} Si lo quieres así, pregúntalo al camarero.`, { op: [verPedido()] });
    if (!p) return null;
    if (!(p.grupos || []).length) return pideOpcion ? noHay() : null;
    if (/\?|\b(teneis|tienes|tienen|hay|cuanto|que|cual)\b/.test(t) || t.split(' ').length > 6) return null;
    const { sel } = deduceSel(p, t, 0, t.length, t.length, false);
    for (const id of p.grupos || []) {
      const g = MC.grupo(F(), id);
      if (g?.tipo !== 'varios') continue;
      const anteriores = (l.sel || {})[id] || [];
      if (sel[id] || anteriores.length) sel[id] = [...new Set([...anteriores, ...(sel[id] || [])])]
        .filter((v) => !g.items.some((it) => it.id === v && sinExtra(singTxt(t), it)));
    }
    const cambia = Object.keys(sel).filter((g) => JSON.stringify(sel[g]) !== JSON.stringify(l.sel?.[g] || []));
    if (!cambia.length) return pideOpcion ? noHay() : null;
    const nueva = { ...l.sel, ...sel };
    if (!w.fijaLinea(i, Object.assign({}, l, { sel: nueva }))) return R('Esa opción no se puede con ese producto.');
    ultimaLinea.sel = nueva;
    const r = MC.validaLinea(F(), { id: l.id, cant: l.cant, sel: nueva });
    return R(`Cambiado: *${l.cant} × ${nombreL({ id: l.id, cant: l.cant, sel: nueva })}*${r.ok ? `: ${euros(r.linea.importe)}` : ''}.\n\nTotal del pedido: *${euros(w.totalCarro())}*.`, { pedido: true, op: [verPedido()] });
  }

  // ---------------------------------------------------------------- llevar a la zona de la página de la que se pregunta
  // Como en el asistente de AJ7: al contestar, la página se coloca en lo que se ha preguntado (el producto, su parte de la
  // carta, el horario, cómo llegar, los alérgenos…) y lo resalta.
  const FAMILIAS = [
    [/\b(cerveza\w*|birra\w*|cana|canas)\b/, '🍺 *Cervezas*', (p) => ['copa-mahou', 'tercio-mahou', 'mahou-sin', 'mahou-sg', 'alhambra', 'arriaca-rubia', 'arriaca-ipa'].includes(p.id)],
    [/\b(vino|vinos)\b/, '🍷 *Vinos*', (p) => ['verdejo', 'ribera', 'tinto-verano', 'martini'].includes(p.id)],
    [/\b(refresco\w*)\b/, '🥤 *Refrescos*', (p) => ['coca-fanta', 'refrescos', 'zumos-envase', 'zumo-tomate', 'kombucha', 'agua'].includes(p.id)],
    [/\b(zumo|zumos)\b/, '🍊 *Zumos naturales*', (p) => p.sec === 'zumos' || p.id === 'd-zumo'],
    [/\b(batido|batidos)\b/, '🥤 *Batidos*', (p) => p.sec === 'batidos' && /batido|merengada|horchata/.test(p.id)],
    [/\b(crepe|crepes|crep)\b/, '🥞 *Crepes*', (p) => /crepe|tortitas/.test(p.id)],
    [/\b(helado|helados)\b/, '🍨 *Helados*', (p) => /helado|brownie|coulant/.test(p.id)],
    [/\b(tostada|tostadas)\b/, '🍞 *Tostadas*', (p) => /tostada/.test(p.id)],
    [/\b(copa|copas|combinado\w*|cubata\w*)\b/, '🍸 *Copas*', (p) => p.sec === 'copas'],
    [/\b(croissant\w*|cruasan\w*)\b/, '🥐 *Croissants*', (p) => /croissant/.test(p.id)],
    [/\b(yogur\w*)\b/, '🥣 *Yogures*', (p) => /yogur/.test(p.id)],
    [/\b(sandwich\w*|bocadillo\w*|salado\w*)\b/, '🥪 *Salados*', (p) => p.sec === 'salados'],
    [/\b(cafes)\b/, '☕ *Cafés*', (p) => ['cafe', 'capuchino', 'bombon', 'vienes'].includes(p.id)],
  ];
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
  function contestaPendiente(crudo) {
    if (!pendiente) return null;
    if (/[¿?]/.test(crudo)) return null;
    const { x, cola } = pendiente;
    const t = singK(norm(crudo).replace(/^(?:por favor |mejor |el de |la de )/, '').replace(/ (?:por favor|porfa|gracias)$/, ''));
    // Una opción ha de ser la respuesta completa. Su nombre también sale en preguntas y avisos.
    const it = x.grupo.items.find((y) => {
      const n = singK(norm(y.nombre));
      const corto = n.replace(/^(con|pan|cafe|bebida de|anadir) /, '');
      return t === n || t === corto || (!/^sin /.test(n) && t === 'con ' + corto);
    });
    if (!it) return null;
    const b = preguntaOpcion(x, cola).op.find((o) => o.txt.startsWith(it.nombre)); // reconstruye la acción de ese botón
    return b ? b.hacer() : null;
  }
  function responder(crudo) {
    const antes = pendiente;
    const r0 = contestaPendiente(crudo);
    if (r0) return r0;
    const pregunta = norm(crudo).replace(/^(?:lleva|incluye|trae|viene con) (?:el |la )?/, '');
    if (antes && (['que lleva', 'que incluye'].includes(norm(crudo)) ||
        (pregunta !== norm(crudo) && antes.x.grupo.items.some((it) => norm(it.nombre) === pregunta)))) {
      const { p, grupo } = antes.x;
      return R([p.desc, `Te falta elegir entre ${grupo.items.map((it) => it.nombre).join(' o ')}. Aún no lo he añadido.`].filter(Boolean).join('\n'), { op: preguntaOpcion(antes.x, antes.cola).op, unaVez: true });
    }
    if (antes && /^(?:no|no gracias|cancela(?: eso|lo)?|olvidalo|dejalo|nada|mejor no|quita eso|no lo quiero)$/.test(norm(crudo))) {
      pendiente = null;
      return R('Lo dejamos aquí. Tu pedido sigue como estaba.', { op: [verPedido()] });
    }
    if (antes && /^(?:vacia|borra|cancela|quita)\w* (?:todo|el pedido)/.test(norm(crudo))) pendiente = null;
    const r = responder0(crudo);
    // si queda una pregunta sin contestar y la respuesta va de otra cosa, se recuerda (no se pierde nada en silencio)
    if (r && antes && pendiente === antes && !r.unaVez) {
      const nom = antes.x.p.corto || antes.x.p.nombre;
      r.texto += `\n\n⏳ Te falta elegir para *${nom}*: ${antes.x.grupo.nombre.toLowerCase().replace(/[¿?:]/g, '')}.`;
      r.op = [...(r.op || []).slice(0, 3), accion(`Elegir para ${nom}`, () => pendiente === antes ? preguntaOpcion(antes.x, antes.cola) : R('Esa elección ya está cerrada.', { op: [verPedido()] }), true)];
    }
    if (r && !r.ir) { const z = deduceIr(norm(crudo), r); if (z) r.ir = z; }
    return r;
  }
  function responder0(crudo) {
    indice();
    const f = F(); let t = norm(crudo);
    if (!t) return R('Dime qué te apetece y te ayudo 🙂', { op: INICIO() });
    // Una urgencia interrumpe también las elecciones pendientes y sus botones anteriores.
    if (/\b(can t breathe|cannot breathe|cant breathe|trouble breathing|difficulty breathing|choking|throat closing|swollen (tongue|lips|throat)|chest pain|anaphylaxis)\b/.test(t)) {
      pendiente = null;
      alergia = 'una reacción';
      return R('Call *112* now. Alert the café staff immediately.', { op: [lnk('Call 112', 'tel:112')] });
    }
    if (/\b(no puedo respirar|no respiro|me cuesta respirar|me ahogo|ahogando|hinch\w*|inflamad\w*|reaccion\w*|me ha sentado mal|me he puesto malo|me encuentro mal|me siento mal|estoy mal|mareo|mareado|mareada|me he mareado|me mareo|desmay\w*|dolor de pecho|duele el pecho|me duele|pinchazo|vomit\w*|ronchas|urticaria|picor|me pica|labios|garganta cerrada|intoxica\w*|urgencia\w*|ambulancia|anafila\w*|epipen|adrenalina)\b/.test(t)) {
      pendiente = null;
      alergia = alergia || 'una reacción';
      return R(`⚠️ *Llama ya al 112.* No esperes a ver si se pasa.

Avisa también al personal del local ahora mismo (o al *${tel()}*). Desde aquí no puedo valorar síntomas.`, { op: [lnk('Llamar al 112', 'tel:112'), ...(W() && W().mesa() && W().mesa() !== 'barra' ? [accion('Avisar al camarero', () => avisaCamarero('camarero'))] : []), lnk('Llamar al local', telHref())] });
    }
    if (/https?:\/\/|www\.|bit\.ly/i.test(crudo)) return R('Por seguridad no abro enlaces. ¿Te ayudo con la carta o el horario?', { op: INICIO().slice(0, 3) });
    if (/\b(?:\d[ -]?){13,19}\b/.test(crudo) || /\bES\d{2}[ \d]{10,}/i.test(crudo)) return R('No escribas aquí números de tarjeta ni de cuenta. El pago con el móvil en esta demostración es simulado.');
    if (/\b(allergic|allergies|allergy|nuts?|peanuts?|coeliac|celiac disease|gluten free|lactose intolerant)\b/.test(t)) {
      pendiente = null;
      alergia = 'alergia';
      return R('Please ask the staff for the *allergen menu* before ordering. I can’t confirm ingredients or rule out traces.', { op: [lnk('Call the café', telHref())] });
    }
    if (/\b(book|reserve|reservation|whole cake|birthday cake)\b/.test(t)) {
      return R('I can’t book tables or take special orders here. Please call *'+tel()+'* to ask the café.', { op: [lnk('Call the café', telHref())] });
    }
    if (/\b(?:don t|dont|do not|not yet|just looking)\b/.test(t)) return R('I’ll leave your order as it is.');
    // inglés: lo básico en inglés (P32)
    if (/^(hi|hello|hey there|good morning|good afternoon)( please)?$|\b(english|do you speak|opening hours|menu please|where are you)\b/.test(t)) {
      return R(`Hi! We’re at ${f.direccion}, ${f.ciudad}. Scan the QR code at your table to order. Breakfast is available until ${f.desayunosHasta}. Please call *${tel()}* to check opening hours.`, { op: [lnk('Google Maps', f.mapa), btn('Menu', 'que hay en la carta')] });
    }
    const mesaReservada = /\b(guard\w*|apart\w*|cog\w*|prepar\w*) (una |la |mi )?mesa\b/.test(t);
    if (mesaReservada || /\breserv\w*\b/.test(t)) return R(`Por el chat no se reservan mesas. Llama al *${tel()}* para consultar si hay sitio.`, { op: [lnk('Llamar al local', telHref())] });
    if (/\b(no (me |nos |lo |la |los |las )*(pongas|anadas|apuntes|traigas|pidas|quiero pedir|voy a pedir|quiero un|quiero una|quiero otro)|todavia no|aun no|solo (estoy )?mirando|de momento no|no hagas el pedido|no (me |lo |la )?quites)\b/.test(t)) {
      return R('De acuerdo, dejo tu pedido como está.');
    }
    if (alergia && /\b(recomiend\w*|sugier\w*|aconsej\w*|que (me )?(pido|puedo)|merendar|presupuesto|que (puedo )?tomar|mejor opcion|recommend\w*)\b/.test(t)) {
      return R('Antes de elegir, pide la *carta de alérgenos* y consúltalo con el camarero. No puedo garantizar ingredientes ni descartar trazas.', { op: [lnk('Llamar al local', telHref())] });
    }
    const cantidadNueva = /^(?:no mejor|perdon|perdona|mejor dicho) (\d+|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)$/.exec(t);
    if (cantidadNueva && ultimaLinea) return cambiaPedido('mejor ' + cantidadNueva[1], []) || R('¿De qué producto quieres cambiar la cantidad?');
    let t2 = corrige(t); const cor = trasCorreccion(t2); t2 = cor.t;
    // No borres la línea anterior al interpretar «perdón» o un cambio sin identificar.
    if (cor.sobreUltima && ultimaLinea && !buscaPlatos(t2).length) {
      return cambiaPedido(t2, []) || R('¿Qué quieres cambiar de tu pedido?', { op: [verPedido()] });
    }
    t = t2;
    const hits = buscaPlatos(t);
    const unicos = [...new Set(hits.filter((h) => h.platos.length === 1).map((h) => h.platos[0]))];
    let nombrados = [...new Set(hits.flatMap((h) => h.platos))];
    const anafora = !nombrados.length && ultimo && /^(y |e )?(que|cuanto|cuales|tiene|lleva|alergenos|ingredientes|y eso|de que)\b/.test(t) && t.split(' ').length <= 6 && !/\b(todo|total|llevo|suma|son|tarda\w*|pedido|cuenta|falta)\b/.test(t) && !/^(y )?(cuanto|cuanto es|cuanto sale|cuanto seria|cuanto va)$/.test(t);
    if (anafora && !/alerg|trazas|intoleran|gluten|lactosa|celiac/.test(t)) {
      nombrados = [ultimo];
      if (/\b(cuanto|precio|vale|cuesta)\b/.test(t)) return precios([{ i: 0, j: 0, platos: [ultimo], cant: 1 }], t);
    }
    // alergias, intolerancias, veganos: nunca se asegura nada; siempre a la carta de alérgenos y al personal (P02)
    const tipoAl = /\b(gluten|celiac\w*)\b/.test(t) ? 'gluten' : /\b(lactosa|leche de vaca|lacteo\w*|proteina de la leche)\b/.test(t) ? 'lactosa' : /\b(frutos secos|fruto seco|nuez|nueces|almendra\w*|avellana\w*|cacahuete\w*|pistacho\w*)\b/.test(t) ? 'frutos secos' : /\b(huevo\w*)\b/.test(t) ? 'huevo' : /\b(soja)\b/.test(t) ? 'soja' : /\b(sesamo)\b/.test(t) ? 'sésamo' : '';
    const bebidaVegetal = /\b(leche|bebida) (de |sin )?(soja|avena|almendra\w*|vegetal|sin lactosa|desnatada|semi\w*)\b/.test(t) || /\b(leche vegetal|bebida vegetal)\b/.test(t);
    if (bebidaVegetal && !/\b(alerg\w*|intoleran\w*|trazas|celiac\w*)\b/.test(t)) {
      const avena = PLATOS.filter((p) => (p.grupos || []).some((g) => /avena/.test(g) || ((MC.grupo(f, g) || {}).items || []).some((it) => /avena/i.test(it.nombre))));
      return R(`En la carta solo aparece *bebida de avena*, y solo en ${avena.length ? avena.slice(0, 4).map((p) => `*${p.corto || p.nombre}*`).join(', ') : 'algunos productos'}. Si quieres el café con otra bebida (soja, sin lactosa…), pregúntalo en barra o al *${tel()}*: no quiero prometerte algo que no sé si tienen.${alergia ? '\n\nY recuerda avisar de tu alergia al camarero.' : ''}`, { op: [lnk(`Llamar al ${tel()}`, telHref())] });
    }
    if (tipoAl || /\b(alerg\w*|intoleran\w*|trazas|contaminacion cruzada|vegan\w*|vegetarian\w*)\b/.test(t) || (alergia && /\b(garantiz\w*|apt[oa]s?|puedo (tomar\w*|comer\w*|pedir\w*)|contiene\w*|es seguro|seguro que)\b/.test(t))) {
      const vegano = /\b(vegan\w*|vegetarian\w*)\b/.test(t);
      pendiente = null;
      if (vegano && !tipoAl && !/alerg|intoleran|trazas/.test(t)) return R('La carta no identifica las opciones veganas o vegetarianas. Pregunta en barra qué pueden prepararte.', { op: [lnk('Llamar al local', telHref())] });
      alergia = tipoAl || alergia || 'alergia';
      const sg = PLATOS.filter((p) => (p.etiquetas || []).includes('singluten'));
      let base;
      if (tipoAl === 'gluten') base = `${sg.length ? `En la carta vienen marcados *sin gluten*: ${sg.map((p) => `*${p.corto || p.nombre}*`).join(' y ')}.` : 'En la carta no hay productos marcados sin gluten.'} Lo que no te puedo asegurar es que algo esté libre de trazas.`;
      else base = `En la carta no viene qué productos llevan ${tipoAl || 'cada alérgeno'}, así que *no te puedo decir qué es apto* ni recomendarte nada como seguro.`;
      return R(`${base}\n\n⚠️ Tienen *carta de alérgenos* en el local: pídela y *avisa al camarero de tu ${tipoAl ? `alergia o intolerancia (${tipoAl})` : 'alergia'}* antes de pedir. Con una alergia grave, confírmalo siempre con el personal.`, { cards: tipoAl === 'gluten' ? sg.slice(0, 2).map((p) => tarjeta(p)) : [], op: [accion('Ver los alérgenos', () => { irA('alergenos', esMovil()); return null; }), ...(W() && W().mesa() && W().mesa() !== 'barra' ? [accion('Avisar al camarero', () => avisaCamarero('camarero'))] : []), lnk(`Llamar al ${tel()}`, telHref())] });
    }
    // reservas, encargos, tartas enteras, wifi…: no está en la información; nunca se añade al pedido
    if (/\b(reserv\w*|encarg\w*|tarta entera|tartas enteras|tarta grande|tarta de cumpleanos|cumpleanos|cumple|por encargo|para llevar entera|catering|terraza|wifi|internet|domicilio|glovo|just eat)\b/.test(t) || (/\btarta\b/.test(t) && /\b(para \d+|para (seis|siete|ocho|nueve|diez|doce|quince|veinte) personas|entera)\b/.test(t))) {
      const que = /\breserv/.test(t) ? 'Por el chat no se reservan mesas' : /\b(encarg\w*|entera|enteras|grande|cumple\w*|catering|para \d+)\b/.test(t) ? 'En la carta solo vienen tartas por porciones; si hacen tartas enteras o de encargo no lo sé' : 'Eso no lo tengo en la información del local';
      return R(`${que}. Puedes consultarlo en barra o llamar al *${tel()}*.`, { op: [lnk(`Llamar al ${tel()}`, telHref()), btn('¿Qué tartas tenéis?')] });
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
    // Informarse no debe cambiar la comanda, aunque el texto incluya «quiero» o «pedir».
    if (/\b(quiero saber|quisiera saber|estoy pensando|estamos pensando|me pregunto|antes de pedir|si (pido|pedimos|quisiera)|puedo pedir|se puede pedir|podria pedir|teneis|hay|que (lleva|incluye|trae)|cuanto (pago|pagaria|seria|vale|sale|son|cuesta)|precio de)\b/.test(t) && hits.length) {
      return precios(hits, t);
    }
    if (/\b(quiero|ponme|pon|pido|cambia\w*|traeme|anade)\b/.test(t) && t.split(' ').some((w) => NO_CARTA.test(w) && !VOCAB.has(sing(w))) && !hits.length) {
      return R('Eso no aparece en la carta. Tu pedido sigue igual. ¿Quieres ver lo que hay?', { op: [btn('Ver la carta', 'carta')] });
    }
    if (hits.length > 1 && hits.some((h, i) => i > 0 && /\bo\b/.test(t.slice(hits[i - 1].j, h.i)))) {
      return R('¿Cuál de las opciones prefieres? Dime solo la que quieres y la cantidad. Aún no he añadido nada.');
    }
    if (/^(?:un|una|dos|tres|\d+) .* (?:pero |mejor )?no$/.test(t)) return R('De acuerdo, no lo añado.');
    // cambios sobre el pedido: «quita la tarta», «otra», «mejor 3», «con nata»
    const pregunta = /\?/.test(crudo) || /\b(cuanto|cuesta|cuestan|vale|valen|precio|teneis|tienes|tienen|hay|lleva|llevan|que|cual|cuales|como)\b/.test(t.replace(/^((vale|ok|venga|pues|bueno|si|y) )+/, ''));
    // «no quiero el café, pon una infusión», «quita la tarta y pon un brownie»: primero se quita, luego se añade
    const mq = QUITA.exec(t); const ma = mq ? /\b(pon|ponme|ponnos|anade|anademe|quiero|traeme|cambialo por|cambiala por|en su lugar|mejor pon|y pon)\b/.exec(t.slice(mq.index + mq[0].length)) : null;
    if (mq && ma) {
      const corte = mq.index + mq[0].length + ma.index;
      const r1 = cambiaPedido(t.slice(0, corte), hits.filter((h) => h.i < corte));
      const r2 = pide(hits.filter((h) => h.i >= corte && !h.neg), t);
      return R([r1 && r1.texto, r2.texto].filter(Boolean).join('\n\n'), { pedido: true, op: r2.op, cards: r2.cards });
    }
    const cambio = pregunta && !QUITA.test(t) ? null : cambiaPedido(t, hits.filter((h) => !h.neg || QUITA.test(t)));
    if (cambio) return cambio;
    // pedir: «pon 2 cafés con leche», «quiero una red velvet», «añade…» (con negaciones: «no quiero café»);
    // en la mesa también vale sin verbo: «una kombucha y un agua», «2 cortados por favor»
    const quierePedir = /\b(pon|ponme|ponnos|pongo|ponla|ponlo|ponlas|ponlos|pongan|añade|anade|anademe|anadelo|anadela|agrega|quiero|queremos|quisiera|pedir|pido|pedimos|traeme|traenos|tráeme|me pones|nos pones|me traes|nos traes|apunta|apuntame|para mi|y otro|y otra|me pido|nos pedimos|me la pones|me lo pones)\b/.test(t);
    const implicito = !pregunta && hits.length && (hits.filter((h) => h.explicita).length >= 2 || /^((somos|seremos|para) (\d+|dos|tres|cuatro|cinco|seis|siete|ocho)( personas)? )/.test(t) || /\b(para la mesa|para nosotros|para compartir|para mi amig\w*)\b/.test(t) || /^((hola|buenas|oye|porfa|perdona|vale|pues|entonces|bueno|venga|ok|y|e|ah|si|tambien|ademas|luego) +)*(\d+|un|una|uno|unos|unas|dos|tres|cuatro|cinco|seis|siete|ocho|otro|otra)\b/.test(t) || /\b(por favor|porfa|porfavor|gracias)$/.test(t));
    if ((quierePedir && !/\bcuanto\b/.test(t) || implicito) && hits.length) {
      if (hits.every((h) => h.neg)) return R('Vale, no lo añado. ¿Quieres otra cosa?', { op: [btn('¿Qué me recomiendas?')] });
      const r = pide(hits, t);
      const sueltas = FAMILIAS.filter(([re]) => { const m = re.exec(t); return m && !hits.some((h) => m.index >= h.i && m.index < h.j) && !/\b(con|sin|de|y de)\s+$/.test(t.slice(0, m.index)); });
      if (sueltas.length && !(r.op || []).some((o) => !/^(Ver mi pedido|Añadir )/.test(o.txt))) {
        const [reF, , filtro] = sueltas[0]; const nom = sing(reF.exec(t)[0]); const l = PLATOS.filter(filtro).filter((x) => !MC.fueraDeHora(x) && !x.agotado).slice(0, 4);
        if (l.length) return R(`${r.texto}\n\n¿Y qué ${nom} quieres?\n${l.map((x) => `• *${x.corto || x.nombre}*: ${euros(MC.desde(f, x))}`).join('\n')}`, { pedido: true, op: l.map((x) => accion(x.corto || x.nombre, () => pide([{ i: 0, j: 0, fin: 0, platos: [x], cant: 1, clave: '' }], ''))) });
      }
      return r;
    }
    // «ponme el primero», «el segundo», «ponme eso» tras una lista de varios
    const ORD = { primero: 0, primera: 0, '1': 0, segundo: 1, segunda: 1, '2': 1, tercero: 2, tercera: 2, '3': 2, cuarto: 3, cuarta: 3, '4': 3 };
    const mo = !hits.length && /\b(el|la|lo del|el del) (primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|ultim[oa]|1|2|3|4)\b/.exec(t);
    const lista0 = ultimaLista.map(P).filter(Boolean);
    if (mo && lista0.length && (quierePedir || /^(y |vale |pues |si )*(el|la) /.test(t))) {
      const k = /^ultim/.test(mo[2]) ? lista0.length - 1 : ORD[mo[2].replace(/r$/, 'ro')] ?? ORD[mo[2]];
      const q = lista0[k]; if (q) return pide([{ i: 0, j: 0, fin: 0, platos: [q], cant: 1, clave: '' }], '');
    }
    if (!hits.length && lista0.length > 1 && (quierePedir || /^(vale |pues |si |venga |ok )*(eso|esos|esas|todo eso)( por favor)?$/.test(t)) && /\b(eso|esos|esas|esto|lo que dices|lo que me has dicho)\b/.test(t)) {
      return R('¿Cuál te pongo?', { op: lista0.slice(0, 4).map((q) => accion(q.corto || q.nombre, () => pide([{ i: 0, j: 0, fin: 0, platos: [q], cant: 1, clave: '' }], ''))), unaVez: true });
    }
    // «cámbialo por un batido de fresa», «en vez del cola cao, un batido»
    const mcam = /\b(cambia\w*|en vez de|en lugar de)\b(.*?)\bpor\b(.*)$/.exec(t) || /\b(en vez de|en lugar de)\b(.*?)(?:,| pon| ponme| quiero)(.*)$/.exec(t);
    if (mcam) {
      const corte = t.length - mcam[3].length;
      const fuera = hits.filter((h) => h.i < corte);
      const w = W(); const c = w ? w.carro() : [];
      let k = -1;
      if (fuera.length) k = buscaLinea(c, fuera, t);
      else if (ultimaLinea && !mcam[2].trim()) k = c.findIndex((l) => l.id === ultimaLinea.id && JSON.stringify(l.sel || {}) === JSON.stringify(ultimaLinea.sel || {}) && (l.nota || '') === ultimaLinea.nota);
      if (k < 0) return precisaLinea();
      const nuevos = hits.filter((h) => h.i >= corte && !h.neg);
      const h = nuevos[0];
      if (nuevos.length !== 1 || h.platos.length !== 1) return R('No tengo claro el cambio. Tu pedido sigue igual.', { op: [verPedido()] });
      const p = h.platos[0];
      const linea = { id: p.id, cant: h.explicita ? h.cant : c[k].cant, sel: deduceSel(p, t, h.i, h.j, h.fin).sel, nota: '' };
      if (p.agotado || MC.fueraDeHora(p) || !MC.validaLinea(F(), linea).ok || !w.fijaLinea(k, linea)) {
        return R('No he podido hacer ese cambio. Revisa las opciones en la carta. Tu pedido sigue igual.', { op: [verPedido()] });
      }
      ultimaLinea = linea; ultimo = p;
      return R(`Cambio hecho. Ahora tienes *${linea.cant} × ${nombreL(linea)}*. El total es *${euros(w.totalCarro())}*.`, { pedido: true, op: [verPedido()] });
    }
    // «vale, ponla», «añádelo», «me la pones»: lo último de lo que se ha hablado
    if (!hits.length && ultimo && (/^(?:vale |pues |si |venga |ok |y )*(?:ponla|ponlo|anadelo|anadela|me lo pones|me la pones|ponme (?:esa|ese|eso)|quiero (?:esa|ese|eso))(?: por favor)?$/.test(t) || /^(vale |pues |si |venga |ok )*(esa|ese|eso|esa misma|ese mismo|la primera|el primero|me lo quedo|me la quedo)( por favor)?$/.test(t))) {
      return pide([{ i: 0, j: 0, fin: 0, platos: [ultimo], cant: /\b(dos|2)\b/.test(t) ? 2 : 1, clave: '' }], '');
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
      return R(`*${p.nombre}* · ${MC.tieneSuplementos(f, p) ? 'desde ' : ''}${euros(MC.desde(f, p))}\n${p.desc || 'En la carta no viene el detalle de ingredientes: pregúntalo al personal.'}${alergia ? '\n\n⚠️ Con tu alergia, *no te fíes de esta descripción*: pide la carta de alérgenos y confírmalo con el camarero.' : ''}${grupos.length ? `\n\nPuedes elegir: ${grupos.map((g) => `${g.nombre.toLowerCase()} (${g.items.map((i) => i.nombre.toLowerCase()).join(', ')})`).join('; ')}.` : ''}\n\nAlérgenos: pide la carta de alérgenos en el local.`, { cards: [tarjeta(p)] });
    }
    // presupuesto
    const dinero = /(\d+(?:[.,]\d{1,2})?)\s*(?:€|euros?\b|eur\b|pavos\b)/i.exec(crudo);
    const gente = (() => { const m = /\b(?:para|somos|seremos)\s+(\d+|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/.exec(t); return m ? Number(m[1]) || NUM[m[1]] || 0 : 0; })();
    if (dinero && /\b(somos|para|tengo|tenemos|con|presupuesto|hasta|gastar|llevo|llevamos|me llega|da para|que pido|que puedo|entre todos)\b/.test(t)) {
      const euro = Number(dinero[1].replace(',', '.')); const n = Math.max(1, gente); const porCab = euro / n;
      const ahora = MC.ahora();
      const opciones = PLATOS.filter((p) => !p.agotado && !MC.fueraDeHora(p, ahora) && !(p.etiquetas || []).includes('alcohol') && MC.desde(f, p) <= porCab + 1e-6 && p.sec !== 'copas').sort((a, b) => MC.desde(f, b) - MC.desde(f, a));
      const des = opciones.filter((p) => p.sec === 'desayunos').slice(0, 2), dul = opciones.filter((p) => p.sec === 'dulces').slice(0, 2), res = opciones.filter((p) => !['desayunos', 'dulces'].includes(p.sec)).slice(0, 2);
      const top = [...des, ...dul, ...res].slice(0, 5);
      if (!top.length) return R(`Con ${euros(euro)}${n > 1 ? ` para ${n}` : ''} no encuentro una opción para cada persona dentro del presupuesto.`);
      const cafe = P('cafe'), tarta = ['red-velvet', 'tarta-zanahoria'].map(P).find((p) => p && !p.agotado);
      // una propuesta que suma de verdad: un café por persona y las tartas que quepan con lo que sobra
      let plan = '';
      if (cafe && !cafe.agotado && tarta) {
        const pc = MC.desde(f, cafe); const k = Math.min(n, Math.floor((euro - n * pc + 1e-6) / tarta.precio));
        if (n * pc <= euro + 1e-6) { const tot = n * pc + Math.max(0, k) * tarta.precio; plan = `Una idea que cuadra: *${n} × café*${k > 0 ? ` + *${k} × ${tarta.nombre}*${k < n ? ' para compartir' : ''}` : ''} = *${euros(tot)}*${euro - tot > 0.009 ? ` (te sobran ${euros(euro - tot)})` : ''}.\n\n`; }
      }
      return R(`Con ${euros(euro)}${n > 1 ? ` para ${n} (${euros(porCab)} por persona)` : ''}:\n\n${plan}${n > 1 ? 'Cada uno puede tomar *una* de estas cosas sin pasarse:' : 'Te da para cualquiera de estas:'}\n${top.map((p) => `• *${p.corto || p.nombre}*: ${euros(MC.desde(f, p))}`).join('\n')}${des.length ? '\n\nLos desayunos tienen ese precio hasta las 12:30.' : ''}`, { cards: top.slice(0, 3).map((p) => tarjeta(p)), op: plan ? [accion('Pedir esa idea', () => pide([{ i: 0, j: 0, fin: 0, platos: [cafe], cant: n, clave: '' }, ...(Math.floor((euro - n * MC.desde(f, cafe) + 1e-6) / tarta.precio) > 0 ? [{ i: 0, j: 0, fin: 0, platos: [tarta], cant: Math.min(n, Math.floor((euro - n * MC.desde(f, cafe) + 1e-6) / tarta.precio)), clave: '' }] : [])], ''), true)] : [] });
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
    if (/\b(tarta|tartas|pastel\w*|dulce|dulces|postre\w*|merienda)\b/.test(t) && !unicos.some((p) => p.id !== 'tarta-dia')) {
      const tartas = sec('dulces').filter((p) => /tarta|red-velvet/.test(p.id));
      if (!tartas.length) return R('Ahora mismo no hay tartas en la carta. Pregunta en barra.');
      return lista('🍰 *Tartas caseras*', tartas, 'Qué otras hay hoy en la vitrina te lo dicen en barra.');
    }
    if (/\b(desayun\w*|tostada\w*|almorzar)\b/.test(t) && !unicos.length) {
      const fh = MC.fueraDeHora({ soloHasta: f.desayunosHasta });
      if (fh) return lista(`El desayuno termina a las ${f.desayunosHasta}. Si te apetece una tostada, ahora puedes pedirla por separado.`, sec('salados').filter((p) => p.id.startsWith('tostada') && !p.agotado && !MC.fueraDeHora(p)), '');
      return lista(`☕ *Desayunos* (precio de desayuno hasta las ${f.desayunosHasta}):`, sec('desayunos'), fh ? `Ahora ya han pasado las ${f.desayunosHasta}: las tostadas siguen en *Salados* con su precio normal.` : 'Elige café solo o con leche, Cola Cao o infusión, y pan blanco o integral.');
    }
    if (/\b(recomiend\w*|aconsej\w*|sugier\w*|que pido|que me pido|lo mejor|especialidad|famoso|tipico|primera vez|no se que)\b/.test(t)) {
      if (/\b(salado\w*|salada\w*|sin dulce\w*)\b/.test(t)) {
        const opciones = sec('salados').filter((p) => !p.agotado && !MC.fueraDeHora(p));
        return opciones.length ? lista('¿Algo salado? Puedes elegir entre estas opciones.', opciones.slice(0, 4), '') : R('Pregunta en barra qué opciones saladas quedan hoy.');
      }
      const l = ['red-velvet', 'tarta-zanahoria', 'te', 'batido-galleta', 'gofre'].map(P).filter((p) => p && !p.agotado);
      return l.length ? lista('Para merendar, ¿te apetece una porción de tarta o algo de beber?', l.slice(0, 4), 'Dime cuál te apetece o toca el plato para verlo.') : R('Pregunta en barra qué queda hoy.');
    }
    if (/\b(barat\w*|economic\w*)\b/.test(t)) { const l = PLATOS.filter((p) => !p.agotado && !MC.fueraDeHora(p)).sort((a, b) => MC.desde(f, a) - MC.desde(f, b)).slice(0, 5); return lista('Lo más económico ahora:', l); }
    if (/\b(oferta\w*|promo\w*|descuento\w*)\b/.test(t)) return R(`En la carta no hay ofertas aparte. Lo que sí tiene precio especial son los *desayunos* hasta las ${f.desayunosHasta} (por ejemplo, café con tostada de tomate a ${euros((P('d-tostada-tomate') || { precio: 2.7 }).precio)}).`);
    if (!hits.length && /^(y )?(teneis|tienes|tienen|hay|haceis|hay algo de|venden|vendeis)\b/.test(t) && !FAMILIAS.some(([re]) => re.test(t)) && !/\b(wifi|terraza|mesa|sitio|hora|abierto|bano|aseo)\b/.test(t)) {
      const que = t.replace(/^(y )?(teneis|tienes|tienen|hay|haceis|hay algo de|venden|vendeis)\s*/, '').replace(/\s*(por favor|aqui|hoy)$/, '').trim();
      if (que && que.split(' ').length <= 5) return R(`*${que.charAt(0).toUpperCase() + que.slice(1)}* no aparece en la carta 🙏 Si quieres, pregúntalo en barra por si lo tienen fuera de carta.\n\nLo que sí hay:`, { op: [btn('¿Qué salados tenéis?'), btn('¿Qué tartas tenéis?'), btn('¿Qué me recomiendas?')] });
    }
    // familias: «¿qué cervezas tenéis?», «vinos», «qué crepes hay»: la lista entera, no un solo producto
    const fam = FAMILIAS.find(([re]) => re.test(t));
    if (fam && !quierePedir && (!hits.length || hits.every((h) => fam[0].test(h.clave))) && (pregunta || t.split(' ').length <= 3)) {
      const l = PLATOS.filter(fam[2]).filter((p) => !MC.fueraDeHora(p) || !PLATOS.some((q) => q !== p && fam[2](q) && !MC.fueraDeHora(q)));
      if (l.length) { const r = lista(`${fam[1]}:`, l.slice(0, 12), l.some((p) => MC.fueraDeHora(p)) ? `Los de desayuno, hasta las ${f.desayunosHasta}.` : '', [btn(`Pon ${/cerveza/.test(fam[1].toLowerCase()) ? 'una caña' : 'uno'}`, `pon ${l[0].corto || l[0].nombre}`)]); ultimo = l.length === 1 ? l[0] : null; return r; }
    }
    // «¿cuánto es todo?», «¿cuánto llevo?»: el total del pedido
    if (!hits.length && (/\b(cuanto (es|sale|seria|va|llevo|me sale|nos sale|son|suma)|el total|en total|la suma|cuanto (es|sale|seria) todo)\b/.test(t) || /^(y )?cuanto$/.test(t))) {
      const w = W(); const c = w ? w.carro() : [];
      if (!c.length) return R('Tu pedido aún está vacío. Dime qué te apetece y te lo apunto 🙂', { op: INICIO().slice(0, 3) });
      return R(`Tu pedido ahora:\n${c.map((l) => { const r = MC.validaLinea(f, l); return `• ${l.cant} × *${nombreL(l)}*${r.ok ? `: ${euros(r.linea.importe)}` : ''}`; }).join('\n')}\n\n*Total: ${euros(w.totalCarro())}*. Aún no se ha enviado.`, { pedido: true, op: [verPedido()] });
    }
    if (hits.length) return precios(hits, t);
    if (/\b(carta|menu|precio|precios|cuanto|que teneis|que hay)\b/.test(t)) return R(`La carta tiene *desayunos* (hasta las ${f.desayunosHasta}), *cafés y tés*, *zumos naturales*, *batidos*, *salados y crepes*, cosas *para picar*, *tartas caseras y dulces* y bebidas. ¿Qué te enseño?`, { op: [btn('Desayunos'), btn('Tartas', 'que tartas teneis'), btn('Batidos', 'batidos'), btn('Salados', 'crepes salados')], ir: 'carta' });
    if (/^(hola|buenas|hey|buenos dias|buenas tardes|buenas noches|que tal)\b/.test(t)) return R(`¡Hola! 👋 Soy el asistente automático de *MentaCanela*. Te digo qué hay y cuánto cuesta, y si quieres te lo añado al pedido: prueba con «pon 2 cafés con leche y una Red Velvet».`, { op: INICIO() });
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
          if (m.unaVez) { o.querySelectorAll('button').forEach((y) => { y.disabled = true; }); b.classList.add('elegido'); }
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
  let ocupado = false, esperaRespuesta;
  function enviar(texto) {
    texto = String(texto || '').trim().slice(0, 300);
    if (!texto || ocupado) return;
    const visible = texto.replace(/\bES\d{2}[ \d]{10,}|\b(?:\d[ -]?){13,19}\b/gi, '•••• (tapado)');
    const yo = { quien: 'yo', texto: visible }; historial.push(yo); pinta(yo);
    ocupado = true;
    const esc = document.createElement('div'); esc.className = 'escribiendo'; esc.setAttribute('aria-label', 'Escribiendo'); esc.innerHTML = '<i></i><i></i><i></i>'; cuerpo.append(esc); cuerpo.scrollTop = cuerpo.scrollHeight;
    esperaRespuesta = setTimeout(() => {
      esc.remove(); let r;
      try { r = responder(texto); } catch (e) { console.error(e); r = R(`Se me ha liado algo 😅 Pregúntalo en barra o al *${tel()}*.`); }
      responde(r); ocupado = false;
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380);
  }
  function bienvenida() { responde(R(`¡Hola! 👋 Soy el asistente automático de *MentaCanela*. Te digo qué hay, qué lleva y cuánto cuesta, y te lo añado al pedido.\n\nPrueba con «pon 2 cafés con leche y una Red Velvet».`, { op: INICIO() })); }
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
  $('#asisNuevo').addEventListener('click', () => {
    clearTimeout(esperaRespuesta); ocupado = false;
    pendiente = null; ultimo = null; ultimaLinea = null; ultimaLista = []; alergia = '';
    historial = []; cuerpo.innerHTML = ''; guardaHist(); bienvenida(); entrada.focus();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('abierto') && !document.querySelector('dialog[open]')) cerrar(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); const v = entrada.value; entrada.value = ''; enviar(v); });
  document.querySelectorAll('[data-asis]').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.asis)));
  window.MCAsistente = { responder, abrir, cerrar, irA };
})();
