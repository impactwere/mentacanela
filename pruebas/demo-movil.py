"""Demo de MentaCanela con el móvil: pides desde el móvil escaneando el QR de una mesa y el pedido sale en el panel del PC.

  python pruebas/demo-movil.py [puerto] [--sin-navegador]     (por defecto el 8795; abre el panel en el navegador)
  o doble clic en DEMO-CON-EL-MOVIL.cmd

Sirve en la red de casa la carta (/) y el panel (/panel/, del repositorio de al lado ../WEB_mentacanela-panel) y les da un
canal propio, /api/eventos, para que se pasen pedidos, avisos, estados y cambios de carta. Todo vive en la memoria de este
programa: nada sale a internet, nada se guarda en disco y al cerrarlo se borra. Es solo para probar: datos inventados.

Windows puede preguntar si deja a Python recibir conexiones: di que sí en «Redes privadas» (la de casa), no en públicas.
El móvil tiene que estar en la misma wifi que el ordenador.
"""
import functools, http.server, json, pathlib, re, socket, sys, threading, time, webbrowser

WEB = pathlib.Path(__file__).resolve().parent.parent
PANEL = WEB.parent / 'WEB_mentacanela-panel'
TIPOS = {'pedido', 'estado', 'aviso', 'aviso-ok', 'carta'}
MAX_EVENTOS = 2000
eventos, base, cerrojo = [], 0, threading.Lock()  # base = cuántos eventos viejos se han tirado (los índices no se mueven)
envios = {}  # ip -> [tiempos] para frenar a quien mande demasiado


def ip_de_casa():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))  # no envía nada: solo pregunta qué interfaz se usaría
        return s.getsockname()[0]
    except OSError:
        return '127.0.0.1'
    finally:
        s.close()


class Demo(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    origen = ''

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def log_message(self, *a):
        pass

    def responde(self, codigo, cuerpo, tipo='application/json; charset=utf-8'):
        datos = cuerpo if isinstance(cuerpo, bytes) else cuerpo.encode('utf-8')
        self.send_response(codigo)
        self.send_header('Content-Type', tipo)
        self.send_header('Content-Length', str(len(datos)))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(datos)

    def translate_path(self, path):
        ruta = path.split('?', 1)[0].split('#', 1)[0]
        if ruta == '/panel' or ruta.startswith('/panel/'):
            self.directory = str(PANEL)
            path = ruta[len('/panel'):] or '/'
        else:
            self.directory = str(WEB)
        return super().translate_path(path)

    def do_GET(self):
        ruta = self.path.split('?', 1)[0]
        if ruta == '/panel':
            self.send_response(301); self.send_header('Location', '/panel/'); self.send_header('Content-Length', '0'); self.end_headers(); return
        if ruta in ('/conexion.js', '/panel/conexion.js'):
            cfg = {'modo': 'red', 'canal': 'mentacanela-demo-movil', 'api': '/api/eventos', 'supabase': {'url': '', 'clave': ''},
                   'web': self.origen + '/', 'panel': self.origen + '/panel/'}
            return self.responde(200, '// Demo con el móvil (pruebas/demo-movil.py): solo red de casa, en memoria.\nwindow.MC_CONEXION = '
                                 + json.dumps(cfg, ensure_ascii=False) + ';\n', 'text/javascript; charset=utf-8')
        if ruta == '/api/eventos':
            m = re.search(r'[?&]desde=(\d+)', self.path)
            desde = int(m.group(1)) if m else 0
            with cerrojo:
                n = base + len(eventos)
                reinicio = desde > n  # el servidor se ha reiniciado: que empiecen de cero
                if reinicio:
                    desde = 0
                trozo = eventos[max(0, desde - base):]
            return self.responde(200, json.dumps({'n': n, 'ev': trozo, 'reinicio': reinicio}, ensure_ascii=False))
        # las páginas: sin «upgrade-insecure-requests», que en http://192.168… haría que el móvil lo pidiera todo por https
        fichero = pathlib.Path(self.translate_path(self.path))
        if fichero.is_dir():
            fichero = fichero / 'index.html'
        if fichero.suffix == '.html' and fichero.is_file():
            html = fichero.read_text(encoding='utf-8').replace('; upgrade-insecure-requests', '').replace('upgrade-insecure-requests', '')
            return self.responde(200, html, 'text/html; charset=utf-8')
        if not fichero.exists():
            pagina = WEB / '404.html'
            return self.responde(404, pagina.read_bytes() if pagina.exists() else b'No existe', 'text/html; charset=utf-8')
        return super().do_GET()

    def do_POST(self):
        global base
        if self.path.split('?', 1)[0] != '/api/eventos':
            return self.responde(404, '{"error":"no existe"}')
        ip, ahora = self.client_address[0], time.time()
        recientes = [t for t in envios.get(ip, []) if ahora - t < 60]
        if len(recientes) >= 60:
            return self.responde(429, '{"error":"demasiados envíos: espera un minuto"}')
        envios[ip] = recientes + [ahora]
        largo = int(self.headers.get('Content-Length') or 0)
        if largo <= 0 or largo > 400_000:
            return self.responde(413, '{"error":"tamaño no válido"}')
        try:
            ev = json.loads(self.rfile.read(largo).decode('utf-8'))
        except (ValueError, UnicodeDecodeError):
            return self.responde(400, '{"error":"no es JSON"}')
        if not isinstance(ev, dict) or ev.get('t') not in TIPOS or (ev['t'] != 'carta' and largo > 40_000):
            return self.responde(400, '{"error":"evento no válido"}')
        ev['ts'] = ev.get('ts') if isinstance(ev.get('ts'), (int, float)) and abs(ev['ts'] / 1000 - ahora) < 600 else int(ahora * 1000)
        with cerrojo:
            eventos.append(ev)
            if len(eventos) > MAX_EVENTOS:
                tira = len(eventos) - MAX_EVENTOS
                del eventos[:tira]
                base += tira
        return self.responde(200, '{"ok":true}')


class Servidor(http.server.ThreadingHTTPServer):
    request_queue_size = 256
    daemon_threads = True


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    if not (PANEL / 'index.html').exists():
        sys.exit(f'No encuentro el panel en {PANEL}')
    numeros = [a for a in sys.argv[1:] if a.isdigit()]
    puerto = int(numeros[0]) if numeros else 8795
    ip = ip_de_casa()
    Demo.origen = f'http://{ip}:{puerto}'
    print(f'Demo con el móvil de MentaCanela\n'
          f'  Panel (ábrelo en este ordenador): {Demo.origen}/panel/   → pestaña «Probar con el móvil»\n'
          f'  Carta:                             {Demo.origen}/\n'
          f'  El móvil, en la misma wifi. Ctrl+C para parar (se borra todo).', flush=True)
    if '--sin-navegador' not in sys.argv:
        threading.Timer(1.0, lambda: webbrowser.open(f'{Demo.origen}/panel/')).start()
    Servidor(('0.0.0.0', puerto), functools.partial(Demo, directory=str(WEB))).serve_forever()
