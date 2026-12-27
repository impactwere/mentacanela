// Pruebas del núcleo (precios, validación de pedidos, horario, desayunos y cambios del panel). node pruebas/nucleo.test.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const MC = require('../nucleo.js');
const F = JSON.parse(fs.readFileSync(new URL('../ficha.json', import.meta.url), 'utf8'));
let ok = 0, mal = 0;
const es = (desc, a, b) => { const bien = JSON.stringify(a) === JSON.stringify(b); bien ? ok++ : mal++; if (!bien) console.log(`✗ ${desc}\n   sale: ${JSON.stringify(a)}\n   debe: ${JSON.stringify(b)}`); };
// relojes: 2026-12-16 es miércoles
const MIE_10 = '2026-12-16T09:00:00Z', MIE_1240 = '2026-12-16T11:40:00Z', MIE_1430 = '2026-12-16T13:30:00Z', LUN_11 = '2026-12-14T10:00:00Z', SAB_2330 = '2026-12-19T22:30:00Z', DOM_0010 = '2026-12-20T00:10:00Z', DOM_0030 = '2026-12-19T23:30:00Z';
const t = (iso) => { MC.fijaReloj(iso); return MC.ahora(); };

es('euros con espacio fijo', MC.euros(2.7), '2,70 €');
es('miércoles 10:00 abierto hasta 13:00', MC.estado(F, t(MIE_10)), { abierto: true, dia: 2, hasta: '13:00' });
es('miércoles 14:30 cerrado, abre a las 16:00', MC.estado(F, t(MIE_1430)).abre, 'hoy a las 16:00');
es('lunes cerrado todo el día, abre mañana', MC.estado(F, t(LUN_11)).abre, 'mañana a las 09:30');
es('sábado 23:30 abierto hasta medianoche', MC.estado(F, t(SAB_2330)), { abierto: true, dia: 5, hasta: '00:00' });
es('domingo 00:30 (madrid) cerrado', MC.estado(F, t(DOM_0030)).abierto, false);
es('domingo 01:10 cerrado, abre a las 10:00', MC.estado(F, t(DOM_0010)).abre, 'hoy a las 10:00');

const lin = (id, sel = {}, cant = 1) => ({ id, cant, sel });
t(MIE_10);
es('café sin elegir tipo → error', MC.validaLinea(F, lin('cafe')).ok, false);
es('café con leche 1,60', MC.validaLinea(F, lin('cafe', { 'tipo-cafe': ['con-leche'] })).linea.importe, 1.6);
es('desayuno tostada con avena 3,00', MC.validaLinea(F, lin('d-tostada-tomate', { 'bebida-desayuno': ['cafe-leche'], pan: ['integral'], 'avena-desayuno': ['avena'] })).linea.importe, 3);
es('tostada desayuno sin pan → error', MC.validaLinea(F, lin('d-tostada-tomate', { 'bebida-desayuno': ['cafe-leche'] })).ok, false);
es('desayuno a las 12:40 → fuera de hora', MC.validaLinea(F, lin('d-zumo'), t(MIE_1240)).ok, false);
t(MIE_10);
es('gofre con 1 ingrediente → error', MC.validaLinea(F, lin('gofre', { 'ingredientes-2': ['nata'] })).ok, false);
es('gofre con 3 ingredientes → error', MC.validaLinea(F, lin('gofre', { 'ingredientes-2': ['nata', 'sirope', 'nutella'] })).ok, false);
es('gofre 2 ingr + helado ×2 = 11,00', MC.validaLinea(F, lin('gofre', { 'ingredientes-2': ['nata', 'nutella'], 'helado-extra': ['helado'] }, 2)).linea.importe, 11);
es('ingrediente repetido no cuenta doble', MC.validaLinea(F, lin('gofre', { 'ingredientes-2': ['nata', 'nata'] })).ok, false);
es('sorbete con vodka 4,50', MC.validaLinea(F, lin('sorbete', { 'sabor-sorbete': ['limon'], vodka: ['con'] })).linea.importe, 4.5);
es('Habana 7 = 8,00 (como la carta)', MC.validaLinea(F, lin('ron', { ron: ['habana-7'] })).linea.importe, 8);
es('Brockmans = 9,00', MC.validaLinea(F, lin('ginebra', { ginebra: ['brockmans'] })).linea.importe, 9);
es('Ballantine\'s = 5,50', MC.validaLinea(F, lin('whisky', { whisky: ['ballantines'] })).linea.importe, 5.5);
es('opción inventada se ignora', MC.validaLinea(F, lin('cafe', { 'tipo-cafe': ['gratis'] })).ok, false);
es('cantidad 0 → error', MC.validaLinea(F, lin('agua', {}, 0)).ok, false);
es('cantidad 25 → error', MC.validaLinea(F, lin('agua', {}, 25)).ok, false);
es('producto inexistente → error', MC.validaLinea(F, lin('caviar')).ok, false);
es('precio que manda el navegador se ignora', MC.validaLinea(F, { id: 'agua', cant: 1, unidad: 0.01, importe: 0.01 }).linea.importe, 1.5);
es('desde: ron 5,00', MC.desde(F, MC.plato(F, 'ron')), 5);

