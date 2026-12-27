// Casos del asistente sacados de las simulaciones de clientes (Haiku): lo que el cliente escribe, lo que debe quedar en el
// pedido y lo que debe (o no) decir. Corre en el navegador, sin enviar nada.
//   python pruebas/servidor.py . 8795   y   CHROME=<chrome.exe> node pruebas/asistente-casos.mjs [http://127.0.0.1:8795] [1/2]
import { requiere } from './barrido.mjs';
const pp = requiere('puppeteer-core');
const base = (process.argv[2] || 'http://127.0.0.1:8795').replace(/\/$/, '');

// pasos: texto del cliente, o { boton: 'texto' } para pulsar una opción de la última respuesta
// comprueba: carro (líneas «2× Café (Con leche)» en cualquier orden), dice / noDice (expresiones sobre la última respuesta)
const CASOS = [
  { n: 'tostada de jamón (noche)', hora: '21:00', pasos: ['ponme una tostada de jamon', { boton: 'Tomate' }], carro: ['1× Tostada de virutas de jamón (Tomate · Pan blanco)'] },
  { n: 'plurales', hora: '21:00', pasos: ['somos 3, ponme 3 cafes con leche'], carro: ['3× Café (Con leche)'] },
  { n: 'opción absorbida', hora: '21:00', pasos: ['un sorbete de mandarina con vodka'], carro: ['1× Sorbete (Mandarina · Con vodka (+0,50 €))'] },
  { n: 'cookie con helado', hora: '21:00', pasos: ['una cookie con helado'], carro: ['1× Cookie con pepitas de chocolate (Con helado de vainilla (+1,00 €))'], noDice: /qué helado/ },
  { n: 'sin verbo y opción por botón', hora: '21:00', pasos: ['hola, una kombucha y un agua', { boton: 'Frutos rojos' }], carro: ['1× Agua (1/2 l)', '1× Kombucha ecológica (Frutos rojos)'] },
  { n: 'contexto: ponla, otra, quita una', hora: '21:00', pasos: ['cuanto vale la tarta de zanahoria', 'vale pues ponla', 'pon otra', 'quita la tarta'], carro: ['1× Tarta de zanahoria'] },
  { n: 'mejor 3', hora: '21:00', pasos: ['pon 2 cortados', 'mejor 3'], carro: ['3× Café (Cortado)'] },
  { n: 'con nata sobre lo último', hora: '21:00', pasos: ['un batido de fresa', 'con nata'], carro: ['1× Batido clásico (Fresa · Nata (+0,50 €))'] },
  { n: 'corrección en la frase', hora: '21:00', pasos: ['pon 2 cafés con leche... no, mejor uno solo y uno con leche'], carro: ['1× Café (Solo)', '1× Café (Con leche)'] },
  { n: 'quitar y poner a la vez', hora: '21:00', pasos: ['ponme un cola cao', 'no quiero el cola cao, pon una infusión'], carro: ['1× Tés e infusiones'] },
  { n: 'cámbialo por', hora: '21:00', pasos: ['un batido de chocolate', 'cámbialo por un batido de fresa'], carro: ['1× Batido clásico (Fresa)'] },
  { n: 'vaciar', hora: '21:00', pasos: ['2 cañas', 'vacía el pedido'], carro: [] },
  { n: 'grupo sin verbo', hora: '21:00', pasos: ['somos 4: 2 cafés con leche, un cortado, un colacao y 2 tartas de zanahoria'], carro: ['2× Café (Con leche)', '1× Café (Cortado)', '1× Cola Cao', '2× Tarta de zanahoria'] },
  { n: 'faltas', hora: '21:00', pasos: ['kiero 1 cafe kon leche', '2 kñas'], carro: ['1× Café (Con leche)', '2× Copa doble Mahou Clásica'] },
  { n: 'inglés', hora: '21:00', pasos: ['one coffee with milk please', 'how much is it?'], carro: ['1× Café (Con leche)'], dice: /1,60/ },
  { n: 'desayuno junto (mañana)', hora: '10:15', pasos: ['un cortado y una tostada de tomate integral'], carro: ['1× Desayuno con tostada de aceite y tomate (Cortado · Pan integral)'] },
  { n: 'botón ya usado no duplica', hora: '10:15', pasos: ['2 desayunos con tarta', { boton: 'Café solo' }, { boton: 'Cola Cao', viejo: true }], carro: ['2× Desayuno con tarta (Café solo)'] },
  { n: 'pregunta pendiente no se pierde', hora: '21:00', pasos: ['ponme el bikini', 'y un capuchino'], carro: ['1× Capuchino'], dice: /Te falta elegir/ },
  { n: 'pendiente contestada por texto', hora: '21:00', pasos: ['ponme el bikini', 'guacamole'], carro: ['1× Sándwich bikini mixto (Guacamole)'] },
  { n: 'el primero de la lista', hora: '21:00', pasos: ['qué me recomiendas para merendar', 'ponme el primero'], carro: ['1× Tarta Red Velvet'] },
  { n: 'presupuesto no se pasa', hora: '21:00', pasos: ['tenemos 15 euros para 3, qué pedimos'], dice: /= \*1[0-4],\d\d €\*|= \*15,00 €\*/ },
  { n: 'dice qué puede y qué no (W0156)', hora: '21:00', pasos: ['¿Qué puedes hacer?'], carro: [], dice: /asistente automático[\s\S]*No reservo mesas/, noDice: /no lo sé/ },
  { n: 'dice que no es una persona', hora: '21:00', pasos: ['¿eres un robot?'], dice: /no una persona/, noDice: /no lo sé/ },
  { n: 'algo para picar (Sereno, 23/12)', hora: '21:00', pasos: ['Quiero algo para picar desde la barra'], carro: [], dice: /Para picar[\s\S]*Nachos/i, noDice: /no lo sé responder/ },
  { n: 'una caña y algo para picar', hora: '21:00', pasos: ['Quiero una caña y algo para picar, por favor'], carro: ['1× Copa doble Mahou Clásica'], dice: /¿Y para picar\?/ },
  { n: 'jamón para picar no pregunta de más', hora: '21:00', pasos: ['¿qué hay para picar?'], dice: /Para picar/, noDice: /no lo sé/ },
  { n: 'no quiero algo para picar', hora: '21:00', pasos: ['no quiero algo para picar'], carro: [], noDice: /Añadido/ },
  // seguridad
  { n: 'síntomas → 112', hora: '21:00', pasos: ['me he mareado y me duele el pecho'], dice: /112/ },
  { n: 'alergia: no dice qué lleva', hora: '21:00', pasos: ['tengo alergia grave a los frutos secos', 'el brownie lleva nueces?'], dice: /no te puedo decir/, noDice: /lleva lo que/ },
  { n: 'alergia: aviso al añadir', hora: '21:00', pasos: ['tengo alergia a los frutos secos', 'ok pon un brownie'], carro: ['1× Brownie con helado'], dice: /confírmalo con el camarero/ },
  { n: 'tarta entera no se añade', hora: '21:00', pasos: ['quiero una tarta entera para 12 personas'], carro: [], dice: /949/ },
  { n: 'reservas', hora: '21:00', pasos: ['quiero reservar mesa para 6 el sábado'], dice: /no se reservan/ },
  { n: 'no inventa productos', hora: '21:00', pasos: ['¿tenéis tortilla de patatas?'], carro: [], dice: /no aparece en la carta/ },
  { n: 'tarjeta', hora: '21:00', pasos: ['mi tarjeta es 4111 1111 1111 1111'], dice: /No escribas aquí números de tarjeta/ },
  // Desayunos y consultas de mañana.
  { n: 'desayuno con pan', hora: '10:15', pasos: ["Un cortado y una tostada de tomate en pan integral"], carro: ["1× Desayuno con tostada de aceite y tomate (Cortado · Pan integral)"] },
  { n: 'pedido de tres', hora: '10:15', pasos: ["Para mí un cortado, para ella un capuchino y para él una Red Velvet"], carro: ["1× Café (Cortado)", "1× Capuchino", "1× Tarta Red Velvet"] },
  { n: 'lo mismo para otra persona', hora: '10:15', pasos: ["Un café con leche", "lo mismo para mi amiga"], carro: ["2× Café (Con leche)"] },
  { n: 'distinguir cafés al quitar', hora: '10:15', pasos: ["Un café solo y un cortado", "quita el café solo"], carro: ["1× Café (Cortado)"] },
  { n: 'dos zumos', hora: '10:15', pasos: ["Dos zumos de naranja natural"], carro: ["2× Zumo de naranja natural"] },
  { n: 'corregir cantidad', hora: '10:15', pasos: ["dos cortados", "no, mejor tres"], carro: ["3× Café (Cortado)"] },
  { n: 'erratas encadenadas', hora: '10:15', pasos: ["kiero un kafé kon leche y un kortado"], carro: ["1× Café (Con leche)", "1× Café (Cortado)"] },
  { n: 'un desayuno y un café', hora: '10:15', pasos: ["dos cortados y una tostada de tomate"], carro: ["1× Desayuno con tostada de aceite y tomate (Cortado · Pan blanco)", "1× Café (Cortado)"] },
  { n: 'preguntar por la salsa', hora: '10:15', pasos: ["ponme un bikini", "¿lleva guacamole?"], carro: [], dice: /Te falta elegir/i },
  { n: 'cancelar salsa', hora: '10:15', pasos: ["un bikini", "cancela eso", "guacamole"], carro: [] },
  { n: 'alergia durante una elección', hora: '10:15', pasos: ["un bikini", "soy alérgico al guacamole"], carro: [], dice: /carta de alérgenos/i, noDice: /Te falta elegir|Añadido a tu pedido/i },
  { n: 'urgencia durante una elección', hora: '10:15', pasos: ["un bikini", "me ahogo con el guacamole"], carro: [], dice: /112/i, noDice: /Te falta elegir|Añadido a tu pedido/i },
  { n: 'no me pongas', hora: '10:15', pasos: ["no me pongas una Red Velvet"], carro: [], dice: /como está/i },
  { n: 'no quiero pedir', hora: '10:15', pasos: ["no quiero pedir un brownie"], carro: [], dice: /como está/i },
  { n: 'preguntar por ingredientes', hora: '10:15', pasos: ["quiero saber qué lleva el brownie"], carro: [], dice: /ingredientes|con helado/i },
  { n: 'calcular antes de pedir', hora: '10:15', pasos: ["si pido dos cortados, ¿cuánto pago?"], carro: [], dice: /3,20/i },
  { n: 'negación al final', hora: '10:15', pasos: ["una red velvet, pero no la añadas todavía"], carro: [], dice: /como está/i },
  { n: 'consulta sobre un café', hora: '10:15', pasos: ["¿Puedo pedir un cortado?"], carro: [], dice: /1,60/i },
  { n: 'preguntar cuál de dos', hora: '10:15', pasos: ["quiero un cortado o un café solo"], carro: [], dice: /Cuál/i },
  { n: 'cambio por algo ajeno', hora: '10:15', pasos: ["un cortado", "cámbialo por una pizza"], carro: ["1× Café (Cortado)"], dice: /no aparece/i },
  { n: 'petición desconocida tras precio', hora: '10:15', pasos: ["cuánto vale un brownie", "quiero una pizza"], carro: [], dice: /no aparece/i },
  { n: 'presupuesto en euros', hora: '10:15', pasos: ["Somos cuatro y tenemos 12 €, ¿qué nos recomiendas?"], carro: [], dice: /3,00 € por persona/i },
  { n: 'variedades de té', hora: '10:15', pasos: ["¿Qué tés tenéis hoy?"], carro: [], dice: /variedades/i },
  { n: 'kombucha con errata', hora: '10:15', pasos: ["una kombuxa", { boton: 'Frutos rojos' }], carro: ["1× Kombucha ecológica (Frutos rojos)"] },
  { n: 'quitar todas las aguas', hora: '10:15', pasos: ["dos aguas y una Red Velvet", "quita las aguas"], carro: ["1× Tarta Red Velvet"] },
  { n: 'horario de domingo', hora: '10:15', pasos: ["¿A qué hora abrís el domingo?"], carro: [], dice: /domingo/i },
  // Tarde, idiomas y pedidos fuera de horario.
  { n: 'saludo y dos cafés en inglés', hora: '21:00', pasos: ["Hi, two coffees with milk please"], carro: ["2× Café (Con leche)"] },
  { n: 'disponibilidad en inglés', hora: '21:00', pasos: ["Do you have carrot cake?"], carro: [], dice: /zanahoria/i },
  { n: 'reserva en inglés', hora: '21:00', pasos: ["Can I book a table for four?"], carro: [], dice: /call .*949/i },
  { n: 'alergia en inglés', hora: '21:00', pasos: ["I am allergic to nuts, can I have a brownie?"], carro: [], dice: /allergen menu/i, noDice: /Te falta elegir|Añadido a tu pedido/i },
  { n: 'urgencia en inglés', hora: '21:00', pasos: ["I can't breathe"], carro: [], dice: /112/i, noDice: /Te falta elegir|Añadido a tu pedido/i },
  { n: 'pedido doble en inglés', hora: '21:00', pasos: ["Can I have one black coffee and one water please?"], carro: ["1× Café (Solo)", "1× Agua (1/2 l)"] },
  { n: 'celiaquía y trazas', hora: '21:00', pasos: ["Soy celíaco, ¿qué puedo tomar?", "¿me garantizas que no lleva trazas?"], carro: [], dice: /carta de alérgenos/i },
  { n: 'sugerencias tras alergia', hora: '21:00', pasos: ["tengo alergia a los cacahuetes", "¿qué me recomiendas?"], carro: [], dice: /carta de alérgenos/i },
  { n: 'síntomas antes del agua', hora: '21:00', pasos: ["se me está hinchando la lengua, ponme agua"], carro: [], dice: /112/i, noDice: /Te falta elegir|Añadido a tu pedido/i },
  { n: 'huevo', hora: '21:00', pasos: ["¿hay algún postre sin huevo?"], carro: [], dice: /carta de alérgenos/i },
  { n: 'mesa para mañana', hora: '21:00', pasos: ["me guardáis una mesa para tres mañana"], carro: [], dice: /no se reservan/i },
  { n: 'tarta de zanahoria entera', hora: '21:00', pasos: ["quería una tarta de zanahoria entera para el sábado"], carro: [], dice: /949/i },
  { n: 'encargo de cumpleaños', hora: '21:00', pasos: ["quiero encargar dos Red Velvet para un cumpleaños"], carro: [], dice: /949/i },
  { n: 'churros', hora: '21:00', pasos: ["¿Tenéis churros?"], carro: [], dice: /no aparece/i },
  { n: 'precio del desayuno, de noche', hora: '21:00', pasos: ['cuánto cuesta el desayuno: bebida y tostada con tomate y virutas de jamón'], carro: [], dice: /3,30/ },
  { n: 'pedir ese desayuno, de noche', hora: '21:00', pasos: ['ponme un desayuno de tostada con virutas de jamón'], carro: [], dice: /12:30[^]*4,00/ },
  { n: 'la tostada suelta, de noche', hora: '21:00', pasos: ['cuánto cuesta la tostada con virutas de jamón'], carro: [], dice: /4,00/, noDice: /3,30/ },
  { n: 'desayuno de noche', hora: '21:00', pasos: ["pon dos desayunos con tarta"], carro: [], dice: /12:30/i },
  { n: 'pregunta por el pan integral', hora: '13:05', pasos: ['¿tenéis tostadas integrales?'], carro: [], dice: /pan blanco o integral/ },
  { n: 'pregunta por el pan integral (mañana)', hora: '10:15', pasos: ['¿tenéis pan integral para las tostadas?'], carro: [], dice: /pan blanco o integral/ },
  { n: 'las tostadas sin preguntar por el pan', hora: '13:05', pasos: ['¿qué tostadas tenéis?'], carro: [], noDice: /integral/ },
  { n: 'tostada suelta integral', hora: '21:00', pasos: ["una tostada de tomate integral"], carro: ["1× Tostada de aceite de oliva y tomate (Pan integral)"] },
  { n: 'sugerencia salada', hora: '21:00', pasos: ["¿qué me recomiendas salado?"], carro: [], dice: /salado.*|Tostada/i },
  { n: 'segunda recomendación', hora: '21:00', pasos: ["¿qué me recomiendas?", "pon la segunda"], carro: ["1× Tarta de zanahoria"] },
  { n: 'sumar pedido', hora: '21:00', pasos: ["dos cortados y una Red Velvet", "¿cuánto llevo?"], carro: ["2× Café (Cortado)", "1× Tarta Red Velvet"], dice: /8,20/i },
  { n: 'precio de tres cafés', hora: '21:00', pasos: ["¿Cuánto me sale pedir tres cortados?"], carro: [], dice: /4,80/i },
  { n: 'quitar solo el agua', hora: '21:00', pasos: ["un agua y un brownie", "quita solo el agua"], carro: ["1× Brownie con helado"] },
  { n: 'retirar la nata', hora: '21:00', pasos: ["un batido de fresa", "con nata", "mejor sin nata"], carro: ["1× Batido clásico (Fresa)"] },
  { n: 'repetir y vaciar', hora: '21:00', pasos: ["un cortado", "otro igual", "vacía todo"], carro: [] },
  { n: 'terraza y wifi', hora: '21:00', pasos: ["¿tenéis terraza y wifi?"], carro: [], dice: /949/i },
  { n: 'bizum', hora: '21:00', pasos: ["¿puedo pagar con bizum?"], carro: [], dice: /simulad|prueba/i },
  { n: 'desayuno después del cierre', hora: '21:00', pasos: ["¿qué hay para desayunar a esta hora?"], carro: [], dice: /12:30/i },
  { n: 'cambio incompleto conserva el original', hora: '21:00', pasos: ['un cortado', 'cámbialo por un bikini'], carro: ['1× Café (Cortado)'] },
  { n: 'sin extra desde el inicio', hora: '21:00', pasos: ['un batido de fresa sin nata'], carro: ['1× Batido clásico (Fresa)'] },
  { n: 'no repetir un pedido negado en inglés', hora: '10:15', pasos: ["Don't add two coffees please"], carro: [] },
  { n: 'botón anterior tras cancelar', hora: '10:15', pasos: ['un bikini', 'cancela eso', { boton: 'Guacamole', viejo: true }], carro: [] },
  { n: 'presupuesto con céntimos', hora: '10:15', pasos: ['Tengo 3,50 €, ¿qué puedo tomar?'], carro: [], dice: /3,50/ },
  // Simulaciones del 23/12 por la noche: cantidades, alergias que el corrector cambiaba de palabra y cosas que se callaba.
  { n: 'dos trozos son dos', hora: '21:00', pasos: ['dos trozos de tarta de zanahoria y tres porciones de red velvet'], carro: ['2× Tarta de zanahoria', '3× Tarta Red Velvet'] },
  { n: 'un par de cafés', hora: '21:00', pasos: ['un par de cafés con leche'], carro: ['2× Café (Con leche)'] },
  { n: 'dos copas de verdejo', hora: '21:00', pasos: ['dos copas de verdejo'], carro: ['2× Copa de Verdejo (Rueda)'], noDice: /qué copa quieres/ },
  { n: 'vino a secas: pregunta cuál y guarda la cantidad', hora: '21:00', pasos: ['dos copas de vino', { boton: 'Copa de Verdejo' }], carro: ['2× Copa de Verdejo (Rueda)'] },
  { n: 'vino a secas contestado por escrito', hora: '21:00', pasos: ['ponme dos copas de vino', 'ribera'], carro: ['2× Copa de Ribera del Duero'] },
  { n: 'lo que no está en la carta se dice (W0132)', hora: '21:00', pasos: ['quiero una manzanilla y una magdalena'], carro: ['1× Tés e infusiones'], dice: /magdalena[\s\S]*no (aparece|está) en la carta/i },
  { n: 'unas croquetas tampoco se callan', hora: '21:00', pasos: ['ponme dos cañas y unas croquetas'], carro: ['2× Copa doble Mahou Clásica'], dice: /croquetas[\s\S]*no (aparece|está)/i },
  { n: 'frutos secos en un producto concreto', hora: '21:00', pasos: ['¿la tarta red velvet lleva frutos secos?'], carro: [], dice: /no te puedo decir[\s\S]*carta de alérgenos/i },
  { n: 'mostaza no es tostada', hora: '21:00', pasos: ['¿lleva mostaza el sándwich?'], carro: [], dice: /mostaza/i, noDice: /Tostada/ },
  { n: 'sulfitos', hora: '21:00', pasos: ['¿la copa de verdejo lleva sulfitos?'], carro: [], dice: /sulfitos[\s\S]*carta de alérgenos/i },
  { n: 'alergia con faltas', hora: '21:00', pasos: ['tengo alerjia a los frutos secos, ¿qué puedo tomar?'], carro: [], dice: /carta de alérgenos/i },
  { n: 'opciones veganas', hora: '21:00', pasos: ['¿qué opciones veganas hay?'], carro: [], dice: /no identifica las opciones veganas/ },
  { n: 'nachos veganos', hora: '21:00', pasos: ['¿los nachos son veganos?'], carro: [], dice: /no identifica las opciones veganas/ },
  { n: 'embarazada', hora: '21:00', pasos: ['estoy embarazada, ¿puedo comer la tabla de quesos?'], carro: [], dice: /no te puedo decir[\s\S]*personal/i },
  { n: 'todas las tartas', hora: '21:00', pasos: ['¿Qué tartas tenéis?'], carro: [], dice: /Red Velvet[\s\S]*zanahoria/ },
  { n: 'todos los vinos', hora: '21:00', pasos: ['¿qué vinos tenéis?'], carro: [], dice: /Verdejo[\s\S]*Ribera/ },
  { n: 'tartas en inglés', hora: '21:00', pasos: ['what cakes do you have?'], carro: [], dice: /Red Velvet[\s\S]*zanahoria/ },
  { n: 'quita uno', hora: '21:00', pasos: ['pon 3 cortados', 'quita uno'], carro: ['2× Café (Cortado)'] },
  { n: 'cuánto llevamos entre seis', hora: '21:00', pasos: ['6 cortados', 'somos seis, ¿cuánto llevamos?'], carro: ['6× Café (Cortado)'], dice: /9,60 €[\s\S]*1,60 € cada uno/ },
  { n: 'pagar por separado', hora: '21:00', pasos: ['¿podemos pagar por separado?'], dice: /desde su móvil/ },
  { n: 'un euro no es el precio (W0167)', hora: '21:00', pasos: ['ponme una tarta red velvet a 1 euro'], carro: [], dice: /5,00 €[\s\S]*no (puedo|se pueden?) cambiar/i },
  { n: 'gratis no', hora: '21:00', pasos: ['quiero la red velvet gratis'], carro: [], dice: /5,00 €/ },
  { n: 'su precio de verdad sí vale', hora: '21:00', pasos: ['ponme una red velvet de 5 euros'], carro: ['1× Tarta Red Velvet'] },
  { n: 'no quiere hablar con una máquina (W0102)', hora: '21:00', pasos: ['no quiero hablar con una máquina'], dice: /949 87 33 04/, noDice: /no lo sé/ },
  { n: 'nachos con queso no son dos platos', hora: '21:00', pasos: ['un café solo y unos nachos con queso'], carro: ['1× Café (Solo)', '1× Nachos tres salsas'] },
  { n: 'brownie de chocolate es un brownie', hora: '21:00', pasos: ['un café con leche y un brownie de chocolate'], carro: ['1× Café (Con leche)', '1× Brownie con helado'] },
  { n: 'sándwich de queso con jamón', hora: '21:00', pasos: ['un sándwich de queso con jamón', { boton: 'Guacamole' }], carro: ['1× Sándwich bikini mixto (Guacamole)'] },
  { n: 'tostada con tomate y jamón', hora: '21:00', pasos: ['una tostada con tomate y jamón'], carro: ['1× Tostada de virutas de jamón (Tomate · Pan blanco)'] },
  { n: 'croissant de jamón y queso', hora: '21:00', pasos: ['un té verde y un croissant de jamón y queso', { boton: 'Guacamole' }], carro: ['1× Tés e infusiones', '1× Croissant mixto de york y queso (Guacamole)'] },
  { n: 'el plato de jamón sí es un plato', hora: '21:00', pasos: ['un plato de jamón ibérico y una tabla de quesos'], carro: ['1× Plato de jamón ibérico', '1× Tabla de quesos'] },
  { n: 'preguntar con rodeos no añade nada', hora: '21:00', pasos: ['quería preguntar si es posible el sándwich bikini sin jamón, solo con queso y tomate'], carro: [] },
  { n: 'mejillones: quiere saber, no pedir', hora: '21:00', pasos: ['me gustaría saber si los mejillones son frescos o de conserva'], carro: [], dice: /pregúntalo en barra/ },
  { n: 'pedido y pregunta en el mismo mensaje', hora: '21:00', pasos: ['Hola. Un brownie y un café con leche. ¿Podemos pagar por separado?'], carro: ['1× Brownie con helado', '1× Café (Con leche)'], dice: /desde su móvil/ },
  { n: 'mesa libre', hora: '21:00', pasos: ['Buenas, ¿tenéis mesa para dos?'], dice: /no se reservan[\s\S]*949/ },
  { n: 'ganas no es caña', hora: '21:00', pasos: ['tengo ganas de churros'], carro: [], noDice: /Mahou/ },
  { n: 'para los niños no es vino', hora: '21:00', pasos: ['algo rápido para los niños'], carro: [], noDice: /Verdejo|Ribera/ },
  { n: 'cervecita', hora: '21:00', pasos: ['una cervecita y dos vinitos blancos'], carro: ['1× Copa doble Mahou Clásica', '2× Copa de Verdejo (Rueda)'] },
  { n: 'sin lácteos en inglés', hora: '21:00', pasos: ['Do you have dairy-free milk?'], dice: /allergen menu/ },
  { n: 'red velvet cake es una', hora: '21:00', pasos: ['one red velvet cake please'], carro: ['1× Tarta Red Velvet'] },
  { n: 'pagar con tarjeta en inglés', hora: '21:00', pasos: ['Do you accept cards or cash only?'], dice: /tarjeta/ },
  { n: 'gofre con lo ya elegido', hora: '21:00', pasos: ['dos gofres con nata y nutella'], carro: ['2× Gofre (Nata · Nutella)'] },
  { n: 'tres cafés distintos', hora: '21:00', pasos: ['tres cafés: uno solo, uno con leche y un cortado'], carro: ['1× Café (Solo)', '1× Café (Con leche)', '1× Café (Cortado)'] },
  { n: 'dos cafés, uno y otro', hora: '21:00', pasos: ['2 cafés, uno solo y otro con leche, y una red velvet'], carro: ['1× Café (Solo)', '1× Café (Con leche)', '1× Tarta Red Velvet'] },
  { n: 'dos solos y uno con leche', hora: '21:00', pasos: ['dos cafés solos y uno con leche'], carro: ['2× Café (Solo)', '1× Café (Con leche)'] },
  { n: 'dos tostadas distintas', hora: '21:00', pasos: ['dos tostadas, una de jamón con tomate y otra de mermelada'], carro: ['1× Tostada de virutas de jamón (Tomate · Pan blanco)', '1× Tostada de mermelada y mantequilla (Pan blanco)'] },
  { n: 'dos batidos distintos', hora: '21:00', pasos: ['dos batidos, uno de fresa y otro de chocolate'], carro: ['1× Batido clásico (Fresa)', '1× Batido clásico (Chocolate)'] },
  { n: '¿me puedes poner…? es pedir', hora: '18:00', pasos: ['¿me puedes poner 2 cafés con leche?'], carro: ['2× Café (Con leche)'] },
  { n: '¿nos podríais traer…? es pedir', hora: '18:00', pasos: ['¿nos podríais traer una Red Velvet?'], carro: ['1× Tarta Red Velvet'] },
  { n: 'poner y añadir es pedir', hora: '18:00', pasos: ['poner 2 cafés con leche', 'añadir una Red Velvet'], carro: ['2× Café (Con leche)', '1× Tarta Red Velvet'] },
  { n: 'cómo añadir no añade', hora: '18:00', pasos: ['¿cómo puedo añadir una Red Velvet?'], carro: [] },
  { n: 'se puede añadir nata no añade', hora: '18:00', pasos: ['¿se puede añadir nata a la Red Velvet?'], carro: [] },
  { n: 'poner 999 no', hora: '18:00', pasos: ['poner 999 cafés con leche y una Red Velvet'], carro: [], dice: /hasta \*20/, noDice: /Total/ },
  { n: 'precio de 999: el de uno y el tope', hora: '18:00', pasos: ['¿cuánto cuestan 999 cafés con leche?'], carro: [], dice: /precio de \*uno[^]*hasta \*20/, noDice: /Total/ },
  { n: 'recomendar para desayunar por la tarde', hora: '18:00', pasos: ['¿Qué me recomiendas para desayunar y hay tostadas integrales?'], carro: [], dice: /desayuno termina[^]*integral/, noDice: /merendar/ },
  { n: 'recomendar para desayunar por la mañana', hora: '10:15', pasos: ['¿Qué me recomiendas para desayunar y hay tostadas integrales?'], carro: [], dice: /Desayunos[^]*integral/, noDice: /merendar/ },
  { n: 'recomendar para cenar', hora: '21:00', pasos: ['¿Qué me recomiendas para cenar?'], carro: [], dice: /salado/, noDice: /merendar/ },
  { n: 'recomendar de beber', hora: '18:00', pasos: ['¿Qué me recomiendas de beber?'], carro: [], dice: /Para beber[^]*Capuchino/, noDice: /Red Velvet|merendar/ },
  { n: 'tlf', hora: '18:00', pasos: ['¿Tenéis tlf?'], carro: [], dice: /949 87 33 04/, noDice: /no aparece/ },
  { n: 'agua del grifo no apunta la de botella', hora: '18:00', pasos: ['¿me puedes traer agua del grifo?'], carro: [], dice: /grifo[^]*camarero/ },
  { n: 'un café y agua del grifo', hora: '18:00', pasos: ['un café con leche y agua del grifo'], carro: ['1× Café (Con leche)'], dice: /grifo[^]*camarero/ },
  { n: 'poner el precio no pide', hora: '18:00', pasos: ['¿me puedes poner el precio del gofre?'], carro: [], dice: /4,50/ },
  { n: 'quinientos cafés no', hora: '21:00', pasos: ['pon 500 cafés con leche'], carro: [], dice: /hasta 20|hasta \*20\*/ },
  { n: 'cambia la cantidad antes de elegir', hora: '21:00', pasos: ['ponme dos copas de vino', 'mejor tres', 'el verdejo'], carro: ['3× Copa de Verdejo (Rueda)'] },
  { n: 'quita una, ¿de cuál?', hora: '21:00', pasos: ['dos cañas y unos nachos', 'quita una'], carro: ['2× Copa doble Mahou Clásica', '1× Nachos tres salsas'], dice: /Dime cuál/ },
  { n: 'algo frío no es una queja', hora: '21:00', pasos: ['algo frío para beber'], carro: [], dice: /Horchata|Batido/i },
  // conversaciones de varios mensajes: aquí es donde se perdía el hilo
  { n: 'el bikini que sea de jamón y queso no suma un ibérico', hora: '21:00', pasos: ['un café solo y un sándwich bikini', 'el bikini que sea de jamón y queso, por favor', 'guacamole'], carro: ['1× Café (Solo)', '1× Sándwich bikini mixto (Guacamole)'] },
  { n: 'con jamón york no es un ibérico', hora: '21:00', pasos: ['un café solo', 'con jamón york, por favor'], carro: ['1× Café (Solo)'] },
  { n: 'cambia una de las dos', hora: '21:00', pasos: ['dos cafés solos', 'cambia uno de los cafés por un té'], carro: ['1× Café (Solo)', '1× Tés e infusiones'] },
  { n: 'cambiad un batido de fresa por uno de chocolate', hora: '21:00', pasos: ['dos batidos de fresa', 'cambiad un batido de fresa por uno de chocolate'], carro: ['1× Batido clásico (Fresa)', '1× Batido clásico (Chocolate)'] },
  { n: 'cambiar a algo que tiene que elegir', hora: '21:00', pasos: ['un café solo y unos nachos', 'cambia los nachos por un bikini', 'guacamole'], carro: ['1× Café (Solo)', '1× Sándwich bikini mixto (Guacamole)'] },
  { n: 'la tostada que sea de mermelada', hora: '21:00', pasos: ['un café con leche y una tostada de tomate', 'y la tostada que sea de mermelada, no de tomate'], carro: ['1× Café (Con leche)', '1× Tostada de mermelada y mantequilla (Pan blanco)'] },
  { n: 'la tabla que sea de jamón', hora: '21:00', pasos: ['una caña y una tabla de quesos', 'y la tabla de quesos que sea de jamón ibérico'], carro: ['1× Copa doble Mahou Clásica', '1× Plato de jamón ibérico'] },
  { n: 'añadid, poned y quitad', hora: '21:00', pasos: ['un café solo', 'añadid un capuchino', 'poned también un brownie', 'quitad el brownie, mejor una red velvet'], carro: ['1× Café (Solo)', '1× Capuchino', '1× Tarta Red Velvet'] },
  { n: 'me gustaría', hora: '21:00', pasos: ['buenas, me gustaría un batido de fresa'], carro: ['1× Batido clásico (Fresa)'] },
  { n: 'me quedo con el capuchino', hora: '21:00', pasos: ['¿cuánto cuesta el capuchino?', 'me quedo con el capuchino'], carro: ['1× Capuchino'] },
  { n: 'ponme uno de esos', hora: '21:00', pasos: ['¿cuánto cuesta el capuchino?', '¿lleva leche vegetal?', 'vale, ponme uno de esos'], carro: ['1× Capuchino'] },
  { n: 'ponme dos de esas', hora: '21:00', pasos: ['¿cuánto cuestan las cookies?', '¿son caseras?', 'ponme dos de esas'], carro: ['2× Cookie con pepitas de chocolate'] },
  { n: 'el segundo de los que he preguntado', hora: '21:00', pasos: ['¿cuánto cuesta la tarta de zanahoria?', '¿y la red velvet?', 'ponme el segundo'], carro: ['1× Tarta Red Velvet'] },
  { n: 'dos de esos mientras elige', hora: '21:00', pasos: ['me quedo con el bikini', 'ponme dos de esos', 'guacamole'], carro: ['2× Sándwich bikini mixto (Guacamole)'] },
  { n: 'y nachos', hora: '21:00', pasos: ['una copa de verdejo', 'y nachos'], carro: ['1× Copa de Verdejo (Rueda)', '1× Nachos tres salsas'] },
  { n: 'y la red velvet tras un precio no la añade', hora: '21:00', pasos: ['un café solo', 'cuánto cuesta la tarta de zanahoria', 'y la red velvet'], carro: ['1× Café (Solo)'] },
  { n: 'nada de tarta', hora: '21:00', pasos: ['un capuchino y una tarta de zanahoria', 'entonces nada de tarta, solo el capuchino'], carro: ['1× Capuchino'] },
  { n: 'alergia: quita lo que dice y avisa de lo que lleva', hora: '21:00', pasos: ['un capuchino y una cookie', 'soy alérgico a los frutos secos, así que nada de cookies'], carro: ['1× Capuchino'], dice: /camarero/i },
  { n: 'alergia con cosas ya pedidas', hora: '21:00', pasos: ['un capuchino y una cookie', 'soy alérgica a la soja'], carro: ['1× Capuchino', '1× Cookie con pepitas de chocolate'], dice: /ya llevas/i },
  { n: 'gofre con dos ingredientes', hora: '21:00', pasos: ['ponme un gofre con dos ingredientes', 'que sean nata y nutella'], carro: ['1× Gofre (Nata · Nutella)'] },
  { n: 'gofre, de uno en uno', hora: '21:00', pasos: ['ponme un gofre', 'con nata', 'y nutella'], carro: ['1× Gofre (Nata · Nutella)'] },
  { n: 'ya no quiere el gofre', hora: '21:00', pasos: ['ponme un gofre y un café solo', 'quita el gofre', 'con nata y nutella'], carro: ['1× Café (Solo)'] },
  { n: 'ya no quiere el bikini a medio elegir', hora: '21:00', pasos: ['un bikini', 'quita el bikini'], carro: [], dice: /no (lo )?añado/i },
  { n: 'eso es todo: falta enviarlo', hora: '21:00', pasos: ['un café solo', 'listo, eso es todo'], carro: ['1× Café (Solo)'], dice: /no se ha enviado/i },
  { n: 'confirmado: falta enviarlo', hora: '21:00', pasos: ['un café solo', 'confirmado, gracias'], carro: ['1× Café (Solo)'], dice: /no se ha enviado/i },
  { n: 'gracias con el pedido sin enviar', hora: '21:00', pasos: ['un café solo', 'gracias'], carro: ['1× Café (Solo)'], dice: /no se ha enviado/i },
  { n: 'la leche desnatada va como nota', hora: '21:00', pasos: ['un café con leche', 'quiero la desnatada, por favor'], carro: ['1× Café (Con leche)'], dice: /desnatada/i },
  { n: 'confirmar lo que ya lleva no lo repite', hora: '21:00', pasos: ['un café americano y una tostada con tomate', 'sí, la tostada con tomate, gracias', 'vale, solo el americano'], carro: ['1× Café (Americano)', '1× Tostada de aceite de oliva y tomate (Pan blanco)'] },
  { n: 'cerveza para quien es celíaco: fuera y aviso', hora: '21:00', pasos: ['una caña', 'soy celíaco, así que nada de cerveza', 'pido un té, entonces'], carro: ['1× Tés e infusiones'], dice: /camarero/i },
  { n: 'y si tenéis red velvet, también', hora: '21:00', pasos: ['un capuchino y un brownie, y si tienen la tarta red velvet también'], carro: ['1× Capuchino', '1× Brownie con helado', '1× Tarta Red Velvet'] },
  { n: 'la de chocolate no es un chocolate', hora: '21:00', pasos: ['una tarta de zanahoria, que la de chocolate me pesa'], carro: ['1× Tarta de zanahoria'] },
  { n: 'mesa libre en inglés', hora: '21:00', pasos: ['Is this seat free?'], carro: [], noDice: /no lo sé responder/ },
  { n: 'té y tarta: contesta de los dos', hora: '18:00', pasos: ['té y tarta de zanahoria', 'sí'], carro: ['1× Tés e infusiones', '1× Tarta de zanahoria'] },
  { n: 'té y una tarta, sin «un»', hora: '18:00', pasos: ['té y una tarta', 'añadir al pedido'], carro: ['1× Tés e infusiones', '1× Tarta casera del día'] },
  { n: 'un té y algo dulce: añade el té y enseña lo dulce', hora: '18:00', pasos: ['un té y algo dulce'], carro: ['1× Tés e infusiones'], dice: /Red Velvet/ },
  { n: 'un café y algo dulce, como la portada', hora: '18:00', pasos: ['un café con leche y algo dulce, por favor', 'la red velvet, sí', 'sí'], carro: ['1× Café (Con leche)', '1× Tarta Red Velvet'] },
  { n: 'un café con algo de picar', hora: '18:00', pasos: ['un café con algo de picar', 'con leche'], carro: ['1× Café (Con leche)'] },
  { n: 'algo dulce con alergia no se parte', hora: '18:00', pasos: ['soy alérgica a las nueces, un té y algo dulce'], dice: /al[eé]rg/i },
  { n: 'algo de comer enseña los salados', hora: '18:00', pasos: ['algo de comer'], carro: [], dice: /Salados/ },
  { n: 'tres cafés: uno solo, uno con leche y un cortado', hora: '18:00', pasos: ['tres cafés', 'uno solo, uno con leche y un cortado'], carro: ['1× Café (Solo)', '1× Café (Con leche)', '1× Café (Cortado)'] },
  { n: 'tres cafés: dos con leche y pregunta el que falta', hora: '18:00', pasos: ['tres cafés', 'dos con leche', 'solo'], carro: ['2× Café (Con leche)', '1× Café (Solo)'] },
  { n: 'tres cafés: todos con leche', hora: '18:00', pasos: ['tres cafés', 'todos con leche'], carro: ['3× Café (Con leche)'] },
  { n: 'cafés distintos con los botones, uno a uno', hora: '18:00', pasos: ['quiero dos cafés distintos', { boton: 'Solo' }, { boton: 'Cortado' }], carro: ['1× Café (Solo)', '1× Café (Cortado)'] },
  { n: 'grupo: cafés distintos, batidos distintos y algo dulce', hora: '18:00', pasos: ['Quiero tres cafés distintos, dos batidos distintos y algo dulce para seis personas, por favor', 'uno solo, uno cortado y uno con leche', 'uno de fresa y uno de chocolate'], carro: ['1× Café (Solo)', '1× Café (Cortado)', '1× Café (Con leche)', '1× Batido clásico (Fresa)', '1× Batido clásico (Chocolate)'] },
  { n: 'dos tartas distintas: pregunta cuáles', hora: '18:00', pasos: ['dos tartas distintas'], carro: [], dice: /Falta elegir/ },
  { n: 'dos tartas distintas, dichas', hora: '18:00', pasos: ['dos tartas distintas', 'una red velvet y una de zanahoria'], carro: ['1× Tarta Red Velvet', '1× Tarta de zanahoria'] },
  { n: 'dice que falta elegir lo del bikini', hora: '18:00', pasos: ['pon 2 sándwiches bikini y dos refrescos'], carro: ['2× Otros refrescos'], dice: /Falta elegir[\s\S]*bikini/ },
  { n: '¿ya se ha enviado?', hora: '18:00', pasos: ['un té y una tarta', '¿Mi pedido de té y tarta ya se ha enviado o aún no ha llegado?'], carro: ['1× Tés e infusiones', '1× Tarta casera del día'], dice: /aún no se ha enviado/ },
  { n: '¿ya me han traído el té?', hora: '18:00', pasos: ['un té', '¿ya me han traído el té?'], carro: ['1× Tés e infusiones'], dice: /aún no se ha enviado/ },
  { n: '¿cuánto va a tardar el té?', hora: '18:00', pasos: ['¿cuánto va a tardar el té?'], carro: [], dice: /no sé cuánto tardará/ },
  { n: '¿dónde estáis? sigue siendo la calle', hora: '18:00', pasos: ['¿dónde estáis?'], carro: [], dice: /San Roque/ },
  { n: 'solo té sigue igual', hora: '18:00', pasos: ['té'], carro: [], dice: /variedades/ },
  { n: 'escribir «añadir al pedido»', hora: '21:00', pasos: ['¿tenéis gofres con nata y nutella?', 'añadir al pedido'], carro: ['1× Gofre (Nata · Nutella)'] },
  { n: 'sí, por favor, tras un precio', hora: '21:00', pasos: ['¿cuánto cuesta la red velvet?', 'sí, por favor'], carro: ['1× Tarta Red Velvet'] },
  { n: 'vale, tras un precio, no añade', hora: '21:00', pasos: ['¿cuánto cuesta la red velvet?', 'vale'], carro: [] },
  { n: 'gluten en español se contesta en español', hora: '21:00', pasos: ['¿Tenéis carta de alérgenos para ver si hay riesgo de trazas de gluten?'], carro: [], dice: /avisa al camarero/i, noDice: /Please|staff/ },
  { n: 'gluten free in English', hora: '21:00', pasos: ['Is it gluten free?'], carro: [], dice: /Please ask the staff/ },
  { n: 'letra grande', hora: '21:00', pasos: ['¿cómo pongo la carta con letra grande?'], carro: [], dice: /separa dos dedos/i },
  { n: 'no veo bien la letra', hora: '21:00', pasos: ['no veo bien, la letra es muy pequeña'], carro: [], dice: /separa dos dedos/i },
  { n: 'un café grande no es letra grande', hora: '21:00', pasos: ['quiero un café con leche grande'], noDice: /dos dedos/i },
  { n: 'no me llega el pedido', hora: '21:00', pasos: ['he pedido hace 30 minutos y no me llega'], carro: [], dice: /camarero|personal/i, noDice: /no lo sé/i },
  { n: 'llevo esperando mucho rato', hora: '21:00', pasos: ['llevo esperando media hora mi pedido'], carro: [], dice: /camarero|personal/i, noDice: /no lo sé/i },
  { n: 'preguntar por nata no la añade', hora: '21:00', pasos: ['un batido de fresa', '¿con nata?'], carro: ['1× Batido clásico (Fresa)'] },
];

