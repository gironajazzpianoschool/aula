/* ═══════════════════════════════════════════════════════════════════════════
   GJPS · STUDIO CHROMATIC TUNER PRO (apps/chromatic-tuner.js)
   Disposició inspirada en DaTuner + estètica GJPS (Dark / Blue / Sepia)
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.__gjChromaticTunerLoaded) return;
  window.__gjChromaticTunerLoaded = true;

  var mk = window.mk || function (tag, cls, text, parent) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== null && text !== undefined) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  };
  var L = window.L || function (ca, es) {
    return (document.documentElement.lang === "es" || (window.LS && window.LS.lang === "es")) ? es : ca;
  };
  var pad2 = window.pad2 || function (n) { return (n < 10 ? "0" : "") + n; };
  var t = window.t || function () { return { appsOpen: "Obre" }; };

  var NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  var audioCtx = null;
  var analyser = null;
  var micStream = null;
  var micSource = null;
  var micGain = null;
  var rafId = null;
  var isRunning = false;

  var a4Ref = 440;
  var autoMode = true;
  var lockedNoteMidi = null; // Quan és en mode MANUAL o bloquejat
  var isFrozen = false;      // Cadenat de congelació / bloqueig de nota
  var smoothCents = 0;
  var smoothFreq = 0;
  var lastDetectedMidi = 69; // A4 per defecte
  var candidateMidi = null;
  var candidateCount = 0;
  var dbFloor = 0;

  var __gjSavedTheme = null;
  var __gjThemes = [
    { val: "dark",  icon: "🌙", ca: "Fosc",     es: "Oscuro" },
    { val: "blue",  icon: "💧", ca: "Blau nit", es: "Azul noche" },
    { val: "sepia", icon: "☀️", ca: "Beix",     es: "Beige" }
  ];

  function currentThemeVal() {
    if (window.GJPSTheme && typeof window.GJPSTheme.get === "function") {
      return window.GJPSTheme.get() || "dark";
    }
    return document.documentElement.getAttribute("data-theme") || "dark";
  }

  function applyTunerTheme(val) {
    if (window.GJPSTheme && typeof window.GJPSTheme.set === "function") {
      window.GJPSTheme.set(val);
    } else {
      document.documentElement.setAttribute("data-theme", val);
    }
    if (window.GJPSTheme && typeof window.GJPSTheme.refresh === "function") {
      try { window.GJPSTheme.refresh(); } catch (e) {}
    }
    updateThemeBtnLabel();
  }

  function snapshotPageTheme() { __gjSavedTheme = currentThemeVal(); }
  function restorePageTheme() {
    if (__gjSavedTheme) {
      applyTunerTheme(__gjSavedTheme);
      __gjSavedTheme = null;
    }
  }

  /* ── ESTILS ─────────────────────────────────────────────────────────────── */
  mk("style", null, [
    "#gjTunerModal{display:none;position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.82);backdrop-filter:blur(6px);align-items:center;justify-content:center;padding:14px;}",
    "#gjTunerModal.on{display:flex;}",
    ".gjt-console{width:min(980px,96vw);max-height:94dvh;background:var(--card);color:var(--ink);border:1.5px solid var(--hair-2);border-radius:20px;box-shadow:0 28px 80px rgba(0,0,0,.75);padding:16px 20px;display:flex;flex-direction:column;gap:12px;overflow:hidden;box-sizing:border-box;}",
    ".gjt-top{display:flex;align-items:center;gap:8px;padding-bottom:10px;border-bottom:1px solid var(--hair-2);}",
    ".gjt-brand{flex:1 1 auto;min-width:0;font-size:12px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--gold);display:flex;align-items:center;gap:8px;flex-wrap:wrap;}",
    ".gjt-round-btn{width:34px;height:34px;min-width:34px;min-height:34px;padding:0;border-radius:50%;border:1px solid var(--hair-2);background:var(--bg);color:var(--ink);font-size:15px;display:grid;place-items:center;cursor:pointer;flex:0 0 34px;transition:border-color .15s,color .15s,transform .1s;}",
    ".gjt-round-btn:hover{border-color:var(--gold);color:var(--gold);}",
    ".gjt-subbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}",
    ".gjt-pill{border:1px solid var(--hair-2);background:var(--bg);color:var(--ink);border-radius:10px;padding:6px 10px;font-size:11.5px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px;transition:all .15s;}",
    ".gjt-pill:hover{border-color:var(--gold);}",
    ".gjt-pill.on{background:var(--gold);border-color:transparent;color:#111;}",
    "html[data-theme='sepia'] .gjt-pill.on,html[data-theme='blue'] .gjt-pill.on{color:#fff !important;}",
    ".gjt-sel{background:var(--bg);color:var(--ink);border:1px solid var(--hair-2);border-radius:9px;padding:5px 8px;font-size:11.5px;font-weight:700;cursor:pointer;}",

    /* Cos principal tipus DaTuner (3 columnes: dB esquerra | Nota centre | Notes veïnes dreta) */
    ".gjt-stage{flex:1 1 auto;min-height:290px;display:grid;grid-template-columns:68px minmax(0,1fr) 74px;gap:10px;align-items:stretch;background:var(--bg);border:1px solid var(--hair-2);border-radius:16px;padding:14px 12px;position:relative;overflow:hidden;}",

    /* Columna Esquerra: Escala vertical dB */
    ".gjt-db-col{display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;position:relative;padding:6px 0 6px 4px;user-select:none;}",
    ".gjt-db-track{position:absolute;left:4px;bottom:6px;width:10px;height:calc(100% - 12px);background:var(--card);border:1px solid var(--hair-2);border-radius:99px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;}",
    ".gjt-db-fill{width:100%;height:0%;background:var(--gold);transition:height .06s linear,background .15s;}",
    ".gjt-db-ticks{position:relative;z-index:2;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding-left:18px;font-size:11px;font-weight:800;color:var(--gold);font-variant-numeric:tabular-nums;}",

    /* Centre: Nota gegant + Octava + Estat */
    ".gjt-center{display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;text-align:center;user-select:none;}",
    ".gjt-status{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);margin-bottom:6px;min-height:16px;}",
    ".gjt-note-wrap{display:inline-flex;align-items:baseline;justify-content:center;line-height:1;position:relative;}",
    ".gjt-note-main{font-size:clamp(92px,16vw,148px);font-weight:900;letter-spacing:-.03em;color:var(--gold);transition:color .12s,text-shadow .12s;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;}",
    ".gjt-note-oct{font-size:clamp(30px,5vw,48px);font-weight:800;color:var(--gold);margin-left:6px;transform:translateY(10px);transition:color .12s;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;}",
    ".gjt-center.in-tune .gjt-note-main,.gjt-center.in-tune .gjt-note-oct{color:var(--ok) !important;text-shadow:0 0 28px rgba(57,217,138,.35);}",
    ".gjt-center.flat .gjt-note-main,.gjt-center.flat .gjt-note-oct{color:#4cc9f0 !important;}",
    ".gjt-center.sharp .gjt-note-main,.gjt-center.sharp .gjt-note-oct{color:#ff9800 !important;}",

    /* Columna Dreta: Escala cromàtica vertical de notes veïnes */
    ".gjt-neighbors{display:flex;flex-direction:column;justify-content:space-between;align-items:center;padding:4px 0;user-select:none;}",
    ".gjt-nb-item{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:18px;font-weight:800;color:var(--mut);opacity:.42;transition:all .12s;cursor:pointer;padding:2px 6px;border-radius:8px;}",
    ".gjt-nb-item:hover{opacity:.85;}",
    ".gjt-nb-item.near{opacity:.68;font-size:20px;}",
    ".gjt-nb-item.curr{opacity:1;font-size:25px;color:var(--ink);background:var(--card);border:1px solid var(--hair-2);padding:3px 9px;}",

    /* Franja inferior: Hz | Escala de cents (-50 -20 0 +20 +50) | Cents */
    ".gjt-meter-panel{background:var(--bg);border:1px solid var(--hair-2);border-radius:14px;padding:10px 14px 12px;display:flex;flex-direction:column;gap:8px;}",
    ".gjt-readouts{display:flex;align-items:center;justify-content:space-between;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:15px;font-weight:800;color:var(--gold);font-variant-numeric:tabular-nums;}",
    ".gjt-scale-wrap{position:relative;height:30px;display:flex;align-items:center;margin:0 8px;}",
    ".gjt-scale-line{width:100%;height:2px;background:var(--hair-2);position:relative;}",
    ".gjt-tick{position:absolute;top:-7px;width:2px;height:16px;background:var(--mut);transform:translateX(-50%);}",
    ".gjt-tick.zero{top:-11px;height:24px;width:2.5px;background:var(--ok);}",
    ".gjt-cursor{position:absolute;top:50%;left:50%;width:22px;height:18px;border-radius:4px 10px 10px 4px;background:var(--gold);transform:translate(-50%,-50%);transition:left .07s ease-out,background .12s;box-shadow:0 0 12px rgba(232,176,75,.5);}",
    ".gjt-cursor.in-tune{background:var(--ok) !important;border-radius:6px;box-shadow:0 0 14px rgba(57,217,138,.65);}",
    ".gjt-cursor.flat{background:#4cc9f0 !important;border-radius:10px 4px 4px 10px;}",
    ".gjt-cursor.sharp{background:#ff9800 !important;border-radius:4px 10px 10px 4px;}",
    ".gjt-scale-nums{position:relative;height:18px;margin:0 8px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:13px;font-weight:800;color:var(--gold);user-select:none;}",
    ".gjt-scale-nums span{position:absolute;transform:translateX(-50%);}",

    /* Barra d'accions inferior: AUTO/MANUAL + Micròfon + Cadenat */
    ".gjt-bottom{display:flex;align-items:center;justify-content:space-between;gap:10px;}",
    ".gjt-auto-badge{width:54px;height:54px;border-radius:50%;border:2px solid var(--gold);background:var(--bg);color:var(--gold);font-size:9.5px;font-weight:900;letter-spacing:.03em;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.15;cursor:pointer;flex:0 0 54px;transition:all .15s;}",
    ".gjt-auto-badge.manual{border-color:#4cc9f0;color:#4cc9f0;}",
    ".gjt-mic-btn{flex:1 1 auto;padding:13px 16px;border-radius:13px;border:none;background:var(--gold);color:#111;font-size:14px;font-weight:900;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;transition:all .15s;}",
    "html[data-theme='sepia'] .gjt-mic-btn:not(.running),html[data-theme='blue'] .gjt-mic-btn:not(.running){color:#fff !important;}",
    ".gjt-mic-btn.running{background:var(--danger,#e5484d);color:#fff !important;}",
    ".gjt-lock-btn{width:54px;height:54px;border-radius:14px;border:1.5px solid var(--hair-2);background:var(--bg);color:var(--mut);font-size:22px;display:grid;place-items:center;cursor:pointer;flex:0 0 54px;transition:all .15s;}",
    ".gjt-lock-btn.locked{border-color:var(--gold);color:var(--gold);background:rgba(232,176,75,.14);}",

    /* Modal d'instruccions */
    ".gjt-help-backdrop{display:none;position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.74);backdrop-filter:blur(4px);align-items:center;justify-content:center;padding:16px;}",
    ".gjt-help-backdrop.on{display:flex !important;}",
    ".gjt-help-box{width:min(540px,100%);max-height:86dvh;overflow-y:auto;background:var(--card);color:var(--ink);border:1.5px solid var(--gold);border-radius:16px;padding:18px 20px;box-shadow:0 24px 60px rgba(0,0,0,.65);display:flex;flex-direction:column;gap:12px;}",
    ".gjt-help-sec{background:var(--bg);border:1px solid var(--hair-2);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:6px;font-size:12.5px;line-height:1.48;}",
    ".gjt-help-sec strong{color:var(--gold);font-size:13px;}",

"@media (max-width:640px){",
    "  #gjTunerModal{padding:0 !important;}",
    "  .gjt-console{width:100vw !important;max-width:100vw !important;height:100dvh !important;max-height:100dvh !important;border-radius:0 !important;border:none !important;padding:calc(10px + env(safe-area-inset-top,0px)) 12px calc(14px + env(safe-area-inset-bottom,0px)) !important;}",
    "  .gjt-top{flex-wrap:nowrap !important;gap:5px !important;}",
    "  .gjt-brand{flex:1 1 auto !important;min-width:0 !important;flex-wrap:nowrap !important;white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important;font-size:10px !important;letter-spacing:.04em !important;}",
    "  .gjt-round-btn{width:30px !important;height:30px !important;min-width:30px !important;min-height:30px !important;flex:0 0 30px !important;font-size:13px !important;}",
    "  .gjt-stage{grid-template-columns:54px minmax(0,1fr) 60px;padding:10px 8px;}",
    "}"
  ].join(" "), document.head);

  /* ── CONSTRUCCIÓ DEL DOM ────────────────────────────────────────────────── */
  var oldTM = document.getElementById("gjTunerModal");
  if (oldTM) oldTM.remove();

  var tModal = mk("div", null, null, document.body);
  tModal.id = "gjTunerModal";

  var consoleBox = mk("div", "gjt-console", null, tModal);

  /* Capçalera */
  var topBar = mk("div", "gjt-top", null, consoleBox);
  mk("span", "gjt-brand", "🎚 GJPS · CHROMATIC TUNER PRO", topBar);

  /* Modal d'instruccions */
  var helpBackdrop = mk("div", "gjt-help-backdrop", null, document.body);
  var helpBox = mk("div", "gjt-help-box", null, helpBackdrop);
  var helpHead = mk("div", null, null, helpBox);
  helpHead.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;";
  var helpTitle = mk("span", null, "", helpHead);
  helpTitle.style.cssText = "font-size:15px;font-weight:800;";
  var btnHelpClose = mk("button", "gjt-round-btn", "✕", helpHead);
  btnHelpClose.type = "button";

  var sec1 = mk("div", "gjt-help-sec", null, helpBox);
  mk("strong", null, "1. " + L("Ús bàsic", "Uso básico"), sec1);
  mk("span", null, L(
    "Prem «Activa micròfon» i toca una nota. Al centre veuràs la nota i l'octava, a sota els Hz i la desviació en cents: quan el cursor arriba al 0 i la nota es posa verda, està afinada.",
    "Pulsa «Activar micrófono» y toca una nota. En el centro verás la nota y la octava, abajo los Hz y la desviación en cents: cuando el cursor llega al 0 y la nota se pone verde, está afinada."
  ), sec1);

  var sec2 = mk("div", "gjt-help-sec", null, helpBox);
  mk("strong", null, "2. " + L("Funcions avançades", "Funciones avanzadas"), sec2);
  mk("span", null, L(
    "Pots canviar el calibratge de La4 (440 Hz per defecte), prémer AUTO/MANUAL o clicar qualsevol nota de la columna dreta per fixar una nota objectiu, i usar el cadenat per bloquejar la lectura.",
    "Puedes cambiar la calibración de La4 (440 Hz por defecto), pulsar AUTO/MANUAL o hacer clic en cualquier nota de la columna derecha para fijar una nota objetivo, y usar el candado para bloquear la lectura."
  ), sec2);

  function closeHelp() {
    helpBackdrop.classList.remove("on");
    helpBackdrop.style.display = "none";
  }
  btnHelpClose.onclick = function (e) { if (e) e.stopPropagation(); closeHelp(); };
  helpBackdrop.onclick = function (e) { if (e.target === helpBackdrop) closeHelp(); };

  var btnHelp = mk("button", "gjt-round-btn", "i", topBar);
  btnHelp.type = "button";
  btnHelp.style.cssText = "font-style:italic;font-weight:800;";
  btnHelp.title = L("Instruccions", "Instrucciones");
  btnHelp.onclick = function (e) {
    if (e) e.stopPropagation();
    helpTitle.textContent = "ℹ " + L("Instruccions · Afinador Cromàtic", "Instrucciones · Afinador Cromático");
    helpBackdrop.style.display = "flex";
    helpBackdrop.classList.add("on");
  };

  var btnTheme = mk("button", "gjt-round-btn", "", topBar);
  btnTheme.type = "button";

  var btnClose = mk("button", "gjt-round-btn", "✕", topBar);
  btnClose.type = "button";

  function updateThemeBtnLabel() {
    var cur = currentThemeVal();
    var item = __gjThemes[0];
    for (var i = 0; i < __gjThemes.length; i++) {
      if (__gjThemes[i].val === cur) { item = __gjThemes[i]; break; }
    }
    btnTheme.textContent = item.icon;
    btnTheme.title = L(item.ca, item.es);
  }
  updateThemeBtnLabel();

  btnTheme.onclick = function () {
    var cur = currentThemeVal();
    var idx = 0;
    for (var i = 0; i < __gjThemes.length; i++) {
      if (__gjThemes[i].val === cur) { idx = i; break; }
    }
    applyTunerTheme(__gjThemes[(idx + 1) % __gjThemes.length].val);
  };

  /* Subbarra: Calibratge A4 + Sensibilitat */
  var subBar = mk("div", "gjt-subbar", null, consoleBox);
  var calWrap = mk("div", null, null, subBar);
  calWrap.style.cssText = "display:flex;align-items:center;gap:6px;";
  mk("span", null, "A4:", calWrap).style.cssText = "font-size:11px;font-weight:800;color:var(--mut);";
  var selA4 = mk("select", "gjt-sel", null, calWrap);
  for (var hz = 432; hz <= 448; hz++) {
    var optHz = mk("option", null, hz + " Hz", selA4);
    optHz.value = String(hz);
    if (hz === 440) optHz.selected = true;
  }
  selA4.onchange = function () { a4Ref = parseInt(this.value, 10) || 440; };

  var modeLabel = mk("span", null, "Chromatic · A4 = 440 Hz", subBar);
  modeLabel.style.cssText = "font-size:11px;font-weight:800;color:var(--mut);";
  selA4.addEventListener("change", function () {
    modeLabel.textContent = (autoMode ? "Auto" : "Manual") + " · A4 = " + a4Ref + " Hz";
  });

  /* Escenari principal (3 columnes tipus DaTuner) */
  var stage = mk("div", "gjt-stage", null, consoleBox);

  /* Columna 1: Mesurador vertical dB */
  var dbCol = mk("div", "gjt-db-col", null, stage);
  var dbTrack = mk("div", "gjt-db-track", null, dbCol);
  var dbFill = mk("div", "gjt-db-fill", null, dbTrack);
  var dbTicks = mk("div", "gjt-db-ticks", null, dbCol);
  ["15", "12", "9", "6", "3", "0"].forEach(function (v) {
    mk("span", null, v, dbTicks);
  });

  /* Columna 2: Nota central gegant + Octava */
  var centerCol = mk("div", "gjt-center", null, stage);
  var statusTxt = mk("div", "gjt-status", L("Prem el micròfon per començar", "Pulsa el micrófono para empezar"), centerCol);
  var noteWrap = mk("div", "gjt-note-wrap", null, centerCol);
  var noteMain = mk("div", "gjt-note-main", "A", noteWrap);
  var noteOct = mk("div", "gjt-note-oct", "4", noteWrap);

  /* Columna 3: Notes veïnes cromàtiques */
  var nbCol = mk("div", "gjt-neighbors", null, stage);

  function renderNeighbors(centerMidi) {
    nbCol.innerHTML = "";
    var offsets = [-2, -1, 0, 1, 2];
    offsets.forEach(function (off) {
      var m = Math.max(12, Math.min(119, centerMidi + off));
      var nName = NOTES[m % 12];
      var oct = Math.floor(m / 12) - 1;
      var cls = "gjt-nb-item" + (off === 0 ? " curr" : (Math.abs(off) === 1 ? " near" : ""));
      var item = mk("div", cls, nName + oct, nbCol);
      item.title = L("Fixa aquesta nota", "Fijar esta nota");
      item.onclick = function () {
        autoMode = false;
        lockedNoteMidi = m;
        lastDetectedMidi = m;
        updateAutoBtn();
        renderNeighbors(m);
        noteMain.textContent = nName;
        noteOct.textContent = String(oct);
      };
    });
  }
  renderNeighbors(69);

  /* Panell inferior: Hz + Regla de cents (-50 -20 0 +20 +50) + Cents */
  var meterPanel = mk("div", "gjt-meter-panel", null, consoleBox);
  var readouts = mk("div", "gjt-readouts", null, meterPanel);
  var hzOut = mk("span", null, "440.0 HZ", readouts);
  var centsOut = mk("span", null, "0.0 C", readouts);

  var scaleWrap = mk("div", "gjt-scale-wrap", null, meterPanel);
  var scaleLine = mk("div", "gjt-scale-line", null, scaleWrap);
  [
    { pct: 0,   cls: "gjt-tick" },
    { pct: 30,  cls: "gjt-tick" },
    { pct: 50,  cls: "gjt-tick zero" },
    { pct: 70,  cls: "gjt-tick" },
    { pct: 100, cls: "gjt-tick" }
  ].forEach(function (tk) {
    var tEl = mk("div", tk.cls, null, scaleLine);
    tEl.style.left = tk.pct + "%";
  });
  var cursorEl = mk("div", "gjt-cursor", null, scaleWrap);

  var scaleNums = mk("div", "gjt-scale-nums", null, meterPanel);
  [
    { pct: 2,  txt: "-50" },
    { pct: 30, txt: "-20" },
    { pct: 50, txt: "0" },
    { pct: 70, txt: "+20" },
    { pct: 98, txt: "+50" }
  ].forEach(function (lb) {
    var sEl = mk("span", null, lb.txt, scaleNums);
    sEl.style.left = lb.pct + "%";
  });

  /* Barra inferior: Botó circular AUTO/MANUAL | Estat del micròfon | Cadenat */
  var botBar = mk("div", "gjt-bottom", null, consoleBox);
  var btnAuto = mk("button", "gjt-auto-badge", "", botBar);
  btnAuto.type = "button";
  function updateAutoBtn() {
    btnAuto.classList.toggle("manual", !autoMode);
    btnAuto.innerHTML = autoMode
      ? "<span>AUTO</span><span style='opacity:.55;font-size:8px;'>MANUAL</span>"
      : "<span style='opacity:.55;font-size:8px;'>AUTO</span><span>MANUAL</span>";
    modeLabel.textContent = (autoMode ? "Auto" : "Manual") + " · A4 = " + a4Ref + " Hz";
  }
  updateAutoBtn();

  btnAuto.onclick = function () {
    autoMode = !autoMode;
    if (!autoMode && lockedNoteMidi === null) {
      lockedNoteMidi = lastDetectedMidi;
    }
    if (autoMode) {
      lockedNoteMidi = null;
    }
    updateAutoBtn();
  };

  statusTxt.style.cursor = "pointer";
  statusTxt.onclick = function () {
    if (!isRunning) startTuner();
  };

  var btnLock = mk("button", "gjt-lock-btn", "🔓", botBar);
  btnLock.type = "button";
  btnLock.title = L("Bloqueja / congela la lectura actual", "Bloquea / congela la lectura actual");
  btnLock.onclick = function () {
    isFrozen = !isFrozen;
    btnLock.classList.toggle("locked", isFrozen);
    btnLock.textContent = isFrozen ? "🔒" : "🔓";
    statusTxt.textContent = isFrozen
      ? L("Lectura bloquejada", "Lectura bloqueada")
      : (isRunning ? L("Escoltant...", "Escuchando...") : L("Iniciant micròfon...", "Iniciando micrófono..."));
  };

  /* ── DETECCIÓ DE PITCH (AUTOCORRELACIÓ AMB INTERPOLACIÓ PARABÒLICA) ───────── */
  function autoCorrelate(buf, sampleRate) {
    var SIZE = buf.length;
    var rms = 0;
    for (var i = 0; i < SIZE; i++) {
      var val = buf[i];
      rms += val * val;
    }
    rms = Math.sqrt(rms / SIZE);
    if (rms < 0.009) return { freq: -1, rms: rms };

    var r1 = 0, r2 = SIZE - 1, thres = 0.2;
    for (var j = 0; j < SIZE / 2; j++) {
      if (Math.abs(buf[j]) < thres) { r1 = j; break; }
    }
    for (var k = 1; k < SIZE / 2; k++) {
      if (Math.abs(buf[SIZE - k]) < thres) { r2 = SIZE - k; break; }
    }
    var trimmed = buf.slice(r1, r2);
    var cSize = trimmed.length;
    if (cSize < 32) return { freq: -1, rms: rms };

    var c = new Float32Array(cSize);
    for (var lag = 0; lag < cSize; lag++) {
      var sum = 0;
      for (var n = 0; n < cSize - lag; n++) {
        sum += trimmed[n] * trimmed[n + lag];
      }
      c[lag] = sum;
    }

    var d = 0;
    while (d < cSize - 1 && c[d] > c[d + 1]) d++;
    var maxval = -1, maxpos = -1;
    for (var m = d; m < cSize; m++) {
      if (c[m] > maxval) {
        maxval = c[m];
        maxpos = m;
      }
    }
    if (maxpos <= 0 || maxpos >= cSize - 1) return { freq: -1, rms: rms };

    var x1 = c[maxpos - 1], x2 = c[maxpos], x3 = c[maxpos + 1];
    var a = (x1 + x3 - 2 * x2) / 2;
    var b = (x3 - x1) / 2;
    var T0 = maxpos - (a ? b / (2 * a) : 0);
    var freq = sampleRate / T0;
    if (freq < 27 || freq > 4200) return { freq: -1, rms: rms };
    return { freq: freq, rms: rms };
  }

  var timeBuf = null;
  function tickTuner() {
    if (!isRunning || !analyser) return;
    analyser.getFloatTimeDomainData(timeBuf);
    var res = autoCorrelate(timeBuf, audioCtx.sampleRate);

    /* Actualització visual del nivell (dB) equilibrada */
    var dbVal = res.rms > 0 ? Math.max(0, Math.min(15, (20 * Math.log10(res.rms) + 64) * 0.35)) : 0;
    dbFloor = dbFloor * 0.72 + dbVal * 0.28;
    dbFill.style.height = Math.min(100, (dbFloor / 15) * 100).toFixed(1) + "%";

    if (!isFrozen && res.freq > 0) {
      smoothFreq = smoothFreq ? (smoothFreq * 0.78 + res.freq * 0.22) : res.freq;
      var exactMidi = 69 + 12 * (Math.log(smoothFreq / a4Ref) / Math.LN2);
      var rawMidi = Math.round(exactMidi);

      var targetMidi = lastDetectedMidi;
      if (!autoMode && lockedNoteMidi !== null) {
        targetMidi = lockedNoteMidi;
      } else {
        if (rawMidi === candidateMidi) {
          candidateCount++;
        } else {
          candidateMidi = rawMidi;
          candidateCount = 1;
        }
        if (candidateCount >= 4 || rawMidi === lastDetectedMidi) {
          targetMidi = rawMidi;
        }
      }
      lastDetectedMidi = targetMidi;

      var cents = (exactMidi - targetMidi) * 100;
      cents = Math.max(-50, Math.min(50, cents));
      smoothCents = smoothCents * 0.78 + cents * 0.22;

      var noteName = NOTES[((targetMidi % 12) + 12) % 12];
      var oct = Math.floor(targetMidi / 12) - 1;

      noteMain.textContent = noteName;
      noteOct.textContent = String(oct);
      hzOut.textContent = smoothFreq.toFixed(1) + " HZ";
      centsOut.textContent = (smoothCents >= 0 ? "+" : "") + smoothCents.toFixed(1) + " C";
      renderNeighbors(targetMidi);

      var pct = 50 + smoothCents; // -50 -> 0%, 0 -> 50%, +50 -> 100%
      cursorEl.style.left = Math.max(2, Math.min(98, pct)).toFixed(1) + "%";

      centerCol.classList.remove("in-tune", "flat", "sharp");
      cursorEl.classList.remove("in-tune", "flat", "sharp");
      if (Math.abs(smoothCents) <= 4.5) {
        centerCol.classList.add("in-tune");
        cursorEl.classList.add("in-tune");
        statusTxt.textContent = "✔ " + L("Afinat", "Afinado");
      } else if (smoothCents < 0) {
        centerCol.classList.add("flat");
        cursorEl.classList.add("flat");
        statusTxt.textContent = "♭ " + L("Massa baix (puja)", "Demasiado bajo (sube)");
      } else {
        centerCol.classList.add("sharp");
        cursorEl.classList.add("sharp");
        statusTxt.textContent = "♯ " + L("Massa alt (baixa)", "Demasiado alto (baja)");
      }
    } else if (!isFrozen && isRunning) {
      statusTxt.textContent = L("Escoltant... toca una nota", "Escuchando... toca una nota");
    }

    rafId = requestAnimationFrame(tickTuner);
  }

  var __startingTuner = false;
  var silentGain = null;

  function startTuner() {
    if (isRunning || __startingTuner) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      statusTxt.textContent = L("Micròfon no disponible (cal HTTPS)", "Micrófono no disponible (requiere HTTPS)");
      return;
    }
    __startingTuner = true;
    statusTxt.textContent = L("Demanant accés al micròfon...", "Solicitando acceso al micrófono...");

    var AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (AudioCtxClass && (!audioCtx || audioCtx.state === "closed")) {
      try { audioCtx = new AudioCtxClass(); } catch (e) {}
    }
    if (audioCtx && (audioCtx.state === "suspended" || audioCtx.state === "interrupted")) {
      try { audioCtx.resume().catch(function () {}); } catch (e) {}
    }

    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      __startingTuner = false;
      if (!tModal.classList.contains("on")) {
        stream.getTracks().forEach(function (tr) { tr.stop(); });
        return;
      }
      if (micStream) {
        micStream.getTracks().forEach(function (tr) { tr.stop(); });
      }
      micStream = stream;

      if (AudioCtxClass && (!audioCtx || audioCtx.state === "closed")) {
        audioCtx = new AudioCtxClass();
      }
      var resumeP = (audioCtx.state === "suspended" || audioCtx.state === "interrupted")
        ? audioCtx.resume().catch(function () {})
        : Promise.resolve();

      return resumeP.then(function () {
        if (micSource) { try { micSource.disconnect(); } catch (e) {} micSource = null; }
        if (micGain) { try { micGain.disconnect(); } catch (e) {} micGain = null; }
        if (silentGain) { try { silentGain.disconnect(); } catch (e) {} silentGain = null; }

        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 4096;
        analyser.smoothingTimeConstant = 0.25;
        timeBuf = new Float32Array(analyser.fftSize);

        micSource = audioCtx.createMediaStreamSource(stream);
        micGain = audioCtx.createGain ? audioCtx.createGain() : null;
        if (micGain) {
          micGain.gain.value = 1.0;
          micSource.connect(micGain);
          micGain.connect(analyser);
        } else {
          micSource.connect(analyser);
        }

        /* Imprescindible a iPadOS/Safari perquè el gràfic d'àudio processi el micròfon */
        if (audioCtx.createGain && audioCtx.destination) {
          silentGain = audioCtx.createGain();
          silentGain.gain.value = 0;
          analyser.connect(silentGain);
          silentGain.connect(audioCtx.destination);
        }

        isRunning = true;
        smoothFreq = 0;
        smoothCents = 0;
        statusTxt.textContent = L("Escoltant... toca una nota", "Escuchando... toca una nota");
        if (rafId) cancelAnimationFrame(rafId);
        tickTuner();
      });
    }).catch(function (err) {
      __startingTuner = false;
      var code = (err && err.name) ? " (" + err.name + ")" : "";
      statusTxt.textContent = L("Permís de micròfon denegat o bloquejat", "Permiso de micrófono denegado o bloqueado") + code;
    });
  }

  function stopTuner() {
    isRunning = false;
    __startingTuner = false;
    candidateMidi = null;
    candidateCount = 0;
    try { if (rafId) { cancelAnimationFrame(rafId); rafId = null; } } catch (e) {}
    try { if (micSource) { micSource.disconnect(); } } catch (e) {}
    micSource = null;
    try { if (micGain) { micGain.disconnect(); } } catch (e) {}
    micGain = null;
    try { if (silentGain) { silentGain.disconnect(); } } catch (e) {}
    silentGain = null;
    try {
      if (micStream && typeof micStream.getTracks === "function") {
        micStream.getTracks().forEach(function (tr) {
          try { tr.stop(); } catch (err) {}
        });
      }
    } catch (e) {}
    micStream = null;
    try { if (dbFill && dbFill.style) dbFill.style.height = "0%"; } catch (e) {}
    try {
      if (statusTxt) statusTxt.textContent = L("Micròfon aturat", "Micrófono detenido");
    } catch (e) {}
  }

  var __gjTunerWakeLock = null;
  function requestTunerWakeLock() {
    try {
      if ("wakeLock" in navigator && navigator.wakeLock && typeof navigator.wakeLock.request === "function") {
        if (__gjTunerWakeLock) return;
        navigator.wakeLock.request("screen").then(function (lock) {
          __gjTunerWakeLock = lock;
          if (lock && typeof lock.addEventListener === "function") {
            lock.addEventListener("release", function () { __gjTunerWakeLock = null; });
          }
        }).catch(function () {});
      }
    } catch (e) {}
  }
  function releaseTunerWakeLock() {
    try {
      if (__gjTunerWakeLock && typeof __gjTunerWakeLock.release === "function") {
        __gjTunerWakeLock.release().catch(function () {});
      }
    } catch (e) {}
    __gjTunerWakeLock = null;
  }
  document.addEventListener("visibilitychange", function () {
    if (!tModal.classList.contains("on")) return;
    if (document.visibilityState === "visible") {
      requestTunerWakeLock();
      if (!isRunning) startTuner();
    } else {
      releaseTunerWakeLock();
    }
  });

  function openTunerModal() {
    snapshotPageTheme();
    updateThemeBtnLabel();
    candidateMidi = null;
    candidateCount = 0;
    smoothFreq = 0;
    smoothCents = 0;
    if (tModal) {
      tModal.style.removeProperty("display");
      tModal.classList.add("on");
    }
    requestTunerWakeLock();
    startTuner();
  }

  function closeTunerModal() {
    try { closeHelp(); } catch (e) {}
    try { stopTuner(); } catch (e) {}
    try { releaseTunerWakeLock(); } catch (e) {}
    try { restorePageTheme(); } catch (e) {}
    try {
      if (tModal) {
        if (tModal.classList) tModal.classList.remove("on");
        tModal.style.setProperty("display", "none", "important");
      }
    } catch (e) {}
  }
  btnClose.style.position = "relative";
  btnClose.style.zIndex = "20";
  btnClose.style.pointerEvents = "auto";
  btnClose.onclick = function (e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    closeTunerModal();
  };
  btnClose.addEventListener("click", function (e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    closeTunerModal();
  }, true);
  btnClose.addEventListener("touchend", function (e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    closeTunerModal();
  }, { passive: false, capture: true });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (helpBackdrop.classList.contains("on")) closeHelp();
      else if (tModal.classList.contains("on")) closeTunerModal();
    }
  });