const ped = MC.validaPedido(F, { mesa: 4, pago: 'efectivo', lineas: [lin('agua', {}, 2), lin('red-velvet')] });
es('pedido mesa 4: total 8,00', ped.pedido.total, 8);
es('pedido sin mesa → error', MC.validaPedido(F, { pago: 'efectivo', lineas: [lin('agua')] }).ok, false);
es('mesa 99 no existe → error', MC.validaPedido(F, { mesa: 99, pago: 'efectivo', lineas: [lin('agua')] }).ok, false);
es('barra vale', MC.validaPedido(F, { mesa: 'barra', pago: 'efectivo', lineas: [lin('agua')] }).ok, true);
es('pago raro → error', MC.validaPedido(F, { mesa: 1, pago: 'bitcoin', lineas: [lin('agua')] }).ok, false);
es('alcohol marcado', MC.validaPedido(F, { mesa: 1, pago: 'efectivo', lineas: [lin('copa-mahou')] }).pedido.alcohol, true);
es('nota con <script> se guarda como texto recortado', MC.validaPedido(F, { mesa: 1, pago: 'efectivo', nota: '<img src=x onerror=alert(1)>', lineas: [lin('agua')] }).pedido.nota, '<img src=x onerror=alert(1)>');

// lo que se escapaba: sorbete con vodka, desayunos de madrugada, datos rotos en el móvil y emojis partidos
const sorbete = (v) => MC.validaLinea(F, lin('sorbete', { 'sabor-sorbete': ['limon'], vodka: [v] })).linea.alcohol;
es('el sorbete con vodka lleva alcohol', sorbete('con'), true);
es('y sin vodka, no', sorbete('sin'), false);
const noche = JSON.parse(JSON.stringify(F)); noche.horario[5].tramos = [['17:00', '02:00']];
es('a las 00:30, abierto desde ayer, no hay desayunos', [MC.estado(noche, { dia: 6, min: 30 }).abierto, MC.validaLinea(noche, lin('d-zumo'), { dia: 6, min: 30 }).ok], [true, false]);
es('a las 10:00 sí', MC.validaLinea(noche, lin('d-zumo'), { dia: 6, min: 600 }).ok, true);
for (const s of ['solo', 5, true, { a: 1 }, [null], null]) es(`opciones rotas (${JSON.stringify(s)}): se rechaza sin romper nada`, [MC.validaLinea(F, lin('cafe', { 'tipo-cafe': s })).ok, MC.precioUnidad(F, MC.plato(F, 'cafe'), { 'tipo-cafe': s }), MC.eleccionTxt(F, MC.plato(F, 'cafe'), { 'tipo-cafe': s })], [false, MC.plato(F, 'cafe').precio, '']);
es('una nota cortada en mitad de un emoji no lo deja partido', MC.validaPedido(F, { mesa: 1, pago: 'efectivo', nota: `${'x'.repeat(199)}😀`, lineas: [{ ...lin('agua'), nota: `${'x'.repeat(139)}😀` }] }).pedido.lineas[0].nota.length, 139);
es('un emoji entero se queda', MC.validaLinea(F, { ...lin('agua'), nota: 'con hielo 😀' }).linea.nota, 'con hielo 😀');
es('un precio que redondea a cero no vale', MC.plato(MC.aplicaParche(F, { platos: { agua: { precio: 0.001 } } }), 'agua').precio, 1.5);

