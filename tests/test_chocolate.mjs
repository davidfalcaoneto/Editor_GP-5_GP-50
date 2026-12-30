// node tests/test_chocolate.mjs — foot controller Chocolate Plus: mensagens, botoes e gravacao contra um foot simulado
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const lib = (f) => readFileSync(join(here, "../app/lib", f), "utf8");
const hex = (a) => Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
const plain = (o) => JSON.parse(JSON.stringify(o));

function load(navigator = {}) {
  const ctx = { console, setTimeout, clearTimeout, performance, navigator };
  ctx.self = ctx;
  vm.createContext(ctx);
  for (const f of ["prst.js", "webmidi_device.js", "chocolate.js"]) vm.runInContext(lib(f), ctx);
  return ctx;
}

// ---- foot simulado: identifica-se, le e grava a memoria e confirma como o aparelho ----
function fakeFoot({ name = "FootCtrlPlus_012", stuck = -1 } = {}) {
  const mem = new Uint8Array(23646), writes = [], asked = { gp: 0 };
  mem.forEach((_, i) => (mem[i] = (i * 7) % 251)); // conteudo qualquer, para ver se o resto e preservado
  mem[23639] = 1;
  let C;
  const input = { name: "SINCO", onmidimessage: null }, gpIn = { name: "GP-50", onmidimessage: null };
  const emit = (msg) => setTimeout(() => input.onmidimessage && input.onmidimessage({ data: Uint8Array.from(msg) }), 0);
  const output = { name: "SINCO", send(msg) {
    msg = Array.from(msg);
    if (msg[3] === 0x45) return emit([0xf0, 0, 0x32, 0x45, 0x58, 1, 0, 0, ...C.pack7([...name].map((c) => c.charCodeAt(0))), 0, 0xf7]);
    const addr = msg[9] | (msg[10] << 7) | (msg[11] << 14), len = (msg[13] | (msg[14] << 7) | (msg[15] << 14)) >> 4;
    if (msg[3] === 0x0d) {
      const data = Array.from(mem.slice(addr, addr + len)), w = C.writeRequest(addr, data);
      w[3] = 0x0d;
      return emit(w);
    }
    const body = C.unpack7(msg.slice(17, -1)), data = body.slice(0, len);
    if (body[len] !== C.checksum(addr, len, data)) return;
    writes.push({ addr, len });
    data.forEach((b, i) => { if (addr + i !== stuck) mem[addr + i] = b; });
    emit([0xf0, 0, 0x32, 1, 8, 0, 0, 0, 0, 0x7f, 1, 0xf7]);
  } };
  const gpOut = { name: "GP-50", send() { asked.gp++; } };
  const access = { inputs: new Map([["g", gpIn], ["s", input]]), outputs: new Map([["g", gpOut], ["s", output]]) };
  const ctx = load({ requestMIDIAccess: async () => access });
  C = ctx.Chocolate._codec;
  return { ctx, X: ctx.Chocolate, mem, writes, asked, emit };
}

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok  ", name); };

await test("mensagens iguais as capturadas do app oficial", () => {
  const C = load().Chocolate._codec;
  // capturas publicadas em OpenChocolate (MIDI-protocol-spec.md)
  assert.equal(hex(C.readRequest(0, 1009)), "f000320d410000000200000000107e00000700f7");
  assert.equal(hex(C.readRequest(1009, 1009)), "f000320d410000000271070000107e00001300f7");
  assert.equal(hex(C.writeRequest(0, [3])), "f000320949000000020000000010000000036e03f7");
  assert.equal(hex(C.writeRequest(0, [12])), "f0003209490000000200000000100000000c5c03f7");
  assert.equal(hex(C.readRequest(23207, 439)).slice(26, 34), "70360000");
});

await test("SysEx das acoes iguais as da lista publica para GP-5/GP-50", () => {
  const { Chocolate: X } = load();
  assert.equal(hex(X.toSysex({ type: "preset", slot: 0 })), "f0060c000100000006010104030000000000000000f7");
  assert.equal(hex(X.toSysex({ type: "preset", slot: 99 })), "f00003000100000006010104030603000000000000f7");
  assert.equal(hex(X.toSysex({ type: "block", block: 2, on: true })), "f0030a00010000000a0101040900020000000000000001000000000000f7");
  assert.equal(hex(X.toSysex({ type: "block", block: 9, on: false })), "f0080100010000000a0101040900090000000000000000000000000000f7");
});

