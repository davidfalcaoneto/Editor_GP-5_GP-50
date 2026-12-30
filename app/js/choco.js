"use strict";
/*
 * choco.js — tela "Foot controller": configura o M-Vave Chocolate Plus pelo USB e
 * explica como liga-lo direto na GP-5/GP-50 por Bluetooth.
 *
 * `saved` e o que esta no aparelho e `draft` o que esta na tela; Gravar manda so a
 * diferenca (lib/chocolate.js). A configuracao encontrada na primeira conexao fica
 * guardada no navegador, para poder voltar a ela.
 */
(function (root) {
  const { Chocolate: Choco, Preset } = root;
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const pad2 = (n) => String(n).padStart(2, "0");
  const LETTERS = ["A", "B", "C", "D"], CHAIN = [0, 1, 2, 9, 3, 4, 5, 6, 7, 8];
  const ORIGINAL_KEY = "chocolateOriginal";
  const same = (a, z) => a.length === z.length && a.every((v, i) => v === z[i]);

  let host = null; // {toast, fail, progress, names(), device()}
  let saved = null, draft = null, firmware = "", busy = false, group = 0, sw = 0, pressTimer = null;
  const dirty = () => !!draft && !same(draft, saved);

  // ---------- textos ----------
  const presetName = (slot) => { const n = (host.names() || []).find((x) => x.slot === slot); return n ? n.name : ""; };
  function label(a) {
    if (!a) return "";
    switch (a.type) {
      case "preset": { const n = presetName(a.slot); return n ? `${pad2(a.slot)} ${n}` : `Preset ${pad2(a.slot)}`; }
      case "toggle": return `${Preset.BLOCKS[a.block]} liga/desliga`;
      case "block": return `${a.on ? "Liga" : "Desliga"} ${Preset.BLOCKS[a.block]}`;
      case "boost": return `Volume ${a.a} ⇄ ${a.b}`;
      case "volume": return `Volume ${a.value}`;
      case "bpm": return `BPM ${a.value}`;
      default: return "Outra função";
    }
  }
  const DEFAULTS = {
    preset: { type: "preset", slot: 0 }, toggle: { type: "toggle", block: 2, first: true }, block: { type: "block", block: 2, on: true },
    boost: { type: "boost", a: 70, b: 50 }, volume: { type: "volume", value: 50 }, bpm: { type: "bpm", value: 120 },
  };
  const TYPES = { "": "Nada", preset: "Ir para um preset", toggle: "Ligar/desligar um bloco", boost: "Alternar dois volumes", block: "Só ligar ou só desligar um bloco", volume: "Volume fixo", bpm: "BPM fixo" };
  const HOLD_TYPES = ["", "preset", "block", "volume", "bpm"];

  // ---------- desenho ----------
  function render() {
    if (!host) return;
    const on = !!draft;
    $("#chConnect").hidden = on; $("#chConnect").disabled = busy;
    $("#chWork").hidden = !on; $("#chIntro").hidden = on;
    $("#chStatus").textContent = on ? `conectado pelo USB · firmware ${firmware}` : "desconectado";
    $("#chWrite").hidden = $("#chRevert").hidden = !on;
    // sem alteracoes ainda pode ser preciso gravar: o foot pode estar em outro modo
    $("#chWrite").disabled = busy || !on || !(dirty() || !Choco.isAdvanced(saved));
    $("#chRevert").disabled = busy || !dirty();
    $("#chDirty").hidden = !dirty();
    renderBt();
    if (!on) return;
    $("#chMode").hidden = Choco.isAdvanced(saved);
    const cc = Choco.countCc(draft);
    $("#chCc").hidden = !(cc.known + cc.other);
    $("#chConvert").hidden = !cc.known;
    $("#chCcText").textContent = `${cc.known + cc.other} botão(ões) dos grupos em uso mandam comandos MIDI comuns (CC ou PC), que funcionam por cabo, mas não por Bluetooth.`
      + (cc.other ? ` ${cc.other} deles têm uma função que este editor não sabe converter: escolha outra se for usar Bluetooth.` : "");
    const count = Choco.readGroupCount(draft);
    if (group >= count) group = 0;
    $("#chCount").value = count;
    $("#chGroups").innerHTML = Array.from({ length: count }, (_, g) => `<button type="button" data-g="${g}" class="${g === group ? "active" : ""}">Grupo ${g + 1}</button>`).join("");
    $("#chPedal").innerHTML = LETTERS.map((l, s) => {
      const c = Choco.readSwitch(draft, group, s);
      return `<button type="button" class="ch-sw${s === sw ? " sel" : ""}" data-s="${s}"><i></i><b>${l}</b>
        <span>${esc(label(c.tap) || (c.hold ? "" : "vazio"))}</span>${c.hold ? `<small>segurar: ${esc(label(c.hold))}</small>` : ""}</button>`;
    }).join("");
    renderSwitch();
    const orig = loadOriginal();
    $("#chOriginal").disabled = busy || !orig || same(orig, draft);
  }

  const blockOptions = (sel) => CHAIN.map((k) => `<option value="${k}"${k === sel ? " selected" : ""}>${Preset.BLOCKS[k]}</option>`).join("");
  function fields(a, which) {
    const f = (name, html) => `<label class="field"><span>${name}</span>${html}</label>`;
    const num = (k, v) => `<input type="number" min="0" max="100" value="${v}" data-w="${which}" data-k="${k}">`;
    if (!a) return "";
    if (a.type === "preset") {
      const names = host.names();
      return f("Preset", `<select data-w="${which}" data-k="slot">${Array.from({ length: 100 }, (_, i) => `<option value="${i}"${i === a.slot ? " selected" : ""}>${pad2(i)}  ${esc(presetName(i))}</option>`).join("")}</select>`)
        + (names ? "" : `<p class="muted small">Conecte a pedaleira no topo para ver os nomes dos presets aqui.</p>`);
    }
    if (a.type === "toggle") return f("Bloco", `<select data-w="${which}" data-k="block">${blockOptions(a.block)}</select>`)
      + f("Primeira pisada", `<select data-w="${which}" data-k="first"><option value="1"${a.first ? " selected" : ""}>liga</option><option value="0"${a.first ? "" : " selected"}>desliga</option></select>`)
      + `<p class="muted small">O foot não sabe se o bloco está ligado: ele alterna entre ligar e desligar. Se o preset já começa com o bloco ligado, escolha "desliga" na primeira pisada.</p>`;
    if (a.type === "block") return f("Bloco", `<select data-w="${which}" data-k="block">${blockOptions(a.block)}</select>`)
      + f("Ação", `<select data-w="${which}" data-k="on"><option value="1"${a.on ? " selected" : ""}>ligar</option><option value="0"${a.on ? "" : " selected"}>desligar</option></select>`);
    if (a.type === "boost") return f("Primeira pisada", num("a", a.a)) + f("Segunda pisada", num("b", a.b))
      + `<p class="muted small">Muda o volume do preset, por exemplo para um solo. Nada fica salvo na pedaleira.</p>`;
    if (a.type === "volume") return f("Volume do preset", num("value", a.value));
    if (a.type === "bpm") return f("BPM do preset", `<input type="number" min="40" max="300" value="${a.value}" data-w="${which}" data-k="value">`);
    return "";
  }
  function renderSwitch() {
    const c = Choco.readSwitch(draft, group, sw), tap = c.tap, other = tap && tap.type === "other";
    const opts = (keys, cur) => keys.map((k) => `<option value="${k}"${k === cur ? " selected" : ""}>${TYPES[k]}</option>`).join("");
    const alternates = tap && (tap.type === "toggle" || tap.type === "boost");
    $("#chSwitch").innerHTML = `<header class="card-h"><h2>Grupo ${group + 1} · botão ${LETTERS[sw]}</h2></header>
      <label class="field"><span>Ao pisar</span><select data-w="tap" data-k="type">${other ? `<option value="other" selected>Outra função (feita em outro app)</option>` : ""}${opts(Object.keys(TYPES), tap ? tap.type : "")}</select></label>
      ${other ? `<p class="muted small">Este botão tem uma função que este editor não conhece. Ela fica como está até você escolher outra.</p>` : fields(tap, "tap")}
      ${other ? "" : alternates ? `<p class="muted small">Um botão que alterna não tem função ao segurar.</p>`
        : `<label class="field"><span>Ao segurar</span><select data-w="hold" data-k="type">${opts(HOLD_TYPES, c.hold ? c.hold.type : "")}</select></label>${fields(c.hold, "hold")}`}`;
  }

  // ---------- guia do Bluetooth ----------
  const BT_BUTTON = { gp50: "EXIT/BT", gp5: "PARA" };
  function renderBt() {
    const dev = host.device(), sel = $("#btModel");
    if (dev && !sel.dataset.touched) sel.value = dev.key;
    $("#btPedal").textContent = sel.value === "gp5" ? "GP-5" : "GP-50";
    $("#btButton").textContent = BT_BUTTON[sel.value];
    $("#btBusy").hidden = !(dev && dev.transport === "Bluetooth");
  }

  // ---------- edicao ----------
  function edit(e) {
    const { w, k } = e.target.dataset;
    if (!w || busy) return;
    const c = Choco.readSwitch(draft, group, sw), v = e.target.value;
    if (k === "type") {
      if (v === "other") return;
      c[w] = v ? { ...DEFAULTS[v] } : null;
      if (w === "tap" && (v === "toggle" || v === "boost")) c.hold = null;
    } else {
      const flag = k === "first" || k === "on";
      const n = Math.round(Number(v)) || 0, isBpm = c[w].type === "bpm";
      const min = isBpm ? 40 : 0, max = isBpm ? 300 : k === "slot" ? 99 : k === "block" ? 9 : 100;
      c[w] = { ...c[w], [k]: flag ? v === "1" : Math.min(max, Math.max(min, n)) };
    }
    draft = Choco.writeSwitch(draft, group, sw, c);
    render();
  }
  function fill() {
    const start = Math.round(Number($("#chStart").value)) || 0, count = Choco.readGroupCount(draft), total = count * Choco.SWITCHES;
    if (start < 0 || start + total > 100) return host.toast(`A partir do slot ${start} não cabem ${total} presets (o último é o 99).`, true);
    if (!root.confirm(`Trocar a função dos ${total} botões (${count} grupo(s)) pelos presets ${pad2(start)} a ${pad2(start + total - 1)}?`)) return;
    for (let i = 0; i < total; i++) draft = Choco.writeSwitch(draft, Math.floor(i / 4), i % 4, { tap: { type: "preset", slot: start + i }, hold: null });
    render();
  }

  // ---------- copias ----------
  const toB64 = (u8) => { let s = ""; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
  function loadOriginal() {
    try { const s = localStorage.getItem(ORIGINAL_KEY); const u = s && Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); return u && u.length === Choco.SIZE ? u : null; } catch (e) { return null; }
  }
  function keepOriginal(mem) { try { if (!loadOriginal()) localStorage.setItem(ORIGINAL_KEY, toB64(mem)); } catch (e) { console.warn("[chocolate] sem espaço para a cópia", e); } }
  function saveFile() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([saved])); a.download = "Chocolate Plus.fcp"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function openFile(file) {
    const u = new Uint8Array(await file.arrayBuffer());
    if (u.length !== Choco.SIZE) return host.toast("Este arquivo não é uma cópia do Chocolate Plus.", true);
    draft = u; render(); host.toast("Cópia aberta. Confira e clique em Gravar no foot.");
  }

  // ---------- aparelho ----------
  async function run(fn) {
    if (busy) return;
    busy = true; render();
    try { await fn(); } catch (e) { host.fail(e); }
    busy = false; host.progress(1, 1); render();
  }
  const connect = () => run(async () => {
    const info = await Choco.connect();
    try {
      const mem = await Choco.readAll((i, n) => host.progress(i, n, "Lendo o Chocolate Plus…"));
      saved = mem; draft = Uint8Array.from(mem); firmware = info.firmware; group = sw = 0;
      keepOriginal(mem);
    } catch (e) { Choco.disconnect(); throw e; }
  });
  const write = () => run(async () => {
    const target = Choco.writeGlobals(draft, Choco.readGroupCount(draft));
    try {
      saved = await Choco.writeAll(saved, target, (i, n) => host.progress(i, n, "Gravando no Chocolate Plus…"));
      draft = Uint8Array.from(saved);
      host.toast("Gravado no Chocolate Plus e conferido.");
    } catch (e) {
      // pode ter gravado uma parte: rele para a proxima gravacao partir do que esta la
      try { saved = await Choco.readAll(); } catch (e2) { drop(); }
      throw e;
    }
  });
  function drop() { saved = draft = null; Choco.disconnect(); }

  // Botao pisado com o foot no USB: mostra o que ele mandou.
  function onPress(msg) {
    if (msg[0] >= 0xf8) return; // relogio MIDI
    const a = Choco.fromSysex(msg), el = $("#chPress");
    el.textContent = a ? `Recebido: ${label(a)}` : `Recebido: ${msg.slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join(" ")}`;
    el.classList.add("hit"); clearTimeout(pressTimer); pressTimer = setTimeout(() => el.classList.remove("hit"), 700);
  }

  function init(h) {
    host = h;
    $("#chConnect").onclick = connect;
    $("#chWrite").onclick = write;
    $("#chRevert").onclick = () => { draft = Uint8Array.from(saved); render(); };
    $("#chGroups").onclick = (e) => { const b = e.target.closest("[data-g]"); if (b) { group = Number(b.dataset.g); render(); } };
    $("#chPedal").onclick = (e) => { const b = e.target.closest("[data-s]"); if (b) { sw = Number(b.dataset.s); render(); } };
    $("#chSwitch").onchange = edit;
    $("#chCount").onchange = (e) => { draft = Choco.writeGlobals(draft, Number(e.target.value)); render(); };
    $("#chFill").onclick = fill;
    $("#chConvert").onclick = () => { draft = Choco.convertCc(draft); render(); host.toast("Botões convertidos na tela. Confira e clique em Gravar no foot."); };
    $("#chSaveFile").onclick = saveFile;
    $("#chOpenFile").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) openFile(f).catch(host.fail); };
    $("#chOriginal").onclick = () => { draft = loadOriginal(); render(); host.toast("Configuração original aberta. Clique em Gravar no foot para voltar a ela."); };
    $("#btModel").onchange = (e) => { e.target.dataset.touched = "1"; renderBt(); };
    $("#btDisconnect").onclick = () => $("#btnDisconnect").click();
    Choco.onPress = onPress;
    Choco.onDisconnect = () => { const lost = dirty(); drop(); render(); host.toast("Chocolate Plus desconectado." + (lost ? " As alterações não gravadas foram perdidas." : ""), true); };
    if (!navigator.requestMIDIAccess) { $("#chConnect").disabled = true; $("#chNoMidi").hidden = false; }
    root.addEventListener("beforeunload", (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ""; } });
    render();
  }
  root.ChocoUI = { init, render };
})(window);