// cambios del panel
const C = MC.aplicaParche(F, { platos: { 'red-velvet': { agotado: true, precio: 5.5 }, agua: { oculto: true } }, nuevos: [{ sec: 'dulces', plato: { id: 'n-tarta-limon', nombre: 'Tarta de limón', precio: 5 } }], mesas: 8 });
es('parche: precio nuevo', MC.plato(C, 'red-velvet').precio, 5.5);
es('parche: agotado no se puede pedir', MC.validaLinea(C, lin('red-velvet')).ok, false);
es('parche: oculto no se puede pedir', MC.validaLinea(C, lin('agua')).ok, false);
es('parche: plato nuevo se puede pedir', MC.validaLinea(C, lin('n-tarta-limon')).linea.importe, 5);
es('parche: 8 mesas', C.mesas, 8);
es('parche roto (precio 0) se descarta entero', MC.plato(MC.aplicaParche(F, { platos: { agua: { precio: 0 } } }), 'agua').precio, 1.5);
es('parche con id raro en nuevos se ignora', MC.plato(MC.aplicaParche(F, { nuevos: [{ sec: 'dulces', plato: { id: '<x>', nombre: 'X', precio: 2 } }] }), '<x>'), null);
es('alérgenos del panel: se guardan limpios', MC.plato(MC.aplicaParche(F, { platos: { gofre: { alergenos: ['gluten', 'huevos', 'gluten', '<img onerror=x>', 7] } } }), 'gofre').alergenos, ['gluten', 'huevos']);
es('alérgenos que no son lista se quedan vacíos', MC.plato(MC.aplicaParche(F, { platos: { gofre: { alergenos: 'gluten' } } }), 'gofre').alergenos, []);
es('parche no cambia la ficha original', MC.plato(F, 'red-velvet').precio, 5);
// foto según lo elegido: gana la variante con más condiciones cumplidas
const pv = { foto: 'base', variantes: [{ si: { pan: 'integral' }, foto: 'int' }, { si: { base: 'salmorejo' }, foto: 'sal' }, { si: { base: 'salmorejo', pan: 'integral' }, foto: 'sal-int' }] };
es('foto: sin elegir, la de siempre', MC.fotoSel(pv, {}), 'base');
es('foto: pan integral', MC.fotoSel(pv, { pan: ['integral'] }), 'int');
es('foto: salmorejo + integral, la más concreta', MC.fotoSel(pv, { pan: ['integral'], base: ['salmorejo'] }), 'sal-int');
es('foto: producto sin variantes', MC.fotoSel({ foto: 'x' }, { pan: ['integral'] }), 'x');
es('foto: todas las variantes de la ficha existen', (() => { const falta = []; for (const s of F.secciones) for (const q of s.platos) for (const v of q.variantes || []) if (!fs.existsSync(new URL(`../img/fotos/${v.foto}.webp`, import.meta.url))) falta.push(v.foto); return falta; })(), []);
es('foto: cada condición apunta a una opción que existe', (() => { const mal = []; for (const s of F.secciones) for (const q of s.platos) for (const v of q.variantes || []) for (const [g, it] of Object.entries(v.si || {})) if (!(q.grupos || []).includes(g) || !F.grupos[g]?.items.some((i) => i.id === it)) mal.push(`${q.id}:${g}=${it}`); return mal; })(), []);
es('código de 5 letras', /^[A-Z2-9]{5}$/.test(MC.codigo()), true);

console.log(`${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
