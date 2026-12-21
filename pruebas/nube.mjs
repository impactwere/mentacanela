// Demo pública por internet (modo «nube», Supabase): un «móvil» pide y el panel de otro «ordenador» lo recibe.
// Cada uno es un navegador aparte, sin nada compartido: como un móvil con datos y el PC de la barra.
//   CHROME=<chrome.exe> node pruebas/nube.mjs [--web URL] [--panel URL]
// Por defecto, la versión publicada. Para probar antes de subir, sirve la carpeta MentaCanela
// (python pruebas/servidor.py .. 8799) y pasa --web http://127.0.0.1:8799/WEB_mentacanela/ --panel http://127.0.0.1:8799/WEB_mentacanela-panel/
// OJO: escribe de verdad en la base de la demo (mesa 12, nota «prueba automática»); se borra sola a las 24 horas.
import { requiere, espera } from './barrido.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const WEB = arg('web', 'https://impactwere.com/mentacanela/');
const PANEL = arg('panel', 'https://impactwere.com/mentacanela-panel/');
const MESA = '12';
const puppeteer = requiere('puppeteer-core');
let bien = 0, mal = 0;
const ok = (c, t, x = '') => { if (c) { bien++; console.log(`  ✓ ${t}`); } else { mal++; console.log(`  ✗ ${t} ${x}`); } };
const nav = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, protocolTimeout: 30000, args: ['--no-sandbox', '--lang=es-ES'] });
const errores = [];

async function pagina(nombre, url, movil) {
  const ctx = await nav.createBrowserContext();
  const p = await ctx.newPage();
  await p.emulate({ viewport: { width: movil ? 390 : 1366, height: movil ? 844 : 860, isMobile: movil, hasTouch: movil, deviceScaleFactor: movil ? 2 : 1 }, userAgent: movil ? 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' : await nav.userAgent() });
  p.on('pageerror', (e) => errores.push(`${nombre}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') errores.push(`${nombre}: ${m.text()}`); });
  p.on('dialog', (d) => d.accept());
  await p.goto(url, { waitUntil: 'networkidle2' });
  await espera(500);
  p.nombre = nombre;
  return p;
}
async function hasta(p, fn, a, ms = 10000) { const fin = Date.now() + ms; let v; do { v = await p.evaluate(fn, a); if (v) return v; await espera(300); } while (Date.now() < fin); return v; }
async function anade(m, id) {
  const sel = `[data-anade="${id}"]`;
  await m.$eval(sel, (b) => b.scrollIntoView({ block: 'center', behavior: 'instant' })); await espera(450);
  await m.tap(sel); await espera(400);
  if (await m.$eval('#ficha', (d) => d.open)) {
    await m.evaluate(() => document.querySelectorAll('#fichaGrupos fieldset').forEach((fs) => { if (fs.querySelector('input[type=radio]') && !fs.querySelector('input:checked')) fs.querySelector('input').click(); }));
    await m.tap('#fichaAnadir'); await espera(350);
  }
}
async function pide(m, ids, { pago = 'efectivo', nota = '' } = {}) {
  for (const id of ids) await anade(m, id);
  await m.tap('#barraBtn'); await espera(400);
  await m.$eval(`#pagos input[value="${pago}"]`, (i) => i.scrollIntoView({ block: 'center' }));
  await m.tap(`#pagos input[value="${pago}"]`);
  if (nota) { await m.tap('#pedidoNota'); await m.type('#pedidoNota', nota); }
  await m.tap('#pedidoEnviar'); await espera(500);
  if (pago === 'movil') { await m.tap('input[name="metodo"][value="bizum"]'); await m.tap('#pagoConfirmar'); }
  if (!(await hasta(m, () => document.querySelector('#confirmacion').open, null, 12000))) return null;
  const r = await m.evaluate(() => ({ codigo: document.querySelector('#okCodigo').textContent, pago: document.querySelector('#okPago').textContent }));
  await m.tap('#confirmacion button[value="ok"]'); await espera(250);
  return r;
}
const comanda = (pan, c) => hasta(pan, (c) => {
  const x = [...document.querySelectorAll('#p-comandas article.comanda')].filter((a) => a.querySelector('.com-cod')?.textContent === `#${c}`);
  return x.length ? { n: x.length, mesa: x[0].querySelector('.com-mesa').textContent, pago: x[0].querySelector('.com-pie')?.textContent || '', lineas: x[0].querySelectorAll('.com-lineas li').length, alerta: x[0].querySelector('.com-alerta')?.textContent || '' } : null;
}, c, 15000);

try {
  console.log(`Web: ${WEB}\nPanel: ${PANEL}\n`);
  const pan = await pagina('panel', PANEL, false);
  await pan.click('#b-demo'); await espera(1500);
  ok(await hasta(pan, () => /Demo en internet/.test(document.querySelector('#conexion').textContent)), 'el panel dice «Demo en internet»');
  const mov = await pagina('móvil', `${WEB}?mesa=${MESA}`, true);
  const ids = await mov.evaluate(() => [...document.querySelectorAll('[data-anade]')].filter((b) => !b.disabled && b.offsetParent).map((b) => b.dataset.anade));
  ok(ids.length > 10, `el móvil ve la carta (${ids.length} productos)`);
  const t0 = Date.now();
  const r1 = await pide(mov, ids.slice(0, 2), { nota: 'prueba automática' });
  ok(r1 && /^[A-Z0-9]{5}$/.test(r1.codigo), `el móvil confirma el pedido en efectivo (${r1?.codigo})`);
  const c1 = r1 && await comanda(pan, r1.codigo);
  ok(c1 && c1.n === 1 && /12/.test(c1.mesa) && c1.lineas === 2 && !c1.alerta, `llega al panel una sola vez, mesa 12, 2 líneas, total que cuadra (${((Date.now() - t0) / 1000).toFixed(1)} s)`, JSON.stringify(c1));
  const r2 = await pide(mov, ids.slice(3, 4), { pago: 'movil', nota: 'prueba automática' });
  ok(r2 && /simulad/i.test(r2.pago), `pago con el móvil confirmado como simulado («${r2?.pago}»)`);
  const c2 = r2 && await comanda(pan, r2.codigo);
  ok(c2 && /simulad/i.test(c2.pago), 'el panel lo marca como pago simulado', JSON.stringify(c2));
  // un segundo ordenador que abre el panel más tarde ve los mismos pedidos (vienen de la base, no del navegador)
  const pan2 = await pagina('panel 2', PANEL, false);
  await pan2.click('#b-demo'); await espera(1500);
  ok(r1 && await comanda(pan2, r1.codigo), 'otro ordenador que abre el panel después también lo ve');
  // aviso al camarero desde la mesa
  const hayAviso = await mov.$('#llamar, [data-aviso="camarero"]');
  if (hayAviso) {
    await mov.evaluate(() => (document.querySelector('#llamar') || document.querySelector('[data-aviso="camarero"]')).click()); await espera(800);
    ok(await hasta(pan, () => [...document.querySelectorAll('#avisos *, .aviso')].some((e) => /12/.test(e.textContent)), null, 12000), 'el aviso al camarero llega al panel');
  }
  ok(!errores.length, 'sin errores en consola', errores.join(' | '));
} catch (e) { mal++; console.log(`  ✗ se ha parado: ${e.message}`); }
await nav.close();
console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
