/* Typewriter++ — editor de texto (contenteditable) com histórico próprio, colagem limpa e comandos */
window.TW = window.TW || {};

(function (TW) {
  'use strict';

  /* ---------------- barramento de eventos ---------------- */
  const handlers = {};
  TW.bus = {
    on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); },
    emit(ev, data) { (handlers[ev] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } }); },
  };

  const COUNT = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div,td,th,tr,hr,br,ul,ol,table';
  const TEXTBLOCKS = 'p,h1,h2,h3,h4,h5,h6,li,pre,blockquote';

  let root = null;
  let savedRange = null;
  let pendingFontSize = null;

  /* ---------------- seleção serializável (ignora espaçadores) ---------------- */
  function pointOffset(node, offset) {
    const r = document.createRange();
    r.setStart(root, 0);
    r.setEnd(node, offset);
    const frag = r.cloneContents();
    frag.querySelectorAll('.tw-spacer').forEach((e) => e.remove());
    return frag.textContent.length + frag.querySelectorAll(COUNT).length;
  }

  function offsetPoint(target) {
    let count = 0;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeType === 1 && n.classList.contains('tw-spacer') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) {
        if (count + n.data.length >= target) return [n, target - count];
        count += n.data.length;
      } else if (n.matches(COUNT)) {
        count += 1;
        if (count === target) {
          if (n.tagName === 'BR' || n.tagName === 'HR') return [n.parentNode, Array.prototype.indexOf.call(n.parentNode.childNodes, n) + 1];
          return [n, 0];
        }
      }
    }
    return [root, root.childNodes.length];
  }

  function inEditor(node) { return root && node && (node === root || root.contains(node)); }

  function saveSel() {
    const s = getSelection();
    if (!root || !s.rangeCount) return null;
    const r = s.getRangeAt(0);
    if (!inEditor(r.startContainer) || !inEditor(r.endContainer)) return null;
    try {
      const a = pointOffset(r.startContainer, r.startOffset);
      const b = r.collapsed ? a : pointOffset(r.endContainer, r.endOffset);
      return { a, b };
    } catch (e) { return null; }
  }

  function restoreSel(sel) {
    if (!sel || !root) return;
    try {
      const [sn, so] = offsetPoint(sel.a);
      const [en, eo] = sel.b === sel.a ? [sn, so] : offsetPoint(sel.b);
      const r = document.createRange();
      r.setStart(sn, so);
      r.setEnd(en, eo);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    } catch (e) { /* ignora */ }
  }

  function rememberRange() {
    const s = getSelection();
    if (s.rangeCount && inEditor(s.getRangeAt(0).commonAncestorContainer)) savedRange = s.getRangeAt(0).cloneRange();
  }

  function focusWithSelection() {
    if (!root) return;
    const s = getSelection();
    const has = s.rangeCount && inEditor(s.getRangeAt(0).commonAncestorContainer);
    if (document.activeElement !== root) root.focus({ preventScroll: true });
    if (!has && savedRange && inEditor(savedRange.commonAncestorContainer)) {
      s.removeAllRanges();
      s.addRange(savedRange);
    } else if (!has) {
      const r = document.createRange();
      r.selectNodeContents(root.lastElementChild || root);
      r.collapse(false);
      s.removeAllRanges();
      s.addRange(r);
    }
  }

  /* ---------------- HTML limpo ---------------- */
  function cleanClone() {
    const c = root.cloneNode(true);
    const parents = new Set();
    c.querySelectorAll('.tw-spacer').forEach((s) => { parents.add(s.parentNode); s.remove(); });
    parents.forEach((p) => p.normalize());
    return c;
  }
  const getHTML = () => cleanClone().innerHTML;
  const getText = () => {
    const c = cleanClone();
    c.querySelectorAll('p,h1,h2,h3,h4,li,pre,blockquote,tr,div').forEach((b) => b.append('\n'));
    c.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
    return c.textContent.replace(/\n{3,}/g, '\n\n').trim();
  };

  function ensureStructure() {
    // texto solto no nível raiz vira parágrafo
    let group = [];
    const flush = () => {
      if (!group.length) return;
      const p = document.createElement('p');
      group[0].before(p);
      group.forEach((n) => p.appendChild(n));
      group = [];
    };
    for (const n of Array.from(root.childNodes)) {
      const block = n.nodeType === 1 && (n.matches('p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,pre,div,table,hr') || n.classList.contains('tw-spacer'));
      if (n.nodeType === 3 && !n.data.trim() && !group.length) { n.remove(); continue; }
      if (block) flush(); else group.push(n);
    }
    flush();
    if (!root.firstElementChild) root.innerHTML = '<p><br></p>';
    // o documento sempre termina com um parágrafo editável
    const last = Array.from(root.children).filter((c) => !c.classList.contains('tw-spacer')).pop();
    if (last && last.matches('.tw-table, .tw-page-break, hr, table')) last.after(Object.assign(document.createElement('p'), { innerHTML: '<br>' }));
  }

  function setHTML(html) {
    root.innerHTML = sanitize(html || '<p><br></p>').html;
    ensureStructure();
    history.reset();
    afterChange(false);
  }

  /* ---------------- histórico próprio ---------------- */
  const history = {
    stack: [],
    index: -1,
    reset() {
      this.stack = [{ html: getHTML(), sel: null }];
      this.index = 0;
    },
    record() {
      const html = getHTML();
      if (this.stack[this.index] && this.stack[this.index].html === html) {
        this.stack[this.index].sel = saveSel();
        return;
      }
      this.stack = this.stack.slice(0, this.index + 1);
      this.stack.push({ html, sel: saveSel() });
      if (this.stack.length > 300) this.stack.shift();
      this.index = this.stack.length - 1;
    },
    apply(entry) {
      root.innerHTML = entry.html;
      TW.pagination.runNow();
      root.focus({ preventScroll: true });
      restoreSel(entry.sel);
      afterChange(false);
    },
    undo() {
      recordSoon.cancel();
      this.record();
      if (this.index <= 0) return false;
      this.index--;
      this.apply(this.stack[this.index]);
      return true;
    },
    redo() {
      if (this.index >= this.stack.length - 1) return false;
      this.index++;
      this.apply(this.stack[this.index]);
      return true;
    },
    canUndo() { return this.index > 0 || (this.stack[this.index] && this.stack[this.index].html !== getHTML()); },
    canRedo() { return this.index < this.stack.length - 1; },
  };
  const recordSoon = TW.debounce(() => history.record(), 450);

  function afterChange(dirty = true) {
    root.classList.toggle('is-empty', isEmpty());
    TW.pagination.schedule();
    if (dirty) TW.bus.emit('change');
    TW.bus.emit('content');
    queueState();
  }

  function isEmpty() {
    const kids = Array.from(root.children).filter((c) => !c.classList.contains('tw-spacer'));
    return kids.length <= 1 && !root.textContent.trim() && (!kids[0] || kids[0].tagName === 'P');
  }

  /* ---------------- sanitização (colar / importar) ---------------- */
  const KEEP = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'BR', 'HR', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'A', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'SUB', 'SUP', 'SPAN', 'COLGROUP', 'COL']);
  const DROP = new Set(['SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'CANVAS', 'VIDEO', 'AUDIO', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'FORM', 'HEAD']);
  const STYLE_OK = ['font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'color', 'background-color', 'font-family', 'font-size', 'text-align', 'line-height', 'margin-left', 'vertical-align', 'padding-top', 'padding-bottom', 'width'];

  function sanitize(html) {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    const images = [];
    const walk = (node, inPre) => {
      for (const n of Array.from(node.childNodes)) {
        if (n.nodeType === 8) { n.remove(); continue; }
        if (n.nodeType === 3) {
          if (!inPre) n.data = n.data.replace(/[\t\n\r ]+/g, ' ');
          continue;
        }
        if (n.nodeType !== 1) { n.remove(); continue; }
        let el = n;
        let tag = el.tagName;
        if (DROP.has(tag)) { el.remove(); continue; }
        if (tag === 'IMG') {
          const src = el.getAttribute('src');
          if (src) images.push({ src, w: Number(el.getAttribute('width')) || el.naturalWidth || 0, h: Number(el.getAttribute('height')) || 0 });
          el.remove();
          continue;
        }
        if (el.classList.contains('tw-spacer')) { el.remove(); continue; }
        const rename = (t) => {
          const ne = doc.createElement(t);
          for (const a of Array.from(el.attributes)) ne.setAttribute(a.name, a.value);
          while (el.firstChild) ne.appendChild(el.firstChild);
          el.replaceWith(ne);
          el = ne;
          tag = t.toUpperCase();
        };
        if (tag === 'H5' || tag === 'H6') rename('h4');
        else if (tag === 'FONT') {
          const color = el.getAttribute('color'), face = el.getAttribute('face');
          rename('span');
          if (color) el.style.color = color;
          if (face) el.style.fontFamily = face;
        } else if (tag === 'INS') rename('u');
        else if (tag === 'MARK') { rename('span'); if (!el.style.backgroundColor) el.style.backgroundColor = '#fff3a3'; }
        else if (tag === 'DIV' && (el.classList.contains('tw-page-break') || el.classList.contains('tw-table'))) { /* mantém */ }
        else if (tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE' || tag === 'HEADER' || tag === 'FOOTER' || tag === 'MAIN' || tag === 'ASIDE' || tag === 'FIGURE' || tag === 'FIGCAPTION' || tag === 'ADDRESS' || tag === 'DD' || tag === 'DT') {
          const hasBlock = el.querySelector('p,h1,h2,h3,h4,h5,h6,ul,ol,div,table,blockquote,pre,section,article');
          if (hasBlock) { const parent = el.parentNode; walk(el, inPre); while (el.firstChild) parent.insertBefore(el.firstChild, el); el.remove(); continue; }
          rename('p');
        } else if (!KEEP.has(tag) && tag !== 'DIV') {
          // desembrulha preservando o conteúdo
          walk(el, inPre || tag === 'PRE');
          const parent = el.parentNode;
          while (el.firstChild) parent.insertBefore(el.firstChild, el);
          el.remove();
          continue;
        }
        // atributos
        const keepStyle = [];
        for (const prop of STYLE_OK) {
          const v = el.style.getPropertyValue(prop);
          if (!v || /mso|var\(/.test(v)) continue;
          if (prop === 'width' && !/^(COL|TD|TH)$/.test(tag)) continue;
          if (prop === 'background-color' && /^(transparent|rgba\(0, 0, 0, 0\))$/.test(v)) continue;
          if ((prop === 'padding-top' || prop === 'padding-bottom') && !/^(P|H1|H2|H3|H4)$/.test(tag)) continue;
          keepStyle.push(`${prop}: ${v}`);
        }
        const href = tag === 'A' ? el.getAttribute('href') : null;
        const span = { colspan: el.getAttribute('colspan'), rowspan: el.getAttribute('rowspan') };
        const cls = (el.getAttribute('class') || '').split(/\s+/).filter((c) => /^tw-(checklist|table|page-break)$/.test(c)).join(' ');
        const checked = el.getAttribute('data-checked');
        for (const a of Array.from(el.attributes)) el.removeAttribute(a.name);
        if (keepStyle.length) el.setAttribute('style', keepStyle.join('; '));
        if (href && /^(https?:|mailto:|tel:|#)/i.test(href)) el.setAttribute('href', href);
        if (span.colspan) el.setAttribute('colspan', span.colspan);
        if (span.rowspan) el.setAttribute('rowspan', span.rowspan);
        if (cls) el.setAttribute('class', cls);
        if (checked && tag === 'LI') el.setAttribute('data-checked', checked);
        if (cls.includes('tw-page-break')) el.setAttribute('contenteditable', 'false');
        walk(el, inPre || tag === 'PRE');
        // tabelas sempre dentro do invólucro .tw-table
        if (tag === 'TABLE' && !(el.parentElement && el.parentElement.classList.contains('tw-table'))) {
          const wrap = doc.createElement('div');
          wrap.className = 'tw-table';
          el.replaceWith(wrap);
          wrap.appendChild(el);
        }
      }
    };
    walk(doc.body, false);
    // spans vazios de estilo
    doc.body.querySelectorAll('span:not([style])').forEach((s) => s.replaceWith(...s.childNodes));
    // células vazias e blocos vazios precisam de <br>
    doc.body.querySelectorAll('td,th,p,h1,h2,h3,h4,li').forEach((c) => { if (!c.textContent.trim() && !c.querySelector('br,ul,ol,table,p')) c.innerHTML = '<br>'; });
    // inline solto na raiz -> parágrafos
    const out = doc.body;
    let group = [];
    const flush = () => {
      if (!group.length) return;
      if (group.every((n) => n.nodeType === 3 && !n.data.trim())) { group.forEach((n) => n.remove()); group = []; return; }
      const p = doc.createElement('p');
      group[0].before(p);
      group.forEach((n) => p.appendChild(n));
      group = [];
    };
    for (const n of Array.from(out.childNodes)) {
      const block = n.nodeType === 1 && /^(P|H1|H2|H3|H4|UL|OL|BLOCKQUOTE|PRE|DIV|TABLE|HR)$/.test(n.tagName);
      if (block) flush(); else group.push(n);
    }
    flush();
    return { html: out.innerHTML, images };
  }

  /* ---------------- comandos ---------------- */
  function exec(cmd, value = null) {
    focusWithSelection();
    TW.pagination.strip();
    document.execCommand('styleWithCSS', false, true);
    const ok = document.execCommand(cmd, false, value);
    afterCommand();
    return ok;
  }

  function afterCommand() {
    fixFontSizes();
    ensureStructure();
    history.record();
    afterChange();
    rememberRange();
  }

  function fixFontSizes() {
    if (!pendingFontSize) return;
    root.querySelectorAll('span[style*="xxx-large"], font[size="7"]').forEach((el) => {
      if (el.tagName === 'FONT') {
        const s = document.createElement('span');
        s.style.fontSize = pendingFontSize + 'pt';
        while (el.firstChild) s.appendChild(el.firstChild);
        el.replaceWith(s);
      } else el.style.fontSize = pendingFontSize + 'pt';
    });
  }

  function setFontSize(pt) {
    pt = TW.clamp(Math.round(pt * 2) / 2, 1, 400);
    pendingFontSize = pt;
    exec('fontSize', '7');
    // filhos com tamanho próprio dentro da seleção também mudam
    const s = getSelection();
    if (s.rangeCount && !s.isCollapsed) {
      const r = s.getRangeAt(0);
      root.querySelectorAll('[style*="font-size"]').forEach((el) => { if (r.intersectsNode(el) && el.style.fontSize !== pt + 'pt' && isInside(r, el)) el.style.fontSize = pt + 'pt'; });
    }
    TW.bus.emit('state');
  }

  function isInside(range, el) {
    const r = document.createRange();
    r.selectNodeContents(el);
    return range.compareBoundaryPoints(Range.START_TO_START, r) <= 0 && range.compareBoundaryPoints(Range.END_TO_END, r) >= 0;
  }

  function setFont(family) {
    TW.fonts.touchRecent(family);
    exec('fontName', TW.fonts.stackFor(family));
  }

  function selectedBlocks() {
    focusWithSelection();
    const s = getSelection();
    if (!s.rangeCount) return [];
    const r = s.getRangeAt(0);
    const start = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    const cands = Array.from(root.querySelectorAll(TEXTBLOCKS)).filter((el) => !el.querySelector('p,h1,h2,h3,h4,pre') && r.intersectsNode(el));
    if (!cands.length) {
      const b = start && start.closest(TEXTBLOCKS);
      if (b && inEditor(b)) return [b];
    }
    return cands;
  }

  function forBlocks(fn) {
    TW.pagination.strip();
    const blocks = selectedBlocks();
    blocks.forEach(fn);
    afterCommand();
  }

  function setLineHeight(v) { forBlocks((b) => { b.style.lineHeight = v; }); }
  function toggleSpace(which) {
    const prop = which === 'before' ? 'paddingTop' : 'paddingBottom';
    const blocks = selectedBlocks();
    const has = blocks.some((b) => parseFloat(b.style[prop]) > 0 || (which === 'after' && !b.style[prop]));
    forBlocks((b) => { b.style[prop] = has ? '0pt' : '10pt'; });
  }

  function indent(dir) {
    const blocks = selectedBlocks();
    if (blocks.some((b) => b.closest('li'))) return exec(dir > 0 ? 'indent' : 'outdent');
    forBlocks((b) => {
      const cur = parseFloat(b.style.marginLeft) || 0;
      const next = Math.max(0, cur + dir * 36);
      b.style.marginLeft = next ? next + 'pt' : '';
    });
  }

  function setBlock(tag) {
    if (tag === 'p' || /^h[1-4]$/.test(tag) || tag === 'blockquote' || tag === 'pre') {
      const cur = currentBlockTag();
      exec('formatBlock', `<${cur === tag && tag !== 'p' ? 'p' : tag}>`);
    }
  }

  function currentBlockTag() {
    const s = getSelection();
    if (!s.rangeCount) return 'p';
    let n = s.getRangeAt(0).startContainer;
    if (n.nodeType === 3) n = n.parentElement;
    const b = n && n.closest && n.closest('p,h1,h2,h3,h4,pre,blockquote,li');
    return b && inEditor(b) ? b.tagName.toLowerCase() : 'p';
  }

  function toggleChecklist() {
    focusWithSelection();
    const s = getSelection();
    let n = s.rangeCount ? s.getRangeAt(0).startContainer : null;
    if (n && n.nodeType === 3) n = n.parentElement;
    const ul = n && n.closest('ul');
    if (ul && inEditor(ul) && ul.classList.contains('tw-checklist')) return exec('insertUnorderedList');
    if (!(ul && inEditor(ul))) exec('insertUnorderedList');
    const s2 = getSelection();
    let n2 = s2.rangeCount ? s2.getRangeAt(0).startContainer : null;
    if (n2 && n2.nodeType === 3) n2 = n2.parentElement;
    const ul2 = n2 && n2.closest('ul');
    if (ul2) {
      ul2.classList.add('tw-checklist');
      history.record();
      afterChange();
    }
  }

  function insertHTML(html) {
    focusWithSelection();
    TW.pagination.strip();
    document.execCommand('insertHTML', false, html);
    afterCommand();
  }

  function insertTable(rows, cols) {
    const row = '<tr>' + '<td><br></td>'.repeat(cols) + '</tr>';
    insertHTML(`<div class="tw-table"><table><tbody>${row.repeat(rows)}</tbody></table></div><p><br></p>`);
  }

  function currentCell() {
    const s = getSelection();
    let n = s.rangeCount ? s.getRangeAt(0).startContainer : null;
    if (n && n.nodeType === 3) n = n.parentElement;
    const c = n && n.closest && n.closest('td,th');
    return c && inEditor(c) ? c : null;
  }

  function tableOp(op) {
    const cell = currentCell();
    if (!cell) return;
    TW.pagination.strip();
    const tr = cell.parentElement;
    const table = cell.closest('table');
    const ci = Array.prototype.indexOf.call(tr.children, cell);
    const rows = Array.from(table.rows);
    const newCell = (tag = 'td') => Object.assign(document.createElement(tag), { innerHTML: '<br>' });
    if (op === 'rowAbove' || op === 'rowBelow') {
      const nr = document.createElement('tr');
      for (let i = 0; i < tr.children.length; i++) nr.appendChild(newCell());
      op === 'rowAbove' ? tr.before(nr) : tr.after(nr);
    } else if (op === 'colLeft' || op === 'colRight') {
      rows.forEach((r) => {
        const ref = r.children[ci];
        const c = newCell(ref && ref.tagName === 'TH' ? 'th' : 'td');
        if (!ref) r.appendChild(c); else op === 'colLeft' ? ref.before(c) : ref.after(c);
      });
    } else if (op === 'delRow') {
      if (rows.length <= 1) return tableOp('delTable');
      tr.remove();
    } else if (op === 'delCol') {
      if (tr.children.length <= 1) return tableOp('delTable');
      rows.forEach((r) => r.children[ci] && r.children[ci].remove());
    } else if (op === 'header') {
      const first = rows[0];
      Array.from(first.children).forEach((c) => {
        const ne = document.createElement(c.tagName === 'TH' ? 'td' : 'th');
        ne.innerHTML = c.innerHTML;
        c.replaceWith(ne);
      });
    } else if (op === 'delTable') {
      const wrap = table.closest('.tw-table') || table;
      const p = Object.assign(document.createElement('p'), { innerHTML: '<br>' });
      wrap.replaceWith(p);
      const r = document.createRange();
      r.setStart(p, 0);
      r.collapse(true);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    }
    afterCommand();
  }

  function insertPageBreak() {
    insertHTML('<div class="tw-page-break" contenteditable="false"></div><p><br></p>');
  }

  function clearFormatting() {
    exec('removeFormat');
    forBlocks((b) => { b.removeAttribute('style'); });
  }

  /* ---------------- estado para a barra de ferramentas ---------------- */
  let stateRaf = 0;
  function queueState() {
    if (stateRaf) return;
    stateRaf = 1;
    TW.frame(() => { stateRaf = 0; TW.bus.emit('state', getState()); });
  }

  function getState() {
    const s = getSelection();
    const st = { block: 'p', font: 'Arial', size: 11, align: 'left', color: null, bg: null, inTable: false, list: null, link: null, lineHeight: 1.5 };
    if (!root || !s.rangeCount || !inEditor(s.getRangeAt(0).startContainer)) return st;
    let n = s.getRangeAt(0).startContainer;
    if (n.nodeType === 3) n = n.parentElement;
    if (!n) return st;
    const cs = getComputedStyle(n);
    st.block = currentBlockTag();
    st.font = TW.fonts.familyFromStack(cs.fontFamily) || 'Arial';
    st.size = Math.round((parseFloat(cs.fontSize) * 0.75) * 2) / 2;
    const blk = n.closest('p,h1,h2,h3,h4,li,pre,blockquote,td,th') || n;
    const bcs = getComputedStyle(blk);
    st.align = /center/.test(bcs.textAlign) ? 'center' : /right|end/.test(bcs.textAlign) ? 'right' : /justify/.test(bcs.textAlign) ? 'justify' : 'left';
    st.lineHeight = bcs.lineHeight === 'normal' ? 1.2 : Math.round((parseFloat(bcs.lineHeight) / parseFloat(bcs.fontSize)) * 100) / 100;
    st.color = TW.rgbToHex(cs.color);
    let bgEl = n;
    while (bgEl && bgEl !== root) {
      const b = TW.rgbToHex(bgEl.style.backgroundColor);
      if (b) { st.bg = b; break; }
      bgEl = bgEl.parentElement;
    }
    st.inTable = !!n.closest('td,th');
    const list = n.closest('ul,ol');
    st.list = list && inEditor(list) ? (list.classList.contains('tw-checklist') ? 'check' : list.tagName.toLowerCase()) : null;
    const a = n.closest('a');
    st.link = a && inEditor(a) ? a.getAttribute('href') : null;
    for (const c of ['bold', 'italic', 'underline', 'strikeThrough', 'superscript', 'subscript']) {
      try { st[c] = document.queryCommandState(c); } catch (e) { st[c] = false; }
    }
    return st;
  }

  /* ---------------- links ---------------- */
  function setLink(url, text) {
    focusWithSelection();
    const s = getSelection();
    url = url.trim();
    if (url && !/^(https?:|mailto:|tel:|#)/i.test(url)) url = 'https://' + url;
    let n = s.rangeCount ? s.getRangeAt(0).startContainer : null;
    if (n && n.nodeType === 3) n = n.parentElement;
    const a = n && n.closest('a');
    if (a && inEditor(a)) {
      if (!url) { const r = document.createRange(); r.selectNode(a); s.removeAllRanges(); s.addRange(r); return exec('unlink'); }
      a.setAttribute('href', url);
      if (text && text !== a.textContent) a.textContent = text;
      return afterCommand();
    }
    if (!url) return;
    if (s.isCollapsed || (text && text !== s.toString())) {
      insertHTML(`<a href="${TW.esc(url)}">${TW.esc(text || url)}</a>&nbsp;`);
    } else exec('createLink', url);
  }

  /* ---------------- teclado ---------------- */
  function onKeyDown(e) {
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    // Ctrl+Z decide entre texto e camadas pelo último foco (imagem selecionada → desfaz a camada)
    if (mod && !e.altKey && k === 'z') { e.preventDefault(); e.shiftKey ? TW.store.redo() : TW.store.undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); TW.store.redo(); return; }
    if (mod && !e.shiftKey && !e.altKey && (k === 'b' || k === 'i' || k === 'u')) {
      e.preventDefault();
      exec({ b: 'bold', i: 'italic', u: 'underline' }[k]);
      return;
    }
    if (mod && e.shiftKey && k === 'x') { e.preventDefault(); exec('strikeThrough'); return; }
    if (mod && k === 'enter') { e.preventDefault(); insertPageBreak(); return; }
    if (mod && e.altKey && /^[0-4]$/.test(e.key)) { e.preventDefault(); setBlock(e.key === '0' ? 'p' : 'h' + e.key); return; }
    if (mod && e.shiftKey && (e.key === '7' || e.code === 'Digit7')) { e.preventDefault(); exec('insertOrderedList'); return; }
    if (mod && e.shiftKey && (e.key === '8' || e.code === 'Digit8')) { e.preventDefault(); exec('insertUnorderedList'); return; }
    if (mod && e.shiftKey && (e.key === '9' || e.code === 'Digit9')) { e.preventDefault(); toggleChecklist(); return; }
    if (mod && e.shiftKey && ['l', 'e', 'r', 'j'].includes(k)) {
      e.preventDefault();
      exec({ l: 'justifyLeft', e: 'justifyCenter', r: 'justifyRight', j: 'justifyFull' }[k]);
      return;
    }
    if (mod && e.key === '\\') { e.preventDefault(); clearFormatting(); return; }
    if (mod && e.shiftKey && (e.key === '>' || e.key === '.')) { e.preventDefault(); stepFontSize(1); return; }
    if (mod && e.shiftKey && (e.key === '<' || e.key === ',')) { e.preventDefault(); stepFontSize(-1); return; }
    if (mod && e.key === '.' && !e.shiftKey) { e.preventDefault(); exec('superscript'); return; }
    if (mod && e.key === ',' && !e.shiftKey) { e.preventDefault(); exec('subscript'); return; }
    if (e.key === 'Tab') {
      e.preventDefault();
      if (currentCell()) return moveCell(e.shiftKey ? -1 : 1);
      if (getState().list) return indent(e.shiftKey ? -1 : 1);
      if (!e.shiftKey) insertText('    ');
      return;
    }
    // operações estruturais: tira os espaçadores antes para o navegador não se confundir
    if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Enter') TW.pagination.strip();
  }

  function moveCell(dir) {
    const cell = currentCell();
    const cells = Array.from(cell.closest('table').querySelectorAll('td,th'));
    let i = cells.indexOf(cell) + dir;
    if (i >= cells.length) { tableOp('rowBelow'); return moveCell(dir); }
    i = TW.clamp(i, 0, cells.length - 1);
    const r = document.createRange();
    r.selectNodeContents(cells[i]);
    r.collapse(dir < 0 ? false : true);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  }

  const SIZES = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72, 96];
  function stepFontSize(dir) {
    const cur = getState().size;
    let next;
    if (dir > 0) next = SIZES.find((s) => s > cur) || cur + 12;
    else next = [...SIZES].reverse().find((s) => s < cur) || Math.max(1, cur - 1);
    setFontSize(next);
  }

  function insertText(t) {
    focusWithSelection();
    document.execCommand('insertText', false, t);
  }

  /* ---------------- colar ---------------- */
  async function onPaste(e) {
    const cd = e.clipboardData;
    if (!cd) return;
    const files = Array.from(cd.files || []).filter((f) => f.type.startsWith('image/'));
    const html = cd.getData('text/html');
    if (files.length && !html) {
      e.preventDefault();
      TW.layers.addFiles(files);
      return;
    }
    e.preventDefault();
    TW.pagination.strip();
    if (html) {
      const res = sanitize(html);
      if (res.html.trim()) document.execCommand('insertHTML', false, res.html);
      if (res.images.length) TW.layers.addFromSources(res.images);
    } else {
      const text = cd.getData('text/plain');
      if (!text) return;
      if (/\n/.test(text)) {
        const paras = text.replace(/\r/g, '').split(/\n/).map((l) => `<p>${TW.esc(l) || '<br>'}</p>`).join('');
        document.execCommand('insertHTML', false, paras);
      } else document.execCommand('insertText', false, text);
    }
    afterCommand();
  }

  function onCopy(e) {
    const s = getSelection();
    if (!s.rangeCount) return;
    const frag = s.getRangeAt(0).cloneContents();
    if (!frag.querySelector || !frag.querySelector('.tw-spacer')) return;
    frag.querySelectorAll('.tw-spacer').forEach((x) => x.remove());
    const div = document.createElement('div');
    div.appendChild(frag);
    e.clipboardData.setData('text/html', div.innerHTML);
    e.clipboardData.setData('text/plain', s.toString());
    e.preventDefault();
    if (e.type === 'cut') {
      document.execCommand('delete');
      afterCommand();
    }
  }

  /* ---------------- init ---------------- */
  function init(el) {
    root = el;
    root.contentEditable = 'true';
    root.spellcheck = false; // sem sublinhado de erros de ortografia
    root.setAttribute('autocorrect', 'off');
    root.setAttribute('role', 'textbox');
    root.setAttribute('aria-multiline', 'true');
    root.dataset.placeholder = 'Comece a digitar…';
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { /* ignora */ }

    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('input', () => {
      if (TW.state) TW.state.lastFocus = 'text';
      fixFontSizes();
      if (!root.firstElementChild) ensureStructure();
      recordSoon();
      afterChange();
    });
    root.addEventListener('paste', onPaste);
    root.addEventListener('copy', onCopy);
    root.addEventListener('cut', onCopy);
    root.addEventListener('blur', rememberRange);
    root.addEventListener('mouseup', rememberRange);
    root.addEventListener('keyup', rememberRange);
    root.addEventListener('drop', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.files).some((f) => f.type.startsWith('image/'))) return; // tratado pelo canvas
      TW.pagination.strip();
      setTimeout(() => afterCommand(), 0);
    });
    root.addEventListener('mousedown', (e) => {
      const li = e.target.closest && e.target.closest('ul.tw-checklist > li');
      if (li && e.offsetX < 0) {
        e.preventDefault();
        li.dataset.checked = li.dataset.checked === 'true' ? 'false' : 'true';
        history.record();
        afterChange();
      }
    });
    root.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (a && (e.ctrlKey || e.metaKey)) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); }
    });
    document.addEventListener('selectionchange', () => {
      const s = getSelection();
      if (s.rangeCount && inEditor(s.getRangeAt(0).startContainer)) { queueState(); TW.bus.emit('selection'); }
    });
  }

  TW.editor = {
    init, get root() { return root; }, setHTML, getHTML, getText, cleanClone, sanitize, exec, insertHTML, insertText,
    setFont, setFontSize, stepFontSize, setLineHeight, toggleSpace, indent, setBlock, toggleChecklist,
    insertTable, tableOp, insertPageBreak, clearFormatting, setLink, getState, saveSel, restoreSel,
    focus: focusWithSelection, rememberRange, history, afterChange, SIZES,
    undo: () => history.undo(), redo: () => history.redo(),
    currentCell,
  };
})(window.TW);
