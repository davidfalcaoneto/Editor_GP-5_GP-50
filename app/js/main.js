"use strict";
/* main.js — interface do editor. Estado em S; cada preset guarda os bytes atuais e os originais.
 *
 * Tres telas: Editor (um preset: cadeia de sinal, bloco, tempo e volume), Biblioteca
 * (lista de presets abertos + edicao em massa) e Pedaleira (backups, IRs/SnapTones,
 * nomes, log). Com a pedaleira conectada, o preset do Editor fica "ao vivo": o que
 * muda na tela vai para a memoria de trabalho dela na hora, e Salvar grava no slot.
 */
(async function () {
  const { PRST, Preset, Bulk, Device, Equivalents, ChocoUI } = window;
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const pad2 = (n) => String(n).padStart(2, "0");
  const same = (a, z) => a.length === z.length && a.every((v, i) => v === z[i]);
  const clamp = (v, a, z) => Math.min(z, Math.max(a, v));

  const loadJson = (f) => fetch(f).then((r) => r.json());
  const catalogs = {
    gp5: Preset.makeCatalog(await loadJson("data/fxid_ring_gp5.json")),
    gp50: Preset.makeCatalog(await loadJson("data/fxid_ring.json")),
  };
  const SUMMARY = [0, 1, 2, 9, 3, 4, 5, 6, 7, 8]; // colunas da tabela: todos os blocos, na ordem padrao da cadeia
  // [sigla, nome, cor] por bloco, na ordem de armazenamento (Preset.BLOCKS)
  const BLOCK_INFO = [
    ["NR", "Noise gate", "#94a3b8"], ["PRE", "Pré-efeitos", "#eab308"], ["DST", "Drive", "#f97316"],
    ["AMP", "Amplificador", "#ef4444"], ["CAB", "Gabinete", "#c08457"], ["EQ", "Equalizador", "#14b8a6"],
    ["MOD", "Modulação", "#a855f7"], ["DLY", "Delay", "#3b82f6"], ["RVB", "Reverb", "#06b6d4"], ["N→S", "NAM / SnapTone", "#ec4899"],
  ];
  const AMP = 3, CAB = 4, DLY = 7, NS = 9, DLY_TIME = 1;
  const KEY_BLOCKS = [0, 1, 2, 9, 3, 4, 5, 6, 7, 8]; // teclas 1..0, na ordem padrao da cadeia
  const BPM_RANGE = [40, 300];
  // Time do delay sincronizado com o BPM do preset: guarda a figura (0..10), nao ms
  // (visto nos presets de fabrica da GP-5: Time 8 = 1/8 pontuada no "Dot18").
  const DIVS = ["1/1", "1/2", "1/2 pont.", "1/2 tercina", "1/4", "1/4 pont.", "1/4 tercina", "1/8", "1/8 pont.", "1/8 tercina", "1/16"];
  const isSynced = (pr) => pr.unit === "ms" && pr.value < pr.min && pr.value >= 0 && pr.value <= DIVS.length - 1;

  const S = {
    presets: [], selected: new Set(), current: null, block: AMP, undo: [], plan: null, backups: [], stop: false, seq: 0,
    busy: false, devNames: null, banks: null, pedalSlot: null, pedalLog: [], taps: [], bpmShown: null,
  };
  const byId = (id) => S.presets.find((p) => p.id === id);
  const cur = () => byId(S.current);

  // ---------- avisos ----------
  let toastTimer;
  function toast(msg, err = false) {
    const t = $("#toast");
    t.textContent = msg; t.className = "toast" + (err ? " err" : ""); t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), err ? 9000 : 4000);
  }
  const fail = (e) => { console.error(e); toast(e.message || String(e), true); };
  function progress(i, total, text) {
    const el = $("#progress");
    el.hidden = i >= total;
    el.style.setProperty("--p", `${(100 * i) / Math.max(total, 1)}%`);
    $(".txt", el).textContent = text || `${i}/${total}`;
  }
  $("#btnStop").onclick = () => (S.stop = true);

  // ---------- presets abertos ----------
  function addPreset({ id, slot, bytes, fileName = null, source }) {
    const p = { id, slot, bytes, original: bytes, fileName, source, device: PRST.detect(bytes).key };
    const i = S.presets.findIndex((x) => x.id === id);
    if (i >= 0) S.presets[i] = p; else S.presets.push(p);
    return p;
  }
  const isDirty = (p) => !same(p.bytes, p.original);
  const devId = (key, slot) => `dev:${key}:${slot}`;
  const sortPresets = () => S.presets.sort((a, z) => (a.source === z.source ? (a.slot ?? 999) - (z.slot ?? 999) : a.source.localeCompare(z.source)));
  const slotName = (slot) => ((S.devNames || []).find((n) => n.slot === slot) || {}).name ?? `slot${slot}`;

  function setBytes(p, bytes, { undo = true } = {}) {
    if (same(bytes, p.bytes)) return;
    if (undo) pushUndo(new Map([[p.id, p.bytes]]));
    p.bytes = bytes;
  }
  function pushUndo(snapshot) { S.undo.push(snapshot); if (S.undo.length > 100) S.undo.shift(); }
  function undo() {
    const snap = S.undo.pop();
    if (!snap) return;
    for (const [id, bytes] of snap) { const p = byId(id); if (p) p.bytes = bytes; }
    S.plan = null; renderAll();
  }
  $("#btnUndo").onclick = $("#btnUndoLib").onclick = undo;

  // ---------- biblioteca ----------
  function visible() {
    const q = $("#filter").value.trim().toLowerCase();
    if (!q) return S.presets;
    return S.presets.filter((p) => {
      const d = Preset.decode(p.bytes, catalogs[p.device]);
      return [d.name, String(p.slot ?? ""), ...d.blocks.map((b) => b.model)].some((s) => s.toLowerCase().includes(q));
    });
  }

  const ctlText = (d) => (d.ctl.length > 1 ? d.ctl.map((m, i) => `${i + 1}: ${Preset.ctlLabel(m)}`).join(" · ") : Preset.ctlLabel(d.ctl[0]));

  function renderTable() {
    const vis = visible();
    const rows = vis.map((p) => {
      const d = Preset.decode(p.bytes, catalogs[p.device]);
      const cells = SUMMARY.map((k) => {
        const b = d.blocks[k];
        return `<td class="${b.active ? "" : "off"} ${b.entry ? "" : "unknown"}" title="${esc(b.entry ? b.entry.origin || "" : "modelo fora do catálogo")}">${esc(b.model)}</td>`;
      }).join("");
      const cls = [S.selected.has(p.id) && "sel", S.current === p.id && "current"].filter(Boolean).join(" ");
      return `<tr data-id="${esc(p.id)}" class="${cls}">
        <td><input type="checkbox" ${S.selected.has(p.id) ? "checked" : ""}></td>
        <td>${p.slot ?? "—"}</td><td class="name">${esc(d.name)}</td><td title="${esc(p.fileName ? `arquivo ${p.fileName}` : p.source === "pedaleira" ? "lido da pedaleira" : p.source)}">${d.deviceName}</td><td class="ctl" title="Blocos que o CTL liga/desliga">${esc(ctlText(d))}</td>${cells}
        <td class="${isDirty(p) ? "dirty" : ""}" title="${isDirty(p) ? "alterado, ainda não salvo" : ""}"></td></tr>`;
    });
    $("#presetTable tbody").innerHTML = rows.join("");
    $("#emptyHint").hidden = S.presets.length > 0;
    $("#selCount").textContent = S.selected.size ? `${S.selected.size} selecionado(s)` : "";
    $("#bulkCount").textContent = $("#selCountBar").textContent = S.selected.size;
    $("#btnSave").disabled = !S.selected.size;
    $("#btnWrite").disabled = !S.selected.size || !Device.isConnected() || S.busy;
    $("#libCount").textContent = S.presets.length || "";
    $("#chkAll").checked = vis.length > 0 && vis.every((p) => S.selected.has(p.id));
  }

  $("#presetTable tbody").addEventListener("click", (e) => {
    const tr = e.target.closest("tr"); if (!tr) return;
    const id = tr.dataset.id;
    if (e.target.matches("input[type=checkbox]")) {
      e.target.checked ? S.selected.add(id) : S.selected.delete(id);
    } else if (e.ctrlKey || e.metaKey) {
      S.selected.has(id) ? S.selected.delete(id) : S.selected.add(id);
    } else {
      S.current = id;
      showView("viewEditor");
    }
    S.plan = null; renderAll();
  });
  $("#filter").oninput = renderTable;
  $("#btnSelVisible").onclick = () => { visible().forEach((p) => S.selected.add(p.id)); S.plan = null; renderAll(); };
  $("#btnSelNone").onclick = () => { S.selected.clear(); S.plan = null; renderAll(); };
  $("#chkAll").onchange = (e) => { visible().forEach((p) => (e.target.checked ? S.selected.add(p.id) : S.selected.delete(p.id))); S.plan = null; renderAll(); };

  // ---------- abrir arquivos ----------
  const slotFromName = (n) => { const m = /^(\d{1,2})\s*-/.exec(n); return m ? Number(m[1]) : null; };
  async function addFiles(files) {
    let ok = 0; const bad = [];
    for (const f of files) {
      if (!f.name.toLowerCase().endsWith(".prst")) continue;
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        Preset.decode(bytes, catalogs[PRST.detect(bytes).key]);
        addPreset({ id: `arq:${S.seq++}:${f.name}`, slot: slotFromName(f.name), bytes, fileName: f.name, source: "arquivo" });
        ok++;
      } catch (e) { bad.push(`${f.name}: ${e.message}`); }
    }
    showView("viewLibrary");
    renderAll();
    toast(`${ok} preset(s) aberto(s)` + (bad.length ? `\nIgnorados:\n${bad.join("\n")}` : ""), bad.length > 0);
  }
  $("#inFiles").onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; };
  $("#btnFolder").onclick = async () => {
    if (!window.showDirectoryPicker) return $("#inFiles").click();
    try {
      const dir = await showDirectoryPicker();
      const files = [];
      for await (const h of dir.values()) if (h.kind === "file" && h.name.toLowerCase().endsWith(".prst")) files.push(await h.getFile());
      files.sort((a, z) => a.name.localeCompare(z.name, undefined, { numeric: true }));
      addFiles(files);
    } catch (e) { if (e.name !== "AbortError") fail(e); }
  };
  document.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
  document.addEventListener("drop", (e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); addFiles([...e.dataTransfer.files]); });

  // ---------- salvar arquivos ----------
  // Converte para outra pedaleira trocando os modelos que ela nao tem (equivalents.js).
  // Devolve {bytes, notes}: notes explica cada troca.
  const toDevice = (p, target) => Equivalents.toDevice(p.bytes, target || p.device, catalogs);
  const safeName = (s) => s.replace(/[\\/:*?"<>|]/g, "_");
  function fileNameFor(p) {
    const name = PRST.readName(p.bytes);
    if (p.fileName && name === PRST.readName(p.original)) return p.fileName;
    return `${p.slot != null ? pad2(p.slot) + "-" : ""}${safeName(name)}.prst`;
  }
  function download(name, bytes) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function saveToFolder(items) { // items: [{name, bytes}]
    if (!window.showDirectoryPicker) { items.forEach((it) => download(it.name, it.bytes)); return; }
    const dir = await showDirectoryPicker({ mode: "readwrite" });
    for (const it of items) {
      const w = await (await dir.getFileHandle(it.name, { create: true })).createWritable();
      await w.write(it.bytes); await w.close();
    }
  }
  $("#btnSave").onclick = async () => {
    const sel = S.presets.filter((p) => S.selected.has(p.id));
    if (!sel.length) return toast("Selecione os presets que quer salvar.", true);
    const format = $("#saveFormat").value, items = [], bad = [], swaps = [];
    for (const p of sel) {
      try {
        const r = toDevice(p, format);
        items.push({ p, name: fileNameFor(p), bytes: r.bytes });
        r.notes.forEach((n) => swaps.push(`${PRST.readName(p.bytes)} · ${n}`));
      } catch (e) { bad.push(`${PRST.readName(p.bytes)}: ${e.message}`); }
    }
    try {
      await saveToFolder(items);
      if (!format) for (const it of items) if (it.p.source === "arquivo") { it.p.original = it.p.bytes; it.p.fileName = it.name; }
      renderAll();
      toast(`${items.length} arquivo(s) salvo(s)` + (swaps.length ? `\nModelos trocados:\n${swaps.join("\n")}` : "")
        + (bad.length ? `\nNão salvos:\n${bad.join("\n")}` : ""), bad.length > 0);
    } catch (e) { if (e.name !== "AbortError") fail(e); }
  };
  $("#btnExport").onclick = async () => {
    const p = cur(); if (!p) return;
    try {
      const format = $("#exportFormat").value, { bytes, notes } = toDevice(p, format);
      const name = format && format !== p.device ? fileNameFor(p).replace(/\.prst$/i, `-${format}.prst`) : fileNameFor(p);
      if (window.showSaveFilePicker) {
        const h = await showSaveFilePicker({ suggestedName: name, types: [{ description: "Preset Valeton", accept: { "application/octet-stream": [".prst"] } }] });
        const w = await h.createWritable(); await w.write(bytes); await w.close();
      } else download(name, bytes);
      toast(`Exportado: ${name}` + (notes.length ? `\nModelos trocados:\n${notes.join("\n")}` : ""));
    } catch (e) { if (e.name !== "AbortError") fail(e); }
  };

  // ---------- editor: cabecalho ----------
  function renderHead(p, d) {
    $("#edSlotBig").textContent = p.slot != null ? pad2(p.slot) : "--";
    if (document.activeElement !== $("#edName")) $("#edName").value = d.name;
    if (document.activeElement !== $("#edSlot")) $("#edSlot").value = p.slot ?? "";
    $("#edDevice").textContent = d.deviceName;
    $("#edOrigin").textContent = p.source === "pedaleira" ? "da pedaleira" : p.fileName ? `arquivo ${p.fileName}` : p.source;
    $("#edDirty").hidden = !isDirty(p);
  }
  $("#edName").onchange = (e) => {
    const p = cur(); if (!p) return;
    const name = Bulk.cleanName(e.target.value).trim().slice(0, PRST.NAME_LEN);
    if (name) setBytes(p, PRST.applyEdits(p.bytes, { name }));
    renderAll();
  };
  $("#edSlot").onchange = (e) => {
    const p = cur(); if (!p) return;
    const v = e.target.value === "" ? null : clamp(Math.trunc(Number(e.target.value)), 0, 99);
    if (v === p.slot) return;
    // mudar o slot de um preset lido da pedaleira faz dele uma copia para outro slot
    if (p.source === "pedaleira") p.source = "cópia";
    p.slot = v;
    if (live.id === p.id) stopLive();
    renderAll();
  };
  $("#btnRevert").onclick = () => { const p = cur(); if (p) { setBytes(p, p.original); renderAll(); } };

  // ---------- editor: cadeia de sinal ----------
  const ctlMark = (d, k) => {
    const on = d.ctl.map((m, fs) => ((m >> k) & 1 ? (d.ctl.length > 1 ? `C${fs + 1}` : "CTL") : "")).filter(Boolean);
    return on.length ? `<span class="ctl-mark" title="no ${on.join(" e ")}">${on.join(" ")}</span>` : "";
  };
  // que equipamento desenhar para cada bloco (NR, PRE, DST, AMP, CAB, EQ, MOD, DLY, RVB, N→S)
  const ART_KIND = ["gate", "pedal", "pedal", "amp", "cab", "eq", "pedal", "pedal", "pedal", "rack"];
  function renderChain(p, d) {
    const nsOn = d.blocks[NS].active;
    $("#chain").innerHTML = d.order.map((k) => {
      const b = d.blocks[k], [label, , color] = BLOCK_INFO[k], origin = originOf(b.model, b.entry);
      const cls = ["fx", b.active && "on", S.block === k && "sel", nsOn && (k === AMP || k === CAB) && "bypassed", !b.entry && "unknown"].filter(Boolean).join(" ");
      const tip = `${label}: ${b.model}${origin ? " — " + origin : ""}${nsOn && (k === AMP || k === CAB) ? " (ignorado: N→S ligado)" : ""}`;
      const art = Rig.blockArt({ kind: ART_KIND[k], model: b.model, origin, tag: label, color, on: b.active });
      return `<div class="${cls}" style="--c:${color}" data-k="${k}" draggable="${Preset.MOVABLE.has(k)}" title="${esc(tip)}">
        ${ctlMark(d, k)}<span class="fx-art">${art}</span><span class="fx-tag">${esc(label)}</span><span class="model">${esc(b.model)}</span></div>`;
    }).join("");
  }
  const chainEl = $("#chain");
  chainEl.addEventListener("click", (e) => {
    const t = e.target.closest(".fx"), p = cur(); if (!t || !p) return;
    // so troca a selecao, sem redesenhar a cadeia (senao o duplo clique perde o elemento)
    S.block = Number(t.dataset.k);
    $$(".fx", chainEl).forEach((x) => x.classList.toggle("sel", x === t));
    const d = Preset.decode(p.bytes, catalogs[p.device]);
    renderRig(p, d); renderBlock(p, d); renderList(p, d);
  });
  chainEl.addEventListener("dblclick", (e) => {
    const t = e.target.closest(".fx"); if (!t) return;
    toggleBlock(Number(t.dataset.k));
  });
  function toggleBlock(k) {
    const p = cur(); if (!p) return;
    setBytes(p, Preset.writeBlock(p.bytes, k, { active: !Preset.readBlock(p.bytes, k).active }));
    renderAll();
  }
  // arrastar: so NR, PRE, MOD, DLY e RVB, e so para onde a pedaleira aceita (Preset.moveInOrder)
  let dragK = null;
  function dropOrder(e) {
    const t = e.target.closest(".fx"), p = cur();
    if (!t || !p || dragK == null || Number(t.dataset.k) === dragK) return null;
    const order = PRST.readOrder(p.bytes), rest = order.filter((b) => b !== dragK);
    const r = t.getBoundingClientRect(), before = e.clientX - r.left < r.width / 2;
    const at = rest.indexOf(Number(t.dataset.k)) + (before ? 0 : 1);
    const next = Preset.moveInOrder(order, dragK, at);
    return next && next.join() !== order.join() ? { next, t, before } : null;
  }
  const clearDrop = () => $$(".fx", chainEl).forEach((x) => x.classList.remove("drop-before", "drop-after"));
  chainEl.addEventListener("dragstart", (e) => {
    const t = e.target.closest(".fx"); if (!t || t.draggable === false) return;
    dragK = Number(t.dataset.k); t.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", t.dataset.k);
  });
  chainEl.addEventListener("dragend", () => { dragK = null; clearDrop(); $$(".fx.dragging", chainEl).forEach((x) => x.classList.remove("dragging")); });
  chainEl.addEventListener("dragover", (e) => {
    if (dragK == null) return;
    e.preventDefault(); clearDrop();
    const r = dropOrder(e);
    if (r) r.t.classList.add(r.before ? "drop-before" : "drop-after");
  });
  chainEl.addEventListener("drop", (e) => {
    if (dragK == null) return;
    e.preventDefault();
    const r = dropOrder(e), p = cur();
    dragK = null; clearDrop();
    if (r && p) { setBytes(p, PRST.applyEdits(p.bytes, { order: r.next })); renderAll(); }
  });

  // ---------- editor: bloco selecionado ----------
  // Parametros numericos viram knobs: arrastar (para cima/direita aumenta; Shift = fino),
  // roda do mouse, setas do teclado, duplo clique volta ao padrao, e o numero embaixo
  // aceita digitar. Enquanto gira, o valor vai para a pedaleira (ao vivo); ao soltar, fica
  // no preset (desfazer).
  // origem dos modelos ("inspirado em"): a GP-5 nao traz a dos gabinetes; usa a da GP-50 pelo nome
  const ORIGIN = new Map();
  for (const key of ["gp50", "gp5"]) for (const mod of new Set(Preset.BLOCKS)) {
    for (const m of catalogs[key].models(mod)) { const l = catalogs[key].label(m.fxid); if (m.origin && !ORIGIN.has(l)) ORIGIN.set(l, m.origin); }
  }
  const originOf = (label, entry) => (entry && entry.origin) || ORIGIN.get(label) || "";
  const fmt = (v, step) => +v.toFixed(step && step < 1 ? 2 : 0);
  const kAttrs = (pr) => `data-alg="${pr.algId}" data-min="${pr.min}" data-max="${pr.max}" data-step="${pr.step || 1}" data-def="${pr.default ?? pr.min}"`;
  function knobHtml(pr, v) {
    const f = clamp((v - pr.min) / ((pr.max - pr.min) || 1), 0, 1);
    return `<div class="knob" role="slider" tabindex="0" ${kAttrs(pr)} aria-label="${esc(pr.name)}" aria-valuemin="${pr.min}" aria-valuemax="${pr.max}"
      aria-valuenow="${v}" style="--p:${f}" title="arraste, use a roda do mouse ou as setas · duplo clique: valor padrão"><span class="knob-cap"></span></div>`;
  }
  function renderBlock(p, d) {
    const k = S.block, b = d.blocks[k], [label, title, color] = BLOCK_INFO[k];
    const focused = document.activeElement && document.activeElement.closest && document.activeElement.closest(".knob");
    const refocus = focused && blockEl.contains(focused) ? focused.dataset.alg : null;
    const desc = b.entry ? [b.entry.fxtitle, originOf(b.model, b.entry)].filter((x) => x && x.trim()).join(" · ") : "modelo fora do catálogo";
    const cells = b.params.map((pr) => {
      const v = fmt(pr.value, pr.step);
      const num = `<input type="number" min="${pr.min}" max="${pr.max}" step="${pr.step || 1}" data-alg="${pr.algId}" value="${v}" aria-label="${esc(pr.name)} (valor)">`;
      if (k === DLY && pr.algId === DLY_TIME && pr.unit === "ms") {
        const synced = isSynced(pr);
        const opts = `<option value="ms" ${synced ? "" : "selected"}>ms</option>` + DIVS.map((n, i) => `<option value="${i}" ${synced && Math.round(pr.value) === i ? "selected" : ""}>♪ ${n}</option>`).join("");
        const sel = `<select data-sync="${pr.algId}" title="ms ou sincronizado com o BPM do preset">${opts}</select>`;
        return synced
          ? `<div class="kn kn-sync"><div class="knob-sync" title="Sincronizado com o BPM do preset">♪</div><span class="kn-name">${esc(pr.name)}</span>${sel}</div>`
          : `<div class="kn">${knobHtml(pr, v)}<span class="kn-name">${esc(pr.name)}</span><span class="kn-val">${num}<small>ms</small></span>${sel}</div>`;
      }
      if (pr.toggle) {
        return `<div class="kn kn-toggle"><span class="switch"><input type="checkbox" data-alg="${pr.algId}" ${v ? "checked" : ""} aria-label="${esc(pr.name)}"><span></span></span><span class="kn-name">${esc(pr.name)}</span></div>`;
      }
      return `<div class="kn">${knobHtml(pr, v)}<span class="kn-name">${esc(pr.name)}</span><span class="kn-val">${num}${pr.unit ? `<small>${esc(pr.unit)}</small>` : ""}</span></div>`;
    }).join("");
    const bypassNote = d.blocks[NS].active && (k === AMP || k === CAB) ? `<p class="warn small">Com o N→S ligado, a pedaleira ignora o ${label}.</p>` : "";
    blockEl.style.setProperty("--c", color);
    // o modelo e um botao que abre o menu suspenso (#mdlPop, fixo no cartao) sobre os knobs
    $("#blkHead").innerHTML = `
      <div class="blk-head"><span class="glyph" style="--c:${color}">${esc(label)}</span>
        <button type="button" class="mdl-btn" aria-haspopup="listbox" aria-expanded="${!!S.mdlOpen}" title="Trocar o modelo deste bloco">
          <span class="blk-title"><b>${esc(b.model)}</b><span class="muted small">${esc(title)} · ${b.active ? "ligado" : "desligado"} · tecla ${KEY_BLOCKS.indexOf(k) === 9 ? 0 : KEY_BLOCKS.indexOf(k) + 1}</span></span>
          <span class="caret" aria-hidden="true">▾</span></button>
        <span class="switch" title="ligar/desligar (duplo clique na cadeia)"><input type="checkbox" data-act ${b.active ? "checked" : ""} aria-label="ligar/desligar ${esc(label)}"><span></span></span></div>`;
    $("#blkBody").innerHTML = `<p class="blk-desc">${esc(desc)}</p>${bypassNote}
      ${cells ? `<div class="knobs">${cells}</div>` : `<p class="empty-params">Este modelo não tem parâmetros.</p>`}`;
    if (S.mdlFor !== k) { S.mdlFor = k; showModels(false); }
    if (refocus != null) { const el = $(`.knob[data-alg="${refocus}"]`, blockEl); if (el) el.focus({ preventScroll: true }); }
  }
  const blockEl = $("#blockCard");
  const kNum = (el, a) => Number(el.dataset[a]);
  function quant(el, v) {
    const min = kNum(el, "min"), st = kNum(el, "step") || 1;
    return clamp(+(Math.round((v - min) / st) * st + min).toFixed(4), min, kNum(el, "max"));
  }
  function showKnob(el, v) {
    el.style.setProperty("--p", clamp((v - kNum(el, "min")) / ((kNum(el, "max") - kNum(el, "min")) || 1), 0, 1));
    el.setAttribute("aria-valuenow", v);
    const num = $(`input[type=number][data-alg="${el.dataset.alg}"]`, blockEl);
    if (num && document.activeElement !== num) num.value = fmt(v, kNum(el, "step"));
  }
  // mostra e manda para a pedaleira (ao vivo), sem gravar no preset ainda
  function previewKnob(el, v) {
    v = quant(el, v);
    if (v !== Number(el.getAttribute("aria-valuenow"))) {
      showKnob(el, v);
      if (isLiveCurrent()) Device.liveParam(S.block, Number(el.dataset.alg), v);
    }
    return v;
  }
  function commitParam(alg, v) {
    const p = cur(); if (!p) return;
    setBytes(p, Preset.writeBlock(p.bytes, S.block, { values: { [alg]: v } }));
    renderAll();
  }
  let turn = null, settle = null;
  const commitSoon = (el) => {
    clearTimeout(settle);
    const alg = Number(el.dataset.alg);
    settle = setTimeout(() => commitParam(alg, Number(el.getAttribute("aria-valuenow"))), 300);
  };
  blockEl.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(".knob"); if (!el || e.button > 0) return;
    e.preventDefault(); el.focus({ preventScroll: true });
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* sem captura: segue sem ela */ }
    const v0 = Number(el.getAttribute("aria-valuenow"));
    turn = { el, id: e.pointerId, x: e.clientX, y: e.clientY, v0, v: v0 };
    el.classList.add("turning");
  });
  blockEl.addEventListener("pointermove", (e) => {
    if (!turn || e.pointerId !== turn.id) return;
    const { el } = turn, range = kNum(el, "max") - kNum(el, "min");
    const px = (turn.y - e.clientY) + (e.clientX - turn.x); // 160 px = volta inteira (Shift: 4x mais fino)
    turn.v = previewKnob(el, turn.v0 + (px / (e.shiftKey ? 640 : 160)) * range);
  });
  const endTurn = (e) => {
    if (!turn || e.pointerId !== turn.id) return;
    const { el, v, v0 } = turn; turn = null;
    el.classList.remove("turning");
    if (v !== v0) commitParam(Number(el.dataset.alg), v);
  };
  blockEl.addEventListener("pointerup", endTurn);
  blockEl.addEventListener("pointercancel", endTurn);
  blockEl.addEventListener("dblclick", (e) => {
    const el = e.target.closest(".knob"); if (!el) return;
    const v = previewKnob(el, kNum(el, "def"));
    commitParam(Number(el.dataset.alg), v);
  });
  blockEl.addEventListener("wheel", (e) => {
    const el = e.target.closest(".knob"); if (!el) return;
    e.preventDefault();
    const st = kNum(el, "step") || 1, inc = Math.max(st, (kNum(el, "max") - kNum(el, "min")) / 100);
    previewKnob(el, Number(el.getAttribute("aria-valuenow")) + (e.deltaY < 0 ? inc : -inc) * (e.shiftKey ? 0.2 : 1));
    commitSoon(el);
  }, { passive: false });
  blockEl.addEventListener("keydown", (e) => {
    const el = e.target.closest(".knob"); if (!el) return;
    const st = kNum(el, "step") || 1, big = Math.max(st, (kNum(el, "max") - kNum(el, "min")) / 10), now = Number(el.getAttribute("aria-valuenow"));
    const d = { ArrowUp: st, ArrowRight: st, ArrowDown: -st, ArrowLeft: -st, PageUp: big, PageDown: -big }[e.key];
    let v;
    if (d != null) v = now + d * (e.shiftKey ? 10 : 1);
    else if (e.key === "Home") v = kNum(el, "min");
    else if (e.key === "End") v = kNum(el, "max");
    else return;
    e.preventDefault(); e.stopPropagation(); // nao troca de preset com as setas
    previewKnob(el, v);
    commitSoon(el);
  });
  blockEl.addEventListener("input", (e) => { // digitando o numero: gira o knob e manda na hora (ao vivo)
    const el = e.target; if (!el.dataset.alg || el.type !== "number" || el.value === "") return;
    const v = clamp(Number(el.value), Number(el.min), Number(el.max)), kn = $(`.knob[data-alg="${el.dataset.alg}"]`, blockEl);
    if (kn) showKnob(kn, v);
    if (isLiveCurrent()) Device.liveParam(S.block, Number(el.dataset.alg), v);
  });
  blockEl.addEventListener("change", (e) => {
    const p = cur(), el = e.target, k = S.block;
    if (!p || el.closest("#mdlPop")) return;
    if (el.dataset.act !== undefined) setBytes(p, Preset.writeBlock(p.bytes, k, { active: el.checked }));
    else if (el.dataset.sync !== undefined) {
      const pr = catalogs[p.device].get(Preset.readBlock(p.bytes, k).fxid).params.find((x) => x.algId === Number(el.dataset.sync));
      setBytes(p, Preset.writeBlock(p.bytes, k, { values: { [el.dataset.sync]: el.value === "ms" ? pr.default : Number(el.value) } }));
    } else if (el.dataset.alg) {
      let v = el.type === "checkbox" ? (el.checked ? 1 : 0) : Number(el.value);
      if (el.type === "number") v = clamp(v, Number(el.min), Number(el.max));
      setBytes(p, Preset.writeBlock(p.bytes, k, { values: { [el.dataset.alg]: v } }));
    }
    renderAll();
  });

  // ---------- editor: menu de modelos (suspenso, sobre os knobs) ----------
  // Todos os modelos do bloco selecionado que a pedaleira tem, com busca; clique troca o
  // modelo (os parametros voltam ao padrao do modelo novo, como na pedaleira).
  function setModel(fxid) {
    const p = cur(); if (!p) return;
    showModels(false);
    if (Preset.readBlock(p.bytes, S.block).fxid === fxid) return;
    setBytes(p, Preset.writeBlock(p.bytes, S.block, { fxid, params: Preset.defaultParams(catalogs[p.device].get(fxid)) }));
    renderAll();
  }
  function showModels(open) {
    S.mdlOpen = !!open;
    $("#mdlPop").hidden = !open;
    const btn = $(".mdl-btn", blockEl); if (btn) btn.setAttribute("aria-expanded", String(!!open));
    if (!open) return;
    const p = cur(); if (!p) return;
    $("#fxSearch").value = ""; S.listFor = null;
    renderList(p, Preset.decode(p.bytes, catalogs[p.device]));
    $("#fxSearch").focus({ preventScroll: true });
  }
  blockEl.addEventListener("click", (e) => { if (e.target.closest(".mdl-btn")) showModels(!S.mdlOpen); });
  document.addEventListener("pointerdown", (e) => { if (S.mdlOpen && !e.target.closest("#mdlPop, .mdl-btn")) showModels(false); });
  $("#mdlPop").addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.stopPropagation(); showModels(false); const b = $(".mdl-btn", blockEl); if (b) b.focus(); }
    else if (e.key === "ArrowDown" && e.target === $("#fxSearch")) { e.preventDefault(); e.stopPropagation(); const f = $("button.fxi", $("#fxListItems")); if (f) f.focus(); }
    else if (e.key === "Enter" && e.target === $("#fxSearch")) { e.preventDefault(); const f = $("button.fxi", $("#fxListItems")); if (f) f.click(); }
  });
  function renderList(p, d) {
    const k = S.block, b = d.blocks[k];
    const cat = catalogs[p.device], module = b.entry ? b.entry.module : Preset.BLOCKS[k];
    const list = cat.models(module), box = $("#fxListItems");
    if (S.listBlock !== k) { S.listBlock = k; $("#fxSearch").value = ""; }
    const q = $("#fxSearch").value.trim().toLowerCase();
    const items = list.map((m) => {
      const name = cat.label(m.fxid);
      return { fxid: m.fxid, name, sub: [m.fxtitle, originOf(name, m)].filter((x) => x && x.trim() && x !== name).join(" · ") };
    }).filter((m) => !q || `${m.name} ${m.sub}`.toLowerCase().includes(q));
    $("#fxListCount").textContent = `${list.length} modelos · ${p.device === "gp50" ? "GP-50" : "GP-5"}`;
    let html = items.map((m) => `<button type="button" role="option" class="fxi${m.fxid === b.fxid ? " sel" : ""}" data-fxid="${m.fxid}" aria-selected="${m.fxid === b.fxid}">
      <b>${esc(m.name)}</b>${m.sub ? `<small>${esc(m.sub)}</small>` : ""}</button>`).join("");
    if (!list.some((m) => m.fxid === b.fxid)) html = `<div class="fxi sel off"><b>#${b.fxid.toString(16)}</b><small>fora do catálogo desta pedaleira</small></div>` + html;
    box.innerHTML = html || `<p class="muted small">Nenhum modelo com “${esc(q)}”.</p>`;
    const key = `${p.id}:${k}:${b.fxid}`;
    if (S.listFor !== key) { // centraliza o modelo atual quando muda o bloco ou o modelo
      S.listFor = key;
      const sel = $(".fxi.sel", box);
      box.scrollTop = sel ? sel.offsetTop - box.clientHeight / 2 + sel.offsetHeight / 2 : 0;
    }
  }
  $("#fxListItems").addEventListener("click", (e) => { const t = e.target.closest("button.fxi"); if (t) setModel(Number(t.dataset.fxid) >>> 0); });
  $("#fxListItems").addEventListener("keydown", (e) => { // setas sobem e descem na lista
    const t = e.target.closest("button.fxi"); if (!t || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault(); e.stopPropagation();
    const all = $$("button.fxi", $("#fxListItems")), i = all.indexOf(t);
    const n = all[clamp(i + (e.key === "ArrowDown" ? 1 : -1), 0, all.length - 1)]; if (n) n.focus();
  });
  $("#fxSearch").addEventListener("input", () => { const p = cur(); if (p) renderList(p, Preset.decode(p.bytes, catalogs[p.device])); });

  // ---------- editor: amplificador e gabinete (desenho) ----------
  // O quadro ao lado dos knobs mostra o equipamento do bloco selecionado: amp sobre a caixa
  // (AMP e CAB), pedal (PRE, DST, NR, MOD, DLY, RVB), equalizador grafico (EQ) ou rack (N→S),
  // com os knobs nos nomes e posicoes reais dos parametros. O footswitch liga/desliga.
  const artParams = (b) => b.params.map((pr) => ({ name: pr.name, toggle: !!pr.toggle, on: !!pr.value, f: (pr.value - pr.min) / ((pr.max - pr.min) || 1) }));
  function renderRig(p, d) {
    const k = S.block, a = d.blocks[AMP], c = d.blocks[CAB], ns = d.blocks[NS].active;
    const info = (b) => ({ label: b.model, origin: originOf(b.model, b.entry), on: b.active && !ns });
    const line = (kk, b) => `<button type="button" data-k="${kk}" class="${k === kk ? "sel" : ""}"><span class="glyph-sm" style="--c:${BLOCK_INFO[kk][2]}">${BLOCK_INFO[kk][0]}</span>
      <span class="min0"><b>${esc(b.model)}</b>${b.active ? "" : ` <em>(desligado)</em>`}<small>${esc(originOf(b.model, b.entry))}</small></span></button>`;
    if (k === AMP || k === CAB) {
      const amp = { ...info(a), knobs: artParams(a).filter((x) => !x.toggle).slice(0, 7) };
      $("#rigArt").innerHTML = Rig.svg({ amp, cab: info(c), capture: ns });
      $("#rigCap").innerHTML = line(AMP, a) + line(CAB, c) + (ns ? `<p class="warn small">N→S ligado: a pedaleira toca a captura e ignora AMP e CAB.</p>` : "");
    } else {
      const b = d.blocks[k], [label, title, color] = BLOCK_INFO[k];
      $("#rigArt").innerHTML = Rig.bigArt({ kind: ART_KIND[k], model: b.model, tag: label, color, on: b.active, params: artParams(b) });
      const origin = originOf(b.model, b.entry);
      $("#rigCap").innerHTML = `<div class="rig-one"><span class="glyph-sm" style="--c:${color}">${esc(label)}</span>
        <span class="min0"><b>${esc(b.model)}</b>${b.active ? "" : ` <em>(desligado)</em>`}<small>${esc([title, origin].filter(Boolean).join(" · "))}</small></span></div>`;
    }
  }
  $(".rig").addEventListener("click", (e) => {
    const p = cur(); if (!p) return;
    if (e.target.closest(".rig-fs")) return toggleBlock(S.block); // pisar no footswitch do desenho
    const t = e.target.closest("[data-k]"); if (!t) return;
    S.block = Number(t.dataset.k);
    renderEditor();
  });

  // ---------- editor: tempo e volume ----------
  // Modo "bpm": BPM do preset (GP-50 sempre; GP-5 quando o delay esta sincronizado).
  // Modo "delay" (GP-5 com delay em ms): o tempo ajusta o Time do delay (1/4, 1/8 ou
  // 1/8 pontuada), como o tap da propria pedaleira.
  const delayTime = (d) => d.blocks[DLY].params.find((x) => x.algId === DLY_TIME && x.unit === "ms");
  const tempoMode = (p, d) => {
    const t = delayTime(d);
    if (p.device === "gp50" || (t && isSynced(t))) return "bpm";
    return t ? "delay" : null;
  };
  const division = () => Number(($("#divGroup input:checked") || { value: 1 }).value);
  function currentBpm(p, d) {
    const mode = tempoMode(p, d);
    if (mode === "bpm") return d.bpm;
    if (!mode) return null;
    const ms = delayTime(d).value;
    if (S.bpmShown && S.bpmShown.id === p.id && Math.round((60000 / S.bpmShown.bpm) * division()) === Math.round(ms)) return S.bpmShown.bpm;
    return Math.round((60000 * division()) / ms);
  }
  function setBpm(bpm) {
    const p = cur(); if (!p) return;
    const d = Preset.decode(p.bytes, catalogs[p.device]), mode = tempoMode(p, d);
    bpm = clamp(Math.round(bpm), ...BPM_RANGE);
    if (mode === "bpm") setBytes(p, PRST.applyEdits(p.bytes, { settings: { bpm } }));
    else if (mode === "delay") {
      const t = delayTime(d);
      S.bpmShown = { id: p.id, bpm };
      setBytes(p, Preset.writeBlock(p.bytes, DLY, { values: { [DLY_TIME]: clamp(Math.round((60000 / bpm) * division()), t.min, t.max) } }));
    } else return toast("O delay deste preset não tem tempo em ms.", true);
    renderAll();
  }
  function renderCtl(p, d) {
    $("#ctlGrid").innerHTML = d.ctl.map((m, fs) => `<div class="ctl-row"><b>${d.ctl.length > 1 ? `CTL ${fs + 1}` : "CTL"}</b><div class="chips">` +
      KEY_BLOCKS.map((k) => `<button type="button" class="${(m >> k) & 1 ? "on" : ""}" data-fs="${fs}" data-k="${k}" title="${(m >> k) & 1 ? "tirar do" : "pôr no"} CTL">${esc(BLOCK_INFO[k][0])}</button>`).join("") +
      "</div></div>").join("");
    $("#expNote").hidden = p.device !== "gp50";
  }
  $("#ctlGrid").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-fs]"), p = cur(); if (!b || !p) return;
    const fs = Number(b.dataset.fs), k = Number(b.dataset.k), m = Preset.readCtl(p.bytes)[fs];
    setBytes(p, Preset.writeCtl(p.bytes, fs, m ^ (1 << k)));
    renderAll();
  });

  function renderTools(p, d) {
    const mode = tempoMode(p, d), bpm = currentBpm(p, d), t = delayTime(d);
    $("#tempoHint").textContent = mode === "bpm" ? "BPM do preset" : mode === "delay" ? "ajusta o tempo do delay" : "o delay deste preset não tem tempo";
    $("#divGroup").hidden = mode !== "delay";
    ["#btnTap", "#bpmMinus", "#bpmPlus", "#bpmRange"].forEach((s) => ($(s).disabled = !mode));
    $("#bpmOut").textContent = bpm ?? "—";
    Object.assign($("#bpmRange"), { min: BPM_RANGE[0], max: BPM_RANGE[1] });
    if (bpm != null) $("#bpmRange").value = bpm;
    $("#delayOut").textContent = !t ? (p.device === "gp50" ? "efeitos com Sync seguem este tempo" : "")
      : isSynced(t) ? `Delay ♪ ${DIVS[Math.round(t.value)]} (sincronizado)` : `Delay ${Math.round(t.value)} ms`;
    if (document.activeElement !== $("#volRange")) { $("#volRange").value = d.vol; $("#volOut").textContent = d.vol; }
  }
  function tap() {
    const now = performance.now(), btn = $("#btnTap");
    if (btn.disabled) return;
    if (S.taps.length && now - S.taps[S.taps.length - 1] > 2000) S.taps = [];
    S.taps = [...S.taps, now].slice(-5);
    btn.classList.remove("flash"); void btn.offsetWidth; btn.classList.add("flash");
    if (S.taps.length >= 2) setBpm((60000 * (S.taps.length - 1)) / (S.taps[S.taps.length - 1] - S.taps[0]));
  }
  $("#btnTap").onclick = tap;
  const nudgeBpm = (dx) => { const p = cur(); if (p) setBpm((currentBpm(p, Preset.decode(p.bytes, catalogs[p.device])) || 120) + dx); };
  $("#bpmMinus").onclick = () => nudgeBpm(-1);
  $("#bpmPlus").onclick = () => nudgeBpm(1);
  $("#bpmRange").oninput = (e) => ($("#bpmOut").textContent = e.target.value);
  $("#bpmRange").onchange = (e) => setBpm(Number(e.target.value));
  $$("#divGroup input").forEach((r) => (r.onchange = () => { const p = cur(); if (p && S.bpmShown && S.bpmShown.id === p.id) setBpm(S.bpmShown.bpm); }));
  $("#volRange").oninput = (e) => ($("#volOut").textContent = e.target.value);
  $("#volRange").onchange = (e) => {
    const p = cur(); if (!p) return;
    setBytes(p, PRST.applyEdits(p.bytes, { settings: { patch_vol: Number(e.target.value) } }));
    renderAll();
  };

  function renderEditor() {
    const p = cur();
    $("#connectHint").hidden = !!p;
    $("#editor").hidden = !p;
    $("#copySource").textContent = p ? `${PRST.readName(p.bytes)} (${PRST.profileFor(p.device).name}${p.slot != null ? ", slot " + p.slot : ""})` : "— abra um preset no Editor —";
    $("#btnExport").disabled = !p;
    $("#btnRevert").disabled = !p || !isDirty(p);
    $("#btnUndo").disabled = $("#btnUndoLib").disabled = !S.undo.length;
    const save = $("#btnSavePedal");
    save.disabled = !p || !Device.isConnected() || S.busy;
    save.classList.toggle("dirty", !!p && (isDirty(p) || (live.id === p.id && p.source !== "pedaleira")));
    if (!p) return;
    const d = Preset.decode(p.bytes, catalogs[p.device]);
    renderHead(p, d); renderChain(p, d); renderRig(p, d); renderBlock(p, d); renderList(p, d); renderTools(p, d); renderCtl(p, d); renderLive(p);
  }

  // ---------- ao vivo ----------
  // Conectado, o preset do Editor que veio da pedaleira fica ao vivo sozinho. Um
  // arquivo vai para a pedaleira com "Tocar" (no slot dele, ou no preset ativo).
  // Tudo fica so na memoria de trabalho ate Salvar.
  const live = { id: null, synced: null, starting: false };
  const isLiveCurrent = () => live.id === S.current && !live.starting && Device.isLive();
  const liveBytes = (p) => toDevice(p, Device.device().key).bytes;
  function renderLive(p) {
    const conn = Device.isConnected(), on = conn && live.id === p.id && !live.starting;
    const badge = $("#liveStatus");
    badge.className = "live-badge" + (on ? " on" : live.starting && live.id === p.id ? " busy" : "");
    badge.textContent = !conn ? "pedaleira desconectada" : live.starting && live.id === p.id ? "carregando na pedaleira…"
      : on ? `ao vivo · slot ${Device.activeSlot() != null ? pad2(Device.activeSlot()) : "ativo"}` : "fora da pedaleira";
    const play = $("#btnPlay");
    play.hidden = !conn || on || (live.starting && live.id === p.id);
    play.textContent = p.slot != null ? `Tocar no slot ${pad2(p.slot)}` : "Tocar no preset ativo";
  }
  function stopLive() { Device.liveStop(); live.id = live.synced = null; }
  function ensureLive() {
    const p = cur(), dev = Device.device();
    if (!p || !dev || live.starting || S.busy) return;
    if (live.id === p.id) return maybeSync();
    if (p.source === "pedaleira" && p.device === dev.key) startLive(p);
  }
  async function startLive(p) {
    const dev = Device.device();
    let notes;
    try { notes = toDevice(p, dev.key).notes; } catch (e) { return toast(`Não dá para tocar na ${dev.name}: ${e.message}`, true); }
    if (notes.length) toast(`Na ${dev.name}, modelos trocados:\n${notes.join("\n")}`);
    live.starting = true; live.id = p.id; renderLive(p);
    try {
      if (p.source === "pedaleira" && p.device === dev.key && !isDirty(p)) {
        // ja esta guardado na pedaleira: so adota o que ela tem (pode ter mudado no aparelho)
        const shown = await Device.liveStart(null, p.slot, catalogs[dev.key]);
        const named = PRST.applyEdits(shown, { name: slotName(p.slot) });
        if (!same(named, p.bytes)) p.bytes = p.original = named;
      } else {
        await Device.liveStart(liveBytes(p), p.slot, catalogs[dev.key]);
      }
      live.synced = p.bytes;
      S.pedalSlot = Device.activeSlot();
    } catch (e) { stopLive(); fail(e); }
    live.starting = false;
    renderAll();
  }
  function maybeSync() {
    if (!live.id || live.starting) return;
    const p = byId(live.id);
    if (!p || S.current !== live.id) return;
    if (p.bytes !== live.synced) { live.synced = p.bytes; Device.liveSync(liveBytes(p)).catch(fail); }
  }
  $("#btnPlay").onclick = () => { const p = cur(); if (p && Device.isConnected()) startLive(p); };

  // Abre um slot da pedaleira no Editor (null = o preset que ja esta ativo nela).
  async function openSlot(slot) {
    const dev = Device.device(); if (!dev || live.starting) return;
    const old = slot != null ? byId(devId(dev.key, slot)) : null;
    if (old && isDirty(old)) { S.current = old.id; S.block = S.block ?? AMP; renderAll(); return; } // ensureLive manda as alteracoes
    stopLive();
    live.starting = true; renderPicker(); renderStage();
    try {
      const shown = await Device.liveStart(null, slot, catalogs[dev.key]);
      const s = Device.activeSlot();
      const p = addPreset({ id: devId(dev.key, s), slot: s, bytes: PRST.applyEdits(shown, { name: slotName(s) }), source: "pedaleira" });
      sortPresets();
      live.id = S.current = p.id; live.synced = p.bytes; S.pedalSlot = s;
    } catch (e) { stopLive(); fail(e); }
    live.starting = false;
    renderAll();
  }

  // ---------- salvar na pedaleira ----------
  $("#btnSavePedal").onclick = async () => {
    const p = cur(), dev = Device.device();
    if (!p || !dev) return;
    if (live.id !== p.id || live.starting) { await startLive(p); if (live.id !== p.id) return; }
    const slot = Device.activeSlot();
    if (slot == null) return toast("Não consegui saber qual slot está ativo na pedaleira.", true);
    $("#saveSlot").textContent = pad2(slot);
    $("#saveName").value = Device.saveName(Bulk.cleanName(PRST.readName(p.bytes))).replace(/[^A-Za-z0-9 -]/g, "");
    $("#saveDlg").returnValue = "";
    $("#saveDlg").showModal();
    $("#saveName").select();
  };
  $("#saveDlg").addEventListener("close", () => {
    if ($("#saveDlg").returnValue === "ok") saveLive(Device.activeSlot(), $("#saveName").value);
  });
  async function saveLive(slot, rawName) {
    const p = byId(live.id), dev = Device.device();
    const name = Device.saveName(Bulk.cleanName(rawName)).replace(/[^A-Za-z0-9 -]/g, "").trim();
    if (!p || !dev || slot == null) return;
    if (!name) return toast("Dê um nome ao preset.", true);
    S.busy = true; renderAll();
    try {
      const base = Device.baseline();
      if (base) { S.backups.push({ slot, device: dev.key, bytes: PRST.applyEdits(base, { name: slotName(slot) }), when: new Date() }); renderBackups(); }
      const expected = PRST.applyEdits(liveBytes(p), { name });
      await Device.liveSync(expected); // garante que a pedaleira tem tudo antes de salvar
      await Device.save(slot, name);
      const r = await Device.verify(slot, expected, catalogs[dev.key]);
      await refreshNames();
      const id = devId(dev.key, slot);
      if (p.id === id) {
        p.original = r.readBack;
        if (r.verified) p.bytes = r.readBack;
      } else {
        addPreset({ id, slot, bytes: r.readBack, source: "pedaleira" }); sortPresets();
      }
      const saved = byId(id);
      Device.liveAdopt(r.readBack, slot, catalogs[dev.key]);
      live.id = S.current = id; live.synced = saved.bytes; S.pedalSlot = slot;
      toast(r.verified ? `Salvo no slot ${pad2(slot)} ("${name}") e conferido.`
        : `Salvo no slot ${pad2(slot)}, mas a releitura difere:\n${r.diff.slice(0, 6).join("\n")}${r.diff.length > 6 ? "\n…" : ""}`, !r.verified);
    } catch (e) { fail(e); }
    S.busy = false;
    renderAll();
  }

  // ---------- edicao em massa ----------
  const targets = () => S.presets.filter((p) => S.selected.has(p.id));
  let op = "rename";
  $$(".subtabs button").forEach((b) => (b.onclick = () => {
    op = b.dataset.op;
    $$(".subtabs button").forEach((x) => x.classList.toggle("active", x === b));
    $$(".op").forEach((f) => f.classList.toggle("active", f.id === `op-${op}`));
    S.plan = null; renderBulk();
  }));
  $$("form.op").forEach((f) => { f.onsubmit = (e) => e.preventDefault(); f.addEventListener("change", () => { S.plan = null; renderBulk(); }); f.addEventListener("input", () => { S.plan = null; $("#btnApply").disabled = true; }); });
  $("#ctlBulkBlocks").innerHTML = KEY_BLOCKS.map((k) => `<label><input type="checkbox" value="${k}">${esc(BLOCK_INFO[k][0])}</label>`).join("");
  for (const f of ["#op-copy", "#op-param", "#op-toggle"]) {
    $(`${f} [name=block]`).innerHTML = Preset.BLOCKS.map((n, k) => `<option value="${k}">${n}</option>`).join("");
  }

  // modelos que aparecem no bloco k dos presets selecionados
  function modelsInSelection(k) {
    const seen = new Map();
    for (const p of targets()) {
      const b = Preset.decode(p.bytes, catalogs[p.device]).blocks[k];
      const c = seen.get(b.fxid) || { fxid: b.fxid, label: b.model, entry: b.entry, n: 0 };
      c.n++; seen.set(b.fxid, c);
    }
    return [...seen.values()].sort((a, z) => z.n - a.n);
  }

  // todos os efeitos com parametros que o bloco k aceita, na(s) pedaleira(s) dos
  // presets selecionados (ou do preset aberto); n = quantos selecionados usam cada um
  function allModels(k) {
    const used = new Map(modelsInSelection(k).map((m) => [m.fxid, m.n]));
    const devs = new Set(targets().map((p) => p.device));
    if (!devs.size) devs.add(cur() ? cur().device : (Device.device() || { key: "gp5" }).key);
    const out = new Map();
    for (const dev of devs) for (const m of catalogs[dev].models(Preset.BLOCKS[k])) {
      if (!m.params.length || out.has(m.fxid)) continue;
      out.set(m.fxid, { fxid: m.fxid, entry: m, label: catalogs[dev].label(m.fxid), n: used.get(m.fxid) || 0 });
    }
    return [...out.values()];
  }

  function renderBulk() {
    const fRename = $("#op-rename");
    $$("[data-mode]", fRename).forEach((d) => (d.hidden = d.dataset.mode !== fRename.mode.value));

    const fCopy = $("#op-copy"), kc = Number(fCopy.block.value), src = cur();
    if (src) {
      const b = Preset.decode(src.bytes, catalogs[src.device]).blocks[kc];
      $("#copyWhat").textContent = `Vai copiar: ${b.model} (${b.active ? "ligado" : "desligado"}) — ` +
        (b.params.map((p) => `${p.name} ${+p.value.toFixed(2)}`).join(", ") || "sem parâmetros");
    } else $("#copyWhat").textContent = "";
    const checked = new Set($$("#copyOnly input:checked").map((i) => Number(i.value)));
    $("#copyOnly").innerHTML = modelsInSelection(kc).map((m) =>
      `<label><input type="checkbox" value="${m.fxid}" ${checked.has(m.fxid) ? "checked" : ""}> ${esc(m.label)} <span class="muted">(${m.n})</span></label>`).join("") || `<span class="muted">selecione presets</span>`;

    const fParam = $("#op-param"), kp = Number(fParam.block.value);
    const models = allModels(kp);
    const prevModel = fParam.model.value;
    fParam.model.innerHTML = models.map((m) => `<option value="${m.fxid}" title="${esc(m.entry.origin || "")}">${esc(m.label)}${m.n ? ` — usado em ${m.n}` : ""}</option>`).join("");
    if (!models.some((m) => String(m.fxid) === prevModel)) { const used = models.find((m) => m.n); if (used) fParam.model.value = used.fxid; }
    if (models.some((m) => String(m.fxid) === prevModel)) fParam.model.value = prevModel;
    const entry = (models.find((m) => String(m.fxid) === fParam.model.value) || {}).entry;
    const prevParam = fParam.param.value;
    fParam.param.innerHTML = ((entry && entry.params) || []).map((p) => `<option value="${p.algId}">${esc(p.name)} (${p.min}–${p.max})</option>`).join("");
    if ([...fParam.param.options].some((o) => o.value === prevParam)) fParam.param.value = prevParam;

    renderPlan();
  }

  function buildPlan() {
    const t = targets();
    if (!t.length) throw new Error("Selecione presets na lista (caixas à esquerda).");
    if (op === "rename") {
      const f = $("#op-rename");
      return Bulk.planRename(t, { mode: f.mode.value, template: f.template.value, start: f.start.value, find: f.find.value, replace: f.replace.value, caseSensitive: f.caseSensitive.checked, caixa: f.caixa.value });
    }
    if (op === "copy") {
      const src = cur();
      if (!src) throw new Error("Abra no Editor o preset de origem (clique nele na lista).");
      const only = new Set($$("#copyOnly input:checked").map((i) => Number(i.value) >>> 0));
      return Bulk.planCopyBlock(t, { source: src, k: Number($("#op-copy").block.value), withActive: $("#op-copy").withActive.checked, onlyModels: only }, catalogs);
    }
    if (op === "param") {
      const f = $("#op-param");
      if (!f.model.value || f.param.value === "") throw new Error("Escolha bloco, efeito e parâmetro.");
      return Bulk.planSetParam(t, { k: Number(f.block.value), fxid: Number(f.model.value), algId: Number(f.param.value), value: Number(f.value.value), mode: f.mode.value, swap: f.swap.checked }, catalogs);
    }
    if (op === "ctl") {
      const f = $("#op-ctl"), mask = $$("#ctlBulkBlocks input:checked").reduce((m, i) => m | (1 << Number(i.value)), 0);
      if (!mask && f.mode.value !== "definir") throw new Error("Marque os blocos.");
      return Bulk.planCtl(t, { fs: Number(f.fs.value), mode: f.mode.value, mask });
    }
    const f = $("#op-toggle");
    return Bulk.planToggle(t, { k: Number(f.block.value), active: f.active.value === "1" });
  }

  function renderPlan() {
    const out = $("#planOut");
    $("#btnApply").disabled = !(S.plan && S.plan.some((r) => r.change));
    if (!S.plan) { out.innerHTML = ""; return; }
    const n = S.plan.filter((r) => r.change).length;
    out.innerHTML = `<p><b>${n}</b> de ${S.plan.length} preset(s) vão mudar.</p>
      <table class="plan"><thead><tr><th>Preset</th><th>Antes</th><th>Depois</th><th>Obs.</th></tr></thead><tbody>` +
      S.plan.map((r) => {
        const p = byId(r.id);
        return `<tr class="${r.change ? "change" : "skip"}"><td>${p.slot ?? ""} ${esc(PRST.readName(p.bytes))}</td><td>${esc(r.before)}</td><td>${esc(r.after)}</td><td>${esc(r.note || "")}</td></tr>`;
      }).join("") + "</tbody></table>";
  }

  $("#btnPreview").onclick = () => { try { S.plan = buildPlan(); renderPlan(); } catch (e) { fail(e); } };
  $("#btnApply").onclick = () => {
    if (!S.plan) return;
    const snap = new Map();
    for (const r of S.plan.filter((r) => r.change)) { const p = byId(r.id); snap.set(p.id, p.bytes); p.bytes = r.bytes; }
    pushUndo(snap);
    toast(`${snap.size} preset(s) alterado(s). Use "Salvar selecionados" ou "Gravar selecionados na pedaleira" para guardar.`);
    S.plan = null; renderAll();
  };

  // ---------- pedaleira: conexao ----------
  function setConnected(dev) {
    document.body.dataset.conn = dev ? "on" : "off";
    $("#brandModel").textContent = dev ? dev.name : "GP-5 / GP-50";
    $("#connLabel").textContent = dev ? `conectada · ${dev.transport} · ${dev.port}` : "desconectada";
    $("#btnRead").disabled = !dev;
    if (!dev) { S.devNames = null; S.pedalSlot = null; }
    renderPicker();
  }
  const slotCount = () => (S.devNames && S.devNames.length) || 100;
  const nameOf = (s) => ((S.devNames || []).find((n) => n.slot === s) || {});
  function renderPicker() {
    ChocoUI.render(); // nomes dos presets e pedaleira conectada
    const sel = $("#slotSelect"), on = Device.isConnected() && !!S.devNames;
    const off = !on || live.starting || S.busy;
    sel.disabled = $("#slotPrev").disabled = $("#slotNext").disabled = off;
    if (!on) {
      sel.innerHTML = `<option>${Device.isConnected() ? "lendo…" : "— conecte a pedaleira —"}</option>`;
      $("#slotBefore").innerHTML = $("#slotAfter").innerHTML = "";
      return;
    }
    const html = S.devNames.map((n) => `<option value="${n.slot}">${pad2(n.slot)}  ${esc(n.name)}</option>`).join("");
    if (sel.dataset.html !== html) { sel.innerHTML = html; sel.dataset.html = html; }
    if (S.pedalSlot != null) sel.value = S.pedalSlot;
    // dois presets antes e dois depois do que esta tocando (dando a volta no fim da lista)
    const c = S.pedalSlot ?? 0, n = slotCount();
    const chip = (d) => {
      const s = (((c + d) % n) + n) % n, nm = nameOf(s);
      return `<button type="button" class="slot-chip${nm.empty ? " empty" : ""}" data-slot="${s}" ${off ? "disabled" : ""}
        title="Abrir ${pad2(s)} ${esc(nm.name || "")}"><b>${pad2(s)}</b><span>${esc(nm.empty ? "(vazio)" : nm.name || "")}</span></button>`;
    };
    $("#slotBefore").innerHTML = [-2, -1].map(chip).join("");
    $("#slotAfter").innerHTML = [1, 2].map(chip).join("");
  }
  // o seletor do topo e o preset tocando na pedaleira: abre no Editor
  $("#slotSelect").onchange = (e) => { showView("viewEditor"); openSlot(Number(e.target.value)); };
  const goSlot = (s) => {
    if ($("#slotSelect").disabled || live.starting || s === S.pedalSlot) return;
    if (!inStage()) showView("viewEditor");
    openSlot(s);
  };
  const stepSlot = (d) => goSlot((((S.pedalSlot ?? 0) + d) % slotCount() + slotCount()) % slotCount());
  $("#slotPrev").onclick = () => stepSlot(-1);
  $("#slotNext").onclick = () => stepSlot(1);
  $$(".picker .nbrs").forEach((el) => el.addEventListener("click", (e) => {
    const b = e.target.closest(".slot-chip"); if (b && !b.disabled) goSlot(Number(b.dataset.slot));
  }));

  function renderNames(names) {
    $("#devNames").innerHTML = names.map((n) => `<li class="${n.empty ? "empty" : ""}">${esc(n.name)}</li>`).join("");
  }
  async function refreshNames() { const names = await Device.readNames(); S.devNames = names; renderNames(names); renderPicker(); return names; }

  async function connectWith(kind) {
    try {
      stopLive();
      document.body.dataset.conn = "busy"; $("#connLabel").textContent = "conectando…";
      const dev = await Device.connect(kind);
      S.devNames = null; S.pedalSlot = null;
      setConnected(dev);
      await refreshNames();
      try {
        S.banks = { device: dev.key, ...(await Device.readBanks()) };
        catalogs[dev.key].setBankNames(S.banks);
      } catch (e) { console.warn(e); $("#banks").innerHTML = `<p class="warn">Não consegui ler IRs/SnapTones: ${esc(e.message)}</p>`; }
      if (!inStage()) showView("viewEditor");
      await openSlot(null); // abre o preset que esta ativo na pedaleira
      toast(`${dev.name} conectada pelo ${dev.transport}.`);
    } catch (e) {
      setConnected(Device.isConnected() ? Device.device() : null);
      if (e.name !== "NotFoundError") fail(e); // NotFoundError: fechou a janela de escolha do Bluetooth
    }
  }
  $("#btnConnect").onclick = () => connectWith("usb");
  $("#btnConnectBle").onclick = () => connectWith("ble");
  $("#btnDisconnect").onclick = () => { stopLive(); Device.disconnect(); setConnected(null); renderAll(); };
  Device.onDisconnect(() => {
    stopLive(); setConnected(null); renderAll();
    toast("Pedaleira desconectada.", true);
  });

  // ---------- acompanhar a pedaleira ----------
  // Trocou de preset (ou de modelo) na pedaleira: o editor rele e mostra. Se a versao
  // da lista tem alteracoes nao gravadas, ela fica e volta a ser mandada (ao vivo).
  function onPedal({ slot, bytes }) {
    const dev = Device.device();
    if (!$("#follow").checked || S.busy || live.starting || slot == null || !dev) return;
    const id = devId(dev.key, slot), changedSlot = slot !== S.pedalSlot;
    let p = byId(id);
    S.pedalSlot = slot;
    if (!p) { p = addPreset({ id, slot, bytes: PRST.applyEdits(bytes, { name: slotName(slot) }), source: "pedaleira" }); sortPresets(); }
    else if (!(changedSlot && isDirty(p))) {
      setBytes(p, PRST.applyEdits(bytes, { name: PRST.readName(p.bytes) }), { undo: !changedSlot }); // o corpo lido nao traz o nome
      if (changedSlot) p.original = p.bytes;
    }
    Device.liveAdopt(bytes, slot, catalogs[dev.key]);
    live.id = S.current = id; live.synced = changedSlot && isDirty(p) ? null : p.bytes;
    S.plan = null; renderAll();
  }
  // Knob, liga/desliga ou ordem mexidos na pedaleira: aplica no preset ao vivo.
  function onPedalEdit(ev) {
    const p = byId(live.id);
    if (!$("#follow").checked || S.busy || live.starting || !p) return;
    let b = p.bytes;
    if (ev.type === "param") b = Preset.writeBlock(b, ev.k, { values: { [ev.alg]: ev.value } });
    else if (ev.type === "toggle") b = Preset.writeBlock(b, ev.k, { active: ev.active });
    else if (ev.type === "order") b = PRST.applyEdits(b, { order: ev.order });
    setBytes(p, b, { undo: false });
    live.synced = p.bytes;
    if (ev.k != null && S.current === p.id && ev.type !== "order") S.block = ev.k;
    renderAll();
  }
  const hex = (a) => Array.from(a, (b) => b.toString(16).padStart(2, "0")).join(" ");
  function logPedal(ev) {
    const what = ev.payload ? `cmd ${hex([ev.cmd])} · ${hex(ev.payload)}` : ev.program != null ? `Program Change ${ev.program}` : hex(ev.raw);
    S.pedalLog = [`${new Date().toLocaleTimeString()}  ${what}${ev.ownEcho ? "  (logo após comando do editor)" : ""}`, ...S.pedalLog].slice(0, 80);
    $("#pedalLog").textContent = S.pedalLog.join("\n");
  }
  Device.onPedalChange(onPedal, logPedal, onPedalEdit);

  // ---------- pedaleira: ler e gravar em lote ----------
  function parseRange(txt) {
    const out = new Set();
    for (const part of txt.split(",").map((s) => s.trim()).filter(Boolean)) {
      const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
      if (!m) throw new Error(`faixa inválida: "${part}"`);
      const a = Number(m[1]), z = m[2] != null ? Number(m[2]) : a;
      for (let i = Math.min(a, z); i <= Math.max(a, z); i++) if (i <= 99) out.add(i);
    }
    return [...out].sort((a, z) => a - z);
  }

  $("#btnRead").onclick = async () => {
    try {
      const names = S.devNames || await refreshNames();
      const slots = $("#slotRange").value.trim() ? parseRange($("#slotRange").value) : names.filter((n) => !n.empty).map((n) => n.slot);
      const key = Device.device().key;
      const dirty = slots.filter((s) => { const p = byId(devId(key, s)); return p && isDirty(p); });
      if (dirty.length && !confirm(`Os slots ${dirty.join(", ")} têm alterações não gravadas que serão perdidas. Continuar?`)) return;
      stopLive();
      S.stop = false; S.busy = true; renderAll();
      const res = await Device.readSlots(slots, (i, total, slot) => progress(i, total, slot != null ? `Lendo slot ${slot} (${i + 1}/${total})…` : ""), () => S.stop);
      for (const r of res) addPreset({ id: devId(key, r.slot), slot: r.slot, bytes: r.bytes, source: "pedaleira" });
      sortPresets();
      toast(`${res.length} preset(s) lido(s) da pedaleira.`);
    } catch (e) { progress(1, 1); fail(e); }
    S.busy = false;
    renderAll();
  };

  $("#btnWrite").onclick = async () => {
    const dev = Device.device();
    const sel = targets();
    if (!sel.length) return toast("Selecione os presets que quer gravar.", true);
    const noSlot = sel.filter((p) => p.slot == null);
    if (noSlot.length) return toast(`Defina o slot (no Editor) de: ${noSlot.map((p) => PRST.readName(p.bytes)).join(", ")}`, true);
    const slots = sel.map((p) => p.slot);
    if (new Set(slots).size !== slots.length) return toast("Há dois presets selecionados para o mesmo slot.", true);
    const conv = new Map(), swaps = [];
    for (const p of sel) {
      try { conv.set(p.id, toDevice(p, dev.key)); } catch (e) { return toast(`"${PRST.readName(p.bytes)}": ${e.message}`, true); }
      conv.get(p.id).notes.forEach((n) => swaps.push(`slot ${p.slot} · ${n}`));
    }
    const names = S.devNames || [];
    const lines = sel.map((p) => `slot ${p.slot}: "${(names.find((n) => n.slot === p.slot) || {}).name ?? "?"}" → "${PRST.readName(p.bytes)}"`);
    if (!confirm(`Gravar ${sel.length} preset(s) na ${dev.name}? Isso SOBRESCREVE:\n\n${lines.join("\n")}\n\nO conteúdo atual de cada slot é guardado antes, como backup.${dev.key === "gp5" ? "\n\nNa GP-5 o nome fica com até 10 caracteres." : ""}`
      + (swaps.length ? `\n\nModelos que não existem na ${dev.name} serão trocados:\n${swaps.join("\n")}` : ""))) return;

    stopLive();
    S.stop = false; S.busy = true; renderAll();
    const report = [];
    try {
      for (let i = 0; i < sel.length; i++) {
        if (S.stop) break;
        const p = sel[i];
        progress(i, sel.length, `Gravando slot ${p.slot} (${i + 1}/${sel.length})…`);
        const [backup] = await Device.readSlots([p.slot]);
        S.backups.push({ slot: p.slot, device: dev.key, bytes: backup.bytes, when: new Date() });
        renderBackups();
        const r = await Device.writeSlot(p.slot, conv.get(p.id).bytes, catalogs[dev.key]);
        if (r.verified) {
          addPreset({ id: devId(dev.key, p.slot), slot: p.slot, bytes: r.readBack, source: "pedaleira" });
          if (p.source === "arquivo") p.original = p.bytes; else p.original = p.bytes = r.readBack;
        }
        report.push(`slot ${p.slot}: ${r.verified ? "ok, conferido" : explainMismatch(r, backup.bytes, dev.key)}`);
        if (!r.verified) break;
      }
    } catch (e) { report.push(`erro: ${e.message}`); }
    progress(1, 1);
    S.busy = false;
    sortPresets();
    await refreshNames().catch(() => {});
    renderAll();
    toast(report.join("\n"), report.some((l) => !l.includes("ok, conferido")));
  };

  // Gravacao nao conferida: diz se a pedaleira ignorou (slot igual ao backup) ou o que mudou.
  function explainMismatch(r, before, key) {
    if (!Preset.diff(before, r.readBack, catalogs[key], { name: false }).length) return `ATENÇÃO: a pedaleira não aceitou a gravação (${r.method}), o slot continua como era`;
    return `ATENÇÃO: releitura diferente (${r.method}): ${r.diff.slice(0, 4).join("; ")}${r.diff.length > 4 ? "…" : ""}. Detalhes no console (Cmd+Option+J)`;
  }

  function renderBackups() {
    $("#backups").innerHTML = S.backups.map((b) => `<li>slot ${b.slot}: ${esc(PRST.readName(b.bytes))} — ${b.when.toLocaleTimeString()}</li>`).join("") || "<li>nenhum</li>";
    $("#btnSaveBackups").disabled = !S.backups.length;
  }
  $("#btnSaveBackups").onclick = async () => {
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
    try {
      await saveToFolder(S.backups.map((b) => ({ name: `backup-${stamp}-${pad2(b.slot)}-${safeName(PRST.readName(b.bytes))}.prst`, bytes: b.bytes })));
      toast("Backups salvos.");
    } catch (e) { if (e.name !== "AbortError") fail(e); }
  };

  // presets (do mesmo aparelho) cujo bloco k aponta para fxid
  const usersOf = (k, fxid) => S.presets.filter((p) => p.device === S.banks.device && Preset.readBlock(p.bytes, k).fxid === fxid >>> 0);
  function renderBanks() {
    if (!S.banks) return;
    const row = (k, fxid, label, free) => {
      const n = usersOf(k, fxid).length;
      return `<tr class="${free ? "free" : ""}"><td>${esc(label)}</td><td>${n ? `<button class="link" data-k="${k}" data-fx="${fxid}">${n}</button>` : ""}</td></tr>`;
    };
    const st = S.banks.snaptone.map((name, i) => row(NS, (0x0f000000 | i) >>> 0, `${i}${i >= 50 ? " (usuário)" : ""} · ${name || "—"}`, !S.banks.occupied[i]));
    const ir = S.banks.ir.map((name, i) => row(CAB, 0x0a100000 + i, `${i + 1} · ${name}`, name === `User IR ${i + 1}`));
    $("#banks").innerHTML =
      `<table><thead><tr><th>User IR</th><th>Usado em</th></tr></thead><tbody>${ir.join("")}</tbody></table>` +
      `<table><thead><tr><th>SnapTone</th><th>Usado em</th></tr></thead><tbody>${st.join("")}</tbody></table>`;
  }
  $("#banks").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-k]"); if (!b) return;
    S.selected = new Set(usersOf(Number(b.dataset.k), Number(b.dataset.fx)).map((p) => p.id));
    S.plan = null; showView("viewLibrary"); renderAll();
  });

  // ---------- ao vivo (palco) ----------
  // Tela para tocar num tablet/celular: preset grande, um botao por bloco (liga/desliga),
  // CTL como o botao da pedaleira, TAP. Usa as mesmas acoes do Editor (ao vivo).
  const inStage = () => document.body.dataset.view === "viewStage";
  const stage = { ctlOn: [false, false], ctlFor: null, wake: null, editBank: false, banks: loadStageBanks() };
  // Bancos: dois (A e B) com 4 botoes cada, guardados neste navegador, separados por modelo
  // (os slots da GP-5 e da GP-50 sao diferentes). { gp5: { cur: 0, slots: [[s,s,s,s],[s,s,s,s]] } }
  const BANK_KEY = "bancosAoVivo", BANK_NAMES = "AB";
  function loadStageBanks() { try { return JSON.parse(localStorage.getItem("bancosAoVivo")) || {}; } catch (e) { return {}; } }
  function saveStageBanks() { try { localStorage.setItem(BANK_KEY, JSON.stringify(stage.banks)); } catch (e) {} }
  function bankOf(key) {
    let b = stage.banks[key];
    const ok = b && Array.isArray(b.slots) && b.slots.length === 2 && b.slots.every((r) => Array.isArray(r) && r.length === 4);
    if (!ok) b = stage.banks[key] = { cur: 0, slots: [[null, null, null, null], [null, null, null, null]] };
    if (b.cur !== 0 && b.cur !== 1) b.cur = 0;
    return b;
  }
  function renderStageBanks() {
    const dev = Device.device(), on = Device.isConnected() && !!dev && !!S.devNames;
    $("#stBanks").hidden = !on;
    if (!on) return;
    const bk = bankOf(dev.key), letter = BANK_NAMES[bk.cur];
    $("#stBankName").textContent = letter;
    $("#stBankEdit").classList.toggle("on", stage.editBank);
    $("#stBankEdit").textContent = stage.editBank ? "✓" : "✎";
    $("#stBankEdit").title = stage.editBank ? "Terminar de escolher" : "Escolher os presets deste banco";
    $("#stBankBtns").innerHTML = bk.slots[bk.cur].map((s, i) => {
      const empty = s == null || s >= slotCount(), nm = empty ? {} : nameOf(s);
      const cls = ["st-bank", empty && "empty", !empty && s === S.pedalSlot && "current", stage.editBank && "editing"].filter(Boolean).join(" ");
      return `<button type="button" class="${cls}" data-i="${i}" ${live.starting && !stage.editBank ? "disabled" : ""}>
        <small>${letter}${i + 1}</small><b>${empty ? "+" : pad2(s)}</b><span>${empty ? "escolher" : esc(nm.name || "")}</span></button>`;
    }).join("");
  }
  function pickBankSlot(bk, i) {
    const dlg = $("#bankDlg"), sel = $("#bankDlgSlot"), s = bk.slots[bk.cur][i];
    sel.innerHTML = (S.devNames || []).map((n) => `<option value="${n.slot}">${pad2(n.slot)}  ${esc(n.name)}${n.empty ? " (vazio)" : ""}</option>`).join("");
    sel.value = s ?? S.pedalSlot ?? 0;
    $("#bankDlgName").textContent = BANK_NAMES[bk.cur];
    $("#bankDlgPos").textContent = i + 1;
    dlg.returnValue = "";
    dlg.onclose = () => {
      if (dlg.returnValue === "ok") bk.slots[bk.cur][i] = Number(sel.value);
      else if (dlg.returnValue === "clear") bk.slots[bk.cur][i] = null;
      else return;
      saveStageBanks(); renderStage();
    };
    dlg.showModal();
  }
  $("#stBankBtns").addEventListener("click", (e) => {
    const t = e.target.closest(".st-bank"), dev = Device.device();
    if (!t || t.disabled || !dev) return;
    const bk = bankOf(dev.key), i = Number(t.dataset.i), s = bk.slots[bk.cur][i];
    if (stage.editBank || s == null || s >= slotCount()) return pickBankSlot(bk, i);
    goSlot(s);
  });
  $("#stBankSw").onclick = () => {
    const dev = Device.device(); if (!dev) return;
    const bk = bankOf(dev.key); bk.cur = 1 - bk.cur;
    saveStageBanks(); renderStage();
  };
  $("#stBankEdit").onclick = () => { stage.editBank = !stage.editBank; renderStage(); };

  function renderStage() {
    if (!inStage()) return;
    renderStageBanks();
    const dev = Device.device(), conn = Device.isConnected(), p = conn ? cur() : null;
    const d = p ? Preset.decode(p.bytes, catalogs[p.device]) : null;
    $("#stConnect").hidden = conn;
    $("#stFx").hidden = !d;
    $("#stPrev").disabled = $("#stNext").disabled = !conn || live.starting;
    $("#stSlot").textContent = conn && S.pedalSlot != null ? pad2(S.pedalSlot) : "--";
    $("#stName").textContent = d ? d.name || "(sem nome)" : conn ? "carregando…" : "desconectada";
    $("#stSub").textContent = dev ? `${dev.name} · ${dev.transport}${p && isDirty(p) ? " · alterado, não salvo" : ""}` : "";
    $("#stPreset").classList.toggle("unsaved", !!(p && isDirty(p)));
    $("#stPreset").classList.toggle("busy", live.starting);
    if (stage.ctlFor !== (p && p.id)) { stage.ctlFor = p && p.id; stage.ctlOn = [false, false]; }
    [0, 1].forEach((fs) => {
      const b = $(`#stCtl${fs}`), mask = d && d.ctl[fs];
      b.disabled = !d || fs >= d.ctl.length;
      b.classList.toggle("on", stage.ctlOn[fs]);
      b.innerHTML = `${d && d.ctl.length > 1 ? `CTL ${fs + 1}` : "CTL"}<small>${d && mask != null ? esc(Preset.ctlLabel(mask)) : ""}</small>`;
    });
    const mode = d && tempoMode(p, d), bpm = d && currentBpm(p, d);
    $("#stTap").disabled = !mode;
    $("#stBpm").textContent = bpm ?? "—";
    if (!d) return;
    const nsOn = d.blocks[NS].active;
    $("#stFx").innerHTML = d.order.map((k) => {
      const b = d.blocks[k], [label, , color] = BLOCK_INFO[k];
      const cls = ["fx", b.active && "on", nsOn && (k === AMP || k === CAB) && "bypassed", !b.entry && "unknown"].filter(Boolean).join(" ");
      // o equipamento de cada bloco (pedal, rack, amp ou caixa), como na cadeia do Editor
      const art = Rig.blockArt({ kind: ART_KIND[k], model: b.model, origin: originOf(b.model, b.entry), tag: label, color, on: b.active });
      return `<button type="button" class="${cls}" style="--c:${color}" data-k="${k}" aria-pressed="${b.active}" aria-label="${esc(`${label} ${b.model}`)}">
        <span class="led"></span>${ctlMark(d, k)}<span class="st-art">${art}</span><span class="st-tag">${esc(label)}</span><span class="model">${esc(b.model)}</span></button>`;
    }).join("");
  }
  $("#stFx").addEventListener("click", (e) => {
    const t = e.target.closest(".fx"); if (!t || live.starting) return;
    S.block = Number(t.dataset.k); toggleBlock(S.block);
  });
  // CTL: como pisar no botao da pedaleira — inverte os blocos do CTL.
  $$(".st-ctl").forEach((btn) => (btn.onclick = () => {
    const p = cur(), fs = Number(btn.dataset.fs); if (!p || live.starting) return;
    const mask = Preset.readCtl(p.bytes)[fs];
    if (!mask) return toast("Este CTL não liga nenhum bloco neste preset (configure no Editor, em CTL).", true);
    let b = p.bytes;
    for (const k of Preset.ctlBlocks(mask)) b = Preset.writeBlock(b, k, { active: !Preset.readBlock(b, k).active });
    stage.ctlOn[fs] = !stage.ctlOn[fs];
    setBytes(p, b);
    renderAll();
  }));
  $("#stTap").onclick = () => {
    const b = $("#stTap"); b.classList.remove("flash"); void b.offsetWidth; b.classList.add("flash");
    tap();
  };
  $("#stPrev").onclick = () => stepSlot(-1);
  $("#stNext").onclick = () => stepSlot(1);
  // deslizar o dedo sobre o nome do preset troca de preset
  let swipeX = null;
  $("#stPreset").addEventListener("pointerdown", (e) => { swipeX = e.clientX; });
  $("#stPreset").addEventListener("pointerup", (e) => {
    if (swipeX == null) return;
    const dx = e.clientX - swipeX; swipeX = null;
    if (Math.abs(dx) > 60) stepSlot(dx < 0 ? 1 : -1);
  });
  $("#stUsb").onclick = () => connectWith("usb");
  $("#stBle").onclick = () => connectWith("ble");
  $("#stFull").onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast("Este navegador não deixou entrar em tela cheia.", true));
  };
  $("#stExit").onclick = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); showView("viewEditor"); };
  // tela sempre acesa enquanto o modo ao vivo esta aberto (onde o navegador permite)
  async function keepAwake(on) {
    try {
      if (on && !stage.wake && navigator.wakeLock && document.visibilityState === "visible") {
        stage.wake = await navigator.wakeLock.request("screen");
        stage.wake.addEventListener("release", () => { stage.wake = null; });
      } else if (!on && stage.wake) { await stage.wake.release(); stage.wake = null; }
    } catch (e) { console.warn("[ao vivo] tela acesa indisponível", e); }
  }
  document.addEventListener("visibilitychange", () => { if (inStage()) keepAwake(true); });

  // ---------- telas ----------
  function showView(id) {
    document.body.dataset.view = id;
    $$(".views button").forEach((b) => b.classList.toggle("active", b.dataset.view === id));
    $$(".view").forEach((v) => v.classList.toggle("active", v.id === id));
    if (id === "viewLibrary") renderBulk();
    keepAwake(id === "viewStage");
    renderStage();
  }
  $$(".views button").forEach((b) => (b.onclick = () => showView(b.dataset.view)));
  document.addEventListener("click", (e) => { const a = e.target.closest("[data-goto]"); if (a) { e.preventDefault(); showView(a.dataset.goto); } });

  // ---------- teclado ----------
  // 1..0 liga/desliga blocos, espaco = tap, PgUp/PgDn troca de preset, Ctrl/Cmd+Z desfaz.
  document.addEventListener("keydown", (e) => {
    const typing = e.target.matches("input:not([type=range]):not([type=checkbox]):not([type=radio]), select, textarea") || $("#saveDlg").open || $("#bankDlg").open;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); undo(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey || !(inStage() || $("#viewEditor").classList.contains("active"))) return;
    // setas ← → trocam de preset (no ao vivo tambem ↑ ↓; pedais de virar pagina mandam setas ou
    // PgUp/PgDn). Com um controle deslizante em foco, as setas continuam mexendo nele.
    const arrowsFree = inStage() || !e.target.closest("input, select, textarea, .knob, .fxitems");
    const prev = e.key === "PageUp" || (arrowsFree && e.key === "ArrowLeft") || (inStage() && e.key === "ArrowUp");
    const next = e.key === "PageDown" || (arrowsFree && e.key === "ArrowRight") || (inStage() && e.key === "ArrowDown");
    if (prev) { e.preventDefault(); stepSlot(-1); }
    else if (next) { e.preventDefault(); stepSlot(1); }
    else if (e.key === " " && cur()) { e.preventDefault(); tap(); }
    else if (/^[0-9]$/.test(e.key) && cur()) { const k = KEY_BLOCKS[(Number(e.key) + 9) % 10]; S.block = k; toggleBlock(k); }
  });

  // ---------- tema ----------
  const THEMES = [["", "automático"], ["light", "claro"], ["dark", "escuro"]];
  function applyTheme(t) {
    if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    $("#btnTheme").title = `Tema: ${THEMES.find(([k]) => k === t)[1]} (clique para trocar)`;
    try { t ? localStorage.setItem("tema", t) : localStorage.removeItem("tema"); } catch (e) {}
  }
  $("#btnTheme").onclick = () => {
    const c = document.documentElement.dataset.theme || "";
    applyTheme(THEMES[(THEMES.findIndex(([k]) => k === c) + 1) % THEMES.length][0]);
  };
  applyTheme(document.documentElement.dataset.theme || "");

  function renderAll() {
    renderTable(); renderEditor(); renderBanks(); renderPicker(); renderStage();
    if ($("#viewLibrary").classList.contains("active")) renderBulk();
    ensureLive();
  }
  window.addEventListener("beforeunload", (e) => { if (S.presets.some(isDirty)) { e.preventDefault(); e.returnValue = ""; } });
  // Sem Web MIDI / Web Bluetooth os botoes ficam inativos; no celular nao ha "title" (hover),
  // entao o motivo aparece no cartao de conexao.
  const noMidi = !navigator.requestMIDIAccess, noBle = !navigator.bluetooth;
  if (noMidi) { $("#btnConnect").disabled = true; $("#btnConnect").title = "Este navegador não tem Web MIDI (use Chrome ou Edge)"; }
  if (noBle) { $("#btnConnectBle").disabled = true; $("#btnConnectBle").title = "Este navegador não tem Web Bluetooth (use Chrome ou Edge)"; }
  if (noMidi || noBle) {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const what = noMidi && noBle ? "USB nem Bluetooth" : noMidi ? "USB (Web MIDI)" : "Bluetooth (Web Bluetooth)";
    $("#noSupport").innerHTML = ios
      ? `<b>Este navegador não conecta por ${what}.</b> No iPhone e no iPad todos os navegadores (Safari, Chrome, Edge) usam o motor do Safari, que não tem Web MIDI nem Web Bluetooth. Use o <b>Chrome</b> ou o <b>Edge</b> num computador (Mac ou Windows) ou num celular <b>Android</b>. No iPhone, o navegador gratuito <b>Bluefy</b> tem Web Bluetooth e pode conectar por Bluetooth (ainda não testado).`
      : `<b>Este navegador não conecta por ${what}.</b> Use o <b>Chrome</b> ou o <b>Edge</b> atualizados (no computador ou no Android).`;
    $("#noSupport").hidden = false;
  }
  ChocoUI.init({ toast, fail, progress, names: () => S.devNames, device: () => Device.device() });
  renderAll();
})().catch((e) => { console.error(e); alert("Erro ao iniciar o editor: " + e.message); });
