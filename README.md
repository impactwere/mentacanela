# MentaCanela · carta con pedidos en mesa (propuesta de ImpactWere)

Web de MentaCanela Café Bar (Calle San Roque 8, Guadalajara): la carta completa con fotos, pedidos desde la mesa con el QR,
pago en efectivo o con el móvil, seguimiento del pedido, botones de «llamar al camarero» y «pedir la cuenta», y un asistente
que contesta sobre la carta y añade cosas al pedido.

- Web: https://impactwere.github.io/mentacanela/ (con mesa: `?mesa=4`)
- Panel del local: https://impactwere.github.io/mentacanela-panel/ (repositorio `impactwere/mentacanela-panel`)

Es una **demostración**: la franja de arriba lo dice, la página lleva `noindex` y el pago con el móvil es simulado.

## Cómo funciona

1. Cada mesa tiene un QR (se imprimen desde el panel) que abre `…/mentacanela/?mesa=N`.
2. El cliente añade productos (con sus opciones: pan, bebida, marca de ginebra, ingredientes…), elige cómo paga y envía.
3. El pedido llega al panel al momento con la mesa, lo pedido, las notas y el total **recalculado con la carta**.
4. El panel lo pasa a «Preparando» y «Servido», y el cliente lo ve en su móvil. El cobro en efectivo se marca en el panel.

`conexion.js` decide por dónde viajan los datos (lo lee `enlace.js`):

| modo | para qué | cómo |
|---|---|---|
| `demo` (el publicado) | enseñar al cliente | canal público de ntfy.sh: funciona entre aparatos sin cuentas, los mensajes se borran a las 12 h. **No meter datos reales.** |
| `local` | pruebas | todo en el mismo navegador (BroadcastChannel + localStorage) |
| `supabase` | producción | la web crea pedidos con `crear_pedido` (el servidor recalcula precios), el panel entra con contraseña + código de 6 cifras. Ver `PANEL.md` del panel. |

## Archivos

- `ficha.json`: **los datos del negocio** (carta con 84 productos en 9 partes, opciones, horario, mesas, pagos, enlaces).
- `python construir.py`: regenera `ficha.js` y la carta estática de `index.html` (se ve y se indexa sin JavaScript). Con
  `--panel` copia además `nucleo.js`, `enlace.js`, `plantillas.js`, `ficha.js` y el logo al panel, y genera
  `supabase/carta-inicial.sql`.
- `nucleo.js`: precios, opciones, validación de pedidos, horario (dos tramos, cierre a medianoche) y aplicar los cambios del panel.
  Lo usan la web, el panel y las pruebas. **No hay otro cálculo de precios en el navegador.**
- `plantillas.js` (HTML de la carta, el mismo en `construir.py` y en vivo), `web.js` (página), `asistente.js` (chat sin IA externa),
  `estilos.css`.
- Fotos: generadas con GPT para la propuesta (la web lo dice). Encargos y originales en
  `Proyectos/MentaCanela/Imágenes/gpt/`; `bash ../Imágenes/gpt/convertir.sh` las pasa a webp.

## Pruebas

```
python pruebas/servidor.py . 8795
node pruebas/nucleo.test.mjs                                           # 42 comprobaciones de precios, horario y validación
CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node pruebas/pedido.mjs http://127.0.0.1:8795   # recorrido completo (35)
CHROME=… node pruebas/barrido.mjs http://127.0.0.1:8795 --anchos 320,390,768,1366
node pruebas/revisar.mjs .
```
Las del panel junto con esta web están en el repositorio del panel (`pruebas/panel.mjs`, `pruebas/supabase.mjs`).

## Reglas de la Memoria general que aplica

Precios y total recalculados por quien recibe (P21) · nada sale como «pagado» sin cobro real (P19) · ante una reacción alérgica,
112 primero (P01) · nunca asegura «sin gluten» ni «sin trazas»: remite a la carta de alérgenos del local (P02, C0562, C0879) ·
no se inventa terraza, wifi, reservas ni tés del día (P03) · alcohol con aviso de +18 · desayunos solo hasta las 12:30 ·
texto del visitante siempre como texto (W0006) · opiniones solo como enlace a Google (W0030) · «no es la web oficial» (C0439).

## Por confirmar con el dueño

- **Precios y carta**: sacados de su carta publicada en guadamenu.com (imágenes). Que la revisen entera.
- **Horario**: las fuentes públicas no coinciden (lunes cerrado; mañanas 9:30–13:00; tardes según el día; domingo solo de una
  fuente). La web avisa de que es orientativo (`horarioConfirmado: false`).
- **Teléfono**: Facebook y Repsol dicen 949 87 33 04; Google, 949 41 13 57. La web usa el primero.
- **Número de mesas** (puesto 12) y si quieren QR también en la barra.
- Qué bebida entra en el desayuno con tarta, variedades de té, qué es vegano.
- **Pago con el móvil**: para cobrar de verdad hace falta su TPV virtual (Redsys, como en AJ7) y un servidor; hasta entonces en
  producción solo efectivo (la base de datos rechaza «móvil»).
- **Epos Now** (su TPV): se puede mandar cada pedido a su TPV con la API de Epos Now (crear transacción). Necesita que creen un
  «API Device» en Back Office → Web Integrations y nos pasen la clave. Mientras, el panel funciona en cualquier navegador,
  también en la pantalla del propio TPV.
- Fotos reales del local y de sus tartas para sustituir las generadas.
