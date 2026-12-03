/* Typewriter++ — fontes: padrão, importadas (arquivos) e Google Fonts */
window.TW = window.TW || {};

(function (TW) {
  'use strict';

  const BUILTIN = [
    { family: 'Arial', stack: 'Arial, Helvetica, sans-serif', cat: 'Sem serifa' },
    { family: 'Inter', stack: '"Inter Variable", Inter, sans-serif', cat: 'Sem serifa' },
    { family: 'Calibri', stack: 'Calibri, Carlito, sans-serif', cat: 'Sem serifa' },
    { family: 'Segoe UI', stack: '"Segoe UI", system-ui, sans-serif', cat: 'Sem serifa' },
    { family: 'Verdana', stack: 'Verdana, Geneva, sans-serif', cat: 'Sem serifa' },
    { family: 'Trebuchet MS', stack: '"Trebuchet MS", sans-serif', cat: 'Sem serifa' },
    { family: 'Tahoma', stack: 'Tahoma, Geneva, sans-serif', cat: 'Sem serifa' },
    { family: 'Georgia', stack: 'Georgia, serif', cat: 'Serifa' },
    { family: 'Times New Roman', stack: '"Times New Roman", Times, serif', cat: 'Serifa' },
    { family: 'Cambria', stack: 'Cambria, Caladea, serif', cat: 'Serifa' },
    { family: 'Garamond', stack: 'Garamond, "EB Garamond", serif', cat: 'Serifa' },
    { family: 'Palatino Linotype', stack: '"Palatino Linotype", Palatino, serif', cat: 'Serifa' },
    { family: 'Courier New', stack: '"Courier New", Courier, monospace', cat: 'Monoespaçada' },
    { family: 'Consolas', stack: 'Consolas, "Cascadia Mono", monospace', cat: 'Monoespaçada' },
    { family: 'Impact', stack: 'Impact, Haettenschweiler, sans-serif', cat: 'Decorativa' },
    { family: 'Comic Sans MS', stack: '"Comic Sans MS", "Comic Neue", cursive', cat: 'Decorativa' },
  ];

  const GOOGLE_SUGGESTIONS = [
    'Roboto', 'Open Sans', 'Lora', 'Merriweather', 'Playfair Display', 'Montserrat', 'Poppins', 'Source Serif 4',
    'EB Garamond', 'Nunito', 'Libre Baskerville', 'JetBrains Mono', 'Caveat', 'Bebas Neue', 'DM Serif Display', 'Space Grotesk',
  ];

  const MIME = { truetype: 'font/ttf', opentype: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };

  const state = { fonts: [], recent: JSON.parse(localStorage.getItem('tw-recent-fonts') || '[]') };

  function stackFor(family) {
    const b = BUILTIN.find((f) => f.family === family);
    if (b) return b.stack;
    return `"${family.replace(/"/g, '')}", sans-serif`;
  }

  function familyFromStack(stack) {
    if (!stack) return null;
    const first = stack.split(',')[0].trim().replace(/^["']|["']$/g, '');
    return first === 'Inter Variable' ? 'Inter' : first || null;
  }

  function faceCss(family, f, url) {
    return `@font-face{font-family:"${family}";src:url("${url}") format("${f.format}");font-weight:${f.weight};font-style:${f.style};font-display:swap;${f.unicodeRange ? `unicode-range:${f.unicodeRange};` : ''}}`;
  }

  // Inter embutida (funciona até em file://)
  function interCss() {
    const I = TW.INTER_FONT;
    if (!I) return '';
    return (
      `@font-face{font-family:"Inter Variable";src:url(data:font/woff2;base64,${I.latin}) format("woff2");font-weight:100 900;font-style:normal;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n` +
      `@font-face{font-family:"Inter Variable";src:url(data:font/woff2;base64,${I.ext}) format("woff2");font-weight:100 900;font-style:normal;unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF;}`
    );
  }

  let blobUrls = [];
  async function register(fonts) {
    blobUrls.forEach((u) => URL.revokeObjectURL(u));
    blobUrls = [];
    let css = interCss() + '\n';
    for (const font of fonts) {
      for (const f of font.faces) {
        const url = URL.createObjectURL(new Blob([f.data], { type: MIME[f.format] }));
        blobUrls.push(url);
        css += faceCss(font.family, f, url) + '\n';
      }
    }
    let el = document.getElementById('tw-font-faces');
    if (!el) {
      el = document.createElement('style');
      el.id = 'tw-font-faces';
      document.head.appendChild(el);
    }
    el.textContent = css;
    await Promise.allSettled(fonts.map((f) => document.fonts.load(`16px "${f.family}"`)));
  }

  /** CSS com as fontes em base64 — para exportações autossuficientes. */
  function embeddedCss(used) {
    let css = '';
    for (const font of state.fonts) {
      if (used && !used.has(font.family)) continue;
      for (const f of font.faces) css += faceCss(font.family, f, `data:${MIME[f.format]};base64,${TW.bufToBase64(f.data)}`) + '\n';
    }
    if (!used || used.has('Inter')) css += interCss();
    return css;
  }

  function usedFamilies(root) {
    const set = new Set(['Arial']);
    root.querySelectorAll('[style*="font-family"], font[face]').forEach((el) => {
      const f = familyFromStack(el.style.fontFamily || el.getAttribute('face'));
      if (f) set.add(f);
    });
    return set;
  }

  /* ---------- leitura de arquivos ---------- */
  const WEIGHTS = [
    [/hairline|thin/i, 100], [/extra[-_ ]?light|ultra[-_ ]?light/i, 200], [/light/i, 300], [/medium/i, 500],
    [/semi[-_ ]?bold|demi[-_ ]?bold/i, 600], [/extra[-_ ]?bold|ultra[-_ ]?bold/i, 800], [/black|heavy/i, 900], [/bold/i, 700],
  ];

  function guessFromName(name) {
    const base = name.replace(/\.(ttf|otf|woff2?|ttc)$/i, '');
    let weight = 400;
    for (const [re, w] of WEIGHTS) if (re.test(base)) { weight = w; break; }
    const italic = /italic|oblique/i.test(base);
    const family = base
      .replace(/\[.*\]/, '')
      .replace(/[-_ ]?(variable|vf)\b/gi, '')
      .replace(/([-_ ]?(hairline|thin|extralight|ultralight|light|regular|book|normal|medium|semibold|demibold|extrabold|ultrabold|bold|black|heavy|italic|oblique))+$/gi, '')
      .replace(/[-_]+/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .trim();
    return { family: family || base, weight, italic };
  }

  /** Lê nome/peso/estilo das tabelas 'name' e 'OS/2' (TTF/OTF). */
  function parseSfnt(buf) {
    try {
      const dv = new DataView(buf);
      const tag = dv.getUint32(0);
      if (tag !== 0x00010000 && tag !== 0x4f54544f && tag !== 0x74727565) return null;
      const n = dv.getUint16(4);
      const tables = {};
      for (let i = 0; i < n; i++) {
        const o = 12 + 16 * i;
        const t = String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
        tables[t] = dv.getUint32(o + 8);
      }
      const out = {};
      if (tables.name !== undefined) {
        const t = tables.name;
        const count = dv.getUint16(t + 2);
        const strOff = t + dv.getUint16(t + 4);
        const found = {};
        for (let i = 0; i < count; i++) {
          const r = t + 6 + i * 12;
          const platform = dv.getUint16(r), lang = dv.getUint16(r + 4), nameId = dv.getUint16(r + 6);
          const len = dv.getUint16(r + 8), off = dv.getUint16(r + 10);
          if (nameId !== 1 && nameId !== 16) continue;
          let v = '';
          if (platform === 3 || platform === 0) for (let j = 0; j < len; j += 2) v += String.fromCharCode(dv.getUint16(strOff + off + j));
          else if (platform === 1) for (let j = 0; j < len; j++) v += String.fromCharCode(dv.getUint8(strOff + off + j));
          else continue;
          const score = (platform === 3 ? 2 : 1) + (lang === 0x409 || lang === 0 ? 2 : 0);
          if (!found[nameId] || found[nameId].score < score) found[nameId] = { score, v };
        }
        out.family = ((found[16] || found[1]) || {}).v;
        if (out.family) out.family = out.family.trim();
      }
      if (tables['OS/2'] !== undefined) {
        out.weight = dv.getUint16(tables['OS/2'] + 4);
        out.italic = (dv.getUint16(tables['OS/2'] + 62) & 1) === 1;
      }
      return out;
    } catch (e) {
      return null;
    }
  }

  async function readFontFile(file) {
    const data = await file.arrayBuffer();
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const format = ext === 'woff2' ? 'woff2' : ext === 'woff' ? 'woff' : ext === 'otf' ? 'opentype' : 'truetype';
    const g = guessFromName(file.name);
    const p = parseSfnt(data) || {};
    const variable = /variable|\[wght|\bvf\b/i.test(file.name);
    return {
      family: p.family || g.family,
      face: {
        weight: variable ? '100 900' : String(p.weight || g.weight),
        style: (p.italic ?? g.italic) ? 'italic' : 'normal',
        format,
        data,
      },
    };
  }

  function merge(parsed, source) {
    const out = state.fonts.map((f) => ({ ...f, faces: [...f.faces] }));
    for (const p of parsed) {
      let rec = out.find((f) => f.family.toLowerCase() === p.family.toLowerCase());
      if (!rec) {
        rec = { id: TW.uid('f'), family: p.family, faces: [], source, addedAt: Date.now() };
        out.push(rec);
      }
      const dup = rec.faces.findIndex((f) => f.weight === p.face.weight && f.style === p.face.style && f.unicodeRange === p.face.unicodeRange);
      if (dup >= 0) rec.faces[dup] = p.face; else rec.faces.push(p.face);
    }
    return out;
  }

  /* ---------------- catálogo do Google Fonts ---------------- */
  const GF_CATS = { s: 'Sans Serif', r: 'Serifada', d: 'Display', h: 'Manuscrita', m: 'Monoespaçada' };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  let catalogCache = null;

  /** Lista de famílias do Google Fonts (embutida em gfonts-catalog.js), da mais popular para a menos. */
  function catalog() {
    if (catalogCache) return catalogCache;
    const src = TW.GF_CATALOG || '';
    catalogCache = !src ? [] : src.split('\n').map((line, rank) => {
      const [family, c, w, i, v] = line.split('|');
      return {
        family, cat: c, catLabel: GF_CATS[c] || GF_CATS.s, rank, key: norm(family),
        weights: w ? w.split(',').map(Number) : [400], italic: i === '1', variable: v || '',
      };
    });
    return catalogCache;
  }

  const gfInfo = (name) => { const k = norm(name); return catalog().find((f) => f.key === k) || null; };
  const isInstalled = (family) => state.fonts.some((f) => norm(f.family) === norm(family));

  /** Busca no catálogo: nome exato → começa com → palavra começa com → contém; empate pela popularidade. */
  function searchGoogle(q, { cat = '', limit = 60 } = {}) {
    const k = norm(q);
    let list = catalog();
    if (cat) list = list.filter((f) => f.cat === cat);
    if (!k) return list.slice(0, limit);
    const hits = [];
    for (const f of list) {
      const i = f.key.indexOf(k);
      if (i < 0) continue;
      const score = f.key === k ? 0 : i === 0 ? 1 : f.family.split(/[\s-]+/).some((w) => norm(w).startsWith(k)) ? 2 : 3;
      hits.push([score, f.rank, f]);
    }
    hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return hits.slice(0, limit).map((x) => x[2]);
  }

  /** Prévia leve: baixa só as letras do nome da fonte, sob um nome interno (não interfere na fonte instalada). */
  const previews = new Map();
  const previewFamily = (family) => 'twp-' + norm(family);
  function previewGoogle(family) {
    if (previews.has(family)) return previews.get(family);
    const job = (async () => {
      const fam = encodeURIComponent(family).replace(/%20/g, '+');
      const text = encodeURIComponent([...new Set(family + 'Aa')].join(''));
      const info = gfInfo(family);
      const specs = [''];
      if (info && !info.weights.includes(400)) specs.unshift(':wght@' + closest(info.weights, 400));
      specs.push(':ital@1');
      for (const v of specs) {
        const res = await fetch(`https://fonts.googleapis.com/css2?family=${fam}${v}&text=${text}&display=swap`);
        if (!res.ok) continue;
        const css = (await res.text()).replace(/font-family:\s*'[^']+'/g, `font-family: '${previewFamily(family)}'`);
        const st = document.createElement('style');
        st.dataset.twPreview = family;
        st.textContent = css;
        document.head.append(st);
        return previewFamily(family);
      }
      throw new Error('sem prévia');
    })();
    job.catch(() => previews.delete(family));
    previews.set(family, job);
    return job;
  }
  const previewStack = (family, cat) => `'${previewFamily(family)}', ${cat === 'r' ? 'Georgia, serif' : cat === 'm' ? 'monospace' : 'system-ui, sans-serif'}`;

  function closest(list, target) {
    return list.reduce((best, w) => (Math.abs(w - target) < Math.abs(best - target) ? w : best), list[0]);
  }

  /** Variações pedidas à API: pelo catálogo (regular + negrito, ou todos os pesos) e alternativas genéricas. */
  function axisSpecs(name, all) {
    const specs = [];
    const info = gfInfo(name);
    if (info) {
      const ws = info.weights;
      const pick = (all ? [...ws] : [...new Set([closest(ws, 400), closest(ws, 700)])]).sort((a, b) => a - b);
      if (info.italic) specs.push(':ital,wght@' + [...pick.map((w) => '0,' + w), ...pick.map((w) => '1,' + w)].join(';'));
      specs.push(':wght@' + pick.join(';'));
    }
    specs.push(':ital,wght@0,400;0,700;1,400;1,700', ':wght@400;700', '', ':ital@1');
    return [...new Set(specs)];
  }

  async function fetchGoogle(name, { all = false } = {}) {
    const info = gfInfo(name);
    if (info) name = info.family;
    const fam = encodeURIComponent(name.trim()).replace(/%20/g, '+');
    let css = '';
    for (const v of axisSpecs(name, all)) {
      try {
        const res = await fetch(`https://fonts.googleapis.com/css2?family=${fam}${v}&display=swap`);
        if (res.ok) { css = await res.text(); break; }
      } catch (e) {
        throw new Error('Sem conexão com o Google Fonts');
      }
    }
    if (!css) throw new Error(`Fonte "${name}" não encontrada no Google Fonts`);
    let blocks = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g)];
    const wanted = blocks.filter((b) => b[1] === 'latin' || b[1] === 'latin-ext');
    if (wanted.length) blocks = wanted;
    if (!blocks.length) blocks = [...css.matchAll(/()@font-face\s*\{([^}]*)\}/g)];
    const out = [];
    let family = name.trim();
    for (const b of blocks) {
      const body = b[2];
      family = (/font-family:\s*'([^']+)'/.exec(body) || [])[1] || family;
      const url = (/url\(([^)]+)\)/.exec(body) || [])[1];
      if (!url) continue;
      const data = await (await fetch(url)).arrayBuffer();
      out.push({
        family,
        face: {
          weight: ((/font-weight:\s*([\d ]+)/.exec(body) || [])[1] || '400').trim(),
          style: (/font-style:\s*(\w+)/.exec(body) || [])[1] === 'italic' ? 'italic' : 'normal',
          format: url.endsWith('.woff2') ? 'woff2' : url.endsWith('.woff') ? 'woff' : 'truetype',
          data,
          unicodeRange: ((/unicode-range:\s*([^;]+)/.exec(body) || [])[1] || '').trim() || undefined,
        },
      });
    }
    if (!out.length) throw new Error('Não foi possível baixar os arquivos da fonte');
    return out;
  }

  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());

  TW.fonts = {
    BUILTIN, GOOGLE_SUGGESTIONS, GF_CATS, state, stackFor, familyFromStack, embeddedCss, usedFamilies, readFontFile,
    catalog, gfInfo, isInstalled, searchGoogle, previewGoogle, previewStack,
    onChange: (fn) => listeners.add(fn),
    async load() {
      state.fonts = await TW.db.listFonts();
      await register(state.fonts);
      emit();
    },
    async add(parsed, source = 'file') {
      state.fonts = merge(parsed, source);
      await TW.db.saveFonts(state.fonts);
      await register(state.fonts);
      emit();
      return [...new Set(parsed.map((p) => p.family))];
    },
    async addGoogle(name, opts) {
      return this.add(await fetchGoogle(name, opts), 'google');
    },
    async remove(id) {
      state.fonts = state.fonts.filter((f) => f.id !== id);
      await TW.db.saveFonts(state.fonts);
      await register(state.fonts);
      emit();
    },
    touchRecent(family) {
      state.recent = [family, ...state.recent.filter((f) => f !== family)].slice(0, 5);
      localStorage.setItem('tw-recent-fonts', JSON.stringify(state.recent));
    },
    all() {
      return [
        ...state.fonts.map((f) => ({ family: f.family, stack: stackFor(f.family), cat: 'Importadas', custom: true, id: f.id })),
        ...BUILTIN,
      ];
    },
  };
})(window.TW);
