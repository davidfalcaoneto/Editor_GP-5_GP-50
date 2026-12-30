"use strict";
/*
 * chocolate.js — le e grava a configuracao do foot controller M-Vave Chocolate Plus
 * (FootCtrlPlus) pelo USB (Web MIDI), e traduz os botoes para acoes da GP-5/GP-50.
 *
 * Protocolo (documentado pela comunidade; implementacao propria):
 *   github.com/majabojarska/OpenChocolate   mapa da memoria e capturas do app oficial
 *   github.com/jones12ax7/chocolate-cli     formato das mensagens, checksum e o defeito da flash
 *   dtnprt.github.io/chocolate              formato do SysEx guardado em cada botao
 *
 * Mensagem: F0 00 32 | tipo | c n 00 00 02 | endereco | tamanho<<4 | dados+checksum | F7
 *   tipo 0D = leitura, 09 = gravacao, 01 = confirmacao, 45 = identificacao
 *   V = 8 + bytes de dados na mensagem; c = 1 | (V & 15) << 3; n = V >> 4 (leitura: 41 00)
 *   endereco e tamanho: 4 bytes de 7 bits, menor primeiro
 *   dados+checksum: fluxo continuo de bits, 7 por byte, menor primeiro
 *
 * Defeito do aparelho: uma pagina de 256 bytes da flash coberta INTEIRA por uma gravacao
 * nao e apagada antes (depois de religar, os bits se misturam). Por isso cada gravacao
 * leva no maximo 128 bytes e nunca atravessa a fronteira de uma pagina.
 */
