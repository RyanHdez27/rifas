/**
 * Configuración de la Rifa Navideña
 *
 * 1. Despliega el archivo google-apps-script/Code.gs como Aplicación Web en Google Apps Script.
 * 2. Copia la URL terminada en /exec y pégala en APPS_SCRIPT_URL.
 * 3. Si APPS_SCRIPT_URL está vacío, la página funciona en "Modo Demo Local" (localStorage)
 *    solo en tu navegador para que puedas probar el flujo antes de publicarlo.
 */
window.RIFA_CONFIG = {
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbxqvRFF8Tz5F_sVAdCO31qkKInIaElpn_PvQZEJC8KcvbpQInAmJnDKMJJfZv2acxFkFQ/exec",
  RAFFLE_TITLE: "Cojín de Lechona Familiar",
  TICKET_PRICE: 15000,
  NEQUI_DISPLAY: "314 344 5651",
  NEQUI_RAW: "3143445651",
  WHATSAPP_URL: "https://wa.me/573143445651",
  RESERVATION_MINUTES: 30,
  POLL_INTERVAL_MS: 15000,
  MAX_NUMBERS_PER_RESERVATION: 20,
};
