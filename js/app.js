/* Typewriter++ — inicialização, tela inicial, abrir/criar/salvar, tema */
window.TW = window.TW || {};

(function (TW) {
  'use strict';
  const h = TW.h;
  const S = TW.state;
  const ui = TW.ui;

  /* ---------------- tema ---------------- */
  const mq = matchMedia('(prefers-color-scheme: dark)');
  let themePref = localStorage.getItem('tw-theme') || 'system';
  let paperPref = localStorage.getItem('tw-paper') || 'auto';
  const isDark = () => themePref === 'dark' || (themePref === 'system' && mq.matches);
  function applyTheme() {
    document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
    document.querySelectorAll('[data-theme-icon]').forEach((b) => { b.innerHTML = TW.icon(isDark() ? 'moon' : 'sun', 18); });
    TW.bus.emit('theme');
  }
  mq.addEventListener('change', () => { if (themePref === 'system') applyTheme(); });

  /* ---------------- painéis ---------------- */
  const panels = { layers: localStorage.getItem('tw-panel-layers') !== '0', outline: localStorage.getItem('tw-panel-outline') === '1' };
  function applyPanels() {
    document.getElementById('layersPanel').classList.toggle('open', panels.layers);
    document.getElementById('outlinePanel').classList.toggle('open', panels.outline);
    document.getElementById('layersBtn').classList.toggle('on', panels.layers);
    if (panels.outline) TW.panels.renderOutline();
  }
  ui.togglePanel = function (name, force) {
    panels[name] = force === undefined ? !panels[name] : force;
    localStorage.setItem('tw-panel-' + name, panels[name] ? '1' : '0');
    applyPanels();
  };
  ui.openLayersPanel = () => ui.togglePanel('layers', true);

  /* ---------------- modelos ---------------- */
  const today = () => new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  const TEMPLATES = [
    { id: 'blank', name: 'Em branco', html: '<p><br></p>' },
    {
      id: 'letter', name: 'Carta',
      html: () => `<p style="text-align: right;">São Paulo, ${today()}</p><p><br></p><p><strong>Para:</strong> Nome do destinatário<br>Empresa · Endereço</p><p><br></p><p>Prezado(a) senhor(a),</p><p>Escreva aqui o primeiro parágrafo da sua carta. Apresente o motivo do contato de forma clara e objetiva.</p><p>Use este segundo parágrafo para desenvolver os detalhes, os próximos passos e o que você espera como resposta.</p><p>Agradeço desde já a atenção.</p><p><br></p><p>Atenciosamente,</p><p><br></p><p><strong>Seu nome</strong><br>Cargo · telefone · e-mail</p>`,
    },
    {
      id: 'report', name: 'Relatório',
      html: () => `<h1>Relatório do projeto</h1><p style="color: rgb(98, 101, 109);">${today()} · Equipe responsável</p><h2>Resumo</h2><p>Um parágrafo curto com o contexto, o objetivo e o principal resultado deste relatório.</p><h2>Destaques</h2><ul><li>Primeiro destaque importante</li><li>Segundo destaque, com um número: <strong>+24%</strong></li><li>Terceiro destaque</li></ul><h2>Indicadores</h2><div class="tw-table"><table><tbody><tr><th>Indicador</th><th>Meta</th><th>Resultado</th></tr><tr><td>Receita</td><td>R$ 100 mil</td><td>R$ 124 mil</td></tr><tr><td>Clientes</td><td>40</td><td>52</td></tr><tr><td>Satisfação</td><td>85%</td><td>91%</td></tr></tbody></table></div><h2>Próximos passos</h2><ul class="tw-checklist"><li data-checked="true">Apresentar resultados à diretoria</li><li data-checked="false">Definir metas do próximo trimestre</li><li data-checked="false">Revisar orçamento</li></ul>`,
    },
    {
      id: 'resume', name: 'Currículo',
      html: `<h1>Seu Nome Completo</h1><p>Cidade, UF · (11) 90000-0000 · voce@email.com · linkedin.com/in/voce</p><hr><h3>Resumo profissional</h3><p>Duas ou três frases sobre sua experiência, especialidades e o que você busca.</p><h3>Experiência</h3><p><strong>Cargo</strong> — Empresa<br><span style="color: rgb(98, 101, 109);">jan/2022 – atual</span></p><ul><li>Conquista mensurável relevante para a vaga</li><li>Projeto ou responsabilidade de destaque</li></ul><p><strong>Cargo anterior</strong> — Empresa<br><span style="color: rgb(98, 101, 109);">2019 – 2021</span></p><ul><li>Resultado obtido</li></ul><h3>Formação</h3><p><strong>Curso</strong> — Instituição, ano de conclusão</p><h3>Habilidades</h3><p>Habilidade 1 · Habilidade 2 · Habilidade 3 · Idiomas</p>`,
    },
    {
      id: 'meeting', name: 'Notas de reunião',
      html: () => `<h1>Reunião: tema</h1><p><strong>Data:</strong> ${today()}<br><strong>Participantes:</strong> Nome 1, Nome 2, Nome 3</p><h2>Pauta</h2><ol><li>Item da pauta</li><li>Item da pauta</li></ol><h2>Anotações</h2><p>Principais pontos discutidos.</p><h2>Ações</h2><ul class="tw-checklist"><li data-checked="false"><strong>@Responsável</strong> — tarefa até dd/mm</li><li data-checked="false"><strong>@Responsável</strong> — tarefa até dd/mm</li></ul>`,
    },
  ];

  /* ---------------- documentos ---------------- */
  function newRecord({ title, html, layers, page } = {}) {
    const now = Date.now();
    return {
      id: TW.uid('d'), title: title || 'Documento sem título', html: html || '<p><br></p>',
      layers: (layers || []).map((l) => ({ ...l, id: TW.uid('img') })),
      page: page ? JSON.parse(JSON.stringify(page)) : JSON.parse(JSON.stringify(TW.DEFAULT_PAGE)),
      createdAt: now, updatedAt: now,
    };
  }

  async function createDoc(opts) {
    const rec = newRecord(opts);
    await TW.db.saveDoc(rec, '');
    await openDoc(rec.id, rec);
    return rec;
  }

  async function openDoc(id, preloaded) {
    if (S.doc) await saveNow();
    const rec = preloaded || (await TW.db.getDoc(id));
    if (!rec) { ui.toast('Documento não encontrado', 'error'); return goHome(); }
    if (location.hash !== '#/doc/' + rec.id) history.pushState(null, '', '#/doc/' + rec.id);
    S.doc = rec;
    S.selectedId = null;
    S.past = []; S.future = [];
    S.pages = Math.max(1, ...rec.layers.map((l) => l.page + 1));
    S.dirty = false;
    document.getElementById('homeView').hidden = true;
    document.getElementById('editorView').hidden = false;
    document.getElementById('docTitle').value = rec.title;
    document.title = rec.title + ' — Typewriter++';
    TW.canvas.renderGeometry();
    TW.editor.setHTML(rec.html);
    TW.pagination.runNow();
    TW.canvas.renderGeometry();
    TW.panels.renderLayers();
    TW.panels.renderOutline();
    TW.toolbar.status.counts();
    TW.toolbar.status.saved(true);
    applyPanels();
    document.getElementById('canvas').scrollTop = 0;
    setTimeout(() => {
      TW.editor.root.focus({ preventScroll: true });
      const r = document.createRange();
      r.selectNodeContents(TW.editor.root.firstElementChild || TW.editor.root);
      r.collapse(true);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    }, 30);
  }

  const thumbCache = new Map();
  async function thumbFor(rec) {
    const l = rec.layers.find((x) => !x.hidden);
    if (!l) return null;
    const key = l.id + ':' + l.src.length;
    if (thumbCache.has(key)) return thumbCache.get(key);
    try {
      const img = await TW.loadImage(l.src);
      const s = Math.min(1, 220 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * s));
      c.height = Math.max(1, Math.round(img.naturalHeight * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const t = c.toDataURL('image/webp', 0.75);
      thumbCache.set(key, t);
      return t;
    } catch (e) { return null; }
  }

  let saving = null;
  async function saveNow(toast) {
    if (!S.doc) return;
    if (saving) await saving;
    const rec = S.doc;
    rec.html = TW.editor.getHTML();
    rec.updatedAt = Date.now();
    const snippet = TW.editor.getText().slice(0, 400);
    saving = (async () => {
      try {
        await TW.db.saveDoc(rec, snippet, await thumbFor(rec));
        S.dirty = false;
        TW.toolbar.status.saved(true);
        if (toast) ui.toast('Salvo no navegador', 'success');
      } catch (e) {
        console.error(e);
        ui.toast('Erro ao salvar: ' + e.message, 'error');
      }
    })();
    await saving;
    saving = null;
  }
  const saveSoon = TW.debounce(() => saveNow(), 900);

  async function goHome() {
    if (S.doc) await saveNow();
    S.doc = null;
    if (location.hash !== '#/') history.pushState(null, '', '#/');
    document.getElementById('editorView').hidden = true;
    document.getElementById('homeView').hidden = false;
    document.title = 'Typewriter++';
    renderHome();
  }

  async function duplicateDoc() {
    await saveNow();
    const d = S.doc;
    const rec = newRecord({ title: d.title + ' (cópia)', html: d.html, layers: d.layers, page: d.page });
    await TW.db.saveDoc(rec, TW.editor.getText().slice(0, 400));
    await openDoc(rec.id, rec);
    ui.toast('Cópia criada', 'success');
  }

  /* ---------------- tela inicial ---------------- */
  async function renderHome() {
    const home = document.getElementById('homeView');
    const docs = await TW.db.listDocs();
    const q = (home.querySelector('#homeSearch') || {}).value || '';
    const grid = home.querySelector('#docGrid');
    const tpl = home.querySelector('#templateRow');
    if (!tpl.children.length) {
      for (const t of TEMPLATES) {
        const card = h('button', { class: 'tpl-card', onclick: () => createDoc({ title: t.id === 'blank' ? undefined : t.name, html: typeof t.html === 'function' ? t.html() : t.html }) },
          h('div', { class: 'tpl-paper tw-paper ' + 'tpl-' + t.id }, t.id === 'blank' ? h('div', { class: 'tpl-plus', html: TW.icon('plus', 34) }) : h('div', { class: 'tpl-mini tw-doc', html: typeof t.html === 'function' ? t.html() : t.html })),
          h('span', null, t.name));
        tpl.append(card);
      }
      tpl.append(h('button', { class: 'tpl-card', onclick: () => TW.importer.pickAndImport({ intoCurrent: false }) },
        h('div', { class: 'tpl-paper import' }, h('div', { class: 'tpl-plus', html: TW.icon('upload', 30) }), h('small', null, '.docx · .html · .md · .txt · .twpp')),
        h('span', null, 'Importar arquivo')));
    }
    grid.innerHTML = '';
    const list = docs.filter((d) => !q || (d.title + ' ' + d.snippet).toLowerCase().includes(q.toLowerCase()));
    home.querySelector('#docCount').textContent = docs.length ? `${docs.length} documento${docs.length > 1 ? 's' : ''}` : '';
    if (!list.length) {
      grid.append(h('div', { class: 'empty' },
        h('div', { class: 'empty-art', html: TW.icon('file', 40) }),
        h('h3', null, q ? 'Nada encontrado' : 'Nenhum documento ainda'),
        h('p', { class: 'muted' }, q ? 'Tente outro termo de busca.' : 'Crie um documento em branco ou comece por um modelo acima. Tudo fica salvo neste navegador.'),
      ));
      return;
    }
    for (const d of list) {
      const card = h('div', { class: 'doc-card', tabindex: '0' },
        h('div', { class: 'doc-preview tw-paper' },
          h('div', { class: 'doc-snippet' }, d.snippet || ' '),
          d.thumb ? h('img', { class: 'doc-thumb', src: d.thumb, alt: '' }) : null,
        ),
        h('div', { class: 'doc-info' },
          h('div', { class: 'doc-icon', html: TW.icon('file', 16) }),
          h('div', { class: 'doc-meta' }, h('div', { class: 'doc-title' }, d.title), h('div', { class: 'doc-date' }, `Editado ${TW.formatRelative(d.updatedAt)}${d.layerCount ? ` · ${d.layerCount} imagem(ns)` : ''}`)),
          h('button', { class: 'icon-btn sm doc-more', title: 'Mais', html: TW.icon('more', 16) }),
        ),
      );
      card.addEventListener('click', (e) => {
        if (e.target.closest('.doc-more')) {
          const b = e.target.closest('.doc-more');
          ui.menu(b, [
            { label: 'Abrir', icon: 'file', action: () => openDoc(d.id) },
            { label: 'Renomear', icon: 'pencil', action: () => renameFromHome(d) },
            { label: 'Duplicar', icon: 'copy', action: async () => { const rec = await TW.db.getDoc(d.id); const c = newRecord({ title: rec.title + ' (cópia)', html: rec.html, layers: rec.layers, page: rec.page }); await TW.db.saveDoc(c, d.snippet, d.thumb); renderHome(); } },
            '-',
            { label: 'Excluir', icon: 'trash', danger: true, action: async () => { if (await ui.confirm('Excluir documento', `“${d.title}” será excluído deste navegador. Esta ação não pode ser desfeita.`, 'Excluir', true)) { await TW.db.deleteDoc(d.id); renderHome(); ui.toast('Documento excluído'); } } },
          ], { align: 'end' });
          return;
        }
        openDoc(d.id);
      });
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter') openDoc(d.id); });
      grid.append(card);
    }
  }

  async function renameFromHome(d) {
    const input = h('input', { class: 'input', value: d.title });
    const dl = ui.dialog({
      title: 'Renomear', width: 420, body: input,
      footer: (close) => [h('button', { class: 'btn ghost', onclick: close }, 'Cancelar'), h('button', { class: 'btn primary', onclick: go }, 'Salvar')],
    });
    async function go() {
      const rec = await TW.db.getDoc(d.id);
      rec.title = input.value.trim() || rec.title;
      await TW.db.saveDoc(rec, d.snippet, d.thumb);
      dl.close();
      renderHome();
    }
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    setTimeout(() => input.select(), 60);
  }

  /* ---------------- inicialização ---------------- */
  async function boot() {
    const style = document.createElement('style');
    style.id = 'tw-doc-css';
    style.textContent = TW.DOC_CSS;
    document.head.appendChild(style);
    applyTheme();

    document.querySelectorAll('[data-icon]').forEach((el) => { el.insertAdjacentHTML('afterbegin', TW.icon(el.dataset.icon, Number(el.dataset.size) || 18)); });

    TW.editor.init(document.getElementById('editor'));
    TW.pagination.init(
      document.getElementById('editor'),
      () => {
        if (!S.doc) return null;
        const g = TW.store.geom();
        return { ch: g.ch, pitch: g.pitch, zoom: S.zoom, minPages: Math.max(1, ...S.doc.layers.map((l) => l.page + 1)) };
      },
      (layout) => {
        S.blockPages = layout.blockPages;
        if (layout.pages !== S.pages) {
          S.pages = layout.pages;
          TW.canvas.renderGeometry();
          TW.bus.emit('pages');
        }
      },
    );
    TW.canvas.init();
    TW.panels.init(document.getElementById('layersPanel'), document.getElementById('outlinePanel'));
    TW.toolbar.init();

    // título
    const title = document.getElementById('docTitle');
    const fitTitle = () => { title.style.width = Math.min(520, Math.max(120, title.value.length * 9.2 + 24)) + 'px'; };
    title.addEventListener('input', () => { TW.store.setTitle(title.value); fitTitle(); document.title = title.value + ' — Typewriter++'; });
    title.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); TW.editor.focus(); } });
    title.addEventListener('blur', () => { if (!title.value.trim()) { title.value = 'Documento sem título'; TW.store.setTitle(title.value); } });
    TW.bus.on('title', fitTitle);

    document.getElementById('homeBtn').addEventListener('click', goHome);
    document.getElementById('exportBtn').addEventListener('click', () => TW.exporter.dialog());
    document.getElementById('layersBtn').addEventListener('click', () => ui.togglePanel('layers'));
    document.getElementById('paletteBtn').addEventListener('click', () => TW.toolbar.palette.open());
    document.querySelectorAll('[data-theme-toggle]').forEach((b) => b.addEventListener('click', () => {
      ui.menu(b, [
        { label: 'Claro', icon: 'sun', checked: themePref === 'light', action: () => TW.app.setTheme('light') },
        { label: 'Escuro', icon: 'moon', checked: themePref === 'dark', action: () => TW.app.setTheme('dark') },
        { label: 'Igual ao sistema', icon: 'monitor', checked: themePref === 'system', action: () => TW.app.setTheme('system') },
        '-',
        { label: 'Papel escuro no modo escuro', checked: paperPref === 'auto', action: () => TW.app.setPaper(paperPref === 'auto' ? 'light' : 'auto') },
      ], { align: 'end' });
    }));

    // home
    document.getElementById('homeSearch').addEventListener('input', TW.debounce(renderHome, 150));
    document.getElementById('homeImport').addEventListener('click', () => TW.importer.pickAndImport({ intoCurrent: false }));
    document.getElementById('homeFonts').addEventListener('click', () => ui.fontsDialog());
    document.getElementById('homeNew').addEventListener('click', () => createDoc({}));
    // arrastar arquivos para a tela inicial
    const home = document.getElementById('homeView');
    home.addEventListener('dragover', (e) => { e.preventDefault(); home.classList.add('drop'); });
    home.addEventListener('dragleave', (e) => { if (e.target === home) home.classList.remove('drop'); });
    home.addEventListener('drop', (e) => {
      e.preventDefault();
      home.classList.remove('drop');
      const files = Array.from(e.dataTransfer.files);
      const fonts = files.filter((f) => /\.(ttf|otf|woff2?)$/i.test(f.name));
      if (fonts.length) ui.importFontFiles(fonts);
      const others = files.filter((f) => !fonts.includes(f));
      if (others.length) TW.importer.importFiles(others, { intoCurrent: false });
    });

    TW.bus.on('change', () => { if (S.doc) { TW.toolbar.status.saved(false); saveSoon(); } });
    TW.bus.on('layers', () => TW.pagination.schedule());
    window.addEventListener('beforeunload', () => { if (S.doc && S.dirty) saveNow(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && S.doc && S.dirty) saveNow(); });

    await TW.fonts.load();
    TW.fonts.onChange(() => TW.pagination.schedule());

    const route = () => {
      const m = /^#\/doc\/([\w-]+)/.exec(location.hash);
      if (m) openDoc(m[1]); else goHome();
    };
    window.addEventListener('popstate', route);
    route();
    document.body.classList.add('ready');
  }

  TW.app = {
    isDark,
    themePref: () => themePref,
    paperPref: () => paperPref,
    setTheme(t) { themePref = t; localStorage.setItem('tw-theme', t); applyTheme(); },
    setPaper(p) { paperPref = p; localStorage.setItem('tw-paper', p); TW.bus.emit('theme'); },
    panel: (n) => panels[n],
    newDoc: () => createDoc({}),
    createDoc, openDoc, duplicateDoc, goHome, saveNow,
  };

  document.addEventListener('DOMContentLoaded', () => {
    boot().catch((e) => { console.error(e); ui.toast('Erro ao iniciar: ' + e.message, 'error'); });
  });
})(window.TW);
