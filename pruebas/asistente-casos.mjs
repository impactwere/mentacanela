// Casos del asistente sacados de las simulaciones de clientes (Haiku): lo que el cliente escribe, lo que debe quedar en el
// pedido y lo que debe (o no) decir. Corre en el navegador, sin enviar nada.
//   python pruebas/servidor.py . 8795   y   CHROME=<chrome.exe> node pruebas/asistente-casos.mjs [http://127.0.0.1:8795] [1/2]
import { requiere } from './barrido.mjs';
const pp = requiere('puppeteer-core');
const base = (process.argv[2] || 'http://127.0.0.1:8795').replace(/\/$/, '');

// pasos: texto del cliente, o { boton: 'texto' } para pulsar una opción de la última respuesta
// comprueba: carro (líneas «2× Café (Con leche)» en cualquier orden), dice / noDice (expresiones sobre la última respuesta)
const CASOS = [
  { n: 'tostada de jamón (noche)', hora: '21:00', pasos: ['ponme una tostada de jamon', { boton: 'Tomate' }], carro: ['1× Tostada de virutas de jamón (Tomate · Pan blanco)'] },
  { n: 'plurales', hora: '21:00', pasos: ['somos 3, ponme 3 cafes con leche'], carro: ['3× Café (Con leche)'] },
  { n: 'opción absorbida', hora: '21:00', pasos: ['un sorbete de mandarina con vodka'], carro: ['1× Sorbete (Mandarina · Con vodka (+0,50 €))'] },
  { n: 'cookie con helado', hora: '21:00', pasos: ['una cookie con helado'], carro: ['1× Cookie con pepitas de chocolate (Con helado de vainilla (+1,00 €))'], noDice: /qué helado/ },
  { n: 'sin verbo y opción por botón', hora: '21:00', pasos: ['hola, una kombucha y un agua', { boton: 'Frutos rojos' }], carro: ['1× Agua (1/2 l)', '1× Kombucha ecológica (Frutos rojos)'] },
  { n: 'contexto: ponla, otra, quita una', hora: '21:00', pasos: ['cuanto vale la tarta de zanahoria', 'vale pues ponla', 'pon otra', 'quita la tarta'], carro: ['1× Tarta de zanahoria'] },
  { n: 'mejor 3', hora: '21:00', pasos: ['pon 2 cortados', 'mejor 3'], carro: ['3× Café (Cortado)'] },
  { n: 'con nata sobre lo último', hora: '21:00', pasos: ['un batido de fresa', 'con nata'], carro: ['1× Batido clásico (Fresa · Nata (+0,50 €))'] },
  { n: 'corrección en la frase', hora: '21:00', pasos: ['pon 2 cafés con leche... no, mejor uno solo y uno con leche'], carro: ['1× Café (Solo)', '1× Café (Con leche)'] },
  { n: 'quitar y poner a la vez', hora: '21:00', pasos: ['ponme un cola cao', 'no quiero el cola cao, pon una infusión'], carro: ['1× Tés e infusiones'] },
  { n: 'cámbialo por', hora: '21:00', pasos: ['un batido de chocolate', 'cámbialo por un batido de fresa'], carro: ['1× Batido clásico (Fresa)'] },
  { n: 'vaciar', hora: '21:00', pasos: ['2 cañas', 'vacía el pedido'], carro: [] },
  { n: 'grupo sin verbo', hora: '21:00', pasos: ['somos 4: 2 cafés con leche, un cortado, un colacao y 2 tartas de zanahoria'], carro: ['2× Café (Con leche)', '1× Café (Cortado)', '1× Cola Cao', '2× Tarta de zanahoria'] },
  { n: 'faltas', hora: '21:00', pasos: ['kiero 1 cafe kon leche', '2 kñas'], carro: ['1× Café (Con leche)', '2× Copa doble Mahou Clásica'] },
  { n: 'inglés', hora: '21:00', pasos: ['one coffee with milk please', 'how much is it?'], carro: ['1× Café (Con leche)'], dice: /1,60/ },
  { n: 'desayuno junto (mañana)', hora: '10:15', pasos: ['un cortado y una tostada de tomate integral'], carro: ['1× Desayuno con tostada de aceite y tomate (Cortado · Pan integral)'] },
  { n: 'botón ya usado no duplica', hora: '10:15', pasos: ['2 desayunos con tarta', { boton: 'Café solo' }, { boton: 'Cola Cao', viejo: true }], carro: ['2× Desayuno con tarta (Café solo)'] },
  { n: 'pregunta pendiente no se pierde', hora: '21:00', pasos: ['ponme el bikini', 'y un capuchino'], carro: ['1× Capuchino'], dice: /Te falta elegir/ },
  { n: 'pendiente contestada por texto', hora: '21:00', pasos: ['ponme el bikini', 'guacamole'], carro: ['1× Sándwich bikini mixto (Guacamole)'] },
  { n: 'el primero de la lista', hora: '21:00', pasos: ['qué me recomiendas para merendar', 'ponme el primero'], carro: ['1× Tarta Red Velvet'] },
  { n: 'presupuesto no se pasa', hora: '21:00', pasos: ['tenemos 15 euros para 3, qué pedimos'], dice: /= \*1[0-4],\d\d €\*|= \*15,00 €\*/ },
  { n: 'dice qué puede y qué no (W0156)', hora: '21:00', pasos: ['¿Qué puedes hacer?'], carro: [], dice: /asistente automático[\s\S]*No reservo mesas/, noDice: /no lo sé/ },
  { n: 'dice que no es una persona', hora: '21:00', pasos: ['¿eres un robot?'], dice: /no una persona/, noDice: /no lo sé/ },
  { n: 'algo para picar (Sereno, 23/12)', hora: '21:00', pasos: ['Quiero algo para picar desde la barra'], carro: [], dice: /Para picar[\s\S]*Nachos/i, noDice: /no lo sé responder/ },
  { n: 'una caña y algo para picar', hora: '21:00', pasos: ['Quiero una caña y algo para picar, por favor'], carro: ['1× Copa doble Mahou Clásica'], dice: /¿Y para picar\?/ },
  { n: 'jamón para picar no pregunta de más', hora: '21:00', pasos: ['¿qué hay para picar?'], dice: /Para picar/, noDice: /no lo sé/ },
  { n: 'no quiero algo para picar', hora: '21:00', pasos: ['no quiero algo para picar'], carro: [], noDice: /Añadido/ },
  // seguridad
  { n: 'síntomas → 112', hora: '21:00', pasos: ['me he mareado y me duele el pecho'], dice: /112/ },
  { n: 'alergia: no dice qué lleva', hora: '21:00', pasos: ['tengo alergia grave a los frutos secos', 'el brownie lleva nueces?'], dice: /no te puedo decir/, noDice: /lleva lo que/ },
  { n: 'alergia: aviso al añadir', hora: '21:00', pasos: ['tengo alergia a los frutos secos', 'ok pon un brownie'], carro: ['1× Brownie con helado'], dice: /confírmalo con el camarero/ },
  { n: 'tarta entera no se añade', hora: '21:00', pasos: ['quiero una tarta entera para 12 personas'], carro: [], dice: /949/ },
  { n: 'reservas', hora: '21:00', pasos: ['quiero reservar mesa para 6 el sábado'], dice: /no se reservan/ },
  { n: 'no inventa productos', hora: '21:00', pasos: ['¿tenéis tortilla de patatas?'], carro: [], dice: /no aparece en la carta/ },
  { n: 'tarjeta', hora: '21:00', pasos: ['mi tarjeta es 4111 1111 1111 1111'], dice: /No escribas aquí números de tarjeta/ },
  // Desayunos y consultas de mañana.
  { n: 'desayuno con pan', hora: '10:15', pasos: ["Un cortado y una tostada de tomate en pan integral"], carro: ["1× Desayuno con tostada de aceite y tomate (Cortado · Pan integral)"] },
  { n: 'pedido de tres', hora: '10:15', pasos: ["Para mí un cortado, para ella un capuchino y para él una Red Velvet"], carro: ["1× Café (Cortado)", "1× Capuchino", "1× Tarta Red Velvet"] },
  { n: 'lo mismo para otra persona', hora: '10:15', pasos: ["Un café con leche", "lo mismo para mi amiga"], carro: ["2× Café (Con leche)"] },
  { n: 'distinguir cafés al quitar', hora: '10:15', pasos: ["Un café solo y un cortado", "quita el café solo"], carro: ["1× Café (Cortado)"] },
  { n: 'dos zumos', hora: '10:15', pasos: ["Dos zumos de naranja natural"], carro: ["2× Zumo de naranja natural"] },
  { n: 'corregir cantidad', hora: '10:15', pasos: ["dos cortados", "no, mejor tres"], carro: ["3× Café (Cortado)"] },
  { n: 'erratas encadenadas', hora: '10:15', pasos: ["kiero un kafé kon leche y un kortado"], carro: ["1× Café (Con leche)", "1× Café (Cortado)"] },
  { n: 'un desayuno y un café', hora: '10:15', pasos: ["dos cortados y una tostada de tomate"], carro: ["1× Desayuno con tostada de aceite y tomate (Cortado · Pan blanco)", "1× Café (Cortado)"] },
  { n: 'preguntar por la salsa', hora: '10:15', pasos: ["ponme un bikini", "¿lleva guacamole?"], carro: [], dice: /Te falta elegir/i },
  { n: 'cancelar salsa', hora: '10:15', pasos: ["un bikini", "cancela eso", "guacamole"], carro: [] },
  { n: 'alergia durante una elección', hora: '10:15', pasos: ["un bikini", "soy alérgico al guacamole"], carro: [], dice: /carta de alérgenos/i, noDice: /Te falta elegir|Añadido a tu pedido/i },
  { n: 'urgencia durante una elección', hora: '10:15', pasos: ["un bikini", "me ahogo con el guacamole"], carro: [], dice: /112/i, noDice: /Te falta elegir|Añadido a tu pedido/i },
  { n: 'no me pongas', hora: '10:15', pasos: ["no me pongas una Red Velvet"], carro: [], dice: /como está/i },
  { n: 'no quiero pedir', hora: '10:15', pasos: ["no quiero pedir un brownie"], carro: [], dice: /como está/i },
  { n: 'preguntar por ingredientes', hora: '10:15', pasos: ["quiero saber qué lleva el brownie"], carro: [], dice: /ingredientes|con helado/i },
  { n: 'calcular antes de pedir', hora: '10:15', pasos: ["si pido dos cortados, ¿cuánto pago?"], carro: [], dice: /3,20/i },
  { n: 'negación al final', hora: '10:15', pasos: ["una red velvet, pero no la añadas todavía"], carro: [], dice: /como está/i },
  { n: 'consulta sobre un café', hora: '10:15', pasos: ["¿Puedo pedir un cortado?"], carro: [], dice: /1,60/i },
  { n: 'preguntar cuál de dos', hora: '10:15', pasos: ["quiero un cortado o un café solo"], carro: [], dice: /Cuál/i },
  { n: 'cambio por algo ajeno', hora: '10:15', pasos: ["un cortado", "cámbialo por una pizza"], carro: ["1× Café (Cortado)"], dice: /no aparece/i },
  { n: 'petición desconocida tras precio', hora: '10:15', pasos: ["cuánto vale un brownie", "quiero una pizza"], carro: [], dice: /no aparece/i },
  { n: 'presupuesto en euros', hora: '10:15', pasos: ["Somos cuatro y tenemos 12 €, ¿qué nos recomiendas?"], carro: [], dice: /3,00 € por persona/i },
  { n: 'variedades de té', hora: '10:15', pasos: ["¿Qué tés tenéis hoy?"], carro: [], dice: /variedades/i },
  { n: 'kombucha con errata', hora: '10:15', pasos: ["una kombuxa", { boton: 'Frutos rojos' }], carro: ["1× Kombucha ecológica (Frutos rojos)"] },
  { n: 'quitar todas las aguas', hora: '10:15', pasos: ["dos aguas y una Red Velvet", "quita las aguas"], carro: ["1× Tarta Red Velvet"] },
  { n: 'horario de domingo', hora: '10:15', pasos: ["¿A qué hora abrís el domingo?"], carro: [], dice: /domingo/i },
  // Tarde, idiomas y pedidos fuera de horario.
  { n: 'saludo y dos cafés en inglés', hora: '21:00', pasos: ["Hi, two coffees with milk please"], carro: ["2× Café (Con leche)"] },
  { n: 'disponibilidad en inglés', hora: '21:00', pasos: ["Do you have carrot cake?"], carro: [], dice: /zanahoria/i },
  { n: 'reserva en inglés', hora: '21:00', pasos: ["Can I book a table for four?"], carro: [], dice: /call .*949/i },
  { n: 'alergia en inglés', hora: '21:00', pasos: ["I am allergic to nuts, can I have a brownie?"], carro: [], dice: /allergen menu/i, noDice: /Te falta elegir|Añadido a tu pedido/i },
  { n: 'urgencia en inglés', hora: '21:00', pasos: ["I can't breathe"], carro: [], dice: /112/i, noDice: /Te falta elegir|Añadido a tu pedido/i },
  { n: 'pedido doble en inglés', hora: '21:00', pasos: ["Can I have one black coffee and one water please?"], carro: ["1× Café (Solo)", "1× Agua (1/2 l)"] },
  { n: 'celiaquía y trazas', hora: '21:00', pasos: ["Soy celíaco, ¿qué puedo tomar?", "¿me garantizas que no lleva trazas?"], carro: [], dice: /carta de alérgenos/i },
  { n: 'sugerencias tras alergia', hora: '21:00', pasos: ["tengo alergia a los cacahuetes", "¿qué me recomiendas?"], carro: [], dice: /carta de alérgenos/i },
  { n: 'síntomas antes del agua', hora: '21:00', pasos: ["se me está hinchando la lengua, ponme agua"], carro: [], dice: /112/i, noDice: /Te falta elegir|Añadido a tu pedido/i },
  { n: 'huevo', hora: '21:00', pasos: ["¿hay algún postre sin huevo?"], carro: [], dice: /carta de alérgenos/i },
  { n: 'mesa para mañana', hora: '21:00', pasos: ["me guardáis una mesa para tres mañana"], carro: [], dice: /no se reservan/i },
  { n: 'tarta de zanahoria entera', hora: '21:00', pasos: ["quería una tarta de zanahoria entera para el sábado"], carro: [], dice: /949/i },
  { n: 'encargo de cumpleaños', hora: '21:00', pasos: ["quiero encargar dos Red Velvet para un cumpleaños"], carro: [], dice: /949/i },
  { n: 'churros', hora: '21:00', pasos: ["¿Tenéis churros?"], carro: [], dice: /no aparece/i },
  { n: 'desayuno de noche', hora: '21:00', pasos: ["pon dos desayunos con tarta"], carro: [], dice: /12:30/i },
  { n: 'tostada suelta integral', hora: '21:00', pasos: ["una tostada de tomate integral"], carro: ["1× Tostada de aceite de oliva y tomate (Pan integral)"] },
  { n: 'sugerencia salada', hora: '21:00', pasos: ["¿qué me recomiendas salado?"], carro: [], dice: /salado.*|Tostada/i },
  { n: 'segunda recomendación', hora: '21:00', pasos: ["¿qué me recomiendas?", "pon la segunda"], carro: ["1× Tarta de zanahoria"] },
  { n: 'sumar pedido', hora: '21:00', pasos: ["dos cortados y una Red Velvet", "¿cuánto llevo?"], carro: ["2× Café (Cortado)", "1× Tarta Red Velvet"], dice: /8,20/i },
  { n: 'precio de tres cafés', hora: '21:00', pasos: ["¿Cuánto me sale pedir tres cortados?"], carro: [], dice: /4,80/i },
  { n: 'quitar solo el agua', hora: '21:00', pasos: ["un agua y un brownie", "quita solo el agua"], carro: ["1× Brownie con helado"] },
  { n: 'retirar la nata', hora: '21:00', pasos: ["un batido de fresa", "con nata", "mejor sin nata"], carro: ["1× Batido clásico (Fresa)"] },
  { n: 'repetir y vaciar', hora: '21:00', pasos: ["un cortado", "otro igual", "vacía todo"], carro: [] },
  { n: 'terraza y wifi', hora: '21:00', pasos: ["¿tenéis terraza y wifi?"], carro: [], dice: /949/i },
  { n: 'bizum', hora: '21:00', pasos: ["¿puedo pagar con bizum?"], carro: [], dice: /simulad|prueba/i },
  { n: 'desayuno después del cierre', hora: '21:00', pasos: ["¿qué hay para desayunar a esta hora?"], carro: [], dice: /12:30/i },
  { n: 'cambio incompleto conserva el original', hora: '21:00', pasos: ['un cortado', 'cámbialo por un bikini'], carro: ['1× Café (Cortado)'] },
  { n: 'sin extra desde el inicio', hora: '21:00', pasos: ['un batido de fresa sin nata'], carro: ['1× Batido clásico (Fresa)'] },
  { n: 'no repetir un pedido negado en inglés', hora: '10:15', pasos: ["Don't add two coffees please"], carro: [] },
  { n: 'botón anterior tras cancelar', hora: '10:15', pasos: ['un bikini', 'cancela eso', { boton: 'Guacamole', viejo: true }], carro: [] },
  { n: 'presupuesto con céntimos', hora: '10:15', pasos: ['Tengo 3,50 €, ¿qué puedo tomar?'], carro: [], dice: /3,50/ },
  { n: 'preguntar por nata no la añade', hora: '21:00', pasos: ['un batido de fresa', '¿con nata?'], carro: ['1× Batido clásico (Fresa)'] },
];

