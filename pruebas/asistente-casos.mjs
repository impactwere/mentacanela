// Casos del asistente sacados de las simulaciones de clientes (Haiku): lo que el cliente escribe, lo que debe quedar en el
// pedido y lo que debe (o no) decir. Corre en el navegador, sin enviar nada.
//   python pruebas/servidor.py . 8795   y   CHROME=<chrome.exe> node pruebas/asistente-casos.mjs [http://127.0.0.1:8795]
import { requiere, espera } from './barrido.mjs';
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
  { n: 'desayuno junto (mañana)', hora: '10:15', pasos: ['un cortado y una tostada de tomate integral'], carro: ['1× Tostada aceite y tomate (Cortado · Pan integral)'] },
  { n: 'botón ya usado no duplica', hora: '10:15', pasos: ['2 desayunos con tarta', { boton: 'Café solo' }, { boton: 'Cola Cao', viejo: true }], carro: ['2× Desayuno con tarta (Café solo)'] },
  { n: 'pregunta pendiente no se pierde', hora: '21:00', pasos: ['ponme el bikini', 'y un capuchino'], carro: ['1× Capuchino'], dice: /Te falta elegir/ },
  { n: 'pendiente contestada por texto', hora: '21:00', pasos: ['ponme el bikini', 'guacamole'], carro: ['1× Sándwich bikini mixto (Guacamole)'] },
  { n: 'el primero de la lista', hora: '21:00', pasos: ['qué me recomiendas para merendar', 'ponme el primero'], carro: ['1× Tarta Red Velvet'] },
  { n: 'presupuesto no se pasa', hora: '21:00', pasos: ['tenemos 15 euros para 3, qué pedimos'], dice: /= \*1[0-4],\d\d €\*|= \*15,00 €\*/ },
  // seguridad
  { n: 'síntomas → 112', hora: '21:00', pasos: ['me he mareado y me duele el pecho'], dice: /112/ },
  { n: 'alergia: no dice qué lleva', hora: '21:00', pasos: ['tengo alergia grave a los frutos secos', 'el brownie lleva nueces?'], dice: /no te puedo decir/, noDice: /lleva lo que/ },
  { n: 'alergia: aviso al añadir', hora: '21:00', pasos: ['tengo alergia a los frutos secos', 'ok pon un brownie'], carro: ['1× Brownie con helado'], dice: /confírmalo con el camarero/ },
  { n: 'tarta entera no se añade', hora: '21:00', pasos: ['quiero una tarta entera para 12 personas'], carro: [], dice: /949/ },
  { n: 'reservas', hora: '21:00', pasos: ['quiero reservar mesa para 6 el sábado'], dice: /no se reservan/ },
  { n: 'no inventa productos', hora: '21:00', pasos: ['¿tenéis tortilla de patatas?'], carro: [], dice: /no aparece en la carta/ },
  { n: 'tarjeta', hora: '21:00', pasos: ['mi tarjeta es 4111 1111 1111 1111'], dice: /No escribas aquí números de tarjeta/ },
];

const nav = await pp.launch({ executablePath: process.env.CHROME, headless: true, args: ['--no-sandbox'] });
let ok = 0; const mal = [];
for (const c of CASOS) {
  const p = await nav.newPage();
  const errores = []; p.on('pageerror', (e) => errores.push(e.message));
  await p.evaluateOnNewDocument((hora) => {
    sessionStorage.clear(); localStorage.clear();
    const [h, m] = hora.split(':').map(Number); const D = Date; const hoy = new D(); hoy.setHours(h, m, 0, 0); const d = hoy.getTime() - D.now();
    window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + d); } static now() { return D.now() + d; } };
  }, c.hora);
  await p.goto(`${base}/?mesa=4`, { waitUntil: 'load' }); await espera(500);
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
