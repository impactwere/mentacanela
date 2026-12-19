"""Construye la web de MentaCanela a partir de ficha.json.
   python construir.py            → escribe ficha.js y estampa en index.html la carta, el horario, los datos y el JSON-LD
                                    (con las mismas plantillas que usa la web en vivo: plantillas.js, ejecutado con node)
   python construir.py --panel    → además copia nucleo.js, enlace.js, plantillas.js y ficha.js al repositorio del panel
Una foto que no existe en img/fotos/ se quita del plato (la web no enseña imágenes rotas).
"""
import json, pathlib, re, subprocess, sys, shutil

sys.stdout.reconfigure(encoding='utf-8')

AQUI = pathlib.Path(__file__).resolve().parent
PANEL = AQUI.parent / 'WEB_mentacanela-panel'


def ficha_efectiva():
    F = json.loads((AQUI / 'ficha.json').read_text(encoding='utf-8'))
    faltan = []
    for s in F['secciones']:
        for p in s['platos']:
            if p.get('foto') and not (AQUI / 'img' / 'fotos' / f"{p['foto']}.webp").exists():
                faltan.append(p['foto']); p.pop('foto')
    if faltan:
        print('Aviso: sin foto todavía (se enseñan sin imagen):', ', '.join(sorted(set(faltan))))
    return F


def render(F):
    js = r"""
const MC = require('./nucleo.js'); const P = require('./plantillas.js');
let d = ''; process.stdin.on('data', (c) => d += c).on('end', () => { const F = JSON.parse(d);
  process.stdout.write(JSON.stringify({ carta: P.cartaHTML(F), saltos: P.saltosHTML(F), destacados: P.destacadosHTML(F), horario: P.horarioHTML(F), leyenda: P.leyendaAlergenosHTML(), resenas: P.resenasHTML(F) })); });
"""
    r = subprocess.run(['node', '-e', js], input=json.dumps(F), capture_output=True, text=True, encoding='utf-8', cwd=AQUI)
    if r.returncode:
        sys.exit(r.stderr)
    return json.loads(r.stdout)


def esc(s):
    return str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def jsonld(F):
    dias = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    horas = []
    for i, h in enumerate(F['horario']):
        for a, c in h['tramos']:
            horas.append({'@type': 'OpeningHoursSpecification', 'dayOfWeek': dias[i], 'opens': a, 'closes': '23:59' if c == '00:00' else c})
    d = {
        '@context': 'https://schema.org', '@type': 'CafeOrCoffeeShop', 'name': F['nombre'], 'slogan': F['lema'],
        'telephone': '+34 ' + F['telefono'], 'servesCuisine': ['Café', 'Té', 'Desayunos', 'Repostería casera'],
        'address': {'@type': 'PostalAddress', 'streetAddress': F['direccion'], 'postalCode': '19002', 'addressLocality': 'Guadalajara', 'addressCountry': 'ES'},
        'geo': {'@type': 'GeoCoordinates', 'latitude': F['coords'][0], 'longitude': F['coords'][1]},
        'sameAs': [F['facebook']], 'openingHoursSpecification': horas, 'hasMenu': 'https://impactwere.com/mentacanela/#carta',
    }
    return '<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False) + '</script>'


def estampa(html, marca, contenido):
    patron = re.compile(r'<!--%s-->.*?<!--/%s-->' % (marca, marca), re.S)
    nuevo = f'<!--{marca}-->{contenido}<!--/{marca}-->'
    if patron.search(html):
        return patron.sub(lambda _: nuevo, html)
    assert f'<!--{marca}-->' in html, f'falta la marca {marca} en index.html'
    return html.replace(f'<!--{marca}-->', nuevo)


def main():
    F = ficha_efectiva()
    (AQUI / 'ficha.js').write_text('/* Generado por construir.py desde ficha.json: no editar a mano. */\nwindow.FICHA = ' + json.dumps(F, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
    R = render(F)
    logo = (AQUI / 'img' / 'logo.svg').read_text(encoding='utf-8').replace('<svg ', '<svg class="logo" ', 1)
    html = (AQUI / 'index.html').read_text(encoding='utf-8')
    for marca, cont in [('LOGO', logo), ('JSONLD', ''), ('SALTOS', R['saltos']), ('CARTA', R['carta']), 
                        ('HORARIO', R['horario']), ('LEYENDA', R['leyenda']), ('RESENAS', R['resenas']), ('ALERGENOS', esc(F['alergenosTexto'])), ('DIRECCION', esc(f"{F['direccion']} · {F['ciudad']}")), ('TELEFONO', esc(F['telefono']))]:
        html = estampa(html, marca, cont)
    # enlaces con su destino ya en el HTML (funcionan sin JavaScript)
    import html as H
    F['ruta'] = 'https://www.google.com/maps/dir/?api=1&destination=' + f"{F['coords'][0]},{F['coords'][1]}"
    for i, k in [('dMapa', 'mapa'), ('dFace', 'facebook'), ('dOpi', 'opiniones'), ('dOpi2', 'opiniones'), ('dOpi3', 'opiniones'), ('dFace2', 'facebook'), ('mapaVer', 'mapa'), ('mapaIr', 'ruta'), ('faceIr', 'facebook')]:
        html = re.sub(rf'id="{i}" href="[^"]*"', f'id="{i}" href="{H.escape(F[k])}"', html)
    (AQUI / 'index.html').write_text(html, encoding='utf-8', newline='\n')  # LF: si no, en Windows git ve todo el archivo cambiado
    n = sum(len(s['platos']) for s in F['secciones'])
    print(f'ok: {n} productos, {len(F["secciones"])} partes, {sum(1 for s in F["secciones"] for p in s["platos"] if p.get("foto"))} con foto')
    if '--panel' in sys.argv and PANEL.exists():
        for f in ['nucleo.js', 'enlace.js', 'plantillas.js', 'ficha.js']:
            shutil.copy2(AQUI / f, PANEL / f)
        (PANEL / 'img').mkdir(exist_ok=True)
        for f in ['logo.svg', 'favicon.svg']:
            shutil.copy2(AQUI / 'img' / f, PANEL / 'img' / f)
        # iconos de alérgenos y fotos de los productos, para la ficha de edición del panel
        for d in ['iconos', 'fotos']:
            (PANEL / 'img' / d).mkdir(exist_ok=True)
            for f in (AQUI / 'img' / d).glob('*.webp'):
                if d == 'iconos' and not f.name.startswith('al-'): continue
                destino = PANEL / 'img' / d / f.name
                if not destino.exists() or destino.stat().st_mtime < f.stat().st_mtime: shutil.copy2(f, destino)
        # carta inicial para Supabase (la web la lee de ahí y crear_pedido calcula los precios con ella)
        datos = json.dumps(F, ensure_ascii=False, separators=(',', ':'))
        assert '$carta$' not in datos
        (PANEL / 'supabase').mkdir(exist_ok=True)
        (PANEL / 'supabase' / 'carta-inicial.sql').write_text(
            '-- Generado por `python construir.py --panel` desde ficha.json. Carga la carta la primera vez (si ya hay una, no la toca).\n'
            "insert into public.carta (id, parche, datos) values (1, '{}'::jsonb, $carta$" + datos + '$carta$::jsonb) on conflict (id) do nothing;\n', encoding='utf-8')
        print('copiado al panel:', PANEL)


if __name__ == '__main__':
    main()
