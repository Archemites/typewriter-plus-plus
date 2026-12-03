/* Typewriter++ — painéis laterais: Camadas (com propriedades) e Estrutura (títulos) */
window.TW = window.TW || {};

(function (TW) {
  'use strict';
  const S = TW.state;
  const h = TW.h;
  let layersEl, outlineEl, dragId = null;
  const mm = (px) => Math.round((px / TW.MM) * 10) / 10;
  const px = (v) => Number(v) * TW.MM;

  /* ---------------- Camadas ---------------- */
  function renderLayers() {
    if (!layersEl || !S.doc) return;
    const list = layersEl.querySelector('.layer-list');
    const front = S.doc.layers.filter((l) => !l.behind).reverse();
    const behind = S.doc.layers.filter((l) => l.behind).reverse();
    list.innerHTML = '';
    const section = (title) => h('div', { class: 'layer-section' }, title);
    list.append(section(`À frente do texto · ${front.length}`));
    front.forEach((l) => list.append(row(l)));
    if (!front.length) list.append(h('div', { class: 'layer-drop-hint', dataset: { zone: 'front' } }, 'Arraste aqui para ficar à frente'));
    list.append(
      h('div', { class: 'layer-row text-row', dataset: { text: '1' } },
        h('div', { class: 'layer-thumb text', html: TW.icon('type', 16) }),
        h('div', { class: 'layer-meta' }, h('div', { class: 'layer-name' }, 'Texto do documento'), h('div', { class: 'layer-sub' }, `${S.pages} página${S.pages > 1 ? 's' : ''} · camada fixa`)),
      ),
    );
    list.append(section(`Atrás do texto · ${behind.length}`));
    behind.forEach((l) => list.append(row(l)));
    if (!behind.length) list.append(h('div', { class: 'layer-drop-hint', dataset: { zone: 'behind' } }, 'Arraste aqui para ficar atrás (marca-d’água, fundo)'));
    renderProps();
  }

  function row(l) {
    const r = h('div', {
      class: 'layer-row' + (S.selectedId === l.id ? ' active' : '') + (l.hidden ? ' is-hidden' : ''),
      draggable: 'true',
      dataset: { id: l.id },
    },
      h('div', { class: 'layer-thumb' }, h('img', { src: l.src, alt: '' })),
      h('div', { class: 'layer-meta' }, h('div', { class: 'layer-name', title: 'Clique duas vezes para renomear' }, l.name), h('div', { class: 'layer-sub' }, `Página ${l.page + 1} · ${Math.round(l.opacity * 100)}%`)),
      h('button', { class: 'icon-btn sm', title: l.hidden ? 'Mostrar' : 'Ocultar', dataset: { act: 'hide' }, html: TW.icon(l.hidden ? 'eyeOff' : 'eye', 15) }),
      h('button', { class: 'icon-btn sm' + (l.locked ? ' on' : ''), title: l.locked ? 'Desbloquear' : 'Bloquear', dataset: { act: 'lock' }, html: TW.icon(l.locked ? 'lock' : 'unlock', 15) }),
    );
    return r;
  }

  function field(label, value, onCommit, opts = {}) {
    const input = h('input', { type: 'number', value: String(value), step: opts.step || 1, min: opts.min, max: opts.max });
    input.addEventListener('change', () => { const v = Number(input.value); if (!Number.isNaN(v)) onCommit(v); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); e.stopPropagation(); });
    return h('label', { class: 'prop' }, h('span', null, label), input, opts.unit ? h('em', null, opts.unit) : null);
  }

  function renderProps() {
    const box = layersEl.querySelector('.layer-props');
    const l = TW.store.selected();
    box.innerHTML = '';
    if (!l) {
      box.append(h('div', { class: 'props-empty' },
        h('div', { html: TW.icon('image', 28) }),
        h('p', null, 'Selecione uma imagem para editar posição, tamanho, rotação e opacidade.'),
        h('p', { class: 'muted' }, 'Imagens são camadas livres: não empurram nem deformam o texto. Arraste, redimensione pelos cantos (Shift = livre) e gire pela alça de cima.'),
      ));
      return;
    }
    const up = (patch) => TW.store.updateLayer(l.id, patch, true);
    const g = TW.store.geom();
    const ratio = l.h / l.w;
    const lockAspect = layersEl.dataset.aspect !== '0';
    box.append(
      h('div', { class: 'props-title' }, h('span', null, 'Propriedades'), h('span', { class: 'muted' }, `${l.naturalW} × ${l.naturalH}px original`)),
      h('div', { class: 'seg' },
        h('button', { class: !l.behind ? 'on' : '', onclick: () => up({ behind: false }) }, 'À frente do texto'),
        h('button', { class: l.behind ? 'on' : '', onclick: () => up({ behind: true }) }, 'Atrás do texto'),
      ),
      h('div', { class: 'prop-grid' },
        field('X', mm(l.x), (v) => up({ x: px(v) }), { step: 0.5, unit: 'mm' }),
        field('Y', mm(l.y), (v) => up({ y: px(v) }), { step: 0.5, unit: 'mm' }),
        field('L', mm(l.w), (v) => up(lockAspect ? { w: px(v), h: px(v) * ratio } : { w: px(v) }), { step: 0.5, min: 1, unit: 'mm' }),
        field('A', mm(l.h), (v) => up(lockAspect ? { h: px(v), w: px(v) / ratio } : { h: px(v) }), { step: 0.5, min: 1, unit: 'mm' }),
        field('Giro', l.rotation, (v) => up({ rotation: TW.clamp(v, -180, 180) }), { step: 1, unit: '°' }),
        field('Cantos', l.radius, (v) => up({ radius: Math.max(0, v) }), { step: 1, min: 0, unit: 'px' }),
        field('Página', l.page + 1, (v) => up({ page: TW.clamp(Math.round(v) - 1, 0, S.pages - 1) }), { min: 1, max: S.pages }),
        h('label', { class: 'prop check' }, h('input', {
          type: 'checkbox', checked: lockAspect ? true : null,
          onchange: (e) => { layersEl.dataset.aspect = e.target.checked ? '1' : '0'; },
        }), h('span', null, 'Manter proporção')),
      ),
      (() => {
        const range = h('input', { type: 'range', min: 5, max: 100, value: String(Math.round(l.opacity * 100)) });
        const val = h('em', null, Math.round(l.opacity * 100) + '%');
        range.addEventListener('pointerdown', () => TW.store.checkpoint());
        range.addEventListener('input', () => { val.textContent = range.value + '%'; TW.store.updateLayer(l.id, { opacity: Number(range.value) / 100 }); });
        return h('label', { class: 'prop range' }, h('span', null, 'Opacidade'), range, val);
      })(),
      h('div', { class: 'prop-actions' },
        h('button', { class: 'chip', onclick: () => up({ x: (g.w - l.w) / 2, y: (g.h - l.h) / 2, rotation: l.rotation }) }, 'Centralizar na página'),
        h('button', { class: 'chip', onclick: () => up({ x: g.ml, w: g.cw, h: g.cw * ratio, rotation: 0 }) }, 'Largura do texto'),
        h('button', { class: 'chip', onclick: () => up({ x: 0, y: 0, w: g.w, h: g.h, rotation: 0, behind: true }) }, 'Preencher página (fundo)'),
        h('button', { class: 'chip', onclick: () => { const s = Math.min(1, g.w / l.naturalW, g.h / l.naturalH); up({ w: l.naturalW * s, h: l.naturalH * s }); } }, 'Tamanho original'),
        h('button', { class: 'chip', onclick: () => up({ flipX: !l.flipX }) }, 'Espelhar ↔'),
        h('button', { class: 'chip', onclick: () => up({ flipY: !l.flipY }) }, 'Espelhar ↕'),
      ),
      h('div', { class: 'prop-actions end' },
        h('button', { class: 'btn ghost sm', onclick: () => TW.store.duplicateLayer(l.id), html: TW.icon('copy', 15) + 'Duplicar' }),
        h('button', { class: 'btn danger sm', onclick: () => TW.store.removeLayer(l.id), html: TW.icon('trash', 15) + 'Excluir' }),
      ),
    );
  }

  function initLayers(el) {
    layersEl = el;
    el.innerHTML = '';
    el.append(
      h('div', { class: 'panel-head' },
        h('div', { class: 'panel-title', html: TW.icon('layers', 16) + '<span>Camadas</span>' }),
        h('button', { class: 'btn primary sm', onclick: () => TW.ui.insertImage(), html: TW.icon('plus', 15) + 'Imagem' }),
      ),
      h('div', { class: 'layer-list' }),
      h('div', { class: 'layer-props' }),
    );
    const list = el.querySelector('.layer-list');
    list.addEventListener('click', (e) => {
      const r = e.target.closest('.layer-row[data-id]');
      if (!r) return;
      const l = TW.store.layer(r.dataset.id);
      const act = e.target.closest('[data-act]');
      if (act && act.dataset.act === 'hide') return TW.store.updateLayer(l.id, { hidden: !l.hidden }, true);
      if (act && act.dataset.act === 'lock') return TW.store.updateLayer(l.id, { locked: !l.locked }, true);
      TW.store.select(l.id);
      ensureVisible(l);
    });
    list.addEventListener('dblclick', (e) => {
      const name = e.target.closest('.layer-name');
      const r = e.target.closest('.layer-row[data-id]');
      if (!name || !r) return;
      const l = TW.store.layer(r.dataset.id);
      const input = h('input', { class: 'rename', value: l.name });
      name.replaceWith(input);
      input.focus();
      input.select();
      const done = () => { if (input.value.trim()) TW.store.updateLayer(l.id, { name: input.value.trim() }, true); else renderLayers(); };
      input.addEventListener('blur', done, { once: true });
      input.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') input.blur(); if (ev.key === 'Escape') { input.value = l.name; input.blur(); } });
    });
    // arrastar para reordenar
    list.addEventListener('dragstart', (e) => {
      const r = e.target.closest('.layer-row[data-id]');
      if (!r) return;
      dragId = r.dataset.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragId);
      r.classList.add('dragging');
    });
    list.addEventListener('dragend', () => { dragId = null; list.querySelectorAll('.drop-before,.drop-after,.dragging').forEach((x) => x.classList.remove('drop-before', 'drop-after', 'dragging')); });
    list.addEventListener('dragover', (e) => {
      if (!dragId) return;
      e.preventDefault();
      list.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
      const t = e.target.closest('.layer-row, .layer-drop-hint');
      if (!t) return;
      const rc = t.getBoundingClientRect();
      t.classList.add(e.clientY < rc.top + rc.height / 2 ? 'drop-before' : 'drop-after');
    });
    list.addEventListener('drop', (e) => {
      if (!dragId) return;
      e.preventDefault();
      const t = list.querySelector('.drop-before, .drop-after');
      if (!t) return;
      const before = t.classList.contains('drop-before');
      // ordem exibida (de cima para baixo): frente(topo..fundo), TEXTO, atrás(topo..fundo)
      const rows = Array.from(list.querySelectorAll('.layer-row, .layer-drop-hint'));
      let pos = rows.indexOf(t) + (before ? 0 : 1);
      const seq = rows.map((r) => (r.dataset.text ? 'TEXT' : r.dataset.zone ? 'HINT:' + r.dataset.zone : r.dataset.id)).filter((x) => x !== dragId);
      const removedBefore = rows.slice(0, pos).some((r) => r.dataset.id === dragId);
      if (removedBefore) pos--;
      seq.splice(pos, 0, '@');
      const ti = seq.indexOf('TEXT');
      const at = seq.indexOf('@');
      const behind = at > ti;
      const groupDisplay = seq.filter((x, i) => (behind ? i > ti : i < ti) && (x === '@' || TW.store.layer(x)));
      const di = groupDisplay.indexOf('@');
      const indexInGroup = groupDisplay.length - 1 - di; // exibição é do topo para o fundo
      TW.store.moveLayer(dragId, behind, indexInGroup);
    });
  }

  function ensureVisible(l) {
    const g = TW.store.geom();
    const c = TW.canvas.els.canvas;
    const top = (l.page * g.pitch + l.y) * S.zoom;
    const bottom = top + l.h * S.zoom;
    if (top < c.scrollTop || bottom > c.scrollTop + c.clientHeight) c.scrollTo({ top: Math.max(0, top - 80), behavior: 'smooth' });
  }

  /* ---------------- Estrutura ---------------- */
  function renderOutline() {
    if (!outlineEl || !TW.editor.root) return;
    const list = outlineEl.querySelector('.outline-list');
    const hs = Array.from(TW.editor.root.querySelectorAll('h1,h2,h3,h4')).filter((x) => x.textContent.trim());
    list.innerHTML = '';
    if (!hs.length) {
      list.append(h('div', { class: 'outline-empty' }, 'Os títulos que você adicionar ao documento aparecerão aqui.'));
      return;
    }
    hs.forEach((el) => {
      const lvl = Number(el.tagName[1]);
      list.append(h('button', {
        class: `outline-item l${lvl}`,
        onclick: () => {
          const c = TW.canvas.els.canvas;
          const r = el.getBoundingClientRect(), cr = c.getBoundingClientRect();
          c.scrollTo({ top: c.scrollTop + r.top - cr.top - 60, behavior: 'smooth' });
          const range = document.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
          TW.editor.root.focus({ preventScroll: true });
          getSelection().removeAllRanges();
          getSelection().addRange(range);
        },
      }, el.textContent.trim()));
    });
  }

  function initOutline(el) {
    outlineEl = el;
    el.innerHTML = '';
    el.append(
      h('div', { class: 'panel-head' },
        h('div', { class: 'panel-title', html: TW.icon('outline', 16) + '<span>Estrutura</span>' }),
        h('button', { class: 'icon-btn sm', title: 'Fechar', onclick: () => TW.ui.togglePanel('outline'), html: TW.icon('x', 15) }),
      ),
      h('div', { class: 'outline-list' }),
    );
  }

  const outlineSoon = TW.debounce(renderOutline, 300);

  TW.panels = {
    init(layersBox, outlineBox) {
      initLayers(layersBox);
      initOutline(outlineBox);
      let raf = 0;
      const soon = () => {
        if (raf) return;
        raf = 1;
        TW.frame(() => {
          raf = 0;
          if (document.getElementById('stack').classList.contains('dragging')) return; // atualiza no fim do arraste
          if (layersEl.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'checkbox') return;
          renderLayers();
        });
      };
      TW.bus.on('layers', soon);
      TW.bus.on('select', soon);
      TW.bus.on('pages', soon);
      TW.bus.on('content', outlineSoon);
    },
    renderLayers,
    renderOutline,
  };
})(window.TW);
