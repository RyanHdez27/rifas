(function () {
  "use strict";

  const CFG = Object.assign(
    {
      APPS_SCRIPT_URL: "",
      RAFFLE_TITLE: "Cojín de Lechona Familiar",
      TICKET_PRICE: 15000,
      NEQUI_DISPLAY: "314 344 5651",
      NEQUI_RAW: "3143445651",
      WHATSAPP_URL: "https://wa.me/573143445651",
      RESERVATION_MINUTES: 30,
      POLL_INTERVAL_MS: 15000,
      MAX_NUMBERS_PER_RESERVATION: 20,
    },
    window.RIFA_CONFIG || {}
  );

  const ALL_NUMBERS = Array.from({ length: 100 }, (_, i) => {
    const n = i + 1;
    return n === 100 ? "00" : String(n).padStart(2, "0");
  });

  const DEMO_STORAGE_KEY = "rifa_demo_records_v1";
  const ACTIVE_RES_STORAGE_KEY = "rifa_active_reservation_v1";
  const ADMIN_PIN_SESSION_KEY = "rifa_admin_pin_session_v1";
  const TUTORIAL_SEEN_KEY = "rifa_tutorial_seen_v1";
  const DEMO_ADMIN_PIN = "2026";

  const state = {
    numbersMap: createEmptyMap(),
    selected: [],
    activeReservation: loadActiveReservation(),
    isLoading: false,
    isSubmitting: false,
    adminPin: sessionStorage.getItem(ADMIN_PIN_SESSION_KEY) || "",
    adminItems: [],
    confirmReleaseKey: null,
  };

  /* ==================== Elementos DOM ==================== */
  const el = {
    demoBanner: document.getElementById("demo-banner"),
    snowField: document.getElementById("snow-field"),
    syncStatus: document.getElementById("sync-status"),
    btnRefresh: document.getElementById("btn-refresh"),
    gridAlert: document.getElementById("grid-alert"),
    numbersGrid: document.getElementById("numbers-grid"),
    countSelected: document.getElementById("count-selected"),
    countPaused: document.getElementById("count-paused"),
    countSold: document.getElementById("count-sold"),
    countAvailable: document.getElementById("count-available"),

    checkoutPanel: document.getElementById("checkout-panel"),
    asideSelectedCount: document.getElementById("aside-selected-count"),
    selectedChips: document.getElementById("selected-chips"),
    asideTotal: document.getElementById("aside-total"),
    asideRate: document.getElementById("aside-rate"),
    reserveForm: document.getElementById("reserve-form"),
    buyerName: document.getElementById("buyer-name"),
    buyerPhone: document.getElementById("buyer-phone"),
    reserveError: document.getElementById("reserve-error"),
    btnReserve: document.getElementById("btn-reserve"),
    btnClear: document.getElementById("btn-clear"),

    activePanel: document.getElementById("active-reservation-panel"),
    resCode: document.getElementById("res-code"),
    resNumbers: document.getElementById("res-numbers"),
    resTotal: document.getElementById("res-total"),
    resCountdown: document.getElementById("res-countdown"),
    btnWhatsapp: document.getElementById("btn-whatsapp"),
    btnCopyMsg: document.getElementById("btn-copy-msg"),
    btnCancelOwn: document.getElementById("btn-cancel-own"),
    copyStatus: document.getElementById("copy-status"),
    mensajeRifa: document.getElementById("mensaje-rifa"),

    nequiDisplay: document.getElementById("nequi-display"),
    btnCopyNequi: document.getElementById("btn-copy-nequi"),
    nequiWaLink: document.getElementById("nequi-wa-link"),

    btnOpenTutorial: document.getElementById("btn-open-tutorial"),
    tutorialModal: document.getElementById("tutorial-modal"),
    btnCloseTutorial: document.getElementById("btn-close-tutorial"),
    btnTutorialOk: document.getElementById("btn-tutorial-ok"),

    btnOpenAdmin: document.getElementById("btn-open-admin"),
    adminModal: document.getElementById("admin-modal"),
    btnCloseAdmin: document.getElementById("btn-close-admin"),
    adminLoginForm: document.getElementById("admin-login-form"),
    adminPinInput: document.getElementById("admin-pin-input"),
    adminLoginError: document.getElementById("admin-login-error"),
    adminDashboard: document.getElementById("admin-dashboard"),
    adminFeedback: document.getElementById("admin-feedback"),
    btnAdminRefresh: document.getElementById("btn-admin-refresh"),
    btnAdminLogout: document.getElementById("btn-admin-logout"),
    adminPausedList: document.getElementById("admin-paused-list"),
    adminSoldList: document.getElementById("admin-sold-list"),
    adminManualForm: document.getElementById("admin-manual-form"),
    adminManualNumber: document.getElementById("admin-manual-number"),
    adminManualName: document.getElementById("admin-manual-name"),
    adminManualPhone: document.getElementById("admin-manual-phone"),
  };

  /* ==================== Utilidades ==================== */
  function createEmptyMap() {
    const map = {};
    for (const num of ALL_NUMBERS) {
      map[num] = { number: num, status: "available", expiresAt: null };
    }
    return map;
  }

  function formatCOP(amount) {
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0,
    }).format(amount);
  }

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sortRaffleNumbers(list) {
    return [...list].sort((a, b) => ALL_NUMBERS.indexOf(a) - ALL_NUMBERS.indexOf(b));
  }

  function formatRemainingMMSS(expiresAt) {
    if (!expiresAt) return "00:00";
    const diffMs = Math.max(0, Date.parse(expiresAt) - Date.now());
    const totalSec = Math.floor(diffMs / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return String(min).padStart(2, "0") + ":" + String(sec).padStart(2, "0");
  }

  function remainingMinutesLabel(expiresAt) {
    if (!expiresAt) return "";
    const diffMs = Math.max(0, Date.parse(expiresAt) - Date.now());
    const min = Math.ceil(diffMs / 60000);
    return min <= 1 ? "1 min" : min + " min";
  }

  function loadActiveReservation() {
    try {
      const raw = localStorage.getItem(ACTIVE_RES_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.reservationCode || !Array.isArray(parsed.numbers)) return null;
      if (parsed.expiresAt && Date.parse(parsed.expiresAt) <= Date.now()) {
        localStorage.removeItem(ACTIVE_RES_STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function saveActiveReservation(res) {
    state.activeReservation = res;
    if (res) {
      localStorage.setItem(ACTIVE_RES_STORAGE_KEY, JSON.stringify(res));
    } else {
      localStorage.removeItem(ACTIVE_RES_STORAGE_KEY);
    }
  }

  function showGridAlert(msg, isSuccess) {
    if (!msg) {
      el.gridAlert.classList.add("hidden");
      el.gridAlert.textContent = "";
      return;
    }
    el.gridAlert.textContent = msg;
    el.gridAlert.classList.remove("hidden");
    if (isSuccess) {
      el.gridAlert.classList.remove("bg-[#ffe4e4]", "text-[var(--red-dark)]");
      el.gridAlert.classList.add("bg-emerald-100", "text-emerald-900");
    } else {
      el.gridAlert.classList.remove("bg-emerald-100", "text-emerald-900");
      el.gridAlert.classList.add("bg-[#ffe4e4]", "text-[var(--red-dark)]");
    }
  }

  function showReserveError(msg) {
    if (!msg) {
      el.reserveError.classList.add("hidden");
      el.reserveError.textContent = "";
      return;
    }
    el.reserveError.textContent = msg;
    el.reserveError.classList.remove("hidden");
  }

  function buildWhatsAppMessage(res) {
    const nums = sortRaffleNumbers(res.numbers).join(", ");
    const total = formatCOP(res.numbers.length * CFG.TICKET_PRICE);
    return (
      `¡Hola! Participo en la Rifa Navideña - ${CFG.RAFFLE_TITLE}.\n` +
      `Código de reserva: ${res.reservationCode}\n` +
      `Nombre: ${res.buyerName}\n` +
      `WhatsApp: ${res.buyerPhone}\n` +
      `Números apartados: ${nums}\n` +
      `Total a pagar: ${total} COP\n` +
      `Pago por Nequi o Llave al ${CFG.NEQUI_RAW}. Adjunto mi comprobante.`
    );
  }

  /* ==================== Capa de API (Google Apps Script o Demo Local) ==================== */
  function isDemoMode() {
    return !String(CFG.APPS_SCRIPT_URL || "").trim();
  }

  async function apiRequest(action, payload) {
    if (isDemoMode()) {
      return demoApi(action, payload);
    }

    const baseUrl = String(CFG.APPS_SCRIPT_URL).trim();
    if (action === "list") {
      const sep = baseUrl.includes("?") ? "&" : "?";
      const resp = await fetch(`${baseUrl}${sep}action=list&t=${Date.now()}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await resp.json();
      if (!data.ok) throw new Error(data.error || "No se pudo consultar el estado de la rifa.");
      return data;
    }

    // Usamos text/plain para evitar preflight CORS OPTIONS en Google Apps Script
    const resp = await fetch(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(Object.assign({ action }, payload || {})),
    });
    const data = await resp.json();
    if (!data.ok) throw new Error(data.error || "Error al procesar la solicitud.");
    return data;
  }

  /* ---------- Simulador local si APPS_SCRIPT_URL está vacío ---------- */
  function demoReadMap() {
    const nowMs = Date.now();
    let stored = {};
    try {
      stored = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY) || "{}") || {};
    } catch {
      stored = {};
    }
    const map = {};
    for (const num of ALL_NUMBERS) {
      const rec = stored[num] || { number: num, status: "available" };
      if (rec.status === "paused" && rec.expiresAt && Date.parse(rec.expiresAt) <= nowMs) {
        map[num] = { number: num, status: "available" };
      } else {
        map[num] = rec;
      }
    }
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(map));
    return map;
  }

  function demoWriteMap(map) {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(map));
  }

  async function demoApi(action, payload) {
    const map = demoReadMap();
    const now = new Date();
    const nowIso = now.toISOString();

    if (action === "list") {
      const numbers = ALL_NUMBERS.map((num) => ({
        number: num,
        status: map[num].status,
        expiresAt: map[num].status === "paused" ? map[num].expiresAt : null,
      }));
      return { ok: true, serverTime: nowIso, numbers };
    }

    if (action === "reserve") {
      const nums = sortRaffleNumbers(payload.numbers || []);
      const unavail = nums.filter((n) => map[n].status !== "available");
      if (unavail.length > 0) {
        throw new Error(`Los números ${unavail.join(", ")} ya no están disponibles.`);
      }
      const code = "NAV-" + Math.random().toString(36).slice(2, 6).toUpperCase();
      const expiresAt = new Date(
        now.getTime() + (payload.minutes || CFG.RESERVATION_MINUTES) * 60000
      ).toISOString();

      for (const n of nums) {
        map[n] = {
          number: n,
          status: "paused",
          buyerName: payload.buyerName,
          buyerPhone: payload.buyerPhone,
          reservationCode: code,
          reservedAt: nowIso,
          expiresAt,
          updatedAt: nowIso,
        };
      }
      demoWriteMap(map);
      return { ok: true, reservationCode: code, expiresAt, numbers: nums };
    }

    if (action === "cancelOwn") {
      const code = String(payload.reservationCode || "").toUpperCase();
      for (const n of ALL_NUMBERS) {
        if (map[n].status === "paused" && String(map[n].reservationCode || "").toUpperCase() === code) {
          map[n] = { number: n, status: "available" };
        }
      }
      demoWriteMap(map);
      return { ok: true };
    }

    if (String(payload.adminPin || "") !== DEMO_ADMIN_PIN) {
      throw new Error("PIN incorrecto (en modo demo es 2026).");
    }

    if (action === "adminList") {
      const items = ALL_NUMBERS.map((n) => map[n]).filter(
        (rec) => rec.status === "paused" || rec.status === "sold"
      );
      return { ok: true, items };
    }

    if (action === "adminConfirm") {
      for (const n of payload.numbers || []) {
        const prev = map[n] || {};
        map[n] = {
          number: n,
          status: "sold",
          buyerName: payload.buyerName || prev.buyerName || "",
          buyerPhone: payload.buyerPhone || prev.buyerPhone || "",
          reservationCode: prev.reservationCode || "MANUAL",
          reservedAt: prev.reservedAt || nowIso,
          expiresAt: "",
          updatedAt: nowIso,
        };
      }
      demoWriteMap(map);
      return { ok: true };
    }

    if (action === "adminRelease") {
      for (const n of payload.numbers || []) {
        map[n] = { number: n, status: "available" };
      }
      demoWriteMap(map);
      return { ok: true };
    }

    throw new Error("Acción desconocida.");
  }

  /* ==================== Renderizado ==================== */
  function renderSnow() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 28; i++) {
      const span = document.createElement("span");
      span.className = "snowflake";
      span.style.left = `${(i * 37) % 100}%`;
      const size = 3 + ((i * 7) % 6);
      span.style.width = `${size}px`;
      span.style.height = `${size}px`;
      span.style.animationDelay = `${-((i * 1.7) % 18)}s`;
      span.style.animationDuration = `${9 + ((i * 3) % 10)}s`;
      span.style.opacity = String(0.35 + (i % 5) * 0.12);
      frag.appendChild(span);
    }
    el.snowField.appendChild(frag);
  }

  function renderGrid() {
    const myNumbers = state.activeReservation ? state.activeReservation.numbers : [];
    const frag = document.createDocumentFragment();

    let pausedCount = 0;
    let soldCount = 0;
    let availableCount = 0;

    for (const num of ALL_NUMBERS) {
      const rec = state.numbersMap[num] || { number: num, status: "available" };
      const isMine = myNumbers.includes(num) && rec.status === "paused";
      const isSelected = state.selected.includes(num);

      if (rec.status === "sold") soldCount++;
      else if (rec.status === "paused") pausedCount++;
      else availableCount++;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.number = num;
      btn.className =
        "number-btn pop flex aspect-square flex-col items-center justify-center rounded-xl border-2 text-base font-black sm:text-lg ";

      if (rec.status === "sold") {
        btn.disabled = true;
        btn.className += "number-btn--sold";
        btn.textContent = num;
        btn.setAttribute("aria-label", `Número ${num}, vendido, no seleccionable`);
      } else if (isMine) {
        btn.disabled = true;
        btn.className += "number-btn--mine";
        btn.innerHTML = `<span>${num}</span><span class="text-[9px] font-extrabold leading-none">TUYO</span>`;
        btn.setAttribute("aria-label", `Número ${num}, apartado por ti en pausa`);
      } else if (rec.status === "paused") {
        btn.disabled = true;
        btn.className += "number-btn--paused";
        const minLabel = remainingMinutesLabel(rec.expiresAt);
        btn.innerHTML = `<span>${num}</span><span class="text-[9px] font-extrabold leading-none">⏸ ${escapeHtml(minLabel)}</span>`;
        btn.title = `En pausa mientras confirman pago (${minLabel})`;
        btn.setAttribute("aria-label", `Número ${num}, en pausa temporal, no seleccionable`);
      } else if (isSelected) {
        btn.className += "number-btn--selected";
        btn.textContent = num;
        btn.setAttribute("aria-pressed", "true");
        btn.setAttribute("aria-label", `Número ${num}, seleccionado`);
      } else {
        btn.className += "number-btn--available";
        btn.textContent = num;
        btn.setAttribute("aria-pressed", "false");
        btn.setAttribute("aria-label", `Número ${num}, disponible`);
      }

      frag.appendChild(btn);
    }

    el.numbersGrid.innerHTML = "";
    el.numbersGrid.appendChild(frag);

    el.countSelected.textContent = String(state.selected.length);
    el.countPaused.textContent = String(pausedCount);
    el.countSold.textContent = String(soldCount);
    el.countAvailable.textContent = String(Math.max(0, availableCount - state.selected.length));
  }

  function renderSidebar() {
    if (state.activeReservation) {
      el.checkoutPanel.classList.add("hidden");
      el.activePanel.classList.remove("hidden");

      const res = state.activeReservation;
      const total = res.numbers.length * CFG.TICKET_PRICE;
      const message = buildWhatsAppMessage(res);

      el.resCode.textContent = res.reservationCode;
      el.resTotal.textContent = formatCOP(total);
      el.resCountdown.textContent = formatRemainingMMSS(res.expiresAt);
      el.mensajeRifa.value = message;
      el.btnWhatsapp.href = `${CFG.WHATSAPP_URL}?text=${encodeURIComponent(message)}`;

      el.resNumbers.innerHTML = "";
      for (const num of sortRaffleNumbers(res.numbers)) {
        const badge = document.createElement("span");
        badge.className = "rounded-lg bg-white px-2.5 py-1 text-sm font-black text-[var(--red-dark)]";
        badge.textContent = num;
        el.resNumbers.appendChild(badge);
      }
      return;
    }

    el.activePanel.classList.add("hidden");
    el.checkoutPanel.classList.remove("hidden");

    const count = state.selected.length;
    const total = count * CFG.TICKET_PRICE;
    el.asideSelectedCount.textContent = String(count);
    el.asideTotal.textContent = formatCOP(total);
    el.asideRate.textContent = `${count} × ${formatCOP(CFG.TICKET_PRICE)} COP`;

    el.selectedChips.innerHTML = "";
    if (count === 0) {
      const p = document.createElement("p");
      p.className = "text-sm font-semibold leading-relaxed text-white/85";
      p.textContent = "Aún no has elegido ningún número. Toca los números blancos en la grilla.";
      el.selectedChips.appendChild(p);
    } else {
      const wrap = document.createElement("div");
      wrap.className = "flex flex-wrap gap-1.5";
      for (const num of state.selected) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.dataset.removeNumber = num;
        chip.className = "rounded-lg bg-white px-2.5 py-1.5 text-sm font-black text-[var(--red-dark)]";
        chip.setAttribute("aria-label", `Quitar número ${num}`);
        chip.textContent = `${num} ×`;
        wrap.appendChild(chip);
      }
      el.selectedChips.appendChild(wrap);
    }

    el.btnReserve.disabled = state.isSubmitting || count === 0;
  }

  /* ==================== Sincronización ==================== */
  async function refreshNumbers(silent) {
    if (state.isLoading) return;
    state.isLoading = true;
    if (!silent) {
      el.syncStatus.textContent = "Actualizando…";
    }

    try {
      const data = await apiRequest("list");
      const nextMap = createEmptyMap();
      for (const item of data.numbers || []) {
        if (nextMap[item.number]) {
          nextMap[item.number] = {
            number: item.number,
            status: item.status || "available",
            expiresAt: item.expiresAt || null,
          };
        }
      }
      state.numbersMap = nextMap;

      // Limpiar de la selección actual los números que otro usuario apartó o compró
      const dropped = state.selected.filter((n) => nextMap[n] && nextMap[n].status !== "available");
      if (dropped.length > 0) {
        state.selected = state.selected.filter((n) => !dropped.includes(n));
        showGridAlert(
          `El número ${dropped.join(", ")} acaba de ser apartado o vendido por otra persona.`,
          false
        );
      } else if (!silent) {
        showGridAlert("", false);
      }

      // Verificar si la reserva activa del usuario ya fue confirmada como vendida o expiró
      if (state.activeReservation) {
        const resNums = state.activeReservation.numbers;
        const allSold = resNums.every((n) => nextMap[n] && nextMap[n].status === "sold");
        const anyPaused = resNums.some((n) => nextMap[n] && nextMap[n].status === "paused");

        if (allSold) {
          saveActiveReservation(null);
          showGridAlert(
            `¡Pago confirmado! Tus números (${resNums.join(", ")}) ya quedaron marcados como vendidos.`,
            true
          );
        } else if (!anyPaused) {
          saveActiveReservation(null);
          showGridAlert("Tu reserva expiró o fue liberada. Puedes volver a elegir tus números.", false);
        }
      }

      const timeStr = new Date().toLocaleTimeString("es-CO", {
        hour: "2-digit",
        minute: "2-digit",
      });
      el.syncStatus.textContent = `Actualizado ${timeStr}`;
    } catch (err) {
      el.syncStatus.textContent = "Error al sincronizar";
      if (!silent) {
        showGridAlert(err.message || "No se pudo conectar con Google Sheets.", false);
      }
    } finally {
      state.isLoading = false;
      renderGrid();
      renderSidebar();
    }
  }

  /* ==================== Eventos del Comprador ==================== */
  el.numbersGrid.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-number]");
    if (!btn || btn.disabled) return;
    if (state.activeReservation) {
      showGridAlert(
        "Ya tienes una reserva en pausa activa. Envía el comprobante o cancélala si deseas elegir otros números.",
        false
      );
      return;
    }

    const num = btn.dataset.number;
    showReserveError("");
    showGridAlert("", false);

    if (state.selected.includes(num)) {
      state.selected = state.selected.filter((n) => n !== num);
    } else {
      if (state.selected.length >= CFG.MAX_NUMBERS_PER_RESERVATION) {
        showReserveError(`Máximo ${CFG.MAX_NUMBERS_PER_RESERVATION} números por reserva.`);
        return;
      }
      state.selected = sortRaffleNumbers([...state.selected, num]);
    }
    renderGrid();
    renderSidebar();
  });

  el.selectedChips.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-remove-number]");
    if (!btn) return;
    const num = btn.dataset.removeNumber;
    state.selected = state.selected.filter((n) => n !== num);
    renderGrid();
    renderSidebar();
  });

  el.btnClear.addEventListener("click", () => {
    state.selected = [];
    showReserveError("");
    renderGrid();
    renderSidebar();
  });

  el.btnRefresh.addEventListener("click", () => refreshNumbers(false));

  el.reserveForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (state.isSubmitting) return;

    showReserveError("");
    if (state.selected.length === 0) {
      showReserveError("Primero selecciona al menos un número en la grilla.");
      return;
    }

    const buyerName = el.buyerName.value.trim();
    const buyerPhone = el.buyerPhone.value.trim();
    if (buyerName.length < 2) {
      showReserveError("Escribe tu nombre para saber a quién pertenece el número.");
      el.buyerName.focus();
      return;
    }
    if (buyerPhone.replace(/\D/g, "").length < 4) {
      showReserveError("Escribe tu número de WhatsApp para identificarte.");
      el.buyerPhone.focus();
      return;
    }

    state.isSubmitting = true;
    el.btnReserve.disabled = true;
    el.btnReserve.textContent = "Apartando números…";

    try {
      const res = await apiRequest("reserve", {
        numbers: state.selected,
        buyerName,
        buyerPhone,
        minutes: CFG.RESERVATION_MINUTES,
      });

      saveActiveReservation({
        reservationCode: res.reservationCode,
        numbers: sortRaffleNumbers(res.numbers || state.selected),
        buyerName,
        buyerPhone,
        expiresAt: res.expiresAt,
      });

      state.selected = [];
      showGridAlert(
        `¡Números apartados con código ${res.reservationCode}! Quedaron en pausa por ${CFG.RESERVATION_MINUTES} minutos mientras envías tu comprobante.`,
        true
      );
      await refreshNumbers(true);
    } catch (err) {
      showReserveError(err.message || "No se pudo apartar. Intenta de nuevo.");
      await refreshNumbers(true);
    } finally {
      state.isSubmitting = false;
      el.btnReserve.textContent = `⏸️ Apartar números (${CFG.RESERVATION_MINUTES} min)`;
      renderSidebar();
    }
  });

  el.btnCopyMsg.addEventListener("click", async () => {
    const txt = el.mensajeRifa.value;
    try {
      await navigator.clipboard.writeText(txt);
    } catch {
      el.mensajeRifa.select();
      document.execCommand("copy");
    }
    el.copyStatus.textContent = "¡Mensaje copiado! Pégalo en WhatsApp.";
    setTimeout(() => {
      el.copyStatus.textContent = "";
    }, 3000);
  });

  el.btnCopyNequi.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(CFG.NEQUI_RAW);
      el.btnCopyNequi.textContent = "¡Copiado!";
      setTimeout(() => {
        el.btnCopyNequi.textContent = "Copiar";
      }, 2000);
    } catch {
      // Ignorar si el navegador bloquea clipboard
    }
  });

  el.btnCancelOwn.addEventListener("click", async () => {
    const res = state.activeReservation;
    if (!res) return;
    el.btnCancelOwn.disabled = true;
    el.btnCancelOwn.textContent = "Liberando números…";

    try {
      await apiRequest("cancelOwn", {
        reservationCode: res.reservationCode,
        numbers: res.numbers,
      });
      saveActiveReservation(null);
      showGridAlert("Tu pausa fue cancelada y los números volvieron a estar disponibles.", true);
      await refreshNumbers(true);
    } catch (err) {
      showGridAlert(err.message || "No se pudo cancelar la reserva.", false);
    } finally {
      el.btnCancelOwn.disabled = false;
      el.btnCancelOwn.textContent = "Cancelar pausa y soltar números";
      renderSidebar();
    }
  });

  /* ==================== Panel Organizador ==================== */
  function openAdminModal() {
    el.adminModal.classList.remove("hidden");
    if (state.adminPin) {
      showAdminDashboard();
    } else {
      el.adminLoginForm.classList.remove("hidden");
      el.adminDashboard.classList.add("hidden");
      el.adminPinInput.focus();
    }
  }

  function closeAdminModal() {
    el.adminModal.classList.add("hidden");
    el.adminLoginError.classList.add("hidden");
    state.confirmReleaseKey = null;
  }

  async function showAdminDashboard() {
    el.adminLoginForm.classList.add("hidden");
    el.adminDashboard.classList.remove("hidden");
    await loadAdminList();
  }

  async function loadAdminList() {
    el.adminFeedback.textContent = "Cargando lista…";
    try {
      const data = await apiRequest("adminList", { adminPin: state.adminPin });
      state.adminItems = data.items || [];
      el.adminFeedback.textContent = `${state.adminItems.length} números en pausa o vendidos.`;
      renderAdminLists();
      await refreshNumbers(true);
    } catch (err) {
      el.adminFeedback.textContent = "";
      state.adminPin = "";
      sessionStorage.removeItem(ADMIN_PIN_SESSION_KEY);
      el.adminDashboard.classList.add("hidden");
      el.adminLoginForm.classList.remove("hidden");
      el.adminLoginError.textContent = err.message || "PIN inválido.";
      el.adminLoginError.classList.remove("hidden");
    }
  }

  function renderAdminLists() {
    const paused = state.adminItems.filter((item) => item.status === "paused");
    const sold = state.adminItems.filter((item) => item.status === "sold");

    // Agrupar pausados por código de reserva para confirmar en un solo clic
    const groups = {};
    for (const item of paused) {
      const key = item.reservationCode || item.number;
      if (!groups[key]) {
        groups[key] = {
          code: key,
          buyerName: item.buyerName,
          buyerPhone: item.buyerPhone,
          expiresAt: item.expiresAt,
          numbers: [],
        };
      }
      groups[key].numbers.push(item.number);
    }

    const groupList = Object.values(groups);
    if (groupList.length === 0) {
      el.adminPausedList.innerHTML =
        '<p class="rounded-xl bg-white px-4 py-3 text-sm font-bold text-[var(--muted)]">No hay números en pausa en este momento.</p>';
    } else {
      el.adminPausedList.innerHTML = groupList
        .map((g) => {
          const nums = sortRaffleNumbers(g.numbers);
          const total = formatCOP(nums.length * CFG.TICKET_PRICE);
          const minLeft = remainingMinutesLabel(g.expiresAt);
          const digits = String(g.buyerPhone || "").replace(/\D/g, "");
          const waHref =
            digits.length >= 7
              ? `https://wa.me/${digits.startsWith("57") ? digits : "57" + digits}`
              : "";
          return `
            <div class="rounded-2xl border-2 border-amber-400 bg-amber-50 p-3.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span class="rounded-lg bg-amber-200 px-2 py-0.5 text-xs font-black text-amber-950">${escapeHtml(g.code)}</span>
                  <strong class="ml-2 text-sm font-black text-[var(--ink)]">${escapeHtml(g.buyerName || "Sin nombre")}</strong>
                  <span class="ml-1 text-xs font-bold text-[var(--muted)]">(${escapeHtml(g.buyerPhone || "Sin tel.")})</span>
                  ${waHref ? `<a href="${waHref}" target="_blank" rel="noopener" class="ml-2 text-xs font-black text-emerald-700 underline">WhatsApp</a>` : ""}
                </div>
                <span class="text-xs font-extrabold text-amber-900">⏱️ Vence en ${escapeHtml(minLeft)}</span>
              </div>
              <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p class="text-sm font-black text-[var(--green)]">
                  Números: ${nums.map((n) => `<span class="mr-1 inline-block rounded bg-white px-2 py-0.5 text-xs border border-amber-300">${n}</span>`).join("")}
                  <span class="ml-1 text-xs font-bold text-[var(--muted)]">(${total})</span>
                </p>
                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-admin-confirm="${escapeHtml(nums.join(","))}"
                    class="rounded-xl bg-[#22a95b] px-3 py-1.5 text-xs font-black text-white hover:brightness-110"
                  >
                    ✅ Confirmar pago
                  </button>
                  <button
                    type="button"
                    data-admin-release="${escapeHtml(nums.join(","))}"
                    class="rounded-xl border border-amber-400 bg-white px-3 py-1.5 text-xs font-black text-[var(--red)]"
                  >
                    Liberar
                  </button>
                </div>
              </div>
            </div>
          `;
        })
        .join("");
    }

    // Selector para marcar vendido manualmente (solo los no vendidos)
    const soldSet = new Set(sold.map((s) => s.number));
    el.adminManualNumber.innerHTML = ALL_NUMBERS.filter((n) => !soldSet.has(n))
      .map((n) => `<option value="${n}">${n}</option>`)
      .join("");

    // Vendidos
    if (sold.length === 0) {
      el.adminSoldList.innerHTML =
        '<p class="rounded-xl bg-white px-4 py-3 text-sm font-bold text-[var(--muted)]">Aún no hay números confirmados como vendidos.</p>';
    } else {
      const sortedSold = [...sold].sort(
        (a, b) => ALL_NUMBERS.indexOf(a.number) - ALL_NUMBERS.indexOf(b.number)
      );
      el.adminSoldList.innerHTML = `<div class="grid gap-2 sm:grid-cols-2">${sortedSold
        .map((s) => {
          const isConfirming = state.confirmReleaseKey === s.number;
          return `
            <div class="flex items-center justify-between gap-2 rounded-xl border border-[#e4c97d] bg-white px-3 py-2">
              <div class="min-w-0">
                <span class="inline-block rounded bg-[var(--green)] px-2 py-0.5 text-xs font-black text-white">${escapeHtml(s.number)}</span>
                <span class="ml-1.5 truncate text-xs font-extrabold text-[var(--ink)]">${escapeHtml(s.buyerName || "Manual")}</span>
                <span class="block text-[11px] font-bold text-[var(--muted)]">${escapeHtml(s.buyerPhone || "")} ${s.reservationCode ? "• " + escapeHtml(s.reservationCode) : ""}</span>
              </div>
              ${
                isConfirming
                  ? `<div class="flex gap-1">
                      <button type="button" data-admin-release="${escapeHtml(s.number)}" class="rounded-lg bg-[var(--red)] px-2 py-1 text-[11px] font-black text-white">Confirmar</button>
                      <button type="button" data-admin-cancel-release="1" class="rounded-lg border px-2 py-1 text-[11px] font-black">No</button>
                    </div>`
                  : `<button type="button" data-admin-ask-release="${escapeHtml(s.number)}" class="text-xs font-black text-[var(--red)] underline">Liberar</button>`
              }
            </div>
          `;
        })
        .join("")}</div>`;
    }
  }

  function openTutorialModal() {
    el.tutorialModal.classList.remove("hidden");
  }

  function closeTutorialModal() {
    el.tutorialModal.classList.add("hidden");
    try {
      localStorage.setItem(TUTORIAL_SEEN_KEY, "1");
    } catch {
      // Ignorar si el navegador bloquea localStorage
    }
  }

  el.btnOpenTutorial.addEventListener("click", openTutorialModal);
  el.btnCloseTutorial.addEventListener("click", closeTutorialModal);
  el.btnTutorialOk.addEventListener("click", closeTutorialModal);
  el.tutorialModal.addEventListener("click", (ev) => {
    if (ev.target === el.tutorialModal) closeTutorialModal();
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      closeTutorialModal();
      closeAdminModal();
    }
  });

  el.btnOpenAdmin.addEventListener("click", openAdminModal);
  el.btnCloseAdmin.addEventListener("click", closeAdminModal);
  el.adminModal.addEventListener("click", (ev) => {
    if (ev.target === el.adminModal) closeAdminModal();
  });

  el.adminLoginForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const pin = el.adminPinInput.value.trim();
    if (!pin) return;
    el.adminLoginError.classList.add("hidden");
    state.adminPin = pin;
    sessionStorage.setItem(ADMIN_PIN_SESSION_KEY, pin);
    await showAdminDashboard();
  });

  el.btnAdminRefresh.addEventListener("click", loadAdminList);

  el.btnAdminLogout.addEventListener("click", () => {
    state.adminPin = "";
    sessionStorage.removeItem(ADMIN_PIN_SESSION_KEY);
    el.adminPinInput.value = "";
    el.adminDashboard.classList.add("hidden");
    el.adminLoginForm.classList.remove("hidden");
  });

  el.adminDashboard.addEventListener("click", async (ev) => {
    const confirmBtn = ev.target.closest("button[data-admin-confirm]");
    if (confirmBtn) {
      const numbers = confirmBtn.dataset.adminConfirm.split(",").filter(Boolean);
      confirmBtn.disabled = true;
      try {
        await apiRequest("adminConfirm", { adminPin: state.adminPin, numbers });
        await loadAdminList();
      } catch (err) {
        el.adminFeedback.textContent = err.message;
      }
      return;
    }

    const releaseBtn = ev.target.closest("button[data-admin-release]");
    if (releaseBtn) {
      const numbers = releaseBtn.dataset.adminRelease.split(",").filter(Boolean);
      releaseBtn.disabled = true;
      state.confirmReleaseKey = null;
      try {
        await apiRequest("adminRelease", { adminPin: state.adminPin, numbers });
        await loadAdminList();
      } catch (err) {
        el.adminFeedback.textContent = err.message;
      }
      return;
    }

    const askBtn = ev.target.closest("button[data-admin-ask-release]");
    if (askBtn) {
      state.confirmReleaseKey = askBtn.dataset.adminAskRelease;
      renderAdminLists();
      return;
    }

    if (ev.target.closest("button[data-admin-cancel-release]")) {
      state.confirmReleaseKey = null;
      renderAdminLists();
    }
  });

  el.adminManualForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const num = el.adminManualNumber.value;
    if (!num) return;
    try {
      await apiRequest("adminConfirm", {
        adminPin: state.adminPin,
        numbers: [num],
        buyerName: el.adminManualName.value.trim(),
        buyerPhone: el.adminManualPhone.value.trim(),
      });
      el.adminManualName.value = "";
      el.adminManualPhone.value = "";
      await loadAdminList();
    } catch (err) {
      el.adminFeedback.textContent = err.message;
    }
  });

  /* ==================== Inicialización y Timers ==================== */
  function init() {
    el.nequiDisplay.textContent = CFG.NEQUI_DISPLAY;
    el.nequiWaLink.href = CFG.WHATSAPP_URL;

    if (isDemoMode()) {
      el.demoBanner.classList.remove("hidden");
    }

    renderSnow();
    renderGrid();
    renderSidebar();
    refreshNumbers(false);

    // Sincronización periódica y al volver a la pestaña
    setInterval(() => refreshNumbers(true), CFG.POLL_INTERVAL_MS);
    window.addEventListener("focus", () => refreshNumbers(true));

    // Reloj de cuenta regresiva cada segundo para la reserva activa
    setInterval(() => {
      if (!state.activeReservation) return;
      const expMs = Date.parse(state.activeReservation.expiresAt);
      if (!isNaN(expMs) && expMs <= Date.now()) {
        saveActiveReservation(null);
        refreshNumbers(false);
        return;
      }
      el.resCountdown.textContent = formatRemainingMMSS(state.activeReservation.expiresAt);
    }, 1000);

    // Permitir abrir directo con ?admin=1 o mostrar tutorial en la primera visita
    const isAdminUrl = new URLSearchParams(window.location.search).get("admin") === "1";
    if (isAdminUrl) {
      openAdminModal();
    } else {
      let seenTutorial = false;
      try {
        seenTutorial = localStorage.getItem(TUTORIAL_SEEN_KEY) === "1";
      } catch {
        seenTutorial = false;
      }
      if (!seenTutorial) {
        openTutorialModal();
      }
    }
  }

  init();
})();
