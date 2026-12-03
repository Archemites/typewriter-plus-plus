/* Typewriter++ — componentes de interface: toasts, menus, popovers, diálogos, seletores de cor e fonte */
window.TW = window.TW || {};

(function (TW) {
  'use strict';
  const h = TW.h;
  const ui = (TW.ui = TW.ui || {});

  /* ---------------- toasts ---------------- */
  ui.toast = function (text, kind = 'info') {
    let box = document.getElementById('toasts');
    if (!box) { box = h('div', { id: 'toasts' }); document.body.appendChild(box); }
    const icon = kind === 'success' ? 'check' : kind === 'error' ? 'x' : 'sparkles';
    const t = h('div', { class: `toast ${kind}`, html: TW.icon(icon, 16) + `<span>${TW.esc(text)}</span>` });
    box.appendChild(t);
    requestAnimationFrame(() => t.classList.add('in'));
    setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, kind === 'error' ? 6000 : 3200);
  };

  /* ---------------- popovers ---------------- */
  let openPops = [];
  ui.closePopovers = function (except) {
    openPops.filter((p) => p !== except && !(except && except.contains(p.anchorOwner))).forEach((p) => p.close());
  };

  ui.popover = function (anchor, content, opts = {}) {
    if (!opts.keep) ui.closePopovers();
    const pop = h('div', { class: 'popover ' + (opts.class || '') });
    pop.appendChild(content);
    document.body.appendChild(pop);
    const place = () => {
      const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor;
      const pw = pop.offsetWidth, ph = pop.offsetHeight;
      let x = opts.side === 'right' ? r.right + 4 : opts.align === 'end' ? r.right - pw : r.left;
      let y = opts.side === 'right' ? r.top - 6 : r.bottom + 6;
      if (x + pw > innerWidth - 8) x = opts.side === 'right' ? r.left - pw - 4 : innerWidth - pw - 8;
      if (y + ph > innerHeight - 8) y = opts.side === 'right' ? innerHeight - ph - 8 : Math.max(8, r.top - ph - 6);
      pop.style.left = Math.max(8, x) + 'px';
      pop.style.top = Math.max(8, y) + 'px';
    };
    place();
    requestAnimationFrame(() => pop.classList.add('in'));
    const api = {
      el: pop,
      anchorOwner: anchor.nodeType ? anchor : null,
      close() {
        if (!pop.isConnected) return;
        pop.remove();
        openPops = openPops.filter((p) => p !== api);
        document.removeEventListener('pointerdown', outside, true);
        document.removeEventListener('keydown', esc, true);
        anchor.classList && anchor.classList.remove('open');
        opts.onClose && opts.onClose();
      },
      place,
    };
    const outside = (e) => {
      if (pop.contains(e.target) || (anchor.contains && anchor.contains(e.target))) return;
      if (openPops.some((p) => p !== api && p.el.contains(e.target))) return;
      api.close();
    };
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); api.close(); } };
    setTimeout(() => document.addEventListener('pointerdown', outside, true));
    document.addEventListener('keydown', esc, true);
    anchor.classList && anchor.classList.add('open');
    openPops.push(api);
    return api;
  };

  /* ---------------- menus ---------------- */
  function menuList(items, close, level = 0) {
    const box = h('div', { class: 'menu', role: 'menu' });
    let sub = null;
    for (const it of items) {
      if (!it) continue;
      if (it === '-') { box.appendChild(h('div', { class: 'menu-sep' })); continue; }
      if (it.header) { box.appendChild(h('div', { class: 'menu-header' }, it.header)); continue; }
      const el = h('button', {
        class: 'menu-item' + (it.danger ? ' danger' : '') + (it.checked ? ' checked' : ''),
        role: 'menuitem',
        disabled: it.disabled ? true : null,
      });
      el.innerHTML =
        `<span class="mi-icon">${it.checked ? TW.icon('check', 16) : it.icon ? TW.icon(it.icon, 16) : ''}</span>` +
        `<span class="mi-label" ${it.font ? `style="font-family:${TW.esc(it.font)}"` : ''}>${TW.esc(it.label)}</span>` +
        (it.kbd ? `<span class="mi-kbd">${TW.esc(it.kbd)}</span>` : '') +
        (it.submenu ? `<span class="mi-arrow">${TW.icon('chevronRight', 14)}</span>` : '');
      if (it.submenu) {
        const openSub = () => {
          if (sub && sub.owner === el) return;
          if (sub) sub.close();
          const content = menuList(typeof it.submenu === 'function' ? it.submenu() : it.submenu, close, level + 1);
          sub = ui.popover(el, content, { side: 'right', keep: true, class: 'menu-pop' });
          sub.owner = el;
        };
        el.addEventListener('pointerenter', openSub);
        el.addEventListener('click', openSub);
      } else {
        el.addEventListener('pointerenter', () => { if (sub) { sub.close(); sub = null; } });
        el.addEventListener('mousedown', (e) => e.preventDefault());
        el.addEventListener('click', () => {
          close();
          it.action && setTimeout(() => it.action(), 0);
        });
      }
      box.appendChild(el);
    }
    return box;
  }

  ui.menu = function (anchor, items, opts = {}) {
    let pop;
    const close = () => ui.closePopovers();
    pop = ui.popover(anchor, menuList(items, close), { class: 'menu-pop', ...opts });
    return pop;
  };

  ui.contextMenu = function (items, x, y) {
    const anchor = { getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y }) };
    return ui.menu(anchor, items);
  };

  /* ---------------- diálogos ---------------- */
  ui.dialog = function ({ title, body, footer, width = 520, onClose, cls = '' }) {
    const back = h('div', { class: 'modal-back' });
    const box = h('div', { class: 'modal ' + cls, role: 'dialog', 'aria-modal': 'true', style: { width: `min(${width}px, calc(100vw - 32px))` } });
    const close = () => {
      back.classList.remove('in');
      setTimeout(() => back.remove(), 180);
      document.removeEventListener('keydown', key, true);
      onClose && onClose();
    };
    const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.popover')) { e.stopPropagation(); close(); } };
    box.append(
      h('div', { class: 'modal-head' }, h('h2', null, title), h('button', { class: 'icon-btn', title: 'Fechar', onclick: close, html: TW.icon('x', 18) })),
      h('div', { class: 'modal-body' }, body),
    );
    if (footer) box.append(h('div', { class: 'modal-foot' }, ...footer(close)));
    back.appendChild(box);
    back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
    document.body.appendChild(back);
    document.addEventListener('keydown', key, true);
    requestAnimationFrame(() => back.classList.add('in'));
    setTimeout(() => { const f = box.querySelector('[autofocus], input:not([type=checkbox]):not([type=radio]), select'); f && f.focus(); }, 60);
    return { close, el: box };
  };

  ui.confirm = function (title, text, okLabel = 'Confirmar', danger = false) {
    return new Promise((res) => {
      let ok = false;
      ui.dialog({
        title, width: 420, body: h('p', { class: 'muted' }, text),
        onClose: () => res(ok),
        footer: (close) => [
          h('button', { class: 'btn ghost', onclick: close }, 'Cancelar'),
          h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), autofocus: true, onclick: () => { ok = true; close(); } }, okLabel),
        ],
      });
    });
  };

  /* ---------------- seletor de cor ---------------- */
  const PALETTE = [
    ['#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff'],
    ['#980000', '#ff0000', '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff'],
    ['#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#d0e0e3', '#c9daf8', '#cfe2f3', '#d9d2e9', '#ead1dc'],
    ['#dd7e6b', '#ea9999', '#f9cb9c', '#ffe599', '#b6d7a8', '#a2c4c9', '#a4c2f4', '#9fc5e8', '#b4a7d6', '#d5a6bd'],
    ['#cc4125', '#e06666', '#f6b26b', '#ffd966', '#93c47d', '#76a5af', '#6d9eeb', '#6fa8dc', '#8e7cc3', '#c27ba0'],
    ['#a61c00', '#cc0000', '#e69138', '#f1c232', '#6aa84f', '#45818e', '#3c78d8', '#3d85c6', '#674ea7', '#a64d79'],
    ['#85200c', '#990000', '#b45f06', '#bf9000', '#38761d', '#134f5c', '#1155cc', '#0b5394', '#351c75', '#741b47'],
  ];
  ui.colorPicker = function (anchor, { current, noneLabel, onPick }) {
    const custom = JSON.parse(localStorage.getItem('tw-custom-colors') || '[]');
    const box = h('div', { class: 'color-picker' });
    let pop;
    const pick = (c) => { pop.close(); onPick(c); };
    box.append(h('button', { class: 'cp-none', onclick: () => pick(null), html: TW.icon(noneLabel === 'Automático' ? 'textColor' : 'x', 15) + `<span>${noneLabel}</span>` }));
    const grid = h('div', { class: 'cp-grid' });
    PALETTE.forEach((row, ri) => row.forEach((c) => {
      grid.append(h('button', { class: 'cp-sw' + (current && current.toLowerCase() === c ? ' on' : '') + (ri === 0 ? ' gray' : ''), title: c, style: { background: c }, onclick: () => pick(c) }));
    }));
    box.append(grid);
    const input = h('input', { type: 'color', value: current || '#6d5efc' });
    const cust = h('div', { class: 'cp-custom' }, h('span', { class: 'muted' }, 'Personalizada'));
    custom.forEach((c) => cust.append(h('button', { class: 'cp-sw', title: c, style: { background: c }, onclick: () => pick(c) })));
    const addBtn = h('label', { class: 'cp-add', title: 'Escolher cor', html: TW.icon('plus', 14) });
    addBtn.appendChild(input);
    input.addEventListener('change', () => {
      const c = input.value;
      localStorage.setItem('tw-custom-colors', JSON.stringify([c, ...custom.filter((x) => x !== c)].slice(0, 7)));
      pick(c);
    });
    cust.append(addBtn);
    box.append(cust);
    box.addEventListener('mousedown', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
    pop = ui.popover(anchor, box);
    return pop;
  };

  /* ---------------- seletor de fonte ---------------- */
  ui.fontPicker = function (anchor, current, onPick) {
    const box = h('div', { class: 'font-picker' });
    const search = h('input', { class: 'fp-search', placeholder: 'Buscar fonte…', type: 'search' });
    const list = h('div', { class: 'fp-list' });
    let pop;
    const render = () => {
      const q = search.value.trim().toLowerCase();
      list.innerHTML = '';
      const all = TW.fonts.all();
      const groups = {};
      const rec = TW.fonts.state.recent.map((f) => all.find((x) => x.family === f)).filter(Boolean);
      if (!q && rec.length) groups['Recentes'] = rec;
      for (const f of all) if (!q || f.family.toLowerCase().includes(q)) (groups[f.cat] = groups[f.cat] || []).push(f);
      for (const [cat, fs] of Object.entries(groups)) {
        list.append(h('div', { class: 'fp-cat' }, cat));
        for (const f of fs) {
          list.append(h('button', {
            class: 'fp-item' + (f.family === current ? ' on' : ''),
            style: { fontFamily: f.stack },
            onclick: () => { pop.close(); onPick(f.family); },
          }, f.family, f.custom ? h('span', { class: 'fp-tag' }, 'importada') : null));
        }
      }
      // Google Fonts: resultados da busca (ou as mais populares) que ainda não estão instalados
      const have = new Set(all.map((f) => f.family.toLowerCase()));
      const gf = TW.fonts.searchGoogle(q, { limit: 40 }).filter((f) => !have.has(f.family.toLowerCase())).slice(0, q ? 12 : 8);
      if (gf.length) {
        list.append(h('div', { class: 'fp-cat' }, q ? 'Google Fonts' : 'Google Fonts populares'));
        for (const f of gf) {
          const item = h('button', {
            class: 'fp-item fp-gf', title: `Baixar "${f.family}" do Google Fonts e aplicar`,
            style: { fontFamily: TW.fonts.previewStack(f.family, f.cat) },
          }, f.family, h('span', { class: 'fp-dl', html: TW.icon('download', 14) }));
          item.addEventListener('click', async () => {
            const fam = await installGoogle(f.family, item);
            if (fam) { pop.close(); onPick(fam); }
          });
          TW.fonts.previewGoogle(f.family).catch(() => {});
          list.append(item);
        }
      }
      if (!list.children.length) list.append(h('div', { class: 'fp-empty' }, 'Nenhuma fonte encontrada.'));
    };
    const renderSoon = TW.debounce(render, 80);
    search.addEventListener('input', renderSoon);
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { renderSoon.flush(); const first = list.querySelector('.fp-item'); first && first.click(); }
    });
    box.append(
      search, list,
      h('div', { class: 'fp-foot' },
        h('button', { class: 'btn ghost sm', onclick: () => { pop.close(); ui.importFontFiles(); }, html: TW.icon('upload', 15) + 'Importar arquivo' }),
        h('button', { class: 'btn ghost sm', onclick: () => { pop.close(); ui.fontsDialog(); }, html: TW.icon('google', 15) + 'Google Fonts' }),
      ),
    );
    render();
    pop = ui.popover(anchor, box);
    setTimeout(() => search.focus(), 30);
    return pop;
  };

  /* ---------------- fontes ---------------- */
  ui.importFontFiles = async function (files) {
    files = files || (await TW.pickFiles('.ttf,.otf,.woff,.woff2'));
    if (!files.length) return [];
    try {
      const parsed = await Promise.all(files.map((f) => TW.fonts.readFontFile(f)));
      const fams = await TW.fonts.add(parsed, 'file');
      ui.toast(`Fonte importada: ${fams.join(', ')}`, 'success');
      return fams;
    } catch (e) {
      ui.toast('Não foi possível importar a fonte: ' + e.message, 'error');
      return [];
    }
  };

  ui.fontsDialog = function () {
    const body = h('div', { class: 'fonts-dialog' });
    const sample = h('input', { class: 'input', value: 'A rápida raposa marrom pula sobre o cão preguiçoso — 0123456789', placeholder: 'Texto de prévia' });
    const listBox = h('div', { class: 'font-list' });
    const drop = h('div', { class: 'dropzone', tabindex: '0' },
      h('div', { html: TW.icon('upload', 26) }),
      h('strong', null, 'Arraste arquivos de fonte aqui'),
      h('span', { class: 'muted' }, 'ou clique para escolher · TTF, OTF, WOFF, WOFF2 · vários pesos de uma vez'),
    );
    drop.addEventListener('click', () => ui.importFontFiles());
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      const files = Array.from(e.dataTransfer.files).filter((f) => /\.(ttf|otf|woff2?)$/i.test(f.name));
      if (files.length) ui.importFontFiles(files);
      else ui.toast('Solte arquivos .ttf, .otf, .woff ou .woff2', 'error');
    });

    const gSection = ui.googleFontsBrowser();

    const renderList = () => {
      listBox.innerHTML = '';
      const fonts = TW.fonts.state.fonts;
      if (!fonts.length) { listBox.append(h('div', { class: 'muted empty-note' }, 'Nenhuma fonte importada ainda.')); return; }
      for (const f of fonts) {
        const weights = [...new Set(f.faces.map((x) => x.weight + (x.style === 'italic' ? 'i' : '')))].join(' · ');
        listBox.append(h('div', { class: 'font-row' },
          h('div', { class: 'font-row-meta' },
            h('div', { class: 'font-row-name' }, f.family, h('span', { class: 'tag' }, f.source === 'google' ? 'Google' : 'Arquivo')),
            h('div', { class: 'font-row-sample', style: { fontFamily: TW.fonts.stackFor(f.family) } }, sample.value),
            h('div', { class: 'muted small' }, `Pesos: ${weights}`),
          ),
          h('div', { class: 'font-row-actions' },
            h('button', { class: 'btn ghost sm', onclick: () => { TW.editor.setFont(f.family); }, title: 'Aplicar ao texto selecionado' }, 'Usar'),
            h('button', {
              class: 'icon-btn', title: 'Remover', html: TW.icon('trash', 16),
              onclick: async () => { if (await ui.confirm('Remover fonte', `Remover "${f.family}"? Textos que a usam voltarão para a fonte padrão.`, 'Remover', true)) TW.fonts.remove(f.id); },
            }),
          ),
        ));
      }
    };
    sample.addEventListener('input', renderList);
    renderList();
    const onFonts = () => { if (!body.isConnected) return; renderList(); gSection.refresh(); };
    TW.fonts.onChange(onFonts);

    body.append(
      h('section', null, h('h3', null, 'Google Fonts'), gSection.el,
        h('p', { class: 'muted small' }, 'A fonte é baixada e guardada no navegador: funciona offline e vai embutida nas exportações.')),
      h('section', null, h('h3', null, 'Importar do computador'), drop),
      h('section', null, h('div', { class: 'row between' }, h('h3', null, 'Fontes instaladas'), sample), listBox),
    );
    ui.dialog({ title: 'Fontes', body, width: 680, footer: (close) => [h('button', { class: 'btn primary', onclick: close }, 'Pronto')] });
    setTimeout(() => gSection.focus(), 60);
  };

  /** Baixa uma fonte do Google Fonts mostrando o progresso no botão. */
  async function installGoogle(family, btn, opts) {
    if (btn) { btn.disabled = true; btn.classList.add('loading'); }
    try {
      const fams = await TW.fonts.addGoogle(family, opts);
      ui.toast(`Fonte adicionada: ${fams.join(', ')}`, 'success');
      return fams[0] || family;
    } catch (e) {
      ui.toast(e.message, 'error');
      return null;
    } finally {
      if (btn) { btn.disabled = false; btn.classList.remove('loading'); }
    }
  }
  ui.installGoogle = installGoogle;

  /** Navegador do catálogo do Google Fonts: busca, filtro por categoria, prévia de cada fonte e instalação. */
  ui.googleFontsBrowser = function () {
    const total = TW.fonts.catalog().length;
    const search = h('input', {
      class: 'input gf-search', type: 'search', spellcheck: 'false',
      placeholder: `Buscar entre ${total.toLocaleString('pt-BR')} fontes do Google Fonts…`,
    });
    const allW = h('input', { type: 'checkbox' });
    const list = h('div', { class: 'gf-list' });
    let cat = '';
    let limit = 40;
    const catBtns = [['', 'Todas'], ...Object.entries(TW.fonts.GF_CATS)].map(([k, label]) =>
      h('button', { class: 'chip' + (k === cat ? ' on' : ''), dataset: { cat: k }, onclick: () => { cat = k; limit = 40; render(); } }, label));

    // carrega a prévia só quando a linha aparece na lista
    const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        io.unobserve(en.target);
        TW.fonts.previewGoogle(en.target.dataset.family).then(() => en.target.classList.add('ready'), () => en.target.classList.add('ready'));
      }
    }, { root: list, rootMargin: '120px' }) : null;

    const row = (f) => {
      const installed = TW.fonts.isInstalled(f.family);
      const name = h('div', { class: 'gf-name', dataset: { family: f.family }, style: { fontFamily: TW.fonts.previewStack(f.family, f.cat) } }, f.family);
      const styles = f.weights.length * (f.italic ? 2 : 1);
      const btn = installed
        ? h('button', { class: 'btn ghost sm', title: 'Aplicar ao texto selecionado', onclick: () => TW.editor.setFont(TW.fonts.state.fonts.find((x) => x.family.toLowerCase() === f.family.toLowerCase())?.family || f.family), html: TW.icon('check', 15) + 'Usar' })
        : h('button', { class: 'btn sm', title: 'Baixar e instalar', html: TW.icon('download', 15) + 'Adicionar' });
      if (!installed) btn.addEventListener('click', () => installGoogle(f.family, btn, { all: allW.checked }));
      const el = h('div', { class: 'gf-row' + (installed ? ' installed' : '') },
        h('div', { class: 'gf-main' }, name,
          h('div', { class: 'gf-meta' }, f.catLabel, ' · ', styles === 1 ? '1 estilo' : `${styles} estilos`, f.variable ? ' · variável' : '')),
        btn);
      if (io) io.observe(name); else TW.fonts.previewGoogle(f.family).catch(() => {});
      return el;
    };

    function render() {
      catBtns.forEach((b) => b.classList.toggle('on', b.dataset.cat === cat));
      const q = search.value.trim();
      const res = TW.fonts.searchGoogle(q, { cat, limit: limit + 1 });
      list.innerHTML = '';
      list.scrollTop = 0;
      if (!q && !cat) list.append(h('div', { class: 'gf-head' }, 'Mais populares'));
      res.slice(0, limit).forEach((f) => list.append(row(f)));
      if (res.length > limit) {
        list.append(h('button', { class: 'btn ghost sm gf-more', onclick: () => { const top = list.scrollTop; limit += 60; render(); list.scrollTop = top; } }, 'Mostrar mais'));
      }
      if (!res.length) {
        const tryBtn = h('button', { class: 'btn sm', html: TW.icon('download', 15) + `Tentar baixar “${q}”` });
        tryBtn.addEventListener('click', () => installGoogle(q, tryBtn, { all: allW.checked }));
        list.append(h('div', { class: 'gf-empty' },
          h('div', null, q ? `Nenhuma fonte com “${q}” no catálogo.` : 'Nenhuma fonte nesta categoria.'),
          q ? tryBtn : null));
      }
    }

    search.addEventListener('input', TW.debounce(() => { limit = 40; render(); }, 90));
    search.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = list.querySelector('.gf-row:not(.installed) .btn, .gf-empty .btn');
      first && first.click();
    });
    render();

    const el = h('div', { class: 'gf-browser' },
      search,
      h('div', { class: 'chips gf-cats' }, ...catBtns),
      list,
      h('label', { class: 'gf-opt muted small' }, allW, ' Baixar todos os pesos (arquivo maior; por padrão: regular, negrito e itálicos)'),
    );
    const refresh = () => { const top = list.scrollTop; render(); list.scrollTop = top; };
    return { el, refresh, focus: () => search.focus() };
  };

  /* ---------------- configurar página ---------------- */
  ui.pageSetupDialog = function () {
    const p = JSON.parse(JSON.stringify(TW.state.doc.page));
    const cm = (v) => Math.round(v) / 10;
    const body = h('div', { class: 'form-grid' });
    const size = h('select', { class: 'input' }, ...Object.entries(TW.PAGE_SIZES).map(([k, v]) => h('option', { value: k, selected: p.size === k ? true : null }, v.label)));
    const orient = h('div', { class: 'seg' },
      h('button', { class: p.orientation === 'portrait' ? 'on' : '', dataset: { v: 'portrait' } }, 'Retrato'),
      h('button', { class: p.orientation === 'landscape' ? 'on' : '', dataset: { v: 'landscape' } }, 'Paisagem'),
    );
    orient.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      p.orientation = b.dataset.v;
      orient.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    });
    const m = {};
    const marginInput = (k, label) => {
      m[k] = h('input', { class: 'input', type: 'number', step: '0.1', min: '0', max: '10', value: String(cm(p.margins[k])) });
      return h('label', { class: 'field' }, h('span', null, label), h('div', { class: 'with-unit' }, m[k], h('em', null, 'cm')));
    };
    const presets = h('div', { class: 'chips' },
      ...[['Normal', 25], ['Estreita', 12.7], ['Moderada', 19], ['Larga', 32], ['ABNT', null]].map(([n, v]) => h('button', {
        class: 'chip',
        onclick: () => {
          const vals = v === null ? { top: 30, left: 30, right: 20, bottom: 20 } : { top: v, right: v, bottom: v, left: v };
          for (const k of Object.keys(vals)) m[k].value = String(cm(vals[k]));
        },
      }, n)),
    );
    let color = p.pageColor;
    const swatches = h('div', { class: 'swatches' });
    const renderSw = () => {
      swatches.innerHTML = '';
      const opts = [null, '#ffffff', '#fbf8f1', '#f4f1ea', '#eef3fb', '#f3eefb', '#1d1e23', '#0f1115', '#1b2433'];
      for (const c of opts) {
        swatches.append(h('button', {
          class: 'sw' + (color === c ? ' on' : '') + (c ? '' : ' auto'),
          title: c || 'Automática (segue o tema)',
          style: c ? { background: c } : null,
          onclick: () => { color = c; renderSw(); },
        }, c ? '' : 'A'));
      }
      const inp = h('input', { type: 'color', value: color || '#ffffff' });
      inp.addEventListener('input', () => { color = inp.value; });
      inp.addEventListener('change', renderSw);
      swatches.append(h('label', { class: 'sw custom', title: 'Cor personalizada', html: TW.icon('plus', 14) }, inp));
    };
    renderSw();
    const numbers = h('input', { type: 'checkbox', checked: p.pageNumbers ? true : null });
    body.append(
      h('label', { class: 'field' }, h('span', null, 'Tamanho do papel'), size),
      h('div', { class: 'field' }, h('span', null, 'Orientação'), orient),
      h('div', { class: 'field span2' }, h('span', null, 'Margens'), presets),
      marginInput('top', 'Superior'), marginInput('bottom', 'Inferior'), marginInput('left', 'Esquerda'), marginInput('right', 'Direita'),
      h('div', { class: 'field span2' }, h('span', null, 'Cor da página'), swatches),
      h('label', { class: 'switch span2' }, numbers, h('i'), h('span', null, 'Numerar páginas (rodapé)')),
    );
    ui.dialog({
      title: 'Configurar página', body, width: 560,
      footer: (close) => [
        h('button', { class: 'btn ghost', onclick: close }, 'Cancelar'),
        h('button', {
          class: 'btn primary',
          onclick: () => {
            const margins = {};
            for (const k of Object.keys(m)) margins[k] = TW.clamp(Number(m[k].value) * 10 || 0, 0, 100);
            TW.store.setPage({ size: size.value, orientation: p.orientation, margins, pageColor: color, pageNumbers: numbers.checked });
            close();
          },
        }, 'Aplicar'),
      ],
    });
  };

  /* ---------------- link ---------------- */
  ui.linkDialog = function () {
    TW.editor.rememberRange();
    const st = TW.editor.getState();
    const sel = getSelection().toString();
    const text = h('input', { class: 'input', value: sel, placeholder: 'Texto a exibir' });
    const url = h('input', { class: 'input', value: st.link || '', placeholder: 'https://… ou e-mail', autofocus: true });
    const apply = (close) => { TW.editor.setLink(url.value, text.value); close(); };
    const d = ui.dialog({
      title: st.link ? 'Editar link' : 'Inserir link', width: 460,
      body: h('div', { class: 'form-col' }, h('label', { class: 'field' }, h('span', null, 'Texto'), text), h('label', { class: 'field' }, h('span', null, 'Link'), url)),
      footer: (close) => [
        st.link ? h('button', { class: 'btn ghost danger-text', onclick: () => { TW.editor.setLink('', ''); close(); } }, 'Remover link') : h('span'),
        h('div', { class: 'grow' }),
        h('button', { class: 'btn ghost', onclick: close }, 'Cancelar'),
        h('button', { class: 'btn primary', onclick: () => apply(close) }, 'Aplicar'),
      ],
    });
    setTimeout(() => url.focus(), 80);
    [text, url].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(d.close); }));
  };

  /* ---------------- tabela (grade) ---------------- */
  ui.tablePicker = function (anchor) {
    const box = h('div', { class: 'table-picker' });
    const grid = h('div', { class: 'tp-grid' });
    const label = h('div', { class: 'tp-label' }, 'Inserir tabela');
    const R = 8, C = 10;
    let pop;
    for (let r = 1; r <= R; r++) for (let c = 1; c <= C; c++) {
      const cell = h('div', { class: 'tp-cell', dataset: { r, c } });
      grid.append(cell);
    }
    grid.addEventListener('pointermove', (e) => {
      const t = e.target.closest('.tp-cell');
      if (!t) return;
      const rr = +t.dataset.r, cc = +t.dataset.c;
      grid.querySelectorAll('.tp-cell').forEach((x) => x.classList.toggle('on', +x.dataset.r <= rr && +x.dataset.c <= cc));
      label.textContent = `${cc} × ${rr}`;
    });
    grid.addEventListener('mousedown', (e) => e.preventDefault());
    grid.addEventListener('click', (e) => {
      const t = e.target.closest('.tp-cell');
      if (!t) return;
      pop.close();
      TW.editor.insertTable(+t.dataset.r, +t.dataset.c);
    });
    box.append(label, grid);
    pop = ui.popover(anchor, box);
  };

  ui.insertImage = async function () {
    const files = await TW.pickFiles('image/*');
    if (files.length) TW.layers.addFiles(files);
  };

  /* ---------------- atalhos ---------------- */
  ui.shortcutsDialog = function () {
    const M = TW.MOD;
    const rows = [
      ['Texto', [['Negrito / Itálico / Sublinhado', `${M}+B / I / U`], ['Tachado', `${M}+Shift+X`], ['Aumentar / diminuir fonte', `${M}+Shift+> / <`], ['Sobrescrito / Subscrito', `${M}+. / ,`], ['Limpar formatação', `${M}+\\`], ['Link', `${M}+K`]]],
      ['Parágrafo', [['Texto normal / Títulos 1–4', `${M}+Alt+0…4`], ['Lista numerada / marcadores / tarefas', `${M}+Shift+7 / 8 / 9`], ['Alinhar esq. / centro / dir. / justificar', `${M}+Shift+L / E / R / J`], ['Quebra de página', `${M}+Enter`], ['Recuo (em listas)', 'Tab / Shift+Tab']]],
      ['Documento', [['Desfazer / Refazer', `${M}+Z / ${M}+Y`], ['Localizar / Substituir', `${M}+F / ${M}+H`], ['Imprimir / PDF vetorial', `${M}+P`], ['Exportar', `${M}+E`], ['Pesquisar comandos', `${M}+Shift+P  ou  Alt+/`], ['Zoom', `${M}+roda do mouse`]]],
      ['Imagens (camadas)', [['Mover 1px / 10px', 'Setas / Shift+Setas'], ['Duplicar', `${M}+D`], ['Frente / trás', `${M}+] / ${M}+[`], ['Redimensionar livre', 'Shift + alça do canto'], ['A partir do centro', 'Alt + alça'], ['Girar em passos de 15°', 'Shift + alça de giro'], ['Desligar alinhamento automático', 'Alt + arrastar'], ['Selecionar imagem atrás do texto', 'Alt + clique']]],
    ];
    const body = h('div', { class: 'shortcuts' }, ...rows.map(([t, list]) => h('section', null, h('h3', null, t), ...list.map(([a, b]) => h('div', { class: 'sc-row' }, h('span', null, a), h('kbd', null, b))))));
    ui.dialog({ title: 'Atalhos de teclado', body, width: 720 });
  };
})(window.TW);
