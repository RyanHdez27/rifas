/**
 * Backend en Google Apps Script para Rifa Navideña (Google Sheets + GitHub Pages)
 *
 * Estados posibles por número:
 *  - "available": Libre para elegir.
 *  - "paused":    Apartado temporalmente (nadie más puede elegirlo mientras paga).
 *  - "sold":      Pago confirmado por el organizador (bloqueado definitivamente).
 */

const SHEET_NAME = "Rifa";
const DEFAULT_ADMIN_PIN = "272000"; // Cámbialo antes de desplegar o usa Propiedades del script: ADMIN_PIN
const DEFAULT_RESERVATION_MINUTES = 30;
const MAX_NUMBERS_PER_RESERVATION = 20;

const ALL_NUMBERS = Array.from({ length: 100 }, (_, i) => {
  const n = i + 1;
  return n === 100 ? "00" : String(n).padStart(2, "0");
});

const HEADERS = [
  "number",
  "status",
  "buyer_name",
  "buyer_phone",
  "reservation_code",
  "reserved_at",
  "expires_at",
  "updated_at",
];

/**
 * Ejecuta esta función una vez desde el editor de Apps Script
 * para crear la pestaña "Rifa" con los 100 números iniciales.
 */
function setup() {
  const sheet = ensureSheet_();
  SpreadsheetApp.flush();
  Logger.log("Hoja lista: " + sheet.getName() + " con " + ALL_NUMBERS.length + " números.");
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || "list";
    if (action !== "list") {
      return jsonResponse_({ ok: false, error: "Acción GET no soportada." });
    }
    return handleList_();
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || "{}";
    const body = JSON.parse(raw);
    const action = String(body.action || "");

    switch (action) {
      case "list":
        return handleList_();
      case "reserve":
        return handleReserve_(body);
      case "cancelOwn":
        return handleCancelOwn_(body);
      case "adminList":
        return handleAdminList_(body);
      case "adminConfirm":
        return handleAdminConfirm_(body);
      case "adminRelease":
        return handleAdminRelease_(body);
      default:
        return jsonResponse_({ ok: false, error: "Acción POST desconocida: " + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function handleList_() {
  const lock = LockService.getScriptLock();
  const gotLock = lock.tryLock(3000);
  try {
    const sheet = ensureSheet_();
    const now = new Date();
    const nowMs = now.getTime();
    const rows = readRows_(sheet);

    if (gotLock) {
      expireStaleRows_(sheet, rows, now);
    }

    const numbers = [];
    for (let i = 1; i < rows.length; i++) {
      const num = normalizeNumber_(rows[i][0]);
      if (!ALL_NUMBERS.includes(num)) continue;

      let status = String(rows[i][1] || "available");
      let expiresAt = rows[i][6] ? String(rows[i][6]) : null;

      if (status === "paused" && expiresAt) {
        const expMs = Date.parse(expiresAt);
        if (!isNaN(expMs) && expMs <= nowMs) {
          status = "available";
          expiresAt = null;
        }
      }

      if (status !== "paused" && status !== "sold") {
        status = "available";
      }

      numbers.push({
        number: num,
        status: status,
        expiresAt: status === "paused" ? expiresAt : null,
      });
    }

    return jsonResponse_({
      ok: true,
      serverTime: now.toISOString(),
      numbers: numbers,
    });
  } finally {
    if (gotLock) lock.releaseLock();
  }
}

function handleReserve_(body) {
  const requested = sanitizeNumbers_(body.numbers);
  const buyerName = String(body.buyerName || "").trim();
  const buyerPhone = String(body.buyerPhone || "").trim();
  const minutesRaw = Number(body.minutes);
  const minutes =
    !isNaN(minutesRaw) && minutesRaw >= 5 && minutesRaw <= 180
      ? minutesRaw
      : DEFAULT_RESERVATION_MINUTES;

  if (requested.length === 0) {
    return jsonResponse_({ ok: false, error: "Selecciona al menos un número válido." });
  }
  if (requested.length > MAX_NUMBERS_PER_RESERVATION) {
    return jsonResponse_({
      ok: false,
      error: "Máximo " + MAX_NUMBERS_PER_RESERVATION + " números por reserva.",
    });
  }
  if (buyerName.length < 2) {
    return jsonResponse_({ ok: false, error: "Ingresa tu nombre para apartar los números." });
  }
  if (buyerPhone.length < 4) {
    return jsonResponse_({
      ok: false,
      error: "Ingresa tu número de WhatsApp para identificarte.",
    });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = ensureSheet_();
    const now = new Date();
    const rows = readRows_(sheet);
    expireStaleRows_(sheet, rows, now);

    const rowIndexByNumber = buildIndex_(rows);
    const unavailable = [];

    for (const num of requested) {
      const idx = rowIndexByNumber[num];
      const currentStatus = idx ? String(rows[idx][1] || "available") : "available";
      if (currentStatus !== "available") {
        unavailable.push({ number: num, status: currentStatus });
      }
    }

    if (unavailable.length > 0) {
      const listTxt = unavailable.map((item) => item.number).join(", ");
      return jsonResponse_({
        ok: false,
        error:
          "Los siguientes números acaban de ser apartados o vendidos: " +
          listTxt +
          ". Actualiza y elige otros.",
        unavailable: unavailable.map((item) => item.number),
      });
    }

    const reservationCode = generateReservationCode_();
    const reservedAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + minutes * 60 * 1000).toISOString();

    for (const num of requested) {
      const idx = rowIndexByNumber[num];
      rows[idx][1] = "paused";
      rows[idx][2] = buyerName;
      rows[idx][3] = buyerPhone;
      rows[idx][4] = reservationCode;
      rows[idx][5] = reservedAt;
      rows[idx][6] = expiresAt;
      rows[idx][7] = reservedAt;
    }

    writeAllRows_(sheet, rows);

    return jsonResponse_({
      ok: true,
      reservationCode: reservationCode,
      reservedAt: reservedAt,
      expiresAt: expiresAt,
      numbers: requested,
      serverTime: reservedAt,
    });
  } finally {
    lock.releaseLock();
  }
}

function handleCancelOwn_(body) {
  const reservationCode = String(body.reservationCode || "").trim().toUpperCase();
  const filterNumbers = sanitizeNumbers_(body.numbers);

  if (!reservationCode) {
    return jsonResponse_({ ok: false, error: "Código de reserva requerido." });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = ensureSheet_();
    const now = new Date();
    const nowIso = now.toISOString();
    const rows = readRows_(sheet);
    expireStaleRows_(sheet, rows, now);

    const released = [];
    for (let i = 1; i < rows.length; i++) {
      const num = normalizeNumber_(rows[i][0]);
      const status = String(rows[i][1] || "");
      const code = String(rows[i][4] || "").trim().toUpperCase();

      if (
        status === "paused" &&
        code === reservationCode &&
        (filterNumbers.length === 0 || filterNumbers.includes(num))
      ) {
        clearRowToAvailable_(rows[i], nowIso);
        released.push(num);
      }
    }

    if (released.length > 0) {
      writeAllRows_(sheet, rows);
    }

    return jsonResponse_({ ok: true, released: released });
  } finally {
    lock.releaseLock();
  }
}

function handleAdminList_(body) {
  if (!isValidAdminPin_(body.adminPin)) {
    return jsonResponse_({ ok: false, error: "PIN de organizador incorrecto." });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = ensureSheet_();
    const now = new Date();
    const rows = readRows_(sheet);
    expireStaleRows_(sheet, rows, now);

    const items = [];
    for (let i = 1; i < rows.length; i++) {
      const status = String(rows[i][1] || "available");
      if (status === "paused" || status === "sold") {
        items.push({
          number: normalizeNumber_(rows[i][0]),
          status: status,
          buyerName: String(rows[i][2] || ""),
          buyerPhone: String(rows[i][3] || ""),
          reservationCode: String(rows[i][4] || ""),
          reservedAt: String(rows[i][5] || ""),
          expiresAt: String(rows[i][6] || ""),
          updatedAt: String(rows[i][7] || ""),
        });
      }
    }

    return jsonResponse_({
      ok: true,
      serverTime: now.toISOString(),
      items: items,
    });
  } finally {
    lock.releaseLock();
  }
}

function handleAdminConfirm_(body) {
  if (!isValidAdminPin_(body.adminPin)) {
    return jsonResponse_({ ok: false, error: "PIN de organizador incorrecto." });
  }

  const requested = sanitizeNumbers_(body.numbers);
  if (requested.length === 0) {
    return jsonResponse_({ ok: false, error: "Indica al menos un número para confirmar." });
  }

  const overrideName = String(body.buyerName || "").trim();
  const overridePhone = String(body.buyerPhone || "").trim();

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = ensureSheet_();
    const now = new Date();
    const nowIso = now.toISOString();
    const rows = readRows_(sheet);
    expireStaleRows_(sheet, rows, now);

    const rowIndexByNumber = buildIndex_(rows);
    const confirmed = [];

    for (const num of requested) {
      const idx = rowIndexByNumber[num];
      if (!idx) continue;

      rows[idx][1] = "sold";
      if (overrideName) rows[idx][2] = overrideName;
      if (overridePhone) rows[idx][3] = overridePhone;
      if (!rows[idx][4]) rows[idx][4] = "MANUAL";
      if (!rows[idx][5]) rows[idx][5] = nowIso;
      rows[idx][6] = ""; // Sin vencimiento una vez vendido
      rows[idx][7] = nowIso;
      confirmed.push(num);
    }

    writeAllRows_(sheet, rows);
    return jsonResponse_({ ok: true, confirmed: confirmed });
  } finally {
    lock.releaseLock();
  }
}

function handleAdminRelease_(body) {
  if (!isValidAdminPin_(body.adminPin)) {
    return jsonResponse_({ ok: false, error: "PIN de organizador incorrecto." });
  }

  const requested = sanitizeNumbers_(body.numbers);
  if (requested.length === 0) {
    return jsonResponse_({ ok: false, error: "Indica al menos un número para liberar." });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = ensureSheet_();
    const nowIso = new Date().toISOString();
    const rows = readRows_(sheet);
    const rowIndexByNumber = buildIndex_(rows);
    const released = [];

    for (const num of requested) {
      const idx = rowIndexByNumber[num];
      if (!idx) continue;
      clearRowToAvailable_(rows[idx], nowIso);
      released.push(num);
    }

    writeAllRows_(sheet, rows);
    return jsonResponse_({ ok: true, released: released });
  } finally {
    lock.releaseLock();
  }
}

/* ==================== Helpers internos ==================== */

function ensureSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    const nowIso = new Date().toISOString();
    const initialRows = [HEADERS];
    for (const num of ALL_NUMBERS) {
      initialRows.push([num, "available", "", "", "", "", "", nowIso]);
    }
    sheet.getRange(1, 1, initialRows.length, HEADERS.length).setValues(initialRows);
    sheet.getRange(2, 1, ALL_NUMBERS.length, 1).setNumberFormat("@");
    sheet.getRange(2, 4, ALL_NUMBERS.length, 1).setNumberFormat("@");
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() < 101) {
    // Asegurar encabezados y los 100 números si la hoja estaba vacía
    const nowIso = new Date().toISOString();
    const existing = sheet.getLastRow() > 0 ? readRows_(sheet) : [];
    const existingSet = {};
    for (let i = 1; i < existing.length; i++) {
      existingSet[normalizeNumber_(existing[i][0])] = true;
    }
    if (existing.length === 0) {
      sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    }
    const missing = [];
    for (const num of ALL_NUMBERS) {
      if (!existingSet[num]) {
        missing.push([num, "available", "", "", "", "", "", nowIso]);
      }
    }
    if (missing.length > 0) {
      const startRow = Math.max(2, sheet.getLastRow() + 1);
      sheet.getRange(startRow, 1, missing.length, HEADERS.length).setValues(missing);
      sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).setNumberFormat("@");
      sheet.getRange(2, 4, sheet.getLastRow() - 1, 1).setNumberFormat("@");
    }
  }

  return sheet;
}

