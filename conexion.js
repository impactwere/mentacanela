// Conexión de la carta con el panel del local. Modos (ver enlace.js):
//   'demo'     → pedidos en tiempo real por un canal público de demostración (ntfy.sh), sin cuentas. Para enseñarlo.
//   'local'    → todo en este navegador (pruebas).
//   'supabase' → producción: rellenar url y clave «anon/publishable» (nunca la service_role) y crear las tablas con
//                supabase/instalar.sql del repositorio del panel.
// El canal debe ser el mismo en la web y en el panel.
window.MC_CONEXION = {
  modo: 'demo',
  canal: 'mentacanela-impactwere-demo-7q4x',
  supabase: { url: '', clave: '' },
  panel: 'https://impactwere.github.io/mentacanela-panel/',
};