(function (root) {
  const SIZE = 23646, READ_CHUNK = 1009, WRITE_CHUNK = 128, PAGE = 256;
  const GROUPS = 8, SWITCHES = 4, REC = 417, REC0 = 93;
  const OFF = { mode: 0, maxGroup: 23639, group: 23640 };
  const MODE_ADVANCED = 3;                       // "Advanced Custom Mode"
  const STEP = { single: 0, alternate: 1, shortLong: 4 }; // comportamento do botao
  const BANK = [1, 81], SYSEX = [161, 289], SYSEX_LEN = 128, TYPE_SYSEX = 4, TYPE_CC = 1;
  const REPLY_MS = 2500, ID_MS = 500;
  const ID_REQUEST = [0xf0, 0x00, 0x32, 0x45, 0x00, 0x00, 0x00, 0x40, 0x7f, 0xf7];
  const recAddr = (g, s) => REC0 + REC * (SWITCHES * g + s);

  // ---------- mensagens ----------
  const int7 = (v) => [v & 0x7f, (v >> 7) & 0x7f, (v >> 14) & 0x7f, (v >> 21) & 0x7f];
  const from7 = (b, i) => b[i] | (b[i + 1] << 7) | (b[i + 2] << 14) | (b[i + 3] << 21);
  function pack7(bytes) {
    const out = []; let acc = 0, n = 0;
    for (const b of bytes) { acc |= b << n; n += 8; while (n >= 7) { out.push(acc & 0x7f); acc >>= 7; n -= 7; } }
    if (n) out.push(acc & 0x7f);
    return out;
  }
  function unpack7(bytes) {
    const out = []; let acc = 0, n = 0;
    for (const b of bytes) { acc |= b << n; n += 7; if (n >= 8) { out.push(acc & 0xff); acc >>= 8; n -= 8; } }
    return out;
  }
  const byteSum = (v) => (v & 0xff) + ((v >> 8) & 0xff) + ((v >> 16) & 0xff);
  const checksum = (addr, len, data = []) => (0xfb - byteSum(addr) - byteSum(len) - data.reduce((a, b) => a + b, 0)) & 0xff;
  function frame(type, addr, len, data) {
    const v = 8 + data.length;
    const cn = type === 0x0d && !data.length ? [0x41, 0x00] : [1 | ((v & 15) << 3), v >> 4];
    return [0xf0, 0x00, 0x32, type, ...cn, 0x00, 0x00, 0x02, ...int7(addr), ...int7(len << 4),
      ...pack7([...data, checksum(addr, len, data)]), 0xf7];
  }
  const readRequest = (addr, len) => frame(0x0d, addr, len, []);
  const writeRequest = (addr, data) => frame(0x09, addr, data.length, Array.from(data));
  // -> {type:"id"|"ack"|"data", ...} ou null se nao for do Chocolate
  function parse(msg) {
    if (msg[0] !== 0xf0 || msg[1] !== 0x00 || msg[2] !== 0x32 || msg[msg.length - 1] !== 0xf7) return null;
    if (msg[3] === 0x45) return { type: "id", ...identity(msg) };
    if (msg[3] === 0x01) return { type: "ack" };
    if (msg[3] !== 0x0d || msg.length < 19) return null;
    const addr = from7(msg, 9), len = from7(msg, 13) >> 4;
    const body = unpack7(msg.slice(17, -1));
    const data = body.slice(0, len);
    return { type: "data", addr, len, data, ok: data.length === len && body[len] === checksum(addr, len, data) };
  }
  // O nome vem em texto dentro do fluxo de 7 bits; o alinhamento exato nao esta
  // documentado, entao procura em todos.
  function identity(msg) {
    const bits = msg.slice(4, -1).flatMap((b) => [0, 1, 2, 3, 4, 5, 6].map((i) => (b >> i) & 1));
    for (let o = 0; o < 8; o++) {
      let s = "";
      for (let i = o; i + 8 <= bits.length; i += 8) s += String.fromCharCode(bits.slice(i, i + 8).reduce((a, b, k) => a | (b << k), 0));
      const m = /(FootCtrl(?:Plus)?)_(\d+)/.exec(s);
      if (m) return { model: m[1], firmware: m[2] };
    }
    return { model: null, firmware: null };
  }

  // Trechos que mudaram, em pedacos que a flash aguenta (ver o topo do arquivo).
  function planWrites(from, to) {
    const out = [];
    for (let i = 0; i < SIZE;) {
      if (from[i] === to[i]) { i++; continue; }
      const limit = Math.min(i + WRITE_CHUNK, (Math.floor(i / PAGE) + 1) * PAGE, SIZE);
      let end = i + 1;
      for (let j = i + 1; j < limit; j++) if (from[j] !== to[j]) end = j + 1;
      out.push({ addr: i, data: Array.from(to.slice(i, end)) });
      i = end;
    }
    return out;
  }

  // ---------- acoes dos botoes ----------
  // Acao simples: {type:"preset",slot} | {type:"block",block,on} | {type:"volume",value}
  // | {type:"bpm",value}. cc: true = lida de comandos CC (funcionam por cabo, nao por Bluetooth).
  // Botao: {tap, hold}; tap tambem pode ser {type:"toggle",block,first} ou
  // {type:"boost",a,b}, que alternam entre duas mensagens a cada pisada.
  // O Chocolate manda UMA SysEx por evento; por Bluetooth a pedaleira so aceita SysEx.
  const u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
  const edit = (payload) => root.WebMidiDevice._codec.buildEdit(payload);
  function toSysex(a) {
    if (a.type === "preset") return edit([0x11, 0x43, ...u32(a.slot)]);
    if (a.type === "block") return edit([0x11, 0x49, ...u32(a.block), ...u32(a.on ? 1 : 0)]);
    if (a.type === "volume") return edit([0x11, 0x42, 0x01, 0x20, 0x00, 0x00, ...u32(a.value)]);
    if (a.type === "bpm") return edit([0x11, 0x42, 0x02, 0x20, 0x04, 0x00, ...u32(a.value)]);
    throw new Error(`ação desconhecida: ${a.type}`);
  }
  const bpmOk = (v) => v >= 40 && v <= 300;
  // CC da lista MIDI da Valeton: 0 = preset, 7 = volume do preset, 73/74 = BPM (128 x MSB + LSB).
  function fromCc(rows) {
    if (rows.some((r) => r[2] !== TYPE_CC)) return null;
    const cc = rows.map((r) => r[3]).join(), v = rows.map((r) => r[4]);
    if (cc === "0" && v[0] <= 99) return { type: "preset", slot: v[0], cc: true };
    if (cc === "7" && v[0] <= 100) return { type: "volume", value: v[0], cc: true };
    if (cc === "73,74" && bpmOk(v[0] * 128 + v[1])) return { type: "bpm", value: v[0] * 128 + v[1], cc: true };
    return null;
  }
  function fromSysex(msg) {
    msg = Array.from(msg);
    if (msg.length < 12 || msg[0] !== 0xf0 || msg[msg.length - 1] !== 0xf7) return null;
    const p = root.WebMidiDevice._codec.nibDecode(msg.slice(1, -1)).slice(4);
    let a = null;
    if (p[1] === 0x43) a = { type: "preset", slot: p[2] };
    else if (p[1] === 0x49) a = { type: "block", block: p[2], on: !!p[6] };
    else if (p[1] === 0x42 && p[2] === 0x01) a = { type: "volume", value: p[6] };
    else if (p[1] === 0x42 && p[2] === 0x02) a = { type: "bpm", value: p[6] | (p[7] << 8) };
    if (!a || (a.type === "volume" && a.value > 100) || (a.type === "bpm" && !bpmOk(a.value)) || (a.slot > 99) || (a.block > 9)) return null;
    return toSysex(a).join() === msg.join() ? a : null; // so reconhece o que sabe reescrever igual
  }

  function readBank(rec, b) { // -> null (vazio) | acao | {type:"other"}
    const rows = Array.from({ length: 16 }, (_, i) => rec.slice(BANK[b] + i * 5, BANK[b] + i * 5 + 5)).filter((r) => r[0] === 1);
    if (!rows.length) return null;
    if (rows.length > 1 || rows[0][2] !== TYPE_SYSEX) return fromCc(rows) || { type: "other" };
    const n = rec[SYSEX[b]];
    return fromSysex(rec.slice(SYSEX[b] + 1, SYSEX[b] + 1 + Math.min(n, SYSEX_LEN - 1))) || { type: "other" };
  }
  function readSwitch(mem, g, s) {
    const rec = Array.from(mem.slice(recAddr(g, s), recAddr(g, s) + REC));
    const a = readBank(rec, 0), b = readBank(rec, 1), other = { tap: { type: "other" }, hold: null };
    if (rec[0] === STEP.single) return a && a.type === "other" ? other : { tap: a, hold: null };
    if ((a && a.type === "other") || (b && b.type === "other")) return other;
    if (rec[0] === STEP.shortLong) return { tap: a, hold: b };
    if (rec[0] === STEP.alternate) {
      if (!a && !b) return { tap: null, hold: null };
      if (a && b && a.type === "block" && b.type === "block" && a.block === b.block && a.on !== b.on) return { tap: { type: "toggle", block: a.block, first: a.on }, hold: null };
      if (a && b && a.type === "volume" && b.type === "volume") return { tap: { type: "boost", a: a.value, b: b.value, ...(a.cc || b.cc ? { cc: true } : {}) }, hold: null };
    }
    return other;
  }
  // Escreve o botao em uma copia da memoria. "other" fica como esta no aparelho.
  function writeSwitch(mem, g, s, sw) {
    const out = Uint8Array.from(mem);
    if (sw.tap && sw.tap.type === "other") return out;
    const t = sw.tap;
    let step = sw.hold ? STEP.shortLong : STEP.single, banks = [t, sw.hold];
    if (t && t.type === "toggle") { step = STEP.alternate; banks = [{ type: "block", block: t.block, on: t.first }, { type: "block", block: t.block, on: !t.first }]; }
    if (t && t.type === "boost") { step = STEP.alternate; banks = [{ type: "volume", value: t.a }, { type: "volume", value: t.b }]; }
    const rec = new Uint8Array(REC);
    rec[0] = step;
    banks.forEach((a, b) => {
      if (!a) return;
      const msg = toSysex(a);
      rec.set([1, 0, TYPE_SYSEX, 0, 0], BANK[b]);
      rec[SYSEX[b]] = msg.length;
      rec.set(msg, SYSEX[b] + 1);
    });
    out.set(rec, recAddr(g, s));
    return out;
  }
  // Botoes em CC que este editor entende, e a troca deles por SysEx (mesma funcao, serve por Bluetooth).
  const eachSwitch = (fn) => { for (let g = 0; g < GROUPS; g++) for (let s = 0; s < SWITCHES; s++) fn(g, s); };
  const usesCc = (sw) => !!((sw.tap && (sw.tap.cc || sw.tap.type === "other")) || (sw.hold && sw.hold.cc));
  function countCc(mem) { // so os grupos em uso
    const r = { known: 0, other: 0 };
    eachSwitch((g, s) => {
      const sw = readSwitch(mem, g, s);
      if (g < readGroupCount(mem) && usesCc(sw)) r[sw.tap && sw.tap.type === "other" ? "other" : "known"]++;
    });
    return r;
  }
  function convertCc(mem) {
    let out = mem;
    eachSwitch((g, s) => { const sw = readSwitch(mem, g, s); if (usesCc(sw)) out = writeSwitch(out, g, s, sw); });
    return Uint8Array.from(out);
  }
  const readGroupCount = (mem) => Math.min(GROUPS, mem[OFF.maxGroup] + 1);
  // Modo avancado, quantidade de grupos e o foot comecando no grupo 1.
  function writeGlobals(mem, groups) {
    const out = Uint8Array.from(mem);
    out[OFF.mode] = MODE_ADVANCED; out[OFF.maxGroup] = groups - 1; out[OFF.group] = 0;
    return out;
  }
  const isAdvanced = (mem) => mem[OFF.mode] === MODE_ADVANCED;

  // ---------- conexao ----------
  let io = null, waiting = null, chain = Promise.resolve();
  const NOT_FOOT = /GP-?50?\b|IAC|FLOW 8/i, LIKELY = /sinco|footctrl|chocolate|usb composite/i;

  function onMessage(input, data) {
    const msg = Array.from(data), p = parse(msg);
    if (waiting && p && waiting.accept(p, input)) return;
    // o que o foot manda ao ser pisado (para o teste dos botoes)
    if (io && input === io.input && !p && API.onPress) API.onPress(msg);
  }
  function ask(output, msg, accept, ms) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { waiting = null; reject(new Error("O Chocolate Plus não respondeu.")); }, ms);
      waiting = { accept: (p, input) => { if (!accept(p)) return false; clearTimeout(timer); waiting = null; resolve({ ...p, input }); return true; } };
      try { output.send(msg); } catch (e) { clearTimeout(timer); waiting = null; reject(e); }
    });
  }
  const serialize = (fn) => { const run = chain.then(fn, fn); chain = run.catch(() => {}); return run; };

  // O nome da porta USB nao diz o modelo: pergunta a cada porta quem e.
  async function connect() {
    if (!root.navigator || !root.navigator.requestMIDIAccess) throw new Error("Este navegador não tem Web MIDI (use Chrome ou Edge no computador).");
    disconnect();
    const access = await root.navigator.requestMIDIAccess({ sysex: true });
    const inputs = [...access.inputs.values()];
    inputs.forEach((i) => { i.onmidimessage = (e) => onMessage(i, e.data); });
    const release = (keep) => inputs.forEach((i) => { if (i !== keep) i.onmidimessage = null; });
    const outs = [...access.outputs.values()].filter((o) => !NOT_FOOT.test(o.name || ""));
    outs.sort((a, b) => LIKELY.test(b.name || "") - LIKELY.test(a.name || ""));
    let classic = false;
    for (const output of outs) {
      const id = await serialize(() => ask(output, ID_REQUEST, (p) => p.type === "id" && p.model, ID_MS)).catch(() => null);
      if (!id) continue;
      if (id.model !== "FootCtrlPlus") { classic = true; continue; } // memoria diferente: gravar aqui estragaria a configuracao
      release(id.input);
      io = { input: id.input, output, firmware: id.firmware };
      access.onstatechange = (e) => { if (io && e.port.state === "disconnected" && (e.port === io.input || e.port === io.output)) { disconnect(); if (API.onDisconnect) API.onDisconnect(); } };
      return { firmware: id.firmware };
    }
    release(null);
    throw new Error(classic ? "Este é o Chocolate comum (sem Plus). A memória dele é diferente e este editor ainda não o configura."
      : "Não achei o Chocolate Plus. Deixe a chave lateral em U, use um cabo USB de dados na porta USB-C dele e feche o MidiSuite/CubeSuite.");
  }
  function disconnect() { if (io) io.input.onmidimessage = null; io = null; }
  const ready = () => { if (!io) throw new Error("Chocolate Plus não conectado."); return io; };

  function readAll(onProgress = () => {}) {
    return serialize(async () => {
      const mem = new Uint8Array(SIZE);
      for (let a = 0; a < SIZE; a += READ_CHUNK) {
        const n = Math.min(READ_CHUNK, SIZE - a);
        onProgress(a, SIZE);
        let r = null;
        for (let t = 0; t < 2 && !(r && r.ok); t++) r = await ask(ready().output, readRequest(a, n), (p) => p.type === "data" && p.addr === a && p.len === n, REPLY_MS).catch(() => null);
        if (!r || !r.ok) throw new Error(`A leitura do Chocolate Plus falhou no endereço ${a}. Nada foi alterado.`);
        mem.set(r.data, a);
      }
      onProgress(SIZE, SIZE);
      return mem;
    });
  }
  // Grava so o que mudou e rele tudo. Devolve a memoria relida; lanca erro se diferir.
  async function writeAll(from, to, onProgress = () => {}) {
    if (from.length !== SIZE || to.length !== SIZE) throw new Error("Configuração com tamanho errado: nada foi gravado.");
    const plan = planWrites(from, to);
    await serialize(async () => {
      for (let i = 0; i < plan.length; i++) {
        onProgress(i, plan.length);
        await ask(ready().output, writeRequest(plan[i].addr, plan[i].data), (p) => p.type === "ack", REPLY_MS);
      }
    });
    const back = await readAll();
    const bad = planWrites(back, to);
    if (bad.length) throw new Error(`O Chocolate Plus não guardou tudo (${bad.length} trecho(s) diferente(s)). Use "Voltar ao que era" e tente de novo.`);
    return back;
  }

  const API = {
    SIZE, GROUPS, SWITCHES, connect, disconnect, isConnected: () => !!io, readAll, writeAll,
    readSwitch, writeSwitch, readGroupCount, writeGlobals, isAdvanced, countCc, convertCc, toSysex, fromSysex,
    onPress: null, onDisconnect: null,
    _codec: { pack7, unpack7, readRequest, writeRequest, parse, planWrites, recAddr, checksum, ID_REQUEST },
  };
  root.Chocolate = API;
})(typeof self !== "undefined" ? self : this);
