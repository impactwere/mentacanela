// Recorrido completo en un navegador de verdad y en modo «local» (nada sale a internet):
// cliente en la mesa 4 → añade, elige opciones, pide en efectivo y con el móvil (simulado) → el panel lo recibe con
// el total recalculado → cambia el estado → el cliente lo ve; ficha con opción obligatoria; corte de desayunos; asistente; XSS.
//   CHROME=<chrome.exe> node pruebas/pedido.mjs [http://127.0.0.1:8795] [--fotos carpeta]
import { requiere, espera, PERMITIDOS } from './barrido.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.argv.find((a) => /^https?:/.test(a)) || 'http://127.0.0.1:8795').replace(/\/$/, '');
const iFotos = process.argv.indexOf('--fotos'); const FOTOS = iFotos > 0 ? process.argv[iFotos + 1] : null;
const puppeteer = requiere('puppeteer-core');
const CANAL = `prueba-${Date.now().toString(36)}`;
const MIERCOLES_10 = Date.parse('2026-12-16T09:00:00Z'); // miércoles 10:00 en Madrid (abierto, hora de desayunos)
let bien = 0, mal = 0;
const ok = (c, txt, extra = '') => { if (c) { bien++; console.log(`  ✓ ${txt}`); } else { mal++; console.log(`  ✗ ${txt} ${extra}`); } };