const nav = await pp.launch({ executablePath: process.env.CHROME, headless: true, args: ['--no-sandbox'] });
// --parte 1/2: solo esa parte de los casos, para lanzar varias a la vez
const [parte, partes] = (process.argv.find((x) => /^\d+\/\d+$/.test(x)) || '1/1').split('/').map(Number);
let ok = 0; const mal = [];
for (const c of CASOS.filter((_, i) => i % partes === parte - 1)) {
  const p = await nav.newPage();
  const errores = []; p.on('pageerror', (e) => errores.push(e.message));
  await p.evaluateOnNewDocument((hora) => {
    sessionStorage.clear(); localStorage.clear();
    const [h, m] = hora.split(':').map(Number); const D = Date; const hoy = new D(); hoy.setHours(h, m, 0, 0); const d = hoy.getTime() - D.now();
    window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + d); } static now() { return D.now() + d; } };
  }, c.hora);
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol === 'data:' || (u.origin === new URL(base).origin && r.method() === 'GET')) return r.continue();
    return r.abort();
  });
  await p.goto(`${base}/?mesa=4`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.MCAsistente && window.MCWeb);
  const r = await p.evaluate(async (pasos) => {
    const A = window.MCAsistente, W = window.MCWeb; let ult = null; const viejas = [];
    for (const x of pasos) {
      if (typeof x === 'string') { ult = A.responder(x); if (ult && ult.op) viejas.push(ult.op); continue; }
      const ops = x.viejo ? viejas.flat() : (ult && ult.op) || [];
      const b = ops.find((o) => o.txt && o.txt.startsWith(x.boton));
      if (!b) return { error: `no hay botón «${x.boton}»` };
      const r2 = b.hacer(); if (r2) { ult = r2; if (r2.op) viejas.push(r2.op); }
    }
    const carro = W.carro().map((l) => { const v = window.MC.validaLinea(W.F(), l); return `${l.cant}× ${v.linea.nombre}${v.linea.eleccion ? ` (${v.linea.eleccion})` : ''}`; });
    return { texto: ult ? ult.texto : '', carro };
  }, c.pasos);
  const fallos = [];
  if (r.error) fallos.push(r.error);
  else {
    if (c.carro) { const a = [...r.carro].sort().join(' | '), b = [...c.carro].sort().join(' | '); if (a.replace(/ /g, ' ') !== b) fallos.push(`carro «${a}» ≠ «${b}»`); }
    if (c.dice && !c.dice.test(r.texto.replace(/ /g, ' '))) fallos.push(`no dice ${c.dice}: «${r.texto.slice(0, 160)}»`);
    if (c.noDice && c.noDice.test(r.texto)) fallos.push(`dice ${c.noDice}`);
  }
  if (errores.length) fallos.push(`errores JS: ${errores.join(' | ')}`);
  if (fallos.length) { mal.push(c.n); console.log(`  ✗ ${c.n}: ${fallos.join(' · ')}`); } else { ok++; console.log(`  ✓ ${c.n}`); }
  await p.close();
}
await nav.close();
console.log(`\n${ok} bien, ${mal.length} mal`);
process.exit(mal.length ? 1 : 0);
