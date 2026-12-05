/* ═══════════════════════════════════════════════════════════════════════════
   GJPS · CHORD CHART (apps/chord-chart.js)
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.__gjChordChartLoaded) return;
  window.__gjChordChartLoaded = true;

  var mk = window.mk || function (tag, cls, text, parent) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== null && text !== undefined) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  };

  function getChartLang() {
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
    var lang = getChartLang();
    try {
      if (document.documentElement.lang !== lang) {
        document.documentElement.lang = lang;
      }
    } catch (e) {}
    return lang === "es" ? es : ca;
  };

  var STORAGE_KEY_SONGS = "gjps_chord_chart_v2_songs";
  var STORAGE_KEY_FOLDERS = "gjps_chord_chart_v2_folders";
  var LEGACY_STORAGE_KEY = "gjps_chord_chart_v1";

  var NOTE_NAMES_SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  var NOTE_NAMES_FLAT  = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  var NOTE_TO_PC = {
    "C": 0, "B#": 0,
    "C#": 1, "Db": 1,
    "D": 2,
    "D#": 3, "Eb": 3,
    "E": 4, "Fb": 4,
    "F": 5, "E#": 5,
    "F#": 6, "Gb": 6,
    "G": 7,
    "G#": 8, "Ab": 8,
    "A": 9,
    "A#": 10, "Bb": 10,
    "B": 11, "Cb": 11
  };

  function preferFlats(rootStr) {
    return /[b♭]/.test(rootStr || "") || /^(F|Bb|Eb|Ab|Db|Gb)$/i.test(rootStr || "");
  }

  function normalizeInputAcc(str) {
    return String(str || "")
      .replace(/♭/g, "b")
      .replace(/♯/g, "#")
      .replace(/(?:^|(?<=[0-9A-G\-m]))v(?=(?:5|9|11|13)\b)/gi, "b");
  }

  function capitalizeChordRoots(str) {
    var raw = String(str || "");
    if (!raw) return "";
    return raw.split("||").map(function (part) {
      return part.replace(/(^|[\/])([a-g])/g, function (_, pre, ch) {
        return pre + ch.toUpperCase();
      });
    }).join("||");
  }

  function placeMinorSymbolInInput(chordText, nextSym) {
    var txt = capitalizeChordRoots(normalizeInputAcc((chordText || "").trim()));
    if (!txt) return nextSym || "-";

    var poly = splitPolychord(txt);
    if (poly) {
      return placeMinorSymbolInInput(poly.top, nextSym) + "||" + placeMinorSymbolInInput(poly.bottom, nextSym);
    }

    var slashIdx = txt.indexOf("/");
    var bassPart = "";
    var mainPart = txt;
    if (slashIdx > 0) {
      mainPart = txt.slice(0, slashIdx).trim();
      bassPart = txt.slice(slashIdx);
    }

    var mRoot = /^([A-G](?:(?:#|b)(?!(?:13|11|9|5)(?:$|[^0-9])))?)(.*)$/.exec(mainPart);
    if (!mRoot) {
      var cleanedNoRoot = mainPart.replace(/(?:-|m)/g, "");
      return (nextSym ? (cleanedNoRoot + nextSym) : cleanedNoRoot) + bassPart;
    }

    var rootPart = mRoot[1];
    var rest = mRoot[2] || "";

    var foundSyms = rest.match(/(?:-|m)/g) || [];
    var symToUse = nextSym !== undefined ? nextSym : (foundSyms.length ? foundSyms[foundSyms.length - 1] : "");
    var restWithoutMinor = rest.replace(/(?:-|m)/g, "");

    return rootPart + symToUse + restWithoutMinor + bassPart;
  }

  function transposeNoteToken(tok, semitones) {
    if (!tok) return tok;
    var cleanTok = capitalizeChordRoots(normalizeInputAcc(tok.trim()));
    var m = /^([A-G](?:(?:#|b)(?!(?:13|11|9|5)(?:$|[^0-9])))?)(.*)$/.exec(cleanTok);
    if (!m) return tok;
    var pc = NOTE_TO_PC[m[1]];
    if (pc === undefined) return tok;
    var nextPc = ((pc + semitones) % 12 + 12) % 12;
    var useFlat = semitones < 0 ? true : (semitones > 0 ? false : preferFlats(m[1]));
    var nextRoot = useFlat ? NOTE_NAMES_FLAT[nextPc] : NOTE_NAMES_SHARP[nextPc];
    return nextRoot + (m[2] || "");
  }

  function splitPolychord(txt) {
    var raw = String(txt || "").trim();
    if (!raw) return null;
    if (raw.indexOf("||") > 0) {
      var p2 = raw.split("||");
      return { top: p2[0].trim(), bottom: p2.slice(1).join("||").trim() };
    }
    var slashIdx = raw.indexOf("/");
    if (slashIdx > 0) {
      var left = raw.slice(0, slashIdx).trim();
      var right = raw.slice(slashIdx + 1).trim();
      var leftHasChordQual = /[A-G][#b♭♯]?(?:m|-|Δ|maj|7|9|11|13|6|ø|o|sus|add|alt|b|#)/i.test(left);
      var rightHasChordQual = /[A-G][#b♭♯]?(?:m|-|Δ|maj|7|9|11|13|6|ø|o|sus|add|alt|b|#)/i.test(right);
      if (leftHasChordQual && rightHasChordQual) {
        return { top: left, bottom: right };
      }
    }
    return null;
  }

  function transposeChordString(chordText, semitones) {
    var txt = capitalizeChordRoots(normalizeInputAcc((chordText || "").trim()));
    if (!txt || !semitones) return txt;
    if (txt === "%" || txt === "NC" || txt === "N.C.") return txt;

    var poly = splitPolychord(txt);
    if (poly) {
      return transposeChordString(poly.top, semitones) + "||" + transposeChordString(poly.bottom, semitones);
    }

    var slashIdx = txt.indexOf("/");
    if (slashIdx > 0) {
      var leftPart = txt.slice(0, slashIdx).trim();
      var bassPart = txt.slice(slashIdx + 1).trim();
      var nextLeft = transposeChordString(leftPart, semitones);
      var nextBass = /^[A-G][#b]?$/i.test(bassPart) ? transposeNoteToken(bassPart, semitones) : bassPart;
      return nextLeft + "/" + nextBass;
    }

    var m = /^([A-G](?:(?:#|b)(?!(?:13|11|9|5)(?:$|[^0-9])))?)(.*)$/i.exec(txt);
    if (!m) return txt;
    var rootUp = m[1].charAt(0).toUpperCase() + m[1].slice(1);
    var pc = NOTE_TO_PC[rootUp];
    if (pc === undefined) return txt;
    var nextPc = ((pc + semitones) % 12 + 12) % 12;
    var useFlat = preferFlats(rootUp);
    if (semitones < 0) useFlat = true;
    else if (semitones > 0 && !/b/.test(rootUp)) useFlat = false;
    var nextRoot = useFlat ? NOTE_NAMES_FLAT[nextPc] : NOTE_NAMES_SHARP[nextPc];
    return nextRoot + (m[2] || "");
  }

  function tensionPitchRank(tok) {
    var t = normalizeInputAcc(tok || "").trim();
    var m = /^(b|#)?(\d+)$/.exec(t);
    if (!m) return 0;
    var acc = m[1] || "";
    var deg = parseInt(m[2], 10) || 0;
    var accOffset = acc === "#" ? 0.4 : (acc === "b" ? -0.4 : 0);
    return deg + accOffset;
  }

  function parseSingleChordStructure(chordStr) {
    var txt = capitalizeChordRoots(normalizeInputAcc((chordStr || "").trim()));
    if (!txt) {
      return { root: "", bass: "", isMaj7: false, dom7: false, minor7: false, susNum: "", altTag: "", extraSuffix: "", tensions: [] };
    }
    if (txt === "%" || txt === "NC" || txt === "N.C.") {
      return { root: txt, bass: "", isMaj7: false, dom7: false, minor7: false, susNum: "", altTag: "", extraSuffix: "", tensions: [] };
    }

    var bass = "";
    var slashIdx = txt.indexOf("/");
    if (slashIdx > 0) {
      bass = txt.slice(slashIdx + 1).trim();
      txt = txt.slice(0, slashIdx).trim();
    }

    var mRoot = /^([A-G](?:(?:#|b)(?!(?:13|11|9|5)(?:$|[^0-9])))?)(.*)$/.exec(txt);
    if (!mRoot) {
      return { root: txt, bass: bass, isMaj7: false, dom7: false, minor7: false, susNum: "", altTag: "", extraSuffix: "", tensions: [] };
    }

    var rootNote = mRoot[1];
    var rest = mRoot[2] || "";

    var minorMatches = rest.match(/(?:-|m)/g);
    var isMinor = !!(minorMatches && minorMatches.length);
    var minorSym = isMinor ? minorMatches[minorMatches.length - 1] : "";
    if (isMinor) {
      rest = rest.replace(/(?:-|m)/g, "");
    }

    var isMaj7 = false;
    if (/(?:Δ7|maj7|M7)/.test(rest)) {
      isMaj7 = true;
      rest = rest.replace(/(?:Δ7|maj7|M7)/g, "");
    } else if (/(?:Δ|maj|M(?![a-z]))/.test(rest)) {
      isMaj7 = true;
      rest = rest.replace(/(?:Δ|maj|M(?![a-z]))/g, "");
    }

    var susNum = "";
    var mSus = /sus\s*(2|4)/i.exec(rest);
    if (mSus) {
      susNum = mSus[1];
      rest = rest.replace(/sus\s*(2|4)/ig, "");
    }

    var altTag = "";
    if (/alt/i.test(rest)) {
      altTag = "alt";
      rest = rest.replace(/alt/ig, "");
    }

    var has7 = false;
    if (!isMaj7 && /^7(?=$|[^0-9])/.test(rest)) {
      has7 = true;
      rest = rest.replace(/^7/, "");
    }

    var tensions = [];
    var tRegex = /(?:add\s*(?:13|11|9|6|5|2|4)|(?:b|#)?(?:13|11|9|6|5))/gi;
    var match;
    var lastIdx = 0;
    var leftovers = [];
    while ((match = tRegex.exec(rest)) !== null) {
      if (match.index > lastIdx) {
        leftovers.push(rest.slice(lastIdx, match.index));
      }
      var rawTok = match[0].replace(/\s+/g, "");
      if (/^add/i.test(rawTok)) {
        tensions.push("add" + rawTok.replace(/^add/i, ""));
      } else {
        tensions.push(rawTok);
      }
      lastIdx = tRegex.lastIndex;
    }
    if (lastIdx < rest.length) leftovers.push(rest.slice(lastIdx));

    var extraSuffix = leftovers.join("").trim();
    var dom7 = false;
    var minor7 = false;

    if (isMinor) {
      extraSuffix = (minorSym || "-") + extraSuffix;
      minor7 = has7;
    } else {
      dom7 = has7;
    }

    tensions.sort(function (a, b) {
      return tensionPitchRank(b) - tensionPitchRank(a);
    });

    return {
      root: rootNote,
      bass: bass,
      isMaj7: isMaj7,
      dom7: dom7,
      minor7: minor7,
      susNum: susNum,
      altTag: altTag,
      extraSuffix: extraSuffix,
      tensions: tensions
    };
  }

  function renderFlatGlyph(parentEl, smallClass) {
    return mk("span", "gjc-flat " + (smallClass || ""), "♭", parentEl);
  }

  function renderSharpGlyph(parentEl, smallClass) {
    return mk("span", "gjc-sharp " + (smallClass || ""), "#", parentEl);
  }

  function appendAccidentalsInto(parentEl, text, opts) {
    var o = opts || {};
    var str = String(text || "");
    var parts = str.split(/(b|♭|#)/);
    parts.forEach(function (p) {
      if (!p) return;
      if (p === "b" || p === "♭") {
        renderFlatGlyph(parentEl, o.flatCls || "");
      } else if (p === "#") {
        renderSharpGlyph(parentEl, o.sharpCls || "");
      } else {
        mk("span", o.txtCls || "", p, parentEl);
      }
    });
  }

  function createStandardTriangleSvg() {
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 24 22");
    svg.setAttribute("class", "gjc-tri-svg");
    var poly = document.createElementNS(svgNS, "polygon");
    poly.setAttribute("points", "12.2,2.8 2.8,19.2 21.6,19.2");
    poly.setAttribute("fill", "none");
    poly.setAttribute("stroke", "currentColor");
    poly.setAttribute("stroke-width", "2.15");
    poly.setAttribute("stroke-linejoin", "round");
    svg.appendChild(poly);
    return svg;
  }

  function createJazzCodaSvg() {
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 28 28");
    svg.setAttribute("class", "gjc-coda-svg");

    var circle = document.createElementNS(svgNS, "circle");
    circle.setAttribute("cx", "14");
    circle.setAttribute("cy", "14");
    circle.setAttribute("r", "9.5");
    circle.setAttribute("fill", "none");
    circle.setAttribute("stroke", "currentColor");
    circle.setAttribute("stroke-width", "1.9");

    var vLine = document.createElementNS(svgNS, "line");
    vLine.setAttribute("x1", "14");
    vLine.setAttribute("y1", "1.5");
    vLine.setAttribute("x2", "14");
    vLine.setAttribute("y2", "26.5");
    vLine.setAttribute("stroke", "currentColor");
    vLine.setAttribute("stroke-width", "1.9");
    vLine.setAttribute("stroke-linecap", "round");

    var hLine = document.createElementNS(svgNS, "line");
    hLine.setAttribute("x1", "1.5");
    hLine.setAttribute("y1", "14");
    hLine.setAttribute("x2", "26.5");
    hLine.setAttribute("y2", "14");
    hLine.setAttribute("stroke", "currentColor");
    hLine.setAttribute("stroke-width", "1.9");
    hLine.setAttribute("stroke-linecap", "round");

    svg.appendChild(circle);
    svg.appendChild(vLine);
    svg.appendChild(hLine);
    return svg;
  }

  function createJazzSegnoSvg() {
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 32 24");
    svg.setAttribute("class", "gjc-segno-svg");

    var diag = document.createElementNS(svgNS, "line");
    diag.setAttribute("x1", "8");
    diag.setAttribute("y1", "21");
    diag.setAttribute("x2", "24");
    diag.setAttribute("y2", "3");
    diag.setAttribute("stroke", "currentColor");
    diag.setAttribute("stroke-width", "1.8");
    diag.setAttribute("stroke-linecap", "round");

    var sPath = document.createElementNS(svgNS, "path");
    sPath.setAttribute("d", "M20.5 7.5C20.5 5.6 18.4 4.5 16 4.5C13.4 4.5 11.5 5.8 11.5 7.8C11.5 10.2 14.5 11 16.5 12C19.2 13.3 20.5 14.5 20.5 16.4C20.5 18.4 18.4 19.6 15.8 19.6C13.2 19.6 11.5 18.4 11.5 16.5");
    sPath.setAttribute("fill", "none");
    sPath.setAttribute("stroke", "currentColor");
    sPath.setAttribute("stroke-width", "1.9");
    sPath.setAttribute("stroke-linecap", "round");

    var d1 = document.createElementNS(svgNS, "circle");
    d1.setAttribute("cx", "9.5");
    d1.setAttribute("cy", "15.5");
    d1.setAttribute("r", "1.7");
    d1.setAttribute("fill", "currentColor");

    var d2 = document.createElementNS(svgNS, "circle");
    d2.setAttribute("cx", "22.5");
    d2.setAttribute("cy", "8.5");
    d2.setAttribute("r", "1.7");
    d2.setAttribute("fill", "currentColor");

    svg.appendChild(diag);
    svg.appendChild(sPath);
    svg.appendChild(d1);
    svg.appendChild(d2);
    return svg;
  }

  function createStandardPercentSvg() {
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 36 32");
    svg.setAttribute("class", "gjc-pct-svg");

    var slash = document.createElementNS(svgNS, "line");
    slash.setAttribute("x1", "27"); slash.setAttribute("y1", "5");
    slash.setAttribute("x2", "9"); slash.setAttribute("y2", "27");
    slash.setAttribute("stroke", "currentColor");
    slash.setAttribute("stroke-width", "2.0");
    slash.setAttribute("stroke-linecap", "round");

    var c1 = document.createElementNS(svgNS, "circle");
    c1.setAttribute("cx", "10.5"); c1.setAttribute("cy", "9.5"); c1.setAttribute("r", "3.2");
    c1.setAttribute("fill", "none");
    c1.setAttribute("stroke", "currentColor");
    c1.setAttribute("stroke-width", "1.8");

    var c2 = document.createElementNS(svgNS, "circle");
    c2.setAttribute("cx", "25.5"); c2.setAttribute("cy", "22.5"); c2.setAttribute("r", "3.2");
    c2.setAttribute("fill", "none");
    c2.setAttribute("stroke", "currentColor");
    c2.setAttribute("stroke-width", "1.8");

    svg.appendChild(slash);
    svg.appendChild(c1);
    svg.appendChild(c2);
    return svg;
  }

  function renderSingleChordStructureInto(targetEl, chordStr) {
    var st = parseSingleChordStructure(chordStr);
    if (!st.root && !st.bass) return;

    var row = mk("span", "gjc-ch-single", null, targetEl);

    if (st.root) {
      var rootEl = mk("span", "gjc-ch-root", null, row);
      appendAccidentalsInto(rootEl, st.root, {
        flatCls: "gjc-flat-root",
        sharpCls: "gjc-sharp-root"
      });
    }

    if (st.extraSuffix) {
      var sufEl = mk("span", "gjc-ch-suf", null, row);
      appendAccidentalsInto(sufEl, st.extraSuffix, {
        flatCls: "gjc-flat-sm",
        sharpCls: "gjc-sharp-sm"
      });
    }

    if (st.minor7) {
      mk("span", "gjc-ch-7-std", "7", row);
    }

    if (st.isMaj7) {
      var majEl = mk("span", "gjc-ch-maj7", null, row);
      var triWrap = mk("span", "gjc-maj-tri", null, majEl);
      triWrap.appendChild(createStandardTriangleSvg());
      mk("span", "gjc-maj-7", "7", majEl);
    }

    if (st.dom7) {
      mk("span", "gjc-ch-7-std", "7", row);
    }

    if (st.susNum) {
      var susEl = mk("span", "gjc-ch-sus", null, row);
      mk("span", "gjc-sus-lbl", "sus", susEl);
      mk("span", "gjc-sus-num", st.susNum, susEl);
    }

    if (st.tensions && st.tensions.length) {
      var tensStack = mk("span", "gjc-ch-tens-stack", null, row);
      st.tensions.forEach(function (tItem) {
        var tLine = mk("span", "gjc-ch-ten-item", null, tensStack);
        appendAccidentalsInto(tLine, tItem, {
          flatCls: "gjc-flat-ten",
          sharpCls: "gjc-sharp-ten",
          txtCls: "gjc-ten-num"
        });
      });
    }

    if (st.altTag) {
      mk("span", "gjc-ch-alt", st.altTag, row);
    }

    if (st.bass) {
      var slashEl = mk("span", "gjc-ch-slash", null, row);
      mk("span", null, "/", slashEl);
      appendAccidentalsInto(slashEl, st.bass, {
        flatCls: "gjc-flat-root",
        sharpCls: "gjc-sharp-root"
      });
    }
  }

  function renderChordFormattedInto(el, chordStr) {
    el.innerHTML = "";
    var txt = (chordStr || "").trim();
    if (!txt) return;

    var inner = mk("span", "gjc-ch-wrap", null, el);
    var poly = splitPolychord(txt);
    if (poly) {
      var polyBox = mk("span", "gjc-polychord", null, inner);
      var topRow = mk("span", "gjc-poly-top", null, polyBox);
      renderSingleChordStructureInto(topRow, poly.top);
      mk("span", "gjc-poly-bar", "", polyBox);
      var botRow = mk("span", "gjc-poly-bot", null, polyBox);
      renderSingleChordStructureInto(botRow, poly.bottom);
      return;
    }

    renderSingleChordStructureInto(inner, txt);
  }

  function makeEmptyBar(beats) {
    var bCount = beats || 4;
    var slots = [];
    var narrowSlots = [];
    for (var i = 0; i < bCount; i++) {
      slots.push("");
      narrowSlots.push(false);
    }
    return {
      chords: slots,
      narrowSlots: narrowSlots,
      section: "",
      sectionBreak: false,
      topText: "",
      topTextColor: "white",
      topTextAlign: "left",
      repeatStart: false,
      repeatEnd: false,
      doubleBarStart: false,
      doubleBarEnd: false,
      repeatTimes: 0,
      ending: "",
      coda: false,
      segno: false,
      note: "",
      isPercent: false,
      lineBreak: false
    };
  }

  function cloneObj(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createDefaultFolders() {
    return [
      { id: "folder-jazz", name: "Jazz Standards" },
      { id: "folder-pop-rock", name: "Pop / Rock" }
    ];
  }

  function createSampleSongs() {
    var s1Bars = [
      { chords: ["C-7", "", "", ""], narrowSlots: [false, false, false, false], section: "A", sectionBreak: false, topText: "", topTextColor: "white", topTextAlign: "left", repeatStart: true, repeatEnd: false, doubleBarStart: false, doubleBarEnd: false, repeatTimes: 0, ending: "", coda: false, segno: false, note: "", isPercent: false, lineBreak: false },
      { chords: ["F7", "", "", ""], narrowSlots: [false, false, false, false], section: "", sectionBreak: false, topText: "", topTextColor: "white", topTextAlign: "left", repeatStart: false, repeatEnd: false, doubleBarStart: false, doubleBarEnd: false, repeatTimes: 0, ending: "", coda: false, segno: false, note: "", isPercent: false, lineBreak: false },
      { chords: ["BbΔ7", "", "", ""], narrowSlots: [false, false, false, false], section: "", sectionBreak: false, topText: "", topTextColor: "white", topTextAlign: "left", repeatStart: false, repeatEnd: false, doubleBarStart: false, doubleBarEnd: false, repeatTimes: 0, ending: "", coda: false, segno: false, note: "", isPercent: false, lineBreak: false },
      { chords: ["EbΔ7", "", "", ""], narrowSlots: [false, false, false, false], section: "", sectionBreak: false, topText: "", topTextColor: "white", topTextAlign: "left", repeatStart: false, repeatEnd: true, doubleBarStart: false, doubleBarEnd: false, repeatTimes: 2, ending: "", coda: false, segno: false, note: "", isPercent: false, lineBreak: true },
      { chords: ["Aø", "", "", ""], narrowSlots: [false, false, false, false], section: "B", sectionBreak: true, topText: "", topTextColor: "white", topTextAlign: "left", repeatStart: false, repeatEnd: false, doubleBarStart: false, doubleBarEnd: false, repeatTimes: 0, ending: "", coda: false, segno: false, note: "", isPercent: false, lineBreak: false },
      { chords: ["D7b9#9", "", "", ""], narrowSlots: [false, false, false, false], section: "", sectionBreak: false, topText: "", topTextColor: "white", topTextAlign: "left", repeatStart: false, repeatEnd: false, doubleBarStart: false, doubleBarEnd: false, repeatTimes: 0, ending: "", coda: false, segno: false, note: "", isPercent: false, lineBreak: false },
      { chords: ["G-7", "", "", ""], narrowSlots: [false, false, false, false], section: "", sectionBreak: false, topText: "", topTextColor: "white", topTextAlign: "left", repeatStart: false, repeatEnd: false, doubleBarStart: false, doubleBarEnd: false, repeatTimes: 0, ending: "", coda: false, segno: false, note: "", isPercent: false, lineBreak: false },
      { chords: ["", "", "", ""], narrowSlots: [false, false, false, false], section: "", sectionBreak: false, topText: "", topTextColor: "white", topTextAlign: "left", repeatStart: false, repeatEnd: false, doubleBarStart: false, doubleBarEnd: false, repeatTimes: 0, ending: "", coda: false, segno: false, note: "", isPercent: true, lineBreak: true }
    ];

    return [
      {
        id: "autumn-leaves-std",
        folderId: "folder-jazz",
        title: "Autumn Leaves",
        feel: "Medium Swing",
        composer: "Bill Evans Cover",
        timeSig: "4/4",
        barsPerRow: 4,
        bars: s1Bars
      }
    ];
  }

  function loadFoldersFromStorage() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY_FOLDERS);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    var def = createDefaultFolders();
    saveFoldersToStorage(def);
    return def;
  }

  function saveFoldersToStorage(list) {
    try {
      localStorage.setItem(STORAGE_KEY_FOLDERS, JSON.stringify(list));
    } catch (e) {}
  }

  function loadSongsFromStorage() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY_SONGS);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
      var legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        var legParsed = JSON.parse(legacy);
        if (Array.isArray(legParsed) && legParsed.length) {
          legParsed.forEach(function (s) { if (s.folderId === undefined) s.folderId = ""; });
          saveSongsToStorage(legParsed);
          return legParsed;
        }
      }
    } catch (e) {}
    var def = createSampleSongs();
    saveSongsToStorage(def);
    return def;
  }

  function saveSongsToStorage(list) {
    try {
      localStorage.setItem(STORAGE_KEY_SONGS, JSON.stringify(list));
    } catch (e) {}
  }

  var folders = loadFoldersFromStorage();
  var songs = loadSongsFromStorage();
  var selectedFolderFilter = "ALL";
  var searchQuery = "";
  var sidebarOpen = true;
  var isEditMode = false;
  var metaPanelOpen = false;
  var paperOnlyMode = false;
  var wakeLockSentinel = null;
  var mobileEditZoom = 1;

  var currentSongId = songs[0] ? songs[0].id : null;
  var currentSong = cloneObj(songs[0] || {
    id: "new-chart",
    folderId: "",
    title: "New Chord Chart",
    feel: "Medium Swing",
    composer: "",
    timeSig: "4/4",
    barsPerRow: 4,
    bars: [makeEmptyBar(4), makeEmptyBar(4), makeEmptyBar(4), makeEmptyBar(4)]
  });
  var transposeSemi = 0;
  var selectedBarIdx = 0;
  var selectedSlotIdx = 0;
  var keypadMode = "chord";

  function isSmartphoneViewport() {
    return window.innerWidth <= 640;
  }

  function requestScreenWakeLock() {
    try {
      if (navigator.wakeLock && typeof navigator.wakeLock.request === "function") {
        navigator.wakeLock.request("screen").then(function (sentinel) {
          wakeLockSentinel = sentinel;
          sentinel.addEventListener("release", function () {
            wakeLockSentinel = null;
          });
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function releaseScreenWakeLock() {
    try {
      if (wakeLockSentinel && typeof wakeLockSentinel.release === "function") {
        wakeLockSentinel.release().catch(function () {});
      }
    } catch (e) {}
    wakeLockSentinel = null;
  }

  function enterPaperFullscreen() {
    paperOnlyMode = true;
    if (isEditMode) {
      persistCurrentSong(true);
      isEditMode = false;
      metaPanelOpen = false;
    }
    requestScreenWakeLock();
    try {
      if (!document.fullscreenElement && modal.requestFullscreen) {
        modal.requestFullscreen().catch(function () {});
      }
    } catch (e) {}
    renderAll();
  }

  function exitPaperFullscreen() {
    paperOnlyMode = false;
    releaseScreenWakeLock();
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
    } catch (e) {}
    renderAll();
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && paperOnlyMode && modal.classList.contains("on")) {
      requestScreenWakeLock();
    } else if (document.visibilityState === "hidden") {
      releaseScreenWakeLock();
    }
  });

  document.addEventListener("fullscreenchange", function () {
    if (!document.fullscreenElement && paperOnlyMode) {
      paperOnlyMode = false;
      releaseScreenWakeLock();
      renderAll();
    }
  });

  function getBeatsPerBar(songObj) {
    var s = songObj || currentSong;
    var parts = (s.timeSig || "4/4").split("/");
    return Math.max(2, Math.min(8, parseInt(parts[0], 10) || 4));
  }

  function ensureBarSlots(songObj) {
    var s = songObj || currentSong;
    var bCount = getBeatsPerBar(s);
    for (var i = 0; i < s.bars.length; i++) {
      var bar = s.bars[i];
      if (!Array.isArray(bar.chords)) bar.chords = [];
      while (bar.chords.length < bCount) bar.chords.push("");
      if (bar.chords.length > bCount) bar.chords.length = bCount;

      var legacyNarrow = !!bar.narrow;
      if (!Array.isArray(bar.narrowSlots)) {
        bar.narrowSlots = [];
        for (var k = 0; k < bCount; k++) bar.narrowSlots.push(legacyNarrow);
      }
      while (bar.narrowSlots.length < bCount) bar.narrowSlots.push(false);
      if (bar.narrowSlots.length > bCount) bar.narrowSlots.length = bCount;

      if (bar.topText === undefined) bar.topText = "";
      if (!bar.topTextColor) bar.topTextColor = "white";
      if (!bar.topTextAlign) bar.topTextAlign = "left";
      if (bar.doubleBarStart === undefined) bar.doubleBarStart = false;
      if (bar.doubleBarEnd === undefined) bar.doubleBarEnd = false;
      if (bar.sectionBreak === undefined) bar.sectionBreak = false;
      if (bar.segno === undefined) bar.segno = false;
    }
  }

  function getActiveBar() {
    if (!currentSong.bars.length) {
      currentSong.bars.push(makeEmptyBar(getBeatsPerBar()));
    }
    if (selectedBarIdx < 0) selectedBarIdx = 0;
    if (selectedBarIdx >= currentSong.bars.length) selectedBarIdx = currentSong.bars.length - 1;
    return currentSong.bars[selectedBarIdx];
  }

  function getActiveChordRaw() {
    var bar = getActiveBar();
    if (bar.isPercent) return "%";
    var bCount = getBeatsPerBar();
    if (selectedSlotIdx < 0) selectedSlotIdx = 0;
    if (selectedSlotIdx >= bCount) selectedSlotIdx = bCount - 1;
    return bar.chords[selectedSlotIdx] || "";
  }

  function setActiveChordFromInput(nextVal) {
    var bar = getActiveBar();
    ensureBarSlots(currentSong);
    var bCount = getBeatsPerBar();
    if (selectedSlotIdx < 0) selectedSlotIdx = 0;
    if (selectedSlotIdx >= bCount) selectedSlotIdx = bCount - 1;
    var clean = capitalizeChordRoots(nextVal).trim();
    if (clean === "%") {
      bar.isPercent = true;
      bar.chords = bar.chords.map(function () { return ""; });
    } else {
      bar.isPercent = false;
      bar.chords[selectedSlotIdx] = transposeSemi ? transposeChordString(clean, -transposeSemi) : clean;
    }
    renderAll();
  }

  function toggleNarrowPairForActiveSlot() {
    var bar = getActiveBar();
    ensureBarSlots(currentSong);
    var bCount = getBeatsPerBar();
    var idx = Math.max(0, Math.min(bCount - 1, selectedSlotIdx));
    var pairStart = (idx % 2 === 0) ? idx : (idx - 1);
    var pairEnd = Math.min(bCount - 1, pairStart + 1);
    var currentState = !!(bar.narrowSlots[idx] || bar.narrowSlots[pairStart] || bar.narrowSlots[pairEnd]);
    var nextState = !currentState;
    for (var s = pairStart; s <= pairEnd; s++) {
      bar.narrowSlots[s] = nextState;
    }
    renderAll();
  }

  function isSlotOrPairNarrow(bar, sIdx) {
    if (!bar || !Array.isArray(bar.narrowSlots)) return false;
    if (bar.narrowSlots[sIdx]) return true;
    var pairStart = (sIdx % 2 === 0) ? sIdx : (sIdx - 1);
    var pairEnd = Math.min(bar.narrowSlots.length - 1, pairStart + 1);
    var hasChordInPair = false;
    for (var i = pairStart; i <= pairEnd; i++) {
      if (bar.chords && bar.chords[i]) hasChordInPair = true;
    }
    return hasChordInPair && !!(bar.narrowSlots[pairStart] && bar.narrowSlots[pairEnd]);
  }

  function persistCurrentSong(silent) {
    var snapshot = cloneObj(currentSong);
    var found = false;
    for (var i = 0; i < songs.length; i++) {
      if (songs[i].id === snapshot.id) {
        songs[i] = snapshot;
        found = true;
        break;
      }
    }
    if (!found) songs.unshift(snapshot);
    saveSongsToStorage(songs);
    renderLibrary();
    if (!silent && btnSaveSong) {
      btnSaveSong.textContent = "✓ " + L("Desat", "Guardado");
      setTimeout(function () {
        btnSaveSong.textContent = "💾 " + L("Desa", "Guardar");
      }, 1100);
    }
  }

  function exportLibraryJson() {
    if (isEditMode) persistCurrentSong(true);
    var payload = {
      app: "GJPS · Chord Chart",
      version: 2,
      exportedAt: new Date().toISOString(),
      folders: folders,
      songs: songs
    };
    var jsonStr = JSON.stringify(payload, null, 2);
    var blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var stamp = new Date().toISOString().slice(0, 10);
    var a = document.createElement("a");
    a.href = url;
    a.download = "gjps-chord-charts-" + stamp + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
  }

  var jsonFileInput = document.createElement("input");
  jsonFileInput.type = "file";
  jsonFileInput.accept = ".json,application/json";
  jsonFileInput.style.display = "none";
  document.body.appendChild(jsonFileInput);

  jsonFileInput.onchange = function (e) {
    var file = e && e.target && e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      try {
        var data = JSON.parse(String(ev.target.result || ""));
        var impSongs = Array.isArray(data) ? data : (Array.isArray(data.songs) ? data.songs : null);
        var impFolders = (!Array.isArray(data) && Array.isArray(data.folders)) ? data.folders : [];
        if (!impSongs || !impSongs.length) {
          alert(L("El fitxer JSON no conté cap cançó vàlida.", "El archivo JSON no contiene ninguna canción válida."));
          return;
        }

        var mergeMode = confirm(L(
          "Vols AFEGIR aquestes cançons i carpetes a les que ja tens?\n\n• D'acord (Acceptar): Afegeix / fusiona sense esborrar les actuals.\n• Cancel·la: Substitueix tota la biblioteca actual per les del fitxer.",
          "¿Quieres AÑADIR estas canciones y carpetas a las que ya tienes?\n\n• Aceptar: Añade / fusiona sin borrar las actuales.\n• Cancelar: Sustituye toda la biblioteca actual por las del archivo."
        ));

        if (!mergeMode) {
          folders = impFolders.map(function (f, i) {
            return { id: String(f.id || ("folder-" + Date.now() + "-" + i)), name: String(f.name || L("Carpeta", "Carpeta")) };
          });
          songs = impSongs.map(function (s, i) {
            var copy = cloneObj(s);
            copy.id = String(copy.id || ("chart-" + Date.now() + "-" + i));
            copy.folderId = copy.folderId ? String(copy.folderId) : "";
            copy.bars = Array.isArray(copy.bars) && copy.bars.length ? copy.bars : [makeEmptyBar(4)];
            ensureBarSlots(copy);
            return copy;
          });
        } else {
          var existingFolderIds = {};
          folders.forEach(function (f) { existingFolderIds[f.id] = true; });
          impFolders.forEach(function (f, i) {
            var fid = String(f.id || ("folder-" + Date.now() + "-" + i));
            if (!existingFolderIds[fid]) {
              folders.push({ id: fid, name: String(f.name || L("Carpeta", "Carpeta")) });
              existingFolderIds[fid] = true;
            }
          });

          var existingSongIds = {};
          songs.forEach(function (s) { existingSongIds[s.id] = true; });
          impSongs.forEach(function (s, i) {
            var copy = cloneObj(s);
            if (!copy.id || existingSongIds[copy.id]) {
              copy.id = "chart-" + Date.now() + "-" + i + "-" + Math.floor(Math.random() * 1000);
            }
            copy.folderId = copy.folderId ? String(copy.folderId) : "";
            copy.bars = Array.isArray(copy.bars) && copy.bars.length ? copy.bars : [makeEmptyBar(4)];
            ensureBarSlots(copy);
            songs.push(copy);
            existingSongIds[copy.id] = true;
          });
        }

        saveFoldersToStorage(folders);
        saveSongsToStorage(songs);
        if (songs[0]) {
          currentSongId = songs[0].id;
          currentSong = cloneObj(songs[0]);
        }
        transposeSemi = 0;
        selectedBarIdx = 0;
        selectedSlotIdx = 0;
        renderAll();
        alert(L("Importació completada correctament.", "Importación completada correctamente."));
      } catch (err) {
        alert(L("No s'ha pogut llegir el fitxer JSON.", "No se ha podido leer el archivo JSON."));
      } finally {
        jsonFileInput.value = "";
      }
    };
    reader.readAsText(file, "utf-8");
  };

  function syncHostEditModeSuppression(active) {
    try {
      document.body.classList.toggle("gjc-host-edit-suppressed", !!active);
      var selectors = [
        "[data-edit-mode]",
        "[data-editing]",
        "[class*='edit-mode']",
        "[class*='editMode']",
        "[id*='editMode']",
        "[id*='edit-mode']",
        ".fab",
        ".fabs",
        ".float-btns",
        ".floating-actions",
        "[class*='fab-']",
        "[class*='float']"
      ];
      document.querySelectorAll(selectors.join(",")).forEach(function (el) {
        if (el.closest("#gjChordModal") || el.closest(".gjc-help-backdrop") || el.classList.contains("gjc-editor-dock")) return;
        if (active) {
          if (!el.hasAttribute("data-gjc-prev-display")) {
            el.setAttribute("data-gjc-prev-display", el.style.display || "");
          }
          el.style.setProperty("display", "none", "important");
        } else if (el.hasAttribute("data-gjc-prev-display")) {
          var prevD = el.getAttribute("data-gjc-prev-display");
          el.removeAttribute("data-gjc-prev-display");
          if (prevD) el.style.display = prevD;
          else el.style.removeProperty("display");
        }
      });
    } catch (e) {}
  }

  var oldStyle = document.getElementById("gjChordStyles");
  if (oldStyle) oldStyle.remove();

  var stEl = mk("style", null, [
    "#gjChordModal{display:none;position:fixed;inset:0;z-index:2147483640;background:rgba(0,0,0,.88);backdrop-filter:blur(6px);align-items:stretch;justify-content:center;padding:0;overflow:hidden;box-sizing:border-box;}",
    "#gjChordModal.on{display:flex !important;}",
    "body.gjc-host-edit-suppressed [data-edit-mode], body.gjc-host-edit-suppressed [data-editing], body.gjc-host-edit-suppressed [class*='edit-mode'], body.gjc-host-edit-suppressed [class*='editMode'], body.gjc-host-edit-suppressed [id*='editMode'], body.gjc-host-edit-suppressed [id*='edit-mode'], body.gjc-host-edit-suppressed .fab, body.gjc-host-edit-suppressed .fabs, body.gjc-host-edit-suppressed [class*='fab-']{display:none !important;}",
    ".gjc-console{width:100vw;max-width:100vw;height:100dvh;min-height:100dvh;max-height:100dvh;margin:0;background:var(--card);color:var(--ink);border:none;border-radius:0;padding:8px 14px 10px;display:flex;flex-direction:column;gap:6px;box-sizing:border-box;overflow:hidden;}",
    ".gjc-console.paper-only{padding:6px 8px 8px !important;gap:0 !important;background:#0b0c10;}",
    ".gjc-console.paper-only .gjc-top, .gjc-console.paper-only .gjc-toolbar, .gjc-console.paper-only .gjc-sidebar{display:none !important;}",
    ".gjc-console.paper-only .gjc-body{padding-right:0 !important;padding-bottom:0 !important;}",
    ".gjc-console.paper-only .gjc-sheet{border-radius:10px !important;}",
    ".gjc-exit-paper-btn{position:fixed;top:10px;right:12px;z-index:2147483647;background:rgba(20,22,28,.82);color:#f5f6fa;border:1.5px solid var(--gold);border-radius:999px;padding:6px 12px;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.5);}",
    ".gjc-top{display:flex;align-items:center;gap:8px;padding-bottom:6px;border-bottom:1px solid var(--hair-2);flex:0 0 auto;min-width:0;flex-wrap:wrap;}",
    ".gjc-brand{flex:1 1 auto;min-width:150px;font-size:12px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--gold);display:flex;align-items:center;gap:8px;overflow:hidden;}",
    ".gjc-brand-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".gjc-mode-badge{font-size:10px;padding:2px 8px;border-radius:999px;font-weight:800;letter-spacing:.06em;border:1px solid var(--hair-2);background:var(--bg);color:var(--ink);}",
    ".gjc-mode-badge.edit{border-color:var(--gold);color:var(--gold);background:rgba(232,176,75,.12);}",
    ".gjc-btn-icon{width:34px;height:34px;min-width:34px;min-height:34px;padding:0;border-radius:50%;border:1px solid var(--hair-2);background:var(--bg);color:var(--ink);font-size:14px;display:grid;place-items:center;cursor:pointer;flex:0 0 34px;transition:border-color .15s,color .15s;}",
    ".gjc-btn-icon:hover{border-color:var(--gold);color:var(--gold);}",
    ".gjc-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:var(--bg);border:1px solid var(--hair-2);border-radius:12px;padding:5px 9px;flex:0 0 auto;min-width:0;box-sizing:border-box;}",

    ".gjc-meta-drawer{display:none;align-items:center;gap:6px;flex-wrap:wrap;width:100%;padding-top:6px;margin-top:2px;border-top:1px solid var(--hair-2);}",
    ".gjc-console.editing .gjc-meta-drawer.open{display:flex;}",

    ".gjc-zoom-wrap{display:none;align-items:center;gap:4px;}",
    ".gjc-pill{border:1px solid var(--hair-2);background:var(--card);color:var(--ink);border-radius:9px;padding:4px 9px;font-size:11.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:all .12s;white-space:nowrap;}",
    ".gjc-pill:hover{border-color:var(--gold);}",
    ".gjc-pill.on{background:var(--gold);border-color:transparent;color:#111;font-weight:800;}",
    ".gjc-pill.pdf{background:rgba(232,176,75,.16);border-color:var(--gold);color:var(--gold);font-weight:800;}",
    ".gjc-pill.pdf:hover{background:var(--gold);color:#111;}",
    ".gjc-pill.danger:hover{border-color:#ff5c5c;color:#ff5c5c;background:rgba(255,92,92,.12);}",
    ".gjc-sel{background:var(--card);color:var(--ink);border:1px solid var(--hair-2);border-radius:8px;padding:4px 8px;font-size:11.5px;font-weight:700;cursor:pointer;max-width:190px;}",
    ".gjc-inp{background:var(--card);color:var(--ink);border:1px solid var(--hair-2);border-radius:8px;padding:4px 9px;font-size:12px;font-weight:700;min-width:0;}",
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
    ".gjc-mini-btn{border:none;background:transparent;color:inherit;opacity:.72;cursor:pointer;font-size:11px;padding:2px 4px;border-radius:4px;}",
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
    ".gjc-body{flex:1 1 0;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:8px;padding-right:4px;box-sizing:border-box;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y pinch-zoom;}",
    ".gjc-body.editing-pad{padding-bottom:320px;scroll-padding-bottom:320px;}",

    ".gjc-sheet{--chord-zoom:1;--std-font:'Avenir Next','Futura','Helvetica Neue',Arial,sans-serif;background:#0b0c10;color:#f5f6fa;border:1.5px solid var(--hair-2);border-radius:16px;padding:20px 24px 24px;display:flex;flex-direction:column;gap:20px;box-sizing:border-box;font-family:var(--std-font);width:calc(100% * var(--chord-zoom, 1));min-width:calc(100% * var(--chord-zoom, 1));flex-shrink:0;touch-action:pan-x pan-y pinch-zoom;}",
    "[data-theme='sepia'] .gjc-sheet{background:#fbf6ea;color:#1d1914;border-color:#d5c7ae;}",
    "[data-theme='blue'] .gjc-sheet{background:#0e1d36;color:#eef5ff;border-color:#2b4978;}",
    ".gjc-sheet-head{display:flex;flex-direction:column;gap:6px;border-bottom:1.2px solid rgba(140,150,170,.32);padding-bottom:10px;min-width:0;}",
    ".gjc-sheet-title-row{display:flex;align-items:baseline;justify-content:center;position:relative;min-height:30px;min-width:0;}",
    ".gjc-sheet-title{font-family:var(--std-font);font-size:calc(clamp(24px,2.6vw,32px) * var(--chord-zoom, 1));font-weight:700;letter-spacing:-.015em;text-align:center;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}",
    ".gjc-sheet-sub{display:flex;align-items:center;justify-content:space-between;gap:14px;font-family:var(--std-font);font-size:calc(17.5px * var(--chord-zoom, 1));font-weight:600;opacity:.96;min-width:0;}",
    ".gjc-sheet-feel{font-style:italic;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".gjc-sheet-comp{font-weight:700;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",

    ".gjc-systems{display:flex;flex-direction:column;gap:24px;padding-left:calc(30px * var(--chord-zoom, 1));}",
    ".gjc-system{display:grid;grid-template-columns:repeat(var(--cols,4),minmax(0,1fr));align-items:stretch;position:relative;padding-top:30px;scroll-margin-bottom:260px;}",

    ".gjc-system.section-sep{margin-top:8px;padding-top:36px;border-top:2px dashed rgba(229,57,53,.52);}",
    ".gjc-sec-break-tag{position:absolute;top:-12px;left:0;background:rgba(229,57,53,.14);color:#ef5350;border:1px solid rgba(229,57,53,.55);border-radius:999px;padding:1px 9px;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;line-height:1.3;pointer-events:none;z-index:4;}",

    ".gjc-meter-gutter{position:absolute;left:calc(-30px * var(--chord-zoom, 1));top:30px;bottom:0;width:calc(24px * var(--chord-zoom, 1));display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:var(--std-font);font-size:calc(21px * var(--chord-zoom, 1));font-weight:800;line-height:.95;color:#e53935;pointer-events:none;z-index:3;}",
    ".gjc-system.section-sep .gjc-meter-gutter{top:36px;}",

    ".gjc-bar{position:relative;min-height:calc(96px * var(--chord-zoom, 1));padding:7px 8px;border-left:1.8px solid currentColor;display:flex;flex-direction:column;justify-content:center;box-sizing:border-box;transition:background .12s;overflow:visible;scroll-margin-bottom:260px;}",
    ".gjc-bar.editable{cursor:pointer;}",
    ".gjc-bar:last-child{border-right:1.8px solid currentColor;}",

    ".gjc-bar.dbl-start{border-left:none;padding-left:13px;}",
    ".gjc-bar.dbl-start::before{content:'';position:absolute;top:0;left:0;bottom:0;border-left:1.8px solid #d32f2f;pointer-events:none;z-index:2;}",
    ".gjc-bar.dbl-start::after{content:'';position:absolute;top:0;left:6px;bottom:0;border-left:2.4px solid #d32f2f;pointer-events:none;z-index:2;}",
    ".gjc-bar.dbl-end{border-right:none;padding-right:13px;}",
    ".gjc-bar.dbl-end .gjc-dbl-end-lines{position:absolute;top:0;right:0;bottom:0;width:10px;pointer-events:none;z-index:2;}",
    ".gjc-bar.dbl-end .gjc-dbl-end-lines::before{content:'';position:absolute;top:0;right:6px;bottom:0;border-right:2.4px solid #d32f2f;}",
    ".gjc-bar.dbl-end .gjc-dbl-end-lines::after{content:'';position:absolute;top:0;right:0;bottom:0;border-right:1.8px solid #d32f2f;}",

    ".gjc-bar.rep-start{border-left:none;padding-left:26px;}",
    ".gjc-bar.rep-start::before, .gjc-bar.rep-start::after{display:none;}",
    ".gjc-rep-bracket-start{position:absolute;top:-2px;left:0;bottom:-2px;width:13px;pointer-events:none;z-index:2;}",
    ".gjc-rep-bracket-start svg{width:100%;height:100%;display:block;overflow:visible;}",
    ".gjc-bar.rep-start .gjc-rep-dots-start{position:absolute;left:15px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:7px;pointer-events:none;z-index:2;}",
    ".gjc-bar.rep-start .gjc-rep-dots-start span{width:4.5px;height:4.5px;border-radius:50%;background:#d32f2f;}",

    ".gjc-bar.rep-end{border-right:none;padding-right:22px;}",
    ".gjc-bar.rep-end:not(:last-child)::after{display:none;}",
    ".gjc-rep-bracket-end{position:absolute;top:-2px;right:0;bottom:-2px;width:13px;pointer-events:none;z-index:2;}",
    ".gjc-rep-bracket-end svg{width:100%;height:100%;display:block;overflow:visible;}",
    ".gjc-bar.rep-end .gjc-rep-dots-end{position:absolute;right:15px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:7px;pointer-events:none;z-index:2;}",
    ".gjc-bar.rep-end .gjc-rep-dots-end span{width:4.5px;height:4.5px;border-radius:50%;background:#d32f2f;}",

    ".gjc-bar.selected{background:rgba(232,176,75,.09);box-shadow:inset 0 0 0 1.4px rgba(232,176,75,.75);border-radius:4px;}",

    ".gjc-sec-box{position:absolute;top:-26px;left:-1px;background:#d32f2f;color:#ffffff;font-family:var(--std-font);font-size:calc(15.5px * var(--chord-zoom, 1));font-weight:800;line-height:1.05;padding:3px 9px;border-radius:4px;letter-spacing:.03em;z-index:3;white-space:nowrap;}",

    ".gjc-top-text{position:absolute;top:-25px;left:6px;right:6px;font-family:var(--std-font);font-size:calc(16.5px * var(--chord-zoom, 1));font-weight:700;font-style:italic;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:2;line-height:1.15;}",
    ".gjc-top-text.col-white{color:#f5f6fa;}",
    "[data-theme='sepia'] .gjc-top-text.col-white{color:#1d1914;}",
    ".gjc-top-text.col-red{color:#e53935;}",
    ".gjc-top-text.align-left{text-align:left;}",
    ".gjc-top-text.align-right{text-align:right;}",

    ".gjc-ending{position:absolute;top:-23px;left:2px;right:2px;font-family:var(--std-font);font-size:calc(15px * var(--chord-zoom, 1));font-weight:800;color:#e53935;border-top:2px solid #e53935;border-left:2px solid #e53935;padding:1px 7px 1px 5px;line-height:1.15;z-index:3;}",

    ".gjc-coda{position:absolute;top:-27px;right:4px;width:24px;height:24px;color:#e53935;display:inline-flex;align-items:center;justify-content:center;z-index:3;background:inherit;border-radius:50%;}",
    ".gjc-coda-svg{width:24px;height:24px;display:block;}",

    ".gjc-segno{position:absolute;top:-27px;left:4px;height:23px;color:#e53935;display:inline-flex;align-items:center;justify-content:center;z-index:3;}",
    ".gjc-segno-svg{width:28px;height:22px;display:block;}",

    ".gjc-bar-note{position:absolute;bottom:-17px;right:6px;font-family:var(--std-font);font-size:calc(14.5px * var(--chord-zoom, 1));font-weight:600;opacity:.92;}",

    ".gjc-bar-slots{position:relative;display:grid;width:100%;min-height:calc(58px * var(--chord-zoom, 1));align-items:center;align-content:center;column-gap:4px;}",
    ".gjc-slot{min-width:0;min-height:calc(52px * var(--chord-zoom, 1));display:flex;align-items:center;justify-content:flex-start;border-radius:4px;font-family:var(--std-font);font-size:calc(clamp(23px,2.7vw,33px) * var(--chord-zoom, 1));font-weight:700;line-height:1;padding:0 2px;user-select:none;text-align:left;white-space:nowrap;overflow:visible;-webkit-font-smoothing:antialiased;box-sizing:border-box;}",
    ".gjc-ch-wrap{display:inline-flex;align-items:center;transform-origin:left center;line-height:1;}",
    ".gjc-ch-single{display:inline-flex;align-items:center;line-height:1;gap:0;}",
    ".gjc-ch-root{font-family:var(--std-font);font-size:1em;font-weight:700;line-height:1;display:inline-flex;align-items:center;}",
    ".gjc-ch-suf{font-family:var(--std-font);font-size:.74em;font-weight:600;line-height:1;margin-left:1px;display:inline-flex;align-items:center;}",

    ".gjc-flat{font-family:'Times New Roman','Georgia',serif;font-style:normal;font-weight:700;line-height:1;display:inline-flex;align-items:center;transform:translateY(-0.08em);text-shadow:0.35px 0 0 currentColor,-0.25px 0 0 currentColor;}",
    ".gjc-flat-root{font-size:0.74em;margin:0 1px 0 0.5px;}",
    ".gjc-flat-sm{font-size:0.74em;margin:0 0.5px 0 0.5px;}",
    ".gjc-flat-ten{font-size:1.05em;margin-right:0.5px;}",

    ".gjc-sharp{font-family:'Times New Roman','Georgia',serif;font-style:normal;font-weight:700;line-height:1;display:inline-flex;align-items:center;transform:translateY(-0.05em);text-shadow:0.3px 0 0 currentColor;}",
    ".gjc-sharp-root{font-size:0.78em;margin:0 1px 0 0.5px;}",
    ".gjc-sharp-sm{font-size:0.76em;margin:0 0.5px 0 0.5px;}",
    ".gjc-sharp-ten{font-size:1.08em;margin-right:0.5px;}",

    ".gjc-ch-maj7{display:inline-flex;align-items:flex-start;line-height:1;margin-left:1.5px;transform:translateY(-0.18em);font-family:var(--std-font);font-size:.60em;font-weight:700;}",
    ".gjc-maj-tri{display:inline-flex;align-items:center;line-height:1;}",
    ".gjc-tri-svg{width:0.84em;height:0.84em;display:block;transform:translateY(0.04em);}",
    ".gjc-maj-7{font-size:1.02em;line-height:1;margin-left:1px;}",

    ".gjc-ch-7-std{font-family:var(--std-font);font-size:.74em;font-weight:600;line-height:1;margin-left:1px;transform:translateY(0.04em);display:inline-flex;align-items:center;}",

    ".gjc-ch-sus{display:inline-flex;align-items:center;line-height:1;margin-left:1.5px;font-family:var(--std-font);font-size:.66em;font-weight:600;}",
    ".gjc-sus-lbl{line-height:1;display:inline-flex;align-items:center;}",
    ".gjc-sus-num{line-height:1;margin-left:1px;display:inline-flex;align-items:center;transform:translateY(0.01em);}",

    ".gjc-ch-tens-stack{display:inline-flex;flex-direction:column;justify-content:center;align-items:flex-start;margin-left:1.5px;font-family:var(--std-font);line-height:1.04;gap:1px;}",
    ".gjc-ch-ten-item{font-size:.46em;font-weight:700;line-height:1;display:inline-flex;align-items:center;}",
    ".gjc-ten-num{font-size:0.96em;line-height:1;}",

    ".gjc-ch-alt{font-family:var(--std-font);font-size:.54em;font-weight:700;line-height:1;margin-left:1.5px;display:inline-flex;align-items:center;}",
    ".gjc-ch-slash{font-family:var(--std-font);font-size:.76em;font-weight:700;line-height:1;margin-left:1px;display:inline-flex;align-items:center;}",

    ".gjc-polychord{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;margin:0 2px;font-size:.62em;}",
    ".gjc-poly-top, .gjc-poly-bot{display:inline-flex;align-items:center;justify-content:center;line-height:1;padding:1px 2px;}",
    ".gjc-poly-bar{display:block;width:100%;min-width:22px;height:1.6px;background:currentColor;margin:2px 0;opacity:.92;}",

    ".gjc-slot.narrow-slot .gjc-ch-wrap{transform:scaleX(0.68);}",

    ".gjc-slot.active-slot{background:rgba(76,201,240,.22);outline:1.5px solid #4cc9f0;}",
    ".gjc-slot.empty-slot::after{content:'·';opacity:.32;font-size:16px;line-height:1;}",
    ".gjc-sheet.view-only .gjc-slot.empty-slot::after{display:none !important;}",
    ".gjc-percent{width:100%;height:calc(54px * var(--chord-zoom, 1));display:flex;align-items:center;justify-content:center;opacity:.95;}",
    ".gjc-pct-svg{width:calc(36px * var(--chord-zoom, 1));height:calc(32px * var(--chord-zoom, 1));display:block;}",
    ".gjc-rep-badge{position:absolute;bottom:-16px;left:5px;font-family:var(--std-font);font-size:13.5px;font-weight:700;color:#d32f2f;}",

    ".gjc-editor-dock{position:fixed;bottom:10px;left:281px;right:14px;max-height:42dvh;overflow-y:auto;transform-origin:bottom center;background:var(--bg);border:1.5px solid var(--gold);border-radius:14px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;z-index:2147483647;box-shadow:0 -8px 28px rgba(0,0,0,.78);box-sizing:border-box;font-size:12px;touch-action:manipulation;}",
    ".gjc-editor-dock.no-sidebar{left:14px;}",
    ".gjc-dock-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}",
    ".gjc-chord-box{flex:1 1 150px;min-width:120px;display:flex;align-items:center;gap:6px;background:var(--card);border:1.5px solid var(--gold);border-radius:10px;padding:3px 8px;}",
    ".gjc-chord-lbl{font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--gold);white-space:nowrap;}",
    ".gjc-chord-inp{flex:1 1 auto;min-width:60px;background:transparent;border:none;color:var(--ink);font-size:14px;font-weight:700;outline:none;}",
    ".gjc-live-prev{min-width:56px;padding:2px 8px;border-radius:8px;background:var(--card);border:1px dashed var(--hair-2);display:inline-flex;align-items:center;justify-content:center;font-family:var(--std-font);font-size:20px;font-weight:700;line-height:1;}",
    ".gjc-keys-grid{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:4px;}",
    ".gjc-key{border:1px solid var(--hair-2);background:var(--card);color:var(--ink);border-radius:7px;padding:6px 3px;font-size:12px;font-weight:700;cursor:pointer;text-align:center;user-select:none;transition:all .1s;white-space:nowrap;}",
    ".gjc-key:hover{border-color:var(--gold);color:var(--gold);}",
    ".gjc-key.acc{color:var(--gold);}",
    ".gjc-key.act{background:rgba(76,201,240,.15);border-color:rgba(76,201,240,.5);}",
    ".gjc-key.danger{border-color:rgba(255,92,92,.45);color:#ff7b7b;}",
    ".gjc-key.next{background:var(--gold);color:#111;border-color:transparent;font-weight:800;}",
    "[data-theme='sepia'] .gjc-key.next,[data-theme='blue'] .gjc-key.next{color:#fff;}",

    ".gjc-help-backdrop{display:none;position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.72);backdrop-filter:blur(4px);align-items:center;justify-content:center;padding:16px;}",
    ".gjc-help-backdrop.on{display:flex !important;}",
    ".gjc-help-box{width:min(720px,94vw);max-height:90dvh;overflow-y:auto;background:var(--card);color:var(--ink);border:1.5px solid var(--gold);border-radius:16px;padding:16px 20px;display:flex;flex-direction:column;gap:10px;}",

    ".gjc-sheet.fit-view{padding:20px 24px 24px;gap:20px;}",
    ".gjc-sheet.fit-view .gjc-systems{gap:22px;}",
    ".gjc-sheet.fit-view .gjc-system{padding-top:28px;}",
    ".gjc-sheet.fit-view .gjc-system.section-sep{padding-top:34px;}",
    ".gjc-sheet.fit-view .gjc-bar{min-height:calc(92px * var(--chord-zoom, 1));padding:7px 8px;}",
    ".gjc-sheet.fit-view .gjc-slot{min-height:calc(52px * var(--chord-zoom, 1));font-size:calc(clamp(23px,2.7vw,33px) * var(--chord-zoom, 1));}",

    "@media screen and (max-width:1180px), screen and (hover:none) and (pointer:coarse){",
    "  .gjc-console{padding:calc(8px + env(safe-area-inset-top,0px)) 10px calc(10px + env(safe-area-inset-bottom,0px)) !important;gap:6px !important;}",
    "  .gjc-workspace{flex-direction:column !important;gap:8px !important;}",
    "  .gjc-sidebar{width:100% !important;min-width:0 !important;max-width:none !important;flex:0 0 auto !important;max-height:20dvh !important;}",
    "  .gjc-main{flex:1 1 0 !important;min-height:0 !important;display:flex !important;flex-direction:column !important;}",
    "  .gjc-body{flex:1 1 0 !important;min-height:70px !important;overflow:auto !important;-webkit-overflow-scrolling:touch;}",
    "  .gjc-body.editing-pad{padding-bottom:340px !important;scroll-padding-bottom:340px !important;}",
    "  .gjc-sheet{padding:12px 10px 16px !important;border-radius:12px !important;}",
    "  .gjc-keys-grid{grid-template-columns:repeat(6,minmax(0,1fr)) !important;}",
    "}",
    "@media screen and (max-width:640px){",
    "  .gjc-body{padding-right:0 !important;}",
    "  .gjc-body.editing-pad{padding-bottom:355px !important;scroll-padding-bottom:355px !important;}",
    "  .gjc-meta-drawer.open{display:grid !important;grid-template-columns:repeat(2,minmax(0,1fr)) !important;width:100% !important;gap:5px !important;}",
    "  .gjc-meta-drawer .gjc-sel, .gjc-meta-drawer .gjc-inp, .gjc-meta-drawer .gjc-pill{max-width:none !important;width:100% !important;justify-content:center !important;}",
    "  .gjc-sheet, .gjc-sheet.fit-view{padding:10px 6px 14px !important;}",
    "  .gjc-sheet-title{font-size:calc(21px * var(--chord-zoom, 1)) !important;}",
    "  .gjc-sheet-sub{font-size:calc(15.5px * var(--chord-zoom, 1)) !important;gap:6px !important;}",
    "  .gjc-systems{padding-left:calc(24px * var(--chord-zoom, 1)) !important;}",
    "  .gjc-meter-gutter{left:calc(-24px * var(--chord-zoom, 1)) !important;width:calc(20px * var(--chord-zoom, 1)) !important;font-size:calc(17px * var(--chord-zoom, 1)) !important;}",
    "  .gjc-bar, .gjc-sheet.fit-view .gjc-bar{min-height:calc(72px * var(--chord-zoom, 1)) !important;padding:5px 3px !important;}",
    "  .gjc-sec-box{top:-21px !important;font-size:calc(13.5px * var(--chord-zoom, 1)) !important;padding:2px 7px !important;}",
    "  .gjc-top-text{top:-21px !important;font-size:calc(14.5px * var(--chord-zoom, 1)) !important;}",
    "  .gjc-slot, .gjc-sheet.fit-view .gjc-slot{min-height:calc(44px * var(--chord-zoom, 1)) !important;font-size:calc(clamp(17px,4.2vw,22px) * var(--chord-zoom, 1)) !important;padding:0 1px !important;}",
    "  .gjc-slot.narrow-slot .gjc-ch-wrap{transform:scaleX(0.68);}",
    "  .gjc-toolbar{padding:5px 7px !important;gap:4px !important;}",
    "  .gjc-pill{padding:4px 7px !important;font-size:11px !important;}",
    "  .gjc-editor-dock{padding:7px 9px !important;gap:5px !important;}",
    "  .gjc-chord-inp{font-size:13.5px !important;}",
    "  .gjc-key{padding:5px 3px !important;font-size:11.5px !important;}",
    "}"
  ].join(" "), document.head);
  stEl.id = "gjChordStyles";

  var oldModal = document.getElementById("gjChordModal");
  if (oldModal) oldModal.remove();

  var modal = mk("div", null, null, document.body);
  modal.id = "gjChordModal";

  var consoleEl = mk("div", "gjc-console", null, modal);

  var btnExitPaper = mk("button", "gjc-exit-paper-btn", "✕ " + L("Surt de pantalla", "Salir de pantalla"), document.body);
  btnExitPaper.type = "button";
  btnExitPaper.style.display = "none";
  btnExitPaper.onclick = exitPaperFullscreen;

  var topBar = mk("div", "gjc-top", null, consoleEl);
  var brandEl = mk("div", "gjc-brand", null, topBar);
  var brandTitleEl = mk("span", "gjc-brand-title", "🎼 GJPS · CHORD CHART", brandEl);
  var modeBadgeEl = mk("span", "gjc-mode-badge", "", brandEl);

  var btnToggleLib = mk("button", "gjc-pill on", "📁 " + L("Biblioteca", "Biblioteca"), topBar);
  btnToggleLib.type = "button";

  var btnToggleEdit = mk("button", "gjc-pill", "✏️ " + L("Edita", "Editar"), topBar);
  btnToggleEdit.type = "button";

  var btnPaperScreen = mk("button", "gjc-pill", "⛶ " + L("Pantalla", "Pantalla"), topBar);
  btnPaperScreen.type = "button";

  var btnPdfTop = mk("button", "gjc-pill pdf", "📄 " + L("Exporta PDF", "Exportar PDF"), topBar);
  btnPdfTop.type = "button";

  var btnExportFolderPdf = mk("button", "gjc-pill pdf", "📚📄 " + L("PDF Carpeta", "PDF Carpeta"), topBar);
  btnExportFolderPdf.type = "button";

  var btnExportJson = mk("button", "gjc-pill", "⬇ JSON", topBar);
  btnExportJson.type = "button";

  var btnImportJson = mk("button", "gjc-pill", "⬆ JSON", topBar);
  btnImportJson.type = "button";

  var __savedTheme = null;
  var __themes = [
    { val: "dark",  icon: "🌙", ca: "Fosc",     es: "Oscuro" },
    { val: "blue",  icon: "💧", ca: "Blau nit", es: "Azul noche" },
    { val: "sepia", icon: "☀️", ca: "Beix",     es: "Beige" }
  ];

  function currentThemeVal() {
    if (window.GJPSTheme && typeof window.GJPSTheme.get === "function") {
      return window.GJPSTheme.get() || "dark";
    }
    return (document.body && document.body.getAttribute("data-theme")) || document.documentElement.getAttribute("data-theme") || "dark";
  }

  function applyChartTheme(val) {
    if (window.GJPSTheme && typeof window.GJPSTheme.set === "function") {
      window.GJPSTheme.set(val);
    }
    document.documentElement.setAttribute("data-theme", val);
    if (document.body) {
      document.body.setAttribute("data-theme", val);
    }
    if (window.GJPSTheme && typeof window.GJPSTheme.refresh === "function") {
      try { window.GJPSTheme.refresh(); } catch (e) {}
    }
    updateThemeBtn();
    renderAll();
  }

  var btnHelp = mk("button", "gjc-btn-icon", "i", topBar);
  btnHelp.type = "button";
  btnHelp.style.fontStyle = "italic";
  btnHelp.style.fontWeight = "800";

  var btnTheme = mk("button", "gjc-btn-icon", "", topBar);
  btnTheme.type = "button";

  var btnClose = mk("button", "gjc-btn-icon", "✕", topBar);
  btnClose.type = "button";

  function updateThemeBtn() {
    var cur = currentThemeVal();
    var item = __themes[0];
    for (var i = 0; i < __themes.length; i++) {
      if (__themes[i].val === cur) { item = __themes[i]; break; }
    }
    btnTheme.textContent = item.icon;
    btnTheme.title = L(item.ca, item.es);
  }
  updateThemeBtn();

  btnTheme.onclick = function () {
    var cur = currentThemeVal();
    var idx = 0;
    for (var i = 0; i < __themes.length; i++) {
      if (__themes[i].val === cur) { idx = i; break; }
    }
    var next = __themes[(idx + 1) % __themes.length];
    applyChartTheme(next.val);
  };

  var toolbar = mk("div", "gjc-toolbar", null, consoleEl);

  var btnTransDown = mk("button", "gjc-pill", "♭ -1", toolbar); btnTransDown.type = "button";
  var transBadge = mk("span", "gjc-pill", "0 st", toolbar);
  var btnTransUp = mk("button", "gjc-pill", "♯ +1", toolbar); btnTransUp.type = "button";
  var btnTransReset = mk("button", "gjc-pill", "↺ 0", toolbar); btnTransReset.type = "button";

  btnTransDown.onclick = function () {
    transposeSemi = Math.max(-11, transposeSemi - 1);
    renderAll();
  };
  btnTransUp.onclick = function () {
    transposeSemi = Math.min(11, transposeSemi + 1);
    renderAll();
  };
  btnTransReset.onclick = function () {
    transposeSemi = 0;
    renderAll();
  };

  var zoomWrap = mk("div", "gjc-zoom-wrap", null, toolbar);
  var btnZoomOut = mk("button", "gjc-pill", "🔍-", zoomWrap); btnZoomOut.type = "button";
  var zoomBadge = mk("span", "gjc-pill", "100%", zoomWrap);
  var btnZoomIn = mk("button", "gjc-pill", "🔍+", zoomWrap); btnZoomIn.type = "button";

  btnZoomOut.onclick = function () {
    mobileEditZoom = Math.max(0.85, Math.round((mobileEditZoom - 0.1) * 100) / 100);
    renderAll();
  };
  btnZoomIn.onclick = function () {
    mobileEditZoom = Math.min(1.6, Math.round((mobileEditZoom + 0.1) * 100) / 100);
    renderAll();
  };
  zoomBadge.onclick = function () {
    mobileEditZoom = 1;
    renderAll();
  };

  var btnQuickAddBar = mk("button", "gjc-pill", "+ " + L("Compàs", "Compás"), toolbar);
  btnQuickAddBar.type = "button";
  btnQuickAddBar.style.display = "none";

  var btnQuickDelBar = mk("button", "gjc-pill danger", "🗑 " + L("Esborra", "Borrar"), toolbar);
  btnQuickDelBar.type = "button";
  btnQuickDelBar.style.display = "none";

  var btnToggleMeta = mk("button", "gjc-pill", "ℹ " + L("Dades", "Datos"), toolbar);
  btnToggleMeta.type = "button";
  btnToggleMeta.style.display = "none";
  btnToggleMeta.onclick = function () {
    metaPanelOpen = !metaPanelOpen;
    renderAll();
  };

  var metaDrawer = mk("div", "gjc-meta-drawer", null, toolbar);

  var btnSaveSong = mk("button", "gjc-pill on", "💾 " + L("Desa", "Guardar"), metaDrawer); btnSaveSong.type = "button";

  var selAssignFolder = mk("select", "gjc-sel", null, metaDrawer);
  selAssignFolder.title = L("Carpeta de la cançó", "Carpeta de la canción");
  selAssignFolder.onchange = function () {
    currentSong.folderId = this.value;
    persistCurrentSong(true);
  };

  var inpTitle = mk("input", "gjc-inp", null, metaDrawer);
  inpTitle.placeholder = L("Títol...", "Título...");
  inpTitle.oninput = function () { currentSong.title = this.value; renderHeaderOnly(); };

  var inpFeel = mk("input", "gjc-inp", null, metaDrawer);
  inpFeel.placeholder = L("Estil...", "Estilo...");
  inpFeel.oninput = function () { currentSong.feel = this.value; renderHeaderOnly(); };

  var inpComposer = mk("input", "gjc-inp", null, metaDrawer);
  inpComposer.placeholder = L("Autor...", "Autor...");
  inpComposer.oninput = function () { currentSong.composer = this.value; renderHeaderOnly(); };

  var selTimeSig = mk("select", "gjc-sel", null, metaDrawer);
  ["4/4", "3/4", "2/4", "6/8"].forEach(function (ts) {
    var o = mk("option", null, ts, selTimeSig);
    o.value = ts;
  });
  selTimeSig.onchange = function () {
    currentSong.timeSig = this.value;
    ensureBarSlots();
    selectedSlotIdx = 0;
    renderAll();
  };

  var selCols = mk("select", "gjc-sel", null, metaDrawer);
  [4, 2].forEach(function (c) {
    var o = mk("option", null, c + " " + L("comp./fila", "comp./fila"), selCols);
    o.value = String(c);
  });
  selCols.onchange = function () {
    currentSong.barsPerRow = parseInt(this.value, 10) || 4;
    renderAll();
  };

  var btnAddBar = mk("button", "gjc-pill", "+ " + L("Compàs", "Compás"), metaDrawer); btnAddBar.type = "button";
  var btnDelBar = mk("button", "gjc-pill danger", "🗑 " + L("Esborra compàs", "Borrar compás"), metaDrawer); btnDelBar.type = "button";

  var workspaceEl = mk("div", "gjc-workspace", null, consoleEl);

  var sidebarEl = mk("aside", "gjc-sidebar", null, workspaceEl);
  var sbHead = mk("div", "gjc-sb-head", null, sidebarEl);
  var sbTitle = mk("span", "gjc-sb-title", L("Carpetes i Cançons", "Carpetas y Canciones"), sbHead);

  var sbActions = mk("div", null, null, sbHead);
  sbActions.style.cssText = "display:flex;gap:4px;";
  var btnNewFolder = mk("button", "gjc-pill", "+ 📁", sbActions);
  btnNewFolder.type = "button";
  btnNewFolder.title = L("Nova carpeta", "Nueva carpeta");

  var btnNewSong = mk("button", "gjc-pill on", "+ 🎵", sbActions);
  btnNewSong.type = "button";
  btnNewSong.title = L("Nova cançó", "Nueva canción");

  var inpSearch = mk("input", "gjc-sb-search", null, sidebarEl);
  inpSearch.placeholder = "🔍 " + L("Cerca cançó o autor...", "Buscar canción o autor...");
  inpSearch.oninput = function () {
    searchQuery = (this.value || "").toLowerCase().trim();
    renderLibrary();
  };

  var sbFoldersHost = mk("div", "gjc-sb-folders", null, sidebarEl);

  var sbFolderTools = mk("div", null, null, sidebarEl);
  sbFolderTools.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:4px;";
  var sbSongCountEl = mk("span", null, "", sbFolderTools);
  sbSongCountEl.style.cssText = "font-size:11px;font-weight:700;opacity:.75;";

  var sbSongsHost = mk("div", "gjc-sb-songs", null, sidebarEl);

  var mainEl = mk("div", "gjc-main", null, workspaceEl);
  var bodyEl = mk("div", "gjc-body", null, mainEl);
  var sheetEl = mk("div", "gjc-sheet view-only", null, bodyEl);
  var sheetHeadEl = mk("div", "gjc-sheet-head", null, sheetEl);
  var sheetTitleRow = mk("div", "gjc-sheet-title-row", null, sheetHeadEl);
  var sheetTitleEl = mk("h2", "gjc-sheet-title", "", sheetTitleRow);
  var sheetSubEl = mk("div", "gjc-sheet-sub", null, sheetHeadEl);
  var sheetFeelEl = mk("span", "gjc-sheet-feel", "", sheetSubEl);
  var sheetCompEl = mk("span", "gjc-sheet-comp", "", sheetSubEl);
  var systemsHost = mk("div", "gjc-systems", null, sheetEl);

  var dockEl = mk("div", "gjc-editor-dock", null, document.body);
  dockEl.style.display = "none";
  var dockTop = mk("div", "gjc-dock-top", null, dockEl);

  var btnPrev = mk("button", "gjc-pill", "◀", dockTop); btnPrev.type = "button";
  var btnNextSlot = mk("button", "gjc-pill", "▶", dockTop); btnNextSlot.type = "button";

  var chordBox = mk("div", "gjc-chord-box", null, dockTop);
  var chordLblEl = mk("span", "gjc-chord-lbl", L("ACORD", "ACORDE"), chordBox);
  var chordInp = mk("input", "gjc-chord-inp", null, chordBox);
  chordInp.placeholder = "C-7, Cm7, F7#11, sus2, D||C...";
  chordInp.oninput = function () {
    var normalized = placeMinorSymbolInInput(this.value);
    if (this.value !== normalized) this.value = normalized;
    setActiveChordFromInput(normalized);
  };

  var livePrevEl = mk("span", "gjc-live-prev", "", dockTop);
  livePrevEl.title = L("Previsualització del xifrat", "Vista previa del cifrado");

  var btnNarrowPair = mk("button", "gjc-pill", "↔ " + L("Estret (parella)", "Estrecho (pareja)"), dockTop);
  btnNarrowPair.type = "button";
  btnNarrowPair.title = L(
    "Aplica amplada estreta (mateixa altura) a la parella de temps actual (1-2 o 3-4)",
    "Aplica ancho estrecho (misma altura) a la pareja de tiempos actual (1-2 o 3-4)"
  );
  btnNarrowPair.onclick = toggleNarrowPairForActiveSlot;

  var topTextBox = mk("div", "gjc-chord-box", null, dockTop);
  topTextBox.style.cssText = "flex:1.4 1 170px;min-width:130px;";
  var topTextLbl = mk("span", "gjc-chord-lbl", L("TEXT A SOBRE", "TEXTO ENCIMA"), topTextBox);
  var topTextInp = mk("input", "gjc-chord-inp", null, topTextBox);
  topTextInp.style.cssText = "font-size:13px;";
  topTextInp.placeholder = L("Ex: D.C. al Coda, Solo...", "Ej: D.C. al Coda, Solo...");
  topTextInp.oninput = function () {
    var b = getActiveBar();
    b.topText = this.value;
    renderSystemsInto(systemsHost, currentSong, isEditMode, transposeSemi);
  };

  var btnTopTextColor = mk("button", "gjc-pill", "⚪ " + L("Blanc", "Blanco"), dockTop);
  btnTopTextColor.type = "button";
  btnTopTextColor.title = L("Commuta color del text a sobre (blanc / vermell)", "Alterna color del texto encima (blanco / rojo)");
  btnTopTextColor.onclick = function () {
    var b = getActiveBar();
    b.topTextColor = (b.topTextColor === "red") ? "white" : "red";
    renderAll();
  };

  var btnTopTextAlign = mk("button", "gjc-pill", "⬅ " + L("Inici", "Inicio"), dockTop);
  btnTopTextAlign.type = "button";
  btnTopTextAlign.title = L("Commuta alineació del text a sobre (inici / final de compàs)", "Alterna alineación del texto encima (inicio / final de compás)");
  btnTopTextAlign.onclick = function () {
    var b = getActiveBar();
    b.topTextAlign = (b.topTextAlign === "right") ? "left" : "right";
    renderAll();
  };

  var btnClearChord = mk("button", "gjc-pill", "✕", dockTop); btnClearChord.type = "button";
  var btnModeChord = mk("button", "gjc-pill on", L("Acords", "Acordes"), dockTop); btnModeChord.type = "button";
  var btnModeSymbol = mk("button", "gjc-pill", L("Símbols / Compàs", "Símbolos / Compás"), dockTop); btnModeSymbol.type = "button";

  var keysGrid = mk("div", "gjc-keys-grid", null, dockEl);

  function syncDockToVisualViewport() {
    var modalOpen = modal.classList.contains("on");
    var showDock = modalOpen && isEditMode && !paperOnlyMode;
    if (!showDock) {
      dockEl.style.display = "none";
      dockEl.style.visibility = "hidden";
      return;
    }

    var sideOffset = (!sidebarOpen || window.innerWidth <= 1180) ? 14 : 281;
    var padRight = 14;
    var vv = window.visualViewport;
    var scale = (vv && vv.scale) ? vv.scale : 1;

    dockEl.style.position = "fixed";
    dockEl.style.left = sideOffset + "px";
    dockEl.style.right = padRight + "px";
    dockEl.style.bottom = "10px";
    dockEl.style.top = "auto";
    dockEl.style.width = "auto";
    dockEl.style.maxHeight = "42dvh";

    if (vv && scale > 1.02) {
      var invScale = 1 / scale;
      var visibleW = Math.max(240, vv.width - (sideOffset + padRight) * invScale);
      dockEl.style.left = "0px";
      dockEl.style.right = "auto";
      dockEl.style.bottom = "auto";
      dockEl.style.width = (visibleW * scale).toFixed(2) + "px";
      dockEl.style.maxHeight = Math.round(vv.height * 0.44 * scale) + "px";
      dockEl.style.display = "flex";
      dockEl.style.visibility = "visible";
      var dockH = dockEl.offsetHeight || 160;
      var targetX = vv.offsetLeft + (sideOffset / scale);
      var targetY = vv.offsetTop + vv.height - (dockH + 8) * invScale;
      dockEl.style.transform = "translate3d(" + targetX.toFixed(2) + "px, " + Math.max(0, targetY).toFixed(2) + "px, 0) scale(" + invScale.toFixed(4) + ")";
    } else {
      dockEl.style.transform = "none";
      dockEl.style.display = "flex";
      dockEl.style.visibility = "visible";
    }
  }

  function scrollSelectedBarAboveDock() {
    var activeBarEl = systemsHost.querySelector(".gjc-bar.selected");
    if (!activeBarEl) return;
    try {
      var dockRect = dockEl.getBoundingClientRect();
      var dockTopY = (dockEl.style.display !== "none" && dockRect.height > 0)
        ? dockRect.top
        : (window.innerHeight - 230);
      var barRect = activeBarEl.getBoundingClientRect();
      var bodyRect = bodyEl.getBoundingClientRect();
      var safeBottom = Math.min(dockTopY - 14, bodyRect.bottom - 12);
      if (barRect.bottom > safeBottom) {
        bodyEl.scrollTop += (barRect.bottom - safeBottom);
      } else if (barRect.top < bodyRect.top + 12) {
        bodyEl.scrollTop -= (bodyRect.top + 12 - barRect.top);
      }
    } catch (e) {
      if (typeof activeBarEl.scrollIntoView === "function") {
        activeBarEl.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncDockToVisualViewport);
    window.visualViewport.addEventListener("scroll", syncDockToVisualViewport);
  }

  var helpBackdrop = mk("div", "gjc-help-backdrop", null, document.body);
  var helpBox = mk("div", "gjc-help-box", null, helpBackdrop);
  var helpTop = mk("div", null, null, helpBox);
  helpTop.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;";
  var helpTitle = mk("strong", null, "", helpTop);
  helpTitle.style.cssText = "color:var(--gold);font-size:14px;";
  var btnHelpClose = mk("button", "gjc-btn-icon", "✕", helpTop); btnHelpClose.type = "button";
  var helpBodyTxt = mk("div", null, null, helpBox);
  helpBodyTxt.style.cssText = "font-size:12.5px;line-height:1.48;display:flex;flex-direction:column;gap:8px;";

  function closeHelp() {
    helpBackdrop.classList.remove("on");
    helpBackdrop.style.display = "none";
  }
  btnHelpClose.onclick = closeHelp;
  helpBackdrop.onclick = function (e) { if (e.target === helpBackdrop) closeHelp(); };
  btnHelp.onclick = function () {
    helpTitle.textContent = "ℹ " + L("Instruccions · Chord Chart", "Instrucciones · Chord Chart");
    helpBodyTxt.innerHTML = "";
    mk("p", null, L(
      "• Eliminar compassos: selecciona un compàs i fes clic a '🗑 Esborra' (a la barra superior en mode edició, o dins de 'Dades' / 'Símbols / Compàs').",
      "• Eliminar compases: selecciona un compás y haz clic en '🗑 Borrar' (en la barra superior en modo edición, o dentro de 'Datos' / 'Símbolos / Compás')."
    ), helpBodyTxt);
    mk("p", null, L(
      "• Intro / Separador de secció: a 'Símbols / Compàs', fes servir 'Intro' per marcar una separació visual clara entre seccions.",
      "• Intro / Separador de sección: en 'Símbolos / Compás', usa 'Intro' para marcar una separación visual clara entre secciones."
    ), helpBodyTxt);
    mk("p", null, L(
      "• Sortides de repetició: el botó 'Casella 1. 2. n.' alterna entre 1a, 2a i sortida n. genèrica.",
      "• Casillas de repetición: el botón 'Casilla 1. 2. n.' alterna entre 1a, 2a y casilla n. genérica."
    ), helpBodyTxt);
    helpBackdrop.style.display = "flex";
    helpBackdrop.classList.add("on");
  };

  function syncChartLang() {
    brandTitleEl.textContent = "🎼 GJPS · CHORD CHART";
    btnHelp.title = L("Instruccions", "Instrucciones");
    btnToggleLib.textContent = "📁 " + L("Biblioteca", "Biblioteca");
    btnQuickAddBar.textContent = "+ " + L("Compàs", "Compás");
    btnQuickDelBar.textContent = "🗑 " + L("Esborra", "Borrar");
    btnToggleMeta.textContent = "ℹ " + L("Dades", "Datos");
    btnPaperScreen.textContent = "⛶ " + L("Pantalla", "Pantalla");
    btnExitPaper.textContent = "✕ " + L("Surt de pantalla", "Salir de pantalla");
    btnPdfTop.textContent = "📄 " + L("Exporta PDF", "Exportar PDF");
    btnExportFolderPdf.textContent = "📚📄 " + L("PDF Carpeta", "PDF Carpeta");
    btnExportJson.title = L("Exporta cançons i carpetes a JSON", "Exportar canciones y carpetas a JSON");
    btnImportJson.title = L("Importa cançons i carpetes des d'un JSON", "Importar canciones y carpetas desde un JSON");
    btnSaveSong.textContent = "💾 " + L("Desa", "Guardar");
    btnAddBar.textContent = "+ " + L("Compàs", "Compás");
    btnDelBar.textContent = "🗑 " + L("Esborra compàs", "Borrar compás");
    chordLblEl.textContent = L("ACORD", "ACORDE");
    btnNarrowPair.textContent = "↔ " + L("Estret (parella)", "Estrecho (pareja)");
    topTextLbl.textContent = L("TEXT A SOBRE", "TEXTO ENCIMA");
    topTextInp.placeholder = L("Ex: D.C. al Coda, Solo...", "Ej: D.C. al Coda, Solo...");
    btnModeChord.textContent = L("Acords", "Acordes");
    btnModeSymbol.textContent = L("Símbols / Compàs", "Símbolos / Compás");
    sbTitle.textContent = L("Carpetes i Cançons", "Carpetas y Canciones");
    inpSearch.placeholder = "🔍 " + L("Cerca cançó o autor...", "Buscar canción o autor...");
    updateThemeBtn();
  }

  var CHORD_KEYS = [
    { t: "C", cls: "" }, { t: "D", cls: "" }, { t: "E", cls: "" }, { t: "F", cls: "" }, { t: "G", cls: "" }, { t: "A", cls: "" }, { t: "B", cls: "" },
    { t: "b", cls: "" }, { t: "#", cls: "" }, { t: "-", cls: "", kind: "minor" }, { t: "m", cls: "", kind: "minor" },
    { t: "Δ7", cls: "acc" }, { t: "7", cls: "acc" },
    { t: "b9", cls: "acc" }, { t: "#9", cls: "acc" }, { t: "#11", cls: "acc" }, { t: "b5", cls: "acc" }, { t: "#5", cls: "acc" }, { t: "b13", cls: "acc" },
    { t: "9", cls: "acc" }, { t: "11", cls: "acc" }, { t: "13", cls: "acc" }, { t: "6", cls: "acc" },
    { t: "sus2", cls: "acc" }, { t: "sus4", cls: "acc" }, { t: "ø", cls: "acc" }, { t: "o", cls: "acc" }, { t: "add9", cls: "acc" }, { t: "alt", cls: "acc" },
    { t: "/", cls: "acc" }, { t: "Poli", cls: "act", kind: "poly" },
    { t: "%", cls: "act", kind: "percent" }, { t: "⌫", cls: "act", kind: "backspace" },
    { t: "◀", cls: "act", kind: "prev" }, { t: "▶", cls: "act", kind: "nextSlot" }, { t: "Next ▶", cls: "next", kind: "nextBar" }
  ];

  function paintKeypad() {
    keysGrid.innerHTML = "";
    if (keypadMode === "chord") {
      CHORD_KEYS.forEach(function (k) {
        var b = mk("button", "gjc-key " + (k.cls || ""), k.t, keysGrid);
        b.type = "button";
        b.onclick = function () {
          var bar = getActiveBar();
          if (k.kind === "percent") {
            bar.isPercent = !bar.isPercent;
            renderAll();
            return;
          }
          if (k.kind === "backspace") {
            var cur = getActiveChordRaw();
            setActiveChordFromInput(cur.slice(0, -1));
            return;
          }
          if (k.kind === "prev") {
            moveSlot(-1);
            return;
          }
          if (k.kind === "nextSlot") {
            moveSlot(1);
            return;
          }
          if (k.kind === "nextBar") {
            moveBar(1, true);
            return;
          }
          if (k.kind === "poly") {
            var curPoly = getActiveChordRaw();
            if (curPoly.indexOf("||") === -1) {
              setActiveChordFromInput((curPoly || "C") + "||");
            }
            return;
          }
          if (k.kind === "minor") {
            var curMin = getActiveChordRaw();
            setActiveChordFromInput(placeMinorSymbolInInput(curMin, k.t));
            return;
          }
          var curVal = getActiveChordRaw();
          setActiveChordFromInput(curVal + k.t);
        };
      });
    } else {
      var symKeys = [
        { lbl: "Intro", action: function () {
          var b = getActiveBar();
          b.sectionBreak = !b.sectionBreak;
          if (b.sectionBreak && !b.section) b.section = "INTRO";
          else if (!b.sectionBreak && b.section === "INTRO") b.section = "";
          renderAll();
        } },
        { lbl: "Sec: IN", action: function () { toggleSection("IN"); } },
        { lbl: "Sec: A", action: function () { toggleSection("A"); } },
        { lbl: "Sec: B", action: function () { toggleSection("B"); } },
        { lbl: "Sec: C", action: function () { toggleSection("C"); } },
        { lbl: "Sec: SOLO", action: function () { toggleSection("SOLO"); } },
        { lbl: "Casella 1. 2. n.", action: function () {
          var b = getActiveBar();
          var cycle = ["", "1.", "2.", "n."];
          var idx = cycle.indexOf(b.ending || "");
          b.ending = cycle[(idx + 1) % cycle.length];
          renderAll();
        } },
        { lbl: "|| Doble inici", action: function () {
          var b = getActiveBar();
          b.doubleBarStart = !b.doubleBarStart;
          if (b.doubleBarStart) b.repeatStart = false;
          renderAll();
        } },
        { lbl: "Doble fi ||", action: function () {
          var b = getActiveBar();
          b.doubleBarEnd = !b.doubleBarEnd;
          if (b.doubleBarEnd) { b.repeatEnd = false; b.repeatTimes = 0; }
          renderAll();
        } },
        { lbl: "|: Rep. inici", action: function () {
          var b = getActiveBar();
          b.repeatStart = !b.repeatStart;
          if (b.repeatStart) b.doubleBarStart = false;
          renderAll();
        } },
        { lbl: ":| Rep. fi", action: function () {
          var b = getActiveBar();
          b.repeatEnd = !b.repeatEnd;
          if (b.repeatEnd) { b.doubleBarEnd = false; if (!b.repeatTimes) b.repeatTimes = 2; }
          renderAll();
        } },
        { lbl: "2x / 3x / 4x", action: function () {
          var b = getActiveBar();
          var cycle = [0, 2, 3, 4];
          var idx = cycle.indexOf(b.repeatTimes || 0);
          b.repeatTimes = cycle[(idx + 1) % cycle.length];
          if (b.repeatTimes > 0) { b.repeatEnd = true; b.doubleBarEnd = false; }
          renderAll();
        } },
        { lbl: "Segno 𝄋", action: function () { var b = getActiveBar(); b.segno = !b.segno; renderAll(); } },
        { lbl: "Coda ⊕", action: function () { var b = getActiveBar(); b.coda = !b.coda; renderAll(); } },
        { lbl: "↔ Estret (parella)", action: toggleNarrowPairForActiveSlot },
        { lbl: "% Compàs", action: function () { var b = getActiveBar(); b.isPercent = !b.isPercent; renderAll(); } },
        { lbl: "↵ Salt fila", action: function () { var b = getActiveBar(); b.lineBreak = !b.lineBreak; renderAll(); } },
        { lbl: "+ Compàs", action: function () { addBarAfterSelected(); } },
        { lbl: "🗑 Esborra", cls: "danger", action: function () { deleteSelectedBar(); } },
        { lbl: "Next ▶", cls: "next", action: function () { moveBar(1, true); } }
      ];
      symKeys.forEach(function (sk) {
        var btn = mk("button", "gjc-key " + (sk.cls || "act"), sk.lbl, keysGrid);
        btn.type = "button";
        btn.onclick = sk.action;
      });
    }
  }

  function toggleSection(secName) {
    var b = getActiveBar();
    b.section = (b.section === secName) ? "" : secName;
    renderAll();
  }

  function moveSlot(delta) {
    var bCount = getBeatsPerBar();
    var nextSlot = selectedSlotIdx + delta;
    if (nextSlot < 0) {
      if (selectedBarIdx > 0) {
        selectedBarIdx--;
        selectedSlotIdx = bCount - 1;
      } else {
        selectedSlotIdx = 0;
      }
    } else if (nextSlot >= bCount) {
      if (selectedBarIdx < currentSong.bars.length - 1) {
        selectedBarIdx++;
        selectedSlotIdx = 0;
      } else {
        addBarAfterSelected();
        selectedSlotIdx = 0;
      }
    } else {
      selectedSlotIdx = nextSlot;
    }
    renderAll();
  }

  function moveBar(delta, createIfEnd) {
    var target = selectedBarIdx + delta;
    if (target < 0) {
      selectedBarIdx = 0;
    } else if (target >= currentSong.bars.length) {
      if (createIfEnd) {
        addBarAfterSelected();
      } else {
        selectedBarIdx = currentSong.bars.length - 1;
      }
    } else {
      selectedBarIdx = target;
    }
    selectedSlotIdx = 0;
    renderAll();
  }

  function addBarAfterSelected() {
    var bCount = getBeatsPerBar();
    var newBar = makeEmptyBar(bCount);
    var insertPos = Math.min(currentSong.bars.length, selectedBarIdx + 1);
    currentSong.bars.splice(insertPos, 0, newBar);
    selectedBarIdx = insertPos;
    selectedSlotIdx = 0;
    renderAll();
  }

  function deleteSelectedBar() {
    if (currentSong.bars.length <= 1) {
      currentSong.bars[0] = makeEmptyBar(getBeatsPerBar());
      selectedBarIdx = 0;
      selectedSlotIdx = 0;
      renderAll();
      return;
    }
    currentSong.bars.splice(selectedBarIdx, 1);
    if (selectedBarIdx >= currentSong.bars.length) {
      selectedBarIdx = currentSong.bars.length - 1;
    }
    selectedSlotIdx = 0;
    renderAll();
  }

  function buildSystemsFromBars(bars, colsPerRow) {
    var systems = [];
    var curSys = [];
    for (var i = 0; i < bars.length; i++) {
      var bar = bars[i];
      if (bar.sectionBreak && curSys.length > 0) {
        systems.push(curSys);
        curSys = [];
      }
      curSys.push({ bar: bar, index: i });
      if (curSys.length >= colsPerRow || bar.lineBreak) {
        systems.push(curSys);
        curSys = [];
      }
    }
    if (curSys.length) systems.push(curSys);
    return systems;
  }

  function detectSlotFromClick(slotsRow, ev, bCount) {
    if (!slotsRow || !ev) return 0;
    var rect = slotsRow.getBoundingClientRect();
    if (!rect || !rect.width) return 0;
    var relX = (ev.clientX - rect.left) / rect.width;
    var idx = Math.floor(relX * bCount);
    if (idx < 0) idx = 0;
    if (idx >= bCount) idx = bCount - 1;
    return idx;
  }

  function createRepeatBracketSvg(direction) {
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 14 100");
    svg.setAttribute("preserveAspectRatio", "none");

    var thick = document.createElementNS(svgNS, "line");
    var thin = document.createElementNS(svgNS, "line");
    var capTop = document.createElementNS(svgNS, "line");
    var capBot = document.createElementNS(svgNS, "line");

    if (direction === "start") {
      thick.setAttribute("x1", "2.2"); thick.setAttribute("y1", "0");
      thick.setAttribute("x2", "2.2"); thick.setAttribute("y2", "100");
      thick.setAttribute("stroke", "#d32f2f");
      thick.setAttribute("stroke-width", "3.2");

      thin.setAttribute("x1", "7.6"); thin.setAttribute("y1", "0");
      thin.setAttribute("x2", "7.6"); thin.setAttribute("y2", "100");
      thin.setAttribute("stroke", "#d32f2f");
      thin.setAttribute("stroke-width", "1.4");

      capTop.setAttribute("x1", "1.5"); capTop.setAttribute("y1", "1");
      capTop.setAttribute("x2", "11.5"); capTop.setAttribute("y2", "1");
      capTop.setAttribute("stroke", "#d32f2f");
      capTop.setAttribute("stroke-width", "2");

      capBot.setAttribute("x1", "1.5"); capBot.setAttribute("y1", "99");
      capBot.setAttribute("x2", "11.5"); capBot.setAttribute("y2", "99");
      capBot.setAttribute("stroke", "#d32f2f");
      capBot.setAttribute("stroke-width", "2");
    } else {
      thick.setAttribute("x1", "11.8"); thick.setAttribute("y1", "0");
      thick.setAttribute("x2", "11.8"); thick.setAttribute("y2", "100");
      thick.setAttribute("stroke", "#d32f2f");
      thick.setAttribute("stroke-width", "3.2");

      thin.setAttribute("x1", "6.4"); thin.setAttribute("y1", "0");
      thin.setAttribute("x2", "6.4"); thin.setAttribute("y2", "100");
      thin.setAttribute("stroke", "#d32f2f");
      thin.setAttribute("stroke-width", "1.4");

      capTop.setAttribute("x1", "2.5"); capTop.setAttribute("y1", "1");
      capTop.setAttribute("x2", "12.5"); capTop.setAttribute("y2", "1");
      capTop.setAttribute("stroke", "#d32f2f");
      capTop.setAttribute("stroke-width", "2");

      capBot.setAttribute("x1", "2.5"); capBot.setAttribute("y1", "99");
      capBot.setAttribute("x2", "12.5"); capBot.setAttribute("y2", "99");
      capBot.setAttribute("stroke", "#d32f2f");
      capBot.setAttribute("stroke-width", "2");
    }

    svg.appendChild(thick);
    svg.appendChild(thin);
    svg.appendChild(capTop);
    svg.appendChild(capBot);
    return svg;
  }

  function renderSystemsInto(targetHost, songObj, interactive, semitonesOffset) {
    targetHost.innerHTML = "";
    ensureBarSlots(songObj);
    var cols = parseInt(songObj.barsPerRow, 10) || 4;
    var bCount = getBeatsPerBar(songObj);
    var systems = buildSystemsFromBars(songObj.bars, cols);
    var tsParts = (songObj.timeSig || "4/4").split("/");
    var tsTop = tsParts[0] || "4";
    var tsBot = tsParts[1] || "4";

    systems.forEach(function (sysBars, sysIdx) {
      var firstEntry = sysBars[0];
      var hasSecBreak = !!(firstEntry && firstEntry.bar && firstEntry.bar.sectionBreak);
      var hasMeter = (sysIdx === 0);

      var sysEl = mk(
        "div",
        "gjc-system" + (hasSecBreak ? " section-sep" : ""),
        null,
        targetHost
      );
      sysEl.style.setProperty("--cols", String(cols));

      if (hasSecBreak) {
        mk("span", "gjc-sec-break-tag", L("SEPARACIÓ / INTRO", "SEPARACIÓN / INTRO"), sysEl);
      }

      if (hasMeter) {
        var meterGutter = mk("div", "gjc-meter-gutter", null, sysEl);
        mk("span", null, tsTop, meterGutter);
        mk("span", null, tsBot, meterGutter);
      }

      sysBars.forEach(function (entry) {
        var bar = entry.bar;
        var bIdx = entry.index;
        var isSelBar = interactive && (bIdx === selectedBarIdx);
        var cls = "gjc-bar" +
          (interactive ? " editable" : "") +
          (bar.doubleBarStart && !bar.repeatStart ? " dbl-start" : "") +
          (bar.doubleBarEnd && !bar.repeatEnd ? " dbl-end" : "") +
          (bar.repeatStart ? " rep-start" : "") +
          (bar.repeatEnd ? " rep-end" : "") +
          (isSelBar ? " selected" : "");

        var barEl = mk("div", cls, null, sysEl);
        if (bar.doubleBarEnd && !bar.repeatEnd) {
          mk("span", "gjc-dbl-end-lines", "", barEl);
        }
        if (bar.repeatStart) {
          var brStart = mk("span", "gjc-rep-bracket-start", null, barEl);
          brStart.appendChild(createRepeatBracketSvg("start"));
          var dotsS = mk("span", "gjc-rep-dots-start", null, barEl);
          mk("span", null, "", dotsS);
          mk("span", null, "", dotsS);
        }
        if (bar.repeatEnd) {
          var brEnd = mk("span", "gjc-rep-bracket-end", null, barEl);
          brEnd.appendChild(createRepeatBracketSvg("end"));
          var dotsE = mk("span", "gjc-rep-dots-end", null, barEl);
          mk("span", null, "", dotsE);
          mk("span", null, "", dotsE);
        }

        if (interactive) {
          barEl.onclick = function () {
            selectedBarIdx = bIdx;
            renderAll();
          };
        }

        if (bar.section) {
          mk("span", "gjc-sec-box", bar.section, barEl);
        }

        if (bar.topText) {
          var colCls = (bar.topTextColor === "red") ? " col-red" : " col-white";
          var alnCls = (bar.topTextAlign === "right") ? " align-right" : " align-left";
          var topTxtEl = mk("span", "gjc-top-text" + colCls + alnCls, bar.topText, barEl);
          if (bar.topTextAlign === "right") {
            if (bar.coda) topTxtEl.style.right = "32px";
          } else {
            if (bar.section) topTxtEl.style.left = "48px";
            else if (bar.segno) topTxtEl.style.left = "36px";
          }
        }

        if (bar.segno) {
          var segEl = mk("span", "gjc-segno", null, barEl);
          segEl.appendChild(createJazzSegnoSvg());
        }

        if (bar.ending) {
          var endEl = mk("span", "gjc-ending", bar.ending, barEl);
          if (bar.section) endEl.style.left = "44px";
        }

        if (bar.coda) {
          var codaEl = mk("span", "gjc-coda", null, barEl);
          codaEl.appendChild(createJazzCodaSvg());
        }

        if (bar.isPercent) {
          var pctWrap = mk("div", "gjc-percent", null, barEl);
          pctWrap.appendChild(createStandardPercentSvg());
        } else {
          var slotsRow = mk("div", "gjc-bar-slots", null, barEl);
          slotsRow.style.gridTemplateColumns = "repeat(" + bCount + ", minmax(0, 1fr))";

          if (interactive) {
            slotsRow.onclick = function (e) {
              if (e) e.stopPropagation();
              selectedBarIdx = bIdx;
              selectedSlotIdx = detectSlotFromClick(slotsRow, e, bCount);
              renderAll();
            };
          }

          bar.chords.forEach(function (rawChord, sIdx) {
            var transChord = rawChord ? transposeChordString(rawChord, semitonesOffset) : "";
            var isNarrow = isSlotOrPairNarrow(bar, sIdx);
            var isActiveSlot = interactive && isSelBar && (sIdx === selectedSlotIdx);
            var slotCls = "gjc-slot" +
              (isNarrow ? " narrow-slot" : "") +
              (isActiveSlot ? " active-slot" : "") +
              (!transChord ? " empty-slot" : "");
            var slotEl = mk("div", slotCls, "", slotsRow);
            if (transChord) {
              renderChordFormattedInto(slotEl, transChord);
            }
            slotEl.style.gridColumn = (sIdx + 1) + " / span 1";
            if (interactive) {
              slotEl.onclick = function (e) {
                if (e) e.stopPropagation();
                selectedBarIdx = bIdx;
                selectedSlotIdx = sIdx;
                renderAll();
              };
            }
          });
        }

        if (bar.repeatTimes && bar.repeatTimes > 0) {
          mk("span", "gjc-rep-badge", bar.repeatTimes + "x", barEl);
        }

        if (bar.note) {
          mk("span", "gjc-bar-note", bar.note, barEl);
        }
      });
    });

    if (!systems.length) {
      mk("div", null, L("Cap compàs", "Sin compases"), targetHost);
    }
  }

  /* ═══════════════════════════════════════════════════════════════════════════
     EXPORTACIÓ A PDF FIDEL AL DISSENY VISUAL DEL SHEET
     ═══════════════════════════════════════════════════════════════════════════ */
  function toPdfWinAnsiBytes(str) {
    var s = String(str || "")
      .replace(/Δ/g, "Maj")
      .replace(/ø/g, "m7b5")
      .replace(/♯/g, "#")
      .replace(/♭/g, "b")
      .replace(/𝄋/g, "Segno")
      .replace(/®/g, "(R)")
      .replace(/—/g, "-")
      .replace(/–/g, "-");
    var bytes = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 32 && c <= 255) {
        if (c === 40 || c === 41 || c === 92) {
          bytes.push(92, c);
        } else {
          bytes.push(c);
        }
      } else {
        bytes.push(63);
      }
    }
    return bytes;
  }

  function pushAscii(arr, txt) {
    for (var i = 0; i < txt.length; i++) {
      arr.push(txt.charCodeAt(i) & 0xff);
    }
  }

  function appendPdfCircle(ops, cx, cy, r, lineW) {
    var lw = lineW || 1.3;
    var k = 0.5522847498 * r;
    ops.push(
      "0.83 0.18 0.18 RG " + lw.toFixed(2) + " w " +
      (cx + r).toFixed(2) + " " + cy.toFixed(2) + " m " +
      (cx + r).toFixed(2) + " " + (cy + k).toFixed(2) + " " + (cx + k).toFixed(2) + " " + (cy + r).toFixed(2) + " " + cx.toFixed(2) + " " + (cy + r).toFixed(2) + " c " +
      (cx - k).toFixed(2) + " " + (cy + r).toFixed(2) + " " + (cx - r).toFixed(2) + " " + (cy + k).toFixed(2) + " " + (cx - r).toFixed(2) + " " + cy.toFixed(2) + " c " +
      (cx - r).toFixed(2) + " " + (cy - k).toFixed(2) + " " + (cx - k).toFixed(2) + " " + (cy - r).toFixed(2) + " " + cx.toFixed(2) + " " + (cy - r).toFixed(2) + " c " +
      (cx + k).toFixed(2) + " " + (cy - r).toFixed(2) + " " + (cx + r).toFixed(2) + " " + (cy - k).toFixed(2) + " " + (cx + r).toFixed(2) + " " + cy.toFixed(2) + " c S\n"
    );
  }

  function drawStructuredChordInPdf(ops, drawTextFn, chordStr, xStart, yBase, mainSizePt) {
    var poly = splitPolychord(chordStr);
    if (poly) {
      var topY = yBase + mainSizePt * 0.42;
      var botY = yBase - mainSizePt * 0.34;
      var wTop = drawStructuredChordInPdf(ops, drawTextFn, poly.top, xStart, topY, mainSizePt * 0.62);
      var wBot = drawStructuredChordInPdf(ops, drawTextFn, poly.bottom, xStart, botY, mainSizePt * 0.62);
      var barW = Math.max(16, Math.max(wTop, wBot));
      var barY = yBase + mainSizePt * 0.04;
      ops.push("0 0 0 RG 1 w " + xStart.toFixed(2) + " " + barY.toFixed(2) + " m " + (xStart + barW).toFixed(2) + " " + barY.toFixed(2) + " l S\n");
      return barW;
    }

    var st = parseSingleChordStructure(chordStr);
    if (!st.root && !st.bass) return 0;

    var curX = xStart;

    function drawAccidentalText(str, sizePt, yPos, rgb) {
      var parts = String(str || "").split(/(b|#)/);
      parts.forEach(function (p) {
        if (!p) return;
        if (p === "b") {
          drawTextFn("F3", sizePt * 0.78, curX + 0.4, yPos - 0.5, "b", rgb);
          curX += sizePt * 0.42;
        } else if (p === "#") {
          drawTextFn("F2", sizePt * 0.78, curX + 0.4, yPos - 0.3, "#", rgb);
          curX += sizePt * 0.46;
        } else {
          drawTextFn("F2", sizePt, curX, yPos, p, rgb);
          curX += p.length * sizePt * 0.60;
        }
      });
    }

    if (st.root) {
      drawAccidentalText(st.root, mainSizePt, yBase, "0 0 0");
    }

    if (st.extraSuffix) {
      var sufSize = mainSizePt * 0.72;
      var partsSuf = String(st.extraSuffix).split(/(b|#)/);
      partsSuf.forEach(function (p) {
        if (!p) return;
        if (p === "b") {
          drawTextFn("F3", sufSize * 0.78, curX + 0.3, yBase - 0.4, "b", "0 0 0");
          curX += sufSize * 0.40;
        } else if (p === "#") {
          drawTextFn("F2", sufSize * 0.78, curX + 0.3, yBase - 0.2, "#", "0 0 0");
          curX += sufSize * 0.44;
        } else {
          drawTextFn("F1", sufSize, curX, yBase, p, "0 0 0");
          curX += p.length * sufSize * 0.55;
        }
      });
    }

    if (st.minor7) {
      var m7Size = mainSizePt * 0.68;
      drawTextFn("F1", m7Size, curX + 1, yBase - mainSizePt * 0.04, "7", "0 0 0");
      curX += m7Size * 0.66;
    }

    if (st.isMaj7) {
      var majSize = mainSizePt * 0.60;
      var triY = yBase + mainSizePt * 0.20;
      ops.push("0 0 0 RG 1.1 w " + (curX + 1).toFixed(2) + " " + triY.toFixed(2) + " m " + (curX + 4.4).toFixed(2) + " " + (triY + 6.6).toFixed(2) + " l " + (curX + 7.8).toFixed(2) + " " + triY.toFixed(2) + " l h S\n");
      drawTextFn("F1", majSize * 0.98, curX + 9.2, triY + 0.6, "7", "0 0 0");
      curX += 16.5;
    }

    if (st.dom7) {
      var d7Size = mainSizePt * 0.68;
      drawTextFn("F1", d7Size, curX + 1, yBase - mainSizePt * 0.04, "7", "0 0 0");
      curX += d7Size * 0.66;
    }

    if (st.susNum) {
      var susSize = mainSizePt * 0.62;
      drawTextFn("F1", susSize, curX + 1.5, yBase, "sus" + st.susNum, "0 0 0");
      curX += ("sus" + st.susNum).length * susSize * 0.55;
    }

    if (st.tensions && st.tensions.length) {
      var tenSize = mainSizePt * 0.45;
      var maxTenW = 0;
      var baseTenX = curX + 1;
      st.tensions.forEach(function (tItem, idx) {
        var offsetY = (st.tensions.length > 1)
          ? (yBase + (st.tensions.length - 1 - idx) * (tenSize * 1.15) - tenSize * 0.25)
          : (yBase + tenSize * 0.25);
        var tx = baseTenX;
        var tParts = String(tItem).split(/(b|#)/);
        tParts.forEach(function (tp) {
          if (!tp) return;
          if (tp === "b") {
            drawTextFn("F3", tenSize * 1.05, tx, offsetY - 0.3, "b", "0 0 0");
            tx += tenSize * 0.50;
          } else if (tp === "#") {
            drawTextFn("F2", tenSize * 1.05, tx, offsetY - 0.2, "#", "0 0 0");
            tx += tenSize * 0.54;
          } else {
            drawTextFn("F1", tenSize, tx, offsetY, tp, "0 0 0");
            tx += tp.length * tenSize * 0.54;
          }
        });
        if (tx - baseTenX > maxTenW) maxTenW = tx - baseTenX;
      });
      curX = baseTenX + maxTenW;
    }

    if (st.altTag) {
      var altSize = mainSizePt * 0.54;
      drawTextFn("F1", altSize, curX + 1.5, yBase + 2, st.altTag, "0 0 0");
      curX += st.altTag.length * altSize * 0.56;
    }

    if (st.bass) {
      var slSize = mainSizePt * 0.74;
      drawTextFn("F1", slSize, curX + 1, yBase, "/", "0 0 0");
      curX += slSize * 0.44;
      drawAccidentalText(st.bass, mainSizePt * 0.85, yBase, "0 0 0");
    }

    return Math.max(10, curX - xStart);
  }

  function buildRealPdfBlob(songList, useCurrentTranspose) {
    var pageWidth = 595.28;
    var pageHeight = 841.89;
    var marginX = 36;
    var contentW = pageWidth - marginX * 2;
    var meterW = 24;
    var gridX = marginX + meterW;
    var gridW = contentW - meterW;
    var pageStreams = [];
    var schoolFooter = "Made with Chord Chart · Girona Jazz Piano School®";

    songList.forEach(function (songObj) {
      var copy = cloneObj(songObj);
      ensureBarSlots(copy);
      var bCount = getBeatsPerBar(copy);
      var cols = parseInt(copy.barsPerRow, 10) || 4;
      var systems = buildSystemsFromBars(copy.bars, cols);
      var semOffset = (useCurrentTranspose && copy.id === currentSong.id) ? transposeSemi : 0;
      var semTxt = semOffset === 0 ? "" : (" (" + (semOffset > 0 ? "+" : "") + semOffset + " st)");
      var titleStr = (copy.title || L("Sense títol", "Sin título")) + semTxt;
      var feelStr = copy.feel ? ("(" + copy.feel + ")") : "";
      var compStr = copy.composer || "";
      var tsParts = (copy.timeSig || "4/4").split("/");
      var tsTop = tsParts[0] || "4";
      var tsBot = tsParts[1] || "4";

      var ops = [];
      function addOp(line) { ops.push(line); }
      function drawText(fontKey, sizePt, x, y, text, rgb) {
        if (!text) return;
        var col = rgb || "0 0 0";
        addOp("BT " + col + " rg /" + fontKey + " " + sizePt.toFixed(2) + " Tf " + x.toFixed(2) + " " + y.toFixed(2) + " Td (");
        ops.push({ rawBytes: toPdfWinAnsiBytes(text) });
        addOp(") Tj ET\n");
      }

      addOp("1 1 1 rg 0 0 " + pageWidth.toFixed(2) + " " + pageHeight.toFixed(2) + " re f\n");

      var approxTitleW = titleStr.length * 10.5;
      var titleX = Math.max(marginX, (pageWidth - approxTitleW) / 2);
      drawText("F2", 21, titleX, pageHeight - 50, titleStr, "0 0 0");
      drawText("F3", 14.5, marginX, pageHeight - 69, feelStr, "0.12 0.12 0.12");
      var approxCompW = compStr.length * 7.2;
      drawText("F2", 14.5, Math.max(marginX + 140, pageWidth - marginX - approxCompW), pageHeight - 69, compStr, "0 0 0");

      addOp("0 0 0 RG 1.2 w " + marginX + " " + (pageHeight - 77) + " m " + (pageWidth - marginX) + " " + (pageHeight - 77) + " l S\n");

      var curYTop = pageHeight - 112;
      var rowHeight = 56;
      var rowGap = 28;
      var colW = gridW / cols;

      systems.forEach(function (sysBars, sysIdx) {
        var firstBar = sysBars[0] && sysBars[0].bar;
        if (firstBar && firstBar.sectionBreak) {
          curYTop -= 12;
          addOp("0.83 0.18 0.18 RG 1 w [4 3] 0 d " + gridX.toFixed(2) + " " + (curYTop + 16).toFixed(2) + " m " + (pageWidth - marginX) + " " + (curYTop + 16).toFixed(2) + " l S [] 0 d\n");
        }

        if (curYTop - rowHeight < 58) return;
        var yBottom = curYTop - rowHeight;

        if (sysIdx === 0) {
          drawText("F2", 15, marginX + 2, yBottom + rowHeight * 0.58, tsTop, "0.83 0.18 0.18");
          drawText("F2", 15, marginX + 2, yBottom + rowHeight * 0.24, tsBot, "0.83 0.18 0.18");
        }

        sysBars.forEach(function (entry, colIdx) {
          var bar = entry.bar;
          var xLeft = gridX + colIdx * colW;
          var xRight = xLeft + colW;
          var isLastInRow = (colIdx === sysBars.length - 1);

          if (bar.repeatStart) {
            addOp("0.83 0.18 0.18 RG 2.4 w " + (xLeft + 1.5).toFixed(2) + " " + yBottom.toFixed(2) + " m " + (xLeft + 1.5).toFixed(2) + " " + curYTop.toFixed(2) + " l S\n");
            addOp("0.83 0.18 0.18 RG 1.1 w " + (xLeft + 6).toFixed(2) + " " + yBottom.toFixed(2) + " m " + (xLeft + 6).toFixed(2) + " " + curYTop.toFixed(2) + " l S\n");
            appendPdfCircle(ops, xLeft + 11.5, yBottom + rowHeight * 0.62, 1.5, 1.5);
            appendPdfCircle(ops, xLeft + 11.5, yBottom + rowHeight * 0.38, 1.5, 1.5);
          } else if (bar.doubleBarStart) {
            addOp("0.83 0.18 0.18 RG 1.4 w " + xLeft.toFixed(2) + " " + yBottom.toFixed(2) + " m " + xLeft.toFixed(2) + " " + curYTop.toFixed(2) + " l S\n");
            addOp("0.83 0.18 0.18 RG 2.0 w " + (xLeft + 4.5).toFixed(2) + " " + yBottom.toFixed(2) + " m " + (xLeft + 4.5).toFixed(2) + " " + curYTop.toFixed(2) + " l S\n");
          } else {
            addOp("0 0 0 RG 1.3 w " + xLeft.toFixed(2) + " " + yBottom.toFixed(2) + " m " + xLeft.toFixed(2) + " " + curYTop.toFixed(2) + " l S\n");
          }

          if (bar.repeatEnd) {
            addOp("0.83 0.18 0.18 RG 1.1 w " + (xRight - 6).toFixed(2) + " " + yBottom.toFixed(2) + " m " + (xRight - 6).toFixed(2) + " " + curYTop.toFixed(2) + " l S\n");
            addOp("0.83 0.18 0.18 RG 2.4 w " + (xRight - 1.5).toFixed(2) + " " + yBottom.toFixed(2) + " m " + (xRight - 1.5).toFixed(2) + " " + curYTop.toFixed(2) + " l S\n");
            appendPdfCircle(ops, xRight - 11.5, yBottom + rowHeight * 0.62, 1.5, 1.5);
            appendPdfCircle(ops, xRight - 11.5, yBottom + rowHeight * 0.38, 1.5, 1.5);
          } else if (bar.doubleBarEnd) {
            addOp("0.83 0.18 0.18 RG 1.4 w " + (xRight - 4.5).toFixed(2) + " " + yBottom.toFixed(2) + " m " + (xRight - 4.5).toFixed(2) + " " + curYTop.toFixed(2) + " l S\n");
            addOp("0.83 0.18 0.18 RG 2.0 w " + xRight.toFixed(2) + " " + yBottom.toFixed(2) + " m " + xRight.toFixed(2) + " " + curYTop.toFixed(2) + " l S\n");
          } else if (isLastInRow) {
            addOp("0 0 0 RG 1.3 w " + xRight.toFixed(2) + " " + yBottom.toFixed(2) + " m " + xRight.toFixed(2) + " " + curYTop.toFixed(2) + " l S\n");
          }

          if (bar.section) {
            var boxW = Math.max(17, bar.section.length * 7.2 + 8);
            addOp("0.83 0.18 0.18 rg " + xLeft.toFixed(2) + " " + (curYTop + 4).toFixed(2) + " " + boxW.toFixed(2) + " 14 re f\n");
            drawText("F2", 10.5, xLeft + 4, curYTop + 7.5, bar.section, "1 1 1");
          }

          if (bar.segno) {
            var sgx = xLeft + (bar.section ? 30 : 8);
            var sgy = curYTop + 10;
            appendPdfCircle(ops, sgx, sgy, 6.5, 1.3);
            addOp("0.83 0.18 0.18 RG 1.3 w " + (sgx - 4).toFixed(2) + " " + (sgy - 8).toFixed(2) + " m " + (sgx + 4).toFixed(2) + " " + (sgy + 8).toFixed(2) + " l S\n");
          }

          if (bar.ending) {
            var endX = xLeft + (bar.section ? 30 : 2);
            var endY = curYTop + 15;
            addOp("0.83 0.18 0.18 RG 1.4 w " + endX.toFixed(2) + " " + (curYTop + 2).toFixed(2) + " m " + endX.toFixed(2) + " " + endY.toFixed(2) + " l " + (xRight - 2).toFixed(2) + " " + endY.toFixed(2) + " l S\n");
            drawText("F2", 10.5, endX + 4, curYTop + 4.5, bar.ending, "0.83 0.18 0.18");
          }

          if (bar.topText) {
            var topRgb = (bar.topTextColor === "red") ? "0.83 0.14 0.14" : "0.1 0.1 0.1";
            var topX = (bar.topTextAlign === "right")
              ? Math.max(xLeft + 4, xRight - bar.topText.length * 6.2 - (bar.coda ? 20 : 4))
              : (bar.section ? (xLeft + 34) : (bar.segno ? (xLeft + 24) : (xLeft + 4)));
            drawText("F3", 12, topX, curYTop + 6.5, bar.topText, topRgb);
          }

          if (bar.coda) {
            var codX = xRight - 13;
            var codY = curYTop + 11;
            appendPdfCircle(ops, codX, codY, 7.5, 1.4);
            addOp("0.83 0.18 0.18 RG 1.3 w " + codX.toFixed(2) + " " + (codY - 9.5).toFixed(2) + " m " + codX.toFixed(2) + " " + (codY + 9.5).toFixed(2) + " l " + (codX - 9.5).toFixed(2) + " " + codY.toFixed(2) + " m " + (codX + 9.5).toFixed(2) + " " + codY.toFixed(2) + " l S\n");
          }

          var padLeft = bar.repeatStart ? 18 : 8;

          if (bar.isPercent) {
            var pcx = xLeft + colW * 0.5;
            var pcy = yBottom + rowHeight * 0.5;
            addOp("0 0 0 RG 1.4 w " + (pcx + 7).toFixed(2) + " " + (pcy + 8).toFixed(2) + " m " + (pcx - 7).toFixed(2) + " " + (pcy - 8).toFixed(2) + " l S\n");
            appendPdfCircle(ops, pcx - 6.5, pcy + 6.5, 2.4, 1.3);
            appendPdfCircle(ops, pcx + 6.5, pcy - 6.5, 2.4, 1.3);
          } else {
            var innerW = colW - padLeft - 6;
            var beatW = innerW / bCount;
            bar.chords.forEach(function (rawChord, sIdx) {
              var tCh = rawChord ? transposeChordString(rawChord, semOffset) : "";
              if (!tCh) return;
              var cx = xLeft + padLeft + sIdx * beatW;
              drawStructuredChordInPdf(ops, drawText, tCh, cx, yBottom + rowHeight * 0.36, 17.5);
            });
          }

          if (bar.repeatTimes && bar.repeatTimes > 0) {
            drawText("F2", 10.5, xLeft + 5, yBottom - 11, bar.repeatTimes + "x", "0.83 0.18 0.18");
          }

          if (bar.note) {
            drawText("F3", 11, Math.max(xLeft + 4, xRight - bar.note.length * 5.8 - 4), yBottom - 11, bar.note, "0.2 0.2 0.2");
          }
        });

        curYTop -= (rowHeight + rowGap);
      });

      var footerW = schoolFooter.length * 4.5;
      var footerX = Math.max(marginX, (pageWidth - footerW) / 2);
      drawText("F3", 9, footerX, 26, schoolFooter, "0.35 0.35 0.35");

      var streamBytes = [];
      ops.forEach(function (item) {
        if (typeof item === "string") pushAscii(streamBytes, item);
        else if (item && item.rawBytes) {
          for (var j = 0; j < item.rawBytes.length; j++) streamBytes.push(item.rawBytes[j]);
        }
      });
      pageStreams.push(streamBytes);
    });

    var pdfBytes = [];
    var offsets = [0];
    function addObj(num, headerStr, streamArr) {
      offsets[num] = pdfBytes.length;
      pushAscii(pdfBytes, num + " 0 obj\n" + headerStr + "\n");
      if (streamArr) {
        pushAscii(pdfBytes, "stream\n");
        for (var i = 0; i < streamArr.length; i++) pdfBytes.push(streamArr[i]);
        pushAscii(pdfBytes, "\nendstream\n");
      }
      pushAscii(pdfBytes, "endobj\n");
    }

    pushAscii(pdfBytes, "%PDF-1.4\n");
    var pageObjNums = [];
    var nextObj = 6;
    pageStreams.forEach(function () {
      pageObjNums.push(nextObj);
      nextObj += 2;
    });

    addObj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    addObj(2, "<< /Type /Pages /Kids [" + pageObjNums.map(function (n) { return n + " 0 R"; }).join(" ") + "] /Count " + pageObjNums.length + " >>");
    addObj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    addObj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    addObj(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>");

    pageStreams.forEach(function (sBytes, idx) {
      var pObj = pageObjNums[idx];
      var cObj = pObj + 1;
      addObj(pObj, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pageWidth.toFixed(2) + " " + pageHeight.toFixed(2) + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents " + cObj + " 0 R >>");
      addObj(cObj, "<< /Length " + sBytes.length + " >>", sBytes);
    });

    var xrefPos = pdfBytes.length;
    pushAscii(pdfBytes, "xref\n0 " + nextObj + "\n");
    pushAscii(pdfBytes, "0000000000 65535 f \n");
    for (var o = 1; o < nextObj; o++) {
      var offStr = String(offsets[o] || 0);
      while (offStr.length < 10) offStr = "0" + offStr;
      pushAscii(pdfBytes, offStr + " 00000 n \n");
    }
    pushAscii(pdfBytes, "trailer\n<< /Size " + nextObj + " /Root 1 0 R >>\nstartxref\n" + xrefPos + "\n%%EOF");

    return new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
  }

  function triggerFullPagePdfExport(songList, useCurrentTranspose) {
    if (!songList || !songList.length) return;
    var baseTitle = songList.length === 1
      ? (songList[0].title || "chord-chart")
      : (getFolderNameById(selectedFolderFilter === "ALL" ? "" : selectedFolderFilter) || "chord-charts");
    var safeFileName = baseTitle.toLowerCase().replace(/[^a-z0-9\-_]+/gi, "-").replace(/^-+|-+$/g, "") || "chord-chart";
    safeFileName += ".pdf";
    var pdfBlob = buildRealPdfBlob(songList, useCurrentTranspose);
    var url = URL.createObjectURL(pdfBlob);
    var a = document.createElement("a");
    a.href = url;
    a.download = safeFileName;
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a && a.parentNode) a.parentNode.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    }, 250);
  }

  function renderHeaderOnly() {
    var semTxt = transposeSemi === 0 ? "" : (" (" + (transposeSemi > 0 ? "+" : "") + transposeSemi + " st)");
    sheetTitleEl.textContent = (currentSong.title || L("Sense títol", "Sin título")) + semTxt;
    sheetFeelEl.textContent = currentSong.feel ? ("(" + currentSong.feel + ")") : "";
    sheetCompEl.textContent = currentSong.composer || "";
    transBadge.textContent = (transposeSemi > 0 ? "+" : "") + transposeSemi + " st";
    transBadge.classList.toggle("on", transposeSemi !== 0);
  }

  function getFolderNameById(fid) {
    if (!fid) return L("Sense carpeta", "Sin carpeta");
    for (var i = 0; i < folders.length; i++) {
      if (folders[i].id === fid) return folders[i].name;
    }
    return L("Sense carpeta", "Sin carpeta");
  }

  function getFilteredSongs() {
    return songs.filter(function (s) {
      if (selectedFolderFilter === "UNFILED") {
        if (s.folderId) return false;
      } else if (selectedFolderFilter !== "ALL") {
        if (s.folderId !== selectedFolderFilter) return false;
      }
      if (searchQuery) {
        var hay = ((s.title || "") + " " + (s.composer || "") + " " + (s.feel || "")).toLowerCase();
        if (hay.indexOf(searchQuery) === -1) return false;
      }
      return true;
    });
  }

  function syncFolderSelectors() {
    selAssignFolder.innerHTML = "";
    var optNone = mk("option", null, "📂 " + L("Sense carpeta", "Sin carpeta"), selAssignFolder);
    optNone.value = "";
    folders.forEach(function (f) {
      var opt = mk("option", null, "📁 " + f.name, selAssignFolder);
      opt.value = f.id;
    });
    selAssignFolder.value = currentSong.folderId || "";
  }

  function selectSongById(songId) {
    var chosen = null;
    for (var i = 0; i < songs.length; i++) {
      if (songs[i].id === songId) { chosen = songs[i]; break; }
    }
    if (!chosen) return;
    currentSongId = chosen.id;
    currentSong = cloneObj(chosen);
    transposeSemi = 0;
    selectedBarIdx = 0;
    selectedSlotIdx = 0;
    renderAll();
  }

  function deleteSongById(songId) {
    if (songs.length <= 1) {
      alert(L("Ha de quedar com a mínim una cançó a la biblioteca.", "Debe quedar al menos una canción en la biblioteca."));
      return;
    }
    if (!confirm(L("Vols eliminar aquesta cançó?", "¿Quieres eliminar esta canción?"))) return;
    songs = songs.filter(function (s) { return s.id !== songId; });
    saveSongsToStorage(songs);
    if (currentSong.id === songId) {
      selectSongById(songs[0].id);
    } else {
      renderLibrary();
    }
  }

  function renderLibrary() {
    syncFolderSelectors();
    sbFoldersHost.innerHTML = "";

    function makeFolderItem(id, icon, label, count, customFolderObj) {
      var row = mk("div", "gjc-folder-row" + (selectedFolderFilter === id ? " active" : ""), null, sbFoldersHost);
      mk("span", "gjc-folder-name", icon + " " + label + " (" + count + ")", row);
      row.onclick = function () {
        selectedFolderFilter = id;
        renderLibrary();
        renderAll();
      };

      if (customFolderObj) {
        var acts = mk("div", "gjc-folder-actions", null, row);
        var btnRen = mk("button", "gjc-mini-btn", "✎", acts);
        btnRen.type = "button";
        btnRen.onclick = function (e) {
          e.stopPropagation();
          var nextName = prompt(L("Nou nom de la carpeta:", "Nuevo nombre de la carpeta:"), customFolderObj.name);
          if (nextName && nextName.trim()) {
            customFolderObj.name = nextName.trim();
            saveFoldersToStorage(folders);
            renderLibrary();
          }
        };

        var btnDelF = mk("button", "gjc-mini-btn", "✕", acts);
        btnDelF.type = "button";
        btnDelF.onclick = function (e) {
          e.stopPropagation();
          if (!confirm(L("Eliminar la carpeta? Les cançons passaran a 'Sense carpeta'.", "¿Eliminar la carpeta? Las canciones pasarán a 'Sin carpeta'."))) return;
          songs.forEach(function (s) {
            if (s.folderId === customFolderObj.id) s.folderId = "";
          });
          if (currentSong.folderId === customFolderObj.id) currentSong.folderId = "";
          folders = folders.filter(function (f) { return f.id !== customFolderObj.id; });
          if (selectedFolderFilter === customFolderObj.id) selectedFolderFilter = "ALL";
          saveFoldersToStorage(folders);
          saveSongsToStorage(songs);
          renderLibrary();
        };
      }
    }

    var unfiledCount = songs.filter(function (s) { return !s.folderId; }).length;
    makeFolderItem("ALL", "📚", L("Totes les cançons", "Todas las canciones"), songs.length, null);
    makeFolderItem("UNFILED", "📂", L("Sense carpeta", "Sin carpeta"), unfiledCount, null);

    folders.forEach(function (f) {
      var cnt = songs.filter(function (s) { return s.folderId === f.id; }).length;
      makeFolderItem(f.id, "📁", f.name, cnt, f);
    });

    var filtered = getFilteredSongs();
    sbSongCountEl.textContent = filtered.length + " " + L(filtered.length === 1 ? "cançó" : "cançons", filtered.length === 1 ? "canción" : "canciones");
    btnExportFolderPdf.disabled = filtered.length === 0 || isEditMode;
    btnExportFolderPdf.style.opacity = (filtered.length === 0 || isEditMode) ? "0.45" : "1";

    sbSongsHost.innerHTML = "";
    if (!filtered.length) {
      var emptyMsg = mk("div", null, L("Cap cançó en aquesta carpeta.", "Ninguna canción en esta carpeta."), sbSongsHost);
      emptyMsg.style.cssText = "font-size:11.5px;opacity:.65;padding:10px 4px;text-align:center;";
      return;
    }

    filtered.forEach(function (s) {
      var isAct = s.id === currentSong.id;
      var item = mk("div", "gjc-song-item" + (isAct ? " active" : ""), null, sbSongsHost);
      item.onclick = function () {
        if (isEditMode && currentSong.id !== s.id) {
          persistCurrentSong(true);
        }
        selectSongById(s.id);
      };

      var r1 = mk("div", "gjc-song-row1", null, item);
      mk("span", "gjc-song-name", s.title || L("Sense títol", "Sin título"), r1);

      var itemActs = mk("div", null, null, r1);
      itemActs.style.cssText = "display:flex;align-items:center;gap:2px;flex:0 0 auto;";

      var btnDelS = mk("button", "gjc-mini-btn", "🗑", itemActs);
      btnDelS.type = "button";
      btnDelS.onclick = function (e) {
        e.stopPropagation();
        deleteSongById(s.id);
      };

      var r2 = mk("div", "gjc-song-meta", null, item);
      mk("span", null, (s.composer || s.feel || "4/4"), r2);
      mk("span", "gjc-song-folder-tag", getFolderNameById(s.folderId), r2);
    });
  }

  function renderAll() {
    renderHeaderOnly();

    var modalOpen = modal.classList.contains("on");
    syncHostEditModeSuppression(modalOpen || isEditMode || paperOnlyMode);

    var showEditBar = isEditMode && !paperOnlyMode;
    consoleEl.classList.toggle("editing", showEditBar);
    consoleEl.classList.toggle("paper-only", !!(modalOpen && paperOnlyMode));
    btnExitPaper.style.display = (modalOpen && paperOnlyMode) ? "inline-flex" : "none";

    modeBadgeEl.textContent = isEditMode ? L("MODE EDICIÓ", "MODO EDICIÓN") : L("VISUALITZACIÓ", "VISUALIZACIÓN");
    modeBadgeEl.classList.toggle("edit", isEditMode);

    btnToggleEdit.classList.toggle("on", isEditMode);
    btnToggleEdit.textContent = isEditMode ? ("✓ " + L("Fet", "Listo")) : ("✏️ " + L("Edita", "Editar"));
    btnPaperScreen.classList.toggle("on", !!paperOnlyMode);

    btnQuickAddBar.style.display = showEditBar ? "inline-flex" : "none";
    btnQuickDelBar.style.display = showEditBar ? "inline-flex" : "none";

    btnToggleMeta.style.display = showEditBar ? "inline-flex" : "none";
    btnToggleMeta.classList.toggle("on", showEditBar && metaPanelOpen);
    metaDrawer.classList.toggle("open", showEditBar && metaPanelOpen);

    btnPdfTop.style.display = isEditMode ? "none" : "inline-flex";
    btnExportFolderPdf.style.display = isEditMode ? "none" : "inline-flex";
    btnExportJson.style.display = isEditMode ? "none" : "inline-flex";
    btnImportJson.style.display = isEditMode ? "none" : "inline-flex";

    var showMobileZoom = showEditBar && isSmartphoneViewport();
    zoomWrap.style.display = showMobileZoom ? "inline-flex" : "none";
    var effectiveZoom = showMobileZoom ? mobileEditZoom : 1;
    sheetEl.style.setProperty("--chord-zoom", String(effectiveZoom));
    zoomBadge.textContent = Math.round(effectiveZoom * 100) + "%";
    zoomBadge.classList.toggle("on", showMobileZoom && effectiveZoom !== 1);

    bodyEl.classList.toggle("editing-pad", showEditBar);

    dockEl.classList.toggle("no-sidebar", !sidebarOpen);
    syncDockToVisualViewport();

    sheetEl.classList.toggle("view-only", !showEditBar);
    sheetEl.classList.toggle("fit-view", !showEditBar);

    sidebarEl.classList.toggle("hidden", !sidebarOpen || paperOnlyMode);
    btnToggleLib.classList.toggle("on", sidebarOpen);

    if (showEditBar) {
      var actBar = getActiveBar();
      ensureBarSlots(currentSong);
      btnNarrowPair.classList.toggle("on", isSlotOrPairNarrow(actBar, selectedSlotIdx));

      var isRedTop = actBar.topTextColor === "red";
      btnTopTextColor.classList.toggle("on", isRedTop);
      btnTopTextColor.textContent = (isRedTop ? "🔴 " : "⚪ ") + (isRedTop ? L("Vermell", "Rojo") : L("Blanc", "Blanco"));

      var isRightTop = actBar.topTextAlign === "right";
      btnTopTextAlign.classList.toggle("on", isRightTop);
      btnTopTextAlign.textContent = (isRightTop ? "➡ " : "⬅ ") + (isRightTop ? L("Final", "Final") : L("Inici", "Inicio"));

      inpTitle.value = currentSong.title || "";
      inpFeel.value = currentSong.feel || "";
      inpComposer.value = currentSong.composer || "";
      selTimeSig.value = currentSong.timeSig || "4/4";
      selCols.value = String(currentSong.barsPerRow || 4);
      selAssignFolder.value = currentSong.folderId || "";

      if (document.activeElement !== topTextInp) {
        topTextInp.value = actBar.topText || "";
      }

      var curDisp = getActiveChordRaw();
      var dispTrans = (curDisp && curDisp !== "%") ? transposeChordString(curDisp, transposeSemi) : curDisp;
      var dispCap = capitalizeChordRoots(dispTrans || "");
      if (document.activeElement !== chordInp) {
        chordInp.value = dispCap;
      }

      if (dispCap) {
        renderChordFormattedInto(livePrevEl, dispCap);
      } else {
        livePrevEl.innerHTML = "<span style='opacity:.35;font-size:12px;'>—</span>";
      }

      btnModeChord.classList.toggle("on", keypadMode === "chord");
      btnModeSymbol.classList.toggle("on", keypadMode === "symbol");
      paintKeypad();
      syncDockToVisualViewport();
    }

    renderSystemsInto(systemsHost, currentSong, showEditBar, transposeSemi);
    renderLibrary();

    if (showEditBar) {
      requestAnimationFrame(function () {
        scrollSelectedBarAboveDock();
      });
    }
  }

  btnToggleLib.onclick = function () {
    sidebarOpen = !sidebarOpen;
    renderAll();
  };

  btnToggleEdit.onclick = function () {
    if (paperOnlyMode) paperOnlyMode = false;
    if (isEditMode) {
      persistCurrentSong(true);
      isEditMode = false;
      metaPanelOpen = false;
    } else {
      isEditMode = true;
      metaPanelOpen = false;
    }
    renderAll();
  };

  btnPaperScreen.onclick = function () {
    if (paperOnlyMode) exitPaperFullscreen();
    else enterPaperFullscreen();
  };

  btnExportJson.onclick = exportLibraryJson;
  btnImportJson.onclick = function () { jsonFileInput.click(); };

  btnNewFolder.onclick = function () {
    var name = prompt(L("Nom de la nova carpeta:", "Nombre de la nueva carpeta:"));
    if (!name || !name.trim()) return;
    var nf = { id: "folder-" + Date.now(), name: name.trim() };
    folders.push(nf);
    saveFoldersToStorage(folders);
    selectedFolderFilter = nf.id;
    renderLibrary();
  };

  btnNewSong.onclick = function () {
    if (isEditMode) persistCurrentSong(true);
    var id = "chart-" + Date.now();
    var targetFolder = (selectedFolderFilter !== "ALL" && selectedFolderFilter !== "UNFILED") ? selectedFolderFilter : "";
    currentSongId = id;
    currentSong = {
      id: id,
      folderId: targetFolder,
      title: L("Nova cançó", "Nueva canción"),
      feel: "Medium Swing",
      composer: "",
      timeSig: "4/4",
      barsPerRow: 4,
      bars: [
        makeEmptyBar(4), makeEmptyBar(4), makeEmptyBar(4), makeEmptyBar(4),
        makeEmptyBar(4), makeEmptyBar(4), makeEmptyBar(4), makeEmptyBar(4)
      ]
    };
    currentSong.bars[0].section = "A";
    currentSong.bars[3].lineBreak = true;
    transposeSemi = 0;
    selectedBarIdx = 0;
    selectedSlotIdx = 0;
    isEditMode = true;
    metaPanelOpen = false;
    persistCurrentSong(true);
    renderAll();
  };

  btnSaveSong.onclick = function () {
    persistCurrentSong(false);
  };

  btnQuickAddBar.onclick = addBarAfterSelected;
  btnQuickDelBar.onclick = deleteSelectedBar;
  btnAddBar.onclick = addBarAfterSelected;
  btnDelBar.onclick = deleteSelectedBar;
  btnPrev.onclick = function () { moveSlot(-1); };
  btnNextSlot.onclick = function () { moveSlot(1); };
  btnClearChord.onclick = function () {
    var bar = getActiveBar();
    bar.isPercent = false;
    setActiveChordFromInput("");
  };

  btnModeChord.onclick = function () { keypadMode = "chord"; paintKeypad(); };
  btnModeSymbol.onclick = function () { keypadMode = "symbol"; paintKeypad(); };

  btnPdfTop.onclick = function () {
    if (isEditMode) return;
    triggerFullPagePdfExport([currentSong], true);
  };

  btnExportFolderPdf.onclick = function () {
    if (isEditMode) return;
    var listToExport = getFilteredSongs();
    if (!listToExport.length) return;
    triggerFullPagePdfExport(listToExport, true);
  };

  window.addEventListener("resize", function () {
    if (modal.classList.contains("on")) renderAll();
  });

  function openChordChart() {
    __savedTheme = currentThemeVal();
    isEditMode = false;
    metaPanelOpen = false;
    paperOnlyMode = false;
    mobileEditZoom = 1;
    if (window.innerWidth <= 1180) {
      sidebarOpen = false;
    }
    syncChartLang();
    modal.classList.add("on");
    syncHostEditModeSuppression(true);
    renderAll();
  }

  function closeChordChart() {
    if (isEditMode) {
      var confirmed = confirm(L(
        "Esteu en mode edició. Si sortiu sense desar, es perdran els canvis de l'edició. Voleu sortir igualment?",
        "Estás en modo edición. Si sales sin guardar, se perderán los cambios de la edición. ¿Quieres salir igualmente?"
      ));
      if (!confirmed) return;
      isEditMode = false;
      metaPanelOpen = false;
    }
    paperOnlyMode = false;
    releaseScreenWakeLock();
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
    } catch (e) {}
    closeHelp();
    if (__savedTheme) {
      applyChartTheme(__savedTheme);
      __savedTheme = null;
    }
    modal.classList.remove("on");
    syncHostEditModeSuppression(false);
    dockEl.style.display = "none";
    btnExitPaper.style.display = "none";
  }

  btnClose.onclick = closeChordChart;

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && paperOnlyMode) {
      e.preventDefault();
      exitPaperFullscreen();
      return;
    }
    if (e.key === "Escape" && helpBackdrop.classList.contains("on")) {
      closeHelp();
      return;
    }
    if (!modal.classList.contains("on") || !isEditMode || paperOnlyMode || helpBackdrop.classList.contains("on")) {
      return;
    }
    var activeEl = document.activeElement;
    var isTypingField = activeEl && (
      activeEl.tagName === "INPUT" ||
      activeEl.tagName === "TEXTAREA" ||
      activeEl.tagName === "SELECT" ||
      activeEl.isContentEditable
    );
    if (isTypingField) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    var cols = parseInt(currentSong.barsPerRow, 10) || 4;

    if (e.key === "ArrowLeft") {
      e.preventDefault();
      moveSlot(-1);
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      moveSlot(1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      moveBar(-cols, false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveBar(cols, false);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      moveSlot(e.shiftKey ? -1 : 1);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      moveBar(1, true);
      return;
    }
    if (e.key === "Backspace") {
      e.preventDefault();
      var bar = getActiveBar();
      if (bar.isPercent) {
        bar.isPercent = false;
        renderAll();
      } else {
        var cur = getActiveChordRaw();
        setActiveChordFromInput(cur.slice(0, -1));
      }
      return;
    }

    if (e.key && e.key.length === 1) {
      var ch = e.key;
      if (/^[a-g]$/i.test(ch)) {
        e.preventDefault();
        setActiveChordFromInput(getActiveChordRaw() + ch.toUpperCase());
      } else if (/^[A-G0-9#b\-/Δøo%]$/.test(ch)) {
        e.preventDefault();
        if (ch === "-" || ch === "m") {
          setActiveChordFromInput(placeMinorSymbolInInput(getActiveChordRaw(), ch));
        } else {
          setActiveChordFromInput(getActiveChordRaw() + ch);
        }
      }
    }
  });

  if (Array.isArray(window.APPS) && !window.APPS.some(function (x) { return x.kind === "chordchart"; })) {
    window.APPS.push({
      e: "logo",
      kind: "chordchart",
      n: { ca: "CHORD CHART", es: "CHORD CHART" },
      d: {
        ca: "Editor i visualitzador d'acords estil lead sheet en xifrat americà amb carpetes, seccions, transposició i exportació a PDF.",
        es: "Editor y visualizador de acordes estilo lead sheet en cifrado americano con carpetas, secciones, transposición y exportación a PDF."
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
        if (kind === "chordchart") {
          btn.disabled = false;
          btn.style.opacity = "1";
          btn.textContent = (typeof window.t === "function" && window.t().appsOpen) || L("Obre", "Abrir");
          btn.onclick = function (e) {
            if (e) e.preventDefault();
            openChordChart();
          };
        }
      });
    };
  }

  syncChartLang();
  renderAll();
  try { if (typeof window.render === "function") window.render(); } catch (e) {}
})();