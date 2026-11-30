"use strict";
/* rig.js — desenho do amplificador (cabeçote) sobre o gabinete (caixa) do preset.
 *
 * Nada de logotipos: so as cores e o acabamento tipicos da familia que inspirou cada
 * modelo (tweed, blackface, painel dourado, laranja, painel azul...). O gabinete segue o
 * numero e o tamanho dos falantes do nome do modelo (1x8, 1x12, 2x12, 4x10, 4x12).
 *
 *   Rig.svg({ amp: {label, origin, on}, cab: {label, origin, on}, capture: true|false })
 */
(function (root) {
  // familia -> visual. tolex = revestimento; panel = painel de controles; grille = tela.
  const STYLES = {
    blackface: { tolex: "#1c1c1f", panel: "#151515", edge: "#c9ccd1", grille: "#b4b8bf", kind: "sparkle", piping: "#d4d4d4", knob: "#f1f1f1" },
    tweed: { tolex: "#c9a865", tweed: true, panel: "#c4c8cd", edge: "#8a8f96", grille: "#6e3b29", kind: "cloth", piping: "#3d2a19", knob: "#2b2b2b" },
    vox: { tolex: "#1e1e1e", panel: "#8a5a34", edge: "#c99a5b", grille: "#5d3c27", kind: "diamond", piping: "#c9a24a", knob: "#2a2a2a" },
    jc: { tolex: "#202020", panel: "#c3c7cc", edge: "#8d939a", grille: "#2b2b2b", kind: "mesh", piping: "#9aa0a8", knob: "#1d1d1d" },
    marshall: { tolex: "#171717", panel: "#cfa63c", edge: "#8f7020", grille: "#2b2a25", kind: "weave", piping: "#e9e6dc", knob: "#151515" },
    mesa: { tolex: "#141414", panel: "#1e1e1e", edge: "#5b5b5b", grille: "#8f959d", kind: "plate", piping: "#3c3c3c", knob: "#dedede" },
    soldano: { tolex: "#121212", panel: "#d8dbe0", edge: "#8d939a", grille: "#232323", kind: "weave", piping: "#5a5a5a", knob: "#151515" },
    orange: { tolex: "#e9761f", panel: "#efe6d1", edge: "#b9a986", grille: "#d6c7a2", kind: "weave", piping: "#f3e9d4", knob: "#151515" },
    engl: { tolex: "#151515", panel: "#babec4", edge: "#7b8088", grille: "#232323", kind: "mesh", piping: "#c0262d", knob: "#151515" },
    diezel: { tolex: "#121212", panel: "#2a5bb0", edge: "#173a78", grille: "#1f1f1f", kind: "mesh", piping: "#3a3a3a", knob: "#e2e2e2" },
    bogner: { tolex: "#1a1a1a", panel: "#262626", edge: "#555", grille: "#b9aa8b", kind: "weave", piping: "#a51d26", knob: "#e2e2e2" },
    peavey: { tolex: "#151515", panel: "#9ea3a9", edge: "#6a6f75", grille: "#202020", kind: "mesh", piping: "#555", knob: "#151515" },
    friedman: { tolex: "#141414", panel: "#1b1b1b", edge: "#cfa63c", grille: "#c4b488", kind: "weave", piping: "#cfa63c", knob: "#e9e3cf" },
    matchless: { tolex: "#161616", panel: "#1b1b1b", edge: "#bdbdbd", grille: "#dad4c3", kind: "weave", piping: "#ececec", knob: "#e9e9e9" },
    badcat: { tolex: "#171717", panel: "#d1cab6", edge: "#9c947d", grille: "#3b3b3b", kind: "weave", piping: "#e1dac5", knob: "#151515" },
    supro: { tolex: "#4d6c8c", panel: "#d1d4d9", edge: "#8f959c", grille: "#2d2d2d", kind: "cloth", piping: "#e6e6e6", knob: "#151515" },
    drz: { tolex: "#1b1b1b", panel: "#cbced3", edge: "#8d939a", grille: "#9e917a", kind: "cloth", piping: "#dedede", knob: "#151515" },
    ampeg: { tolex: "#141414", panel: "#bbbfc5", edge: "#7d8289", grille: "#2a2a2a", kind: "mesh", piping: "#d0d0d0", knob: "#151515" },
    acoustic: { tolex: "#8c5c2c", wood: true, panel: "#2b2b2b", edge: "#5c3b1c", grille: "#3c2b1e", kind: "cloth", piping: "#5c3b1c", knob: "#d9d9d9" },
    ir: { tolex: "#26292e", panel: "#33373d", edge: "#555b63", grille: "#30343a", kind: "mesh", piping: "#6b7280", knob: "#ddd" },
    generic: { tolex: "#222", panel: "#3a3a3a", edge: "#666", grille: "#2e2e2e", kind: "mesh", piping: "#777", knob: "#ddd" },
  };
  // pelo nome do modelo (igual na GP-5 e na GP-50) e, se nao achar, pela origem
  const BY_LABEL = [
    [/^(tweedy|bellman|twd)/i, "tweed"], [/^dark/i, "blackface"], [/^foxy/i, "vox"], [/^j-120/i, "jc"],
    [/^match/i, "matchless"], [/^(l-star|mess|sup star)/i, "mesa"], [/^sup/i, "supro"], [/^uk/i, "marshall"],
    [/^solo/i, "soldano"], [/^z38/i, "drz"], [/^bad-kt/i, "badcat"], [/^juice/i, "orange"], [/^ev/i, "peavey"],
    [/^flagman/i, "friedman"], [/^(eagle|power)/i, "engl"], [/^dizz/i, "diezel"], [/^bog/i, "bogner"],
    [/^(classic bass|ampg)/i, "ampeg"], [/^ac\b|^ac pre/i, "acoustic"], [/^user ir/i, "ir"],
  ];
  const BY_ORIGIN = [
    [/tweed|5e3|5f6|champ/i, "tweed"], [/fender/i, "blackface"], [/vox/i, "vox"], [/roland|jc/i, "jc"],
    [/matchless/i, "matchless"], [/mesa/i, "mesa"], [/supro/i, "supro"], [/marshall/i, "marshall"],
    [/soldano/i, "soldano"], [/dr\. ?z/i, "drz"], [/badcat/i, "badcat"], [/orange/i, "orange"], [/peavey/i, "peavey"],
    [/friedman/i, "friedman"], [/engl/i, "engl"], [/diezel/i, "diezel"], [/bogner/i, "bogner"], [/ampeg/i, "ampeg"],
    [/aer|acoustic|dreadnought/i, "acoustic"],
  ];
  function family(label = "", origin = "") {
    for (const [re, f] of BY_LABEL) if (re.test(label)) return f;
    for (const [re, f] of BY_ORIGIN) if (re.test(origin)) return f;
    return "generic";
  }
  // "2x12" no nome -> 2 falantes de 12"
  function speakers(label = "", origin = "") {
    const m = /(\d)\s*x\s*(\d+)/i.exec(label) || /(\d)\s*x\s*(\d+)/i.exec(origin);
    return m ? { n: Number(m[1]), size: Number(m[2]) } : { n: 2, size: 12 };
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const DEFS = `<defs>
    <pattern id="rg-tweed" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill="#c9a865"/><rect width="3" height="6" fill="#b8924e"/><rect y="0" width="6" height="1" fill="#8a6a35" opacity=".35"/></pattern>
    <pattern id="rg-wood" width="40" height="8" patternUnits="userSpaceOnUse">
      <rect width="40" height="8" fill="#8c5c2c"/><path d="M0 3 Q10 1 20 3 T40 3" stroke="#6f4520" stroke-width="1" fill="none" opacity=".6"/></pattern>
    <radialGradient id="rg-skirt" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#f4f5f7"/><stop offset=".55" stop-color="#a7adb6"/><stop offset="1" stop-color="#5b616b"/></radialGradient>
    <radialGradient id="rg-cap" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#4a4e57"/><stop offset="1" stop-color="#0c0d10"/></radialGradient>
    <radialGradient id="rg-chrome" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#c5cad1"/><stop offset=".8" stop-color="#7d838c"/><stop offset="1" stop-color="#4b5058"/></radialGradient>
    <radialGradient id="rg-cone"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".35" stop-color="#000" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>`;

  // textura da tela ja com a cor (um <pattern> nao herda a cor de quem o usa)
  const TEX = {
    weave: (c) => `<pattern id="ID" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="${c}"/><path d="M0 0H2V2H0ZM2 2H4V4H2Z" fill="#000" opacity=".22"/></pattern>`,
    cloth: (c) => `<pattern id="ID" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="${c}"/><path d="M0 0H3V1H0Z" fill="#000" opacity=".18"/></pattern>`,
    mesh: (c) => `<pattern id="ID" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="${c}"/><circle cx="2" cy="2" r=".8" fill="#000" opacity=".45"/></pattern>`,
    sparkle: (c) => `<pattern id="ID" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="${c}"/><path d="M0 0L5 5M5 0L0 5" stroke="#6b7078" stroke-width=".6" opacity=".55"/></pattern>`,
    diamond: (c) => `<pattern id="ID" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${c}"/><path d="M5 0L10 5L5 10L0 5Z" fill="none" stroke="#2a1a10" stroke-width="1.2" opacity=".7"/></pattern>`,
    plate: (c) => `<pattern id="ID" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="${c}"/><path d="M2 4l4-2M8 10l4-2" stroke="#fff" stroke-width="1.6" opacity=".35" stroke-linecap="round"/></pattern>`,
  };
  const tex = (id, st) => (TEX[st.kind] || TEX.mesh)(st.grille).replace("ID", id);
  const fillOf = (st) => (st.tweed ? "url(#rg-tweed)" : st.wood ? "url(#rg-wood)" : st.tolex);

  function cabSvg(cab, x, y, w, h) {
    const fam = family(cab.label, cab.origin), st = STYLES[fam];
    const g = 9, gx = x + g, gy = y + g, gw = w - 2 * g, gh = h - 2 * g;
    let inner;
    if (fam === "acoustic") {
      inner = `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.min(w, h) * 0.22}" fill="#1a1109" stroke="#e8d2a8" stroke-width="3"/>`;
    } else {
      const sp = speakers(cab.label, cab.origin);
      const cols = sp.n >= 2 ? 2 : 1, rows = sp.n >= 4 ? 2 : 1;
      const r = Math.min(gw / cols, gh / rows) * (sp.size <= 8 ? 0.36 : sp.size <= 10 ? 0.4 : 0.44);
      let cones = "";
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        const cx = gx + (gw / cols) * (j + 0.5), cy = gy + (gh / rows) * (i + 0.5);
        cones += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#rg-cone)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#000" stroke-opacity=".25"/>`;
      }
      inner = `<defs>${tex("rg-gc", st)}</defs><rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" rx="3" fill="url(#rg-gc)"/>${cones}
        <rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" rx="3" fill="none" stroke="${st.piping}" stroke-width="2"/>`;
      if (fam === "ir") inner += `<text x="${x + w / 2}" y="${y + h - 14}" text-anchor="middle" font-size="12" font-weight="700" fill="#cbd5e1">${esc(cab.label)}</text>`;
    }
    return `<g class="rig-cab${cab.on ? "" : " off"}" data-k="4">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${fillOf(st)}" stroke="#000" stroke-opacity=".5"/>${inner}
      <rect x="${x + 8}" y="${y + h}" width="14" height="5" rx="1" fill="#111"/><rect x="${x + w - 22}" y="${y + h}" width="14" height="5" rx="1" fill="#111"/></g>`;
  }

  // Knob com saia metalica (ou so a tampa colorida, nos amps), ponteiro na posicao do valor
  // (f de 0 a 1 = -135 a +135 graus), marcas da escala e o nome embaixo.
  const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
  function knobSvg(cx, cy, r, f, { cap = "#1d1f24", ink = "#fff", label = "", size = 8, skirt = true } = {}) {
    const a = -135 + clamp01(f) * 270, rad = (deg) => ((deg - 90) * Math.PI) / 180;
    let ticks = "";
    for (let i = 0; i <= 10; i++) {
      const t = rad(-135 + i * 27), r1 = r + 2.5, r2 = r + (i % 5 === 0 ? 5.5 : 4);
      ticks += `<line x1="${cx + r1 * Math.cos(t)}" y1="${cy + r1 * Math.sin(t)}" x2="${cx + r2 * Math.cos(t)}" y2="${cy + r2 * Math.sin(t)}" stroke="${ink}" stroke-width="${i % 5 === 0 ? 1.1 : .7}" opacity=".6"/>`;
    }
    const body = skirt
      ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#rg-skirt)" stroke="#000" stroke-opacity=".55"/><circle cx="${cx}" cy="${cy}" r="${r * 0.66}" fill="url(#rg-cap)"/>`
      : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${cap}" stroke="#000" stroke-opacity=".5"/><circle cx="${cx - r * .3}" cy="${cy - r * .3}" r="${r * .35}" fill="#fff" opacity=".18"/>`;
    const pc = skirt || !light(cap) ? "#fff" : "#111";
    return `<g>${ticks}<circle cx="${cx + 1}" cy="${cy + 2}" r="${r}" fill="#000" opacity=".28"/>${body}
      <line x1="${cx}" y1="${cy - r * 0.2}" x2="${cx}" y2="${cy - r * 0.92}" stroke="${pc}" stroke-width="${Math.max(1.4, r / 7)}" stroke-linecap="round" transform="rotate(${a} ${cx} ${cy})"/>
      ${label ? `<text x="${cx}" y="${cy + r + size + 4}" text-anchor="middle" font-size="${size}" font-weight="700" letter-spacing=".3" fill="${ink}">${esc(String(label).toUpperCase().slice(0, 8))}</text>` : ""}</g>`;
  }

  function headSvg(amp, x, y, w, h, capture) {
    if (capture) {
      return `<g class="rig-amp capture" data-k="9">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="#2a1730" stroke="#ec4899" stroke-width="2"/>
        <text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-size="15" font-weight="800" fill="#f9a8d4">N→S · captura</text></g>`;
    }
    const fam = family(amp.label, amp.origin), st = STYLES[fam];
    const labeled = Array.isArray(amp.knobs) && amp.knobs.length > 0;
    const ph = h * (labeled ? 0.52 : 0.42), py = y + h - ph - 7, n = labeled ? amp.knobs.length : fam === "acoustic" ? 4 : 6;
    let knobs = "";
    for (let i = 0; i < n; i++) {
      const kx = x + w * 0.3 + ((w * 0.66) / n) * (i + 0.5);
      if (labeled) { // knobs com o nome e a posicao reais dos parametros do preset
        const ink = light(st.panel) ? "#1b1b1b" : "#e8e8e8";
        knobs += knobSvg(kx, py + ph * 0.4, Math.min(9, (w * 0.66) / n / 2.6), amp.knobs[i].f, { cap: st.knob, ink, label: amp.knobs[i].name, size: 6.5, skirt: false });
      } else knobs += `<circle cx="${kx}" cy="${py + ph / 2}" r="${Math.min(7, ph / 3)}" fill="${st.knob}" stroke="#000" stroke-opacity=".45"/>`;
    }
    const grilleTop = `<defs>${tex("rg-ga", st)}</defs><rect x="${x + 9}" y="${y + 9}" width="${w - 18}" height="${py - y - 13}" rx="2" fill="url(#rg-ga)" stroke="${st.piping}" stroke-width="1.5"/>`;
    return `<g class="rig-amp${amp.on ? "" : " off"}" data-k="3">
      <rect x="${x + w / 2 - 22}" y="${y - 7}" width="44" height="9" rx="4" fill="#111"/>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${fillOf(st)}" stroke="#000" stroke-opacity=".5"/>
      ${grilleTop}
      <rect x="${x + 7}" y="${py}" width="${w - 14}" height="${ph}" rx="3" fill="${st.panel}" stroke="${st.edge}" stroke-width="1.5"/>
      <circle cx="${x + 20}" cy="${py + ph / 2}" r="4" fill="${amp.on ? "#ef4444" : "#4b1c1c"}"/>
      <text x="${x + w * 0.17}" y="${py + ph / 2 + 4}" text-anchor="middle" font-size="9" font-weight="700" fill="${st.knob}" opacity=".85">${esc((amp.label || "").slice(0, 10))}</text>
      ${knobs}</g>`;
  }

  // tamanhos (unidades do desenho): o gabinete muda com os falantes; o cabecote acompanha
  let seq = 0; // ids unicos por desenho (varios desenhos na mesma pagina)
  function svg({ amp = {}, cab = {}, capture = false } = {}) {
    const n = ++seq;
    const sp = speakers(cab.label, cab.origin), fam = family(cab.label, cab.origin);
    let cw, ch;
    if (fam === "acoustic") { cw = 200; ch = 170; }
    else if (sp.n >= 8) { cw = 220; ch = 260; }
    else if (sp.n >= 4) { cw = 250; ch = 230; }
    else if (sp.n >= 2) { cw = 270; ch = 165; }
    else if (sp.size <= 8) { cw = 175; ch = 150; }
    else { cw = 205; ch = 175; }
    const W = 300, hw = Math.max(cw, 210), hh = amp.knobs && amp.knobs.length ? 92 : 74;
    const H = 12 + hh + 4 + ch + 10;
    const hx = (W - hw) / 2, cx = (W - cw) / 2;
    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Amplificador e gabinete">${DEFS}
      ${headSvg(amp, hx, 12, hw, hh, capture)}${cabSvg(cab, cx, 12 + hh + 4, cw, ch)}</svg>`.replace(/rg-g([ac])/g, `rg-g$1${n}`);
  }

  // ---------- miniaturas da cadeia de sinal ----------
  // Cada bloco vira o equipamento que ele faz: pedal (efeitos), rack (N→S), cabecote (AMP)
  // e caixa (CAB). A cor do pedal vem do nome do modelo quando ele diz uma cor
  // ("Green OD", "Yellow OD"...); se nao, da cor do bloco.
  const NAMED = [[/green/i, "#2f9e55"], [/yellow/i, "#e7c52c"], [/blue/i, "#2f6fd6"], [/red/i, "#cf3434"], [/orange/i, "#ee7a1e"],
    [/purple|violet/i, "#7c4dcc"], [/black/i, "#2a2c31"], [/white|silver/i, "#d9dbe0"], [/gold/i, "#c9a33b"], [/pink/i, "#e45aa6"], [/brown/i, "#7a4a2a"]];
  const light = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; };
  const wrap = (vb, body, label) => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;

  function pedal({ model = "", tag = "", color = "#888", on = true, eq = false, knobs = 3 }) {
    const c = (NAMED.find(([re]) => re.test(model)) || [])[1] || color, ink = light(c) ? "#1b1b1b" : "#fff";
    let top = "";
    if (eq) { // pedal de EQ grafico: chavinhas deslizantes
      for (let i = 0; i < 5; i++) { const x = 34 + i * 8, y = 18 + ((i * 7) % 11); top += `<rect x="${x - 1}" y="12" width="2" height="22" rx="1" fill="#000" opacity=".35"/><rect x="${x - 3}" y="${y}" width="6" height="4" rx="1" fill="#f1f1f1"/>`; }
    } else {
      const xs = knobs === 2 ? [40, 60] : [36, 50, 64];
      top = xs.map((x) => `<circle cx="${x}" cy="20" r="6" fill="#1d1d1f" stroke="#000" stroke-opacity=".4"/><line x1="${x}" y1="15" x2="${x}" y2="19" stroke="#fff" stroke-width="1.4"/>`).join("");
    }
    return wrap("0 0 100 92", `
      <rect x="24" y="4" width="52" height="84" rx="7" fill="${c}" stroke="#000" stroke-opacity=".45"/>
      <rect x="24" y="58" width="52" height="30" rx="7" fill="#000" opacity=".14"/>
      <circle cx="50" cy="8.5" r="2.6" fill="${on ? "#ff3b30" : "#5a1d1a"}"${on ? ` style="filter:drop-shadow(0 0 2px #ff3b30)"` : ""}/>
      ${top}
      <text x="50" y="50" text-anchor="middle" font-size="11" font-weight="800" letter-spacing=".5" fill="${ink}">${esc(tag)}</text>
      <circle cx="50" cy="73" r="8" fill="#c9ccd1" stroke="#555"/><circle cx="50" cy="73" r="5" fill="#9ca3af"/>`, `${tag} ${model}`);
  }

  function rack({ model = "", tag = "", color = "#ec4899", on = true }) {
    const screws = [[9, 30], [9, 58], [91, 30], [91, 58]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#9ca3af"/>`).join("");
    return wrap("0 0 100 92", `
      <rect x="3" y="24" width="94" height="40" rx="3" fill="#2a2d33" stroke="#000" stroke-opacity=".5"/>
      <rect x="3" y="24" width="12" height="40" rx="2" fill="#3b3f46"/><rect x="85" y="24" width="12" height="40" rx="2" fill="#3b3f46"/>${screws}
      <rect x="20" y="32" width="36" height="16" rx="2" fill="#0b1a10" stroke="${color}" stroke-opacity=".6"/>
      <text x="38" y="44" text-anchor="middle" font-size="10" font-weight="800" fill="${on ? color : "#4b5563"}" font-family="ui-monospace,Consolas,monospace">${esc(tag)}</text>
      <circle cx="64" cy="40" r="5" fill="#111" stroke="#666"/><circle cx="77" cy="40" r="5" fill="#111" stroke="#666"/>
      <circle cx="24" cy="57" r="2.2" fill="${on ? "#22c55e" : "#1f3b2a"}"/>`, `${tag} ${model}`);
  }

  function ampIcon(amp) {
    const n = ++seq;
    return wrap("0 0 230 92", `${DEFS}${headSvg(amp, 10, 12, 210, 70, false)}`, amp.label || "AMP").replace(/rg-g([ac])/g, `rg-g$1${n}`);
  }
  function cabIcon(cab) {
    const n = ++seq, sp = speakers(cab.label, cab.origin), fam = family(cab.label, cab.origin);
    const [w, h] = fam === "acoustic" ? [150, 128] : sp.n >= 4 ? [170, 160] : sp.n >= 2 ? [220, 138] : [150, 135];
    return wrap(`0 0 ${w + 20} ${h + 20}`, `${DEFS}${cabSvg(cab, 10, 6, w, h)}`, cab.label || "CAB").replace(/rg-g([ac])/g, `rg-g$1${n}`);
  }

  // kind: "pedal" | "eq" | "rack" | "amp" | "cab"
  function blockArt({ kind, model, origin, tag, color, on }) {
    if (kind === "amp") return ampIcon({ label: model, origin, on });
    if (kind === "cab") return cabIcon({ label: model, origin, on });
    if (kind === "rack") return rack({ model, tag, color, on });
    return pedal({ model, tag, color, on, eq: kind === "eq", knobs: kind === "gate" ? 2 : 3 });
  }

  // ---------- desenho grande do bloco selecionado ----------
  // params: [{ name, f (0..1), toggle, on }] — os knobs mostram os parametros reais do preset.
  const hex2 = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const shade = (h, k) => "#" + hex2(h).map((v) => Math.round(Math.min(255, Math.max(0, k > 0 ? v + (255 - v) * k : v * (1 + k)))).toString(16).padStart(2, "0")).join("");
  const screws = (pts) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="url(#rg-chrome)" stroke="#000" stroke-opacity=".4"/><line x1="${x - 2}" y1="${y}" x2="${x + 2}" y2="${y}" stroke="#333" stroke-width="1"/>`).join("");

  function bigPedal({ model = "", tag = "", color = "#888", on = true, eq = false, params = [] }) {
    const n = ++seq, c = (NAMED.find(([re]) => re.test(model)) || [])[1] || color, ink = light(c) ? "#1b1b1b" : "#ffffff";
    const knobs = params.filter((p) => !p.toggle).slice(0, eq ? 10 : 6), toggles = params.filter((p) => p.toggle).slice(0, 2);
    let controls = "";
    if (eq) { // equalizador grafico: um controle deslizante por banda, na posicao do valor
      const cols = Math.max(knobs.length, 1), x0 = 46, span = 108;
      knobs.forEach((p, i) => {
        const x = x0 + (span / cols) * (i + 0.5), t = 46, b = 136, yy = b - clamp01(p.f) * (b - t);
        controls += `<rect x="${x - 1.5}" y="${t}" width="3" height="${b - t}" rx="1.5" fill="#000" opacity=".45"/>
          <rect x="${x - 6}" y="${yy - 4}" width="12" height="8" rx="1.5" fill="url(#rg-chrome)" stroke="#000" stroke-opacity=".4"/>
          <text x="${x}" y="${b + 11}" text-anchor="middle" font-size="6" font-weight="700" fill="${ink}" opacity=".85">${esc(String(p.name).replace(/hz$/i, "").toUpperCase().slice(0, 4))}</text>`;
      });
      controls += `<line x1="40" y1="91" x2="160" y2="91" stroke="${ink}" stroke-dasharray="2 3" opacity=".35"/>`;
    } else {
      const rows = knobs.length > 3 ? 2 : 1, per = Math.ceil(knobs.length / rows) || 1, r = rows > 1 ? 13 : 16;
      knobs.forEach((p, i) => {
        const row = Math.floor(i / per), col = i % per, cnt = Math.min(per, knobs.length - row * per);
        const x = 100 + (col - (cnt - 1) / 2) * (rows > 1 || cnt > 2 ? 44 : 52), y = rows > 1 ? 62 + row * 52 : 76;
        controls += knobSvg(x, y, r, p.f, { ink, label: p.name, size: 7.5 });
      });
    }
    const tg = toggles.map((p, i) => {
      const x = 100 + (i - (toggles.length - 1) / 2) * 50, y = eq ? 160 : 152;
      return `<rect x="${x - 4}" y="${y - 8}" width="8" height="16" rx="3" fill="#111"/><circle cx="${x}" cy="${p.on ? y - 5 : y + 5}" r="4" fill="url(#rg-chrome)"/>
        <text x="${x + 9}" y="${y + 3}" font-size="6.5" font-weight="700" fill="${ink}" opacity=".85">${esc(String(p.name).toUpperCase().slice(0, 7))}</text>`;
    }).join("");
    const nameY = toggles.length ? 192 : 180;
    return `<svg viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(`${tag} ${model}`)}" preserveAspectRatio="xMidYMid meet">${DEFS}
      <defs><linearGradient id="bp-body${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(c, .28)}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -.35)}"/></linearGradient></defs>
      <g class="${on ? "" : "off"}">
      <rect x="10" y="52" width="14" height="18" rx="2" fill="#1a1a1a"/><rect x="176" y="52" width="14" height="18" rx="2" fill="#1a1a1a"/>
      <rect x="6" y="56" width="6" height="10" rx="1" fill="url(#rg-chrome)"/><rect x="188" y="56" width="6" height="10" rx="1" fill="url(#rg-chrome)"/>
      <rect x="22" y="12" width="156" height="282" rx="16" fill="#000" opacity=".25"/>
      <rect x="20" y="8" width="160" height="282" rx="16" fill="url(#bp-body${n})" stroke="#000" stroke-opacity=".55"/>
      <rect x="23" y="11" width="154" height="276" rx="14" fill="none" stroke="#fff" stroke-opacity=".22"/>
      ${screws([[32, 20], [168, 20], [32, 278], [168, 278]])}
      <circle cx="100" cy="26" r="5.5" fill="#2a0b09"/><circle cx="100" cy="26" r="4" fill="${on ? "#ff3b30" : "#4a1512"}"${on ? ` style="filter:drop-shadow(0 0 4px #ff3b30)"` : ""}/>
      ${controls}${tg}
      <text x="100" y="${nameY}" text-anchor="middle" font-size="${model.length > 12 ? 15 : 19}" font-weight="800" font-style="italic" fill="${ink}">${esc(model)}</text>
      <text x="100" y="${nameY + 15}" text-anchor="middle" font-size="9" font-weight="700" letter-spacing="2" fill="${ink}" opacity=".7">${esc(tag)}</text>
      <circle cx="100" cy="246" r="24" fill="#000" opacity=".25"/>
      <circle cx="100" cy="244" r="22" fill="url(#rg-chrome)" stroke="#000" stroke-opacity=".5"/>
      <circle cx="100" cy="244" r="14" fill="url(#rg-chrome)" stroke="#000" stroke-opacity=".35"/>
      <circle class="rig-fs" cx="100" cy="244" r="24" fill="transparent"><title>liga/desliga</title></circle>
      </g></svg>`;
  }

  function bigRack({ model = "", tag = "", color = "#ec4899", on = true, params = [] }) {
    const knobs = params.filter((p) => !p.toggle).slice(0, 4);
    const ks = knobs.map((p, i) => knobSvg(176 + i * 30, 52, 10, p.f, { ink: "#d1d5db", label: p.name, size: 6 })).join("");
    return `<svg viewBox="0 0 300 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(`${tag} ${model}`)}" preserveAspectRatio="xMidYMid meet">${DEFS}
      <g class="${on ? "" : "off"}">
      <rect x="4" y="14" width="292" height="92" rx="4" fill="#000" opacity=".25"/>
      <rect x="2" y="10" width="296" height="92" rx="4" fill="#2b2e35" stroke="#000" stroke-opacity=".6"/>
      <rect x="2" y="10" width="22" height="92" rx="3" fill="#3a3e46"/><rect x="276" y="10" width="22" height="92" rx="3" fill="#3a3e46"/>
      <rect x="9" y="22" width="8" height="12" rx="4" fill="#15171b"/><rect x="9" y="78" width="8" height="12" rx="4" fill="#15171b"/>
      <rect x="283" y="22" width="8" height="12" rx="4" fill="#15171b"/><rect x="283" y="78" width="8" height="12" rx="4" fill="#15171b"/>
      <rect x="34" y="26" width="118" height="44" rx="4" fill="#07120b" stroke="${color}" stroke-opacity=".55"/>
      <text x="44" y="44" font-size="10" font-weight="700" fill="${on ? color : "#4b5563"}" font-family="ui-monospace,Consolas,monospace">${esc(tag)}</text>
      <text x="44" y="61" font-size="12" font-weight="800" fill="${on ? "#f9fafb" : "#6b7280"}" font-family="ui-monospace,Consolas,monospace">${esc(model.slice(0, 14))}</text>
      <circle cx="40" cy="88" r="3.5" fill="${on ? "#22c55e" : "#1f3b2a"}"${on ? ` style="filter:drop-shadow(0 0 3px #22c55e)"` : ""}/>
      <text x="48" y="91" font-size="7" fill="#9ca3af">ON</text>
      ${ks}
      <rect class="rig-fs" x="60" y="80" width="22" height="14" rx="3" fill="url(#rg-chrome)"><title>liga/desliga</title></rect>
      </g></svg>`;
  }

  function bigArt({ kind, model, tag, color, on, params }) {
    if (kind === "rack") return bigRack({ model, tag, color, on, params });
    return bigPedal({ model, tag, color, on, params, eq: kind === "eq" });
  }

  const API = { svg, blockArt, bigArt, family, speakers, STYLES };
  root.Rig = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
