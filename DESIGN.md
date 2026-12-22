# MentaCanela · sistema de diseño

**Idea:** la bandeja. En un café no se «añade al carrito»: se llena una bandeja y te la traen. El pedido gira alrededor de ese objeto:
se va llenando en la barra de abajo mientras eliges, se ve entera en «Mi pedido» y, al enviar, llega a tu mesa con el número puesto y sale el
tique. La portada es la mesa del café (tetera con menta y tartas) con su animación corta, elegida por el CEO frente a la bandeja en portada.

## Piezas
| Papel | Valor |
|---|---|
| Fondo / fondo de la carta / papel | `--crema #FBF7F0` · `--crema2` · `#FFF` |
| Marca y única acción principal | `--menta #17773F` (texto: `--menta-osc #11592F`) |
| Tinta y barra de demo | `--cacao #2B1F17` · texto suave `--suave #6B5D53` |
| Acento (avisos «Casera», «Hasta las…») | `--canela #93531F` |
| Letras | Fraunces (títulos, cursiva solo en «Time for you.») y DM Sans, en `fuentes-web/` |
| Curva | `cubic-bezier(.2,.7,.2,1)`; entradas 0,35–0,7 s, salidas 0,24 s |

## Reglas
- La bandeja enseña **productos reales de la carta**, nunca adorno: lo que se ve es lo que se pide.
- La portada es una foto con un vídeo mudo de 4 s en bucle encima; la foto es su primer fotograma, así que no hay salto. Se para fuera de la
  pantalla y no se descarga con ahorro de datos ni con «reducir movimiento». No cambiarla sin preguntar.
- Movimiento con motivo: el producto cae donde se apoya, vuela a la bandeja cuando se añade y la bandeja viaja cuando se envía. El vapor
  dura unos segundos. Lo único en bucle es la portada. «Reducir movimiento» lo deja todo quieto y en su sitio.
- Una acción verde por pantalla. Los pasos de «Pide sin levantarte» son una línea, no tres tarjetas.
- No: carruseles automáticos, textos con forma de reseña que no lo son, galerías que repiten la carta.

## Referencias
De la galería del equipo: `oura` (fondo crema, un solo objeto con luz de estudio y un titular grande), `apple-airpods` (foto-escena con el
texto a la izquierda) y `le-labo` (madera y luz de un sitio que parece real). Del mundo del local: la bandeja, el cartel de metacrilato de la
mesa y el tique de barra.