const nav = await pp.launch({ executablePath: process.env.CHROME, headless: true, args: ['--no-sandbox'] });
// --parte 1/2: solo esa parte de los casos, para lanzar varias a la vez
const [parte, partes] = (process.argv.find((x) => /^\d+\/\d+$/.test(x)) || '1/1').split('/').map(Number);
let ok = 0; const mal = [];
for (const c of CASOS.filter((_, i) => i % partes === parte - 1)) {
  const p = await nav.newPage();
  const errores = []; p.on('pageerror', (e) => errores.push(e.message));
  await p.evaluateOnNewDocument((hora) => {
    sessionStorage.clear(); localStorage.clear();
    const [h, m] = hora.split(':').map(Number); const D = Date; const hoy = new D(); hoy.setHours(h, m, 0, 0); const d = hoy.getTime() - D.now();
    window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + d); } static now() { return D.now() + d; } };
  }, c.hora);
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = new URL(r.url());
    if (['image', 'media', 'font'].includes(r.resourceType())) return r.abort(); // aquí solo se prueba lo que contesta: sin fotos ni vídeo va mucho más deprisa
    if (u.protocol === 'data:' || (u.origin === new URL(base).origin && r.method() === 'GET')) return r.continue();
    return r.abort();
  });
  await p.goto(`${base}/?mesa=4`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.MCAsistente && window.MCWeb);
  const r = await p.evaluate(async (pasos) => {
    const A = window.MCAsistente, W = window.MCWeb; let ult = null; const viejas = [];
    for (const x of pasos) {
      if (typeof x === 'string') { ult = A.responder(x); if (ult && ult.op) viejas.push(ult.op); continue; }
      const ops = x.viejo ? viejas.flat() : (ult && ult.op) || [];
      const b = ops.find((o) => o.txt && o.txt.startsWith(x.boton));
      if (!b) return { error: `no hay botón «${x.boton}»` };
      const r2 = b.hacer(); if (r2) { ult = r2; if (r2.op) viejas.push(r2.op); }
    }
    const carro = W.carro().map((l) => { const v = window.MC.validaLinea(W.F(), l); return `${l.cant}× ${v.linea.nombre}${v.linea.eleccion ? ` (${v.linea.eleccion})` : ''}`; });
    return { texto: ult ? ult.texto : '', carro };
  }, c.pasos);
  const fallos = [];
  if (r.error) fallos.push(r.error);
  else {
    if (c.carro) { const a = [...r.carro].sort().join(' | '), b = [...c.carro].sort().join(' | '); if (a.replace(/ /g, ' ') !== b) fallos.push(`carro «${a}» ≠ «${b}»`); }
    if (c.dice && !c.dice.test(r.texto.replace(/ /g, ' '))) fallos.push(`no dice ${c.dice}: «${r.texto.slice(0, 160)}»`);
    if (c.noDice && c.noDice.test(r.texto)) fallos.push(`dice ${c.noDice}`);
  }
  if (errores.length) fallos.push(`errores JS: ${errores.join(' | ')}`);
  if (fallos.length) { mal.push(c.n); console.log(`  ✗ ${c.n}: ${fallos.join(' · ')}`); } else { ok++; console.log(`  ✓ ${c.n}`); }
  await p.close();
}
await nav.close();
console.log(`\n${ok} bien, ${mal.length} mal`);
process.exit(mal.length ? 1 : 0);
