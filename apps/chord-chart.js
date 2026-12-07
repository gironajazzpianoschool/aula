/* ═══════════════════════════════════════════════════════════════════════════
   GJPS · CHORD CHART v3.3 (apps/chord-chart.js)
   Fixes: 12 files max + A4 full height · dock no tapa última fila ·
   pinch-zoom sobre partitura · print-scale determinista · PDF
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.__gjChordChartLoaded) return;
  window.__gjChordChartLoaded = true;

  /* ── utilitats ── */
  function mk(tag, cls, text, parent) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== null && text !== undefined) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  }
  function uid(p) {
    try { if (crypto && crypto.randomUUID) return p + crypto.randomUUID(); } catch (e) {}
    return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  var _lang = null;
  function chartLang() {
    if (_lang) return _lang;
    var l = "";
    try {
      l = (window.LS && window.LS.lang) || window.lang || window.curLang ||
          localStorage.getItem("gjps_lang") || localStorage.getItem("lang") ||
          document.documentElement.lang || "";
    } catch (e) {}
    _lang = String(l).toLowerCase().indexOf("es") === 0 ? "es" : "ca";
    return _lang;
  }
  function L(ca, es) { return chartLang() === "es" ? es : ca; }
  function refreshLang() { _lang = null; }

  function toast(msg) {
    try { if (typeof window.showToast === "function") { window.showToast(msg); return; } } catch (e) {}
    var t = document.getElementById("gjcToast");
    if (!t) {
      t = mk("div", null, null, document.body);
      t.id = "gjcToast";
      t.style.cssText = "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483647;background:#181a20;color:#f3f4f6;border:1px solid rgba(232,176,75,.55);border-radius:10px;padding:9px 14px;font-size:12.5px;box-shadow:0 12px 32px rgba(0,0,0,.6);pointer-events:none;";
    }
    t.textContent = msg;
    t.style.display = "block";
    clearTimeout(t.__h);
    t.__h = setTimeout(function () { t.style.display = "none"; }, 2200);
  }

  /* ── diàleg propi ── */
  var dlgBack = null;
  function dlg(opts) {
    return new Promise(function (resolve) {
      if (!dlgBack) {
        dlgBack = mk("div", "gjc-dlg-backdrop", null, document.body);
        dlgBack.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); finish(null); } });
      }
      dlgBack.innerHTML = "";
      var box = mk("div", "gjc-dlg-box", null, dlgBack);
      mk("strong", null, opts.title || L("Avís", "Aviso"), box);
      if (opts.body) mk("p", null, opts.body, box);
      var inp = null;
      if (opts.input !== undefined) {
        inp = mk("input", "gjc-inp", null, box);
        inp.value = opts.input || "";
        inp.style.width = "100%";
      }
      var row = mk("div", "gjc-dlg-btns", null, box);
      function finish(v) { dlgBack.classList.remove("on"); resolve(v); }
      (opts.buttons || [{ label: L("D'acord", "Aceptar"), value: true, cls: "on" }]).forEach(function (b) {
        var btn = mk("button", "gjc-pill " + (b.cls || ""), b.label, row);
        btn.type = "button";
        btn.onclick = function () { finish(inp ? (b.value === true ? inp.value : b.value) : b.value); };
      });
      dlgBack.classList.add("on");
      setTimeout(function () { (inp || row.firstChild || box).focus(); }, 30);
    });
  }
  function uiAlert(b) { return dlg({ body: b }); }
  function uiConfirm(b) {
    return dlg({
      body: b,
      buttons: [
        { label: L("Cancel·la", "Cancelar"), value: false },
        { label: L("D'acord", "Aceptar"), value: true, cls: "on" }
      ]
    }).then(function (v) { return v === true; });
  }
  function uiPrompt(b, def) {
    return dlg({
      body: b,
      input: def || "",
      buttons: [
        { label: L("Cancel·la", "Cancelar"), value: null },
        { label: L("D'acord", "Aceptar"), value: true, cls: "on" }
      ]
    });
  }

  /* ── parser ── */
  var PC = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, F: 5, "E#": 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
  var SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  var FLAT  = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  var FLATPCS = { 1: 1, 3: 1, 6: 1, 8: 1, 10: 1 };
  function preferFlats(r) { return /b/.test(r || "") || /^(F|Bb|Eb|Ab|Db|Gb)$/i.test(r || ""); }
  function normAcc(s) {
    return String(s || "").replace(/♭/g, "b").replace(/♯/g, "#").replace(/−/g, "-")
      .replace(/(^|[0-9A-G\-m])v(?=(?:5|9|11|13)\b)/gi, "$1b");
  }
  function capRoots(s) {
    return String(s || "").split("||").map(function (p) {
      return p.replace(/(^|[\/])([a-g])/g, function (_, pre, ch) { return pre + ch.toUpperCase(); });
    }).join("||");
  }
  function splitPoly(t) {
    var raw = String(t || "").trim();
    if (!raw) return null;
    if (raw.indexOf("||") > 0) {
      var p = raw.split("||");
      return { top: p[0].trim(), bottom: p.slice(1).join("||").trim() };
    }
    var i = raw.indexOf("/");
    if (i > 0) {
      var l = raw.slice(0, i).trim(), r = raw.slice(i + 1).trim();
      var q = /[A-G][#b]?(?:m|-|Δ|maj|7|9|11|13|6|ø|o|sus|add|alt)/i;
      if (q.test(l) && q.test(r)) return { top: l, bottom: r };
    }
    return null;
  }
  function defaultSpell(orig, semi, target) {
    if (/b/.test(orig)) return true;
    if (/#/.test(orig)) return false;
    if (semi < 0) return true;
    return !!FLATPCS[target];
  }
  function transposeNote(tok, semi, hint) {
    var m = /^([A-G][#b]?)(.*)$/.exec(capRoots(normAcc(tok)));
    if (!m || PC[m[1]] === undefined) return tok;
    var t = ((PC[m[1]] + semi) % 12 + 12) % 12;
    var flat = hint !== undefined ? hint : defaultSpell(m[1], semi, t);
    return (flat ? FLAT[t] : SHARP[t]) + m[2];
  }
  function transposeChord(txt, semi, hint) {
    var t = capRoots(normAcc(String(txt || "").trim()));
    if (!t || !semi || t === "%" || t === "NC" || t === "N.C.") return t;
    var poly = splitPoly(t);
    if (poly) return transposeChord(poly.top, semi, hint) + "||" + transposeChord(poly.bottom, semi, hint);
    var i = t.indexOf("/");
    if (i > 0) {
      var bass = t.slice(i + 1).trim();
      return transposeChord(t.slice(0, i), semi, hint) + "/" + (/^[A-G][#b]?$/i.test(bass) ? transposeNote(bass, semi, hint) : bass);
    }
    var m = /^([A-G][#b]?)(.*)$/.exec(t);
    if (!m || PC[m[1]] === undefined) return t;
    var target = ((PC[m[1]] + semi) % 12 + 12) % 12;
    var flat = hint !== undefined ? hint : defaultSpell(m[1], semi, target);
    return (flat ? FLAT[target] : SHARP[target]) + m[2];
  }
  function parseChord(str) {
    var t = capRoots(normAcc(String(str || "").trim()));
    var out = { root: "", bass: "", quality: "", minorSym: "", susNum: "", alt: false, tensions: [], extra: "" };
    if (!t) return out;
    if (t === "%" || t === "NC" || t === "N.C.") { out.root = t; return out; }
    var i = t.indexOf("/");
    if (i > 0) { out.bass = t.slice(i + 1).trim(); t = t.slice(0, i).trim(); }
    var m = /^([A-G])([#b]?)(?![0-9])/.exec(t);
    if (!m) { out.root = t; return out; }
    out.root = m[1] + m[2];
    var rest = t.slice(m[0].length).replace(/[()]/g, "");
    var Q = [
      ["maj7", /^(?:maj7|ma7|M7|Δ7)/], ["maj", /^(?:maj|ma|M(?!in)|Δ)/],
      ["half", /^(?:ø|m7b5|min7b5|-7b5)/],
      ["min7", /^(?:m7|min7|mi7|-7)/], ["min", /^(?:m(?!aj)|min|mi|-)/],
      ["dim7", /^(?:dim7|o7|°7)/], ["dim", /^(?:dim|o|°)/],
      ["aug", /^(?:aug|\+(?![0-9]))/], ["sus", /^sus(2|4)?/],
      ["alt", /^alt/], ["dom7", /^7(?![0-9])/], ["six", /^6(?![0-9])/]
    ];
    var guard = 0;
    while (rest && guard++ < 12) {
      var hit = null;
      for (var q = 0; q < Q.length; q++) { var mm = Q[q][1].exec(rest); if (mm) { hit = [Q[q][0], mm]; break; } }
      if (!hit) break;
      var kind = hit[0], tok = hit[1][0];
      rest = rest.slice(tok.length);
      if (kind === "sus") { out.susNum = hit[1][1] || "4"; out.quality = out.quality || "sus"; }
      else if (kind === "alt") out.alt = true;
      else if (kind === "min" || kind === "min7") { out.minorSym = /-/.test(tok) ? "-" : "m"; out.quality = kind; }
      else if (!out.quality) out.quality = kind;
      else if (kind === "dom7" && out.quality === "min") out.quality = "min7";
      else if (kind === "maj7" || kind === "maj") out.quality = kind;
    }
    if (!out.quality && /^(?:9|11|13)(?![0-9])/.test(rest)) out.quality = "dom7";
    var tReg = /(?:add\s*)?((?:b|#)?(?:13|11|9|6|5|2|4))/gi, mm2, last = 0, left = [];
    while ((mm2 = tReg.exec(rest)) !== null) {
      if (mm2.index > last) left.push(rest.slice(last, mm2.index));
      var raw = mm2[0].replace(/\s+/g, "");
      out.tensions.push(/^add/i.test(raw) ? "add" + raw.replace(/^add/i, "") : raw);
      last = tReg.lastIndex;
    }
    if (last < rest.length) left.push(rest.slice(last));
    out.extra = left.join("").trim();
    out.tensions.sort(function (a, b) {
      function rank(x) {
        var m3 = /^(b|#)?(\d+)$/.exec(x);
        if (!m3) return 0;
        return parseInt(m3[2], 10) + (m3[1] === "#" ? 0.4 : m3[1] === "b" ? -0.4 : 0);
      }
      return rank(b) - rank(a);
    });
    return out;
  }

  /* ── glifs SVG ── */
  var NS = "http://www.w3.org/2000/svg";
  function svgEl(vb, cls) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", vb);
    s.setAttribute("class", cls);
    return s;
  }
  function line(s, x1, y1, x2, y2, w, color) {
    var l = document.createElementNS(NS, "line");
    l.setAttribute("x1", x1); l.setAttribute("y1", y1); l.setAttribute("x2", x2); l.setAttribute("y2", y2);
    l.setAttribute("stroke", color || "currentColor"); l.setAttribute("stroke-width", w); l.setAttribute("stroke-linecap", "round");
    s.appendChild(l);
    return l;
  }
  function triSvg() {
    var s = svgEl("0 0 24 22", "gjc-tri-svg");
    var p = document.createElementNS(NS, "polygon");
    p.setAttribute("points", "12.2,2.8 2.8,19.2 21.6,19.2");
    p.setAttribute("fill", "none"); p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "2.15"); p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p);
    return s;
  }
  function codaSvg() {
    var s = svgEl("0 0 28 28", "gjc-coda-svg");
    var c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", 14); c.setAttribute("cy", 14); c.setAttribute("r", 9.5);
    c.setAttribute("fill", "none"); c.setAttribute("stroke", "currentColor"); c.setAttribute("stroke-width", 1.9);
    s.appendChild(c); line(s, 14, 1.5, 14, 26.5, 1.9); line(s, 1.5, 14, 26.5, 14, 1.9);
    return s;
  }
  function segnoSvg() {
    var s = svgEl("0 0 32 24", "gjc-segno-svg");
    line(s, 8, 21, 24, 3, 1.8);
    var p = document.createElementNS(NS, "path");
    p.setAttribute("d", "M20.5 7.5C20.5 5.6 18.4 4.5 16 4.5C13.4 4.5 11.5 5.8 11.5 7.8C11.5 10.2 14.5 11 16.5 12C19.2 13.3 20.5 14.5 20.5 16.4C20.5 18.4 18.4 19.6 15.8 19.6C13.2 19.6 11.5 18.4 11.5 16.5");
    p.setAttribute("fill", "none"); p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", 1.9); p.setAttribute("stroke-linecap", "round");
    s.appendChild(p);
    [[9.5, 15.5], [22.5, 8.5]].forEach(function (d) {
      var c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", d[0]); c.setAttribute("cy", d[1]); c.setAttribute("r", 1.7); c.setAttribute("fill", "currentColor");
      s.appendChild(c);
    });
    return s;
  }
  function pctSvg() {
    var s = svgEl("0 0 36 32", "gjc-pct-svg");
    line(s, 27, 5, 9, 27, 2);
    [[10.5, 9.5], [25.5, 22.5]].forEach(function (d) {
      var c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", d[0]); c.setAttribute("cy", d[1]); c.setAttribute("r", 3.2);
      c.setAttribute("fill", "none"); c.setAttribute("stroke", "currentColor"); c.setAttribute("stroke-width", 1.8);
      s.appendChild(c);
    });
    return s;
  }
  function repSvg(dir) {
    var s = svgEl("0 0 14 100", "");
    s.setAttribute("preserveAspectRatio", "none");
    var R = "#d32f2f";
    if (dir === "start") {
      line(s, 2.2, 0, 2.2, 100, 3.2, R); line(s, 7.6, 0, 7.6, 100, 1.4, R);
      line(s, 1.5, 1, 11.5, 1, 2, R); line(s, 1.5, 99, 11.5, 99, 2, R);
    } else {
      line(s, 11.8, 0, 11.8, 100, 3.2, R); line(s, 6.4, 0, 6.4, 100, 1.4, R);
      line(s, 2.5, 1, 12.5, 1, 2, R); line(s, 2.5, 99, 12.5, 99, 2, R);
    }
    return s;
  }

  /* ── render de xifrat ── */
  function accInto(parent, text, o) {
    o = o || {};
    String(text || "").split(/(b|♭|#)/).forEach(function (p) {
      if (!p) return;
      if (p === "b" || p === "♭") mk("span", "gjc-flat " + (o.flat || ""), "♭", parent);
      else if (p === "#") mk("span", "gjc-sharp " + (o.sharp || ""), "#", parent);
      else mk("span", o.txt || "", p, parent);
    });
  }
  function renderSingleInto(target, str) {
    var st = parseChord(str);
    if (!st.root && !st.bass) return;
    var row = mk("span", "gjc-ch-single", null, target);
    if (st.root) accInto(mk("span", "gjc-ch-root", null, row), st.root, { flat: "gjc-flat-root", sharp: "gjc-sharp-root" });
    var suf = "";
    if (st.quality === "min" || st.quality === "min7") suf = st.minorSym || "-";
    else if (st.quality === "dim" || st.quality === "dim7") suf = "o";
    else if (st.quality === "half") suf = "ø";
    else if (st.quality === "aug") suf = "+";
    if (st.extra) suf += st.extra;
    if (suf) accInto(mk("span", "gjc-ch-suf", null, row), suf, { flat: "gjc-flat-sm", sharp: "gjc-sharp-sm" });
    if (st.quality === "min7" || st.quality === "dom7" || st.quality === "dim7") mk("span", "gjc-ch-7-std", "7", row);
    if (st.quality === "maj7" || st.quality === "maj") {
      var maj = mk("span", "gjc-ch-maj7", null, row);
      mk("span", "gjc-maj-tri", null, maj).appendChild(triSvg());
      if (st.quality === "maj7") mk("span", "gjc-maj-7", "7", maj);
    }
    if (st.quality === "six") mk("span", "gjc-ch-7-std", "6", row);
    if (st.susNum) {
      var su = mk("span", "gjc-ch-sus", null, row);
      mk("span", "gjc-sus-lbl", "sus", su);
      mk("span", "gjc-sus-num", st.susNum, su);
    }
    if (st.tensions.length) {
      var stack = mk("span", "gjc-ch-tens-stack", null, row);
      st.tensions.forEach(function (t) {
        accInto(mk("span", "gjc-ch-ten-item", null, stack), t, { flat: "gjc-flat-ten", sharp: "gjc-sharp-ten", txt: "gjc-ten-num" });
      });
    }
    if (st.alt) mk("span", "gjc-ch-alt", "alt", row);
    if (st.bass) {
      var sl = mk("span", "gjc-ch-slash", null, row);
      mk("span", null, "/", sl);
      accInto(sl, st.bass, { flat: "gjc-flat-root", sharp: "gjc-sharp-root" });
    }
  }
  function renderChordInto(el, str) {
    el.innerHTML = "";
    var t = String(str || "").trim();
    if (!t) return;
    var inner = mk("span", "gjc-ch-wrap", null, el);
    var poly = splitPoly(t);
    if (poly) {
      var box = mk("span", "gjc-polychord", null, inner);
      renderSingleInto(mk("span", "gjc-poly-top", null, box), poly.top);
      mk("span", "gjc-poly-bar", "", box);
      renderSingleInto(mk("span", "gjc-poly-bot", null, box), poly.bottom);
      return;
    }
    renderSingleInto(inner, t);
  }

  /* ── model ── */
  var MAX_ROWS = 12, SCHEMA = 3;
  var KEY_SONGS = "gjps_chord_chart_v2_songs", KEY_FOLDERS = "gjps_chord_chart_v2_folders", KEY_LEGACY = "gjps_chord_chart_v1";
  function beats(s) {
    var p = String((s || currentSong).timeSig || "4/4").split("/");
    return clamp(parseInt(p[0], 10) || 4, 2, 12);
  }
  function makeBar(n) {
    n = n || 4;
    var b = {
      chords: [], narrowSlots: [], section: "", sectionBreak: false, topText: "", topTextColor: "white", topTextAlign: "left",
      repeatStart: false, repeatEnd: false, doubleBarStart: false, doubleBarEnd: false, repeatTimes: 0, ending: "",
      coda: false, segno: false, note: "", isPercent: false, lineBreak: false, overflow: []
    };
    for (var i = 0; i < n; i++) { b.chords.push(""); b.narrowSlots.push(false); }
    return b;
  }
  function normSong(s) {
    if (!s) return s;
    if (s.composer2 === undefined) s.composer2 = "";
    if (s.tempo === undefined) s.tempo = "";
    if (s.spell === undefined) s.spell = "auto";
    if (s.schema === undefined) s.schema = SCHEMA;
    return s;
  }
  function ensureSlots(s) {
    s = s || currentSong;
    normSong(s);
    var n = beats(s);
    (s.bars || []).forEach(function (b) {
      if (!Array.isArray(b.chords)) b.chords = [];
      if (!Array.isArray(b.overflow)) b.overflow = [];
      while (b.chords.length < n) b.chords.push(b.overflow.shift() || "");
      if (b.chords.length > n) { b.overflow = b.chords.slice(n).concat(b.overflow); b.chords.length = n; }
      if (!Array.isArray(b.narrowSlots)) b.narrowSlots = [];
      while (b.narrowSlots.length < n) b.narrowSlots.push(false);
      if (b.narrowSlots.length > n) b.narrowSlots.length = n;
      ["topText", "topTextColor", "topTextAlign", "section", "ending", "note"].forEach(function (k) {
        if (b[k] === undefined) b[k] = k === "topTextColor" ? "white" : k === "topTextAlign" ? "left" : "";
      });
      ["sectionBreak", "repeatStart", "repeatEnd", "doubleBarStart", "doubleBarEnd", "coda", "segno", "isPercent", "lineBreak"].forEach(function (k) {
        if (b[k] === undefined) b[k] = false;
      });
      if (b.repeatTimes === undefined) b.repeatTimes = 0;
    });
  }
  function loadJSON(k, def) {
    try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : def; } catch (e) { return def; }
  }
  function saveJSON(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (e) { toast(L("⚠ No s'ha pogut desar (espai ple?)", "⚠ No se ha podido guardar (¿espacio lleno?)")); return false; }
  }
  var folders = loadJSON(KEY_FOLDERS, null) || [{ id: "folder-jazz", name: "Jazz Standards" }, { id: "folder-pop-rock", name: "Pop / Rock" }];
  var songs = loadJSON(KEY_SONGS, null);
  if (!Array.isArray(songs) || !songs.length) {
    var leg = loadJSON(KEY_LEGACY, null);
    songs = (Array.isArray(leg) && leg.length) ? leg : [sampleSong()];
    songs.forEach(function (s) { if (s.folderId === undefined) s.folderId = ""; normSong(s); ensureSlots(s); });
    saveJSON(KEY_SONGS, songs);
  }
  songs.forEach(function (s) { normSong(s); ensureSlots(s); });
  saveJSON(KEY_FOLDERS, folders);
  function sampleSong() {
    var s = {
      id: "autumn-leaves-std", folderId: "folder-jazz", title: "Autumn Leaves", feel: "Medium Swing", tempo: "120",
      composer: "Bill Evans Cover", composer2: "", timeSig: "4/4", barsPerRow: 4, bars: []
    };
    [
      ["C-7", true, false, 0], ["F7", false, false, 0], ["BbΔ7", false, false, 0], ["EbΔ7", false, true, 2],
      ["Aø", false, false, 0], ["D7b9#9", false, false, 0], ["G-7", false, false, 0], ["", false, false, 0]
    ].forEach(function (r, i) {
      var b = makeBar(4);
      b.chords[0] = r[0]; b.repeatStart = r[1]; b.repeatEnd = r[2]; b.repeatTimes = r[3];
      if (i === 0) b.section = "A";
      if (i === 4) { b.section = "B"; b.sectionBreak = true; }
      if (i === 3 || i === 7) b.lineBreak = true;
      if (i === 7) b.isPercent = true;
      s.bars.push(b);
    });
    return s;
  }

  /* ── estat ── */
  var filter = "ALL", query = "", sidebarOpen = true, editMode = false, metaOpen = false, paperMode = false;
  var wakeSentinel = null, mobileZoom = 1, transpose = 0, barIdx = 0, slotIdx = 0, keypadMode = "chord";
  var currentId = songs[0] ? songs[0].id : null;
  var currentSong = normSong(clone(songs[0] || {
    id: uid("chart-"), folderId: "", title: "New Chord Chart", feel: "Medium Swing", tempo: "",
    composer: "", composer2: "", timeSig: "4/4", barsPerRow: 4, bars: [makeBar(4), makeBar(4), makeBar(4), makeBar(4)]
  }));
  var undoStack = [], redoStack = [], MAX_UNDO = 45, lastTypeTs = 0, dirty = false, autosaveTimer = null, clipboardSlot = null;

  function snapshot() { return JSON.stringify({ song: currentSong, bar: barIdx, slot: slotIdx }); }
  function pushUndo(coalesce) {
    var now = Date.now();
    if (coalesce && undoStack.length && now - lastTypeTs < 850) { lastTypeTs = now; return; }
    lastTypeTs = coalesce ? now : 0;
    var s = snapshot();
    if (undoStack.length && undoStack[undoStack.length - 1] === s) return;
    undoStack.push(s);
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack.length = 0;
  }
  function restoreFrom(raw) {
    var p = JSON.parse(raw);
    currentSong = normSong(p.song);
    ensureSlots(currentSong);
    barIdx = clamp(p.bar || 0, 0, currentSong.bars.length - 1);
    slotIdx = clamp(p.slot || 0, 0, beats() - 1);
    lastTypeTs = 0;
    markDirty();
    scheduleRender();
  }
  function performUndo() { if (!undoStack.length) return; redoStack.push(snapshot()); restoreFrom(undoStack.pop()); }
  function performRedo() { if (!redoStack.length) return; undoStack.push(snapshot()); restoreFrom(redoStack.pop()); }
  function clearHistory() { undoStack = []; redoStack = []; lastTypeTs = 0; }
  function setDirtyUI() { if (dirtyBadge) dirtyBadge.style.display = dirty ? "inline-flex" : "none"; }

  function markDirty() {
    dirty = true;
    setDirtyUI();
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(function () { persist(true); }, 700);
  }
  function persist(silent) {
    var snap = clone(currentSong);
    snap.schema = SCHEMA;
    var found = false;
    for (var i = 0; i < songs.length; i++) {
      if (songs[i].id === snap.id) { songs[i] = snap; found = true; break; }
    }
    if (!found) songs.unshift(snap);
    if (saveJSON(KEY_SONGS, songs)) { dirty = false; setDirtyUI(); }
    scheduleRender({ library: true });
    if (!silent) toast("💾 " + L("Desat", "Guardado"));
  }
  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  /* ── sistemes ── */
  function buildSystems(bars, cols) {
    var sys = [], cur = [];
    for (var i = 0; i < bars.length; i++) {
      if (bars[i].sectionBreak && cur.length) { sys.push(cur); cur = []; }
      cur.push({ bar: bars[i], index: i });
      if (cur.length >= cols || bars[i].lineBreak) { sys.push(cur); cur = []; }
    }
    if (cur.length) sys.push(cur);
    return sys;
  }
  function rowScale(n) {
    if (!n || n <= 6) return 1;
    return Math.max(0.66, Math.round((1 - Math.min(n - 6, MAX_ROWS - 6) * 0.045) * 1000) / 1000);
  }
  function activeBar() {
    if (!currentSong.bars.length) currentSong.bars.push(makeBar(beats()));
    barIdx = clamp(barIdx, 0, currentSong.bars.length - 1);
    return currentSong.bars[barIdx];
  }
  function activeChord() {
    var b = activeBar();
    if (b.isPercent) return "%";
    slotIdx = clamp(slotIdx, 0, beats() - 1);
    return b.chords[slotIdx] || "";
  }
  function spellHint() { return currentSong.spell === "flat" ? true : currentSong.spell === "sharp" ? false : undefined; }

  function setChord(val, coalesce) {
    pushUndo(!!coalesce);
    var b = activeBar();
    ensureSlots(currentSong);
    slotIdx = clamp(slotIdx, 0, beats() - 1);
    var clean = capRoots(val).trim();
    if (clean === "%") { b.isPercent = true; b.chords = b.chords.map(function () { return ""; }); }
    else {
      b.isPercent = false;
      if (transpose) {
        var storedRoot = parseChord(b.chords[slotIdx] || clean).root;
        b.chords[slotIdx] = transposeChord(clean, -transpose, preferFlats(storedRoot));
      } else b.chords[slotIdx] = clean;
    }
    markDirty();
    scheduleRender({ sheet: true, dock: true });
  }
  function narrowPair() {
    pushUndo(false);
    var b = activeBar(), n = beats(), i = clamp(slotIdx, 0, n - 1);
    var a = i % 2 === 0 ? i : i - 1, z = Math.min(n - 1, a + 1);
    var next = !(b.narrowSlots[i] || b.narrowSlots[a] || b.narrowSlots[z]);
    for (var s = a; s <= z; s++) b.narrowSlots[s] = next;
    markDirty();
    scheduleRender({ sheet: true, dock: true });
  }
  function isNarrow(b, i) {
    if (!b || !Array.isArray(b.narrowSlots)) return false;
    if (b.narrowSlots[i]) return true;
    var a = i % 2 === 0 ? i : i - 1, z = Math.min(b.narrowSlots.length - 1, a + 1);
    var has = false;
    for (var k = a; k <= z; k++) if (b.chords && b.chords[k]) has = true;
    return has && !!(b.narrowSlots[a] && b.narrowSlots[z]);
  }

  /* ── operacions de compàs ── */
  function addBar(after) {
    var cols = parseInt(currentSong.barsPerRow, 10) || 4;
    if (buildSystems(currentSong.bars, cols).length >= MAX_ROWS) {
      uiAlert(L("S'ha assolit el límit de " + MAX_ROWS + " files per mantenir una sola pàgina.", "Se ha alcanzado el límite de " + MAX_ROWS + " filas para mantener una sola página."));
      return;
    }
    pushUndo(false);
    var pos = clamp(barIdx + (after ? 1 : 0), 0, currentSong.bars.length);
    currentSong.bars.splice(pos, 0, makeBar(beats()));
    barIdx = pos; slotIdx = 0;
    markDirty();
    scheduleRender();
  }
  function delBar() {
    pushUndo(false);
    if (currentSong.bars.length <= 1) currentSong.bars[0] = makeBar(beats());
    else currentSong.bars.splice(barIdx, 1);
    barIdx = clamp(barIdx, 0, currentSong.bars.length - 1); slotIdx = 0;
    markDirty();
    scheduleRender();
  }
  function dupBar() {
    var cols = parseInt(currentSong.barsPerRow, 10) || 4;
    if (buildSystems(currentSong.bars, cols).length >= MAX_ROWS) {
      uiAlert(L("S'ha assolit el límit de " + MAX_ROWS + " files per mantenir una sola pàgina.", "Se ha alcanzado el límite de " + MAX_ROWS + " filas para mantener una sola página."));
      return;
    }
    pushUndo(false);
    currentSong.bars.splice(barIdx + 1, 0, clone(activeBar()));
    barIdx++; slotIdx = 0;
    markDirty();
    scheduleRender();
  }
  function moveBarH(d) {
    var t = barIdx + d;
    if (t < 0 || t >= currentSong.bars.length) return;
    pushUndo(false);
    var tmp = currentSong.bars[barIdx];
    currentSong.bars[barIdx] = currentSong.bars[t];
    currentSong.bars[t] = tmp;
    barIdx = t;
    markDirty();
    scheduleRender();
  }
  function copySlot() { clipboardSlot = activeChord(); toast(L("⧉ Slot copiat", "⧉ Slot copiado")); }
  function pasteSlot() { if (clipboardSlot === null) return; setChord(clipboardSlot, false); }
  function moveSlot(d) {
    var n = beats(), next = slotIdx + d;
    if (next < 0) { if (barIdx > 0) { barIdx--; slotIdx = n - 1; } else slotIdx = 0; }
    else if (next >= n) { if (barIdx < currentSong.bars.length - 1) { barIdx++; slotIdx = 0; } else { addBar(true); slotIdx = 0; return; } }
    else slotIdx = next;
    scheduleRender({ sheet: true, dock: true });
  }
  function moveBarV(d) {
    var cols = parseInt(currentSong.barsPerRow, 10) || 4;
    var sys = buildSystems(currentSong.bars, cols);
    var si = -1, pos = -1;
    for (var i = 0; i < sys.length; i++) for (var j = 0; j < sys[i].length; j++) if (sys[i][j].index === barIdx) { si = i; pos = j; }
    var ts = si + d;
    if (ts < 0 || ts >= sys.length) return;
    barIdx = sys[ts][clamp(pos, 0, sys[ts].length - 1)].index; slotIdx = 0;
    scheduleRender({ sheet: true, dock: true });
  }

  /* ── CSS ── */
  var oldSt = document.getElementById("gjChordStyles"); if (oldSt) oldSt.remove();
  var stEl = mk("style", null, [
    "#gjChordModal{display:none;position:fixed;inset:0;z-index:2147483640;background:rgba(0,0,0,.88);backdrop-filter:blur(6px);align-items:stretch;justify-content:center;padding:0;overflow:hidden;box-sizing:border-box;}",
    "#gjChordModal.on{display:flex !important;}",
    "body.gjc-host-edit-suppressed [data-edit-mode],body.gjc-host-edit-suppressed [data-editing],body.gjc-host-edit-suppressed [class*='edit-mode'],body.gjc-host-edit-suppressed [class*='editMode'],body.gjc-host-edit-suppressed [id*='editMode'],body.gjc-host-edit-suppressed [id*='edit-mode'],body.gjc-host-edit-suppressed .fab,body.gjc-host-edit-suppressed .fabs,body.gjc-host-edit-suppressed [class*='fab-']{display:none !important;}",
    ".gjc-console{width:100vw;max-width:100vw;height:100dvh;min-height:100dvh;max-height:100dvh;margin:0;background:var(--card);color:var(--ink);border:none;border-radius:0;padding:8px 14px 10px;display:flex;flex-direction:column;gap:6px;box-sizing:border-box;overflow:hidden;}",
    ".gjc-console.paper-only{padding:6px 8px 8px !important;gap:0 !important;background:#0b0c10;}",
    ".gjc-console.paper-only .gjc-top,.gjc-console.paper-only .gjc-toolbar,.gjc-console.paper-only .gjc-sidebar{display:none !important;}",
    ".gjc-console.paper-only .gjc-body{padding-right:0 !important;padding-bottom:0 !important;}",
    ".gjc-console.paper-only .gjc-sheet{border-radius:10px !important;}",
    ".gjc-exit-paper-btn{position:fixed;top:10px;right:12px;z-index:2147483647;background:rgba(20,22,28,.82);color:#f5f6fa;border:1.5px solid var(--gold);border-radius:999px;padding:6px 12px;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.5);}",
    ".gjc-top{display:flex;align-items:center;gap:8px;padding-bottom:6px;border-bottom:1px solid var(--hair-2);flex:0 0 auto;min-width:0;flex-wrap:wrap;}",
    ".gjc-brand{flex:1 1 auto;min-width:150px;font-size:12px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--gold);display:flex;align-items:center;gap:8px;overflow:hidden;}",
    ".gjc-brand-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".gjc-mode-badge{font-size:10px;padding:2px 8px;border-radius:999px;font-weight:800;letter-spacing:.06em;border:1px solid var(--hair-2);background:var(--bg);color:var(--ink);}",
    ".gjc-mode-badge.edit{border-color:var(--gold);color:var(--gold);background:rgba(232,176,75,.12);}",
    ".gjc-dirty{display:none;font-size:10px;padding:2px 8px;border-radius:999px;font-weight:800;border:1px solid rgba(255,92,92,.5);color:#ff7b7b;background:rgba(255,92,92,.08);}",
    ".gjc-btn-icon{width:34px;height:34px;min-width:34px;min-height:34px;padding:0;border-radius:50%;border:1px solid var(--hair-2);background:var(--bg);color:var(--ink);font-size:14px;display:grid;place-items:center;cursor:pointer;flex:0 0 34px;transition:border-color .15s,color .15s;touch-action:manipulation;-webkit-tap-highlight-color:transparent;}",
    ".gjc-btn-icon:hover{border-color:var(--gold);color:var(--gold);}",
    ".gjc-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:var(--bg);border:1px solid var(--hair-2);border-radius:12px;padding:5px 9px;flex:0 0 auto;min-width:0;box-sizing:border-box;}",
    ".gjc-meta-drawer{display:none;align-items:center;gap:6px;flex-wrap:wrap;width:100%;padding-top:6px;margin-top:2px;border-top:1px solid var(--hair-2);}",
    ".gjc-console.editing .gjc-meta-drawer.open{display:flex;}",
    ".gjc-zoom-wrap{display:none;align-items:center;gap:4px;}",
    ".gjc-pill{border:1px solid var(--hair-2);background:var(--card);color:var(--ink);border-radius:9px;padding:4px 9px;font-size:11.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:all .12s;white-space:nowrap;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;}",
    ".gjc-pill:hover:not(:disabled){border-color:var(--gold);}",
    ".gjc-pill:disabled{opacity:.42;cursor:not-allowed;}",
    ".gjc-pill.on{background:var(--gold);border-color:transparent;color:#111;font-weight:800;}",
    ".gjc-pill.pdf{background:rgba(232,176,75,.16);border-color:var(--gold);color:var(--gold);font-weight:800;}",
    ".gjc-pill.pdf:hover{background:var(--gold);color:#111;}",
    ".gjc-pill.undo{border-color:rgba(76,201,240,.55);color:#4cc9f0;background:rgba(76,201,240,.1);}",
    ".gjc-pill.undo:hover:not(:disabled){border-color:#4cc9f0;background:rgba(76,201,240,.22);}",
    ".gjc-pill.danger{border-color:rgba(255,92,92,.45);color:#ff7b7b;background:rgba(255,92,92,.08);}",
    ".gjc-pill.danger:hover{border-color:#ff5c5c;color:#fff;background:#d32f2f;}",
    ".gjc-sel{background:var(--card);color:var(--ink);border:1px solid var(--hair-2);border-radius:8px;padding:4px 8px;font-size:11.5px;font-weight:700;cursor:pointer;max-width:190px;}",
    ".gjc-inp{background:var(--card);color:var(--ink);border:1px solid var(--hair-2);border-radius:8px;padding:4px 9px;font-size:12px;font-weight:700;min-width:0;}",
    ".gjc-inp.tempo-inp{width:84px;flex:0 0 84px;}",
    ".gjc-inp:focus{outline:none;border-color:var(--gold);}",
    ".gjc-workspace{flex:1 1 0;min-height:0;display:flex;gap:12px;overflow:hidden;}",
    ".gjc-sidebar{width:255px;min-width:220px;max-width:285px;flex:0 0 255px;background:var(--bg);border:1px solid var(--hair-2);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px;overflow:hidden;z-index:5;}",
    ".gjc-sidebar.hidden{display:none !important;}",
    ".gjc-sb-head{display:flex;align-items:center;justify-content:space-between;gap:6px;}",
    ".gjc-sb-title{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--gold);}",
    ".gjc-sb-search{width:100%;box-sizing:border-box;background:var(--card);color:var(--ink);border:1px solid var(--hair-2);border-radius:8px;padding:5px 8px;font-size:11.5px;}",
    ".gjc-sb-folders{display:flex;flex-direction:column;gap:3px;max-height:165px;overflow-y:auto;padding-bottom:6px;border-bottom:1px solid var(--hair-2);}",
    ".gjc-folder-row{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:5px 8px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid transparent;transition:all .1s;}",
    ".gjc-folder-row:hover{background:var(--card);border-color:var(--hair-2);}",
    ".gjc-folder-row.active{background:rgba(232,176,75,.15);border-color:var(--gold);color:var(--gold);}",
    ".gjc-folder-name{flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".gjc-folder-actions{display:flex;align-items:center;gap:2px;flex:0 0 auto;}",
    ".gjc-mini-btn{border:none;background:transparent;color:inherit;opacity:.72;cursor:pointer;font-size:11px;padding:2px 4px;border-radius:4px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;}",
    ".gjc-mini-btn:hover{opacity:1;background:rgba(255,255,255,.08);}",
    ".gjc-sb-songs{flex:1 1 0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:4px;}",
    ".gjc-song-item{padding:7px 9px;border-radius:9px;background:var(--card);border:1px solid var(--hair-2);cursor:pointer;display:flex;flex-direction:column;gap:3px;transition:border-color .12s;}",
    ".gjc-song-item:hover{border-color:var(--gold);}",
    ".gjc-song-item.active{border-color:var(--gold);background:rgba(232,176,75,.1);}",
    ".gjc-song-row1{display:flex;align-items:center;justify-content:space-between;gap:6px;}",
    ".gjc-song-name{font-size:12.5px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".gjc-song-meta{font-size:10.5px;opacity:.72;display:flex;align-items:center;justify-content:space-between;gap:4px;}",
    ".gjc-song-folder-tag{font-size:10px;padding:1px 6px;border-radius:999px;background:var(--bg);border:1px solid var(--hair-2);max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".gjc-main{flex:1 1 0;min-width:0;min-height:0;display:flex;flex-direction:column;gap:8px;overflow:hidden;position:relative;}",
    ".gjc-body{flex:1 1 0;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:8px;padding-right:4px;box-sizing:border-box;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y;}",
    ".gjc-body.editing-pad{padding-bottom:440px;scroll-padding-bottom:440px;}",
    ".gjc-sheet{--chord-zoom:1;--sheet-scale:1;--std-font:'Avenir Next','Futura','Helvetica Neue',Arial,sans-serif;background:#0b0c10;color:#f5f6fa;border:1.5px solid var(--hair-2);border-radius:16px;padding:calc(18px * var(--sheet-scale,1)) calc(22px * var(--sheet-scale,1)) calc(20px * var(--sheet-scale,1));display:flex;flex-direction:column;gap:calc(15px * var(--sheet-scale,1));box-sizing:border-box;font-family:var(--std-font);width:calc(100% * var(--chord-zoom,1));min-width:calc(100% * var(--chord-zoom,1));flex-shrink:0;touch-action:pan-x pan-y;}",
    "[data-theme='sepia'] .gjc-sheet{background:#fbf6ea;color:#1d1914;border-color:#d5c7ae;}",
    "[data-theme='blue'] .gjc-sheet{background:#0e1d36;color:#eef5ff;border-color:#2b4978;}",
    ".gjc-sheet-head{display:flex;flex-direction:column;gap:5px;border-bottom:1.2px solid rgba(140,150,170,.32);padding-bottom:8px;min-width:0;}",
    ".gjc-sheet-title-row{display:flex;align-items:baseline;justify-content:center;position:relative;min-height:28px;min-width:0;}",
    ".gjc-sheet-title{font-family:var(--std-font);font-size:calc(clamp(28px,2.9vw,37px) * var(--chord-zoom,1) * var(--sheet-scale,1));font-weight:700;letter-spacing:-.015em;text-align:center;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}",
    ".gjc-sheet-sub{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;font-family:var(--std-font);font-size:calc(clamp(18px,1.55vw,21px) * var(--chord-zoom,1) * var(--sheet-scale,1));line-height:1.32;min-width:0;}",
    ".gjc-sheet-left-meta{display:flex;align-items:center;gap:12px;flex-wrap:wrap;min-width:0;}",
    ".gjc-sheet-feel{font-style:italic;font-size:1.06em;font-weight:600;opacity:.96;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".gjc-sheet-tempo{display:inline-flex;align-items:center;gap:4px;font-size:1.04em;font-weight:700;opacity:.96;white-space:nowrap;}",
    ".gjc-tempo-note{font-style:normal;font-size:1.08em;line-height:1;}",
    ".gjc-sheet-comp-stack{display:flex;flex-direction:column;align-items:flex-end;gap:2px;text-align:right;min-width:0;}",
    ".gjc-sheet-comp{font-size:1.08em;font-weight:700;opacity:.96;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".gjc-sheet-comp2{font-weight:600;font-style:italic;opacity:.88;font-size:.98em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".gjc-systems{display:flex;flex-direction:column;gap:calc(18px * var(--sheet-scale,1));padding-left:calc(28px * var(--chord-zoom,1) * var(--sheet-scale,1));}",
    ".gjc-system{display:grid;grid-template-columns:repeat(var(--cols,4),minmax(0,1fr));align-items:stretch;position:relative;padding-top:calc(24px * var(--sheet-scale,1));scroll-margin-bottom:380px;}",
    ".gjc-system.section-sep{margin-top:calc(5px * var(--sheet-scale,1));padding-top:calc(28px * var(--sheet-scale,1));border-top:2px dashed rgba(229,57,53,.52);}",
    ".gjc-sec-break-tag{position:absolute;top:-11px;left:0;background:rgba(229,57,53,.14);color:#ef5350;border:1px solid rgba(229,57,53,.55);border-radius:999px;padding:1px 8px;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;line-height:1.25;pointer-events:none;z-index:4;}",
    ".gjc-meter-gutter{position:absolute;left:calc(-28px * var(--chord-zoom,1) * var(--sheet-scale,1));top:calc(24px * var(--sheet-scale,1));bottom:0;width:calc(22px * var(--chord-zoom,1) * var(--sheet-scale,1));display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:var(--std-font);font-size:calc(19px * var(--chord-zoom,1) * var(--sheet-scale,1));font-weight:800;line-height:.95;color:#e53935;pointer-events:none;z-index:3;}",
    ".gjc-system.section-sep .gjc-meter-gutter{top:calc(28px * var(--sheet-scale,1));}",
    ".gjc-bar{position:relative;min-height:calc(78px * var(--chord-zoom,1) * var(--sheet-scale,1));padding:calc(5px * var(--sheet-scale,1)) 7px;border-left:1.8px solid currentColor;display:flex;flex-direction:column;justify-content:center;box-sizing:border-box;transition:background .12s;overflow:visible;scroll-margin-bottom:380px;}",
    ".gjc-bar.editable{cursor:pointer;}",
    ".gjc-bar:last-child{border-right:1.8px solid currentColor;}",
    ".gjc-bar.dbl-start{border-left:none;padding-left:13px;}",
    ".gjc-bar.dbl-start::before{content:'';position:absolute;top:0;left:0;bottom:0;border-left:1.8px solid #d32f2f;pointer-events:none;z-index:2;}",
    ".gjc-bar.dbl-start::after{content:'';position:absolute;top:0;left:6px;bottom:0;border-left:2.4px solid #d32f2f;pointer-events:none;z-index:2;}",
    ".gjc-bar.dbl-end{border-right:none;padding-right:13px;}",
    ".gjc-bar.dbl-end .gjc-dbl-end-lines{position:absolute;top:0;right:0;bottom:0;width:10px;pointer-events:none;z-index:2;}",
    ".gjc-bar.dbl-end .gjc-dbl-end-lines::before{content:'';position:absolute;top:0;right:6px;bottom:0;border-right:2.4px solid #d32f2f;}",
    ".gjc-bar.dbl-end .gjc-dbl-end-lines::after{content:'';position:absolute;top:0;right:0;bottom:0;border-right:1.8px solid #d32f2f;}",
    ".gjc-bar.rep-start{border-left:none;padding-left:23px;}",
    ".gjc-bar.rep-start::before,.gjc-bar.rep-start::after{display:none;}",
    ".gjc-rep-bracket-start{position:absolute;top:-2px;left:0;bottom:-2px;width:12px;pointer-events:none;z-index:2;}",
    ".gjc-rep-bracket-start svg{width:100%;height:100%;display:block;overflow:visible;}",
    ".gjc-bar.rep-start .gjc-rep-dots-start{position:absolute;left:13px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:6px;pointer-events:none;z-index:2;}",
    ".gjc-bar.rep-start .gjc-rep-dots-start span{width:4px;height:4px;border-radius:50%;background:#d32f2f;}",
    ".gjc-bar.rep-end{border-right:none;padding-right:20px;}",
    ".gjc-bar.rep-end:not(:last-child)::after{display:none;}",
    ".gjc-rep-bracket-end{position:absolute;top:-2px;right:0;bottom:-2px;width:12px;pointer-events:none;z-index:2;}",
    ".gjc-rep-bracket-end svg{width:100%;height:100%;display:block;overflow:visible;}",
    ".gjc-bar.rep-end .gjc-rep-dots-end{position:absolute;right:13px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:6px;pointer-events:none;z-index:2;}",
    ".gjc-bar.rep-end .gjc-rep-dots-end span{width:4px;height:4px;border-radius:50%;background:#d32f2f;}",
    ".gjc-bar.selected{background:rgba(232,176,75,.11);box-shadow:inset 0 0 0 1.6px rgba(232,176,75,.85);border-radius:4px;}",
    ".gjc-sec-box{position:absolute;top:calc(-22px * var(--sheet-scale,1));left:-1px;background:#d32f2f;color:#fff;font-family:var(--std-font);font-size:calc(14px * var(--chord-zoom,1) * var(--sheet-scale,1));font-weight:800;line-height:1.05;padding:2.5px 8px;border-radius:4px;letter-spacing:.03em;z-index:3;white-space:nowrap;-webkit-print-color-adjust:exact;print-color-adjust:exact;}",
    ".gjc-top-text{position:absolute;top:calc(-21px * var(--sheet-scale,1));left:6px;right:6px;font-family:var(--std-font);font-size:calc(14.5px * var(--chord-zoom,1) * var(--sheet-scale,1));font-weight:700;font-style:italic;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:2;line-height:1.15;}",
    ".gjc-top-text.col-white{color:#f5f6fa;}",
    "[data-theme='sepia'] .gjc-top-text.col-white{color:#1d1914;}",
    ".gjc-top-text.col-red{color:#e53935;}",
    ".gjc-top-text.align-left{text-align:left;}",
    ".gjc-top-text.align-right{text-align:right;}",
    ".gjc-ending{position:absolute;top:calc(-20px * var(--sheet-scale,1));left:2px;right:2px;font-family:var(--std-font);font-size:calc(13.5px * var(--chord-zoom,1) * var(--sheet-scale,1));font-weight:800;color:#e53935;border-top:2px solid #e53935;border-left:2px solid #e53935;padding:1px 6px 1px 5px;line-height:1.15;z-index:3;}",
    ".gjc-coda{position:absolute;top:calc(-23px * var(--sheet-scale,1));right:4px;width:22px;height:22px;color:#e53935;display:inline-flex;align-items:center;justify-content:center;z-index:3;background:inherit;border-radius:50%;}",
    ".gjc-coda-svg{width:22px;height:22px;display:block;}",
    ".gjc-segno{position:absolute;top:calc(-23px * var(--sheet-scale,1));left:4px;height:21px;color:#e53935;display:inline-flex;align-items:center;justify-content:center;z-index:3;}",
    ".gjc-segno-svg{width:26px;height:20px;display:block;}",
    ".gjc-bar-note{position:absolute;bottom:-15px;right:6px;font-family:var(--std-font);font-size:calc(13px * var(--chord-zoom,1) * var(--sheet-scale,1));font-weight:600;opacity:.92;}",
    ".gjc-bar-slots{position:relative;display:grid;width:100%;min-height:calc(48px * var(--chord-zoom,1) * var(--sheet-scale,1));align-items:center;align-content:center;column-gap:3px;}",
    ".gjc-slot{min-width:0;min-height:calc(48px * var(--chord-zoom,1) * var(--sheet-scale,1));display:flex;align-items:center;justify-content:flex-start;border-radius:4px;font-family:var(--std-font);font-size:calc(clamp(25px,2.85vw,36px) * var(--chord-zoom,1) * var(--sheet-scale,1));font-weight:700;line-height:1;padding:0 1px;user-select:none;text-align:left;white-space:nowrap;overflow:visible;-webkit-font-smoothing:antialiased;box-sizing:border-box;}",
    ".gjc-slot.group-start{margin-left:7px;}",
    ".gjc-ch-wrap{display:inline-flex;align-items:center;transform-origin:left center;line-height:1;}",
    ".gjc-ch-single{display:inline-flex;align-items:center;line-height:1;gap:0;}",
    ".gjc-ch-root{font-family:var(--std-font);font-size:1em;font-weight:700;line-height:1;display:inline-flex;align-items:center;letter-spacing:-0.02em;}",
    ".gjc-ch-suf{font-family:var(--std-font);font-size:.8em;font-weight:600;line-height:1;margin-left:0;display:inline-flex;align-items:center;letter-spacing:-0.02em;}",
    ".gjc-flat{font-family:'Times New Roman','Georgia',serif;font-style:normal;font-weight:700;line-height:1;display:inline-flex;align-items:center;transform:translateY(-0.07em);text-shadow:0.3px 0 0 currentColor;}",
    ".gjc-flat-root{font-size:0.84em;margin:0 0 0 -0.02em;}",
    ".gjc-flat-sm{font-size:0.82em;margin:0 0 0 -0.02em;}",
    ".gjc-flat-ten{font-size:1.08em;margin-right:0;}",
    ".gjc-sharp{font-family:'Times New Roman','Georgia',serif;font-style:normal;font-weight:700;line-height:1;display:inline-flex;align-items:center;transform:translateY(-0.05em);text-shadow:0.25px 0 0 currentColor;}",
    ".gjc-sharp-root{font-size:0.85em;margin:0 0.02em 0 -0.02em;}",
    ".gjc-sharp-sm{font-size:0.83em;margin:0 0.02em 0 -0.02em;}",
    ".gjc-sharp-ten{font-size:1.08em;margin-right:0;}",
    ".gjc-ch-maj7{display:inline-flex;align-items:flex-start;line-height:1;margin-left:1px;transform:translateY(-0.14em);font-family:var(--std-font);font-size:.68em;font-weight:700;}",
    ".gjc-maj-tri{display:inline-flex;align-items:center;line-height:1;}",
    ".gjc-tri-svg{width:0.88em;height:0.88em;display:block;transform:translateY(0.03em);}",
    ".gjc-maj-7{font-size:1.04em;line-height:1;margin-left:0.5px;}",
    ".gjc-ch-7-std{font-family:var(--std-font);font-size:.8em;font-weight:600;line-height:1;margin-left:0.5px;transform:translateY(0.03em);display:inline-flex;align-items:center;}",
    ".gjc-ch-sus{display:inline-flex;align-items:center;line-height:1;margin-left:1.5px;font-family:var(--std-font);font-size:.72em;font-weight:600;}",
    ".gjc-sus-lbl{line-height:1;display:inline-flex;align-items:center;}",
    ".gjc-sus-num{line-height:1;margin-left:0.5px;display:inline-flex;align-items:center;transform:translateY(0.01em);}",
    ".gjc-ch-tens-stack{display:inline-flex;flex-direction:column;justify-content:center;align-items:flex-start;margin-left:2px;font-family:var(--std-font);line-height:1.05;gap:1px;}",
    ".gjc-ch-ten-item{font-size:.58em;font-weight:700;line-height:1;display:inline-flex;align-items:center;}",
    ".gjc-ten-num{font-size:0.96em;line-height:1;}",
    ".gjc-ch-alt{font-family:var(--std-font);font-size:.52em;font-weight:700;line-height:1;margin-left:1px;display:inline-flex;align-items:center;letter-spacing:-0.02em;}",
    ".gjc-ch-slash{font-family:var(--std-font);font-size:.76em;font-weight:700;line-height:1;margin-left:0.5px;display:inline-flex;align-items:center;}",
    ".gjc-polychord{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;margin:0 2px;font-size:.62em;}",
    ".gjc-poly-top,.gjc-poly-bot{display:inline-flex;align-items:center;justify-content:center;line-height:1;padding:1px 2px;}",
    ".gjc-poly-bar{display:block;width:100%;min-width:22px;height:1.6px;background:currentColor;margin:2px 0;opacity:.92;}",
    ".gjc-slot.narrow-slot .gjc-ch-wrap{transform:scaleX(0.68);}",
    ".gjc-slot.active-slot{background:rgba(76,201,240,.22);outline:1.5px solid #4cc9f0;}",
    ".gjc-slot.empty-slot::after{content:'·';opacity:.32;font-size:16px;line-height:1;}",
    ".gjc-sheet.view-only .gjc-slot.empty-slot::after{display:none !important;}",
    ".gjc-percent{width:100%;height:calc(46px * var(--chord-zoom,1) * var(--sheet-scale,1));display:flex;align-items:center;justify-content:center;opacity:.95;}",
    ".gjc-pct-svg{width:calc(34px * var(--chord-zoom,1) * var(--sheet-scale,1));height:calc(30px * var(--chord-zoom,1) * var(--sheet-scale,1));display:block;}",
    ".gjc-rep-badge{position:absolute;bottom:-15px;left:5px;font-family:var(--std-font);font-size:calc(12.5px * var(--sheet-scale,1));font-weight:700;color:#d32f2f;}",
    ".gjc-editor-dock{position:fixed;bottom:8px;left:281px;right:14px;max-height:38dvh;overflow-y:auto;transform-origin:top left;background:var(--bg);border:1.5px solid var(--gold);border-radius:14px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;z-index:2147483647;box-shadow:0 -8px 28px rgba(0,0,0,.78);box-sizing:border-box;font-size:12px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;}",
    ".gjc-editor-dock.no-sidebar{left:14px;}",
    ".gjc-dock-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}",
    ".gjc-chord-box{flex:1 1 150px;min-width:120px;display:flex;align-items:center;gap:6px;background:var(--card);border:1.5px solid var(--gold);border-radius:10px;padding:3px 8px;}",
    ".gjc-chord-lbl{font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--gold);white-space:nowrap;}",
    ".gjc-chord-inp{flex:1 1 auto;min-width:60px;background:transparent;border:none;color:var(--ink);font-size:14px;font-weight:700;outline:none;}",
    ".gjc-live-prev{min-width:56px;padding:2px 8px;border-radius:8px;background:var(--card);border:1px dashed var(--hair-2);display:inline-flex;align-items:center;justify-content:center;font-family:var(--std-font);font-size:20px;font-weight:700;line-height:1;}",
    ".gjc-keys-grid{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:4px;}",
    ".gjc-key{min-width:0;overflow:hidden;text-overflow:ellipsis;border:1px solid var(--hair-2);background:var(--card);color:var(--ink);border-radius:7px;padding:6px 3px;font-size:12px;font-weight:700;cursor:pointer;text-align:center;user-select:none;transition:all .1s;white-space:nowrap;box-sizing:border-box;touch-action:manipulation;-webkit-tap-highlight-color:transparent;}",
    ".gjc-key:hover{border-color:var(--gold);color:var(--gold);}",
    ".gjc-key.acc{color:var(--gold);}",
    ".gjc-key.act{background:rgba(76,201,240,.15);border-color:rgba(76,201,240,.5);}",
    ".gjc-key.danger{border-color:rgba(255,92,92,.55);color:#ff7b7b;background:rgba(255,92,92,.08);}",
    ".gjc-key.danger:hover{border-color:#ff5c5c;color:#fff;background:#d32f2f;}",
    ".gjc-key.next{background:var(--gold);color:#111;border-color:transparent;font-weight:800;}",
    "[data-theme='sepia'] .gjc-key.next,[data-theme='blue'] .gjc-key.next{color:#fff;}",
    ".gjc-help-backdrop,.gjc-dlg-backdrop{display:none;position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.72);backdrop-filter:blur(4px);align-items:center;justify-content:center;padding:16px;}",
    ".gjc-help-backdrop.on,.gjc-dlg-backdrop.on{display:flex !important;}",
    ".gjc-help-box{width:min(720px,94vw);max-height:90dvh;overflow-y:auto;background:var(--card);color:var(--ink);border:1.5px solid var(--gold);border-radius:16px;padding:16px 20px;display:flex;flex-direction:column;gap:10px;}",
    ".gjc-dlg-box{width:min(440px,92vw);background:var(--card);color:var(--ink);border:1.5px solid var(--gold);border-radius:14px;padding:16px 18px;display:flex;flex-direction:column;gap:10px;font-size:13px;}",
    ".gjc-dlg-box strong{color:var(--gold);}",
    ".gjc-dlg-box p{margin:0;line-height:1.5;white-space:pre-wrap;}",
    ".gjc-dlg-btns{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;}",
    ".gjc-fitwrap{position:relative;width:100%;}",
    "#gjcPrintHost{display:none;}",
    "@media print{",
    "  @page{size:A4 portrait;margin:6mm 8mm;}",
    "  html,body{background:#fff !important;color:#111 !important;margin:0 !important;padding:0 !important;width:100% !important;height:auto !important;overflow:visible !important;-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;}",
    "  body > *:not(#gjcPrintHost){display:none !important;visibility:hidden !important;}",
    "  #gjcPrintHost{display:block !important;visibility:visible !important;position:static !important;width:100% !important;background:#fff !important;color:#111 !important;z-index:2147483647;overflow:visible !important;}",
    "  .gjc-print-page{width:100%;height:282mm;max-height:282mm;background:#fff !important;color:#111 !important;padding:0;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;page-break-inside:avoid;break-inside:avoid;page-break-after:always;break-after:page;font-family:'Avenir Next','Futura','Helvetica Neue',Arial,sans-serif;overflow:hidden;}",
    "  .gjc-print-page:last-child{page-break-after:auto;break-after:auto;}",
    "  .gjc-print-page .gjc-fitwrap{flex:1 1 auto;min-height:0;height:100%;overflow:hidden;display:flex;flex-direction:column;}",
    "  .gjc-print-page .gjc-sheet{background:#fff !important;color:#111 !important;border:none !important;border-radius:0 !important;padding:0 !important;gap:calc(8px * var(--sheet-scale,1)) !important;width:100% !important;min-width:100% !important;height:100% !important;flex:1 1 auto !important;box-shadow:none !important;}",
    "  .gjc-print-page .gjc-sheet-head{padding-bottom:calc(5px * var(--sheet-scale,1)) !important;gap:3px !important;border-bottom:1.2px solid #222 !important;}",
    "  .gjc-print-page .gjc-systems{flex:1 1 auto !important;min-height:0 !important;justify-content:space-between !important;gap:calc(8px * var(--sheet-scale,1)) !important;}",
    "  .gjc-print-page .gjc-system{padding-top:calc(18px * var(--sheet-scale,1)) !important;}",
    "  .gjc-print-page .gjc-system.section-sep{margin-top:2px !important;padding-top:calc(20px * var(--sheet-scale,1)) !important;}",
    "  .gjc-print-page .gjc-bar{min-height:calc(58px * var(--sheet-scale,1)) !important;padding:3px 6px !important;border-left-color:#111 !important;}",
    "  .gjc-print-page .gjc-bar:last-child{border-right-color:#111 !important;}",
    "  .gjc-print-page .gjc-sec-box{background:#d32f2f !important;color:#fff !important;border:1px solid #d32f2f !important;-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;}",
    "  .gjc-print-page .gjc-top-text.col-white{color:#111 !important;}",
    "  .gjc-print-page .gjc-slot.empty-slot::after{display:none !important;}",
    "  .gjc-print-footer{margin-top:4px;padding-top:6px;text-align:center;font-size:9px;line-height:1.2;font-weight:500;color:#7a7f8a !important;flex:0 0 auto;display:block !important;visibility:visible !important;}",
    "}",
    "@media screen and (max-width:1180px),screen and (hover:none) and (pointer:coarse){",
    "  .gjc-console{padding:calc(8px + env(safe-area-inset-top,0px)) 10px calc(10px + env(safe-area-inset-bottom,0px)) !important;gap:6px !important;}",
    "  .gjc-workspace{flex-direction:column !important;gap:8px !important;}",
    "  .gjc-sidebar{width:100% !important;min-width:0 !important;max-width:none !important;flex:0 0 auto !important;max-height:20dvh !important;}",
    "  .gjc-main{flex:1 1 0 !important;min-height:0 !important;display:flex !important;flex-direction:column !important;}",
    "  .gjc-body{flex:1 1 0 !important;min-height:70px !important;overflow:auto !important;-webkit-overflow-scrolling:touch;}",
    "  .gjc-body.editing-pad{padding-bottom:440px !important;scroll-padding-bottom:440px !important;}",
    "  .gjc-sheet{padding:12px 10px 16px !important;border-radius:12px !important;}",
    "  .gjc-keys-grid{grid-template-columns:repeat(6,minmax(0,1fr)) !important;}",
    "}",
    "@media screen and (max-width:640px){",
    "  .gjc-body{padding-right:0 !important;}",
    "  .gjc-body.editing-pad{padding-bottom:440px !important;scroll-padding-bottom:440px !important;}",
    "  .gjc-meta-drawer.open{display:grid !important;grid-template-columns:repeat(2,minmax(0,1fr)) !important;width:100% !important;gap:5px !important;}",
    "  .gjc-meta-drawer .gjc-sel,.gjc-meta-drawer .gjc-inp,.gjc-meta-drawer .gjc-pill{max-width:none !important;width:100% !important;justify-content:center !important;}",
    "  .gjc-sheet{padding:10px 6px 14px !important;}",
    "  .gjc-slot{min-height:calc(44px * var(--chord-zoom,1) * var(--sheet-scale,1)) !important;font-size:calc(clamp(16px,3.8vw,21.5px) * var(--chord-zoom,1) * var(--sheet-scale,1)) !important;padding:0 !important;}",
    "  .gjc-systems{padding-left:calc(22px * var(--chord-zoom,1) * var(--sheet-scale,1)) !important;}",
    "  .gjc-meter-gutter{left:calc(-22px * var(--chord-zoom,1) * var(--sheet-scale,1)) !important;width:calc(18px * var(--chord-zoom,1) * var(--sheet-scale,1)) !important;font-size:calc(16px * var(--chord-zoom,1) * var(--sheet-scale,1)) !important;}",
    "  .gjc-bar{min-height:calc(68px * var(--chord-zoom,1) * var(--sheet-scale,1)) !important;padding:4px 3px !important;}",
    "  .gjc-bar.rep-start{padding-left:15px !important;}",
    "  .gjc-rep-bracket-start{width:8px !important;}",
    "  .gjc-bar.rep-start .gjc-rep-dots-start{left:8px !important;gap:4px !important;}",
    "  .gjc-bar.rep-start .gjc-rep-dots-start span{width:2.8px !important;height:2.8px !important;}",
    "  .gjc-bar.rep-end{padding-right:14px !important;}",
    "  .gjc-rep-bracket-end{width:8px !important;}",
    "  .gjc-bar.rep-end .gjc-rep-dots-end{right:8px !important;gap:4px !important;}",
    "  .gjc-bar.rep-end .gjc-rep-dots-end span{width:2.8px !important;height:2.8px !important;}",
    "  .gjc-sec-box{top:calc(-20px * var(--sheet-scale,1)) !important;font-size:calc(12.5px * var(--chord-zoom,1) * var(--sheet-scale,1)) !important;padding:2px 6px !important;}",
    "  .gjc-top-text{top:calc(-20px * var(--sheet-scale,1)) !important;font-size:calc(13px * var(--chord-zoom,1) * var(--sheet-scale,1)) !important;}",
    "  .gjc-bar-slots{column-gap:2px !important;}",
    "  .gjc-slot.narrow-slot .gjc-ch-wrap{transform:scaleX(0.68);}",
    "  .gjc-toolbar{padding:5px 7px !important;gap:4px !important;}",
    "  .gjc-pill{padding:4px 7px !important;font-size:11px !important;}",
    "  .gjc-editor-dock{padding:7px 8px !important;gap:5px !important;}",
    "  .gjc-chord-inp{font-size:13.5px !important;}",
    "  .gjc-keys-grid{grid-template-columns:repeat(5,minmax(0,1fr)) !important;gap:3.5px !important;}",
    "  .gjc-key{padding:5px 2px !important;font-size:10.5px !important;letter-spacing:-0.02em !important;}",
    "}"
  ].join(" "), document.head);
  stEl.id = "gjChordStyles";

  /* ── DOM ── */
  var oldPrint = document.getElementById("gjcPrintHost"); if (oldPrint) oldPrint.remove();
  var printHost = mk("div", null, null, document.body); printHost.id = "gjcPrintHost";
  var oldModal = document.getElementById("gjChordModal"); if (oldModal) oldModal.remove();
  var modal = mk("div", null, null, document.body); modal.id = "gjChordModal";
  modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true");
  var consoleEl = mk("div", "gjc-console", null, modal);
  var btnExitPaper = mk("button", "gjc-exit-paper-btn", "", document.body);
  btnExitPaper.type = "button"; btnExitPaper.style.display = "none"; btnExitPaper.onclick = exitPaper;

  var topBar = mk("div", "gjc-top", null, consoleEl);
  var brandEl = mk("div", "gjc-brand", null, topBar);
  mk("span", "gjc-brand-title", "🎼 GJPS · CHORD CHART", brandEl);
  var modeBadge = mk("span", "gjc-mode-badge", "", brandEl);
  var dirtyBadge = mk("span", "gjc-dirty", "", brandEl);
  var btnLib = mk("button", "gjc-pill on", "", topBar);
  var btnEdit = mk("button", "gjc-pill", "", topBar);
  var btnPaper = mk("button", "gjc-pill", "", topBar);
  var btnPdf = mk("button", "gjc-pill pdf", "", topBar);
  var btnFolderPdf = mk("button", "gjc-pill pdf", "", topBar);
  var btnExpJson = mk("button", "gjc-pill", "⬇ JSON", topBar);
  var btnImpJson = mk("button", "gjc-pill", "⬆ JSON", topBar);
  var btnHelp = mk("button", "gjc-btn-icon", "i", topBar); btnHelp.style.fontStyle = "italic"; btnHelp.style.fontWeight = "800";
  var btnTheme = mk("button", "gjc-btn-icon", "", topBar);
  var btnClose = mk("button", "gjc-btn-icon", "✕", topBar);
  [btnLib, btnEdit, btnPaper, btnPdf, btnFolderPdf, btnExpJson, btnImpJson, btnHelp, btnTheme, btnClose].forEach(function (b) { b.type = "button"; });

  var toolbar = mk("div", "gjc-toolbar", null, consoleEl);
  var btnTrD = mk("button", "gjc-pill", "♭ -1", toolbar);
  var trBadge = mk("span", "gjc-pill", "0 st", toolbar);
  var btnTrU = mk("button", "gjc-pill", "♯ +1", toolbar);
  var btnTrR = mk("button", "gjc-pill", "↺ 0", toolbar);
  [btnTrD, btnTrU, btnTrR].forEach(function (b) { b.type = "button"; });
  btnTrD.onclick = function () { transpose = clamp(transpose - 1, -11, 11); scheduleRender({ sheet: true, header: true, dock: true }); };
  btnTrU.onclick = function () { transpose = clamp(transpose + 1, -11, 11); scheduleRender({ sheet: true, header: true, dock: true }); };
  btnTrR.onclick = function () { transpose = 0; scheduleRender({ sheet: true, header: true, dock: true }); };

  var zoomWrap = mk("div", "gjc-zoom-wrap", null, toolbar);
  var btnZoomOut = mk("button", "gjc-pill", "🔍-", zoomWrap);
  var zoomBadge = mk("span", "gjc-pill", "100%", zoomWrap);
  var btnZoomIn = mk("button", "gjc-pill", "🔍+", zoomWrap);
  [btnZoomOut, btnZoomIn].forEach(function (b) { b.type = "button"; });
  btnZoomOut.onclick = function () { mobileZoom = clamp(Math.round((mobileZoom - 0.1) * 100) / 100, 0.85, 2.2); scheduleRender({ sheet: true, dock: true }); };
  btnZoomIn.onclick = function () { mobileZoom = clamp(Math.round((mobileZoom + 0.1) * 100) / 100, 0.85, 2.2); scheduleRender({ sheet: true, dock: true }); };
  zoomBadge.onclick = function () { mobileZoom = 1; scheduleRender({ sheet: true, dock: true }); };

  var btnQuickAdd = mk("button", "gjc-pill", "", toolbar); btnQuickAdd.type = "button"; btnQuickAdd.style.display = "none";
  var btnMeta = mk("button", "gjc-pill", "", toolbar); btnMeta.type = "button"; btnMeta.style.display = "none";
  btnMeta.onclick = function () { metaOpen = !metaOpen; scheduleRender({ dock: true }); };
  var metaDrawer = mk("div", "gjc-meta-drawer", null, toolbar);
  var btnSave = mk("button", "gjc-pill on", "", metaDrawer); btnSave.type = "button";
  var selFolder = mk("select", "gjc-sel", null, metaDrawer);
  selFolder.onchange = function () { currentSong.folderId = this.value; markDirty(); persist(true); };
  function metaInput(ph, setter, cls) {
    var i = mk("input", "gjc-inp" + (cls ? " " + cls : ""), null, metaDrawer);
    i.placeholder = ph;
    i.oninput = function () { pushUndo(true); setter(this.value); markDirty(); scheduleRender({ header: true }); };
    return i;
  }
  var inpTitle = metaInput("", function (v) { currentSong.title = v; });
  var inpFeel = metaInput("", function (v) { currentSong.feel = v; });
  var inpTempo = metaInput("", function (v) { currentSong.tempo = v; }, "tempo-inp");
  var inpComp = metaInput("", function (v) { currentSong.composer = v; });
  var inpComp2 = metaInput("", function (v) { currentSong.composer2 = v; });
  var selTime = mk("select", "gjc-sel", null, metaDrawer);
  ["4/4", "3/4", "2/4", "6/8", "12/8"].forEach(function (t) { mk("option", null, t, selTime).value = t; });
  selTime.onchange = function () { pushUndo(false); currentSong.timeSig = this.value; ensureSlots(); slotIdx = 0; markDirty(); scheduleRender(); };
  var selCols = mk("select", "gjc-sel", null, metaDrawer);
  [4, 2].forEach(function (c) { mk("option", null, c + " " + L("comp./fila", "comp./fila"), selCols).value = String(c); });
  selCols.onchange = function () { pushUndo(false); currentSong.barsPerRow = parseInt(this.value, 10) || 4; markDirty(); scheduleRender({ sheet: true }); };
  var selSpell = mk("select", "gjc-sel", null, metaDrawer);
  [["auto", "Auto ♭/♯"], ["flat", "♭ " + L("bemolls", "bemoles")], ["sharp", "♯ " + L("sostinguts", "sostenidos")]].forEach(function (o) { mk("option", null, o[1], selSpell).value = o[0]; });
  selSpell.onchange = function () { pushUndo(false); currentSong.spell = this.value; markDirty(); scheduleRender({ sheet: true, dock: true }); };
  var btnAddBar = mk("button", "gjc-pill", "", metaDrawer);
  var btnDelBar = mk("button", "gjc-pill danger", "", metaDrawer);
  [btnAddBar, btnDelBar].forEach(function (b) { b.type = "button"; });

  var workspace = mk("div", "gjc-workspace", null, consoleEl);
  var sidebar = mk("aside", "gjc-sidebar", null, workspace);
  var sbHead = mk("div", "gjc-sb-head", null, sidebar);
  var sbTitle = mk("span", "gjc-sb-title", "", sbHead);
  var sbActions = mk("div", null, null, sbHead); sbActions.style.cssText = "display:flex;gap:4px;";
  var btnNewFolder = mk("button", "gjc-pill", "+ 📁", sbActions);
  var btnNewSong = mk("button", "gjc-pill on", "+ 🎵", sbActions);
  [btnNewFolder, btnNewSong].forEach(function (b) { b.type = "button"; });
  var inpSearch = mk("input", "gjc-sb-search", null, sidebar);
  inpSearch.oninput = function () { query = (this.value || "").toLowerCase().trim(); scheduleRender({ library: true }); };
  var sbFolders = mk("div", "gjc-sb-folders", null, sidebar);
  var sbTools = mk("div", null, null, sidebar); sbTools.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:4px;";
  var sbCount = mk("span", null, "", sbTools); sbCount.style.cssText = "font-size:11px;font-weight:700;opacity:.75;";
  var sbSongs = mk("div", "gjc-sb-songs", null, sidebar);

  var mainEl = mk("div", "gjc-main", null, workspace);
  var bodyEl = mk("div", "gjc-body", null, mainEl);
  var sheetEl = mk("div", "gjc-sheet view-only", null, bodyEl);
  var sheetHead = mk("div", "gjc-sheet-head", null, sheetEl);
  var titleRow = mk("div", "gjc-sheet-title-row", null, sheetHead);
  var titleEl = mk("h2", "gjc-sheet-title", "", titleRow);
  var subEl = mk("div", "gjc-sheet-sub", null, sheetHead);
  var leftMeta = mk("div", "gjc-sheet-left-meta", null, subEl);
  var feelEl = mk("span", "gjc-sheet-feel", "", leftMeta);
  var tempoEl = mk("span", "gjc-sheet-tempo", "", leftMeta);
  var compStack = mk("div", "gjc-sheet-comp-stack", null, subEl);
  var compEl = mk("span", "gjc-sheet-comp", "", compStack);
  var comp2El = mk("span", "gjc-sheet-comp2", "", compStack);
  var systemsHost = mk("div", "gjc-systems", null, sheetEl);

  var dockEl = mk("div", "gjc-editor-dock", null, document.body); dockEl.style.display = "none";
  var dockTop = mk("div", "gjc-dock-top", null, dockEl);
  var btnPrev = mk("button", "gjc-pill", "◀", dockTop);
  var btnNext = mk("button", "gjc-pill", "▶", dockTop);
  var btnUndo = mk("button", "gjc-pill undo", "", dockTop);
  var btnRedo = mk("button", "gjc-pill undo", "", dockTop);
  var chordBox = mk("div", "gjc-chord-box", null, dockTop);
  var chordLbl = mk("span", "gjc-chord-lbl", "", chordBox);
  var chordInp = mk("input", "gjc-chord-inp", null, chordBox);
  chordInp.placeholder = "C-7, Cm7, F7#11, sus2, D||C...";
  chordInp.oninput = function () { setChord(this.value, true); };
  var livePrev = mk("span", "gjc-live-prev", "", dockTop);
  var btnNarrow = mk("button", "gjc-pill", "", dockTop); btnNarrow.onclick = narrowPair;
  var topTextBox = mk("div", "gjc-chord-box", null, dockTop); topTextBox.style.cssText = "flex:1.4 1 170px;min-width:130px;";
  var topTextLbl = mk("span", "gjc-chord-lbl", "", topTextBox);
  var topTextInp = mk("input", "gjc-chord-inp", null, topTextBox); topTextInp.style.cssText = "font-size:13px;";
  topTextInp.oninput = function () { pushUndo(true); activeBar().topText = this.value; markDirty(); scheduleRender({ sheet: true }); };
  var btnTopColor = mk("button", "gjc-pill", "", dockTop);
  btnTopColor.onclick = function () { pushUndo(false); var b = activeBar(); b.topTextColor = b.topTextColor === "red" ? "white" : "red"; markDirty(); scheduleRender({ sheet: true, dock: true }); };
  var btnTopAlign = mk("button", "gjc-pill", "", dockTop);
  btnTopAlign.onclick = function () { pushUndo(false); var b = activeBar(); b.topTextAlign = b.topTextAlign === "right" ? "left" : "right"; markDirty(); scheduleRender({ sheet: true, dock: true }); };
  var btnClear = mk("button", "gjc-pill", "✕", dockTop);
  var btnModeChord = mk("button", "gjc-pill on", "", dockTop);
  var btnModeSym = mk("button", "gjc-pill", "", dockTop);
  [btnPrev, btnNext, btnUndo, btnRedo, btnNarrow, btnTopColor, btnTopAlign, btnClear, btnModeChord, btnModeSym].forEach(function (b) { b.type = "button"; });
  var keysGrid = mk("div", "gjc-keys-grid", null, dockEl);

  var helpBack = mk("div", "gjc-help-backdrop", null, document.body);
  helpBack.setAttribute("role", "dialog"); helpBack.setAttribute("aria-modal", "true");
  var helpBox = mk("div", "gjc-help-box", null, helpBack);
  var helpTop = mk("div", null, null, helpBox); helpTop.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;";
  var helpTitle = mk("strong", null, "", helpTop); helpTitle.style.cssText = "color:var(--gold);font-size:14px;";
  var btnHelpClose = mk("button", "gjc-btn-icon", "✕", helpTop); btnHelpClose.type = "button";
  var helpBody = mk("div", null, null, helpBox); helpBody.style.cssText = "font-size:12.5px;line-height:1.48;display:flex;flex-direction:column;gap:8px;";
  function closeHelp() { helpBack.classList.remove("on"); helpBack.style.display = "none"; }
  btnHelpClose.onclick = closeHelp;
  helpBack.onclick = function (e) { if (e.target === helpBack) closeHelp(); };

  /* ── dock: visualViewport + pinch-zoom sobre partitura ── */
  function syncDock() {
    var open = modal.classList.contains("on");
    var show = open && editMode && !paperMode;
    if (!show) { dockEl.style.display = "none"; dockEl.style.visibility = "hidden"; return; }
    var sideOffset = (!sidebarOpen || window.innerWidth <= 1180) ? 10 : 281;
    var padRight = 10;
    var vv = window.visualViewport;
    var scale = (vv && vv.scale) ? vv.scale : 1;
    dockEl.style.position = "fixed";
    dockEl.style.transformOrigin = "top left";
    if (vv && Math.abs(scale - 1) > 0.01) {
      var invScale = 1 / scale;
      var marginSide = (sideOffset + padRight) * invScale;
      var unscaledW = Math.max(260, (vv.width - marginSide) * scale);
      var maxH = Math.round(vv.height * 0.38 * scale);
      dockEl.style.left = "0px"; dockEl.style.right = "auto"; dockEl.style.top = "0px"; dockEl.style.bottom = "auto";
      dockEl.style.width = unscaledW.toFixed(2) + "px";
      dockEl.style.maxHeight = maxH + "px";
      dockEl.style.display = "flex"; dockEl.style.visibility = "visible";
      var dockH = dockEl.offsetHeight || 160;
      var targetX = vv.offsetLeft + (sideOffset * invScale);
      var targetY = vv.offsetTop + vv.height - ((dockH + 6) * invScale);
      dockEl.style.transform = "translate3d(" + targetX.toFixed(2) + "px, " + Math.max(0, targetY).toFixed(2) + "px, 0) scale(" + invScale.toFixed(4) + ")";
    } else {
      dockEl.style.left = sideOffset + "px"; dockEl.style.right = padRight + "px";
      dockEl.style.bottom = "6px"; dockEl.style.top = "auto"; dockEl.style.width = "auto";
      dockEl.style.maxHeight = "38dvh"; dockEl.style.transform = "none";
      dockEl.style.display = "flex"; dockEl.style.visibility = "visible";
    }
  }
  var dockRaf = 0;
  function syncDockSoon() { if (dockRaf) return; dockRaf = requestAnimationFrame(function () { dockRaf = 0; syncDock(); }); }
  function scrollBarAboveDock() {
    var el = systemsHost.querySelector(".gjc-bar.selected");
    if (!el) return;
    try {
      var dr = dockEl.getBoundingClientRect();
      var dockTopY = (dockEl.style.display !== "none" && dr.height > 0) ? dr.top : (window.innerHeight - 290);
      var br = el.getBoundingClientRect(), bodyR = bodyEl.getBoundingClientRect();
      var safe = Math.min(dockTopY - 24, bodyR.bottom - 16);
      if (br.bottom > safe) bodyEl.scrollTop += (br.bottom - safe + 12);
      else if (br.top < bodyR.top + 32) bodyEl.scrollTop -= (bodyR.top + 32 - br.top);
    } catch (e) { if (el.scrollIntoView) el.scrollIntoView({ block: "nearest" }); }
  }
  function scheduleScroll() {
    requestAnimationFrame(function () { syncDock(); scrollBarAboveDock(); requestAnimationFrame(scrollBarAboveDock); });
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncDockSoon);
    window.visualViewport.addEventListener("scroll", syncDockSoon);
  }

  var pinchStartDist = 0, pinchStartZoom = 1;
  function touchDist(t) {
    var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  bodyEl.addEventListener("touchstart", function (e) {
    if (e.touches && e.touches.length === 2) {
      pinchStartDist = touchDist(e.touches);
      pinchStartZoom = mobileZoom || 1;
    }
  }, { passive: true });
  bodyEl.addEventListener("touchmove", function (e) {
    if (e.touches && e.touches.length === 2 && pinchStartDist > 0) {
      e.preventDefault();
      var ratio = touchDist(e.touches) / pinchStartDist;
      mobileZoom = clamp(Math.round(pinchStartZoom * ratio * 100) / 100, 0.85, 2.2);
      sheetEl.style.setProperty("--chord-zoom", String(mobileZoom));
      zoomBadge.textContent = Math.round(mobileZoom * 100) + "%";
      zoomBadge.classList.toggle("on", mobileZoom !== 1);
    }
  }, { passive: false });
  bodyEl.addEventListener("touchend", function (e) {
    if (!e.touches || e.touches.length < 2) pinchStartDist = 0;
    syncDockSoon();
  }, { passive: true });
  dockEl.addEventListener("touchstart", function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });

  /* ── render ── */
  var renderFlags = {}, renderRaf = 0;
  function scheduleRender(parts) {
    parts = parts || { sheet: true, library: true, dock: true, header: true };
    Object.keys(parts).forEach(function (k) { renderFlags[k] = true; });
    if (renderRaf) return;
    renderRaf = requestAnimationFrame(function () { renderRaf = 0; var f = renderFlags; renderFlags = {}; renderAll(f); });
  }
  function tempoBadge(el, v) {
    el.innerHTML = "";
    var c = String(v || "").trim();
    if (!c) { el.style.display = "none"; return; }
    el.style.display = "inline-flex";
    mk("span", "gjc-tempo-note", "♩=", el);
    mk("span", null, c.replace(/^♩\s*=?\s*/i, ""), el);
  }
  function renderHeader() {
    var sem = transpose === 0 ? "" : " (" + (transpose > 0 ? "+" : "") + transpose + " st)";
    titleEl.textContent = (currentSong.title || L("Sense títol", "Sin título")) + sem;
    feelEl.textContent = currentSong.feel ? "(" + currentSong.feel + ")" : "";
    tempoBadge(tempoEl, currentSong.tempo);
    compEl.textContent = currentSong.composer || "";
    comp2El.textContent = currentSong.composer2 || "";
    comp2El.style.display = currentSong.composer2 ? "" : "none";
    trBadge.textContent = (transpose > 0 ? "+" : "") + transpose + " st";
    trBadge.classList.toggle("on", transpose !== 0);
  }
  function renderSystems(host, song, interactive, semi) {
    host.innerHTML = "";
    ensureSlots(song);
    var cols = parseInt(song.barsPerRow, 10) || 4;
    var n = beats(song);
    var systems = buildSystems(song.bars, cols);
    var ts = String(song.timeSig || "4/4").split("/");
    var sheet = host.closest ? host.closest(".gjc-sheet") : null;
    if (sheet) sheet.style.setProperty("--sheet-scale", String(rowScale(systems.length)));
    var hint = song.spell === "flat" ? true : song.spell === "sharp" ? false : undefined;
    var compound = n === 6 || n === 12;
    systems.forEach(function (sys, si) {
      var first = sys[0];
      var secBreak = !!(first && first.bar.sectionBreak);
      var sysEl = mk("div", "gjc-system" + (secBreak ? " section-sep" : ""), null, host);
      sysEl.style.setProperty("--cols", String(cols));
      if (secBreak) mk("span", "gjc-sec-break-tag", L("SEPARACIÓ / INTRO", "SEPARACIÓN / INTRO"), sysEl);
      if (si === 0) {
        var g = mk("div", "gjc-meter-gutter", null, sysEl);
        mk("span", null, ts[0] || "4", g);
        mk("span", null, ts[1] || "4", g);
      }
      sys.forEach(function (entry) {
        var bar = entry.bar, bi = entry.index;
        var sel = interactive && bi === barIdx;
        var cls = "gjc-bar" + (interactive ? " editable" : "") +
          (bar.doubleBarStart && !bar.repeatStart ? " dbl-start" : "") +
          (bar.doubleBarEnd && !bar.repeatEnd ? " dbl-end" : "") +
          (bar.repeatStart ? " rep-start" : "") + (bar.repeatEnd ? " rep-end" : "") + (sel ? " selected" : "");
        var barEl = mk("div", cls, null, sysEl);
        if (bar.doubleBarEnd && !bar.repeatEnd) mk("span", "gjc-dbl-end-lines", "", barEl);
        if (bar.repeatStart) {
          mk("span", "gjc-rep-bracket-start", null, barEl).appendChild(repSvg("start"));
          var ds = mk("span", "gjc-rep-dots-start", null, barEl); mk("span", null, "", ds); mk("span", null, "", ds);
        }
        if (bar.repeatEnd) {
          mk("span", "gjc-rep-bracket-end", null, barEl).appendChild(repSvg("end"));
          var de = mk("span", "gjc-rep-dots-end", null, barEl); mk("span", null, "", de); mk("span", null, "", de);
        }
        if (interactive) barEl.onclick = function () { barIdx = bi; scheduleRender({ sheet: true, dock: true }); };
        if (bar.section) mk("span", "gjc-sec-box", bar.section, barEl);
        if (bar.topText) {
          var tt = mk("span", "gjc-top-text" + (bar.topTextColor === "red" ? " col-red" : " col-white") + (bar.topTextAlign === "right" ? " align-right" : " align-left"), bar.topText, barEl);
          if (bar.topTextAlign === "right") { if (bar.coda) tt.style.right = "32px"; }
          else { if (bar.section) tt.style.left = "48px"; else if (bar.segno) tt.style.left = "36px"; }
        }
        if (bar.segno) mk("span", "gjc-segno", null, barEl).appendChild(segnoSvg());
        if (bar.ending) { var en = mk("span", "gjc-ending", bar.ending, barEl); if (bar.section) en.style.left = "44px"; }
        if (bar.coda) mk("span", "gjc-coda", null, barEl).appendChild(codaSvg());
        if (bar.isPercent) mk("div", "gjc-percent", null, barEl).appendChild(pctSvg());
        else {
          var row = mk("div", "gjc-bar-slots", null, barEl);
          row.style.gridTemplateColumns = "repeat(" + n + ", minmax(0, 1fr))";
          if (interactive) row.onclick = function (e) {
            e.stopPropagation();
            var r = row.getBoundingClientRect();
            barIdx = bi; slotIdx = clamp(Math.floor(((e.clientX - r.left) / r.width) * n), 0, n - 1);
            scheduleRender({ sheet: true, dock: true });
          };
          bar.chords.forEach(function (raw, sIdx) {
            var disp = raw ? transposeChord(raw, semi, hint) : "";
            var slotCls = "gjc-slot" + (isNarrow(bar, sIdx) ? " narrow-slot" : "") +
              (interactive && sel && sIdx === slotIdx ? " active-slot" : "") + (!disp ? " empty-slot" : "") +
              (compound && (sIdx === 3 || sIdx === 6 || sIdx === 9) ? " group-start" : "");
            var slotEl = mk("div", slotCls, "", row);
            if (disp) renderChordInto(slotEl, disp);
            slotEl.style.gridColumn = (sIdx + 1) + " / span 1";
            if (interactive) slotEl.onclick = function (e) { e.stopPropagation(); barIdx = bi; slotIdx = sIdx; scheduleRender({ sheet: true, dock: true }); };
          });
        }
        if (bar.repeatTimes > 0) mk("span", "gjc-rep-badge", bar.repeatTimes + "x", barEl);
        if (bar.note) mk("span", "gjc-bar-note", bar.note, barEl);
      });
    });
    if (!systems.length) mk("div", null, L("Cap compàs", "Sin compases"), host);
  }
  function folderName(id) {
    if (!id) return L("Sense carpeta", "Sin carpeta");
    for (var i = 0; i < folders.length; i++) if (folders[i].id === id) return folders[i].name;
    return L("Sense carpeta", "Sin carpeta");
  }
  function filteredSongs() {
    return songs.filter(function (s) {
      if (filter === "UNFILED") { if (s.folderId) return false; }
      else if (filter !== "ALL" && s.folderId !== filter) return false;
      if (query) {
        var hay = ((s.title || "") + " " + (s.composer || "") + " " + (s.composer2 || "") + " " + (s.feel || "")).toLowerCase();
        if (hay.indexOf(query) === -1) return false;
      }
      return true;
    });
  }
  function renderLibrary() {
    var scroll = sbSongs.scrollTop;
    selFolder.innerHTML = "";
    mk("option", null, "📂 " + L("Sense carpeta", "Sin carpeta"), selFolder).value = "";
    folders.forEach(function (f) { mk("option", null, "📁 " + f.name, selFolder).value = f.id; });
    selFolder.value = currentSong.folderId || "";
    sbFolders.innerHTML = "";
    function folderRow(id, icon, label, count, obj) {
      var row = mk("div", "gjc-folder-row" + (filter === id ? " active" : ""), null, sbFolders);
      mk("span", "gjc-folder-name", icon + " " + label + " (" + count + ")", row);
      row.onclick = function () { filter = id; scheduleRender({ library: true }); };
      if (obj) {
        var acts = mk("div", "gjc-folder-actions", null, row);
        var ren = mk("button", "gjc-mini-btn", "✎", acts); ren.type = "button";
        ren.onclick = function (e) { e.stopPropagation(); uiPrompt(L("Nou nom de la carpeta:", "Nuevo nombre de la carpeta:"), obj.name).then(function (v) { if (v && v.trim()) { obj.name = v.trim(); saveJSON(KEY_FOLDERS, folders); scheduleRender({ library: true }); } }); };
        var del = mk("button", "gjc-mini-btn", "✕", acts); del.type = "button";
        del.onclick = function (e) { e.stopPropagation(); uiConfirm(L("Eliminar la carpeta? Les cançons passaran a 'Sense carpeta'.", "¿Eliminar la carpeta? Las canciones pasarán a 'Sin carpeta'.")).then(function (ok) { if (!ok) return; songs.forEach(function (s) { if (s.folderId === obj.id) s.folderId = ""; }); if (currentSong.folderId === obj.id) currentSong.folderId = ""; folders = folders.filter(function (f) { return f.id !== obj.id; }); if (filter === obj.id) filter = "ALL"; saveJSON(KEY_FOLDERS, folders); saveJSON(KEY_SONGS, songs); scheduleRender({ library: true }); }); };
      }
    }
    folderRow("ALL", "📚", L("Totes les cançons", "Todas las canciones"), songs.length, null);
    folderRow("UNFILED", "📂", L("Sense carpeta", "Sin carpeta"), songs.filter(function (s) { return !s.folderId; }).length, null);
    folders.forEach(function (f) { folderRow(f.id, "📁", f.name, songs.filter(function (s) { return s.folderId === f.id; }).length, f); });
    var list = filteredSongs();
    sbCount.textContent = list.length + " " + L(list.length === 1 ? "cançó" : "cançons", list.length === 1 ? "canción" : "canciones");
    btnFolderPdf.disabled = !list.length || editMode;
    btnFolderPdf.style.opacity = (!list.length || editMode) ? "0.45" : "1";
    sbSongs.innerHTML = "";
    if (!list.length) {
      var em = mk("div", null, L("Cap cançó en aquesta carpeta.", "Ninguna canción en esta carpeta."), sbSongs);
      em.style.cssText = "font-size:11.5px;opacity:.65;padding:10px 4px;text-align:center;";
      return;
    }
    list.forEach(function (s) {
      var item = mk("div", "gjc-song-item" + (s.id === currentSong.id ? " active" : ""), null, sbSongs);
      item.onclick = function () { if (editMode && currentSong.id !== s.id) persist(true); selectSong(s.id); };
      var r1 = mk("div", "gjc-song-row1", null, item);
      mk("span", "gjc-song-name", s.title || L("Sense títol", "Sin título"), r1);
      var acts = mk("div", null, null, r1); acts.style.cssText = "display:flex;align-items:center;gap:2px;flex:0 0 auto;";
      var del = mk("button", "gjc-mini-btn", "🗑", acts); del.type = "button";
      del.onclick = function (e) { e.stopPropagation(); deleteSong(s.id); };
      var r2 = mk("div", "gjc-song-meta", null, item);
      mk("span", null, s.composer || s.feel || "4/4", r2);
      mk("span", "gjc-song-folder-tag", folderName(s.folderId), r2);
    });
    sbSongs.scrollTop = scroll;
  }
  function selectSong(id) {
    var ch = null;
    for (var i = 0; i < songs.length; i++) if (songs[i].id === id) { ch = songs[i]; break; }
    if (!ch) return;
    currentId = ch.id; currentSong = normSong(clone(ch)); ensureSlots(currentSong);
    clearHistory(); transpose = 0; barIdx = 0; slotIdx = 0;
    dirty = false; setDirtyUI();
    scheduleRender();
  }
  function deleteSong(id) {
    if (songs.length <= 1) { uiAlert(L("Ha de quedar com a mínim una cançó.", "Debe quedar al menos una canción.")); return; }
    uiConfirm(L("Vols eliminar aquesta cançó?", "¿Quieres eliminar esta canción?")).then(function (ok) {
      if (!ok) return;
      songs = songs.filter(function (s) { return s.id !== id; });
      saveJSON(KEY_SONGS, songs);
      if (currentSong.id === id) selectSong(songs[0].id); else scheduleRender({ library: true });
    });
  }

  /* ── keypad estable ── */
  var keypadSig = "";
  var CHORD_KEYS = [
    { t: "C" }, { t: "D" }, { t: "E" }, { t: "F" }, { t: "G" }, { t: "A" }, { t: "B" },
    { t: "b" }, { t: "#" }, { t: "-", kind: "minor" }, { t: "m", kind: "minor" },
    { t: "Δ7", cls: "acc" }, { t: "7", cls: "acc" }, { t: "9", cls: "acc" }, { t: "11", cls: "acc" }, { t: "13", cls: "acc" }, { t: "6", cls: "acc" },
    { t: "b9", cls: "acc" }, { t: "#9", cls: "acc" }, { t: "#11", cls: "acc" }, { t: "b5", cls: "acc" }, { t: "#5", cls: "acc" }, { t: "b13", cls: "acc" },
    { t: "sus2", cls: "acc" }, { t: "sus4", cls: "acc" }, { t: "ø", cls: "acc" }, { t: "o", cls: "acc" }, { t: "add9", cls: "acc" }, { t: "alt", cls: "acc" },
    { t: "/", cls: "acc" }, { t: "Poli", cls: "act", kind: "poly" }, { t: "%", cls: "act", kind: "percent" },
    { t: "⌫", cls: "act", kind: "back" }, { t: "◀", cls: "act", kind: "prev" }, { t: "▶", cls: "act", kind: "next" },
    { t: "⧉", cls: "act", kind: "copy" }, { t: "📋", cls: "act", kind: "paste" },
    { lbl: "🗑", cls: "danger", kind: "delBar" }, { t: "Next ▶", cls: "next", kind: "nextBar" }
  ];
  function symKeys() {
    var mob = window.innerWidth <= 640;
    function sec(name) { return function () { pushUndo(false); var b = activeBar(); b.section = b.section === name ? "" : name; markDirty(); scheduleRender({ sheet: true }); }; }
    function tog(field, extra) { return function () { pushUndo(false); var b = activeBar(); b[field] = !b[field]; if (extra) extra(b); markDirty(); scheduleRender({ sheet: true }); }; }
    return [
      { lbl: "Intro", act: tog("sectionBreak", function (b) { if (b.sectionBreak && !b.section) b.section = "INTRO"; else if (!b.sectionBreak && b.section === "INTRO") b.section = ""; }) },
      { lbl: mob ? "IN" : "Sec: IN", act: sec("IN") }, { lbl: mob ? "A" : "Sec: A", act: sec("A") },
      { lbl: mob ? "B" : "Sec: B", act: sec("B") }, { lbl: mob ? "C" : "Sec: C", act: sec("C") },
      { lbl: mob ? "SOLO" : "Sec: SOLO", act: sec("SOLO") },
      { lbl: mob ? "1. 2. n." : L("Casella 1. 2. n.", "Casilla 1. 2. n."), act: function () { pushUndo(false); var b = activeBar(); var c = ["", "1.", "2.", "n."]; b.ending = c[(c.indexOf(b.ending || "") + 1) % c.length]; markDirty(); scheduleRender({ sheet: true }); } },
      { lbl: mob ? "|| " + L("Inici", "Inicio") : "|| " + L("Doble inici", "Doble inicio"), act: tog("doubleBarStart", function (b) { if (b.doubleBarStart) b.repeatStart = false; }) },
      { lbl: mob ? L("Fi", "Fin") + " ||" : L("Doble fi", "Doble fin") + " ||", act: tog("doubleBarEnd", function (b) { if (b.doubleBarEnd) { b.repeatEnd = false; b.repeatTimes = 0; } }) },
      { lbl: mob ? "|: Rep." : "|: " + L("Rep. inici", "Rep. inicio"), act: tog("repeatStart", function (b) { if (b.repeatStart) b.doubleBarStart = false; }) },
      { lbl: mob ? "Rep. :|" : ":| " + L("Rep. fi", "Rep. fin"), act: tog("repeatEnd", function (b) { if (b.repeatEnd) { b.doubleBarEnd = false; if (!b.repeatTimes) b.repeatTimes = 2; } }) },
      { lbl: mob ? "2x-4x" : "2x / 3x / 4x", act: function () { pushUndo(false); var b = activeBar(); var c = [0, 2, 3, 4]; b.repeatTimes = c[(c.indexOf(b.repeatTimes || 0) + 1) % c.length]; if (b.repeatTimes > 0) { b.repeatEnd = true; b.doubleBarEnd = false; } markDirty(); scheduleRender({ sheet: true }); } },
      { lbl: "Segno 𝄋", act: tog("segno") }, { lbl: "Coda ⊕", act: tog("coda") },
      { lbl: mob ? "% Comp." : "% " + L("Compàs", "Compás"), act: tog("isPercent") },
      { lbl: mob ? "↵ " + L("Fila", "Fila") : "↵ " + L("Salt fila", "Salto fila"), act: tog("lineBreak") },
      { lbl: mob ? "+ Comp." : "+ " + L("Compàs", "Compás"), act: function () { addBar(true); } },
      { lbl: mob ? "+ Abans" : "+ " + L("Abans", "Antes"), act: function () { addBar(false); } },
      { lbl: mob ? "⧉ Dup." : "⧉ " + L("Duplica", "Duplicar"), act: dupBar },
      { lbl: "◀ " + L("Comp.", "Comp."), act: function () { moveBarH(-1); } },
      { lbl: L("Comp.", "Comp.") + " ▶", act: function () { moveBarH(1); } },
      { lbl: "🗑 " + L("Esborra", "Borrar"), cls: "danger", act: delBar },
      { lbl: "Next ▶", cls: "next", act: function () { moveBarV(1); } }
    ];
  }
  function paintKeypad() {
    var sig = keypadMode + "|" + chartLang() + "|" + (window.innerWidth <= 640 ? 1 : 0);
    if (sig === keypadSig) { updateKeypad(); return; }
    keypadSig = sig;
    keysGrid.innerHTML = "";
    if (keypadMode === "chord") {
      CHORD_KEYS.forEach(function (k) {
        var b = mk("button", "gjc-key " + (k.cls || ""), k.lbl || k.t, keysGrid);
        b.type = "button"; b.setAttribute("aria-label", k.lbl || k.t);
        b.dataset.kind = k.kind || "";
        b.onclick = function () {
          if (k.kind === "delBar") return delBar();
          if (k.kind === "percent") { pushUndo(false); var bb = activeBar(); bb.isPercent = !bb.isPercent; markDirty(); return scheduleRender({ sheet: true }); }
          if (k.kind === "back") return setChord(activeChord().slice(0, -1), false);
          if (k.kind === "prev") return moveSlot(-1);
          if (k.kind === "next") return moveSlot(1);
          if (k.kind === "nextBar") return moveBarV(1);
          if (k.kind === "copy") return copySlot();
          if (k.kind === "paste") return pasteSlot();
          if (k.kind === "poly") { var c = activeChord(); if (c.indexOf("||") === -1) setChord((c || "C") + "||", false); return; }
          if (k.kind === "minor") { var cur = activeChord(); setChord(placeMinor(cur, k.t), false); return; }
          setChord(activeChord() + k.t, false);
        };
      });
    } else {
      symKeys().forEach(function (sk) {
        var b = mk("button", "gjc-key " + (sk.cls || "act"), sk.lbl, keysGrid);
        b.type = "button"; b.setAttribute("aria-label", sk.lbl);
        b.onclick = sk.act;
      });
    }
    updateKeypad();
  }
  function updateKeypad() {
    var p = keysGrid.querySelector('[data-kind="percent"]');
    if (p) p.classList.toggle("act", !!activeBar().isPercent);
  }
  function placeMinor(txt, sym) {
    var t = capRoots(normAcc(String(txt || "").trim()));
    if (!t) return sym || "-";
    var poly = splitPoly(t);
    if (poly) return placeMinor(poly.top, sym) + "||" + placeMinor(poly.bottom, sym);
    var i = t.indexOf("/"), bass = "", main = t;
    if (i > 0) { main = t.slice(0, i).trim(); bass = t.slice(i); }
    var m = /^([A-G](?:[#b](?![0-9]))?)(.*)$/.exec(main);
    if (!m) return main.replace(/^(?:-|min(?!aj)|m(?!aj))/, "") + (sym || "") + bass;
    var rest = m[2].replace(/^(?:-|min(?!aj)|m(?!aj))/, "");
    return m[1] + (sym || "") + rest + bass;
  }

  function renderDock() {
    var show = editMode && !paperMode;
    btnUndo.disabled = !undoStack.length;
    btnRedo.disabled = !redoStack.length;
    btnQuickAdd.style.display = show ? "inline-flex" : "none";
    btnMeta.style.display = show ? "inline-flex" : "none";
    btnMeta.classList.toggle("on", show && metaOpen);
    metaDrawer.classList.toggle("open", show && metaOpen);
    btnPdf.style.display = editMode ? "none" : "inline-flex";
    btnFolderPdf.style.display = editMode ? "none" : "inline-flex";
    btnExpJson.style.display = editMode ? "none" : "inline-flex";
    btnImpJson.style.display = editMode ? "none" : "inline-flex";
    var mobZoom = !paperMode && window.innerWidth <= 900;
    zoomWrap.style.display = mobZoom ? "inline-flex" : "none";
    var z = mobZoom ? mobileZoom : 1;
    sheetEl.style.setProperty("--chord-zoom", String(z));
    zoomBadge.textContent = Math.round(z * 100) + "%";
    zoomBadge.classList.toggle("on", mobZoom && z !== 1);
    bodyEl.classList.toggle("editing-pad", show);
    dockEl.classList.toggle("no-sidebar", !sidebarOpen);
    sheetEl.classList.toggle("view-only", !show);
    sidebar.classList.toggle("hidden", !sidebarOpen || paperMode);
    btnLib.classList.toggle("on", sidebarOpen);
    if (show) {
      var b = activeBar(); ensureSlots(currentSong);
      btnNarrow.classList.toggle("on", isNarrow(b, slotIdx));
      var red = b.topTextColor === "red";
      btnTopColor.classList.toggle("on", red);
      btnTopColor.textContent = (red ? "🔴 " : "⚪ ") + (red ? L("Vermell", "Rojo") : L("Blanc", "Blanco"));
      var right = b.topTextAlign === "right";
      btnTopAlign.classList.toggle("on", right);
      btnTopAlign.textContent = (right ? "➡ " : "⬅ ") + (right ? L("Final", "Final") : L("Inici", "Inicio"));
      if (document.activeElement !== inpTitle) inpTitle.value = currentSong.title || "";
      if (document.activeElement !== inpFeel) inpFeel.value = currentSong.feel || "";
      if (document.activeElement !== inpTempo) inpTempo.value = currentSong.tempo || "";
      if (document.activeElement !== inpComp) inpComp.value = currentSong.composer || "";
      if (document.activeElement !== inpComp2) inpComp2.value = currentSong.composer2 || "";
      selTime.value = currentSong.timeSig || "4/4";
      selCols.value = String(currentSong.barsPerRow || 4);
      selSpell.value = currentSong.spell || "auto";
      selFolder.value = currentSong.folderId || "";
      if (document.activeElement !== topTextInp) topTextInp.value = b.topText || "";
      var cur = activeChord();
      var disp = (cur && cur !== "%") ? transposeChord(cur, transpose, spellHint()) : cur;
      disp = capRoots(disp || "");
      if (document.activeElement !== chordInp) chordInp.value = disp;
      if (disp) renderChordInto(livePrev, disp); else livePrev.innerHTML = "<span style='opacity:.35;font-size:12px;'>—</span>";
      btnModeChord.classList.toggle("on", keypadMode === "chord");
      btnModeSym.classList.toggle("on", keypadMode === "symbol");
      paintKeypad();
    }
    syncDock();
  }
  function syncLabels() {
    refreshLang();
    btnLib.textContent = "📁 " + L("Biblioteca", "Biblioteca");
    btnEdit.textContent = editMode ? "✓ " + L("Fet", "Listo") : "✏️ " + L("Edita", "Editar");
    btnPaper.textContent = "⛶ " + L("Pantalla", "Pantalla");
    btnExitPaper.textContent = "✕ " + L("Surt de pantalla", "Salir de pantalla");
    btnPdf.textContent = "📄 " + L("Exporta PDF", "Exportar PDF");
    btnFolderPdf.textContent = "📚 " + L("PDF Carpeta", "PDF Carpeta");
    btnExpJson.title = L("Exporta cançons i carpetes a JSON", "Exportar canciones y carpetas a JSON");
    btnImpJson.title = L("Importa cançons i carpetes des d'un JSON", "Importar canciones y carpetas desde un JSON");
    btnSave.textContent = "💾 " + L("Desa", "Guardar");
    btnUndo.textContent = "↩ " + L("Desfés", "Deshacer");
    btnRedo.textContent = "↪ " + L("Refés", "Rehacer");
    btnUndo.title = L("Desfés (Ctrl+Z)", "Deshacer (Ctrl+Z)");
    btnRedo.title = L("Refés (Ctrl+Shift+Z)", "Rehacer (Ctrl+Shift+Z)");
    btnQuickAdd.textContent = "+ " + L("Compàs", "Compás");
    btnMeta.textContent = "ℹ " + L("Dades", "Datos");
    inpTitle.placeholder = L("Títol...", "Título...");
    inpFeel.placeholder = L("Estil...", "Estilo...");
    inpTempo.placeholder = L("♩=120", "♩=120");
    inpComp.placeholder = L("Autor (línia 1)...", "Autor (línea 1)...");
    inpComp2.placeholder = L("Arranjament / línia 2...", "Arreglo / línea 2...");
    btnAddBar.textContent = "+ " + L("Compàs", "Compás");
    btnDelBar.textContent = "🗑 " + L("Esborra compàs", "Borrar compás");
    chordLbl.textContent = L("ACORD", "ACORDE");
    btnNarrow.textContent = "↔ " + L("Estret (parella)", "Estrecho (pareja)");
    topTextLbl.textContent = L("TEXT A SOBRE", "TEXTO ENCIMA");
    topTextInp.placeholder = L("Ex: D.C. al Coda, Solo...", "Ej: D.C. al Coda, Solo...");
    btnModeChord.textContent = L("Acords", "Acordes");
    btnModeSym.textContent = L("Símbols / Compàs", "Símbolos / Compás");
    sbTitle.textContent = L("Carpetes i Cançons", "Carpetas y Canciones");
    inpSearch.placeholder = "🔍 " + L("Cerca cançó o autor...", "Buscar canción o autor...");
    btnNewFolder.title = L("Nova carpeta", "Nueva carpeta");
    btnNewSong.title = L("Nova cançó", "Nueva canción");
    selFolder.title = L("Carpeta de la cançó", "Carpeta de la canción");
    selSpell.title = L("Preferència d'accidentals", "Preferencia de accidentales");
    btnTrD.title = L("Transposa -1 semitò", "Transponer -1 semitono");
    btnTrU.title = L("Transposa +1 semitò", "Transponer +1 semitono");
    btnTrR.title = L("Restableix transposició", "Restablecer transposición");
    btnZoomOut.title = L("Redueix zoom", "Reducir zoom");
    btnZoomIn.title = L("Augmenta zoom", "Aumentar zoom");
    livePrev.title = L("Previsualització del xifrat", "Vista previa del cifrado");
    btnHelp.title = L("Instruccions", "Instrucciones");
    dirtyBadge.textContent = L("sense desar", "sin guardar");
    modeBadge.textContent = editMode ? L("MODE EDICIÓ", "MODO EDICIÓN") : L("VISUALITZACIÓ", "VISUALIZACIÓN");
    modeBadge.classList.toggle("edit", editMode);
    btnEdit.classList.toggle("on", editMode);
    btnPaper.classList.toggle("on", paperMode);
  }
  function renderAll(f) {
    f = f || { sheet: true, library: true, dock: true, header: true };
    syncLabels();
    var open = modal.classList.contains("on");
    document.body.classList.toggle("gjc-host-edit-suppressed", open || editMode || paperMode);
    consoleEl.classList.toggle("editing", editMode && !paperMode);
    consoleEl.classList.toggle("paper-only", !!(open && paperMode));
    btnExitPaper.style.display = (open && paperMode) ? "inline-flex" : "none";
    if (f.header) renderHeader();
    if (f.sheet) renderSystems(systemsHost, currentSong, editMode && !paperMode, transpose);
    if (f.library) renderLibrary();
    if (f.dock) renderDock(); else syncDock();
    if (editMode && !paperMode) scheduleScroll();
  }

  /* ── PDF ── */
  var printRestore = null;
  function exportPdf(list, useTranspose) {
    if (!list || !list.length) return;
    if (editMode) persist(true);
    printHost.innerHTML = "";
    var prevTitle = document.title;
    document.title = list.length === 1 ? (list[0].title || "chord-chart") : (folderName(filter === "ALL" ? "" : filter) || "chord-charts");
    var wasOpen = modal.classList.contains("on");
    var prevDisplay = modal.style.display, prevDock = dockEl.style.display;
    if (wasOpen) { modal.classList.remove("on"); modal.style.display = "none"; }
    dockEl.style.display = "none";
    list.forEach(function (s) {
      var copy = clone(s); ensureSlots(copy);
      var semi = (useTranspose && copy.id === currentSong.id) ? transpose : 0;
      var semTxt = semi === 0 ? "" : " (" + (semi > 0 ? "+" : "") + semi + " st)";
      var page = mk("div", "gjc-print-page", null, printHost);
      var wrap = mk("div", "gjc-fitwrap", null, page);
      var sheet = mk("div", "gjc-sheet view-only", null, wrap);
      var head = mk("div", "gjc-sheet-head", null, sheet);
      mk("h2", "gjc-sheet-title", (copy.title || L("Sense títol", "Sin título")) + semTxt, mk("div", "gjc-sheet-title-row", null, head));
      var sub = mk("div", "gjc-sheet-sub", null, head);
      var left = mk("div", "gjc-sheet-left-meta", null, sub);
      if (copy.feel) mk("span", "gjc-sheet-feel", "(" + copy.feel + ")", left);
      tempoBadge(mk("span", "gjc-sheet-tempo", "", left), copy.tempo);
      var cs = mk("div", "gjc-sheet-comp-stack", null, sub);
      if (copy.composer) mk("span", "gjc-sheet-comp", copy.composer, cs);
      if (copy.composer2) mk("span", "gjc-sheet-comp2", copy.composer2, cs);
      renderSystems(mk("div", "gjc-systems", null, sheet), copy, false, semi);
      mk("div", "gjc-print-footer", "Made with Chord Chart · Girona Jazz Piano School®", page);
    });
    printHost.style.display = "block";
    function restore() {
      if (!printRestore) return;
      printRestore = null;
      printHost.style.display = "none"; printHost.innerHTML = "";
      document.title = prevTitle;
      if (wasOpen) { modal.style.display = prevDisplay; modal.classList.add("on"); }
      dockEl.style.display = prevDock;
      scheduleRender();
    }
    printRestore = restore;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        try { window.print(); } catch (e) {}
        setTimeout(restore, 60000);
      });
    });
  }
  window.addEventListener("afterprint", function () { if (printRestore) printRestore(); });
  try {
    var mql = window.matchMedia("print");
    var onMql = function (m) { if (!m.matches && printRestore) printRestore(); };
    if (mql.addEventListener) mql.addEventListener("change", onMql); else if (mql.addListener) mql.addListener(onMql);
  } catch (e) {}

  /* ── JSON ── */
  function exportJson() {
    if (editMode) persist(true);
    var payload = { app: "GJPS · Chord Chart", version: SCHEMA, exportedAt: new Date().toISOString(), folders: folders, songs: songs };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = mk("a", null, null, document.body);
    a.href = url; a.download = "gjps-chord-charts-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 200);
  }
  var fileInp = mk("input", null, null, document.body);
  fileInp.type = "file"; fileInp.accept = ".json,application/json"; fileInp.style.display = "none";
  fileInp.onchange = function (e) {
    var file = e.target.files && e.target.files[0]; if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      try {
        var data = JSON.parse(String(ev.target.result || ""));
        var impS = Array.isArray(data) ? data : (Array.isArray(data.songs) ? data.songs : null);
        var impF = (!Array.isArray(data) && Array.isArray(data.folders)) ? data.folders : [];
        if (!impS || !impS.length) { uiAlert(L("El JSON no conté cap cançó vàlida.", "El JSON no contiene ninguna canción válida.")); return; }
        dlg({
          body: L("Vols AFEGIR (fusiona) o SUBSTITUIR tota la biblioteca?", "¿Quieres AÑADIR (fusionar) o SUSTITUIR toda la biblioteca?"),
          buttons: [
            { label: L("Cancel·la", "Cancelar"), value: null },
            { label: L("Substitueix", "Sustituir"), value: "replace", cls: "danger" },
            { label: L("Afegeix", "Añadir"), value: "merge", cls: "on" }
          ]
        }).then(function (mode) {
          if (!mode) return;
          if (mode === "replace") {
            folders = impF.map(function (f) { return { id: String(f.id || uid("folder-")), name: String(f.name || L("Carpeta", "Carpeta")) }; });
            songs = impS.map(function (s) {
              var c = clone(s);
              c.id = String(c.id || uid("chart-"));
              c.folderId = c.folderId ? String(c.folderId) : "";
              c.bars = Array.isArray(c.bars) && c.bars.length ? c.bars : [makeBar(4)];
              normSong(c); ensureSlots(c);
              return c;
            });
          } else {
            var fids = {}; folders.forEach(function (f) { fids[f.id] = true; });
            impF.forEach(function (f) {
              var id = String(f.id || uid("folder-"));
              if (!fids[id]) { folders.push({ id: id, name: String(f.name || L("Carpeta", "Carpeta")) }); fids[id] = true; }
            });
            var sids = {}; songs.forEach(function (s) { sids[s.id] = true; });
            impS.forEach(function (s) {
              var c = clone(s);
              if (!c.id || sids[c.id]) c.id = uid("chart-");
              c.folderId = c.folderId ? String(c.folderId) : "";
              c.bars = Array.isArray(c.bars) && c.bars.length ? c.bars : [makeBar(4)];
              normSong(c); ensureSlots(c);
              songs.push(c); sids[c.id] = true;
            });
          }
          saveJSON(KEY_FOLDERS, folders); saveJSON(KEY_SONGS, songs);
          selectSong(songs[0].id);
          toast(L("Importació completada", "Importación completada"));
        });
      } catch (err) { uiAlert(L("No s'ha pogut llegir el JSON.", "No se ha podido leer el JSON.")); }
      finally { fileInp.value = ""; }
    };
    reader.readAsText(file, "utf-8");
  };

  /* ── paper / wakelock / tema ── */
  function reqWake() {
    try {
      if (navigator.wakeLock) navigator.wakeLock.request("screen").then(function (s) {
        wakeSentinel = s;
        s.addEventListener("release", function () { wakeSentinel = null; });
      }).catch(function () {});
    } catch (e) {}
  }
  function relWake() { try { if (wakeSentinel) wakeSentinel.release().catch(function () {}); } catch (e) {} wakeSentinel = null; }
  function enterPaper() {
    paperMode = true;
    if (editMode) { persist(true); editMode = false; metaOpen = false; }
    reqWake();
    try { if (!document.fullscreenElement && modal.requestFullscreen) modal.requestFullscreen().catch(function () {}); } catch (e) {}
    scheduleRender();
  }
  function exitPaper() {
    paperMode = false; relWake();
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); } catch (e) {}
    scheduleRender();
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && paperMode && modal.classList.contains("on")) reqWake();
    else if (document.visibilityState === "hidden") relWake();
  });
  document.addEventListener("fullscreenchange", function () { if (!document.fullscreenElement && paperMode) { paperMode = false; relWake(); scheduleRender(); } });

  var savedTheme = null;
  var THEMES = [{ v: "dark", i: "🌙", ca: "Fosc", es: "Oscuro" }, { v: "blue", i: "💧", ca: "Blau nit", es: "Azul noche" }, { v: "sepia", i: "☀️", ca: "Beix", es: "Beige" }];
  function themeVal() {
    if (window.GJPSTheme && window.GJPSTheme.get) return window.GJPSTheme.get() || "dark";
    return (document.body && document.body.getAttribute("data-theme")) || document.documentElement.getAttribute("data-theme") || "dark";
  }
  function applyTheme(v) {
    if (window.GJPSTheme && window.GJPSTheme.set) window.GJPSTheme.set(v);
    document.documentElement.setAttribute("data-theme", v);
    if (document.body) document.body.setAttribute("data-theme", v);
    if (window.GJPSTheme && window.GJPSTheme.refresh) { try { window.GJPSTheme.refresh(); } catch (e) {} }
    updateThemeBtn(); scheduleRender({ sheet: true });
  }
  function updateThemeBtn() {
    var cur = themeVal(), it = THEMES[0];
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].v === cur) { it = THEMES[i]; break; }
    btnTheme.textContent = it.i; btnTheme.title = L(it.ca, it.es);
  }
  btnTheme.onclick = function () {
    var cur = themeVal(), idx = 0;
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].v === cur) { idx = i; break; }
    applyTheme(THEMES[(idx + 1) % THEMES.length].v);
  };

  /* ── ajuda ── */
  btnHelp.onclick = function () {
    helpTitle.textContent = "ℹ " + L("Instruccions · Chord Chart", "Instrucciones · Chord Chart");
    helpBody.innerHTML = "";
    mk("p", null, L("• Una sola pàgina (màx. " + MAX_ROWS + " files) amb escalat automàtic per cabre en un DIN A4 amb el peu de l'escola.", "• Una sola página (máx. " + MAX_ROWS + " filas) con escalado automático para caber en un DIN A4 con el pie de la escuela."), helpBody);
    mk("p", null, L("• Desfés/Refés (↩/↪) fins a 45 passos; Ctrl+Z / Ctrl+Shift+Z (o Ctrl+Y).", "• Deshacer/Rehacer (↩/↪) hasta 45 pasos; Ctrl+Z / Ctrl+Shift+Z (o Ctrl+Y)."), helpBody);
    mk("p", null, L("• Autosave: els canvis es desen sols; el distintiu «sense desar» indica edicions pendents.", "• Autoguardado: los cambios se guardan solos; la insignia «sin guardar» indica ediciones pendientes."), helpBody);
    mk("p", null, L("• En mòbil, el panell d'edició NO fa zoom amb els dits: només s'amplia el full (el que s'imprimeix).", "• En móvil, el panel de edición NO hace zoom con los dedos: solo se amplía la hoja (lo que se imprime)."), helpBody);
    mk("p", null, L("• Preferència ♭/♯ per cançó a «Dades»; la transposició respecta l'ortografia enharmònica.", "• Preferencia ♭/♯ por canción en «Datos»; la transposición respeta la ortografía enarmónica."), helpBody);
    mk("p", null, L("• Pots desar i recuperar còpies de seguretat en format JSON.", "• Puedes guardar y recuperar copias de seguridad en formato JSON."), helpBody);
    helpBack.style.display = "flex"; helpBack.classList.add("on");
  };

  /* ── open/close ── */
  var lastFocus = null;
  function open() {
    lastFocus = document.activeElement;
    savedTheme = themeVal();
    editMode = false; metaOpen = false; paperMode = false; mobileZoom = 1;
    dirty = false; setDirtyUI();
    clearHistory();
    if (window.innerWidth <= 1180) sidebarOpen = false;
    modal.classList.add("on");
    scheduleRender();
    setTimeout(function () { btnClose.focus(); }, 40);
  }
  function close() {
    function doClose() {
      editMode = false; metaOpen = false; paperMode = false; relWake();
      dirty = false; setDirtyUI();
      try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); } catch (e) {}
      closeHelp();
      if (savedTheme) { applyTheme(savedTheme); savedTheme = null; }
      modal.classList.remove("on");
      document.body.classList.remove("gjc-host-edit-suppressed");
      dockEl.style.display = "none"; btnExitPaper.style.display = "none";
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    if (editMode && dirty) {
      dlg({
        body: L("Hi ha canvis sense desar. Què vols fer?", "¿Hay cambios sin guardar. ¿Qué quieres hacer?"),
        buttons: [
          { label: L("Cancel·la", "Cancelar"), value: null },
          { label: L("Surt sense desar", "Salir sin guardar"), value: "discard", cls: "danger" },
          { label: L("Desa i surt", "Guardar y salir"), value: "save", cls: "on" }
        ]
      }).then(function (v) { if (!v) return; if (v === "save") persist(true); doClose(); });
      return;
    }
    if (editMode) persist(true);
    doClose();
  }
  btnClose.onclick = close;
  btnEdit.onclick = function () {
    if (paperMode) paperMode = false;
    if (editMode) { persist(true); editMode = false; metaOpen = false; }
    else { editMode = true; metaOpen = false; }
    scheduleRender();
  };
  btnPaper.onclick = function () { paperMode ? exitPaper() : enterPaper(); };
  btnLib.onclick = function () { sidebarOpen = !sidebarOpen; scheduleRender({ dock: true }); };
  btnExpJson.onclick = exportJson;
  btnImpJson.onclick = function () { fileInp.click(); };
  btnPdf.onclick = function () { if (!editMode) exportPdf([currentSong], true); };
  btnFolderPdf.onclick = function () { if (!editMode) { var l = filteredSongs(); if (l.length) exportPdf(l, true); } };
  btnSave.onclick = function () { persist(false); };
  btnQuickAdd.onclick = function () { addBar(true); };
  btnAddBar.onclick = function () { addBar(true); };
  btnDelBar.onclick = delBar;
  btnPrev.onclick = function () { moveSlot(-1); };
  btnNext.onclick = function () { moveSlot(1); };
  btnUndo.onclick = performUndo;
  btnRedo.onclick = performRedo;
  btnClear.onclick = function () { pushUndo(false); activeBar().isPercent = false; setChord("", false); };
  btnModeChord.onclick = function () { keypadMode = "chord"; paintKeypad(); };
  btnModeSym.onclick = function () { keypadMode = "symbol"; paintKeypad(); };
  btnNewFolder.onclick = function () {
    uiPrompt(L("Nom de la nova carpeta:", "Nombre de la nueva carpeta:")).then(function (name) {
      if (!name || !name.trim()) return;
      var nf = { id: uid("folder-"), name: name.trim() };
      folders.push(nf); saveJSON(KEY_FOLDERS, folders); filter = nf.id;
      scheduleRender({ library: true });
    });
  };
  btnNewSong.onclick = function () {
    if (editMode) persist(true);
    var id = uid("chart-");
    var target = (filter !== "ALL" && filter !== "UNFILED") ? filter : "";
    currentId = id;
    currentSong = normSong({
      id: id, folderId: target, title: L("Nova cançó", "Nueva canción"), feel: "Medium Swing", tempo: "",
      composer: "", composer2: "", timeSig: "4/4", barsPerRow: 4, spell: "auto",
      bars: [makeBar(4), makeBar(4), makeBar(4), makeBar(4), makeBar(4), makeBar(4), makeBar(4), makeBar(4)]
    });
    currentSong.bars[0].section = "A"; currentSong.bars[3].lineBreak = true;
    clearHistory(); transpose = 0; barIdx = 0; slotIdx = 0;
    editMode = true; metaOpen = false;
    persist(true); scheduleRender();
  };

  /* ── teclat ── */
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && paperMode) { e.preventDefault(); exitPaper(); return; }
    if (e.key === "Escape" && helpBack.classList.contains("on")) { closeHelp(); return; }
    if (!modal.classList.contains("on") || !editMode || paperMode || helpBack.classList.contains("on") || (dlgBack && dlgBack.classList.contains("on"))) return;
    var a = document.activeElement;
    var typing = a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || a.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "z" || e.key === "Z")) { e.preventDefault(); e.shiftKey ? performRedo() : performUndo(); return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "y" || e.key === "Y")) { e.preventDefault(); performRedo(); return; }
    if (typing) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); moveSlot(-1); return; }
    if (e.key === "ArrowRight") { e.preventDefault(); moveSlot(1); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); moveBarV(-1); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); moveBarV(1); return; }
    if (e.key === "Tab") { e.preventDefault(); moveSlot(e.shiftKey ? -1 : 1); return; }
    if (e.key === "Enter") { e.preventDefault(); moveBarV(1); return; }
    if (e.key === "Delete") { e.preventDefault(); setChord("", false); return; }
    if (e.key === "Backspace") {
      e.preventDefault();
      var b = activeBar();
      if (b.isPercent) { pushUndo(false); b.isPercent = false; markDirty(); scheduleRender({ sheet: true }); }
      else setChord(activeChord().slice(0, -1), false);
      return;
    }
    if (e.key && e.key.length === 1) {
      var ch = e.key;
      if (/^[a-g]$/i.test(ch)) { e.preventDefault(); setChord(activeChord() + ch.toUpperCase(), false); }
      else if (/^[0-9#b\-\/Δøo%m]$/.test(ch)) {
        e.preventDefault();
        if (ch === "-" || ch === "m") setChord(placeMinor(activeChord(), ch), false);
        else setChord(activeChord() + ch, false);
      }
    }
  });
  window.addEventListener("resize", function () { if (modal.classList.contains("on")) scheduleRender(); });

  /* ── self-test ── */
  function selfTest() {
    var cases = [
      ["Cmaj7", "maj7"], ["CM7", "maj7"], ["CΔ7", "maj7"], ["CΔ", "maj"],
      ["Cm7", "min7"], ["C-7", "min7"], ["Cm", "min"], ["Cdim", "dim"], ["Cdim7", "dim7"],
      ["Aø", "half"], ["Caug", "aug"], ["C7sus4", "sus"], ["C9", "dom7"], ["C6", "six"], ["C7b9#9", "dom7"]
    ];
    var rows = cases.map(function (c) {
      var p = parseChord(c[0]);
      var ok = p.quality === c[1] || (c[1] === "sus" && p.susNum);
      return { input: c[0], expected: c[1], got: p.quality || ("sus" + p.susNum), ok: ok };
    });
    console.table(rows);
    return rows.every(function (r) { return r.ok; });
  }

  /* ── host + API ── */
  if (Array.isArray(window.APPS) && !window.APPS.some(function (x) { return x.kind === "chordchart"; })) {
    window.APPS.push({
      e: "logo", kind: "chordchart", n: { ca: "CHORD CHART", es: "CHORD CHART" },
      d: {
        ca: "Editor i visualitzador de xifrats estil lead sheet amb carpetes, seccions, transposició i PDF.",
        es: "Editor y visualizador de cifrados estilo lead sheet con carpetas, secciones, transposición y PDF."
      }
    });
  }
  if (typeof window.renderApps === "function") {
    var _ra = window.renderApps;
    window.renderApps = function () {
      _ra.apply(this, arguments);
      var grid = document.querySelector("#appsView .appgrid");
      if (!grid) return;
      grid.querySelectorAll(".appcard[data-appkey]").forEach(function (c) {
        var key = c.dataset.appkey;
        var o = (window.OV && window.OV.am && window.OV.am[key]) || {};
        var idx = parseInt(key, 10);
        var base = (!isNaN(idx) && window.APPS[idx]) ? window.APPS[idx] : {};
        if ((o.kind || base.kind) !== "chordchart") return;
        var btn = c.querySelector(".appgo"); if (!btn) return;
        btn.disabled = false; btn.style.opacity = "1";
        btn.textContent = (typeof window.t === "function" && window.t().appsOpen) || L("Obre", "Abrir");
        btn.onclick = function (e) { if (e) e.preventDefault(); open(); };
      });
    };
  }
  window.GJChordChart = {
    open: open, close: close,
    exportPdf: function () { exportPdf([currentSong], true); },
    exportFolderPdf: function () { exportPdf(filteredSongs(), true); },
    exportJson: exportJson,
    data: function () { return { songs: songs, folders: folders }; },
    selfTest: selfTest
  };

  syncLabels();
  scheduleRender();
  try { if (typeof window.render === "function") window.render(); } catch (e) {}
})();