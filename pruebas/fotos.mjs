// Ejecuta node pruebas/fotos.mjs tras generar la web. No necesita red ni navegador.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const panel = resolve(raiz, '../WEB_mentacanela-panel');
const lee = ruta => readFileSync(resolve(raiz, ruta));
const ficha = JSON.parse(lee('ficha.json'));
const js = lee('ficha.js').toString();
const publicada = JSON.parse(js.split('window.FICHA = ')[1].trim().replace(/;$/, ''));
assert.deepEqual(publicada, ficha, 'Regenera ficha.js y comprueba que no falta ninguna foto');
const conPanel = existsSync(resolve(panel, 'ficha.js'));
if (conPanel) assert.equal(lee(resolve(panel, 'ficha.js')).toString(), js, 'Ejecuta python construir.py --panel');

const html = lee('index.html').toString().split('<!--CARTA-->')[1].split('<!--/CARTA-->')[0];
const tarjetas = new Map([...html.matchAll(/<article\b[^>]*\bid="p-([^"]+)"[^>]*>[\s\S]*?<\/article>/g)]
  .map(([fragmento, id]) => [id, fragmento]));
const fotos = new Map();
let visibles = 0;
for (const { platos } of ficha.secciones) {
  for (const { id, nombre, foto, oculto } of platos) {
    if (oculto) continue;
    visibles++;
    assert.match(foto || '', /^[a-z0-9-]+$/, 'Falta la foto de ' + nombre);
    const ruta = 'img/fotos/' + foto + '.webp';
    const datos = lee(ruta);
    assert.ok(datos.length < 300000 && datos.toString('ascii', 8, 12) === 'WEBP', ruta);
    const huella = createHash('sha256').update(datos).digest('hex');
    assert.ok(!fotos.has(huella), nombre + ' repite la foto de ' + fotos.get(huella));
    fotos.set(huella, nombre);
    if (conPanel) assert.ok(lee(resolve(panel, ruta)).equals(datos), 'Foto distinta en el panel para ' + nombre);
    const tarjeta = tarjetas.get(id) || '';
    for (const texto of ['src="' + ruta + '"', 'data-abre="' + id + '"', 'data-anade="' + id + '"', 'loading="lazy"']) {
      assert.ok(tarjeta.includes(texto), nombre + ' necesita una tarjeta con ' + texto);
    }
  }
}
assert.equal(tarjetas.size, visibles);
console.log(visibles + ' productos, ' + fotos.size + ' fotos distintas y ' + tarjetas.size + ' tarjetas correctas.');
if (conPanel) console.log('La carta y todas las fotos del panel coinciden con la web.');
