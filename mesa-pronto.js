/* Se carga en <head>, antes de pintar: si se entra con mesa (?mesa=4 del QR, o la guardada en esta pestaña), reserva desde
   el principio el sitio de la barra verde de la mesa. Sin esto la carta se pintaba primero y luego saltaba 56 px hacia abajo
   cuando web.js (al final de la página) enseñaba la barra. web.js sigue decidiendo: si la mesa no vale, la quita. */
(function () {
  try {
    var u = new URLSearchParams(location.search).get('mesa'), hay = false;
    if (u !== null) hay = u === 'barra' || (Math.floor(Number(u)) >= 1 && Math.floor(Number(u)) <= 80);
    else { var s = JSON.parse(sessionStorage.getItem('mc-mesa') || 'null'); hay = !!(s && Date.now() - s.ts < 6 * 3600e3); }
    if (hay) document.documentElement.classList.add('mesa-pronto', 'con-mesa');
  } catch (_) { /* sin almacenamiento: la barra sale cuando cargue web.js */ }
})();
