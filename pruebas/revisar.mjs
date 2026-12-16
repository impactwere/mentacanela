// Revisión estática de una web de páginas sueltas (sin navegador y sin dependencias).
//   node pruebas/revisar.mjs [carpeta de la web] [--todo]
// Mira cada .html de la raíz: enlaces y archivos que no existen, anclas rotas, ids repetidos, imágenes sin texto
// alternativo o sin medidas, títulos y descripciones, orden de los encabezados, botones y campos sin nombre,
// enlaces que abren pestaña sin rel, y el peso de lo que carga cada página. Sale con código 1 si hay fallos.
// Vale para cualquier web estática: no sabe nada de ImpactWere salvo la lista PROHIBIDO de abajo.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const RAIZ = path.resolve(args.find((a) => !a.startsWith('--')) || '.');
const TODO = args.includes('--todo');
// frases que esta web no puede decir (promesas que no cumplimos, datos de clientes, restos de plantilla)
const PROHIBIDO = [/lorem ipsum/i, /\bTODO\b/, /\bWAF\b/, /\b2FA\b/, /doble factor/i, /PayPal/i, /inicia sesión con Google/i, /undefined|NaN(?![a-z])/];
const PESO_MAX = { html: 60e3, img: 260e3, js: 200e3, css: 140e3, glb: 1200e3 };

