// Simulaciones de la demo con el móvil, de punta a punta y como en la realidad: arranca pruebas/demo-movil.py (lo mismo
// que DEMO-CON-EL-MOVIL.cmd), abre el panel por la IP de la wifi, toma el QR que da el propio panel y pide desde varios
// «móviles» (cada uno un navegador aparte: Android, iPhone y uno pequeño) pulsando como un dedo.
// Comprueba que cada pedido llega al panel una sola vez, con su mesa, sus líneas, su total y su forma de pago; avisos,
// estados, agotados, recargas, cortes de wifi, doble pulsación, pedidos a la vez y el servidor reiniciado.
//   CHROME=<chrome.exe> node pruebas/demo-movil.mjs [--puerto 8899] [--fotos carpeta]
// Datos inventados. No sale nada a internet: todo va al servidor de la demo en este ordenador.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requiere, espera } from './barrido.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const PUERTO = Number(arg('puerto', 8899));
const FOTOS = arg('fotos', null);
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
// Con la hora real, como en el local: el panel revisa cada pedido con la hora a la que llegó (por eso no se fija el reloj).
const puppeteer = requiere('puppeteer-core');
let bien = 0, mal = 0;
const ok = (c, t, x = '') => { if (c) { bien++; console.log(`  ✓ ${t}`); } else { mal++; console.log(`  ✗ ${t} ${x}`); } };
const titulo = (t) => console.log(`\n${t}`);