await test("cada tipo de botao vai para a memoria e volta igual, sem mexer nos vizinhos", () => {
  const { Chocolate: X } = load();
  const base = new Uint8Array(X.SIZE).fill(0x55);
  const cases = [
    { tap: { type: "preset", slot: 42 }, hold: null },
    { tap: { type: "preset", slot: 1 }, hold: { type: "block", block: 7, on: false } },
    { tap: null, hold: { type: "preset", slot: 99 } },
    { tap: { type: "toggle", block: 9, first: false }, hold: null },
    { tap: { type: "boost", a: 80, b: 60 }, hold: null },
    { tap: { type: "volume", value: 100 }, hold: { type: "volume", value: 0 } },
    { tap: { type: "bpm", value: 300 }, hold: { type: "bpm", value: 40 } },
    { tap: null, hold: null },
  ];
  for (const [g, s] of [[0, 0], [3, 2], [7, 3]]) for (const c of cases) {
    const m = X.writeSwitch(base, g, s, c), a = X._codec.recAddr(g, s);
    assert.deepEqual(plain(X.readSwitch(m, g, s)), c);
    assert.ok(m.every((v, i) => (i >= a && i < a + 417) || v === 0x55));
  }
});

await test("funcao feita em outro app e reconhecida como outra e preservada", () => {
  const { Chocolate: X } = load();
  const m = new Uint8Array(X.SIZE), a = X._codec.recAddr(0, 0);
  m.set([0, 1, 0, 1, 25, 127], a); // CC 25
  const sw = X.readSwitch(m, 0, 0);
  assert.equal(sw.tap.type, "other");
  assert.deepEqual([...X.writeSwitch(m, 0, 0, sw)], [...m]);
});

await test("botoes em CC sao entendidos e convertidos para SysEx sem mudar a funcao", () => {
  const { Chocolate: X } = load();
  const m = new Uint8Array(X.SIZE), a = X._codec.recAddr(0, 2);
  // como num Chocolate Plus de verdade (firmware 012): pisar = CC0 13; segurar = CC73 0 + CC74 40
  m.set([4, 1, 0, 1, 0, 13], a); m.set([1, 0, 1, 73, 0, 1, 0, 1, 74, 40], a + 81);
  m.set([0, 1, 0, 1, 25, 127], X._codec.recAddr(0, 3)); // sem equivalente: fica como esta
  assert.deepEqual(plain(X.readSwitch(m, 0, 2)), { tap: { type: "preset", slot: 13, cc: true }, hold: { type: "bpm", value: 40, cc: true } });
  assert.deepEqual(plain(X.countCc(m)), { known: 1, other: 1 });
  const c = X.convertCc(m);
  assert.deepEqual(plain(X.readSwitch(c, 0, 2)), { tap: { type: "preset", slot: 13 }, hold: { type: "bpm", value: 40 } });
  assert.deepEqual(plain(X.countCc(c)), { known: 0, other: 1 });
  const d = X._codec.recAddr(0, 3);
  assert.deepEqual([...c.slice(d, d + 417)], [...m.slice(d, d + 417)]);
});

await test("gravacoes pequenas, sem atravessar nem cobrir paginas de 256 bytes", () => {
  const { Chocolate: X } = load();
  const from = new Uint8Array(X.SIZE), to = new Uint8Array(X.SIZE).fill(1), done = Uint8Array.from(from);
  for (const w of X._codec.planWrites(from, to)) {
    assert.ok(w.data.length <= 128);
    assert.equal(Math.floor(w.addr / 256), Math.floor((w.addr + w.data.length - 1) / 256));
    done.set(w.data, w.addr);
  }
  assert.deepEqual([...done], [...to]);
  assert.equal(X._codec.planWrites(to, to).length, 0);
});

await test("conecta, le, grava so a diferenca e confere", async () => {
  const f = fakeFoot(), before = Uint8Array.from(f.mem);
  assert.deepEqual(plain(await f.X.connect()), { firmware: "012" });
  assert.equal(f.asked.gp, 0); // nunca manda nada para a pedaleira
  const mem = await f.X.readAll();
  assert.deepEqual([...mem], [...before]);
  const to = f.X.writeGlobals(f.X.writeSwitch(mem, 1, 2, { tap: { type: "preset", slot: 7 }, hold: null }), 2);
  const back = await f.X.writeAll(mem, to);
  assert.deepEqual([...back], [...to]);
  const a = f.X._codec.recAddr(1, 2);
  assert.ok(f.writes.every((w) => (w.addr >= a && w.addr + w.len <= a + 417) || [0, 23639, 23640].includes(w.addr)));
  const got = []; f.X.onPress = (m) => got.push(m);
  f.emit(f.X.toSysex({ type: "preset", slot: 7 }));
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(plain(f.X.fromSysex(got[0])), { type: "preset", slot: 7 });
});

await test("avisa quando o foot nao guardou, e recusa o Chocolate comum", async () => {
  const f = fakeFoot({ stuck: 93 });
  await f.X.connect();
  const mem = await f.X.readAll(), to = Uint8Array.from(mem);
  to[93] = mem[93] ^ 1;
  await assert.rejects(f.X.writeAll(mem, to), /não guardou tudo/);
  await assert.rejects(fakeFoot({ name: "FootCtrl_051" }).X.connect(), /sem Plus/);
});

console.log(`\n${passed} testes ok`);
