/* ═══════════════════════════════════════════════════════════════════════════
   GJPS · METRÒNOM PRO (apps/metronome-pro.js)
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.__gjMetroProLoaded) return;
  window.__gjMetroProLoaded = true;

  var mk = window.mk || function (tag, cls, text, parent) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== null && text !== undefined) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  };

  function getMetroLang() {
    try {
      if (window.LS && typeof window.LS.lang === "string" && window.LS.lang) {
        return window.LS.lang.toLowerCase().indexOf("es") === 0 ? "es" : "ca";
      }
      if (typeof window.lang === "string" && window.lang) {
        return window.lang.toLowerCase().indexOf("es") === 0 ? "es" : "ca";
      }
      if (typeof window.curLang === "string" && window.curLang) {
        return window.curLang.toLowerCase().indexOf("es") === 0 ? "es" : "ca";
      }
      var lsLang = localStorage.getItem("gjps_lang") || localStorage.getItem("lang") || "";
      if (lsLang) {
        return lsLang.toLowerCase().indexOf("es") === 0 ? "es" : "ca";
      }
      var htmlLang = (document.documentElement.getAttribute("lang") || document.documentElement.lang || "").toLowerCase();
      if (htmlLang.indexOf("es") === 0) return "es";
      var bodyLang = (document.body && (document.body.getAttribute("data-lang") || document.body.lang) || "").toLowerCase();
      if (bodyLang.indexOf("es") === 0) return "es";
    } catch (e) {}
    return "ca";
  }

  var L = function (ca, es) {
    var lang = getMetroLang();
    try {
      if (document.documentElement.lang !== lang) {
        document.documentElement.lang = lang;
      }
    } catch (e) {}
    return lang === "es" ? es : ca;
  };

  var pad2 = window.pad2 || function (n) { return (n < 10 ? "0" : "") + n; };
  var t = window.t || function () { return { appsOpen: L("Obre", "Abrir") }; };

  /* ── 5. METRÒNOM PRO CONSOLA 3D (PULSACIÓ + COMPOSTOS + AMALGAMA PROG) ─── */
  var audioCtx = null, isPlaying = false, bpm = 100, beats = 4, denom = 4, beatUnit = "q", subdiv = 1, soundKit = "beep";
  var accents = [1, 1, 1, 1];
  var randomMutePct = 0;
  var randomMuteGradual = false;
  var randomMuteOnsetSec = 30;
  var currentLiveMutePct = 0;
  var playStartAudioTime = 0;
  var completedBars = 0;
  var currentStep = 0, nextNoteTime = 0, lookaheadTimer = null;
  var tapTimes = [], trainerOn = false, trainerStep = 2, trainerBars = 4, introBarsOn = true, introStepsLeft = 0, barCounter = 0, roundCounter = 1, swingMode = false;
  var polyOn = false, polyA = 3, polyB = 2, polyTimers = [];
  var amalgOn = false, amalgCount = 3, amalgIdx = 0, amalgRepCounter = 1;
  var expandedAmalgSlot = -1;
  var amalgBars = [
    { n: 4, d: 4, reps: 1, accents: [2, 1, 1, 1] },
    { n: 9, d: 8, reps: 1, accents: [2, 1, 1, 2, 1, 1, 2, 1, 1] },
    { n: 7, d: 8, reps: 1, accents: [2, 1, 1, 1, 2, 1, 1] },
    { n: 3, d: 4, reps: 1, accents: [2, 1, 1] }
  ];

  var trTimer = null, trSec = 0;
  var swTimer = null, swSec = 0, swOn = false;

  var gradualOptions = [
    { sec: 15, lbl: "15s" },
    { sec: 30, lbl: "30s" },
    { sec: 60, lbl: "1 min" },
    { sec: 120, lbl: "2 min" },
    { sec: 180, lbl: "3 min" },
    { sec: 300, lbl: "5 min" },
    { sec: 420, lbl: "7 min" },
    { sec: 600, lbl: "10 min" }
  ];

  function formatGradualDuration(sec) {
    for (var i = 0; i < gradualOptions.length; i++) {
      if (gradualOptions[i].sec === sec) return gradualOptions[i].lbl;
    }
    if (sec % 60 === 0) return (sec / 60) + " min";
    return sec + "s";
  }

  /* ── OCULTAR CONTROLS DE MODE EDICIÓ / RODA DENTADA DE LA PÀGINA PARE ───── */
  var __gjHiddenEditEls = [];
  var editSelectors = [
    "[data-edit-mode]",
    "[data-editor-ui]",
    "[data-page-editor]",
    ".edit-mode-bar",
    ".edit-controls",
    ".editor-toolbar",
    ".gj-edit-controls",
    ".gj-edit-bar",
    "#editToolbar",
    "#editorBar",
    "#adminFab",
    "#editFab",
    ".admin-fab",
    ".edit-fab",
    ".settings-fab"
  ].join(",");

  function hideHostPageEditControls() {
    restoreHostPageEditControls();
    try {
      document.documentElement.classList.add("gjm-hide-host-edit");
      var seen = new Set();
      function hideEl(el) {
        if (!el || seen.has(el)) return;
        if (el.id === "gjMetroModal") return;
        if (el.closest && (el.closest("#gjMetroModal") || el.closest(".gjm-help-backdrop"))) return;
        seen.add(el);
        __gjHiddenEditEls.push({ el: el, prevDisp: el.style.display, prevVis: el.style.visibility });
        el.style.setProperty("display", "none", "important");
        el.style.setProperty("visibility", "hidden", "important");
      }

      document.querySelectorAll(editSelectors).forEach(hideEl);

      // També amaguem botons/barres flotants d'edició/configuració (p. ex. la roda dentada fixa a baix a la dreta)
      document.querySelectorAll("body > button, body > div, body > aside, body > nav").forEach(function (el) {
        if (el.id === "gjMetroModal" || el.classList.contains("gjm-help-backdrop")) return;
        var cs = window.getComputedStyle(el);
        if (cs.position !== "fixed") return;
        var idCls = ((el.id || "") + " " + (typeof el.className === "string" ? el.className : "")).toLowerCase();
        var aria = (el.getAttribute("aria-label") || el.title || "").toLowerCase();
        var txt = (el.textContent || "").trim();
        var isEditOrGear = /edit|admin|config|setting|gear|fab|editor|edici/.test(idCls + " " + aria) ||
                           txt === "⚙" || txt === "⚙️" || txt === "✎" || txt === "✏" ||
                           (el.querySelector && el.querySelector("svg") && (parseInt(cs.right, 10) <= 48 && parseInt(cs.bottom, 10) <= 48));
        if (isEditOrGear) hideEl(el);
      });
    } catch (e) {}
  }

  function restoreHostPageEditControls() {
    try {
      document.documentElement.classList.remove("gjm-hide-host-edit");
      __gjHiddenEditEls.forEach(function (item) {
        if (item && item.el) {
          item.el.style.display = item.prevDisp || "";
          item.el.style.visibility = item.prevVis || "";
        }
      });
    } catch (e) {}
    __gjHiddenEditEls = [];
  }

  function unitFromDenom(d) {
    var den = parseInt(d, 10) || 4;
    if (den === 2) return "h";
    if (den === 8) return "e";
    if (den === 16) return "s";
    return "q";
  }

  function getBarNumCount(item) {
    return Math.max(1, parseInt(item && item.n, 10) || 4);
  }

  function defaultAmalgAccents(nCount) {
    var arr = [];
    for (var k = 0; k < nCount; k++) {
      if (k === 0) {
        arr.push(2);
      } else if (nCount === 7 && k === 4) {
        arr.push(2);
      } else if ((nCount === 9 || nCount === 12) && k % 3 === 0) {
        arr.push(2);
      } else {
        arr.push(1);
      }
    }
    return arr;
  }

  function ensureAmalgBarAccents(item, nCount) {
    if (!item) return defaultAmalgAccents(nCount);
    if (!Array.isArray(item.accents) || item.accents.length !== nCount) {
      item.accents = defaultAmalgAccents(nCount);
    }
    return item.accents.slice();
  }

  var stBar = mk("style", null, [
    "html.gjm-hide-host-edit [data-edit-mode],html.gjm-hide-host-edit [data-editor-ui],html.gjm-hide-host-edit [data-page-editor],html.gjm-hide-host-edit .edit-mode-bar,html.gjm-hide-host-edit .edit-controls,html.gjm-hide-host-edit .editor-toolbar,html.gjm-hide-host-edit .gj-edit-controls,html.gjm-hide-host-edit .gj-edit-bar,html.gjm-hide-host-edit #adminFab,html.gjm-hide-host-edit #editFab,html.gjm-hide-host-edit .admin-fab,html.gjm-hide-host-edit .edit-fab,html.gjm-hide-host-edit .settings-fab{display:none !important;visibility:hidden !important;}",
    "#gjMetroModal{display:none;position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.82);backdrop-filter:blur(6px);align-items:center;justify-content:center;padding:12px;}",
    "#gjMetroModal.on{display:flex !important;}",
    ".gjm-console{width:min(1040px,96vw);max-height:95dvh;overflow-y:auto;background:var(--card);color:var(--ink);border:1.5px solid var(--hair-2);border-radius:20px;box-shadow:0 28px 80px rgba(0,0,0,.75);padding:16px 20px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;}",
    ".gjm-top{display:flex;align-items:center;gap:8px;padding-bottom:9px;border-bottom:1px solid var(--hair-2);min-width:0;}",
    ".gjm-brand{flex:1 1 auto;min-width:0;overflow:hidden;font-size:12px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--gold);display:flex;align-items:center;gap:8px;flex-wrap:wrap;}",
    ".gjm-brand-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;}",
    ".gjm-close{width:34px;height:34px;min-width:34px;min-height:34px;padding:0;border-radius:50%;border:1px solid var(--hair-2);background:var(--bg);color:var(--ink);font-size:15px;display:grid;place-items:center;cursor:pointer;flex:0 0 34px;transition:border-color .15s,color .15s;}",
    ".gjm-desk{display:grid;grid-template-columns:1fr 1.15fr;gap:15px;align-items:start;}",
    ".gjm-col{display:flex;flex-direction:column;gap:10px;min-width:0;}",
    ".gjm-beats{display:flex;flex-direction:column;justify-content:center;gap:8px;align-items:center;min-height:58px;}",
    ".gjm-beats.two-rows{height:118px;min-height:118px;justify-content:center;}",
    ".gjm-beats-row{display:flex;justify-content:center;gap:8px;align-items:center;flex-wrap:nowrap;}",
    ".gjm-pad{width:54px;height:54px;border-radius:16px;border:2px solid var(--hair-2);background:var(--bg);color:var(--ink);font-size:19px;font-weight:800;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;transition:transform .07s,background .07s,border-color .12s,box-shadow .12s;user-select:none;flex:0 0 auto;}",
    ".gjm-pad small{font-size:8.5px;letter-spacing:.08em;opacity:.7;font-weight:800;}",
    ".gjm-pad[data-acc='2']{border-color:var(--gold);color:var(--gold);}",
    ".gjm-pad[data-acc='0']{opacity:.38;border-style:dashed;}",
    ".gjm-pad.active{transform:scale(1.1);background:var(--gold);color:#111;border-color:var(--gold);opacity:1 !important;box-shadow:0 0 22px rgba(232,176,75,.65);}",
    ".gjm-pad.active small{color:#111;opacity:1;}",
    ".gjm-pad.intro-beat.active{background:#4cc9f0;border-color:#4cc9f0;color:#062029;box-shadow:0 0 20px rgba(76,201,240,.75);}",
    ".gjm-bpm-box{width:100%;max-width:100%;box-sizing:border-box;background:var(--bg);border:1px solid var(--hair-2);border-radius:16px;padding:14px 16px;display:flex;flex-direction:column;gap:8px;}",
    ".gjm-bpm-row{display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:center;}",
    ".gjm-step{width:40px;height:40px;border-radius:12px;border:1px solid var(--hair-2);background:var(--card);color:var(--ink);font-size:20px;font-weight:700;cursor:pointer;display:grid;place-items:center;flex:0 0 40px;}",
    ".gjm-step:hover{border-color:var(--gold);color:var(--gold);}",
    ".gjm-big{font-size:clamp(42px,5.6vw,58px);font-weight:900;line-height:1;letter-spacing:-.03em;color:var(--gold);font-variant-numeric:tabular-nums;}",
    ".gjm-tempo-lbl{font-size:10.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);margin-top:3px;}",
    ".gjm-slider{width:100%;accent-color:var(--gold);cursor:pointer;height:6px;}",
    ".gjm-actions{display:grid;grid-template-columns:1.35fr 1fr;gap:10px;}",
    ".gjm-play{padding:12px 14px;border-radius:13px;border:none;background:var(--gold);color:#111;font-size:13.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;}",
    ".gjm-play.running{background:var(--danger,#e5484d);color:#fff !important;}",
    ".gjm-tap{padding:12px 12px;border-radius:13px;border:1px solid var(--hair-2);background:var(--bg);color:var(--ink);font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;cursor:pointer;}",
    ".gjm-tap:hover{border-color:var(--gold);color:var(--gold);}",
    ".gjm-card{background:var(--bg);border:1px solid var(--hair-2);border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:7px;}",
    ".gjm-clbl{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);}",
    ".gjm-pills{display:flex;flex-wrap:wrap;gap:6px;}",
    ".gjm-pill{border:1px solid var(--hair-2);background:var(--card);color:var(--ink);border-radius:9px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;transition:all .12s;}",
    ".gjm-pill:hover{border-color:var(--gold);}",
    ".gjm-pill.on{background:var(--gold);border-color:transparent;color:#111;font-weight:800;}",
    ".gjm-tr-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}",
    ".gjm-sel{background:var(--card);color:var(--ink);border:1px solid var(--hair-2);border-radius:8px;padding:5px 8px;font-size:12px;font-weight:700;cursor:pointer;}",
    ".gjm-foot{background:var(--bg);border:1px solid var(--hair-2);border-radius:12px;padding:8px 12px;}",
    ".gjm-rm-panel{display:none;flex-direction:column;gap:6px;padding-top:6px;border-top:1px dashed var(--hair-2);}",
    ".gjm-rm-panel.on{display:flex;}",
    ".gjm-rm-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;font-weight:800;}",
    ".gjm-rm-pct{color:var(--gold);font-variant-numeric:tabular-nums;font-size:12.5px;}",
    ".gjm-rm-controls-row{display:flex;align-items:center;gap:4px;flex-wrap:nowrap;width:100%;}",
    ".gjm-rm-presets{display:flex;align-items:center;gap:3px;flex:1 1 auto;min-width:0;}",
    ".gjm-rm-preset-btn{padding:4px 4px !important;font-size:10px !important;flex:1 1 0;min-width:0;text-align:center;border-radius:7px !important;}",
    ".gjm-rm-grad-group{display:flex;align-items:center;gap:4px;flex:0 0 auto;}",
    ".gjm-rm-grad-btn{padding:4px 7px !important;font-size:10px !important;white-space:nowrap;border-radius:7px !important;}",
    ".gjm-rm-grad-sel{padding:3px 5px !important;font-size:10.5px !important;border-radius:7px !important;}",
    ".gjm-rm-close{display:none;}",
    ".gjm-bar-badge{font-size:11px;font-weight:800;letter-spacing:.04em;padding:4px 10px;border-radius:99px;background:rgba(232,176,75,.14);border:1px solid var(--gold);color:var(--gold);display:none;font-variant-numeric:tabular-nums;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;box-sizing:border-box;}",
    ".gjm-bar-badge.on{display:inline-flex;align-items:center;gap:5px;}",
    ".gjm-bar-badge.intro{background:rgba(76,201,240,.16);border-color:#4cc9f0;color:#4cc9f0;}",
    ".gjm-bar-badge.amalg{background:rgba(140,82,255,.18);border-color:#8c52ff;color:#c9b3ff;}",
    ".gjm-bar-badge.warn{background:rgba(255,152,0,.22);border-color:#ff9800;color:#ffb74d;animation:gjmBlink .45s ease-in-out infinite alternate;}",
    "@keyframes gjmBlink{from{opacity:1;}to{opacity:.45;}}",
    ".gjm-bpm-box.bump{border-color:var(--ok) !important;box-shadow:0 0 24px rgba(57,217,138,.45) !important;transition:box-shadow .15s,border-color .15s;}",
    ".gjm-poly-beats{display:none;justify-content:center;gap:8px;flex-wrap:wrap;align-items:center;margin-top:-2px;}",
    ".gjm-poly-beats.on{display:flex;}",
    ".gjm-ppad{width:34px;height:34px;border-radius:10px;border:1.5px solid rgba(76,201,240,.45);background:var(--bg);color:#4cc9f0;font-size:12px;font-weight:800;display:grid;place-items:center;transition:transform .07s,background .07s;}",
    ".gjm-ppad.active{transform:scale(1.18);background:#4cc9f0;color:#062029 !important;box-shadow:0 0 16px rgba(76,201,240,.7);}",
    ".gjm-amalg-box{display:none;position:absolute;top:calc(100% + 6px);left:0;right:0;z-index:50;background:var(--card);border:1.5px solid #8c52ff;border-radius:14px;padding:12px;box-shadow:0 18px 44px rgba(0,0,0,.78);flex-direction:column;gap:8px;box-sizing:border-box;}",
    ".gjm-amalg-box.on{display:flex;}",
    ".gjm-amalg-slots{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;width:100%;box-sizing:border-box;}",
    "@media (max-width:540px){.gjm-amalg-slots{grid-template-columns:repeat(2,minmax(0,1fr));}}",
    ".gjm-slot{background:var(--card);border:1px solid var(--hair-2);border-radius:9px;padding:7px 6px;display:flex;flex-direction:column;gap:5px;align-items:center;min-width:0;width:100%;box-sizing:border-box;}",
    ".gjm-slot.active-bar{border-color:#8c52ff;box-shadow:0 0 12px rgba(140,82,255,.35);}",
    ".gjm-slot-lbl{font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);}",
    ".gjm-slot-sel{display:flex;align-items:center;justify-content:center;gap:2px;width:100%;min-width:0;}",
    ".gjm-slot-sel .gjm-sel{min-width:0;max-width:100%;}",
    ".gjm-slot-foot-btn{width:100%;margin-top:2px;box-sizing:border-box;}",
    ".gjm-slot-foot-btn .gjm-pill{padding:4px 6px !important;font-size:10px !important;width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center;}",
    ".gjm-slot-editor{width:100%;background:var(--bg);border:1px solid rgba(140,82,255,.55);border-radius:10px;padding:8px;margin-top:4px;display:flex;flex-direction:column;gap:7px;box-sizing:border-box;}",
    ".gjm-slot-editor-top{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;}",
    ".gjm-slot-beats{display:flex;flex-wrap:wrap;gap:5px;justify-content:center;}",
    ".gjm-mini-pad{min-width:38px;height:38px;padding:2px 6px;border-radius:9px;border:1.5px solid var(--hair-2);background:var(--card);color:var(--ink);font-size:12px;font-weight:800;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1;cursor:pointer;user-select:none;}",
    ".gjm-mini-pad small{font-size:7.5px;letter-spacing:.05em;opacity:.8;}",
    ".gjm-mini-pad[data-acc='2']{border-color:var(--gold);color:var(--gold);}",
    ".gjm-mini-pad[data-acc='0']{opacity:.38;border-style:dashed;}",
    ".gjm-close:hover{border-color:var(--gold);color:var(--gold);}",
    "#gjMetroModal .gjm-top .gjm-brand{flex:1 1 auto;min-width:0;}",
    "#gjMetroModal .gjm-theme-btn{position:static !important;width:34px !important;height:34px !important;min-width:34px !important;min-height:34px !important;padding:0 !important;border-radius:50% !important;flex:0 0 34px !important;font-size:15px !important;line-height:1 !important;}",
    "#gjMetroModal .gjm-theme-btn.gjm-theme-cycle{margin-left:auto;margin-right:8px;}",
    "html[data-theme='sepia'] .gjm-pill.on,html[data-theme='blue'] .gjm-pill.on{background:var(--gold);border-color:transparent;color:#fff !important;}",
    "html[data-theme='sepia'] .gjm-play:not(.running),html[data-theme='blue'] .gjm-play:not(.running){color:#fff !important;}",
    "html[data-theme='sepia'] .gjm-pad.active,html[data-theme='blue'] .gjm-pad.active{background:var(--gold);color:#fff !important;opacity:1 !important;}",
    "html[data-theme='sepia'] .gjm-pad.active small,html[data-theme='blue'] .gjm-pad.active small{color:#fff !important;}",
    ".gjm-help-backdrop{display:none;position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.72);backdrop-filter:blur(4px);align-items:center;justify-content:center;padding:16px;}",
    ".gjm-help-backdrop.on{display:flex !important;}",
    ".gjm-help-box{width:min(760px,94vw);max-height:92dvh;overflow-y:auto;background:var(--card);color:var(--ink);border:1.5px solid var(--gold);border-radius:16px;padding:14px 18px;box-shadow:0 24px 60px rgba(0,0,0,.65);display:flex;flex-direction:column;gap:8px;box-sizing:border-box;}",
    ".gjm-help-top{display:flex;align-items:center;justify-content:space-between;gap:10px;}",
    ".gjm-help-title{font-size:14.5px;font-weight:800;letter-spacing:.02em;}",
    ".gjm-help-sec{background:var(--bg);border:1px solid var(--hair-2);border-radius:11px;padding:9px 13px;display:flex;flex-direction:column;gap:4px;font-size:12px;line-height:1.38;}",
    ".gjm-help-sec strong{color:var(--gold);font-size:12.5px;}",
    /* Tablet i escriptori: mateixa estructura de 2 columnes amb Random Mute sota BPM/accions */
    "@media (min-width:641px) and (max-width:1180px){#gjMetroModal{padding:10px 2vw;}#gjMetroModal .gjm-console{width:97vw;max-width:none;max-height:96vh;padding:16px 18px;gap:11px;}#gjMetroModal .gjm-desk{grid-template-columns:1fr 1.15fr;gap:14px;}#gjMetroModal .gjm-pad{width:52px;height:52px;border-radius:15px;font-size:18px;}#gjMetroModal .gjm-bpm-box{padding:14px 16px;}#gjMetroModal .gjm-big{font-size:clamp(44px,5.8vw,58px);}#gjMetroModal .gjm-play,#gjMetroModal .gjm-tap{padding:12px;font-size:13.5px;}#gjMetroModal .gjm-pill{padding:6px 6px;font-size:11.5px;}#gjMetroModal .gjm-pills .gjm-pill[style*='flex:1.8']{font-size:10.5px !important;padding:6px 8px !important;white-space:nowrap !important;min-width:96px !important;}}",
    /* Smartphone */
    "@media (max-width:640px){",
    "  #gjMetroModal{padding:0 !important;align-items:stretch !important;justify-content:flex-start !important;background:var(--card) !important;overscroll-behavior:none;overflow-x:hidden !important;touch-action:pan-y;width:100vw !important;max-width:100vw !important;left:0 !important;right:0 !important;}",
    "  #gjMetroModal .gjm-console{width:100% !important;max-width:100% !important;min-height:100dvh !important;height:100dvh !important;max-height:100dvh !important;border-radius:0 !important;border:none !important;box-shadow:none !important;padding:calc(6px + env(safe-area-inset-top,0px)) 10px calc(8px + env(safe-area-inset-bottom,0px)) !important;overflow-y:auto;overflow-x:hidden !important;touch-action:pan-y;-webkit-overflow-scrolling:touch;box-sizing:border-box;gap:5px;align-items:stretch !important;justify-content:flex-start !important;}",
    "  #gjMetroModal .gjm-top{gap:5px !important;padding-bottom:5px !important;}",
    "  #gjMetroModal .gjm-brand{gap:5px !important;font-size:10.5px !important;letter-spacing:.04em !important;flex-wrap:nowrap !important;}",
    "  #gjMetroModal .gjm-brand-title{flex:0 1 auto !important;max-width:118px !important;}",
    "  #gjMetroModal .gjm-bar-badge{font-size:9.5px !important;padding:2px 7px !important;max-width:112px !important;flex:0 1 auto !important;}",
    "  #gjMetroModal .gjm-desk{display:flex;flex-direction:column;gap:5px;width:100% !important;max-width:100% !important;align-items:stretch !important;}",
    "  #gjMetroModal .gjm-col{gap:5px;}",
    "  #gjMetroModal .gjm-beats{min-height:40px !important;gap:4px !important;}",
    "  #gjMetroModal .gjm-beats.two-rows{height:88px !important;min-height:88px !important;}",
    "  #gjMetroModal .gjm-beats-row{gap:5px !important;}",
    "  #gjMetroModal .gjm-pad{width:40px !important;height:40px !important;border-radius:11px !important;font-size:14px !important;gap:0 !important;}",
    "  #gjMetroModal .gjm-pad small{font-size:7px !important;}",
    "  #gjMetroModal .gjm-bpm-box{padding:7px 11px !important;gap:4px !important;border-radius:11px !important;}",
    "  #gjMetroModal .gjm-big{font-size:34px !important;}",
    "  #gjMetroModal .gjm-tempo-lbl{font-size:9px !important;margin-top:1px !important;}",
    "  #gjMetroModal .gjm-step{width:32px !important;height:32px !important;flex:0 0 32px !important;font-size:15px !important;}",
    "  #gjMetroModal .gjm-play,#gjMetroModal .gjm-tap{padding:8px 9px !important;font-size:11px !important;border-radius:10px !important;}",
    "  #gjMetroModal .gjm-card{padding:6px 8px !important;gap:4px !important;border-radius:10px !important;}",
    "  #gjMetroModal .gjm-col,#gjMetroModal .gjm-bpm-box,#gjMetroModal .gjm-bpm-row,#gjMetroModal .gjm-card,#gjMetroModal .gjm-actions,#gjMetroModal .gjm-beats{width:100% !important;max-width:100% !important;box-sizing:border-box !important;}",
    "  #gjMetroModal .gjm-theme-btn{width:30px !important;height:30px !important;min-width:30px !important;min-height:30px !important;flex:0 0 30px !important;font-size:13px !important;}",
    "  #gjMetroModal .gjm-theme-btn.gjm-theme-cycle{margin-right:3px !important;}",
    "  #gjMetroModal .gjm-close{width:30px !important;height:30px !important;min-width:30px !important;min-height:30px !important;flex:0 0 30px !important;font-size:13px !important;}",
    "  #gjMetroModal .gjm-pill{white-space:nowrap;font-size:10px;padding:4px 6px;min-width:0;}",
    "  #gjMetroModal .gjm-rm-panel.on{display:flex;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483100;width:min(340px,92vw);background:var(--card);border:1.5px solid var(--gold);border-radius:16px;padding:14px 16px;gap:10px;box-shadow:0 24px 64px rgba(0,0,0,.85);}",
    "  #gjMetroModal .gjm-rm-controls-row{flex-wrap:wrap;gap:6px;}",
    "  #gjMetroModal .gjm-rm-presets{width:100%;}",
    "  #gjMetroModal .gjm-rm-grad-group{width:100%;justify-content:space-between;}",
    "  #gjMetroModal .gjm-rm-close{display:inline-flex;align-items:center;justify-content:center;padding:3px 8px;font-size:11px;border-radius:8px;border:1px solid var(--hair-2);background:var(--bg);color:var(--ink);cursor:pointer;}",
    "  .gjm-poly-sw-row{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:6px;align-items:stretch;}",
    "  .gjm-sw-mini{display:flex;flex-direction:column;justify-content:space-between;gap:4px;overflow:hidden;max-width:100%;}",
    "  .gjm-sw-mini-top{display:flex;align-items:center;justify-content:space-between;gap:4px;min-width:0;width:100%;flex-wrap:wrap;}",
    "  .gjm-sw-mini-btns{display:flex;gap:5px;width:100%;}",
    "  .gjm-sw-mini-btns .gjm-pill{flex:1 1 0;text-align:center;}",
    "}",
    "@media (max-width:640px){#gjMetroModal .gjm-col,#gjMetroModal .gjm-bpm-box,#gjMetroModal .gjm-card,#gjMetroModal .gjm-actions{width:100% !important;max-width:100% !important;box-sizing:border-box !important;}}",
    "@media (min-width:641px){",
    "  .gjm-poly-sw-row{display:flex;flex-direction:column;gap:8px;}",
    "  .gjm-sw-mini{display:flex;align-items:center;justify-content:space-between;gap:8px;}",
    "  .gjm-sw-mini-btns{display:flex;gap:8px;}",
    "}"
  ].join(" "), document.head);

  function closeMetroAudio() {
    try {
      if (audioCtx && typeof audioCtx.close === "function" && audioCtx.state !== "closed") {
        audioCtx.close().catch(function () {});
      }
    } catch (e) {}
    audioCtx = null;
  }

  function initAudio() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if ((!audioCtx || audioCtx.state === "closed") && Ctx) {
      audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state !== "running" && typeof audioCtx.resume === "function") {
      try { return audioCtx.resume(); } catch (e) {}
    }
    return Promise.resolve();
  }

  function triggerPolyTone(time, isFirst) {
    if (!audioCtx) return;
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(isFirst ? 1320 : 1046, time);
    osc.frequency.exponentialRampToValueAtTime(isFirst ? 880 : 720, time + 0.055);
    gain.gain.setValueAtTime(isFirst ? 0.38 : 0.26, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(time); osc.stop(time + 0.065);
  }

  function triggerSound(time, level, isSub) {
    if (!audioCtx || level === 0) return;
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();

    osc.type = "sine";
    var bf = (level === 2) ? 1150 : (isSub ? 580 : 780);
    var bv = (level === 2) ? 0.38 : (isSub ? 0.14 : 0.24);
    osc.frequency.setValueAtTime(bf, time);
    gain.gain.setValueAtTime(bv, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(time); osc.stop(time + 0.055);
  }

  function tempoName(b) {
    if (b < 60) return "Largo";
    if (b < 76) return "Adagio";
    if (b < 108) return "Andante / Medium";
    if (b < 132) return "Moderato / Swing";
    if (b < 168) return "Allegro";
    return "Presto / Up-Tempo";
  }

  var oldMM = document.getElementById("gjMetroModal");
  if (oldMM) oldMM.remove();

  var mModal = mk("div", null, null, document.body);
  mModal.id = "gjMetroModal";

  var consoleBox = mk("div", "gjm-console", null, mModal);

  var mTop = mk("div", "gjm-top", null, consoleBox);
  var brandBox = mk("span", "gjm-brand", null, mTop);
  var brandTitle = mk("span", "gjm-brand-title", "⏱ GJPS · STUDIO METRONOME PRO", brandBox);
  var amalgBadge = mk("span", "gjm-bar-badge amalg", "", brandBox);
  var barBadge = mk("span", "gjm-bar-badge", "", brandBox);
  barBadge.style.cssText = "max-width:164px;justify-content:center;box-sizing:border-box;white-space:nowrap;";
  var roundBadge = mk("span", "gjm-bar-badge", "", brandBox);
  roundBadge.style.cssText = "max-width:104px;justify-content:center;box-sizing:border-box;white-space:nowrap;";
  var trTimeBadge = mk("span", "gjm-bar-badge", "", brandBox);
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

  function applyMetroTheme(val) {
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
      applyMetroTheme(__gjSavedTheme);
      __gjSavedTheme = null;
    }
  }

  var helpBackdrop = mk("div", "gjm-help-backdrop", null, document.body);
  var helpBox = mk("div", "gjm-help-box", null, helpBackdrop);
  var helpTop = mk("div", "gjm-help-top", null, helpBox);
  var helpTitle = mk("span", "gjm-help-title", "ℹ " + L("Instruccions · Metrònom Pro", "Instrucciones · Metrónomo Pro"), helpTop);
  var btnHelpClose = mk("button", "gjm-close", "✕", helpTop);
  btnHelpClose.type = "button";

  var secBasic = mk("div", "gjm-help-sec", null, helpBox);
  var secBasicTitle = mk("strong", null, "1. " + L("Ús bàsic (dia a dia)", "Uso básico (día a día)"), secBasic);
  var secBasicText = mk("span", null, L(
    "Tria el BPM (o fes servir Tap Tempo), el numerador i la figura de denominador, i clica els cercles per alternar entre normal (ON), accentuat (ACC) o silenciat (MUT). En els compassos compostos la pulsació acostuma a agrupar més d'una figura de denominador (per exemple, tres corxeres en un 6/8). També pots activar el Mode estudi per apujar el BPM progressivament cada X compassos (amb +2 compassos d'entrada opcional).",
    "Elige el BPM (o usa Tap Tempo), el numerador y la figura de denominador, y pulsa los círculos para alternar entre normal (ON), acentuado (ACC) o silenciado (MUT). En los compases compuestos la pulsación suele agrupar más de una figura de denominador (por ejemplo, tres corcheas en un 6/8). También puedes activar el Modo estudio para subir el BPM progresivamente cada X compases (con +2 compases de entrada opcional)."
  ), secBasic);

  var secPro = mk("div", "gjm-help-sec", null, helpBox);
  var secProTitle = mk("strong", null, "2. " + L("Nivell pro i amalgames", "Nivel pro y amalgamas"), secPro);
  var secProText = mk("span", null, L(
    "Combina Subdivisió (incloent Swing), Polirítmia creuada i Amalgama (fins a 4 blocs de compassos encadenats amb configuració estàtica d'accents per bloc i repeticions seguides ×N per a estructures i frases irregulars, compatibles amb el Mode estudi).",
    "Combina Subdivisión (incluido Swing), Polirritmia cruzada y Amalgama (hasta 4 bloques de compases encadenados con configuración estática de acentos por bloque y repeticiones seguidas ×N para estructuras y frases irregulares, compatibles con el Modo estudio)."
  ), secPro);

  var secMetric = mk("div", "gjm-help-sec", null, helpBox);
  var secMetricTitle = mk("strong", null, "3. " + L("Compàs i mètrica", "Compás y métrica"), secMetric);
  var secMetricText = mk("span", null, L(
    "El numerador i el denominador només indiquen la quantitat i la figura del compàs; la mètrica és l'organització natural dels accents i pulsacions tal com la percebem en escoltar la música.",
    "El numerador y el denominador solo indican la cantidad y la figura del compás; la métrica es la organización natural de los acentos y pulsos tal como la percibimos al escuchar la música."
  ), secMetric);

  var secRandomMute = mk("div", "gjm-help-sec", null, helpBox);
  var secRandomMuteTitle = mk("strong", null, "4. " + L("Random Mute i Gradual", "Random Mute y Gradual"), secRandomMute);
  var secRandomMuteText = mk("span", null, L(
    "Escull un percentatge (0 % – 100 %) de pulsacions actives per silenciar aleatòriament a partir del segon compàs (el primer compàs sempre sona complet). Amb Gradual actiu, el percentatge comença al 0 % i puja progressivament fins al valor triat dins el temps seleccionat (fins a 10 minuts).",
    "Elige un porcentaje (0 % – 100 %) de pulsos activos para silenciar aleatoriamente a partir del segundo compás (el primer compás siempre suena completo). Con Gradual activo, el porcentaje empieza en el 0 % y sube progresivamente hasta el valor elegido dentro del tiempo seleccionado (hasta 10 minutos)."
  ), secRandomMute);

  function closeHelpModal() {
    helpBackdrop.classList.remove("on");
    helpBackdrop.style.display = "none";
  }
  btnHelpClose.onclick = function (e) { if (e) e.stopPropagation(); closeHelpModal(); };
  helpBackdrop.onclick = function (e) { if (e.target === helpBackdrop) closeHelpModal(); };

  var btnHelp = mk("button", "gjm-close gjm-theme-btn", "i", mTop);
  btnHelp.type = "button";
  btnHelp.style.fontStyle = "italic";
  btnHelp.style.fontWeight = "800";
  btnHelp.title = L("Instruccions", "Instrucciones");
  btnHelp.setAttribute("aria-label", L("Instruccions", "Instrucciones"));
  btnHelp.onclick = function (e) {
    if (e) e.stopPropagation();
    syncMetroLang();
    helpBackdrop.style.display = "flex";
    helpBackdrop.classList.add("on");
  };

  var btnTheme = mk("button", "gjm-close gjm-theme-btn gjm-theme-cycle", "", mTop);
  btnTheme.type = "button";

  var btnClose = mk("button", "gjm-close", "✕", mTop);
  btnClose.type = "button";

  function updateThemeBtnLabel() {
    var cur = currentThemeVal();
    var idx = 0;
    for (var i = 0; i < __gjThemes.length; i++) {
      if (__gjThemes[i].val === cur) { idx = i; break; }
    }
    var item = __gjThemes[idx];
    btnTheme.textContent = item.icon;
    btnTheme.title = L(item.ca, item.es);
    btnTheme.setAttribute("aria-label", L(item.ca, item.es));
  }
  updateThemeBtnLabel();

  btnTheme.onclick = function () {
    var cur = currentThemeVal();
    var idx = 0;
    for (var i = 0; i < __gjThemes.length; i++) {
      if (__gjThemes[i].val === cur) { idx = i; break; }
    }
    var next = __gjThemes[(idx + 1) % __gjThemes.length];
    applyMetroTheme(next.val);
  };

  var desk = mk("div", "gjm-desk", null, consoleBox);

  /* ── COLUMNA ESQUERRA ── */
  var colLeft = mk("div", "gjm-col", null, desk);
  var meterBar = mk("div", null, null, colLeft);
  meterBar.style.cssText = "display:flex;align-items:center;justify-content:center;min-height:20px;";
  var meterReadout = mk("span", null, "", meterBar);
  meterReadout.style.cssText = "font-size:11px;font-weight:800;padding:2px 9px;border-radius:999px;border:1px solid var(--hair-2);background:var(--card);color:var(--gold);font-variant-numeric:tabular-nums;";

  function formatRealMeter() {
    if (amalgOn && amalgBars[amalgIdx]) {
      var curB = amalgBars[amalgIdx];
      var totalReps = curB.reps || 1;
      var repTag = totalReps > 1 ? (" (" + amalgRepCounter + "/" + totalReps + ")") : "";
      return curB.n + "/" + curB.d + repTag;
    }
    var dNum = beatUnit === "e" ? 8 : (beatUnit === "s" ? 16 : (beatUnit === "h" ? 2 : 4));
    if (beatUnit === "dq") {
      return (beats * 3) + "/8";
    }
    return beats + "/" + dNum;
  }

  function updateMeterBadge() {
    if (!meterReadout) return;
    meterReadout.textContent = L("Compàs: ", "Compás: ") + formatRealMeter();
  }

  var padsHost = mk("div", "gjm-beats", null, colLeft);
  var polyPadsHost = mk("div", "gjm-poly-beats", null, colLeft);

  var bpmBox = mk("div", "gjm-bpm-box", null, colLeft);
  var bpmRow = mk("div", "gjm-bpm-row", null, bpmBox);
  var btnMinus = mk("button", "gjm-step", "−", bpmRow); btnMinus.type = "button";
  var bpmMid = mk("div", null, null, bpmRow);
  var bigBpm = mk("div", "gjm-big", "100", bpmMid);
  var tempoLbl = mk("div", "gjm-tempo-lbl", "Andante / Medium", bpmMid);
  var btnPlus = mk("button", "gjm-step", "+", bpmRow); btnPlus.type = "button";

  var slider = mk("input", "gjm-slider", null, bpmBox);
  slider.type = "range"; slider.min = "35"; slider.max = "240"; slider.value = "100";

  var actRow = mk("div", "gjm-actions", null, colLeft);
  var btnPlay = mk("button", "gjm-play", "▶ " + L("Inicia", "Iniciar"), actRow); btnPlay.type = "button";
  var btnTap = mk("button", "gjm-tap", "👆 Tap Tempo", actRow); btnTap.type = "button";

  /* Targeta Random Mute: sota BPM/accions en PC i tablet, i visible en mòbil */
  var c5 = mk("div", "gjm-card", null, colLeft);
  var rmTopRow = mk("div", "gjm-tr-row", null, c5);
  rmTopRow.style.justifyContent = "space-between";
  var rmLbl = mk("span", "gjm-clbl", L("Silenci aleatori de pulsacions", "Silencio aleatorio de pulsos"), rmTopRow);
  var btnRandomMute = mk("button", "gjm-pill", "🎲 Random Mute: 0%", rmTopRow);
  btnRandomMute.type = "button";
  btnRandomMute.style.cssText = "padding:5px 9px;font-size:11px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";

  function updateRandomMuteButtonLabel() {
    var durLbl = formatGradualDuration(randomMuteOnsetSec);
    if (randomMuteGradual) {
      var liveVal = isPlaying ? Math.round(currentLiveMutePct) : 0;
      btnRandomMute.textContent = "🎲 Random: " + liveVal + "% → " + randomMutePct + "% · 📈 " + durLbl;
    } else {
      btnRandomMute.textContent = "🎲 Random Mute: " + randomMutePct + "%";
    }
    btnRandomMute.classList.toggle("on", randomMutePct > 0 || randomMuteGradual);
  }

  var rmPanel = mk("div", "gjm-rm-panel", null, c5);
  var rmHead = mk("div", "gjm-rm-head", null, rmPanel);
  var rmDesc = mk("span", null, L("Percentatge de silenci", "Porcentaje de silencio"), rmHead);
  var rmHeadRight = mk("div", null, null, rmHead);
  rmHeadRight.style.cssText = "display:flex;align-items:center;gap:8px;";
  var rmPctLbl = mk("span", "gjm-rm-pct", "0%", rmHeadRight);
  var btnRmClose = mk("button", "gjm-rm-close", "✕", rmHeadRight);
  btnRmClose.type = "button";
  btnRmClose.title = L("Tanca", "Cerrar");

  var rmSlider = mk("input", "gjm-slider", null, rmPanel);
  rmSlider.type = "range";
  rmSlider.min = "0";
  rmSlider.max = "100";
  rmSlider.step = "1";
  rmSlider.value = "0";

  /* Fila única compacta amb presets reduïts (0%..100%) + botó Gradual + selector de temps */
  var rmControlsRow = mk("div", "gjm-rm-controls-row", null, rmPanel);
  var rmPresets = mk("div", "gjm-rm-presets", null, rmControlsRow);
  var presetBtns = [];
  [0, 25, 50, 75, 100].forEach(function (pctVal) {
    var pb = mk("button", "gjm-pill gjm-rm-preset-btn" + (pctVal === 0 ? " on" : ""), pctVal + "%", rmPresets);
    pb.type = "button";
    pb.onclick = function () { setRandomMute(pctVal); };
    presetBtns.push({ btn: pb, pct: pctVal });
  });

  var rmGradGroup = mk("div", "gjm-rm-grad-group", null, rmControlsRow);
  var btnGradual = mk("button", "gjm-pill gjm-rm-grad-btn", "📈 Gradual: OFF", rmGradGroup);
  btnGradual.type = "button";
  var selGradSec = mk("select", "gjm-sel gjm-rm-grad-sel", null, rmGradGroup);
  gradualOptions.forEach(function (gOpt) {
    var optG = mk("option", null, gOpt.lbl, selGradSec);
    optG.value = String(gOpt.sec);
    if (gOpt.sec === 30) optG.selected = true;
  });
  selGradSec.onchange = function () {
    randomMuteOnsetSec = parseInt(this.value, 10) || 30;
    updateRandomMuteButtonLabel();
  };
  btnGradual.onclick = function () {
    randomMuteGradual = !randomMuteGradual;
    btnGradual.classList.toggle("on", randomMuteGradual);
    btnGradual.textContent = randomMuteGradual ? "📈 Gradual: ON" : "📈 Gradual: OFF";
    updateRandomMuteButtonLabel();
  };

  function setRandomMute(val) {
    randomMutePct = Math.max(0, Math.min(100, parseInt(val, 10) || 0));
    rmSlider.value = String(randomMutePct);
    rmPctLbl.textContent = randomMutePct + "%";
    updateRandomMuteButtonLabel();
    presetBtns.forEach(function (item) {
      item.btn.classList.toggle("on", item.pct === randomMutePct);
    });
  }

  btnRandomMute.onclick = function () {
    rmPanel.classList.toggle("on");
  };
  btnRmClose.onclick = function () {
    rmPanel.classList.remove("on");
  };
  rmSlider.oninput = function () {
    setRandomMute(parseInt(this.value, 10) || 0);
  };

  /* ── COLUMNA DRETA ── */
  var colRight = mk("div", "gjm-col", null, desk);

  /* Card 1: Configuració de numerador i denominador + Amalgama / Ritmes progressius */
  var c1 = mk("div", "gjm-card", null, colRight);
  c1.style.position = "relative";
  var meterLbl = mk(
    "span",
    "gjm-clbl",
    L("Configurar numerador i denominador", "Configurar numerador y denominador"),
    c1
  );
  var metersRow = mk("div", "gjm-pills", null, c1);

  var simpleUnit = "q";
  var isNarrowUnit = window.matchMedia && window.matchMedia("(max-width:640px)").matches;
  [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13].forEach(function (num) {
    var pb = mk("button", "gjm-pill" + (num === 4 ? " on" : ""), String(num), metersRow);
    pb.type = "button";
    pb.style.cssText = isNarrowUnit
      ? "flex:1 0 14%;min-width:34px;padding:7px 4px;font-size:12px;text-align:center;"
      : "min-width:28px;padding:6px 5px;font-size:11.5px;flex:0 0 auto;";
    pb.onclick = function () {
      if (amalgOn) {
        amalgOn = false;
        amalgRepCounter = 1;
        expandedAmalgSlot = -1;
        btnAmalg.classList.remove("on");
        amalgBox.classList.remove("on");
        amalgBadge.classList.remove("on");
      }
      beats = num; beatUnit = simpleUnit;
      if (beatUnit === "dq") denom = 8;
      else if (beatUnit === "e") denom = 8;
      else if (beatUnit === "s") denom = 16;
      else if (beatUnit === "h") denom = 2;
      else denom = 4;
      resetAccentsFor(beats);
      metersRow.querySelectorAll(".gjm-pill[data-num]").forEach(function (x) { x.classList.toggle("on", x === pb); });
      paintPads();
      updateMeterBadge();
    };
    pb.setAttribute("data-num", String(num));
  });

  var unitRow = mk("div", "gjm-pills", null, c1);
  var unitBtnItems = [];
  [
    { u: "q", ca: "♩ Negra", es: "♩ Negra" },
    { u: "e", ca: isNarrowUnit ? "♪ Corx." : "♪ Corxera", es: isNarrowUnit ? "♪ Corch." : "♪ Corchea" },
    { u: "s", ca: isNarrowUnit ? "♬ Semi." : "♬ Semicorxera", es: isNarrowUnit ? "♬ Semi." : "♬ Semicorchea" }
  ].forEach(function (uf) {
    var ub = mk("button", "gjm-pill" + (uf.u === "q" ? " on" : ""), L(uf.ca, uf.es), unitRow);
    ub.type = "button";
    ub.style.cssText = "flex:1 1 auto;padding:4px 7px;font-size:10.5px;white-space:nowrap;";
    ub.onclick = function () {
      simpleUnit = uf.u;
      if (!amalgOn) {
        beatUnit = simpleUnit;
        if (beatUnit === "dq") denom = 8;
        else if (beatUnit === "e") denom = 8;
        else if (beatUnit === "s") denom = 16;
        else if (beatUnit === "h") denom = 2;
        else denom = 4;
      }
      unitRow.querySelectorAll(".gjm-pill").forEach(function (x) { x.classList.toggle("on", x === ub); });
      updateMeterBadge();
    };
    unitBtnItems.push({ btn: ub, ca: uf.ca, es: uf.es });
  });

  var btnAmalg = mk("button", "gjm-pill", "🔀 Amalgama · PROG", metersRow);
  btnAmalg.type = "button";
  btnAmalg.style.cssText = isNarrowUnit
    ? "flex:1 1 auto;padding:7px 10px;font-size:11px;letter-spacing:.03em;border-color:rgba(140,82,255,.65);"
    : "flex:0 0 auto;padding:6px 10px;font-size:11px;letter-spacing:.04em;border-color:rgba(140,82,255,.65);";

  var amalgBox = mk("div", "gjm-amalg-box", null, c1);
  var amalgTop = mk("div", "gjm-tr-row", null, amalgBox);
  var amalgTitleLbl = mk("span", null, "🔀 " + L("Mètrica additiva · Seqüència:", "Métrica aditiva · Secuencia:"), amalgTop);
  amalgTitleLbl.style.cssText = "font-size:10.5px;color:#c9b3ff;font-weight:800;";
  var selAmalgLen = mk("select", "gjm-sel", null, amalgTop);
  [2, 3, 4].forEach(function (cnt) {
    var o = mk("option", null, cnt + " " + L("blocs", "bloques"), selAmalgLen);
    o.value = String(cnt);
    o.setAttribute("data-cnt", String(cnt));
    if (cnt === 3) o.selected = true;
  });
  var amalgSlotsRow = mk("div", "gjm-amalg-slots", null, amalgBox);
  var amalgSlotEditorHost = mk("div", null, null, amalgBox);
  var slotEls = [];

  function shouldReserveTwoRows() {
    if (beats >= 7) return true;
    if (amalgOn) {
      for (var i = 0; i < amalgCount; i++) {
        if (amalgBars[i] && getBarNumCount(amalgBars[i]) >= 7) return true;
      }
    }
    return false;
  }

  function applyAmalgBar(idx) {
    var item = amalgBars[idx] || { n: 4, d: 4, reps: 1, accents: null };
    if (!amalgBars[idx]) amalgBars[idx] = item;
    if (!item.reps || item.reps < 1) item.reps = 1;
    var numCount = getBarNumCount(item);
    beats = numCount;
    denom = parseInt(item.d, 10) || 4;
    beatUnit = unitFromDenom(denom);
    var fullAccs = ensureAmalgBarAccents(item, numCount);
    accents = [];
    for (var b = 0; b < beats; b++) {
      accents.push(fullAccs[b] !== undefined ? fullAccs[b] : 1);
    }
    paintPads();
    slotEls.forEach(function (el, k) { el.classList.toggle("active-bar", k === idx); });
    if (amalgOn) {
      var repTxt = item.reps > 1 ? (" [" + amalgRepCounter + "/" + item.reps + "]") : "";
      var badgeTxt = "🔀 " + (idx + 1) + "/" + amalgCount + " · " + item.n + "/" + item.d + repTxt;
      amalgBadge.classList.add("on");
      amalgBadge.textContent = badgeTxt;
      amalgBadge.title = badgeTxt;
    } else {
      amalgBadge.title = "";
    }
    updateMeterBadge();
  }

  function paintSlotStaticEditor() {
    amalgSlotEditorHost.innerHTML = "";
    if (expandedAmalgSlot < 0 || expandedAmalgSlot >= amalgCount) return;

    var idx = expandedAmalgSlot;
    var item = amalgBars[idx];
    if (!item) return;

    var numCount = getBarNumCount(item);
    var barAccs = ensureAmalgBarAccents(item, numCount);

    var ed = mk("div", "gjm-slot-editor", null, amalgSlotEditorHost);

    var topBar = mk("div", "gjm-slot-editor-top", null, ed);
    var edTitle = mk("span", null, "🎛 " + L("Bloc ", "Bloque ") + (idx + 1) + " (" + item.n + "/" + item.d + ") · " + L("Accents", "Acentos"), topBar);
    edTitle.style.cssText = "font-size:10px;font-weight:800;color:#c9b3ff;";

    var btnCloseEd = mk("button", "gjm-pill", "✕", topBar);
    btnCloseEd.type = "button";
    btnCloseEd.style.cssText = "padding:2px 6px;font-size:10px;";
    btnCloseEd.onclick = function () {
      expandedAmalgSlot = -1;
      paintSlotStaticEditor();
      paintAmalgSlots();
    };

    var beatsRow = mk("div", "gjm-slot-beats", null, ed);
    for (var b = 0; b < numCount; b++) {
      (function (bIdx) {
        var accVal = barAccs[bIdx] !== undefined ? barAccs[bIdx] : 1;
        var stTxt = accVal === 2 ? "ACC" : (accVal === 1 ? "ON" : "MUT");
        var mp = mk("button", "gjm-mini-pad", String(bIdx + 1), beatsRow);
        mp.type = "button";
        mp.setAttribute("data-acc", String(accVal));
        mk("small", null, stTxt, mp);
        mp.title = L("Clica per canviar accent / normal / silenci", "Pulsa para cambiar acento / normal / silencio");
        mp.onclick = function () {
          var curArr = ensureAmalgBarAccents(item, numCount);
          curArr[bIdx] = (curArr[bIdx] + 2) % 3;
          item.accents = curArr;
          if (amalgOn && amalgIdx === idx) applyAmalgBar(idx);
          paintSlotStaticEditor();
          paintAmalgSlots();
        };
      })(b);
    }
  }

  function paintAmalgSlots() {
    amalgSlotsRow.innerHTML = "";
    slotEls = [];
    for (var s = 0; s < amalgCount; s++) {
      (function (idx) {
        if (!amalgBars[idx].reps) amalgBars[idx].reps = 1;

        var box = mk("div", "gjm-slot", null, amalgSlotsRow);
        if (amalgOn && amalgIdx === idx) box.classList.add("active-bar");
        mk("span", "gjm-slot-lbl", L("Bloc ", "Bloque ") + (idx + 1), box);
        var row = mk("div", "gjm-slot-sel", null, box);

        var selN = mk("select", "gjm-sel", null, row);
        selN.style.padding = "3px 3px";
        for (var n = 1; n <= 16; n++) {
          var on = mk("option", null, String(n), selN);
          on.value = String(n);
          if (n === amalgBars[idx].n) on.selected = true;
        }
        selN.onchange = function () {
          amalgBars[idx].n = parseInt(this.value, 10) || 4;
          amalgBars[idx].accents = null;
          paintAmalgSlots();
          if (expandedAmalgSlot === idx) paintSlotStaticEditor();
          if (amalgOn) {
            if (amalgIdx === idx) applyAmalgBar(idx);
            else paintPads();
          }
        };

        mk("span", null, "/", row).style.cssText = "font-weight:800;color:var(--mut);font-size:11px;flex:0 0 auto;";

        var selD = mk("select", "gjm-sel", null, row);
        selD.style.padding = "3px 3px";
        [2, 4, 8, 16].forEach(function (d) {
          var od = mk("option", null, String(d), selD);
          od.value = String(d);
          if (d === amalgBars[idx].d) od.selected = true;
        });
        selD.onchange = function () {
          amalgBars[idx].d = parseInt(this.value, 10) || 4;
          paintAmalgSlots();
          if (expandedAmalgSlot === idx) paintSlotStaticEditor();
          if (amalgOn) {
            if (amalgIdx === idx) applyAmalgBar(idx);
            else paintPads();
          }
        };

        var rowReps = mk("div", null, null, box);
        rowReps.style.cssText = "display:flex;align-items:center;justify-content:center;width:100%;min-width:0;";
        var selReps = mk("select", "gjm-sel", null, rowReps);
        selReps.style.cssText = "padding:2px 6px;font-size:10.5px;min-width:0;width:100%;color:#c9b3ff;border-color:rgba(140,82,255,.55);";
        selReps.title = L("Compassos seguits d'aquest bloc", "Compases seguidos de este bloque");
        [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16].forEach(function (rVal) {
          var orp = mk("option", null, "×" + rVal, selReps);
          orp.value = String(rVal);
          if (rVal === amalgBars[idx].reps) orp.selected = true;
        });
        selReps.onchange = function () {
          amalgBars[idx].reps = parseInt(this.value, 10) || 1;
          if (amalgIdx === idx && amalgRepCounter > amalgBars[idx].reps) {
            amalgRepCounter = 1;
          }
          if (amalgOn && amalgIdx === idx) applyAmalgBar(idx);
        };

        var btnFootWrap = mk("div", "gjm-slot-foot-btn", null, box);
        var isEdOpen = (expandedAmalgSlot === idx);
        var btnEditMarks = mk("button", "gjm-pill" + (isEdOpen ? " on" : ""), "🎛 " + L("Accents", "Acentos"), btnFootWrap);
        btnEditMarks.type = "button";
        btnEditMarks.title = L("Configura en estàtic els accents d'aquest bloc", "Configura en estático los acentos de este bloque");
        btnEditMarks.onclick = function () {
          expandedAmalgSlot = (expandedAmalgSlot === idx) ? -1 : idx;
          paintAmalgSlots();
          paintSlotStaticEditor();
        };

        slotEls.push(box);
      })(s);
    }
  }
  paintAmalgSlots();
  paintSlotStaticEditor();

  var btnAmalgDone = mk("button", "gjm-pill on", "✔ " + L("Fet", "Listo"), amalgTop);
  btnAmalgDone.type = "button";
  btnAmalgDone.style.cssText = "margin-left:auto;flex:0 0 auto;padding:4px 10px;font-size:11px;";
  btnAmalgDone.onclick = function () { amalgBox.classList.remove("on"); };

  var btnAmalgOff = mk("button", "gjm-pill", "✕", amalgTop);
  btnAmalgOff.type = "button";
  btnAmalgOff.style.cssText = "flex:0 0 auto;padding:4px 8px;font-size:11px;color:var(--danger);";
  btnAmalgOff.title = L("Desactiva l'amalgama", "Desactiva la amalgama");
  btnAmalgOff.onclick = function () {
    amalgOn = false;
    amalgRepCounter = 1;
    expandedAmalgSlot = -1;
    btnAmalg.classList.remove("on");
    amalgBox.classList.remove("on");
    amalgBadge.classList.remove("on");
    amalgBadge.title = "";
    beats = 4; denom = 4; beatUnit = "q";
    resetAccentsFor(4);
    metersRow.querySelectorAll(".gjm-pill").forEach(function (x) { x.classList.toggle("on", x.textContent === "4"); });
    paintPads();
    updateMeterBadge();
  };

  selAmalgLen.onchange = function () {
    amalgCount = parseInt(this.value, 10) || 3;
    amalgIdx = 0;
    amalgRepCounter = 1;
    if (expandedAmalgSlot >= amalgCount) expandedAmalgSlot = -1;
    paintAmalgSlots();
    paintSlotStaticEditor();
    if (amalgOn) applyAmalgBar(0);
  };

  btnAmalg.onclick = function () {
    if (amalgOn) {
      amalgBox.classList.toggle("on");
      return;
    }
    amalgOn = true;
    amalgIdx = 0;
    amalgRepCounter = 1;
    btnAmalg.classList.add("on");
    amalgBox.classList.add("on");
    metersRow.querySelectorAll(".gjm-pill").forEach(function (x) { if (x !== btnAmalg) x.classList.remove("on"); });
    applyAmalgBar(0);
  };

  var polyAndSwRow = mk("div", "gjm-poly-sw-row", null, colRight);

  var cPoly = mk("div", "gjm-card", null, polyAndSwRow);
  cPoly.style.minWidth = "0";
  var polyLbl = mk("span", "gjm-clbl", L("Polirítmia (creuada)", "Polirritmia (cruzada)"), cPoly);
  var polyRow = mk("div", "gjm-tr-row", null, cPoly);
  polyRow.style.flexWrap = "wrap";
  var btnPoly = mk("button", "gjm-pill", "🔀 OFF", polyRow);
  btnPoly.type = "button"; btnPoly.style.cssText = "flex:0 0 auto;padding:6px 9px;font-size:11px;";
  btnPoly.onclick = function () {
    polyOn = !polyOn;
    btnPoly.classList.toggle("on", polyOn);
    btnPoly.textContent = polyOn ? "🔀 ON" : "🔀 OFF";
    polyPadsHost.classList.toggle("on", polyOn);
    paintPolyPads();
  };
  var selPolyA = mk("select", "gjm-sel", null, polyRow);
  [2, 3, 4, 5, 6, 7, 8, 9].forEach(function (n) {
    var opt = mk("option", null, String(n), selPolyA);
    opt.value = String(n);
    if (n === 3) opt.selected = true;
  });
  selPolyA.onchange = function () { polyA = parseInt(this.value, 10) || 3; paintPolyPads(); };
  mk("span", null, ":", polyRow).style.cssText = "font-size:12px;color:var(--mut);font-weight:800;";
  var selPolyB = mk("select", "gjm-sel", null, polyRow);
  [2, 3, 4, 5, 6, 7, 8].forEach(function (n) {
    var opt = mk("option", null, String(n), selPolyB);
    opt.value = String(n);
    if (n === 2) opt.selected = true;
  });
  selPolyB.onchange = function () { polyB = parseInt(this.value, 10) || 2; };

  var foot = mk("div", "gjm-foot gjm-sw-mini", null, polyAndSwRow);
  foot.style.cssText = "min-width:0;max-width:100%;overflow:hidden;box-sizing:border-box;";
  var swLeft = mk("div", "gjm-sw-mini-top", null, foot);
  var swTitle = mk("span", null, L("Cronòmetre", "Cronómetro"), swLeft);
  swTitle.style.cssText = "font-size:9px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--mut);min-width:0;";
  var swVal = mk("span", null, "00:00", swLeft);
  swVal.style.cssText = "font-family:monospace;font-size:14px;font-weight:800;color:var(--ok);white-space:nowrap;flex-shrink:0;";
  var swBtns = mk("div", "gjm-sw-mini-btns", null, foot);
  var btnSwStart = mk("button", "gjm-pill", "▶", swBtns); btnSwStart.type = "button"; btnSwStart.style.padding = "6px 10px";
  var btnSwReset = mk("button", "gjm-pill", "↺", swBtns); btnSwReset.type = "button"; btnSwReset.style.padding = "6px 10px";

  var c3 = mk("div", "gjm-card", null, colRight);
  var subLbl = mk("span", "gjm-clbl", L("Subdivisió", "Subdivisión"), c3);
  var subsRow = mk("div", "gjm-pills", null, c3);
  var subList = [
    { s: 1, sw: false, t: "♩" },
    { s: 2, sw: false, t: "♫" },
    { s: 2, sw: true,  t: "Swing" },
    { s: 3, sw: false, t: "3" },
    { s: 4, sw: false, t: "♬" },
    { s: 5, sw: false, t: "5" },
    { s: 6, sw: false, t: "6" },
    { s: 7, sw: false, t: "7" }
  ];
  subList.forEach(function (item, idx) {
    var sb = mk("button", "gjm-pill" + (idx === 0 ? " on" : ""), item.t, subsRow);
    sb.type = "button";
    sb.style.cssText = item.sw ? "font-size:10.5px;flex:1.7;min-width:48px;padding:7px 6px;" : "font-size:12px;min-width:26px;padding:7px 4px;";
    sb.onclick = function () {
      subdiv = item.s; swingMode = item.sw;
      subsRow.querySelectorAll(".gjm-pill").forEach(function (x) { x.classList.toggle("on", x === sb); });
    };
  });

  var c4 = mk("div", "gjm-card", null, colRight);
  var studyLbl = mk("span", "gjm-clbl", L("Mode estudi (acceleració progressiva)", "Modo estudio (aceleración progresiva)"), c4);
  var trRow = mk("div", "gjm-tr-row", null, c4);
  var btnTrainer = mk("button", "gjm-pill", "🚀 OFF", trRow);
  btnTrainer.type = "button"; btnTrainer.style.flex = "0 0 auto"; btnTrainer.style.padding = "6px 10px";
  btnTrainer.onclick = function () {
    trainerOn = !trainerOn; barCounter = 0; roundCounter = 1;
    btnTrainer.classList.toggle("on", trainerOn);
    btnTrainer.textContent = trainerOn ? "🚀 ON" : "🚀 OFF";
    if (!trainerOn) {
      stopTrainerClock();
      barBadge.classList.remove("on", "intro", "warn");
      roundBadge.classList.remove("on");
      trTimeBadge.classList.remove("on");
    } else if (isPlaying) {
      startTrainerClock();
      updateBarBadge(false, 1, 1);
    }
  };
  var selStep = mk("select", "gjm-sel", null, trRow);
  [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].forEach(function (n) {
    var opt = mk("option", null, "+" + n + " BPM", selStep);
    opt.value = String(n);
    if (n === 2) opt.selected = true;
  });
  selStep.onchange = function () { trainerStep = parseInt(this.value, 10) || 2; };
  var studyEveryLbl = mk("span", null, L("cada", "cada"), trRow);
  studyEveryLbl.style.cssText = "font-size:11px;color:var(--mut);font-weight:700;";
  var selBars = mk("select", "gjm-sel", null, trRow);
  for (var bNum = 1; bNum <= 32; bNum++) {
    var optB = mk("option", null, bNum + " " + (bNum === 1 ? L("compàs", "compás") : L("compassos", "compases")), selBars);
    optB.value = String(bNum);
    optB.setAttribute("data-bars", String(bNum));
    if (bNum === 4) optB.selected = true;
  }
  selBars.onchange = function () { trainerBars = parseInt(this.value, 10) || 4; barCounter = 0; };
  var isNarrowIntro = window.matchMedia && window.matchMedia("(max-width:640px)").matches;
  var btnIntro = mk("button", "gjm-pill on", isNarrowIntro ? "⏳ +2" : "⏳ +2 comp. inici", trRow);
  btnIntro.type = "button"; btnIntro.style.fontSize = "11px"; btnIntro.style.padding = "6px 9px";
  btnIntro.title = L("Fa sonar 2 compassos d'entrada (-2, -1) només en iniciar", "Hace sonar 2 compases de entrada (-2, -1) solo al iniciar");
  btnIntro.onclick = function () {
    introBarsOn = !introBarsOn;
    btnIntro.classList.toggle("on", introBarsOn);
  };

  function syncMetroLang() {
    brandTitle.textContent = "⏱ GJPS · STUDIO METRONOME PRO";
    helpTitle.textContent = "ℹ " + L("Instruccions · Metrònom Pro", "Instrucciones · Metrónomo Pro");
    secBasicTitle.textContent = "1. " + L("Ús bàsic (dia a dia)", "Uso básico (día a día)");
    secBasicText.textContent = L(
      "Tria el BPM (o fes servir Tap Tempo), el numerador i la figura de denominador, i clica els cercles per alternar entre normal (ON), accentuat (ACC) o silenciat (MUT). En els compassos compostos la pulsació acostuma a agrupar més d'una figura de denominador (per exemple, tres corxeres en un 6/8). També pots activar el Mode estudi per apujar el BPM progressivament cada X compassos (amb +2 compassos d'entrada opcional).",
      "Elige el BPM (o usa Tap Tempo), el numerador y la figura de denominador, y pulsa los círculos para alternar entre normal (ON), acentuado (ACC) o silenciado (MUT). En los compases compuestos la pulsación suele agrupar más de una figura de denominador (por ejemplo, tres corcheas en un 6/8). También puedes activar el Modo estudio para subir el BPM progresivamente cada X compases (con +2 compases de entrada opcional)."
    );
    secProTitle.textContent = "2. " + L("Nivell pro i amalgames", "Nivel pro y amalgamas");
    secProText.textContent = L(
      "Combina Subdivisió (incloent Swing), Polirítmia creuada i Amalgama (fins a 4 blocs de compassos encadenats amb configuració estàtica d'accents per bloc i repeticions seguides ×N per a estructures i frases irregulars, compatibles amb el Mode estudi).",
      "Combina Subdivisión (incluido Swing), Polirritmia cruzada y Amalgama (hasta 4 bloques de compases encadenados con configuración estática de acentos por bloque y repeticiones seguidas ×N para estructuras y frases irregulares, compatibles con el Modo estudio)."
    );
    secMetricTitle.textContent = "3. " + L("Compàs i mètrica", "Compás y métrica");
    secMetricText.textContent = L(
      "El numerador i el denominador només indiquen la quantitat i la figura del compàs; la mètrica és l'organització natural dels accents i pulsacions tal com la percebem en escoltar la música.",
      "El numerador y el denominador solo indican la cantidad y la figura del compás; la métrica es la organización natural de los acentos y pulsos tal como la percibimos al escuchar la música."
    );
    secRandomMuteTitle.textContent = "4. " + L("Random Mute i Gradual", "Random Mute y Gradual");
    secRandomMuteText.textContent = L(
      "Escull un percentatge (0 % – 100 %) de pulsacions actives per silenciar aleatòriament a partir del segon compàs (el primer compàs sempre sona complet). Amb Gradual actiu, el percentatge comença al 0 % i puja progressivament fins al valor triat dins el temps seleccionat (fins a 10 minuts).",
      "Elige un porcentaje (0 % – 100 %) de pulsos activos para silenciar aleatoriamente a partir del segundo compás (el primer compás siempre suena completo). Con Gradual activo, el porcentaje empieza en el 0 % y sube progresivamente hasta el valor elegido dentro del tiempo seleccionado (hasta 10 minutos)."
    );
    btnHelp.title = L("Instruccions", "Instrucciones");
    btnHelp.setAttribute("aria-label", L("Instruccions", "Instrucciones"));
    btnPlay.textContent = isPlaying ? ("⏹ " + L("Atura", "Parar")) : ("▶ " + L("Inicia", "Iniciar"));
    meterLbl.textContent = L("Configurar numerador i denominador", "Configurar numerador y denominador");
    unitBtnItems.forEach(function (item) {
      item.btn.textContent = L(item.ca, item.es);
    });
    amalgTitleLbl.textContent = "🔀 " + L("Mètrica additiva · Seqüència:", "Métrica aditiva · Secuencia:");
    Array.prototype.forEach.call(selAmalgLen.options, function (opt) {
      var cnt = parseInt(opt.getAttribute("data-cnt") || opt.value, 10) || 3;
      opt.textContent = cnt + " " + L("blocs", "bloques");
    });
    btnAmalgDone.textContent = "✔ " + L("Fet", "Listo");
    btnAmalgOff.title = L("Desactiva l'amalgama", "Desactiva la amalgama");
    polyLbl.textContent = L("Polirítmia (creuada)", "Polirritmia (cruzada)");
    swTitle.textContent = L("Cronòmetre", "Cronómetro");
    subLbl.textContent = L("Subdivisió", "Subdivisión");
    studyLbl.textContent = L("Mode estudi (acceleració progressiva)", "Modo estudio (aceleración progresiva)");
    studyEveryLbl.textContent = L("cada", "cada");
    Array.prototype.forEach.call(selBars.options, function (opt) {
      var bNum = parseInt(opt.getAttribute("data-bars") || opt.value, 10) || 4;
      opt.textContent = bNum + " " + (bNum === 1 ? L("compàs", "compás") : L("compassos", "compases"));
    });
    btnIntro.textContent = isNarrowIntro ? "⏳ +2" : L("⏳ +2 comp. inici", "⏳ +2 comp. inicio");
    btnIntro.title = L("Fa sonar 2 compassos d'entrada (-2, -1) només en iniciar", "Hace sonar 2 compases de entrada (-2, -1) solo al iniciar");
    rmLbl.textContent = L("Silenci aleatori de pulsacions", "Silencio aleatorio de pulsos");
    rmDesc.textContent = L("Percentatge de silenci", "Porcentaje de silencio");
    btnGradual.textContent = randomMuteGradual ? "📈 Gradual: ON" : "📈 Gradual: OFF";
    btnRmClose.title = L("Tanca", "Cerrar");
    updateRandomMuteButtonLabel();
    updateThemeBtnLabel();
    updateMeterBadge();
    if (amalgOn) {
      paintAmalgSlots();
      paintSlotStaticEditor();
      applyAmalgBar(amalgIdx);
    } else {
      paintPads();
    }
  }

  function resetAccentsFor(n) {
    accents = [];
    for (var k = 0; k < n; k++) accents.push(1);
  }
  function fmtSw(s) { return pad2(Math.floor(s / 60)) + ":" + pad2(s % 60); }
  function startTrainerClock() {
    stopTrainerClock();
    trSec = 0;
    trTimeBadge.classList.add("on");
    trTimeBadge.textContent = "⏱ 00:00";
    trTimer = setInterval(function () {
      if (!isPlaying || !trainerOn) return;
      trSec++;
      trTimeBadge.textContent = "⏱ " + fmtSw(trSec);
    }, 1000);
  }
  function stopTrainerClock() {
    clearInterval(trTimer); trTimer = null; trSec = 0;
    trTimeBadge.classList.remove("on");
  }

  function paintPads() {
    padsHost.innerHTML = "";
    var reserveTwo = shouldReserveTwoRows();
    padsHost.classList.toggle("two-rows", reserveTwo);

    var splitIdx = beats >= 7 ? Math.ceil(beats / 2) : beats;
    var row1 = mk("div", "gjm-beats-row", null, padsHost);
    var row2 = (beats >= 7) ? mk("div", "gjm-beats-row", null, padsHost) : null;

    for (var i = 0; i < beats; i++) {
      (function (idx) {
        var acc = accents[idx] !== undefined ? accents[idx] : 1;
        var lbl = acc === 2 ? "ACC" : (acc === 1 ? "ON" : "MUT");
        var targetRow = (idx < splitIdx) ? row1 : row2;
        var pad = mk("button", "gjm-pad", String(idx + 1), targetRow);
        pad.type = "button";
        pad.setAttribute("data-beat", String(idx));
        pad.setAttribute("data-acc", String(acc));
        mk("small", null, lbl, pad);
        pad.onclick = function () {
          accents[idx] = (accents[idx] + 2) % 3;
          if (amalgOn && amalgBars[amalgIdx]) {
            var numCount = getBarNumCount(amalgBars[amalgIdx]);
            var fullArr = ensureAmalgBarAccents(amalgBars[amalgIdx], numCount);
            fullArr[idx] = accents[idx];
            amalgBars[amalgIdx].accents = fullArr;
            paintAmalgSlots();
            if (expandedAmalgSlot === amalgIdx) paintSlotStaticEditor();
          }
          paintPads();
        };
      })(i);
    }
  }

  function paintPolyPads() {
    polyPadsHost.innerHTML = "";
    if (!polyOn) return;
    for (var i = 0; i < polyA; i++) {
      mk("div", "gjm-ppad", String(i + 1), polyPadsHost);
    }
  }
  function setBpm(val, flash) {
    bpm = Math.max(35, Math.min(240, val));
    bigBpm.textContent = String(bpm);
    slider.value = String(bpm);
    tempoLbl.textContent = tempoName(bpm);
    if (flash) {
      bpmBox.classList.add("bump");
      setTimeout(function () { bpmBox.classList.remove("bump"); }, 350);
    }
  }
  function updateBarBadge(inIntro, valNum, rNum) {
    if (!trainerOn || !isPlaying) {
      barBadge.classList.remove("on", "intro", "warn");
      roundBadge.classList.remove("on");
      return;
    }
    barBadge.classList.add("on");
    roundBadge.classList.add("on");
    if (inIntro) {
      barBadge.classList.add("intro");
      barBadge.classList.remove("warn");
      barBadge.textContent = L("ENTRADA: ", "ENTRADA: ") + valNum;
      roundBadge.textContent = "🔄 " + L("Roda ", "Ronda ") + "0";
    } else {
      barBadge.classList.remove("intro");
      var isLastBar = (valNum === trainerBars);
      barBadge.classList.toggle("warn", isLastBar);
      barBadge.textContent = (isLastBar ? "⚡ " : "") + L("Compàs ", "Compás ") + valNum + " / " + trainerBars;
      roundBadge.textContent = "🔄 " + L("Roda ", "Ronda ") + rNum;
    }
  }
  paintPads();
  updateMeterBadge();

  function schedulePolyCycle(startTime, cycleDur) {
    if (!polyOn || !audioCtx) return;
    for (var p = 0; p < polyA; p++) {
      var tNote = startTime + (p * cycleDur / polyA);
      triggerPolyTone(tNote, p === 0);
      (function (pIdx, tExec) {
        var delayMs = Math.max(0, (tExec - audioCtx.currentTime) * 1000);
        var tm = setTimeout(function () {
          if (!isPlaying || !polyOn) return;
          var ppads = polyPadsHost.querySelectorAll(".gjm-ppad");
          ppads.forEach(function (el, k) { el.classList.toggle("active", k === pIdx); });
        }, delayMs);
        polyTimers.push(tm);
      })(p, tNote);
    }
  }

  function getEffectiveMutePct(atTime) {
    if (randomMutePct <= 0) return 0;
    if (!randomMuteGradual) return randomMutePct;
    var elapsed = Math.max(0, atTime - playStartAudioTime);
    var ratio = Math.min(1, elapsed / Math.max(1, randomMuteOnsetSec));
    return randomMutePct * ratio;
  }

  function scheduler() {
    if (!audioCtx) return;
    if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
      try { audioCtx.resume().catch(function () {}); } catch (e) {}
    }
    while (nextNoteTime < audioCtx.currentTime + 0.4) {
      var totalSteps = beats * subdiv;
      var beatIdx = Math.floor(currentStep / subdiv);
      var isSub = (currentStep % subdiv) !== 0;
      var accLevel = accents[beatIdx] !== undefined ? accents[beatIdx] : 1;
      var inIntro = introStepsLeft > 0;
      var introBarNum = inIntro ? -Math.ceil(introStepsLeft / totalSteps) : 0;
      var studyBarNum = barCounter + 1;
      var curRound = roundCounter;
      var secPerQuarter = 60.0 / bpm;
      var unitMult = beatUnit === "dq" ? 1.5 : (beatUnit === "de" ? 0.75 : (beatUnit === "e" ? 0.5 : (beatUnit === "s" ? 0.25 : (beatUnit === "h" ? 2.0 : 1.0))));
      var secPerBeat = secPerQuarter * unitMult;
      if (currentStep === 0 && !inIntro && polyOn) {
        schedulePolyCycle(nextNoteTime, secPerBeat * polyB);
      }
      if (!isSub) {
        var soundLevel = accLevel;
        var effPct = getEffectiveMutePct(nextNoteTime);
        if (!inIntro && completedBars >= 1 && soundLevel > 0 && effPct > 0 && (Math.random() * 100) < effPct) {
          soundLevel = 0;
        }
        var hitTime = nextNoteTime;
        var visOffsetSec = -0.2;
        var targetAudioTime = hitTime + visOffsetSec;
        triggerSound(hitTime, soundLevel, false);

        (function (bIdx, isIntroBeat, iNum, sNum, rNum, tTarget, livePctSnapshot) {
          function tickVis() {
            if (!isPlaying || !audioCtx) return;
            if (audioCtx.currentTime >= tTarget) {
              currentLiveMutePct = (!isIntroBeat && completedBars >= 1) ? livePctSnapshot : 0;
              if (randomMuteGradual) updateRandomMuteButtonLabel();
              updateBarBadge(isIntroBeat, isIntroBeat ? iNum : sNum, rNum);
              var pads = padsHost.querySelectorAll(".gjm-pad");
              pads.forEach(function (p) {
                var pBeat = parseInt(p.getAttribute("data-beat"), 10);
                p.classList.toggle("intro-beat", isIntroBeat);
                p.classList.toggle("active", pBeat === bIdx);
              });
              return;
            }
            requestAnimationFrame(tickVis);
          }
          requestAnimationFrame(tickVis);
        })(beatIdx, inIntro, introBarNum, studyBarNum, curRound, targetAudioTime, effPct);
      } else if (accLevel > 0) {
        triggerSound(nextNoteTime, 1, true);
      }
      var stepDur = secPerBeat / subdiv;
      if (subdiv === 2 && swingMode) {
        stepDur = !isSub ? (secPerBeat * 0.66) : (secPerBeat * 0.34);
      }
      nextNoteTime += stepDur;
      if (inIntro) {
        introStepsLeft--;
        currentStep = (currentStep + 1) % totalSteps;
      } else {
        currentStep++;
        if (currentStep >= totalSteps) {
          currentStep = 0;
          completedBars++;
          if (amalgOn) {
            var curBarDef = amalgBars[amalgIdx] || { n: 4, d: 4, reps: 1 };
            var maxReps = curBarDef.reps || 1;
            if (amalgRepCounter < maxReps) {
              amalgRepCounter++;
            } else {
              amalgRepCounter = 1;
              amalgIdx = (amalgIdx + 1) % amalgCount;
            }
            var nextBarDef = amalgBars[amalgIdx];
            var nextNumCount = getBarNumCount(nextBarDef);
            beats = nextNumCount;
            denom = parseInt(nextBarDef.d, 10) || 4;
            beatUnit = unitFromDenom(denom);
            var nextFullAccs = ensureAmalgBarAccents(nextBarDef, nextNumCount);
            accents = [];
            for (var nb = 0; nb < beats; nb++) {
              accents.push(nextFullAccs[nb] !== undefined ? nextFullAccs[nb] : 1);
            }
            var delayAmalg = Math.max(0, (nextNoteTime - audioCtx.currentTime) * 1000);
            (function (idxToPaint, repToPaint) {
              setTimeout(function () {
                if (!isPlaying) return;
                if (amalgOn) {
                  amalgRepCounter = repToPaint;
                  applyAmalgBar(idxToPaint);
                } else {
                  updateMeterBadge();
                }
              }, delayAmalg);
            })(amalgIdx, amalgRepCounter);
          } else {
            setTimeout(function () { if (isPlaying && !amalgOn) updateMeterBadge(); }, Math.max(0, (nextNoteTime - audioCtx.currentTime) * 1000));
          }
          if (trainerOn) {
            barCounter++;
            if (barCounter >= trainerBars) {
              barCounter = 0;
              roundCounter++;
              var nextBpm = Math.min(240, bpm + trainerStep);
              var delayBpm = Math.max(0, (nextNoteTime - audioCtx.currentTime) * 1000);
              setTimeout(function () { if (isPlaying) setBpm(nextBpm, true); }, delayBpm);
            }
          }
        }
      }
    }
  }

  var __gjWakeLock = null;
  function requestScreenWakeLock() {
    try {
      if ("wakeLock" in navigator && navigator.wakeLock && typeof navigator.wakeLock.request === "function") {
        if (__gjWakeLock) return;
        navigator.wakeLock.request("screen").then(function (lock) {
          __gjWakeLock = lock;
          if (lock && typeof lock.addEventListener === "function") {
            lock.addEventListener("release", function () { __gjWakeLock = null; });
          }
        }).catch(function () {});
      }
    } catch (e) {}
  }
  function releaseScreenWakeLock() {
    try {
      if (__gjWakeLock && typeof __gjWakeLock.release === "function") {
        __gjWakeLock.release().catch(function () {});
      }
    } catch (e) {}
    __gjWakeLock = null;
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && isPlaying) requestScreenWakeLock();
  });

  function startMetroPro() {
    var p = initAudio();
    requestScreenWakeLock();
    isPlaying = true; currentStep = 0; completedBars = 0; barCounter = 0; roundCounter = 1; currentLiveMutePct = 0;
    if (amalgOn) { amalgIdx = 0; amalgRepCounter = 1; applyAmalgBar(0); }
    introStepsLeft = (trainerOn && introBarsOn) ? (2 * beats * subdiv) : 0;
    if (trainerOn) startTrainerClock();
    updateRandomMuteButtonLabel();
    btnPlay.classList.add("running"); btnPlay.textContent = "⏹ " + L("Atura", "Parar");
    function beginLoop() {
      if (!isPlaying || !audioCtx) return;
      playStartAudioTime = audioCtx.currentTime + 0.05;
      nextNoteTime = playStartAudioTime;
      if (lookaheadTimer) clearInterval(lookaheadTimer);
      lookaheadTimer = setInterval(scheduler, 15);
      scheduler();
    }
    if (p && typeof p.then === "function") {
      p.then(beginLoop, beginLoop);
    } else {
      beginLoop();
    }
  }
  function stopMetroPro() {
    isPlaying = false;
    completedBars = 0;
    currentLiveMutePct = 0;
    rmPanel.classList.remove("on");
    releaseScreenWakeLock(); introStepsLeft = 0;
    clearInterval(lookaheadTimer); lookaheadTimer = null;
    polyTimers.forEach(function (tm) { clearTimeout(tm); });
    polyTimers = [];
    stopTrainerClock();
    barBadge.classList.remove("on", "intro", "warn");
    roundBadge.classList.remove("on");
    padsHost.querySelectorAll(".gjm-pad").forEach(function (p) { p.classList.remove("active", "intro-beat"); });
    polyPadsHost.querySelectorAll(".gjm-ppad").forEach(function (p) { p.classList.remove("active"); });
    if (amalgOn) {
      amalgIdx = 0;
      amalgRepCounter = 1;
      applyAmalgBar(0);
    }
    updateRandomMuteButtonLabel();
    btnPlay.classList.remove("running"); btnPlay.textContent = "▶ " + L("Inicia", "Iniciar");
  }
  function closeMetroPro() {
    closeHelpModal();
    stopMetroPro();
    closeMetroAudio();
    restorePageTheme();
    restoreHostPageEditControls();
    if (document.fullscreenElement === mModal && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
    mModal.classList.remove("on");
  }
  btnClose.onclick = closeMetroPro;
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (rmPanel.classList.contains("on")) rmPanel.classList.remove("on");
      else if (helpBackdrop.classList.contains("on")) closeHelpModal();
      else if (mModal.classList.contains("on")) closeMetroPro();
    }
  });
  btnMinus.onclick = function () { setBpm(bpm - 1, false); };
  btnPlus.onclick = function () { setBpm(bpm + 1, false); };
  slider.oninput = function () { setBpm(parseInt(this.value, 10), false); };
  btnPlay.onclick = function () { if (isPlaying) stopMetroPro(); else startMetroPro(); };
  btnTap.onclick = function () {
    var now = Date.now();
    if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2200) tapTimes = [];
    tapTimes.push(now);
    if (tapTimes.length > 5) tapTimes.shift();
    if (tapTimes.length >= 2) {
      var sum = 0;
      for (var i = 1; i < tapTimes.length; i++) sum += (tapTimes[i] - tapTimes[i - 1]);
      setBpm(Math.round(60000 / (sum / (tapTimes.length - 1))), false);
    }
  };
  btnSwStart.onclick = function () {
    if (swOn) { swOn = false; clearInterval(swTimer); btnSwStart.textContent = "▶"; }
    else {
      swOn = true; btnSwStart.textContent = "⏸";
      swTimer = setInterval(function () { swSec++; swVal.textContent = fmtSw(swSec); }, 1000);
    }
  };
  btnSwReset.onclick = function () {
    swOn = false; clearInterval(swTimer); swSec = 0;
    btnSwStart.textContent = "▶"; swVal.textContent = "00:00";
  };

  /* ── REGISTRE NATIU DINS D'APPS ─────────────────────────────────────────── */
  if (Array.isArray(window.APPS) && !window.APPS.some(function (x) { return x.kind === "metro"; })) {
    window.APPS.push({
      e: "logo",
      kind: "metro",
      n: { ca: "METRÒNOM PRO I CRONÒMETRE", es: "METRÓNOMO PRO Y CRONÓMETRO" },
      d: {
        ca: "Consola d'estudi fàcil per al dia a dia i molt potent per a ritme avançat (polirítmies, acceleració progressiva i amalgames).",
        es: "Consola de estudio fácil para el día a día y muy potente para ritmo avanzado (polirritmias, aceleración progresiva y amalgamas)."
      }
    });
  }

  if (typeof window.renderApps === "function") {
    var _origRenderApps = window.renderApps;
    window.renderApps = function () {
      _origRenderApps.apply(this, arguments);
      var gridApps = document.querySelector("#appsView .appgrid");
      if (!gridApps) return;
      gridApps.querySelectorAll(".appcard[data-appkey]").forEach(function (c) {
        var key = c.dataset.appkey;
        var o = (window.OV && window.OV.am && window.OV.am[key]) || {};
        var idx = parseInt(key, 10);
        var base = (!isNaN(idx) && window.APPS[idx]) ? window.APPS[idx] : {};
        var kind = o.kind || base.kind || "app";
        var btn = c.querySelector(".appgo");
        if (!btn) return;
        if (kind === "metro") {
          btn.disabled = false;
          btn.style.opacity = "1";
          btn.textContent = (typeof window.t === "function" && window.t().appsOpen) || L("Obre", "Abrir");
          btn.onclick = function (e) {
            if (e) e.preventDefault();
            snapshotPageTheme();
            hideHostPageEditControls();
            syncMetroLang();
            mModal.scrollLeft = 0;
            consoleBox.scrollLeft = 0;
            mModal.classList.add("on");
          };
        }
      });
    };
  }

  try {
    if (typeof window.renderApps === "function") window.renderApps();
    else if (typeof window.render === "function") window.render();
  } catch (e) {}
})();