function readRows_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return [HEADERS];
  return sheet.getRange(1, 1, lastRow, HEADERS.length).getValues();
}

function writeAllRows_(sheet, rows) {
  if (rows.length <= 1) return;
  sheet.getRange(2, 1, rows.length - 1, 1).setNumberFormat("@");
  sheet.getRange(2, 4, rows.length - 1, 1).setNumberFormat("@");
  sheet.getRange(1, 1, rows.length, HEADERS.length).setValues(rows);
  SpreadsheetApp.flush();
}

function expireStaleRows_(sheet, rows, now) {
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  let changed = false;

  for (let i = 1; i < rows.length; i++) {
    const status = String(rows[i][1] || "");
    const expiresAt = rows[i][6] ? String(rows[i][6]) : "";
    if (status === "paused" && expiresAt) {
      const expMs = Date.parse(expiresAt);
      if (!isNaN(expMs) && expMs <= nowMs) {
        clearRowToAvailable_(rows[i], nowIso);
        changed = true;
      }
    }
  }

  if (changed) {
    writeAllRows_(sheet, rows);
  }
}

function clearRowToAvailable_(row, nowIso) {
  row[1] = "available";
  row[2] = "";
  row[3] = "";
  row[4] = "";
  row[5] = "";
  row[6] = "";
  row[7] = nowIso;
}

