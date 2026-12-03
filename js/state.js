/* Typewriter++ — estado do documento aberto + operações de camadas (com desfazer/refazer) */
window.TW = window.TW || {};

(function (TW) {
  'use strict';

  const S = (TW.state = {
    doc: null, // { id, title, html, layers[], page, createdAt, updatedAt }
    selectedId: null,
    zoom: Number(localStorage.getItem('tw-zoom')) || 1,
    pages: 1,
    blockPages: [],
    dirty: false,
    past: [],
    future: [],
    lastFocus: 'text', // 'text' | 'layers' — decide o alvo do Ctrl+Z
  });

  const emit = (ev, d) => TW.bus.emit(ev, d);
  const dirty = () => { S.dirty = true; emit('change'); };

  TW.store = {
    geom() { return TW.pageGeom(S.doc.page); },
    setTitle(t) { S.doc.title = t; dirty(); emit('title'); },
    setPage(p) {
      S.doc.page = { ...S.doc.page, ...p, margins: { ...S.doc.page.margins, ...(p.margins || {}) } };
      dirty();
      emit('page');
    },
    setZoom(z) {
      S.zoom = Math.round(TW.clamp(z, 0.25, 3) * 100) / 100;
      localStorage.setItem('tw-zoom', String(S.zoom));
      emit('zoom');
    },
    select(id) {
      if (S.selectedId === id) return;
      S.selectedId = id;
      if (id) S.lastFocus = 'layers';
      emit('select');
    },
    layer(id) { return S.doc && S.doc.layers.find((l) => l.id === id); },
    selected() { return S.selectedId ? this.layer(S.selectedId) : null; },

    checkpoint() {
      S.past.push(S.doc.layers.map((l) => ({ ...l })));
      if (S.past.length > 100) S.past.shift();
      S.future = [];
    },
    addLayer(partial) {
      this.checkpoint();
      const n = S.doc.layers.length + 1;
      const l = {
        id: TW.uid('img'), name: `Imagem ${n}`, page: 0, x: 40, y: 40, rotation: 0, opacity: 1, behind: false,
        hidden: false, locked: false, flipX: false, flipY: false, radius: 0, naturalW: partial.w, naturalH: partial.h, ...partial,
      };
      S.doc.layers.push(l);
      S.selectedId = l.id;
      S.lastFocus = 'layers';
      dirty();
      emit('layers');
      emit('select');
      return l;
    },
    updateLayer(id, patch, record = false) {
      const l = this.layer(id);
      if (!l) return;
      if (record) this.checkpoint();
      Object.assign(l, patch);
      dirty();
      emit('layers', { id });
    },
    removeLayer(id) {
      if (!this.layer(id)) return;
      this.checkpoint();
      S.doc.layers = S.doc.layers.filter((l) => l.id !== id);
      if (S.selectedId === id) S.selectedId = null;
      dirty();
      emit('layers');
      emit('select');
    },
    duplicateLayer(id) {
      const l = this.layer(id);
      if (!l) return;
      this.checkpoint();
      const c = { ...l, id: TW.uid('img'), name: l.name + ' (cópia)', x: l.x + 18, y: l.y + 18, locked: false };
      S.doc.layers.splice(S.doc.layers.indexOf(l) + 1, 0, c);
      S.selectedId = c.id;
      dirty();
      emit('layers');
      emit('select');
    },
    /** posiciona a camada em `index` dentro do grupo (atrás/à frente) */
    moveLayer(id, behind, indexInGroup) {
      const l = this.layer(id);
      if (!l) return;
      this.checkpoint();
      const others = S.doc.layers.filter((x) => x.id !== id);
      l.behind = behind;
      const back = others.filter((x) => x.behind);
      const front = others.filter((x) => !x.behind);
      const g = behind ? back : front;
      g.splice(TW.clamp(indexInGroup, 0, g.length), 0, l);
      S.doc.layers = [...back, ...front];
      dirty();
      emit('layers');
    },
    arrange(id, how) {
      const l = this.layer(id);
      if (!l) return;
      const group = S.doc.layers.filter((x) => x.behind === l.behind);
      const gi = group.indexOf(l);
      let t = gi;
      if (how === 'front') t = group.length - 1;
      if (how === 'back') t = 0;
      if (how === 'forward') t = Math.min(group.length - 1, gi + 1);
      if (how === 'backward') t = Math.max(0, gi - 1);
      if (t === gi) {
        // passar do limite do grupo atravessa a camada de texto
        if (how === 'forward' && l.behind) return this.moveLayer(id, false, 0);
        if (how === 'backward' && !l.behind) return this.moveLayer(id, true, 1e9);
        return;
      }
      this.moveLayer(id, l.behind, t);
    },
    undoLayers() {
      if (!S.past.length) return false;
      S.future.unshift(S.doc.layers);
      S.doc.layers = S.past.pop();
      if (!this.layer(S.selectedId)) S.selectedId = null;
      dirty();
      emit('layers');
      emit('select');
      return true;
    },
    redoLayers() {
      if (!S.future.length) return false;
      S.past.push(S.doc.layers);
      S.doc.layers = S.future.shift();
      dirty();
      emit('layers');
      emit('select');
      return true;
    },
    undo() {
      if (S.lastFocus === 'layers' && this.undoLayers()) return;
      if (!TW.editor.undo()) this.undoLayers();
    },
    redo() {
      if (S.lastFocus === 'layers' && this.redoLayers()) return;
      if (!TW.editor.redo()) this.redoLayers();
    },
  };

  /** ordem de pintura: atrás do texto primeiro */
  TW.paintOrder = (layers) => [...layers.filter((l) => l.behind), ...layers.filter((l) => !l.behind)];
})(window.TW);
