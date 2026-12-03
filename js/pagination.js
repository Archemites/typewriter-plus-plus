/* Typewriter++ — paginação estilo Google Docs.
 *
 * O texto é um único fluxo contenteditable; as folhas são desenhadas por trás.
 * Este módulo mede cada bloco/linha e insere "espaçadores" invisíveis que empurram
 * o conteúdo para a próxima folha quando uma linha cruzaria a margem inferior.
 * Parágrafos longos são quebrados linha a linha.
 */
window.TW = window.TW || {};

(function (TW) {
  'use strict';

  const BLOCKS = 'p,h1,h2,h3,h4,h5,h6,li,ul,ol,blockquote,pre,div,table,hr';
  const TEXTBLOCK = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div';

  let root = null;
  let raf = 0;
  let getGeom = () => null; // { ch, pitch, zoom, minPages }
  let onLayout = () => {};
  const layout = { pages: 1, blockPages: [] };

  const isSpacer = (n) => n && n.nodeType === 1 && n.classList.contains('tw-spacer');
  const elChildren = (el) => Array.from(el.children).filter((c) => !isSpacer(c));

  /* ----------------- remoção dos espaçadores ----------------- */
  function strip() {
    if (!root) return;
    const list = root.querySelectorAll('.tw-spacer');
    if (!list.length) return;
    const sel = TW.editor.saveSel();
    const parents = new Set();
    list.forEach((s) => { parents.add(s.parentNode); s.remove(); });
    parents.forEach((p) => p && p.normalize());
    TW.editor.restoreSel(sel);
  }

  /* ----------------- medição ----------------- */
  function collectUnits() {
    const units = [];
    const tops = elChildren(root);
    const topIndexOf = (el) => {
      let n = el;
      while (n && n.parentElement !== root) n = n.parentElement;
      return tops.indexOf(n);
    };
    const visit = (container) => {
      for (const c of elChildren(container)) {
        if (c.classList.contains('tw-page-break')) { units.push({ el: c, kind: 'break', ti: topIndexOf(c) }); continue; }
        if (c.matches('.tw-table, table, hr')) { units.push({ el: c, kind: 'block', ti: topIndexOf(c) }); continue; }
        if (!c.matches(BLOCKS)) continue; // inline solto — raro
        const blockKids = elChildren(c).filter((k) => k.matches(BLOCKS) || k.classList.contains('tw-page-break'));
        if (!blockKids.length) { units.push({ el: c, kind: 'text', ti: topIndexOf(c) }); continue; }
        // conteúdo inline antes do primeiro filho de bloco (ex.: <li>texto<ul>…</ul></li>)
        let hasInline = false;
        for (const n of c.childNodes) {
          if (n === blockKids[0]) break;
          if ((n.nodeType === 3 && n.data.trim()) || (n.nodeType === 1 && !isSpacer(n) && !n.matches(BLOCKS))) { hasInline = true; break; }
        }
        if (hasInline) units.push({ el: c, kind: 'text', ti: topIndexOf(c), until: blockKids[0] });
        visit(c);
      }
    };
    visit(root);
    return units;
  }

  function ownTextNodes(el) {
    const out = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (!n.data.length) continue;
      const owner = n.parentElement.closest(TEXTBLOCK + ',td,th');
      if (owner === el) out.push(n);
    }
    return out;
  }

  /** acha o (nó, deslocamento) do primeiro caractere cuja caixa começa abaixo de `threshold` (coordenada de tela) */
  function findLineStart(texts, threshold) {
    const r = document.createRange();
    const charTop = (t, k) => {
      r.setStart(t, k);
      r.setEnd(t, Math.min(t.data.length, k + 1));
      const rects = r.getClientRects();
      return rects.length ? rects[rects.length - 1].top : r.getBoundingClientRect().top;
    };
    for (const t of texts) {
      r.selectNodeContents(t);
      const rects = r.getClientRects();
      if (!rects.length) continue;
      if (rects[rects.length - 1].top < threshold) continue;
      if (charTop(t, 0) >= threshold) return [t, 0];
      let lo = 0, hi = t.data.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (charTop(t, mid) >= threshold) hi = mid; else lo = mid + 1;
      }
      return [t, lo];
    }
    return null;
  }

  function charOffsetIn(el, node, off) {
    const r = document.createRange();
    r.setStart(el, 0);
    r.setEnd(node, off);
    return r.toString().length;
  }

  function measure() {
    const g = getGeom();
    if (!root || !g || !root.isConnected || !root.offsetParent) return;
    const CH = g.ch - 1; // folga contra arredondamentos
    const P = g.pitch;
    const z = g.zoom || 1;
    const base = root.getBoundingClientRect().top;
    const local = (y) => (y - base) / z;

    const sp = Array.from(root.querySelectorAll('.tw-spacer'))
      .map((el) => ({ top: local(el.getBoundingClientRect().top), h: parseFloat(el.dataset.h || '0') }))
      .sort((a, b) => a.top - b.top);
    const nat = (y) => {
      let s = 0;
      for (const x of sp) { if (x.top + x.h <= y + 0.5) s += x.h; else break; }
      return y - s;
    };

    const units = collectUnits();
    for (const u of units) {
      const r = u.el.getBoundingClientRect();
      u.top = nat(local(r.top));
      u.bottom = nat(local(u.until ? u.until.getBoundingClientRect().top : r.bottom));
    }

    const lines = (u) => {
      const texts = ownTextNodes(u.el);
      if (!texts.length) return null;
      const rects = [];
      const rg = document.createRange();
      for (const t of texts) {
        rg.selectNodeContents(t);
        for (const rc of rg.getClientRects()) if (rc.height > 0) rects.push(rc);
      }
      const ls = [];
      for (const rc of rects) {
        const last = ls[ls.length - 1];
        if (last && rc.top < last.bottom - 2 && rc.bottom > last.top + 2) {
          last.top = Math.min(last.top, rc.top);
          last.bottom = Math.max(last.bottom, rc.bottom);
        } else ls.push({ top: rc.top, bottom: rc.bottom });
      }
      if (ls.length < 2) return null;
      const cs = getComputedStyle(u.el);
      const cTop = u.top + (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.borderTopWidth) || 0);
      const cBot = u.until ? u.bottom : u.bottom - (parseFloat(cs.paddingBottom) || 0) - (parseFloat(cs.borderBottomWidth) || 0);
      const gl = ls.map((l) => ({ top: nat(local(l.top)), bottom: nat(local(l.bottom)) }));
      return ls.map((l, i) => ({
        top: i === 0 ? cTop : (gl[i - 1].bottom + gl[i].top) / 2,
        bottom: i === ls.length - 1 ? Math.max(cBot, gl[i].bottom) : (gl[i].bottom + gl[i + 1].top) / 2,
        // limiar na tela para achar o 1º caractere da linha
        threshold: i === 0 ? -Infinity : (ls[i - 1].bottom + l.top) / 2,
        texts,
      }));
    };

    const anchorOf = (el) => {
      let a = el;
      while (a.parentElement && a.parentElement !== root && a.parentElement.matches('li,ul,ol,blockquote')) {
        const first = elChildren(a.parentElement)[0];
        if (first !== a) break;
        // não sobe se houver texto antes (ex.: <li>texto<ul>)
        let textBefore = false;
        for (const n of a.parentElement.childNodes) { if (n === a) break; if (n.nodeType === 3 && n.data.trim()) textBefore = true; }
        if (textBefore) break;
        a = a.parentElement;
      }
      return a;
    };

    const want = [];
    const blockPages = [];
    let offset = 0;
    let pages = 1;
    const pageOf = (y) => Math.max(0, Math.floor((y + 0.01) / P));
    const EPS = 1.5;

    for (const u of units) {
      const top = u.top + offset;
      const bottom = u.bottom + offset;
      const k = pageOf(top);
      if (u.kind === 'break') {
        if (blockPages[u.ti] === undefined) blockPages[u.ti] = k;
        const h = (k + 1) * P - bottom;
        if (h > 0) {
          want.push({ kind: 'after', el: u.el, h });
          offset += h;
        }
        pages = Math.max(pages, k + 2);
        continue;
      }
      let first = k;
      if (bottom > k * P + CH + 0.5) {
        let handled = false;
        if (u.kind === 'text') {
          const ls = lines(u);
          if (ls) {
            handled = true;
            for (let i = 0; i < ls.length; i++) {
              const lt = ls[i].top + offset;
              const lb = ls[i].bottom + offset;
              const kk = pageOf(lt);
              if (lb > kk * P + CH + 0.5 && lt > kk * P + EPS) {
                const h = (kk + 1) * P - lt;
                if (i === 0) {
                  want.push({ kind: 'block', el: anchorOf(u.el), h });
                  offset += h;
                  first = kk + 1;
                  continue;
                }
                const pt = findLineStart(ls[i].texts, ls[i].threshold);
                if (!pt) continue;
                want.push({ kind: 'inline', el: u.el, off: charOffsetIn(u.el, pt[0], pt[1]), h });
                offset += h;
              }
            }
          }
        }
        if (!handled && top > k * P + EPS) {
          const h = (k + 1) * P - top;
          want.push({ kind: 'block', el: anchorOf(u.el), h });
          offset += h;
          first = k + 1;
        }
      }
      if (blockPages[u.ti] === undefined) blockPages[u.ti] = first;
      pages = Math.max(pages, pageOf(u.bottom + offset - 1) + 1);
    }

    pages = Math.max(pages, g.minPages || 1);
    layout.pages = pages;
    layout.blockPages = blockPages;

    if (!sameAsCurrent(want)) apply(want);
    onLayout(layout);
  }

  function currentSpacers() {
    return Array.from(root.querySelectorAll('.tw-spacer')).map((s) => {
      const h = parseFloat(s.dataset.h || '0');
      if (s.classList.contains('tw-spacer-inline')) {
        const el = s.parentElement.closest(TEXTBLOCK);
        return { kind: 'inline', el, off: charOffsetIn(el, s, 0), h };
      }
      if (s.dataset.after === '1') {
        let prev = s.previousElementSibling;
        while (isSpacer(prev)) prev = prev.previousElementSibling;
        return { kind: 'after', el: prev, h };
      }
      let next = s.nextElementSibling;
      while (isSpacer(next)) next = next.nextElementSibling;
      return { kind: 'block', el: next, h };
    });
  }

  function sameAsCurrent(want) {
    const cur = currentSpacers();
    if (cur.length !== want.length) return false;
    // compara como conjuntos ordenados (ordem de documento)
    for (let i = 0; i < want.length; i++) {
      const w = want[i];
      const c = cur.find((x) => x.kind === w.kind && x.el === w.el && (w.kind !== 'inline' || x.off === w.off));
      if (!c || Math.abs(c.h - w.h) > 0.5) return false;
    }
    return true;
  }

  function makeSpacer(kind, h) {
    const el = document.createElement(kind === 'inline' ? 'span' : 'div');
    el.className = kind === 'inline' ? 'tw-spacer tw-spacer-inline' : 'tw-spacer';
    el.style.height = h + 'px';
    el.dataset.h = String(h);
    if (kind === 'after') el.dataset.after = '1';
    el.contentEditable = 'false';
    el.setAttribute('aria-hidden', 'true');
    return el;
  }

  function apply(want) {
    const sel = TW.editor.saveSel();
    const parents = new Set();
    root.querySelectorAll('.tw-spacer').forEach((s) => { parents.add(s.parentNode); s.remove(); });
    parents.forEach((p) => p && p.normalize());
    for (const w of want) {
      if (!w.el || !w.el.isConnected) continue;
      if (w.kind === 'block') w.el.before(makeSpacer('block', w.h));
      else if (w.kind === 'after') w.el.after(makeSpacer('after', w.h));
      else {
        // localiza o deslocamento de caractere dentro do bloco
        let remain = w.off;
        const walker = document.createTreeWalker(w.el, NodeFilter.SHOW_TEXT);
        let t, placed = false;
        while ((t = walker.nextNode())) {
          if (remain <= t.data.length) {
            const s = makeSpacer('inline', w.h);
            if (remain === 0) t.before(s);
            else if (remain === t.data.length) t.after(s);
            else t.splitText(remain).before(s);
            placed = true;
            break;
          }
          remain -= t.data.length;
        }
        if (!placed) continue;
      }
    }
    TW.editor.restoreSel(sel);
  }

  function schedule() {
    if (raf) return;
    raf = 1;
    TW.frame(() => {
      if (!raf) return;
      raf = 0;
      try { measure(); } catch (e) { console.warn('paginação:', e); }
    });
  }

  function runNow() {
    raf = 0;
    try { measure(); } catch (e) { console.warn('paginação:', e); }
  }

  TW.pagination = {
    layout,
    init(el, geomFn, layoutFn) {
      root = el;
      getGeom = geomFn;
      onLayout = layoutFn;
      document.fonts && document.fonts.addEventListener('loadingdone', schedule);
    },
    schedule,
    runNow,
    strip,
  };
})(window.TW);