// ------------------------------------------------------------------ servidor de la demo
let servidor = null;
function arranca() {
  return new Promise((res, rej) => {
    const s = spawn('python', [path.join(AQUI, 'demo-movil.py'), String(PUERTO), '--sin-navegador'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let txt = ''; const to = setTimeout(() => rej(new Error(`la demo no arranca: ${txt}`)), 15000);
    s.stdout.on('data', (d) => { txt += d; const m = /Carta:\s+(http:\/\/[\d.]+:\d+)\//.exec(txt); if (m) { clearTimeout(to); servidor = s; setTimeout(() => res(m[1]), 400); } });
    s.stderr.on('data', (d) => { txt += d; });
    s.on('exit', (c) => { if (servidor !== s) { clearTimeout(to); rej(new Error(`la demo se ha cerrado (${c}): ${txt}`)); } });
  });
}
function para() { return new Promise((res) => { if (!servidor) return res(); const s = servidor; servidor = null; s.once('exit', () => res()); s.kill(); }); }

const BASE = await arranca();
console.log(`Demo con el móvil en ${BASE} (la IP de la wifi de este ordenador)`);
const nav = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, protocolTimeout: 30000, args: ['--no-sandbox', '--lang=es-ES'] });
const errores = [];
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

async function pagina(nombre, url, { ancho = 1366, alto = 860, movil = false, ua = null } = {}) {
  const ctx = await nav.createBrowserContext(); // cada uno es otro aparato: nada compartido
  const p = await ctx.newPage();
  await p.emulate({ viewport: { width: ancho, height: alto, isMobile: movil, hasTouch: movil, deviceScaleFactor: movil ? 2 : 1 }, userAgent: ua || (await nav.userAgent()) });
  p.on('pageerror', (e) => errores.push(`${nombre}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errores.push(`${nombre}: ${m.text()}`); });
  p.on('dialog', (d) => d.accept());
  p.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE) && !/^(data|blob):/.test(u)) errores.push(`${nombre}: pide fuera de la red de casa ${u}`); });
  await p.goto(url, { waitUntil: 'networkidle2' });
  await espera(400);
  p.nombre = nombre;
  return p;
}
const foto = async (p, n) => { if (FOTOS) await p.screenshot({ path: path.join(FOTOS, `${n}.png`) }); };
/** Espera hasta que se cumpla (en el navegador) o hasta el plazo; devuelve el último valor. */
async function hasta(p, fn, arg, ms = 6000) { const fin = Date.now() + ms; let v; do { v = await p.evaluate(fn, arg); if (v) return v; await espera(250); } while (Date.now() < fin); return v; }

// ------------------------------------------------------------------ acciones de cliente (con el dedo)
async function anade(m, id) {
  const sel = `[data-anade="${id}"]`;
  const antes = await m.evaluate((id) => window.MCWeb.carro().filter((l) => l.id === id).reduce((n, l) => n + l.cant, 0), id);
  await m.$eval(sel, (b) => b.scrollIntoView({ block: 'center', behavior: 'instant' })); await espera(450); // que pare de desplazarse antes de pulsar
  await m.tap(sel); await espera(400);
  if (await m.$eval('#ficha', (d) => d.open)) {
    await m.evaluate(() => document.querySelectorAll('#fichaGrupos fieldset').forEach((fs) => { if (fs.querySelector('input[type=radio]') && !fs.querySelector('input:checked')) fs.querySelector('input').click(); }));
    await m.tap('#fichaAnadir'); await espera(350);
  }
  const ahora = await m.evaluate((id) => window.MCWeb.carro().filter((l) => l.id === id).reduce((n, l) => n + l.cant, 0), id);
  if (ahora !== antes + 1) throw new Error(`${m.nombre}: al pulsar «${id}» no ha entrado ese plato (carro: ${JSON.stringify(await m.evaluate(() => window.MCWeb.carro().map((l) => l.id)))})`);
}
const abrePedido = async (m) => { await m.tap('#barraBtn'); await espera(400); };
async function envia(m, { pago = 'efectivo', metodo = 'tarjeta', nota = '' } = {}) {
  await m.$eval(`#pagos input[value="${pago}"]`, (i) => i.scrollIntoView({ block: 'center' }));
  await m.tap(`#pagos input[value="${pago}"]`);
  if (nota) { await m.tap('#pedidoNota'); await m.type('#pedidoNota', nota); }
  await m.tap('#pedidoEnviar'); await espera(500);
  if (pago === 'movil') {
    if (!(await m.$eval('#pago', (d) => d.open))) return null;
    await m.tap(`input[name="metodo"][value="${metodo}"]`);
    await m.tap('#pagoConfirmar');
  }
  const abierta = await hasta(m, () => document.querySelector('#confirmacion').open, null, 6000);
  if (!abierta) return null;
  return m.evaluate(() => ({ codigo: document.querySelector('#okCodigo').textContent, sub: document.querySelector('#okSub').textContent, total: document.querySelector('#okTotal').textContent, pago: document.querySelector('#okPago').textContent }));
}
const cierraOk = async (m) => { if (await m.$eval('#confirmacion', (d) => d.open)) { await m.tap('#confirmacion button[value="ok"]'); await espera(250); } };
async function pide(m, ids, opciones) { for (const id of ids) await anade(m, id); await abrePedido(m); return envia(m, opciones); }

// ------------------------------------------------------------------ lo que ve el panel
const comanda = (pan, codigo, ms = 6000) => hasta(pan, (c) => {
  const a = [...document.querySelectorAll('#p-comandas article.comanda')].filter((x) => x.querySelector('.com-cod')?.textContent === `#${c}`);
  if (!a.length) return null;
  const x = a[0];
  return { n: a.length, mesa: x.querySelector('.com-mesa').textContent, estado: x.dataset.estado, total: x.querySelector('.com-total').textContent, pago: [...x.querySelectorAll('.com-pie .pago')].map((s) => s.textContent).join(' | '),
    lineas: [...x.querySelectorAll('.com-lineas li')].map((l) => l.textContent), nota: x.querySelector('.com-nota')?.textContent || '', alerta: x.querySelector('.com-alerta')?.textContent || '', id: x.dataset.id };
}, codigo, ms);
const cuantos = (pan) => pan.evaluate(() => window.MCPanel.pedidos.size);
async function pulsaEnComanda(pan, codigo, texto) {
  return pan.evaluate((c, t) => { const a = [...document.querySelectorAll('#p-comandas article.comanda')].find((x) => x.querySelector('.com-cod')?.textContent === `#${c}`); const b = a && [...a.querySelectorAll('.com-acciones button')].find((y) => y.textContent === t); if (!b) return false; b.click(); return true; }, codigo, texto);
}
/** El total que enseña el panel es el recalculado con la carta (no el que manda el móvil). */
async function totalCuadra(pan, codigo) {
  return pan.evaluate((c) => { const p = [...window.MCPanel.pedidos.values()].find((x) => x.codigo === c); if (!p) return false; const r = MC.validaPedido(window.MCPanel.guardada(), { mesa: p.mesa, pago: p.pago, nota: p.nota, lineas: p.lineas }, MC.ahora(p.ts)); return r.ok && Math.abs(r.pedido.total - Number(p.total)) < 0.005; }, codigo);
}

try {
  // ================================================================ 1. el panel en el PC
  titulo('1. Panel en el ordenador (por la IP de la wifi)');
  const pan = await pagina('panel', `${BASE}/panel/`);
  ok(/Demo con el móvil/.test(await pan.$eval('#v-demo', (e) => e.textContent)) && !/Solo verás pruebas hechas en este navegador/.test(await pan.$eval('#v-demo', (e) => e.textContent)), 'la entrada explica la demo con el móvil (no «solo este navegador»)');
  await pan.click('#b-demo'); await espera(1200);
  ok(!(await pan.$eval('#v-app', (e) => e.hidden)), 'entra en el panel');
  ok(await hasta(pan, () => /Demo con el móvil \(wifi\)/.test(document.querySelector('#conexion').textContent), null, 7000), 'estado de conexión: «Demo con el móvil (wifi)»');
  await pan.click('[data-pestana="movil"]'); await espera(400);
  await pan.select('#probarMesa', '4'); await espera(200);
  const qr4 = await pan.$eval('#probarURL', (e) => e.textContent);
  ok(qr4 === `${BASE}/?mesa=4`, `el QR de la mesa 4 lleva la IP de la wifi (${qr4})`);
  ok(await pan.$eval('#probarQR svg', (s) => !!s), 'el QR se dibuja');
  await foto(pan, '01-panel-qr');
  await pan.click('[data-pestana="comandas"]'); await espera(300);

  // ================================================================ 2. Android, mesa 4, efectivo con opciones y nota
  titulo('2. Móvil Android · mesa 4 · efectivo, café con opciones y nota');
  const a = await pagina('android', qr4, { ancho: 390, alto: 844, movil: true, ua: ANDROID });
  ok(await a.$eval('#mesaNum', (e) => e.textContent) === 'Mesa 4', 'al escanear sale «Mesa 4»');
  const o1 = await pide(a, ['red-velvet', 'cafe', 'capuchino'], { nota: 'sin azúcar, gracias' });
  ok(!!o1, 'sale «Pedido enviado»', o1 ? '' : await a.$eval('#pedidoError', (e) => e.textContent));
  ok(o1 && /mesa\s4/.test(o1.sub) && /efectivo/.test(o1.pago), 'la confirmación dice la mesa 4 y que paga en efectivo');
  await foto(a, '02-android-confirmacion');
  const c1 = o1 && await comanda(pan, o1.codigo);
  ok(c1 && c1.n === 1, `llega al panel una sola vez (#${o1?.codigo})`);
  ok(c1 && c1.mesa === 'Mesa 4' && c1.lineas.length === 3, `con su mesa y sus 3 líneas (${c1?.lineas?.join(' / ')})`);
  ok(c1 && c1.total === o1.total, `el total coincide: móvil ${o1?.total}, panel ${c1?.total}`);
  ok(c1 && /sin azúcar/.test(c1.nota) && /Efectivo · por cobrar/.test(c1.pago) && !c1.alerta, 'nota, «Efectivo · por cobrar» y sin alerta de precio');
  ok(await totalCuadra(pan, o1?.codigo), 'el panel recalcula el total con su carta y cuadra');
  await cierraOk(a);
  ok((await a.evaluate(() => window.MCWeb.carro().length)) === 0, 'el carrito del móvil queda vacío');

  // ================================================================ 3. iPhone, mesa 7, pago simulado con los tres métodos
  titulo('3. iPhone pequeño (375×667) · mesa 7 · pago con el móvil (tarjeta, Bizum, Apple/Google Pay)');
  const i = await pagina('iphone', `${BASE}/?mesa=7`, { ancho: 375, alto: 667, movil: true, ua: IPHONE });
  const ETI = { tarjeta: 'Tarjeta · simulado', bizum: 'Bizum · simulado', wallet: 'Apple/Google Pay · simulado' };
  for (const metodo of ['tarjeta', 'bizum', 'wallet']) {
    const o = await pide(i, ['capuchino'], { pago: 'movil', metodo });
    const c = o && await comanda(pan, o.codigo);
    ok(o && /no se ha cobrado nada/.test(o.pago), `${metodo}: la confirmación dice que no se ha cobrado nada`);
    ok(c && c.n === 1 && c.mesa === 'Mesa 7' && c.pago.includes(ETI[metodo]) && !/pagado/i.test(c.pago), `${metodo}: el panel lo enseña como «${ETI[metodo]}» en la mesa 7`, JSON.stringify(c));
    if (metodo === 'bizum') await foto(i, '03-iphone-confirmacion');
    await cierraOk(i);
  }
  const vis = await i.evaluate(() => { const r = document.querySelector('#barraBtn').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; });
  await anade(i, 'red-velvet'); await abrePedido(i);
  const enVista = await i.evaluate(() => { const b = document.querySelector('#pedidoEnviar').getBoundingClientRect(); return b.bottom <= innerHeight + 1 && b.height > 30; });
  ok(enVista, 'en una pantalla pequeña el botón «Enviar pedido» se ve sin desplazar');
  await i.keyboard.press('Escape'); await espera(200);
  await i.evaluate(() => { window.MCWeb.carro().length = 0; localStorage.removeItem('mc-carrito'); });
  void vis;

  // ================================================================ 4. móvil de 320 px en la barra, con alcohol
  titulo('4. Móvil de 320 px · barra · con alcohol');
  const b = await pagina('barra-320', `${BASE}/?mesa=barra`, { ancho: 320, alto: 640, movil: true, ua: ANDROID });
  ok(await b.$eval('#mesaNum', (e) => e.textContent) === 'En barra', 'sale «En barra»');
  ok(await b.$$eval('[data-aviso]', (xs) => xs.every((x) => x.hidden)), 'en la barra no hay botones de camarero ni cuenta');
  await anade(b, 'copa-mahou'); await abrePedido(b);
  ok(!(await b.$eval('#avisoAlcohol', (e) => e.hidden)), 'avisa de que lleva alcohol (+18)');
  const o4 = await envia(b);
  const c4 = o4 && await comanda(pan, o4.codigo);
  ok(c4 && c4.mesa === 'Barra' && /\+18/.test(c4.pago), 'llega al panel como «Barra» y marcado «+18 · alcohol»', JSON.stringify(c4));
  ok(!(await b.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'nada se sale de lado a 320 px');
  await foto(b, '04-barra-320');
  await cierraOk(b);

  // ================================================================ 5. sin mesa en la dirección
  titulo('5. Entra sin QR (sin mesa en la dirección)');
  const s = await pagina('sin-mesa', `${BASE}/`, { ancho: 390, alto: 844, movil: true, ua: ANDROID });
  await anade(s, 'capuchino'); await abrePedido(s);
  await s.tap('#pagos input[value="efectivo"]'); await s.tap('#pedidoEnviar'); await espera(400);
  ok(!(await s.$eval('#confirmacion', (d) => d.open)) && /mesa/i.test(await s.$eval('#pedidoError', (e) => e.textContent)), 'no deja enviar sin mesa y lo dice');
  await s.select('#mesaSelect', '9');
  await s.tap('#pedidoEnviar');
  const o5 = await hasta(s, () => document.querySelector('#confirmacion').open && document.querySelector('#okCodigo').textContent, null, 6000);
  const c5 = o5 && await comanda(pan, o5);
  ok(c5 && c5.mesa === 'Mesa 9', 'al elegir la mesa 9 se envía y llega como «Mesa 9»');
  await cierraOk(s);
  ok(await s.$eval('#mesaNum', (e) => e.textContent) === 'Mesa 9', 'el móvil recuerda la mesa 9 para el siguiente pedido');

  // ================================================================ 6. avisos de mesa
  titulo('6. Llamar al camarero y pedir la cuenta');
  await a.tap('[data-aviso="camarero"]'); await espera(300);
  await a.tap('[data-aviso="cuenta"]'); await espera(300);
  const av = await hasta(pan, () => { const t = [...document.querySelectorAll('#avisos .aviso-mesa')].map((x) => x.textContent); return t.length >= 2 && t; }, null, 6000);
  ok(av && av.some((t) => /Mesa 4.*camarero/.test(t)) && av.some((t) => /Mesa 4.*cuenta/.test(t)), `el panel enseña los dos avisos de la mesa 4 (${av && av.join(' / ')})`);
  await pan.evaluate(() => document.querySelectorAll('#avisos .aviso-mesa button').forEach((x) => x.click()));
  ok(await hasta(pan, () => document.querySelectorAll('#avisos .aviso-mesa').length === 0, null, 4000), 'al pulsar «Atendido» desaparecen');
  await foto(pan, '06-panel-comandas');

  // ================================================================ 7. estados en el panel
  titulo('7. El local mueve el pedido: preparar → servido → cobrado');
  ok(await pulsaEnComanda(pan, o1.codigo, 'Empezar a preparar'), 'pulsa «Empezar a preparar»');
  ok(await hasta(pan, (c) => [...window.MCPanel.pedidos.values()].find((x) => x.codigo === c)?.estado === 'preparando', o1.codigo, 3000), 'pasa a «Preparando»');
  await espera(300); await pulsaEnComanda(pan, o1.codigo, 'Servido'); await espera(300);
  await pulsaEnComanda(pan, o1.codigo, 'Cobrado en efectivo'); await espera(600);
  const c7 = await comanda(pan, o1.codigo);
  ok(c7 && c7.estado === 'servido' && /cobrado/.test(c7.pago), `queda servido y cobrado (${c7 && c7.pago})`);
  ok(!(await a.$eval('#confirmacion', (d) => d.open)) && !(await a.$eval('#toast', (t) => !t.hidden && /preparando|servido/i.test(t.textContent))), 'el móvil no recibe avisos de estado (ya no hay seguimiento)');
  const anular = await pan.evaluate(() => { let txt = ''; const o = window.confirm; window.confirm = (t) => { txt = t; return false; }; const b = [...document.querySelectorAll('#p-comandas .com-acciones button')].find((x) => x.textContent === 'Anular'); if (b) b.click(); window.confirm = o; return txt; });
  ok(anular && !/cliente verá/.test(anular), `al anular no promete que el cliente lo verá («${anular}»)`);

  // ================================================================ 8. el panel recarga la página
  titulo('8. Se recarga el panel (o se abre en otra pestaña)');
  const antes = await cuantos(pan);
  await pan.reload({ waitUntil: 'networkidle2' }); await espera(2500);
  const despues = await hasta(pan, (n) => window.MCPanel && window.MCPanel.pedidos.size >= n && window.MCPanel.pedidos.size, antes, 6000);
  ok(despues === antes, `recupera todos los pedidos del servidor de la demo, sin duplicar (${antes} → ${despues})`);
  ok((await comanda(pan, o1.codigo))?.estado === 'servido', 'y con su estado (el de la mesa 4 sigue servido)');

  // ================================================================ 9. doble pulsación
  titulo('9. Doble pulsación en «Enviar pedido»');
  const n9 = await cuantos(pan);
  await anade(a, 'capuchino'); await abrePedido(a); await a.tap('#pagos input[value="efectivo"]');
  await a.evaluate(() => { const b = document.querySelector('#pedidoEnviar'); b.click(); b.click(); b.click(); });
  await hasta(a, () => document.querySelector('#confirmacion').open, null, 6000); await espera(2500);
  ok((await cuantos(pan)) === n9 + 1, `solo llega un pedido (${n9} → ${await cuantos(pan)})`);
  await cierraOk(a);

  // ================================================================ 10. se corta la wifi del móvil
  titulo('10. Se corta la wifi del móvil al enviar');
  const n10 = await cuantos(pan);
  await anade(i, 'red-velvet'); await abrePedido(i); await i.tap('#pagos input[value="efectivo"]');
  await i.setOfflineMode(true);
  await i.tap('#pedidoEnviar'); await espera(1200);
  const err = await i.$eval('#pedidoError', (e) => (e.hidden ? '' : e.textContent));
  ok(/No se ha podido enviar/.test(err) && !(await i.$eval('#confirmacion', (d) => d.open)), 'dice que no se ha enviado y no enseña «Pedido enviado»');
  ok((await i.evaluate(() => window.MCWeb.carro().length)) === 1, 'el carrito se conserva para reintentar');
  await i.setOfflineMode(false); await espera(800);
  await i.tap('#pedidoEnviar');
  const o10 = await hasta(i, () => document.querySelector('#confirmacion').open && document.querySelector('#okCodigo').textContent, null, 6000);
  ok(!!o10 && !!(await comanda(pan, o10)), 'al volver la wifi se reintenta y llega');
  await espera(1500);
  ok((await cuantos(pan)) === n10 + 1, 'una sola vez (el intento fallido no deja rastro)');
  await cierraOk(i);

  // ================================================================ 10b. la wifi va tan mal que el ordenador no contesta
  titulo('10b. La wifi va tan mal que el ordenador no contesta');
  const n10b = await cuantos(pan);
  await anade(i, 'capuchino'); await abrePedido(i); await i.tap('#pagos input[value="efectivo"]');
  await i.setRequestInterception(true);
  const cuelga = (r) => { if (r.method() === 'POST' && r.url().includes('/api/eventos')) return; r.continue(); }; // la petición se queda sin respuesta
  i.on('request', cuelga);
  const t10 = Date.now(); await i.tap('#pedidoEnviar');
  ok(await hasta(i, () => /No se ha podido enviar/.test(document.querySelector('#pedidoError').hidden ? '' : document.querySelector('#pedidoError').textContent), null, 12000), `deja de esperar y lo dice (${((Date.now() - t10) / 1000).toFixed(1)} s)`);
  i.off('request', cuelga); await i.setRequestInterception(false); await espera(300);
  await i.tap('#pedidoEnviar');
  const o10b = await hasta(i, () => document.querySelector('#confirmacion').open && document.querySelector('#okCodigo').textContent, null, 6000);
  ok(!!o10b && !!(await comanda(pan, o10b)) && (await cuantos(pan)) === n10b + 1, 'al reintentar llega, una sola vez');
  await cierraOk(i);

  // ================================================================ 10c. el pedido llega pero se pierde la respuesta
  titulo('10c. El pedido llega al ordenador pero la respuesta se pierde, y el cliente reintenta');
  const n10c = await cuantos(pan);
  await anade(i, 'red-velvet'); await abrePedido(i); await i.tap('#pagos input[value="efectivo"]');
  await i.setRequestInterception(true);
  const pierde = (r) => { // la petición llega de verdad al servidor de la demo, pero al móvil no le vuelve nada
    if (r.method() === 'POST' && r.url().includes('/api/eventos')) { fetch(r.url(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: r.postData() }).catch(() => {}); return; }
    r.continue();
  };
  i.on('request', pierde);
  await i.tap('#pedidoEnviar');
  ok(await hasta(i, () => !document.querySelector('#pedidoError').hidden, null, 12000), 'el móvil cree que no ha salido y lo dice');
  ok(await hasta(pan, (n) => window.MCPanel.pedidos.size === n + 1, n10c, 5000), 'pero el panel ya lo tiene');
  i.off('request', pierde); await i.setRequestInterception(false); await espera(300);
  await i.tap('#pedidoEnviar');
  const o10c = await hasta(i, () => document.querySelector('#confirmacion').open && document.querySelector('#okCodigo').textContent, null, 6000);
  await espera(2500);
  const c10c = o10c && await comanda(pan, o10c);
  ok(c10c && c10c.n === 1 && (await cuantos(pan)) === n10c + 1, `al reintentar no se duplica: mismo número (#${o10c}) y un solo pedido en el panel`);
  await cierraOk(i);

  // ================================================================ 11. cuatro móviles a la vez
  titulo('11. Cuatro mesas piden a la vez');
  const n11 = await cuantos(pan);
  const moviles = [];
  for (const [k, m] of [[1, ANDROID], [2, IPHONE], [3, ANDROID], [5, IPHONE]]) moviles.push(await pagina(`mesa-${k}`, `${BASE}/?mesa=${k}`, { ancho: 390, alto: 844, movil: true, ua: m }));
  for (const m of moviles) { await anade(m, 'cafe'); await anade(m, 'red-velvet'); await abrePedido(m); await m.tap('#pagos input[value="efectivo"]'); }
  await Promise.all(moviles.map((m) => m.evaluate(() => document.querySelector('#pedidoEnviar').click())));
  const cods = await Promise.all(moviles.map((m) => hasta(m, () => document.querySelector('#confirmacion').open && document.querySelector('#okCodigo').textContent, null, 8000)));
  ok(cods.every(Boolean) && new Set(cods).size === 4, `los cuatro reciben su número de pedido (${cods.join(', ')})`);
  const llegados = await Promise.all(cods.map((c) => c && comanda(pan, c, 8000)));
  ok(llegados.every((c) => c && c.n === 1), 'los cuatro llegan al panel, cada uno una vez');
  ok(llegados.map((c) => c && c.mesa).join(',') === 'Mesa 1,Mesa 2,Mesa 3,Mesa 5', `cada uno con su mesa (${llegados.map((c) => c && c.mesa).join(', ')})`);
  ok((await cuantos(pan)) === n11 + 4, `el panel cuenta 4 más (${n11} → ${await cuantos(pan)})`);
  for (const m of moviles) await m.browserContext().close();

  // ================================================================ 12. agotado desde el panel
  titulo('12. El panel marca la Red Velvet como agotada');
  await pan.click('[data-pestana="carta"]'); await espera(500);
  await pan.$eval('.fila-ed[data-id="red-velvet"] .interruptor.rojo input', (x) => x.click());
  const ag = await hasta(a, () => document.querySelector('[data-id="red-velvet"]')?.closest('[data-id]')?.textContent.match(/agotad/i), null, 7000);
  ok(!!ag, 'el móvil ve «agotado» en unos segundos sin recargar');
  const nCarro = await a.evaluate(() => window.MCWeb.carro().length);
  await a.evaluate(() => window.MCWeb.anadir('red-velvet')); await espera(300);
  ok((await a.evaluate(() => window.MCWeb.carro().length)) === nCarro, 'y no deja añadirla');
  const n12 = await pagina('nuevo-movil', `${BASE}/?mesa=6`, { ancho: 390, alto: 844, movil: true, ua: ANDROID });
  await n12.evaluate(() => window.MCWeb.anadir('red-velvet')); await espera(300);
  ok((await n12.evaluate(() => window.MCWeb.carro().length)) === 0, 'un móvil que entra después también la ve agotada');
  await pan.$eval('.fila-ed[data-id="red-velvet"] .interruptor.rojo input', (x) => x.click());
  ok(await hasta(a, () => !document.querySelector('[data-id="red-velvet"]')?.closest('[data-id]')?.textContent.match(/agotad/i), null, 7000), 'al quitar «agotado» vuelve a estar disponible');
  await pan.click('[data-pestana="comandas"]'); await espera(300);

  // ================================================================ 13. el móvil recarga
  titulo('13. El cliente recarga la carta');
  await a.reload({ waitUntil: 'networkidle2' }); await espera(800);
  ok(await a.$eval('#mesaNum', (e) => e.textContent) === 'Mesa 4', 'sigue en la mesa 4');
  const o13 = await pide(a, ['capuchino']);
  ok(o13 && !!(await comanda(pan, o13.codigo)), 'y puede volver a pedir sin problema');
  await cierraOk(a);

  // ================================================================ 14. se reinicia el programa de la demo
  titulo('14. Se cierra y se vuelve a abrir la demo en el ordenador');
  await para();
  ok(await hasta(pan, () => /Sin conexión/.test(document.querySelector('#conexion').textContent), null, 9000), 'el panel avisa «Sin conexión» mientras está cerrada');
  await anade(i, 'capuchino'); await abrePedido(i); await i.tap('#pagos input[value="efectivo"]'); await i.tap('#pedidoEnviar');
  const t14 = Date.now();
  ok(await hasta(i, () => /No se ha podido enviar/.test(document.querySelector('#pedidoError').hidden ? '' : document.querySelector('#pedidoError').textContent), null, 10000), `el móvil dice que no se ha enviado, sin quedarse colgado (${((Date.now() - t14) / 1000).toFixed(1)} s)`);
  ok(await i.$eval('#pedidoEnviar', (b) => !b.disabled && b.textContent === 'Enviar pedido a barra'), 'el botón vuelve a estar listo para reintentar');
  await arranca();
  ok(await hasta(pan, () => /Demo con el móvil \(wifi\)/.test(document.querySelector('#conexion').textContent), null, 12000), 'el panel se reconecta solo');
  await espera(1600);
  await i.tap('#pedidoEnviar');
  const o14 = await hasta(i, () => document.querySelector('#confirmacion').open && document.querySelector('#okCodigo').textContent, null, 6000);
  ok(!!o14 && !!(await comanda(pan, o14, 8000)), 'y el pedido nuevo llega al panel');
  await cierraOk(i);

  // ================================================================ 15. todo cuadra
  titulo('15. Repaso final');
  const repaso = await pan.evaluate(() => { const l = [...window.MCPanel.pedidos.values()]; const cod = l.map((p) => p.codigo); return { n: l.length, dup: cod.length - new Set(cod).size, alertas: document.querySelectorAll('#p-comandas .com-alerta').length }; });
  ok(repaso.dup === 0, `ningún pedido repetido en el panel (${repaso.n} pedidos)`);
  ok(repaso.alertas === 0, 'ninguna alerta de «no cuadra con la carta»', await pan.$$eval('#p-comandas .com-alerta', (xs) => xs.map((x) => x.textContent).join(' · ')));
  ok(errores.length === 0, 'sin errores de JavaScript ni peticiones fuera de la red de casa', errores.slice(0, 5).join(' · '));
} catch (e) {
  mal++; console.log('FALLO:', e.stack || e);
} finally {
  await nav.close().catch(() => {});
  await para();
}
console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