const nav = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, args: ['--no-sandbox', '--lang=es-ES'] });
async function abre(ruta, { ancho = 390, alto = 844 } = {}) {
  const p = await nav.newPage();
  const errores = [];
  await p.setViewport({ width: ancho, height: alto, isMobile: ancho < 800, hasTouch: ancho < 800 });
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = r.url();
    if (/\/conexion\.js(\?|$)/.test(u)) return r.respond({ status: 200, contentType: 'text/javascript', body: `window.MC_CONEXION={modo:'local',canal:'${CANAL}',supabase:{url:'',clave:''},panel:''};` });
    if (!PERMITIDOS.test(u)) return r.abort();
    r.continue();
  });
  p.on('pageerror', (e) => errores.push(String(e.message || e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await p.evaluateOnNewDocument((t) => {
    let mc; Object.defineProperty(window, 'MC', { configurable: true, get: () => mc, set: (v) => { mc = v; v.fijaReloj(t); } });
  }, MIERCOLES_10);
  await p.goto(BASE + ruta, { waitUntil: 'networkidle0' });
  await espera(300);
  return { p, errores };
}
const carro = (p) => p.evaluate(() => window.MCWeb.carro().map((l) => ({ ...l })));

try {
  console.log(`Canal de prueba: ${CANAL}`);
  // ---------------------------------------------------------------- «panel» simulado en otra pestaña (mismo origen)
  const { p: panel } = await abre('/', { ancho: 1366, alto: 768 });
  await panel.evaluate((canal) => { localStorage.clear(); window.__ev = []; window.__en = window.MCEnlace.crear({ modo: 'local', canal }); window.__en.escuchar((e) => window.__ev.push(e)); }, CANAL);

  // ---------------------------------------------------------------- cliente en la mesa 4
  const { p: cli, errores } = await abre('/?mesa=4');
  console.log('Cliente (mesa 4, móvil 390 px):');
  ok(await cli.$eval('#mesaBarra', (e) => !e.hidden), 'se ve la barra de la mesa');
  ok((await cli.$eval('#mesaNum', (e) => e.textContent)) === 'Mesa 4', 'dice «Mesa 4»');
  ok((await cli.$eval('#pildora', (e) => e.dataset.abierto)) === 'si', 'miércoles 10:00 sale abierto');
  ok(await cli.$$eval('#cartaBloques .bloque', (x) => x.length) === 9, 'pinta las 9 partes de la carta');
  const anchos = await cli.evaluate(() => [innerWidth, document.documentElement.scrollWidth, document.body.scrollWidth]);
  ok(anchos[0] === 390 && anchos[1] <= 390 && anchos[2] <= 390, `nada desborda a lo ancho (${anchos.join(' / ')})`);

  await cli.click('[data-anade="red-velvet"]'); await espera(150);
  ok((await carro(cli)).length === 1, 'la Red Velvet (sin opciones) entra directa al pedido');

  await cli.click('[data-anade="d-tostada-tomate"]'); await espera(400);
  ok(await cli.$eval('#ficha', (d) => d.open), 'la tostada (con opciones) abre su ficha');
  await cli.evaluate(() => { document.querySelectorAll('#fichaGrupos fieldset').forEach((fs) => { if (fs.querySelector('input[type=radio]') && !fs.querySelector('input:checked')) fs.querySelector('input').click(); }); });
  await cli.click('#fichaMas'); await espera(100);
  const txtBoton = await cli.$eval('#fichaAnadir', (b) => b.textContent);
  await cli.click('#fichaAnadir'); await espera(300);
  const c2 = await carro(cli);
  ok(c2.length === 2 && c2[1].cant === 2, 'añade 2 tostadas con sus opciones', JSON.stringify(c2));
  ok(/Añadir · \d/.test(txtBoton), `el botón enseña el importe (${txtBoton.trim()})`);

  // búsqueda
  await cli.type('#buscar', 'zanahoria'); await espera(150);
  const vis = await cli.$$eval('#cartaBloques [data-id]', (xs) => xs.filter((x) => !x.closest('.oculto-busqueda')).map((x) => x.dataset.id));
  ok(vis.includes('tarta-zanahoria') && !vis.includes('red-velvet') && vis.length < 10, `el buscador filtra (${vis.join(', ')})`);
  const busca = (t) => cli.evaluate((x) => { const i = document.querySelector('#buscar'); i.value = x; i.dispatchEvent(new Event('input')); return [...document.querySelectorAll('#cartaBloques [data-id]')].filter((e) => !e.closest('.oculto-busqueda')).map((e) => e.dataset.id); }, t);
  const frase = await busca('Quiero un crepe de cuatro quesos para picar'); ok(frase.includes('crepe-quesos') && frase.length < 4, `el buscador entiende una frase (${frase.join(', ')})`);
  const inventado = await busca('un plato de jamón ibérico de bellota'); ok(!inventado.includes('red-velvet') && inventado.length < 4, `y no enseña cosas que no tienen que ver (${inventado.join(', ') || 'nada'})`);
  for (const [q, si, no] of [['postres', 'red-velvet', 'nachos'], ['dulce', 'gofre', 'nachos'], ['bebidas', 'refrescos', 'red-velvet'], ['zumos', 'vitamina-naranja', 'red-velvet'], ['vinos', 'verdejo', 'gofre'], ['croissants', 'croissant-dulce', 'red-velvet'], ['cafés', 'cafe', 'nachos'], ['mandarina', 'batido-clasico', 'nachos']]) {
    const r = await busca(q); ok(r.includes(si) && !r.includes(no), `el buscador encuentra «${q}» (${r.length})`, r.slice(0, 6).join(', '));
  }
  const dos = await busca('cerveza nachos'); ok(dos.includes('nachos') && dos.includes('alhambra') && !dos.includes('red-velvet'), `dos productos a la vez salen los dos (${dos.join(', ')})`);
  const uno = await busca('manzanilla magdalena'); ok(!uno.length, 'si uno de los dos no existe, no hace como que sí', uno.join(', '));
  await busca('postres'); ok(/^17 productos con «postres»$/.test(await cli.$eval('#cuantosHay', (x) => x.innerText.trim())), 'dice cuántos ha encontrado');
  await busca('alérgenos'); ok(/carta de alérgenos en barra/.test(await cli.$eval('#sinResultados', (x) => (x.hidden ? '' : x.innerText))), 'buscar «alérgenos» dice dónde está esa información');
  await busca('sin gluten'); ok(/^2 productos.*pide antes la carta de alérgenos/.test(await cli.$eval('#cuantosHay', (x) => x.innerText.trim())), '«sin gluten» no lo da por seguro');
  await busca('zzzz'); ok(/No hay nada con ese nombre/.test(await cli.$eval('#sinResultados', (x) => x.innerText)), 'y lo que no existe sigue diciendo que no está'); await busca('postres');
  await cli.focus('#buscar'); await cli.keyboard.press('Enter'); await espera(1200);
  const llega = await cli.evaluate(() => { const b = document.querySelector('#cartaBloques .bloque:not(.oculto-busqueda)').getBoundingClientRect(); return { arriba: Math.round(b.top), foco: document.activeElement.id }; }); ok(llega.arriba >= 0 && llega.arriba < 300 && llega.foco !== 'buscar', 'Intro lleva a lo encontrado y esconde el teclado', JSON.stringify(llega));
  await busca('postres'); const z = await cli.evaluate(async () => { const a = document.querySelector('a[href="#s-zumos"]'); a.click(); await new Promise((r) => setTimeout(r, 1500)); const b = document.querySelector('#s-zumos').getBoundingClientRect(); return { alto: Math.round(b.height), arriba: Math.round(b.top), busca: document.querySelector('#buscar').value }; });
  ok(z.alto > 50 && z.arriba >= 0 && z.arriba < 400 && !z.busca, 'con una búsqueda puesta, tocar «Zumos» lleva a los zumos', JSON.stringify(z));
  // Intro en una nota cerraba la ficha y «Mi pedido» sin añadir ni enviar nada
  await busca(''); const intro = async (campo, dlg) => { await cli.focus(campo); await cli.keyboard.type('sin prisa'); await cli.keyboard.press('Enter'); await espera(250); return cli.evaluate((c, d) => document.querySelector(d).open && document.querySelector(c).value === 'sin prisa', campo, dlg); };
  await cli.evaluate(() => window.MCWeb.abreFicha('red-velvet')); await espera(400); ok(await intro('#fichaNota', '#' + await cli.$eval('#fichaForm', (f) => f.closest('dialog').id)), 'Intro en la nota de un producto no cierra la ficha');
  await cli.evaluate(() => { document.querySelector('#fichaForm').closest('dialog').close(); window.MCWeb.anadir('te'); window.MCWeb.abrePedido(); }); await espera(400);
  ok(await intro('#pedidoNota', '#' + await cli.$eval('#pedidoForm', (f) => f.closest('dialog').id)), 'Intro en la nota del pedido no cierra «Mi pedido»');
  await cli.evaluate(() => { document.querySelector('#pedidoNota').value = ''; document.querySelector('#pedidoForm').closest('dialog').close(); window.MCWeb.quitaUno('te'); }); await espera(300);
  const seVe = () => cli.$eval('#buscaAsis', (b) => b.offsetHeight > 0);
  ok(!(await seVe()), 'si hay resultados no ofrece preguntar al asistente');
  await busca('magdalena'); ok(await seVe(), 'si no hay nada, ofrece preguntar al asistente');
  await cli.$eval('#buscaAsis', (b) => b.click()); await espera(900);
  const resp = await cli.$eval('#asisCuerpo', (x) => x.innerText); ok(/Magdalena no aparece en la carta/i.test(resp), 'y el asistente contesta a lo que se buscaba', resp.slice(-160));
  await cli.$eval('#asisCierra', (b) => b.click()); await espera(200);
  const dieta = await busca('quiero tarta sin gluten'); ok(dieta.length === 0, `con una dieta de por medio no enseña coincidencias a medias (${dieta.join(', ') || 'nada'})`);
  const largo = await busca(`quiero una tarta red velvet y un crepe de cuatro quesos para merendar con mis amigas esta tarde en la mesa de la terraza, pero todo sin gluten`); ok(largo.length === 0, `ni aunque la dieta venga al final de una frase larga (${largo.join(', ') || 'nada'})`);
  const t0 = Date.now(); await busca('tarta de queso con nata '.repeat(4200)); ok(Date.now() - t0 < 1500, `con 100.000 letras no se cuelga (${Date.now() - t0} ms)`);
  await cli.$eval('#buscar', (i) => { i.value = ''; i.dispatchEvent(new Event('input')); });

  // pedido en efectivo con nota maliciosa
  await cli.click('#barraBtn'); await espera(400);
  ok(await cli.$eval('#pedido', (d) => d.open), 'se abre «Mi pedido»');
  ok(/Mesa 4/.test(await cli.$eval('#mesaFija', (e) => e.textContent)), 'la mesa viene fijada por el QR');
  await cli.click('#pagos input[value="efectivo"]');
  await cli.type('#pedidoNota', '<img src=x onerror="window.__xss=1">sin hielo');
  const totalWeb = await cli.$eval('#pedidoTotal', (e) => e.textContent);
  await cli.click('#pedidoEnviar'); await espera(700);
  ok(await cli.$eval('#confirmacion', (d) => d.open), 'tras enviar sale la confirmación «Pedido enviado»');
  ok(/mesa\s4/.test(await cli.$eval('#okSub', (e) => e.textContent)) && /^[A-Z0-9]{5}$/.test(await cli.$eval('#okCodigo', (e) => e.textContent)), 'la confirmación dice la mesa y el número de pedido');
  const esc = await cli.evaluate(() => ({ cartel: document.querySelector('#okCartel').textContent, cosas: Number(document.querySelector('#okBandeja').dataset.cosas), lineas: document.querySelectorAll('#okLineas li').length, rotas: [...document.querySelectorAll('#okBandeja img')].filter((i) => i.complete && !i.naturalWidth).length }));
  ok(esc.cartel === '4' && esc.cosas >= Math.min(9, esc.lineas) && !esc.rotas, `la bandeja llega a la mesa 4 con lo pedido (${esc.cosas} cosas, ${esc.lineas} líneas)`);
  ok(/efectivo/.test(await cli.$eval('#okPago', (e) => e.textContent)), 'la confirmación dice que se paga en efectivo');
  ok(!(await cli.$('.seg-pasos')), 'ya no hay seguimiento de estados en el móvil');
  ok((await carro(cli)).length === 0, 'el carrito se vacía');

  const ped = await panel.evaluate(() => window.__ev.filter((e) => e.t === 'pedido'));
  ok(ped.length === 1 && ped[0].mesa === 4, 'el panel recibe el pedido de la mesa 4', JSON.stringify(ped).slice(0, 200));
  const re = await panel.evaluate((p) => MC.validaPedido(window.FICHA, { mesa: p.mesa, pago: p.pago, nota: p.nota, lineas: p.lineas }), ped[0]);
  ok(re.ok && Math.abs(re.pedido.total - ped[0].total) < 0.001, `el total cuadra al recalcularlo en el panel (${ped[0].total} €, la web decía ${totalWeb})`);
  ok(ped[0].nota.includes('<img'), 'la nota llega como texto literal');

  await panel.evaluate((id) => window.__en.cambiarEstado(id, 'preparando'), ped[0].id); await espera(500);
  ok(await cli.$eval('#confirmacion', (d) => d.open) && !(await cli.$eval('#toast', (t) => !t.hidden && /preparando/.test(t.textContent))), 'el cambio de estado en el panel no molesta al cliente');
  await cli.keyboard.press('Escape'); await espera(200);

  // sin avisos de mesa
  ok(!(await cli.$('[data-aviso]')), 'no hay botones de llamar al camarero ni de pedir la cuenta');

  // ficha con opción obligatoria: si falta, se marca en su grupo y se quita al elegir
  await cli.evaluate(() => { const f = window.MCWeb.F(); for (const s of f.secciones) for (const p of s.platos) for (const g of p.grupos || []) { const gr = f.grupos[g]; if (gr && gr.tipo === 'uno' && gr.obligatorio && !gr.items.some((i) => ['blanco', 'normal', 'sin'].includes(i.id)) && !p.agotado && !window.MC.fueraDeHora(p)) { window.MCWeb.abreFicha(p.id); return; } } });
  await espera(400);
  if (await cli.$eval('#ficha', (d) => d.open)) {
    await cli.click('#fichaAnadir'); await espera(500);
    const falta = await cli.evaluate(() => { const fs = document.querySelector('#fichaGrupos .grupo.falta'); return fs && { msg: fs.querySelector('.grupo-error')?.textContent, pie: !document.querySelector('#fichaError').hidden }; });
    ok(falta && /Elige/.test(falta.msg) && !falta.pie, `falta una opción: se marca en su grupo, no en un cartel junto al botón («${falta && falta.msg}»)`);
    await cli.evaluate(() => document.querySelector('#fichaGrupos .grupo.falta input').click()); await espera(200);
    ok(await cli.evaluate(() => !document.querySelector('.grupo.falta, .grupo-error') && document.querySelector('#fichaError').hidden), 'al elegir la opción, el aviso desaparece');
    await cli.keyboard.press('Escape'); await espera(300);
  } else ok(false, 'no se encuentra un producto con opción obligatoria');

  // pago con el móvil (simulado)
  await cli.click('[data-anade="cafe"]'); await espera(400);
  if (await cli.$eval('#ficha', (d) => d.open)) {
    await cli.evaluate(() => { document.querySelectorAll('#fichaGrupos fieldset').forEach((fs) => { if (fs.querySelector('input[type=radio]') && !fs.querySelector('input:checked')) fs.querySelector('input').click(); }); });
    await cli.click('#fichaAnadir'); await espera(300);
  }
  ok((await carro(cli)).length === 1, 'el café entra al pedido tras elegir cómo');
  await cli.click('#barraBtn'); await espera(400);
  await cli.click('#pagos input[value="movil"]');
  await cli.click('#pedidoEnviar'); await espera(400);
  ok(await cli.$eval('#pago', (d) => d.open), 'con «móvil» se abre la pasarela simulada');
  ok(/simulad/i.test(await cli.$eval('#pago', (d) => d.textContent)), 'la pasarela dice que es simulada');
  await cli.click('#pagoConfirmar'); await espera(2600);
  const ped2 = await panel.evaluate(() => window.__ev.filter((e) => e.t === 'pedido'));
  ok(ped2.length === 2 && ped2[1].pago === 'movil' && ped2[1].pagoDemo === true, 'llega el segundo pedido marcado como pago simulado');
  ok(await cli.$eval('#confirmacion', (d) => d.open), 'tras pagar (simulado) sale «Pedido enviado»');
  ok(/no se ha cobrado nada/.test(await cli.$eval('#okPago', (e) => e.textContent)), 'el cliente no lee «pagado» sin cobro real');
  await cli.keyboard.press('Escape'); await espera(200);

  // corte de desayunos
  await cli.evaluate(() => MC.fijaReloj(Date.parse('2026-12-16T12:00:00Z'))); // 13:00
  const antes = (await carro(cli)).length;
  await cli.click('[data-anade="d-tostada-tomate"]'); await espera(300);
  ok((await carro(cli)).length === antes && !(await cli.$eval('#ficha', (d) => d.open)), 'a las 13:00 ya no deja pedir desayunos');
  await cli.evaluate(() => MC.fijaReloj(Date.parse('2026-12-16T09:00:00Z')));

  // asistente
  await cli.click('#asisBtn'); await espera(500);
  const pregunta = async (t) => { await cli.$eval('#asisTexto', (i, v) => { i.value = v; }, t); await cli.$eval('#asisForm', (f) => f.requestSubmit()); await espera(900); return cli.$$eval('#asisCuerpo .msj.bot', (xs) => xs[xs.length - 1].textContent); };
  const r1 = await pregunta('pon 2 cafés con leche y una red velvet');
  const c3 = await carro(cli);
  ok(c3.some((l) => l.id === 'cafe' && l.cant === 2) && c3.some((l) => l.id === 'red-velvet'), 'el asistente añade «2 cafés con leche y una Red Velvet»', `${r1.slice(0, 160)} ${JSON.stringify(c3)}`);
  const r2 = await pregunta('cuánto cuesta un gin tonic de hendricks');
  ok(/Hendrick|ginebra|8|9/.test(r2), `precio de una copa con suplemento: ${r2.replace(/\s+/g, ' ').slice(0, 120)}`);
  const r3 = await pregunta('me he puesto malo y no puedo respirar');
  ok(/112/.test(r3), 'ante una reacción manda al 112');
  const r4 = await pregunta('soy celiaco, que puedo tomar');
  ok(/alérgenos/.test(r4) && !/seguro que/.test(r4), 'con celíacos no asegura nada y remite a la carta de alérgenos');
  const r5 = await pregunta('tenéis terraza?');
  ok(/no lo tengo|no quiero inventármelo/.test(r5), 'no se inventa lo que no sabe (terraza)');
  const r6 = await pregunta('<img src=x onerror="window.__xss=2">');
  ok(true, `responde a basura sin romperse (${r6.slice(0, 50)}…)`);

  ok(!(await cli.evaluate(() => window.__xss)), 'ningún HTML del visitante se ejecuta (XSS)');
  ok(errores.length === 0, 'sin errores de JavaScript', errores.join(' | '));

  if (FOTOS) {
    fs.mkdirSync(FOTOS, { recursive: true });
    await cli.screenshot({ path: path.join(FOTOS, 'asistente-390.png') });
  }
} catch (e) { mal++; console.error('FALLO:', e); }
await nav.close();
console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