/* ── REGISTRE A APPS ────────────────────────────────────────────────────── */
  var tunerAppEntry = {
    e: "logo",
    kind: "tuner",
    n: { ca: "AFINADOR CROMÀTIC PRO", es: "AFINADOR CROMÁTICO PRO" },
    d: {
      ca: "Afinador cromàtic d'alta precisió en temps real amb lectura en Hz i cents, escala visual, calibratge A4, mode Auto/Manual i bloqueig de nota.",
      es: "Afinador cromático de alta precisión en tiempo real con lectura en Hz y cents, escala visual, calibración A4, modo Auto/Manual y bloqueo de nota."
    }
  };

  function ensureTunerInApps() {
    var arr = (typeof APPS !== "undefined" && Array.isArray(APPS))
      ? APPS
      : (Array.isArray(window.APPS) ? window.APPS : null);
    if (!arr) return;
    if (!arr.some(function (x) { return x && x.kind === "tuner"; })) {
      arr.push(tunerAppEntry);
    }
  }

  function wireTunerCards() {
    var list = (typeof APPS !== "undefined" && Array.isArray(APPS))
      ? APPS
      : (Array.isArray(window.APPS) ? window.APPS : []);
    var gridApps = document.querySelector("#appsView .appgrid");
    if (!gridApps) return;
    gridApps.querySelectorAll(".appcard[data-appkey]").forEach(function (c) {
      var key = c.dataset.appkey;
      var o = (window.OV && window.OV.am && window.OV.am[key]) || {};
      var idx = parseInt(key, 10);
      var base = (!isNaN(idx) && list[idx]) ? list[idx] : {};
      var kind = o.kind || base.kind || "app";
      var btn = c.querySelector(".appgo");
      if (!btn) return;
      if (kind === "tuner") {
        btn.disabled = false;
        btn.style.opacity = "1";
        btn.textContent = t().appsOpen;
        btn.onclick = function (e) {
          if (e) e.preventDefault();
          openTunerModal();
        };
      }
    });
  }

  function installRenderAppsHook() {
    if (typeof window.renderApps === "function" && !window.renderApps.__gjTunerHook) {
      var _prevRenderApps = window.renderApps;
      window.renderApps = function () {
        ensureTunerInApps();
        var res = _prevRenderApps.apply(this, arguments);
        wireTunerCards();
        return res;
      };
      window.renderApps.__gjTunerHook = true;
    }
  }

  ensureTunerInApps();
  installRenderAppsHook();
  wireTunerCards();

  window.addEventListener("DOMContentLoaded", function () {
    ensureTunerInApps();
    installRenderAppsHook();
    wireTunerCards();
  });

  window.addEventListener("load", function () {
    ensureTunerInApps();
    installRenderAppsHook();
    wireTunerCards();
  });

  if (typeof window.render === "function" && !window.render.__gjTunerAppsHook) {
    var _prevRender = window.render;
    window.render = function () {
      ensureTunerInApps();
      installRenderAppsHook();
      var res = _prevRender.apply(this, arguments);
      wireTunerCards();
      return res;
    };
    window.render.__gjTunerAppsHook = true;
  }

  try { if (typeof window.renderApps === "function") window.renderApps(); } catch (e) {}
})();