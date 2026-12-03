/* Typewriter++ — exportação: PDF (direto e vetorial), DOCX, PNG, HTML, Markdown, TXT e projeto */
window.TW = window.TW || {};

(function (TW) {
  'use strict';
  const h = TW.h;
  const S = TW.state;
  const ui = TW.ui;

  const prefs = JSON.parse(localStorage.getItem('tw-export') || '{"paper":"light","quality":2}');
  const savePrefs = () => localStorage.setItem('tw-export', JSON.stringify(prefs));

  function isDarkColor(c) {
    const x = TW.rgbToHex(c);
    if (!x) return false;
    const r = parseInt(x.slice(1, 3), 16), g = parseInt(x.slice(3, 5), 16), b = parseInt(x.slice(5, 7), 16);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110;
  }

  /* ---------------- montagem das páginas ---------------- */
  /** Cria as folhas finais (texto + camadas) fora da tela, idênticas ao editor. */
  function buildPages({ paper = prefs.paper } = {}) {
    TW.pagination.runNow();
    const doc = S.doc;
    const g = TW.store.geom();
    const pc = doc.page.pageColor;
    const dark = pc ? isDarkColor(pc) : paper === 'screen' && TW.canvas.paperDark();
    const bg = pc || (dark ? '#1d1e23' : '#ffffff');
    const root = TW.editor.root;
    const z = S.zoom;
    const base = root.getBoundingClientRect().top;
    const kids = Array.from(root.children);
    const tops = kids.map((k) => (k.getBoundingClientRect().top - base) / z);
    const bots = kids.map((k) => (k.getBoundingClientRect().bottom - base) / z);

    const host = h('div', { class: 'tw-export-host' });
    document.body.appendChild(host);
    const pages = [];
    for (let k = 0; k < S.pages; k++) {
      const page = h('div', { class: 'tw-export-page tw-paper' + (dark ? ' paper-dark' : '') });
      Object.assign(page.style, { position: 'relative', overflow: 'hidden', width: g.w + 'px', height: g.h + 'px', background: bg });
      page.style.setProperty('--paper-bg', bg);
      const layers = doc.layers.filter((l) => l.page === k && !l.hidden);
      for (const l of layers.filter((x) => x.behind)) page.appendChild(TW.canvas.layerNode(l));
      const winTop = k * g.pitch, winBot = k * g.pitch + g.ch;
      let i0 = -1, i1 = -1;
      kids.forEach((el, i) => {
        if (bots[i] > winTop + 0.5 && tops[i] < winBot - 0.5) { if (i0 < 0) i0 = i; i1 = i; }
      });
      if (i0 >= 0) {
        const content = h('div', { class: 'tw-doc' });
        Object.assign(content.style, { position: 'absolute', left: g.ml + 'px', width: g.cw + 'px', top: g.mt + tops[i0] - winTop + 'px' });
        if (i0 > 0) content.appendChild(h('div', { class: 'tw-slice-start', style: { height: '0', padding: '0', minHeight: '0' } }));
        for (let i = i0; i <= i1; i++) content.appendChild(kids[i].cloneNode(true));
        content.querySelectorAll('[contenteditable]').forEach((e) => e.removeAttribute('contenteditable'));
        page.appendChild(content);
      }
      for (const l of layers.filter((x) => !x.behind)) page.appendChild(TW.canvas.layerNode(l));
      if (doc.page.pageNumbers) {
        page.appendChild(h('div', { class: 'tw-page-num', style: { bottom: Math.max(8, g.mb / 2 - 8) + 'px' } }, String(k + 1)));
      }
      host.appendChild(page);
      pages.push(page);
    }
    return { host, pages, g, bg };
  }

  function fontCss() {
    return TW.fonts.embeddedCss(TW.fonts.usedFamilies(TW.editor.root));
  }

  async function decodeImages(root) {
    await Promise.all(Array.from(root.querySelectorAll('img')).map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
  }

  /* ---------------- progresso ---------------- */
  function progress(text) {
    const el = h('div', { class: 'progress-toast' }, h('span', { class: 'spinner' }), h('span', { class: 'pt-text' }, text));
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    return {
      set: (t) => { el.querySelector('.pt-text').textContent = t; },
      done: () => { el.classList.remove('in'); setTimeout(() => el.remove(), 250); },
    };
  }

  const fileBase = () => TW.safeFileName(S.doc.title || 'Documento sem título');
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  async function renderCanvases(quality, onPage) {
    const { host, pages, g, bg } = buildPages();
    try {
      await decodeImages(host);
      const css = fontCss();
      const out = [];
      for (let i = 0; i < pages.length; i++) {
        onPage && onPage(i, pages.length);
        await nextFrame();
        out.push(await htmlToImage.toCanvas(pages[i], { pixelRatio: quality, width: Math.round(g.w), height: Math.round(g.h), backgroundColor: bg, fontEmbedCSS: css, cacheBust: false }));
      }
      return { canvases: out, g };
    } finally {
      host.remove();
    }
  }

  /* ---------------- PDF (download direto) ---------------- */
  async function exportPDF() {
    const p = progress('Gerando PDF…');
    try {
      const { canvases, g } = await renderCanvases(prefs.quality, (i, n) => p.set(`Gerando PDF… página ${i + 1} de ${n}`));
      const { jsPDF } = window.jspdf;
      const orientation = g.wmm > g.hmm ? 'landscape' : 'portrait';
      const pdf = new jsPDF({ unit: 'mm', format: [g.wmm, g.hmm], orientation, compress: true });
      pdf.setProperties({ title: S.doc.title, creator: 'Typewriter++' });
      canvases.forEach((c, i) => {
        if (i > 0) pdf.addPage([g.wmm, g.hmm], orientation);
        pdf.addImage(c.toDataURL('image/jpeg', 0.93), 'JPEG', 0, 0, g.wmm, g.hmm, undefined, 'FAST');
      });
      TW.downloadBlob(pdf.output('blob'), fileBase() + '.pdf');
      ui.toast('PDF exportado', 'success');
    } catch (e) {
      console.error(e);
      ui.toast('Falha ao gerar PDF: ' + e.message, 'error');
    } finally { p.done(); }
  }

  /* ---------------- PDF vetorial / impressão ---------------- */
  async function printDoc() {
    const p = progress('Preparando impressão…');
    const { host, pages, g } = buildPages();
    try {
      const iframe = h('iframe', { class: 'tw-print-frame', title: 'impressão' });
      document.body.appendChild(iframe);
      const d = iframe.contentDocument;
      d.open();
      d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${TW.esc(S.doc.title)}</title><style>${fontCss()}\n${TW.DOC_CSS}\n
        @page{size:${g.wmm}mm ${g.hmm}mm;margin:0}
        html,body{margin:0;padding:0;background:#fff}
        .tw-export-page{break-after:page;page-break-after:always;-webkit-print-color-adjust:exact;print-color-adjust:exact;width:${g.wmm}mm!important;height:calc(${g.hmm}mm - 1px)!important}
        .tw-export-page:last-child{break-after:auto;page-break-after:auto}
        .tw-page-num{position:absolute;left:0;right:0;text-align:center;font:9pt Arial,sans-serif;color:var(--doc-muted)}
      </style></head><body></body></html>`);
      d.close();
      for (const pg of pages) d.body.appendChild(d.importNode(pg, true));
      await decodeImages(d.body);
      try { await d.fonts.ready; } catch (e) { /* ok */ }
      p.done();
      const oldTitle = document.title;
      document.title = S.doc.title || 'Documento';
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      document.title = oldTitle;
      setTimeout(() => iframe.remove(), 1500);
    } catch (e) {
      p.done();
      ui.toast('Falha ao imprimir: ' + e.message, 'error');
    } finally {
      host.remove();
    }
  }

  /* ---------------- PNG ---------------- */
  async function exportPNG() {
    const p = progress('Gerando imagens…');
    try {
      const { canvases } = await renderCanvases(prefs.quality, (i, n) => p.set(`Gerando imagem ${i + 1} de ${n}`));
      const blobs = await Promise.all(canvases.map((c) => new Promise((r) => c.toBlob(r, 'image/png'))));
      if (blobs.length === 1) TW.downloadBlob(blobs[0], fileBase() + '.png');
      else {
        const zip = new JSZip();
        blobs.forEach((b, i) => zip.file(`${fileBase()} - pagina ${String(i + 1).padStart(2, '0')}.png`, b));
        TW.downloadBlob(await zip.generateAsync({ type: 'blob' }), fileBase() + ' (PNG).zip');
      }
      ui.toast('Imagens exportadas', 'success');
    } catch (e) {
      console.error(e);
      ui.toast('Falha ao gerar PNG: ' + e.message, 'error');
    } finally { p.done(); }
  }

  /* ---------------- HTML ---------------- */
  function exportHTML() {
    const { host, pages, g } = buildPages();
    try {
      const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${TW.esc(S.doc.title)}</title>
<style>${fontCss()}
${TW.DOC_CSS}
body{margin:0;background:#e9eaee;padding:32px 0;display:flex;flex-direction:column;align-items:center;gap:24px}
.tw-export-page{box-shadow:0 1px 3px rgba(0,0,0,.12),0 8px 24px rgba(0,0,0,.08)}
.tw-page-num{position:absolute;left:0;right:0;text-align:center;font:9pt Arial,sans-serif;color:var(--doc-muted)}
@media (prefers-color-scheme:dark){body{background:#0e0f12}}
@page{size:${g.wmm}mm ${g.hmm}mm;margin:0}
@media print{body{background:none;padding:0;gap:0;display:block}.tw-export-page{box-shadow:none;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact;height:calc(${g.hmm}mm - 1px)!important}}
</style></head><body>
${pages.map((p) => p.outerHTML).join('\n')}
</body></html>`;
      TW.downloadBlob(new Blob([html], { type: 'text/html' }), fileBase() + '.html');
      ui.toast('HTML exportado', 'success');
    } finally {
      host.remove();
    }
  }

  /* ---------------- Markdown / TXT ---------------- */
  function exportMD() {
    const clone = TW.editor.cleanClone();
    // marca a posição das imagens no início da página em que estão
    const kids = Array.from(clone.children);
    const bp = S.blockPages;
    const tokens = [];
    const imgs = S.doc.layers.filter((l) => !l.hidden);
    const byPage = {};
    imgs.forEach((l) => (byPage[l.page] = byPage[l.page] || []).push(l));
    const extra = [];
    for (const [pg, ls] of Object.entries(byPage)) {
      const ti = bp.findIndex((p) => p === Number(pg));
      const md = ls.map((l) => `![${l.name.replace(/[\[\]]/g, '')}](${l.src})`).join('\n\n');
      if (ti >= 0 && kids[ti]) {
        const tok = `TWIMGTOKEN${tokens.length}X`;
        tokens.push(md);
        kids[ti].before(Object.assign(document.createElement('p'), { textContent: tok }));
      } else extra.push(md);
    }
    const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*' });
    td.addRule('checklist', {
      filter: (n) => n.nodeName === 'LI' && n.parentNode && n.parentNode.classList && n.parentNode.classList.contains('tw-checklist'),
      replacement: (c, n) => `- [${n.getAttribute('data-checked') === 'true' ? 'x' : ' '}] ${c.trim()}\n`,
    });
    td.addRule('strike', { filter: ['s', 'strike', 'del'], replacement: (c) => `~~${c}~~` });
    td.addRule('pagebreak', { filter: (n) => n.classList && n.classList.contains('tw-page-break'), replacement: () => '\n\n---\n\n' });
    let md = `# ${S.doc.title}\n\n` + td.turndown(clone.innerHTML);
    tokens.forEach((t, i) => { md = md.replace(`TWIMGTOKEN${i}X`, t); });
    if (extra.length) md += '\n\n' + extra.join('\n\n');
    TW.downloadBlob(new Blob([md], { type: 'text/markdown' }), fileBase() + '.md');
    ui.toast('Markdown exportado', 'success');
  }

  function exportTXT() {
    TW.downloadBlob(new Blob([TW.editor.getText()], { type: 'text/plain;charset=utf-8' }), fileBase() + '.txt');
    ui.toast('Texto exportado', 'success');
  }

  /* ---------------- Projeto ---------------- */
  function exportProject() {
    const used = TW.fonts.usedFamilies(TW.editor.root);
    const fonts = TW.fonts.state.fonts.filter((f) => used.has(f.family)).map((f) => ({
      ...f, faces: f.faces.map((x) => ({ ...x, data: TW.bufToBase64(x.data) })),
    }));
    const data = { app: 'typewriter++', version: 1, doc: { ...S.doc, html: TW.editor.getHTML() }, fonts };
    TW.downloadBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), fileBase() + '.twpp');
    ui.toast('Projeto salvo (.twpp) — abra-o pelo menu Arquivo › Abrir', 'success');
  }

  /* ---------------- DOCX ---------------- */
  async function exportDOCX() {
    const p = progress('Gerando documento do Word…');
    try {
      const blob = await buildDocx();
      TW.downloadBlob(blob, fileBase() + '.docx');
      ui.toast('Arquivo Word exportado', 'success');
    } catch (e) {
      console.error(e);
      ui.toast('Falha ao gerar DOCX: ' + e.message, 'error');
    } finally { p.done(); }
  }

  const ptOf = (v, base = 11) => {
    if (!v) return null;
    const n = parseFloat(v);
    if (Number.isNaN(n)) {
      const named = { 'xx-small': 7, 'x-small': 7.5, small: 10, medium: 12, large: 13.5, 'x-large': 18, 'xx-large': 24, 'xxx-large': 36 };
      return named[v] || null;
    }
    if (/pt$/.test(v)) return n;
    if (/px$/.test(v)) return n * 0.75;
    if (/em$|rem$/.test(v)) return n * base;
    if (/%$/.test(v)) return (n / 100) * base;
    return n;
  };
  const hex = (c) => { const x = TW.rgbToHex(c); return x ? x.slice(1).toUpperCase() : null; };

  async function buildDocx() {
    const D = window.docx;
    const doc = S.doc;
    const g = TW.store.geom();
    const clone = TW.editor.cleanClone();
    const tops = Array.from(clone.children);
    const blockPages = S.blockPages.slice();
    const twip = (mm) => Math.round(mm * 56.6929);
    const HEAD_SIZE = { H1: 22, H2: 17, H3: 14, H4: 12 };

    // imagens por bloco de nível superior
    const imagesByTop = {};
    const orphan = [];
    const visible = doc.layers.filter((l) => !l.hidden);
    const runsFor = async (list) => {
      const out = [];
      for (const l of list) {
        try {
          const { bytes, type } = await TW.toRasterBytes(l.src);
          out.push(new D.ImageRun({
            type, data: bytes,
            transformation: { width: Math.round(l.w), height: Math.round(l.h), rotation: l.rotation || undefined, flip: (l.flipX || l.flipY) ? { horizontal: l.flipX, vertical: l.flipY } : undefined },
            altText: { name: l.name, description: l.name, title: l.name },
            floating: {
              horizontalPosition: { relative: D.HorizontalPositionRelativeFrom.PAGE, offset: Math.round(l.x * 9525) },
              verticalPosition: { relative: D.VerticalPositionRelativeFrom.PAGE, offset: Math.round(l.y * 9525) },
              behindDocument: l.behind, allowOverlap: true, lockAnchor: true,
              wrap: { type: D.TextWrappingType.NONE },
              zIndex: (l.behind ? 0 : 10000) + doc.layers.indexOf(l) + 1,
            },
          }));
        } catch (e) { console.warn('imagem ignorada', e); }
      }
      return out;
    };
    const byPage = {};
    visible.forEach((l) => (byPage[l.page] = byPage[l.page] || []).push(l));
    for (const [pg, ls] of Object.entries(byPage)) {
      const ti = blockPages.findIndex((x) => x === Number(pg));
      const runs = await runsFor(ls);
      if (ti >= 0 && ti < tops.length) (imagesByTop[ti] = imagesByTop[ti] || []).push(...runs);
      else orphan.push({ page: Number(pg), runs });
    }

    let carry = [];
    const P = (opts) => {
      if (carry.length) { opts.children = [...carry, ...(opts.children || [])]; carry = []; }
      return new D.Paragraph(opts);
    };

    const runsOf = (node, fmt = {}) => {
      const out = [];
      const walk = (n, f) => {
        for (const c of n.childNodes) {
          if (c.nodeType === 3) {
            if (c.data) out.push(new D.TextRun({ text: c.data, ...runFmt(f) }));
            continue;
          }
          if (c.nodeType !== 1) continue;
          const t = c.tagName;
          if (t === 'UL' || t === 'OL' || t === 'TABLE' || c.classList.contains('tw-table')) continue;
          if (t === 'BR') { out.push(new D.TextRun({ break: 1 })); continue; }
          const nf = { ...f };
          if (t === 'B' || t === 'STRONG') nf.bold = true;
          if (t === 'I' || t === 'EM') nf.italics = true;
          if (t === 'U') nf.underline = true;
          if (t === 'S' || t === 'STRIKE' || t === 'DEL') nf.strike = true;
          if (t === 'SUB') nf.subScript = true;
          if (t === 'SUP') nf.superScript = true;
          if (t === 'CODE') nf.font = 'Consolas';
          const st = c.style;
          if (st.fontWeight) nf.bold = st.fontWeight === 'bold' || st.fontWeight === 'bolder' || Number(st.fontWeight) >= 600;
          if (st.fontStyle) nf.italics = st.fontStyle === 'italic' || st.fontStyle === 'oblique';
          const deco = st.textDecorationLine || st.textDecoration;
          if (deco) { if (/underline/.test(deco)) nf.underline = true; if (/line-through/.test(deco)) nf.strike = true; }
          if (st.color && st.color !== 'inherit') nf.color = hex(st.color);
          if (st.backgroundColor) nf.bg = hex(st.backgroundColor);
          if (st.fontFamily) nf.font = TW.fonts.familyFromStack(st.fontFamily);
          if (st.fontSize) nf.size = ptOf(st.fontSize, f.size || 11);
          if (st.verticalAlign === 'super') nf.superScript = true;
          if (st.verticalAlign === 'sub') nf.subScript = true;
          if (t === 'A' && c.getAttribute('href')) {
            const sub = runsOf(c, { ...nf, color: nf.color || '2457D6', underline: true });
            out.push(new D.ExternalHyperlink({ link: c.getAttribute('href'), children: sub }));
            continue;
          }
          walk(c, nf);
        }
      };
      walk(node, fmt);
      return out;
    };
    const runFmt = (f) => ({
      bold: f.bold || undefined, italics: f.italics || undefined, underline: f.underline ? {} : undefined, strike: f.strike || undefined,
      color: f.color || undefined, font: f.font || undefined, size: f.size ? Math.round(f.size * 2) : undefined,
      superScript: f.superScript || undefined, subScript: f.subScript || undefined,
      shading: f.bg ? { type: D.ShadingType.CLEAR, color: 'auto', fill: f.bg } : undefined,
    });

    const paraOpts = (el, def = {}) => {
      const st = el.style;
      const align = { center: D.AlignmentType.CENTER, right: D.AlignmentType.RIGHT, justify: D.AlignmentType.JUSTIFIED }[st.textAlign] || undefined;
      const spacing = { ...def.spacing };
      if (st.lineHeight) { const lh = parseFloat(st.lineHeight); if (lh > 0 && lh < 6) { spacing.line = Math.round(lh * 240); spacing.lineRule = D.LineRuleType.AUTO; } }
      if (st.paddingTop) spacing.before = Math.round((ptOf(st.paddingTop) || 0) * 20);
      if (st.paddingBottom) spacing.after = Math.round((ptOf(st.paddingBottom) || 0) * 20);
      const ind = st.marginLeft ? Math.round((ptOf(st.marginLeft) || 0) * 20) : 0;
      return { alignment: align, spacing, indent: ind ? { left: ind } : def.indent };
    };

    let olInstance = 0;
    const out = [];
    const listToParas = (list, level, ordered, instance, checklist) => {
      for (const li of Array.from(list.children)) {
        if (li.tagName !== 'LI') continue;
        const children = runsOf(li);
        if (checklist) children.unshift(new D.TextRun({ text: li.dataset.checked === 'true' ? '☑ ' : '☐ ' }));
        const inner = li.querySelector(':scope > p, :scope > h1, :scope > h2, :scope > h3, :scope > h4');
        const base = paraOpts(inner || li, { spacing: { after: 40 } });
        if (checklist) out.push(P({ ...base, children, indent: { left: 360 * (level + 1) } }));
        else out.push(P({ ...base, children, numbering: { reference: ordered ? 'tw-numbers' : 'tw-bullets', level: Math.min(level, 8), instance: ordered ? instance : 0 } }));
        for (const sub of li.querySelectorAll(':scope > ul, :scope > ol')) {
          const subOrdered = sub.tagName === 'OL';
          listToParas(sub, level + 1, subOrdered, subOrdered ? ++olInstance : 0, sub.classList.contains('tw-checklist'));
        }
      }
    };

    const tableOf = (table) => {
      const rows = Array.from(table.rows).map((tr, ri) => new D.TableRow({
        tableHeader: ri === 0 && tr.querySelector('th') ? true : undefined,
        children: Array.from(tr.cells).map((td) => {
          const paras = [];
          const blocks = td.querySelectorAll(':scope > p, :scope > h1, :scope > h2, :scope > h3, :scope > h4');
          if (blocks.length) blocks.forEach((b) => paras.push(new D.Paragraph({ ...paraOpts(b), children: runsOf(b, td.tagName === 'TH' ? { bold: true } : {}) })));
          else paras.push(new D.Paragraph({ ...paraOpts(td), children: runsOf(td, td.tagName === 'TH' ? { bold: true } : {}) }));
          return new D.TableCell({
            children: paras,
            columnSpan: td.colSpan > 1 ? td.colSpan : undefined,
            rowSpan: td.rowSpan > 1 ? td.rowSpan : undefined,
            shading: td.tagName === 'TH' ? { type: D.ShadingType.CLEAR, color: 'auto', fill: 'F3F4F7' } : undefined,
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
          });
        }),
      }));
      return new D.Table({ rows, width: { size: 100, type: D.WidthType.PERCENTAGE } });
    };

    const convert = (el) => {
      const t = el.tagName;
      if (el.classList.contains('tw-page-break')) { out.push(P({ children: [new D.PageBreak()] })); return; }
      if (el.classList.contains('tw-table') || t === 'TABLE') {
        const table = t === 'TABLE' ? el : el.querySelector('table');
        if (table) out.push(tableOf(table));
        return;
      }
      if (t === 'HR') { out.push(P({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: 'CFD3DB', space: 1 } }, spacing: { after: 160 } })); return; }
      if (t === 'UL' || t === 'OL') { listToParas(el, 0, t === 'OL', t === 'OL' ? ++olInstance : 0, el.classList.contains('tw-checklist')); return; }
      if (t === 'BLOCKQUOTE') {
        const inner = el.querySelectorAll(':scope > p, :scope > h1, :scope > h2, :scope > h3, :scope > h4');
        const targets = inner.length ? Array.from(inner) : [el];
        for (const b of targets) out.push(P({
          ...paraOpts(b, { spacing: { after: 120 } }), children: runsOf(b, { color: '62656D' }),
          indent: { left: 300 }, border: { left: { style: D.BorderStyle.SINGLE, size: 18, color: 'C7CBD4', space: 10 } },
        }));
        return;
      }
      if (t === 'PRE') {
        const lines = el.textContent.split('\n');
        lines.forEach((line, i) => out.push(P({
          children: [new D.TextRun({ text: line || ' ', font: 'Consolas', size: 19 })],
          shading: { type: D.ShadingType.CLEAR, color: 'auto', fill: 'F2F3F6' },
          spacing: { after: i === lines.length - 1 ? 160 : 0, line: 264 },
        })));
        return;
      }
      if (/^H[1-4]$/.test(t)) {
        out.push(P({ ...paraOpts(el), heading: D.HeadingLevel['HEADING_' + t[1]], children: runsOf(el, { size: HEAD_SIZE[t], bold: true }) }));
        return;
      }
      out.push(P({ ...paraOpts(el), children: runsOf(el) }));
    };

    tops.forEach((el, i) => {
      if (imagesByTop[i]) carry.push(...imagesByTop[i]);
      convert(el);
    });
    if (carry.length) out.push(P({ children: [] }));
    // páginas que só têm imagens (sem texto)
    orphan.sort((a, b) => a.page - b.page).forEach((o) => {
      out.push(new D.Paragraph({ children: [new D.PageBreak()] }));
      out.push(new D.Paragraph({ children: o.runs }));
    });
    if (!out.length) out.push(new D.Paragraph({ children: [] }));

    const bullets = ['•', '◦', '▪', '•', '◦', '▪', '•', '◦', '▪'];
    const numFmts = [D.LevelFormat.DECIMAL, D.LevelFormat.LOWER_LETTER, D.LevelFormat.LOWER_ROMAN];
    const numbering = {
      config: [
        { reference: 'tw-bullets', levels: bullets.map((b, i) => ({ level: i, format: D.LevelFormat.BULLET, text: b, alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 520 + i * 400, hanging: 300 } } } })) },
        { reference: 'tw-numbers', levels: bullets.map((_, i) => ({ level: i, format: numFmts[i % 3], text: `%${i + 1}.`, alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 520 + i * 400, hanging: 360 } } } })) },
      ],
    };

    const size = TW.PAGE_SIZES[doc.page.size];
    const landscape = doc.page.orientation === 'landscape';
    const footers = doc.page.pageNumbers ? {
      default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ children: [D.PageNumber.CURRENT], size: 18, color: '62656D' })] })] }),
    } : undefined;

    // fontes importadas (TTF/OTF) vão embutidas no .docx
    const used = TW.fonts.usedFamilies(TW.editor.root);
    const embed = [];
    for (const f of TW.fonts.state.fonts) {
      if (!used.has(f.family)) continue;
      const pick = (w, s) => f.faces.find((x) => (x.format === 'truetype' || x.format === 'opentype') && x.style === s && (x.weight === w || x.weight.includes(' ')));
      const reg = pick('400', 'normal');
      if (!reg) continue;
      const b = pick('700', 'normal'), it = pick('400', 'italic'), bi = pick('700', 'italic');
      embed.push({ name: f.family, data: new Uint8Array(reg.data), bold: b ? new Uint8Array(b.data) : undefined, italic: it ? new Uint8Array(it.data) : undefined, boldItalic: bi ? new Uint8Array(bi.data) : undefined });
    }

    const make = (fonts) => new D.Document({
      creator: 'Typewriter++',
      title: doc.title,
      fonts: fonts.length ? fonts : undefined,
      background: doc.page.pageColor && !isDarkColor(doc.page.pageColor) ? { color: hex(doc.page.pageColor) } : undefined,
      numbering,
      styles: {
        default: {
          document: { run: { font: 'Arial', size: 22, color: '1F1F22' }, paragraph: { spacing: { line: 360, after: 120 } } },
          heading1: { run: { font: 'Arial', size: 44, bold: true, color: '1F1F22' }, paragraph: { spacing: { before: 280, after: 120, line: 300 } } },
          heading2: { run: { font: 'Arial', size: 34, bold: true, color: '1F1F22' }, paragraph: { spacing: { before: 240, after: 100, line: 312 } } },
          heading3: { run: { font: 'Arial', size: 28, bold: true, color: '1F1F22' }, paragraph: { spacing: { before: 200, after: 80, line: 324 } } },
          heading4: { run: { font: 'Arial', size: 24, bold: true, color: '62656D' }, paragraph: { spacing: { before: 160, after: 80, line: 336 } } },
          hyperlink: { run: { color: '2457D6', underline: { type: D.UnderlineType.SINGLE } } },
        },
      },
      sections: [{
        properties: {
          page: {
            size: { width: twip(size.w), height: twip(size.h), orientation: landscape ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT },
            margin: { top: twip(doc.page.margins.top), right: twip(doc.page.margins.right), bottom: twip(doc.page.margins.bottom), left: twip(doc.page.margins.left) },
          },
        },
        footers,
        children: out,
      }],
    });
    try {
      return await D.Packer.toBlob(make(embed));
    } catch (e) {
      if (!embed.length) throw e;
      console.warn('falha ao embutir fontes; exportando sem elas', e);
      return await D.Packer.toBlob(make([]));
    }
  }

  /* ---------------- diálogo ---------------- */
  const FORMATS = [
    { id: 'pdf', label: 'PDF', ext: '.pdf', icon: 'file', desc: 'Download direto, idêntico à tela, com imagens e fontes.' },
    { id: 'print', label: 'PDF vetorial', ext: 'imprimir', icon: 'printer', desc: 'Texto nítido e selecionável. Escolha “Salvar como PDF”.' },
    { id: 'docx', label: 'Word', ext: '.docx', icon: 'file', desc: 'Editável no Word/Google Docs. Imagens flutuantes nas mesmas posições.' },
    { id: 'png', label: 'Imagem PNG', ext: '.png/.zip', icon: 'image', desc: 'Uma imagem por página, em alta resolução.' },
    { id: 'html', label: 'Página web', ext: '.html', icon: 'code', desc: 'Arquivo único com imagens e fontes embutidas.' },
    { id: 'md', label: 'Markdown', ext: '.md', icon: 'hash', desc: 'Texto estruturado; imagens embutidas.' },
    { id: 'txt', label: 'Texto', ext: '.txt', icon: 'type', desc: 'Apenas o texto, sem formatação.' },
    { id: 'twpp', label: 'Projeto', ext: '.twpp', icon: 'layers', desc: 'Backup completo para reabrir aqui (camadas e fontes).' },
  ];

  function dialog(initial = 'pdf') {
    let fmt = initial;
    const grid = h('div', { class: 'export-grid' });
    const opts = h('div', { class: 'export-opts' });
    const renderOpts = () => {
      opts.innerHTML = '';
      const visual = ['pdf', 'print', 'png', 'html'].includes(fmt);
      if (visual) {
        const paperSeg = h('div', { class: 'seg' },
          h('button', { class: prefs.paper === 'light' ? 'on' : '', onclick: () => { prefs.paper = 'light'; savePrefs(); renderOpts(); } }, 'Papel claro'),
          h('button', { class: prefs.paper === 'screen' ? 'on' : '', onclick: () => { prefs.paper = 'screen'; savePrefs(); renderOpts(); } }, 'Como na tela'),
        );
        opts.append(h('div', { class: 'field' }, h('span', null, 'Aparência'), paperSeg));
      }
      if (fmt === 'pdf' || fmt === 'png') {
        const q = h('div', { class: 'seg' }, ...[[1.5, 'Leve'], [2, 'Padrão'], [3, 'Alta'], [4, 'Máxima']].map(([v, l]) => h('button', { class: prefs.quality === v ? 'on' : '', onclick: () => { prefs.quality = v; savePrefs(); renderOpts(); } }, l)));
        opts.append(h('div', { class: 'field' }, h('span', null, 'Resolução'), q));
      }
      if (fmt === 'docx') opts.append(h('p', { class: 'muted small' }, 'Fontes importadas em TTF/OTF são embutidas no arquivo. Opacidade das imagens não é suportada pelo Word.'));
      if (fmt === 'print') opts.append(h('p', { class: 'muted small' }, 'Na janela de impressão, escolha o destino “Salvar como PDF”, margens “Nenhuma” e ative “Gráficos de plano de fundo”.'));
    };
    const renderGrid = () => {
      grid.innerHTML = '';
      for (const f of FORMATS) {
        grid.append(h('button', { class: 'export-card' + (fmt === f.id ? ' on' : ''), onclick: () => { fmt = f.id; renderGrid(); renderOpts(); } },
          h('div', { class: 'ec-icon', html: TW.icon(f.icon, 20) }),
          h('div', { class: 'ec-body' }, h('div', { class: 'ec-title' }, f.label, h('span', { class: 'ec-ext' }, f.ext)), h('div', { class: 'ec-desc' }, f.desc)),
        ));
      }
    };
    renderGrid();
    renderOpts();
    ui.dialog({
      title: 'Exportar documento', width: 720,
      body: h('div', null, grid, opts),
      footer: (close) => [
        h('span', { class: 'muted small grow' }, `${S.pages} página${S.pages > 1 ? 's' : ''} · ${S.doc.layers.length} imagem(ns)`),
        h('button', { class: 'btn ghost', onclick: close }, 'Cancelar'),
        h('button', { class: 'btn primary', onclick: () => { close(); setTimeout(() => run(fmt), 50); }, html: TW.icon('download', 16) + 'Exportar' }),
      ],
    });
  }

  async function run(fmt) {
    TW.store.select(null);
    await TW.app.saveNow();
    await (document.fonts ? document.fonts.ready : null);
    switch (fmt) {
      case 'pdf': return exportPDF();
      case 'print': return printDoc();
      case 'docx': return exportDOCX();
      case 'png': return exportPNG();
      case 'html': return exportHTML();
      case 'md': return exportMD();
      case 'txt': return exportTXT();
      case 'twpp': return exportProject();
    }
  }

  TW.exporter = { run, dialog, buildPages };
})(window.TW);