function buildIndex_(rows) {
  const map = {};
  for (let i = 1; i < rows.length; i++) {
    const num = normalizeNumber_(rows[i][0]);
    if (ALL_NUMBERS.includes(num)) {
      rows[i][0] = num;
      map[num] = i;
    }
  }
  return map;
}

function normalizeNumber_(value) {
  const str = String(value === null || value === undefined ? "" : value).trim();
  if (str === "0" || str === "00") return "00";
  const digits = str.replace(/\D/g, "");
  if (!digits) return "";
  const n = Number(digits);
  if (n === 0 || n === 100) return "00";
  if (n >= 1 && n <= 99) return String(n).padStart(2, "0");
  return "";
}

function sanitizeNumbers_(list) {
  if (!Array.isArray(list)) return [];
  const unique = [];
  for (const raw of list) {
    const num = normalizeNumber_(raw);
    if (num && ALL_NUMBERS.includes(num) && !unique.includes(num)) {
      unique.push(num);
    }
  }
  return unique.sort();
}

function generateReservationCode_() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "NAV-";
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function isValidAdminPin_(pin) {
  const expected =
    PropertiesService.getScriptProperties().getProperty("ADMIN_PIN") || DEFAULT_ADMIN_PIN;
  return String(pin || "").trim() === String(expected).trim();
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}