const paginas = fs.readdirSync(RAIZ).filter((f) => f.endsWith('.html')).sort();
const cache = new Map();
const lee = (f) => { if (!cache.has(f)) cache.set(f, fs.readFileSync(path.join(RAIZ, f), 'utf8')); return cache.get(f); };
const sinComentarios = (h) => h.replace(/<!--[\s\S]*?-->/g, '');
const sinCodigo = (h) => h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<template[\s\S]*?<\/template>/gi, '');
const atributo = (etq, nombre) => { const m = etq.match(new RegExp(`\\s${nombre}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i')); return m ? (m[2] ?? m[3]) : null; };
const tiene = (etq, nombre) => new RegExp(`\\s${nombre}(\\s|=|>|/)`, 'i').test(etq);
const etiquetas = (h, nombre) => h.match(new RegExp(`<${nombre}(\\s[^>]*)?>`, 'gi')) || [];
const texto = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const ids = (f) => new Set([...sinComentarios(lee(f)).matchAll(/\sid\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]));

let fallos = 0, avisos = 0;
const informe = [];
const mal = (pag, t) => { fallos++; informe.push(`✗ ${pag}: ${t}`); };
const ojo = (pag, t) => { avisos++; informe.push(`· ${pag}: ${t}`); };

const pesos = [];
for (const pag of paginas) {
  const bruto = lee(pag), h = sinComentarios(bruto), cuerpo = sinCodigo(h);
  const cabeza = (h.match(/<head[\s\S]*?<\/head>/i) || [''])[0];

  // ---- cabecera del documento
  if (!/<html[^>]*\slang=/i.test(h)) mal(pag, 'falta lang en <html>');
  const titulo = texto((cabeza.match(/<title>([\s\S]*?)<\/title>/i) || [, ''])[1]);
  if (!titulo) mal(pag, 'sin <title>'); else if (titulo.length > 65) ojo(pag, `título de ${titulo.length} caracteres (Google corta sobre 60)`);
  const desc = etiquetas(cabeza, 'meta').map((m) => (atributo(m, 'name') === 'description' ? atributo(m, 'content') : null)).find(Boolean);
  const noindex = /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(cabeza);
  if (!noindex) {
    if (!desc) mal(pag, 'sin meta description'); else if (desc.length < 70 || desc.length > 165) ojo(pag, `descripción de ${desc.length} caracteres (lo cómodo: 70 a 160)`);
    if (!/<link[^>]+rel=["']canonical["']/i.test(cabeza)) ojo(pag, 'sin <link rel="canonical">');
    for (const og of ['og:title', 'og:description', 'og:image']) if (!new RegExp(`property=["']${og}["']`, 'i').test(cabeza)) ojo(pag, `sin ${og}`);
  }
  if (!/<meta[^>]+name=["']viewport["']/i.test(cabeza)) mal(pag, 'sin meta viewport');

  // ---- datos estructurados: tienen que ser JSON válido
  for (const m of h.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { JSON.parse(m[1]); } catch (e) { mal(pag, `datos estructurados (JSON-LD) mal escritos: ${e.message}`); } }

  // ---- ids repetidos
  const vistos = new Map();
  for (const m of h.matchAll(/\sid\s*=\s*["']([^"']+)["']/g)) vistos.set(m[1], (vistos.get(m[1]) || 0) + 1);
  for (const [id, n] of vistos) if (n > 1) mal(pag, `id «${id}» repetido ${n} veces`);

  // ---- enlaces, archivos y anclas
  const locales = new Set();
  const revisa = (url, de) => {
    if (!url || /^(https?:|mailto:|tel:|data:|blob:|javascript:|\/\/)/i.test(url)) return;
    const [ruta0, ancla] = url.split('#'); const ruta = ruta0.split('?')[0];
    const destino = ruta === '' ? pag : path.posix.normalize(ruta.replace(/^\//, ''));
    const enDisco = path.join(RAIZ, destino);
    if (!fs.existsSync(enDisco)) return mal(pag, `${de} apunta a «${url}», que no existe`);
    if (fs.statSync(enDisco).isDirectory()) { if (!fs.existsSync(path.join(enDisco, 'index.html'))) mal(pag, `${de} apunta a la carpeta «${url}», sin index.html`); return; }
    locales.add(destino);
    if (ancla && destino.endsWith('.html') && !ids(destino).has(decodeURIComponent(ancla))) mal(pag, `${de} apunta a «${url}»: esa ancla no existe`);
  };
  for (const a of etiquetas(h, 'a')) {
    const href = atributo(a, 'href');
    if (href === null) { if (!tiene(a, 'role')) ojo(pag, `enlace sin href: ${a.slice(0, 70)}`); continue; }
    if (href === '#' || href === '') mal(pag, `enlace vacío: ${a.slice(0, 70)}`);
    revisa(href, 'un enlace');
    if (atributo(a, 'target') === '_blank' && !/noopener/.test(atributo(a, 'rel') || '')) mal(pag, `enlace a pestaña nueva sin rel="noopener": ${href}`);
  }
  for (const n of ['img', 'script', 'source', 'video', 'audio', 'iframe']) for (const e of etiquetas(h, n)) { revisa(atributo(e, 'src'), `<${n}>`); if (n === 'video') revisa(atributo(e, 'poster'), 'el póster de un vídeo'); }
  for (const l of etiquetas(h, 'link')) revisa(atributo(l, 'href'), '<link>');
  for (const e of h.matchAll(/\sdata-(?:3d|src|poster|video)\s*=\s*["']([^"']+)["']/g)) revisa(e[1], 'un data-…');
  for (const e of h.matchAll(/srcset\s*=\s*["']([^"']+)["']/g)) for (const trozo of e[1].split(',')) revisa(trozo.trim().split(/\s+/)[0], 'un srcset');

  // ---- imágenes
  for (const img of etiquetas(cuerpo, 'img')) {
    const src = atributo(img, 'src') || '';
    if (atributo(img, 'alt') === null) mal(pag, `imagen sin alt: ${src}`);
    if (!tiene(img, 'width') || !tiene(img, 'height')) ojo(pag, `imagen sin width/height (la página salta al cargar): ${src}`);
  }

  // ---- encabezados
  const hs = [...cuerpo.matchAll(/<h([1-6])[\s>][\s\S]*?<\/h\1>/gi)].map((m) => ({ n: +m[1], t: texto(m[0]) }));
  const h1 = hs.filter((x) => x.n === 1);
  if (h1.length !== 1) mal(pag, `tiene ${h1.length} <h1> (debe ser uno)`);
  hs.reduce((antes, x) => { if (antes && x.n > antes + 1) ojo(pag, `salta de h${antes} a h${x.n}: «${x.t.slice(0, 40)}»`); return x.n; }, 0);
  for (const x of hs) if (!x.t) mal(pag, `encabezado h${x.n} vacío`);

  // ---- botones y campos sin nombre
  for (const m of cuerpo.matchAll(/<button(\s[^>]*)?>([\s\S]*?)<\/button>/gi)) {
    const et = m[0].slice(0, m[0].indexOf('>') + 1);
    if (!texto(m[2]) && !atributo(et, 'aria-label') && !atributo(et, 'aria-labelledby') && !atributo(et, 'title')) mal(pag, `botón sin nombre: ${et.slice(0, 80)}`);
    if (!tiene(et, 'type') && /<form/i.test(cuerpo)) ojo(pag, `botón sin type (dentro de un formulario envía): ${et.slice(0, 60)}`);
  }
  for (const m of cuerpo.matchAll(/<a(\s[^>]*)?>([\s\S]*?)<\/a>/gi)) {
    const et = m[0].slice(0, m[0].indexOf('>') + 1);
    if (!texto(m[2]) && !atributo(et, 'aria-label') && !/<img[^>]+alt=["'][^"']+/i.test(m[2])) mal(pag, `enlace sin nombre: ${et.slice(0, 80)}`);
  }
  const etiquetados = new Set([...cuerpo.matchAll(/<label[^>]*\sfor=["']([^"']+)/gi)].map((m) => m[1]));
  const dentroDeLabel = [...cuerpo.matchAll(/<label[\s\S]*?<\/label>/gi)].map((m) => m[0]).join(' ');
  for (const c of [...etiquetas(cuerpo, 'input'), ...etiquetas(cuerpo, 'select'), ...etiquetas(cuerpo, 'textarea')]) {
    const tipo = atributo(c, 'type') || 'text'; if (['hidden', 'submit', 'button'].includes(tipo)) continue;
    if (atributo(c, 'aria-hidden') === 'true' || atributo(c, 'tabindex') === '-1') continue;   // campo trampa contra robots
    const id = atributo(c, 'id');
    if (!(id && etiquetados.has(id)) && !atributo(c, 'aria-label') && !atributo(c, 'aria-labelledby') && !dentroDeLabel.includes(c)) mal(pag, `campo sin etiqueta: ${c.slice(0, 80)}`);
  }

  // ---- textos que no deben salir
  const visible = texto(cuerpo);
  for (const r of PROHIBIDO) { const m = visible.match(r); if (m) mal(pag, `aparece «${m[0]}» en el texto: …${visible.slice(Math.max(0, m.index - 30), m.index + 40)}…`); }

  // ---- pesos
  let total = Buffer.byteLength(bruto); const gordos = [];
  if (total > PESO_MAX.html) ojo(pag, `el HTML pesa ${(total / 1e3).toFixed(0)} KB`);
  for (const f of locales) {
    if (f.endsWith('.html')) continue;
    const b = fs.statSync(path.join(RAIZ, f)).size, ext = path.extname(f).slice(1).toLowerCase();
    const tipo = ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg'].includes(ext) ? 'img' : ext;
    if (['mp4', 'webm'].includes(ext)) continue;   // los vídeos se cargan a demanda
    total += b; if (PESO_MAX[tipo] && b > PESO_MAX[tipo]) gordos.push(`${f} ${(b / 1e3).toFixed(0)} KB`);
  }
  for (const g of gordos) ojo(pag, `archivo pesado: ${g}`);
  pesos.push([pag, total]);
}

// ---- el JavaScript propio tiene que estar bien escrito (un fallo de sintaxis apaga el archivo entero)
for (const carpeta of ['js', 'pruebas', '3d']) {
  if (!fs.existsSync(path.join(RAIZ, carpeta))) continue;
  for (const f of fs.readdirSync(path.join(RAIZ, carpeta)).filter((x) => /\.(m?js|cjs)$/.test(x))) {
    const r = spawnSync(process.execPath, ['--check', path.join(RAIZ, carpeta, f)], { encoding: 'utf8' });
    if (r.status !== 0) mal(`${carpeta}/${f}`, `JavaScript mal escrito: ${(r.stderr || '').split(/\r?\n/).filter((l) => /Error/.test(l))[0] || 'no pasa node --check'}`);
  }
}

// ---- páginas a las que no llega nadie
const enlazadas = new Set(['index.html', '404.html']);
for (const pag of paginas) for (const m of sinComentarios(lee(pag)).matchAll(/href=["']([^"'#?]+\.html)/g)) enlazadas.add(path.posix.normalize(m[1]));
for (const pag of paginas) if (!enlazadas.has(pag)) ojo(pag, 'ninguna otra página enlaza a esta');

// ---- mapa del sitio
const mapa = path.join(RAIZ, 'sitemap.xml');
if (fs.existsSync(mapa)) {
  const x = fs.readFileSync(mapa, 'utf8');
  for (const pag of paginas) {
    if (pag === '404.html' || /noindex/i.test(lee(pag))) continue;
    const nombre = pag === 'index.html' ? '/<' : `/${pag}<`;
    if (!x.includes(nombre)) ojo(pag, 'no está en sitemap.xml');
  }
} else ojo('sitemap.xml', 'no existe');

const ver = TODO ? informe : informe.filter((l) => l.startsWith('✗'));
console.log(ver.join('\n') || 'Sin fallos.');
console.log(`\n${paginas.length} páginas · ${fallos} fallos · ${avisos} avisos${TODO ? '' : ' (--todo los enseña)'}`);
console.log(pesos.map(([p, b]) => `${p.replace('.html', '')} ${(b / 1e3).toFixed(0)} KB`).join(' · '));
process.exit(fallos ? 1 : 0);
