/* Typewriter++ — importação: DOCX, HTML, Markdown, TXT, projeto .twpp e imagens */
window.TW = window.TW || {};

(function (TW) {
  'use strict';
  const ui = TW.ui;
  const TOKEN = (i) => `⁣TWIMG${i}⁣`;

  /** troca <img> por marcadores de texto (para depois virarem camadas na posição certa) */
  function extractImages(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const images = [];
    doc.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src');
      if (!src) { img.remove(); return; }
      const i = images.length;
      images.push({ src, w: Number(img.getAttribute('width')) || 0, h: Number(img.getAttribute('height')) || 0, name: img.getAttribute('alt') || '' });
      img.replaceWith(doc.createTextNode(TOKEN(i)));
    });
    return { html: doc.body.innerHTML, images };
  }

  async function parseFile(file) {
    const name = file.name;
    const ext = (name.split('.').pop() || '').toLowerCase();
    const title = name.replace(/\.[^.]+$/, '');
    if (ext === 'twpp' || ext === 'json') {
      const data = JSON.parse(await file.text());
      if (data.app !== 'typewriter++' || !data.doc) throw new Error('arquivo de projeto inválido');
      return { kind: 'project', data };
    }
    if (file.type.startsWith('image/')) return { kind: 'image', file, title };
    let html = '';
    if (ext === 'docx') {
      const res = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, {
        styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh", "p[style-name='Quote'] => blockquote:fresh"],
      });
      html = res.value;
    } else if (ext === 'html' || ext === 'htm') {
      html = await file.text();
      const m = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html);
      if (m) html = m[1];
    } else if (ext === 'md' || ext === 'markdown') {
      html = marked.parse(await file.text(), { gfm: true, breaks: false });
      html = html.replace(/<li>\s*\[( |x)\]\s*/gi, (_, c) => `<li data-checked="${c.toLowerCase() === 'x'}">`);
      html = html.replace(/<ul>(\s*<li data-checked)/g, '<ul class="tw-checklist">$1');
    } else if (ext === 'txt' || file.type.startsWith('text/')) {
      const text = (await file.text()).replace(/\r/g, '');
      html = text.split(/\n/).map((l) => `<p>${TW.esc(l) || '<br>'}</p>`).join('');
    } else if (ext === 'doc' || ext === 'odt' || ext === 'pdf') {
      throw new Error(`.${ext} não é suportado — converta para .docx primeiro`);
    } else throw new Error('formato não reconhecido');
    const ex = extractImages(html);
    return { kind: 'html', title, html: ex.html, images: ex.images };
  }

  /** converte os marcadores em camadas, reservando o espaço no texto */
  async function placeImages(images) {
    if (!images.length) return;
    const root = TW.editor.root;
    const S = TW.state;
    let placed = 0, failed = 0;
    for (let i = 0; i < images.length; i++) {
      const tok = TOKEN(i);
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n, node = null;
      while ((n = w.nextNode())) if (n.data.includes(tok)) { node = n; break; }
      let src = images[i].src;
      let img;
      try {
        if (!src.startsWith('data:')) src = await TW.urlToDataURL(src);
        img = await TW.loadImage(src);
      } catch (e) {
        failed++;
        if (node) node.data = node.data.replace(tok, '');
        continue;
      }
      const g = TW.store.geom();
      const nw = img.naturalWidth || images[i].w || 400, nh = img.naturalHeight || images[i].h || 300;
      const s = Math.min(1, (images[i].w || nw) / nw, g.cw / nw, (g.ch * 0.9) / nh);
      const lw = nw * s, lh = nh * s;
      let page = 0, x = g.ml, y = g.mt;
      if (node) {
        const block = node.parentElement.closest('p,h1,h2,h3,h4,li,td,th,blockquote') || node.parentElement;
        node.data = node.data.replace(tok, '');
        const alone = !block.textContent.replace(/[⁣\s]/g, '') && block.tagName === 'P';
        if (alone) {
          block.innerHTML = '<br>';
          block.style.paddingBottom = Math.max(0, lh - 18) + 'px';
        }
        TW.pagination.runNow();
        const base = root.getBoundingClientRect();
        const r = block.getBoundingClientRect();
        const ey = (r.top - base.top) / S.zoom;
        page = TW.clamp(Math.floor(ey / g.pitch), 0, S.pages - 1);
        y = g.mt + ey - page * g.pitch;
        const align = getComputedStyle(block).textAlign;
        x = /center/.test(align) ? (g.w - lw) / 2 : /right|end/.test(align) ? g.w - g.mr - lw : g.ml;
      }
      TW.store.addLayer({ src, w: lw, h: lh, naturalW: nw, naturalH: nh, page, x, y, name: images[i].name || `Imagem ${i + 1}` });
      placed++;
    }
    TW.store.select(null);
    TW.store.checkpoint();
    TW.state.past = [];
    TW.editor.history.reset();
    TW.editor.afterChange();
    if (placed) ui.toast(`${placed} imagem(ns) importada(s) como camadas`, 'success');
    if (failed) ui.toast(`${failed} imagem(ns) externa(s) não puderam ser baixadas`, 'error');
  }

  async function importInto(parsed) {
    if (parsed.kind === 'image') return TW.layers.addFiles([parsed.file]);
    if (parsed.kind === 'project') {
      TW.editor.insertHTML(TW.editor.sanitize(parsed.data.doc.html).html);
      return;
    }
    TW.editor.insertHTML(TW.editor.sanitize(parsed.html).html);
    await placeImages(parsed.images);
  }

  async function openAsNew(parsed) {
    if (parsed.kind === 'project') {
      const d = parsed.data;
      if (d.fonts && d.fonts.length) {
        await TW.fonts.add(d.fonts.flatMap((f) => f.faces.map((x) => ({ family: f.family, face: { ...x, data: TW.base64ToBytes(x.data).buffer } }))), 'file');
      }
      await TW.app.createDoc({ title: d.doc.title, html: d.doc.html, layers: d.doc.layers, page: d.doc.page });
      return;
    }
    if (parsed.kind === 'image') {
      await TW.app.createDoc({ title: parsed.title });
      await TW.layers.addFiles([parsed.file]);
      return;
    }
    await TW.app.createDoc({ title: parsed.title, html: parsed.html });
    await placeImages(parsed.images);
    TW.app.saveNow();
  }

  const ACCEPT = '.docx,.html,.htm,.md,.markdown,.txt,.twpp,.json,image/*';

  async function importFiles(files, { intoCurrent = false } = {}) {
    for (const f of files) {
      try {
        const parsed = await parseFile(f);
        if (intoCurrent && TW.state.doc) await importInto(parsed);
        else await openAsNew(parsed);
      } catch (e) {
        console.error(e);
        ui.toast(`Não foi possível abrir “${f.name}”: ${e.message}`, 'error');
      }
      if (!intoCurrent) break; // abre só o primeiro como documento
    }
  }

  TW.importer = {
    ACCEPT, parseFile, placeImages, importFiles,
    async pickAndImport(opts = { intoCurrent: false }) {
      const files = await TW.pickFiles(ACCEPT, !!opts.intoCurrent);
      if (files.length) importFiles(files, opts);
    },
  };
})(window.TW);
