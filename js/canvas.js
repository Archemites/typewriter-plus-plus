/* Typewriter++ — área das páginas: folhas, camadas de imagem, seleção, mover/redimensionar/girar */
window.TW = window.TW || {};

(function (TW) {
  'use strict';
  const S = TW.state;
  let els = {};
  const nodes = new Map(); // id -> elemento da camada
  let drag = null;

  /* ---------------- util ---------------- */
  function isDarkColor(hex) {
    const c = TW.rgbToHex(hex);
    if (!c) return false;
    const r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110;
  }

  function paperDark() {
    const pc = S.doc && S.doc.page.pageColor;
    if (pc) return isDarkColor(pc);
    return TW.app.isDark() && TW.app.paperPref() === 'auto';
  }

  function pageBg() {
    return (S.doc && S.doc.page.pageColor) || null;
  }

  /** cria o elemento visual de uma camada (também usado nas exportações) */
  function layerNode(l, existing) {
    const el = existing || document.createElement('div');
    if (!existing) {
      el.className = 'tw-layer';
      const img = document.createElement('img');
      img.draggable = false;
      img.alt = '';
      el.appendChild(img);
    }
    const img = el.firstChild;
    if (img.getAttribute('src') !== l.src) img.src = l.src;
    el.dataset.id = l.id;
    Object.assign(el.style, {
      position: 'absolute', left: l.x + 'px', top: l.y + 'px', width: l.w + 'px', height: l.h + 'px',
      transform: l.rotation ? `rotate(${l.rotation}deg)` : '', opacity: String(l.opacity),
      borderRadius: l.radius ? l.radius + 'px' : '', overflow: 'hidden', display: l.hidden ? 'none' : 'block',
    });
    Object.assign(img.style, {
      width: '100%', height: '100%', display: 'block', objectFit: 'fill', userSelect: 'none', pointerEvents: 'none',
      transform: l.flipX || l.flipY ? `scale(${l.flipX ? -1 : 1}, ${l.flipY ? -1 : 1})` : '',
    });
    return el;
  }

  /* ---------------- render ---------------- */
  function renderGeometry() {
    if (!S.doc) return;
    const g = TW.store.geom();
    const z = S.zoom;
    const total = S.pages * g.pitch - g.gap;
    els.stack.style.width = g.w + 'px';
    els.stack.style.height = total + 'px';
    els.stack.style.transform = `scale(${z})`;
    els.stack.style.setProperty('--inv', String(1 / z));
    els.zoomBox.style.width = g.w * z + 'px';
    els.zoomBox.style.height = total * z + 'px';
    Object.assign(els.editorWrap.style, { left: g.ml + 'px', top: g.mt + 'px', width: g.cw + 'px' });
    els.editor.style.minHeight = Math.max(g.ch, total - g.mt - g.mb) + 'px';
    els.stack.classList.toggle('paper-dark', paperDark());
    els.stack.style.setProperty('--page-bg', pageBg() || 'var(--paper-bg)');

    // folhas
    const bg = els.pagesBg;
    while (bg.children.length > S.pages) bg.lastChild.remove();
    for (let k = 0; k < S.pages; k++) {
      let p = bg.children[k];
      if (!p) {
        p = TW.h('div', { class: 'page' }, TW.h('div', { class: 'page-num' }));
        bg.appendChild(p);
      }
      Object.assign(p.style, { top: k * g.pitch + 'px', width: g.w + 'px', height: g.h + 'px' });
      const num = p.firstChild;
      num.textContent = S.doc.page.pageNumbers ? String(k + 1) : '';
      num.style.bottom = Math.max(8, g.mb / 2 - 8) + 'px';
    }
    // planos recortados por página
    for (const plane of [els.planeBehind, els.planeFront]) {
      while (plane.children.length > S.pages) plane.lastChild.remove();
      for (let k = 0; k < S.pages; k++) {
        let c = plane.children[k];
        if (!c) { c = TW.h('div', { class: 'page-clip' }); plane.appendChild(c); }
        Object.assign(c.style, { top: k * g.pitch + 'px', width: g.w + 'px', height: g.h + 'px' });
      }
    }
    renderLayers();
  }

  function renderLayers() {
    if (!S.doc) return;
    const seen = new Set();
    const order = TW.paintOrder(S.doc.layers);
    const counters = new Map();
    for (const l of order) {
      seen.add(l.id);
      const plane = l.behind ? els.planeBehind : els.planeFront;
      const clip = plane.children[TW.clamp(l.page, 0, S.pages - 1)];
      if (!clip) continue;
      let el = nodes.get(l.id);
      el = layerNode(l, el);
      el.classList.toggle('locked', l.locked);
      el.classList.toggle('behind', l.behind);
      nodes.set(l.id, el);
      // mantém a ordem dentro do recorte
      const idx = counters.get(clip) || 0;
      if (clip.children[idx] !== el) clip.insertBefore(el, clip.children[idx] || null);
      counters.set(clip, idx + 1);
    }
    for (const [id, el] of nodes) if (!seen.has(id)) { el.remove(); nodes.delete(id); }
    // remove sobras
    for (const plane of [els.planeBehind, els.planeFront]) for (const clip of plane.children) {
      const n = counters.get(clip) || 0;
      while (clip.children.length > n) clip.lastChild.remove();
    }
    renderSelection();
  }

  function renderSelection() {
    const l = TW.store.selected();
    const f = els.frame;
    if (!l || l.hidden) { f.style.display = 'none'; els.miniBar.style.display = 'none'; return; }
    const g = TW.store.geom();
    f.style.display = 'block';
    Object.assign(f.style, {
      left: l.x + 'px', top: l.page * g.pitch + l.y + 'px', width: l.w + 'px', height: l.h + 'px',
      transform: l.rotation ? `rotate(${l.rotation}deg)` : '',
    });
    f.classList.toggle('locked', l.locked);
    // barra flutuante acima da caixa (sem rotação)
    const bb = bbox(l);
    const mb = els.miniBar;
    mb.style.display = drag ? 'none' : 'flex';
    mb.style.left = bb.x + bb.w / 2 + 'px';
    mb.style.top = l.page * g.pitch + bb.y + 'px';
    mb.querySelector('[data-act="side"]').innerHTML = TW.icon(l.behind ? 'toFront' : 'toBack', 16) + `<span>${l.behind ? 'Atrás do texto' : 'À frente do texto'}</span>`;
    mb.querySelector('[data-act="lock"]').innerHTML = TW.icon(l.locked ? 'lock' : 'unlock', 16);
    const op = mb.querySelector('input[type=range]');
    if (document.activeElement !== op) op.value = String(Math.round(l.opacity * 100));
  }

  function bbox(l) {
    const a = (l.rotation * Math.PI) / 180;
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const bw = l.w * c + l.h * s, bh = l.w * s + l.h * c;
    const cx = l.x + l.w / 2, cy = l.y + l.h / 2;
    return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
  }

  /* ---------------- coordenadas ---------------- */
  function toStack(clientX, clientY) {
    const r = els.stack.getBoundingClientRect();
    return { x: (clientX - r.left) / S.zoom, y: (clientY - r.top) / S.zoom };
  }

  function hitLayer(clientX, clientY, filter) {
    const g = TW.store.geom();
    const p = toStack(clientX, clientY);
    const order = TW.paintOrder(S.doc.layers).reverse();
    for (const l of order) {
      if (l.hidden || (filter && !filter(l))) continue;
      const cx = l.x + l.w / 2, cy = l.page * g.pitch + l.y + l.h / 2;
      const a = (-l.rotation * Math.PI) / 180;
      const dx = p.x - cx, dy = p.y - cy;
      const lx = dx * Math.cos(a) - dy * Math.sin(a);
      const ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= l.w / 2 && Math.abs(ly) <= l.h / 2) return l;
    }
    return null;
  }

  function overGlyph(x, y) {
    let node = null, off = 0;
    if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(x, y);
      if (p) { node = p.offsetNode; off = p.offset; }
    } else if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(x, y);
      if (r) { node = r.startContainer; off = r.startOffset; }
    }
    if (!node || node.nodeType !== 3) return false;
    const r = document.createRange();
    for (const o of [off - 1, off]) {
      if (o < 0 || o >= node.data.length) continue;
      r.setStart(node, o);
      r.setEnd(node, o + 1);
      for (const rc of r.getClientRects()) if (x >= rc.left - 1 && x <= rc.right + 1 && y >= rc.top - 1 && y <= rc.bottom + 1) return true;
    }
    return false;
  }

  function visiblePage() {
    const g = TW.store.geom();
    const c = els.canvas;
    const zr = els.zoomBox.getBoundingClientRect();
    const cr = c.getBoundingClientRect();
    const mid = (cr.top + cr.height / 2 - zr.top) / S.zoom;
    return TW.clamp(Math.floor(mid / g.pitch), 0, S.pages - 1);
  }

  /* ---------------- interação ---------------- */
  function focusCanvas() {
    if (document.activeElement === els.editor) els.editor.blur();
    els.canvas.focus({ preventScroll: true });
  }

  function beginMove(e, l) {
    TW.store.select(l.id);
    focusCanvas();
    if (l.locked || e.button !== 0) return;
    const g = TW.store.geom();
    drag = { type: 'move', id: l.id, sx: e.clientX, sy: e.clientY, x0: l.x, y0: l.page * g.pitch + l.y, started: false };
    startDrag(e);
  }

  function beginResize(e, hx, hy) {
    const l = TW.store.selected();
    if (!l || l.locked) return;
    drag = { type: 'resize', id: l.id, sx: e.clientX, sy: e.clientY, l0: { ...l }, hx, hy, started: false };
    startDrag(e);
  }

  function beginRotate(e) {
    const l = TW.store.selected();
    if (!l || l.locked) return;
    drag = { type: 'rotate', id: l.id, l0: { ...l }, started: false };
    startDrag(e);
  }

  function startDrag(e) {
    e.preventDefault();
    e.stopPropagation();
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd, { once: true });
    window.addEventListener('pointercancel', onDragEnd, { once: true });
  }

  function snap(val, cands, targets, thr) {
    let best = null;
    for (const t of targets) for (const [ci, c] of cands.entries()) {
      const d = t - (val + c);
      if (Math.abs(d) <= thr && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, t, ci };
    }
    return best;
  }

  function onDragMove(e) {
    if (!drag) return;
    const l = TW.store.layer(drag.id);
    if (!l) return;
    const g = TW.store.geom();
    const z = S.zoom;
    if (!drag.started) {
      if (drag.type === 'move' && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 3) return;
      drag.started = true;
      TW.store.checkpoint();
      els.stack.classList.add('dragging');
    }
    if (drag.type === 'move') {
      let dx = (e.clientX - drag.sx) / z, dy = (e.clientY - drag.sy) / z;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      let nx = drag.x0 + dx;
      let ny = drag.y0 + dy;
      const page = TW.clamp(Math.floor((ny + l.h / 2) / g.pitch), 0, S.pages - 1);
      let y = ny - page * g.pitch;
      const guides = { x: [], y: [] };
      if (!e.altKey) {
        const thr = 6 / z;
        const others = S.doc.layers.filter((o) => o.id !== l.id && o.page === page && !o.hidden);
        const tx = [0, g.ml, g.w / 2, g.w - g.mr, g.w, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
        const ty = [0, g.mt, g.h / 2, g.h - g.mb, g.h, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
        const sx = snap(nx, [0, l.w / 2, l.w], tx, thr);
        if (sx) { nx += sx.d; guides.x.push(sx.t); }
        const sy = snap(y, [0, l.h / 2, l.h], ty, thr);
        if (sy) { y += sy.d; guides.y.push(sy.t); }
      }
      showGuides(guides, page);
      TW.store.updateLayer(l.id, { x: Math.round(nx * 10) / 10, y: Math.round(y * 10) / 10, page });
    } else if (drag.type === 'resize') {
      const L = drag.l0;
      const a = (L.rotation * Math.PI) / 180;
      const cos = Math.cos(a), sin = Math.sin(a);
      const wx = (e.clientX - drag.sx) / z, wy = (e.clientY - drag.sy) / z;
      const lx = wx * cos + wy * sin; // delta no referencial da imagem
      const ly = -wx * sin + wy * cos;
      let nw = L.w + drag.hx * lx * (e.altKey ? 2 : 1);
      let nh = L.h + drag.hy * ly * (e.altKey ? 2 : 1);
      if (drag.hx === 0) nw = L.w;
      if (drag.hy === 0) nh = L.h;
      const corner = drag.hx !== 0 && drag.hy !== 0;
      if (corner && !e.shiftKey) {
        const s = Math.max(nw / L.w, nh / L.h);
        nw = L.w * s; nh = L.h * s;
      }
      const min = 12;
      if (nw < min) { nh = corner && !e.shiftKey ? (nh * min) / nw : nh; nw = min; }
      if (nh < min) { nw = corner && !e.shiftKey ? (nw * min) / nh : nw; nh = min; }
      // mantém o lado oposto fixo
      const shx = e.altKey ? 0 : (drag.hx * (nw - L.w)) / 2;
      const shy = e.altKey ? 0 : (drag.hy * (nh - L.h)) / 2;
      const cx = L.x + L.w / 2 + shx * cos - shy * sin;
      const cy = L.y + L.h / 2 + shx * sin + shy * cos;
      TW.store.updateLayer(l.id, { w: Math.round(nw * 10) / 10, h: Math.round(nh * 10) / 10, x: cx - nw / 2, y: cy - nh / 2 });
      els.badge.textContent = `${Math.round(nw)} × ${Math.round(nh)} px`;
    } else if (drag.type === 'rotate') {
      const L = drag.l0;
      const r = els.stack.getBoundingClientRect();
      const cx = r.left + (L.x + L.w / 2) * z;
      const cy = r.top + (L.page * g.pitch + L.y + L.h / 2) * z;
      let deg = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      else for (const s of [0, 90, 180, 270, 360, -90]) if (Math.abs(deg - s) < 3) deg = s;
      deg = ((deg % 360) + 360) % 360;
      if (deg > 180) deg -= 360;
      TW.store.updateLayer(l.id, { rotation: Math.round(deg * 10) / 10 });
      els.badge.textContent = `${Math.round(deg)}°`;
    }
    els.badge.style.display = drag.type === 'move' ? 'none' : 'block';
  }

  function onDragEnd() {
    window.removeEventListener('pointermove', onDragMove);
    const was = drag;
    drag = null;
    els.stack.classList.remove('dragging');
    els.badge.style.display = 'none';
    showGuides(null);
    if (was && was.started) TW.bus.emit('layers');
    renderSelection();
  }

  function showGuides(gd, page) {
    const box = els.guides;
    box.innerHTML = '';
    if (!gd) return;
    const g = TW.store.geom();
    const top = page * g.pitch;
    for (const x of gd.x) box.appendChild(TW.h('div', { class: 'guide v', style: { left: x + 'px', top: top + 'px', height: g.h + 'px' } }));
    for (const y of gd.y) box.appendChild(TW.h('div', { class: 'guide h', style: { top: top + y + 'px', left: 0, width: g.w + 'px' } }));
  }

  /* ---------------- adicionar imagens ---------------- */
  async function addFiles(files, at) {
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return;
    let i = 0;
    for (const f of imgs) {
      try {
        const { src, w, h } = await TW.prepareImage(f);
        place(src, w, h, f.name.replace(/\.[^.]+$/, ''), at, i++);
      } catch (e) {
        TW.ui.toast('Não foi possível abrir ' + f.name, 'error');
      }
    }
  }

  function place(src, w, h, name, at, i = 0) {
    const g = TW.store.geom();
    const s = Math.min(1, (g.cw * 0.8) / w, (g.ch * 0.55) / h);
    const lw = Math.max(16, w * s), lh = Math.max(16, h * s);
    let page, x, y;
    if (at) {
      page = at.page;
      x = at.x - lw / 2 + i * 20;
      y = at.y - lh / 2 + i * 20;
    } else {
      page = visiblePage();
      x = (g.w - lw) / 2 + i * 20;
      y = g.mt + 40 + i * 20;
    }
    return TW.store.addLayer({ src, w: lw, h: lh, naturalW: w, naturalH: h, page, x, y, name: name || undefined });
  }

  async function addFromSources(list) {
    let i = 0, fail = 0;
    for (const it of list) {
      try {
        let src = it.src;
        if (!src.startsWith('data:')) src = await TW.urlToDataURL(src);
        const img = await TW.loadImage(src);
        place(src, img.naturalWidth || it.w || 300, img.naturalHeight || it.h || 200, null, null, i++);
      } catch (e) { fail++; }
    }
    if (i) TW.ui.toast(`${i} imagem(ns) adicionada(s) como camada`, 'success');
    if (fail) TW.ui.toast(`${fail} imagem(ns) externa(s) não puderam ser baixadas`, 'error');
  }

  /* ---------------- menu de contexto ---------------- */
  function layerMenu(l, x, y) {
    TW.ui.contextMenu([
      { label: l.behind ? 'Colocar à frente do texto' : 'Colocar atrás do texto', icon: l.behind ? 'toFront' : 'toBack', action: () => TW.store.updateLayer(l.id, { behind: !l.behind }, true) },
      '-',
      { label: 'Trazer para frente', icon: 'arrowUp', kbd: TW.MOD + '+]', action: () => TW.store.arrange(l.id, 'forward') },
      { label: 'Enviar para trás', icon: 'arrowDown', kbd: TW.MOD + '+[', action: () => TW.store.arrange(l.id, 'backward') },
      { label: 'Trazer para o topo', icon: 'toFront', action: () => TW.store.arrange(l.id, 'front') },
      { label: 'Enviar para o fundo', icon: 'toBack', action: () => TW.store.arrange(l.id, 'back') },
      '-',
      { label: 'Espelhar horizontalmente', icon: 'flipH', action: () => TW.store.updateLayer(l.id, { flipX: !l.flipX }, true) },
      { label: 'Espelhar verticalmente', icon: 'flipV', action: () => TW.store.updateLayer(l.id, { flipY: !l.flipY }, true) },
      { label: 'Girar 90°', icon: 'rotate', action: () => TW.store.updateLayer(l.id, { rotation: ((l.rotation + 90 + 180) % 360) - 180 }, true) },
      { label: 'Tamanho original', icon: 'fit', action: () => resetSize(l) },
      { label: 'Ajustar à largura da página', icon: 'fit', action: () => fitWidth(l) },
      '-',
      { label: l.locked ? 'Desbloquear' : 'Bloquear posição', icon: l.locked ? 'unlock' : 'lock', action: () => TW.store.updateLayer(l.id, { locked: !l.locked }, true) },
      { label: 'Duplicar', icon: 'copy', kbd: TW.MOD + '+D', action: () => TW.store.duplicateLayer(l.id) },
      { label: 'Excluir', icon: 'trash', kbd: 'Del', danger: true, action: () => TW.store.removeLayer(l.id) },
    ], x, y);
  }

  function resetSize(l) {
    const g = TW.store.geom();
    const s = Math.min(1, g.w / l.naturalW, g.h / l.naturalH);
    const w = l.naturalW * s, h = l.naturalH * s;
    TW.store.updateLayer(l.id, { w, h, x: l.x + (l.w - w) / 2, y: l.y + (l.h - h) / 2 }, true);
  }
  function fitWidth(l) {
    const g = TW.store.geom();
    const w = g.cw, h = (l.h / l.w) * w;
    TW.store.updateLayer(l.id, { w, h, x: g.ml, rotation: 0 }, true);
  }

  /* ---------------- teclado ---------------- */
  function onKey(e) {
    const l = TW.store.selected();
    const tgt = e.target;
    const typing = tgt && (tgt.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName));
    if (!l || typing) return;
    const mod = e.ctrlKey || e.metaKey;
    const step = e.shiftKey ? 10 : 1;
    const nudge = (dx, dy) => {
      e.preventDefault();
      if (l.locked) return;
      if (!e.repeat) TW.store.checkpoint();
      TW.store.updateLayer(l.id, { x: l.x + dx, y: l.y + dy });
    };
    if (e.key === 'ArrowLeft') return nudge(-step, 0);
    if (e.key === 'ArrowRight') return nudge(step, 0);
    if (e.key === 'ArrowUp') return nudge(0, -step);
    if (e.key === 'ArrowDown') return nudge(0, step);
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); TW.store.removeLayer(l.id); return; }
    if (e.key === 'Escape') { TW.store.select(null); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); TW.store.duplicateLayer(l.id); return; }
    if (mod && e.key === ']') { e.preventDefault(); TW.store.arrange(l.id, e.shiftKey ? 'front' : 'forward'); return; }
    if (mod && e.key === '[') { e.preventDefault(); TW.store.arrange(l.id, e.shiftKey ? 'back' : 'backward'); return; }
  }

  /* ---------------- init ---------------- */
  function buildFrame() {
    const f = TW.h('div', { class: 'sel-frame' });
    const hs = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
    for (const [hx, hy] of hs) {
      const hd = TW.h('div', { class: `handle h${hx}${hy}`, dataset: { hx, hy } });
      hd.style.left = (hx + 1) * 50 + '%';
      hd.style.top = (hy + 1) * 50 + '%';
      hd.addEventListener('pointerdown', (e) => beginResize(e, hx, hy));
      f.appendChild(hd);
    }
    const rot = TW.h('div', { class: 'rot-handle', title: 'Girar (Shift = passos de 15°)', html: TW.icon('rotate', 12) });
    rot.addEventListener('pointerdown', beginRotate);
    f.appendChild(TW.h('div', { class: 'rot-stem' }));
    f.appendChild(rot);
    f.addEventListener('pointerdown', (e) => {
      if (e.target !== f) return;
      const l = TW.store.selected();
      if (l) beginMove(e, l);
    });
    f.addEventListener('dblclick', () => TW.ui.openLayersPanel && TW.ui.openLayersPanel());
    f.addEventListener('contextmenu', (e) => { e.preventDefault(); const l = TW.store.selected(); if (l) layerMenu(l, e.clientX, e.clientY); });
    return f;
  }

  function buildMiniBar() {
    const bar = TW.h('div', { class: 'mini-bar' });
    const btn = (act, icon, title) => TW.h('button', { class: 'mb-btn', dataset: { act }, title, html: TW.icon(icon, 16) });
    bar.append(
      TW.h('button', { class: 'mb-btn wide', dataset: { act: 'side' }, title: 'Alternar entre atrás e à frente do texto' }),
      TW.h('span', { class: 'mb-sep' }),
      TW.h('label', { class: 'mb-op', title: 'Opacidade' }, TW.h('span', null, 'Opac.'), TW.h('input', { type: 'range', min: 5, max: 100, step: 1 })),
      TW.h('span', { class: 'mb-sep' }),
      btn('forward', 'arrowUp', 'Trazer para frente'),
      btn('backward', 'arrowDown', 'Enviar para trás'),
      btn('flip', 'flipH', 'Espelhar'),
      btn('lock', 'unlock', 'Bloquear'),
      btn('dup', 'copy', 'Duplicar'),
      btn('del', 'trash', 'Excluir'),
      btn('more', 'more', 'Mais opções'),
    );
    bar.addEventListener('pointerdown', (e) => e.stopPropagation());
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      const l = TW.store.selected();
      if (!b || !l) return;
      const a = b.dataset.act;
      if (a === 'side') TW.store.updateLayer(l.id, { behind: !l.behind }, true);
      if (a === 'forward') TW.store.arrange(l.id, 'forward');
      if (a === 'backward') TW.store.arrange(l.id, 'backward');
      if (a === 'flip') TW.store.updateLayer(l.id, { flipX: !l.flipX }, true);
      if (a === 'lock') TW.store.updateLayer(l.id, { locked: !l.locked }, true);
      if (a === 'dup') TW.store.duplicateLayer(l.id);
      if (a === 'del') TW.store.removeLayer(l.id);
      if (a === 'more') { const r = b.getBoundingClientRect(); layerMenu(l, r.left, r.bottom + 4); }
    });
    const range = bar.querySelector('input');
    range.addEventListener('pointerdown', () => { const l = TW.store.selected(); if (l) TW.store.checkpoint(); });
    range.addEventListener('input', () => { const l = TW.store.selected(); if (l) TW.store.updateLayer(l.id, { opacity: Number(range.value) / 100 }); });
    return bar;
  }

  function init() {
    els = {
      canvas: document.getElementById('canvas'),
      zoomBox: document.getElementById('zoomBox'),
      stack: document.getElementById('stack'),
      pagesBg: document.getElementById('pagesBg'),
      planeBehind: document.getElementById('planeBehind'),
      planeFront: document.getElementById('planeFront'),
      editorWrap: document.getElementById('editorWrap'),
      editor: document.getElementById('editor'),
      overlay: document.getElementById('overlay'),
    };
    els.frame = buildFrame();
    els.miniBar = buildMiniBar();
    els.guides = TW.h('div', { class: 'guides' });
    els.badge = TW.h('div', { class: 'size-badge' });
    els.frame.appendChild(els.badge);
    els.overlay.append(els.guides, els.frame, els.miniBar);

    // clique em imagens à frente do texto (ou atrás, nas margens)
    for (const plane of [els.planeFront, els.planeBehind]) {
      plane.addEventListener('pointerdown', (e) => {
        const el = e.target.closest('.tw-layer');
        if (!el) return;
        const l = TW.store.layer(el.dataset.id);
        if (l) beginMove(e, l);
      });
      plane.addEventListener('contextmenu', (e) => {
        const el = e.target.closest('.tw-layer');
        const l = el && TW.store.layer(el.dataset.id);
        if (l) { e.preventDefault(); TW.store.select(l.id); layerMenu(l, e.clientX, e.clientY); }
      });
    }

    // dentro da área de texto: imagens atrás do texto são selecionáveis onde não há letras (ou sempre com Alt)
    els.editorWrap.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      const l = hitLayer(e.clientX, e.clientY, (x) => x.behind);
      if (l && (e.altKey || !overGlyph(e.clientX, e.clientY))) {
        e.preventDefault();
        if (e.button === 2) { TW.store.select(l.id); return; }
        beginMove(e, l);
        return;
      }
      if (S.selectedId) TW.store.select(null);
      S.lastFocus = 'text';
    }, true);
    els.editorWrap.addEventListener('contextmenu', (e) => {
      const l = TW.store.selected();
      if (l && l.behind && hitLayer(e.clientX, e.clientY, (x) => x.id === l.id)) { e.preventDefault(); layerMenu(l, e.clientX, e.clientY); }
    });

    // clique no vazio: desmarca
    els.canvas.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.tw-layer, .sel-frame, .mini-bar, #editorWrap')) return;
      if (e.altKey) {
        const l = hitLayer(e.clientX, e.clientY);
        if (l) return beginMove(e, l);
      }
      TW.store.select(null);
    });
    els.canvas.addEventListener('keydown', onKey);
    document.addEventListener('keydown', (e) => { if (e.target === document.body) onKey(e); });

    // zoom com Ctrl + roda
    els.canvas.addEventListener('wheel', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      TW.store.setZoom(S.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    }, { passive: false });

    // arrastar arquivos de imagem para a página
    els.canvas.addEventListener('dragover', (e) => {
      if (Array.from(e.dataTransfer.items || []).some((i) => i.kind === 'file')) { e.preventDefault(); els.canvas.classList.add('drop'); }
    });
    els.canvas.addEventListener('dragleave', (e) => { if (e.target === els.canvas) els.canvas.classList.remove('drop'); });
    els.canvas.addEventListener('drop', (e) => {
      els.canvas.classList.remove('drop');
      const files = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      e.stopPropagation();
      const g = TW.store.geom();
      const p = toStack(e.clientX, e.clientY);
      const page = TW.clamp(Math.floor(p.y / g.pitch), 0, S.pages - 1);
      addFiles(files, { page, x: p.x, y: p.y - page * g.pitch });
    }, true);

    TW.bus.on('layers', () => { renderLayers(); });
    TW.bus.on('select', renderSelection);
    TW.bus.on('page', () => { renderGeometry(); TW.pagination.schedule(); });
    TW.bus.on('zoom', () => { renderGeometry(); TW.pagination.schedule(); });
    TW.bus.on('theme', renderGeometry);
  }

  function centerOnPage(k) {
    const g = TW.store.geom();
    els.canvas.scrollTo({ top: k * g.pitch * S.zoom, behavior: 'smooth' });
  }

  TW.canvas = { init, renderGeometry, renderLayers, renderSelection, layerNode, addFiles, addFromSources, visiblePage, paperDark, centerOnPage, place, get els() { return els; } };
  TW.layers = { addFiles, addFromSources };
})(window.TW);
