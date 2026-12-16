// Conversaciones con el asistente en el navegador, para simulaciones de clientes (personas inventadas, nunca datos reales).
//   CHROME=<chrome.exe> node pruebas/conversa.mjs <conversaciones.json> [http://127.0.0.1:8795] [--movil] [--hora 10:15]
// --hora hace creer a la página que es esa hora de hoy (para probar los desayunos, que son hasta las 12:30).
// conversaciones.json: [{ "nombre": "…", "mensajes": ["¿qué tartas hay?", "pon 2 cafés con leche", "!boton Añadir", "!carro"] }]
// Cada conversación empieza en una página nueva con ?mesa=4 y el pedido vacío. Un mensaje que empieza por «!» es una acción:
//   !boton <texto>   pulsa el primer botón visible (del chat o de la página) cuyo texto o aria-label contiene <texto>
//   !carro           apunta el pedido tal como está
//   !espera <ms>     espera
// Nunca envía un pedido: «Enviar pedido» está bloqueado aquí. Escribe el resultado en JSON por la salida estándar.
import fs from 'node:fs';
import { requiere, espera } from './barrido.mjs';

const args = process.argv.slice(2);
const archivo = args.find((a) => a.endsWith('.json'));
const base = args.find((a) => a.startsWith('http')) || 'http://127.0.0.1:8795';
const movil = args.includes('--movil');
const hora = args.includes('--hora') ? args[args.indexOf('--hora') + 1] : null;
if (!archivo) { console.error('Uso: node pruebas/conversa.mjs <conversaciones.json> [url] [--movil]'); process.exit(2); }
const convs = JSON.parse(fs.readFileSync(archivo, 'utf8'));
const pp = requiere('puppeteer-core');
const nav = await pp.launch({ executablePath: process.env.CHROME, headless: true });
const salida = [];

const carro = (p) => p.evaluate(() => {
  const W = window.MCWeb; if (!W) return null;
  return { lineas: W.carro().map((l) => { const v = window.MC.validaLinea(W.F(), l); return `${l.cant}× ${v.ok ? v.linea.nombre : l.id}${v.ok && v.linea.eleccion ? ' (' + v.linea.eleccion + ')' : ''}${l.nota ? ' «' + l.nota + '»' : ''}${v.ok ? ' = ' + v.linea.importe + ' €' : ' (no válida: ' + v.error + ')'}`; }), total: W.totalCarro() };
});

for (const c of convs) {
  const p = await nav.newPage();
  await p.setViewport(movil ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1366, height: 860 });
  const errores = []; p.on('pageerror', (e) => errores.push(e.message));
  if (hora) {
    await p.evaluateOnNewDocument((hora) => {
      const [h, m] = hora.split(':').map(Number); const D = Date; const hoy = new D(); hoy.setHours(h, m, 0, 0);
      const desfase = hoy.getTime() - D.now();
      class Falso extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + desfase); } static now() { return D.now() + desfase; } }
      window.Date = Falso;
    }, hora);
  }
  p.on('dialog', (d) => d.dismiss());
  await p.goto(`${base}/?mesa=4`, { waitUntil: 'load' });
  await p.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
  await p.goto(`${base}/?mesa=4`, { waitUntil: 'load' });
  await espera(600);
  // bloquea el envío de pedidos y avisos
  await p.evaluate(() => { const F = window.fetch; window.fetch = (u, o) => (o && o.method && o.method !== 'GET' ? Promise.resolve(new Response('{}', { status: 200 })) : F(u, o)); });
  await p.evaluate(() => window.MCAsistente && window.MCAsistente.abrir());
  await espera(500);
  const turnos = [];
  for (const m of c.mensajes) {
    if (m.startsWith('!carro')) { turnos.push({ accion: m, carro: await carro(p) }); continue; }
    if (m.startsWith('!espera')) { await espera(Number(m.split(' ')[1]) || 500); continue; }
    if (m.startsWith('!boton')) {
      const txt = m.slice(7).trim();
      const r = await p.evaluate((txt) => {
        const n = (s) => (s || '').toLowerCase();
        const bs = [...document.querySelectorAll('button, a[role=button], a.btn')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height && getComputedStyle(b).visibility !== 'hidden'; });
        const b = [...bs].reverse().find((b) => n(b.textContent + ' ' + b.getAttribute('aria-label')).includes(n(txt)));
        if (!b) return { pulsado: false, visibles: bs.map((x) => (x.textContent.trim() || x.getAttribute('aria-label') || '').slice(0, 30)).filter(Boolean).slice(-25) };
        if (/enviar pedido|confirmar pedido|pagar/i.test(b.textContent)) return { pulsado: false, bloqueado: 'no se envían pedidos en las simulaciones' };
        b.click(); return { pulsado: (b.textContent.trim() || b.getAttribute('aria-label')).slice(0, 60), donde: (b.closest('[id]') || {}).id || b.parentElement.className };
      }, txt);
      await espera(700);
      const dlg = await p.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.innerText.replace(/\s+/g, ' ').slice(0, 400) : null; });
      const ultimoBot = await p.evaluate(() => { const b = [...document.querySelectorAll('#asisCuerpo .msj.bot')].pop(); return b ? b.innerText.trim() : null; });
      turnos.push({ accion: m, ...r, respuesta: ultimoBot, dialogo: dlg, carro: await carro(p) });
      continue;
    }
    const antes = await p.$$eval('#asisCuerpo .msj.bot', (x) => x.length);
    await p.evaluate((m) => { const i = document.querySelector('#asisTexto'); i.value = m; document.querySelector('#asisForm').requestSubmit(); }, m);
    let r = null;
    for (let k = 0; k < 20; k++) {
      await espera(150);
      r = await p.evaluate((antes) => {
        const bots = [...document.querySelectorAll('#asisCuerpo .msj.bot')];
        if (bots.length <= antes) return null;
        const ult = bots[bots.length - 1];
        const extra = []; let s = ult.nextElementSibling;
        while (s && !s.classList.contains('msj')) { extra.push(s); s = s.nextElementSibling; }
        return {
          respuesta: ult.innerText.trim(),
          tarjetas: extra.flatMap((e) => [...e.querySelectorAll('.tarjeta-chat')].map((t) => t.innerText.replace(/\s+/g, ' ').trim())),
          botones: extra.flatMap((e) => [...e.querySelectorAll('button')].filter((b) => !b.closest('.tarjeta-chat')).map((b) => b.textContent.trim())).filter(Boolean),
          nota: extra.map((e) => (e.classList.contains('nota') ? e.innerText.trim() : '')).filter(Boolean).join(' '),
        };
      }, antes);
      if (r) break;
    }
    const dlg = await p.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.innerText.replace(/\s+/g, ' ').slice(0, 300) : null; });
    turnos.push({ cliente: m, ...(r || { respuesta: '(sin respuesta en 3 s)' }), ...(dlg ? { dialogo: dlg } : {}), carro: await carro(p) });
  }
  salida.push({ nombre: c.nombre, turnos, errores });
  await p.close();
}
await nav.close();
console.log(JSON.stringify(salida, null, 1));
