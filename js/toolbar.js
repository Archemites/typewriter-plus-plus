/* Typewriter++ — barra de menus, barra de ferramentas, localizar/substituir, paleta de comandos e status */
window.TW = window.TW || {};

(function (TW) {
  'use strict';
  const h = TW.h;
  const S = TW.state;
  const ui = TW.ui;
  const E = () => TW.editor;
  const M = TW.MOD;

  const BLOCK_STYLES = [
    { tag: 'p', label: 'Texto normal', cls: 'bs-p', kbd: `${M}+Alt+0` },
    { tag: 'h1', label: 'Título 1', cls: 'bs-h1', kbd: `${M}+Alt+1` },
    { tag: 'h2', label: 'Título 2', cls: 'bs-h2', kbd: `${M}+Alt+2` },
    { tag: 'h3', label: 'Título 3', cls: 'bs-h3', kbd: `${M}+Alt+3` },
    { tag: 'h4', label: 'Título 4', cls: 'bs-h4', kbd: `${M}+Alt+4` },
    { tag: 'blockquote', label: 'Citação', cls: 'bs-q' },
    { tag: 'pre', label: 'Código', cls: 'bs-code' },
  ];
  const LINE_HEIGHTS = [['Simples', 1], ['1,15', 1.15], ['1,5', 1.5], ['Duplo', 2], ['2,5', 2.5], ['Triplo', 3]];

  /* ---------------- definições de menu (também alimentam a paleta) ---------------- */
  function menus() {
    const st = E().getState();
    const doc = S.doc || { page: TW.DEFAULT_PAGE, layers: [] };
    return [
      { label: 'Arquivo', items: [
        { label: 'Novo documento', icon: 'filePlus', action: () => TW.app.newDoc() },
        { label: 'Abrir / importar arquivo…', icon: 'folder', kbd: `${M}+O`, action: () => TW.importer.pickAndImport({ intoCurrent: false }) },
        { label: 'Inserir arquivo neste documento…', icon: 'upload', action: () => TW.importer.pickAndImport({ intoCurrent: true }) },
        { label: 'Fazer uma cópia', icon: 'copy', action: () => TW.app.duplicateDoc() },
        '-',
        { label: 'Exportar / baixar', icon: 'download', kbd: `${M}+E`, submenu: [
          { label: 'PDF (.pdf)', action: () => TW.exporter.run('pdf') },
          { label: 'PDF vetorial (texto selecionável)', action: () => TW.exporter.run('print') },
          { label: 'Word (.docx)', action: () => TW.exporter.run('docx') },
          { label: 'Imagens PNG (.png / .zip)', action: () => TW.exporter.run('png') },
          { label: 'Página web (.html)', action: () => TW.exporter.run('html') },
          { label: 'Markdown (.md)', action: () => TW.exporter.run('md') },
          { label: 'Texto simples (.txt)', action: () => TW.exporter.run('txt') },
          '-',
          { label: 'Projeto Typewriter++ (.twpp)', action: () => TW.exporter.run('twpp') },
          { label: 'Mais opções de exportação…', action: () => TW.exporter.dialog() },
        ] },
        { label: 'Imprimir', icon: 'printer', kbd: `${M}+P`, action: () => TW.exporter.run('print') },
        '-',
        { label: 'Configurar página…', icon: 'page', action: () => ui.pageSetupDialog() },
        { label: 'Renomear', icon: 'pencil', action: () => { const t = document.getElementById('docTitle'); t.focus(); t.select(); } },
        { label: 'Voltar para meus documentos', icon: 'home', action: () => TW.app.goHome() },
      ] },
      { label: 'Editar', items: [
        { label: 'Desfazer', icon: 'undo', kbd: `${M}+Z`, action: () => TW.store.undo() },
        { label: 'Refazer', icon: 'redo', kbd: `${M}+Y`, action: () => TW.store.redo() },
        '-',
        { label: 'Selecionar tudo', kbd: `${M}+A`, action: () => { E().focus(); document.execCommand('selectAll'); } },
        { label: 'Localizar', icon: 'search', kbd: `${M}+F`, action: () => find.open(false) },
        { label: 'Localizar e substituir', icon: 'replace', kbd: `${M}+H`, action: () => find.open(true) },
        '-',
        { label: 'Excluir imagem selecionada', icon: 'trash', disabled: !S.selectedId, action: () => TW.store.removeLayer(S.selectedId) },
      ] },
      { label: 'Ver', items: [
        { label: 'Tema', icon: TW.app.isDark() ? 'moon' : 'sun', submenu: () => [
          { label: 'Claro', checked: TW.app.themePref() === 'light', action: () => TW.app.setTheme('light') },
          { label: 'Escuro', checked: TW.app.themePref() === 'dark', action: () => TW.app.setTheme('dark') },
          { label: 'Igual ao sistema', checked: TW.app.themePref() === 'system', action: () => TW.app.setTheme('system') },
          '-',
          { label: 'Papel escuro no modo escuro', checked: TW.app.paperPref() === 'auto', action: () => TW.app.setPaper(TW.app.paperPref() === 'auto' ? 'light' : 'auto') },
        ] },
        { label: 'Painel de camadas', icon: 'layers', checked: TW.app.panel('layers'), action: () => ui.togglePanel('layers') },
        { label: 'Estrutura do documento', icon: 'outline', checked: TW.app.panel('outline'), action: () => ui.togglePanel('outline') },
        '-',
        { label: 'Zoom', icon: 'search', submenu: () => [
          ...[50, 75, 90, 100, 125, 150, 200].map((z) => ({ label: z + '%', checked: Math.round(S.zoom * 100) === z, action: () => TW.store.setZoom(z / 100) })),
          '-',
          { label: 'Ajustar à largura', action: () => fitWidth() },
        ] },
        { label: 'Modo foco (tela cheia)', icon: 'fit', kbd: 'F11', action: () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } },
      ] },
      { label: 'Inserir', items: [
        { label: 'Imagem (camada)…', icon: 'image', action: () => ui.insertImage() },
        { label: 'Tabela', icon: 'table', submenu: [1, 2, 3, 4, 5].map((r) => ({ label: `${r + 1} linhas × ${r === 1 ? 2 : 3} colunas`, action: () => E().insertTable(r + 1, r === 1 ? 2 : 3) })) },
        { label: 'Link…', icon: 'link', kbd: `${M}+K`, action: () => ui.linkDialog() },
        '-',
        { label: 'Linha horizontal', icon: 'hr', action: () => E().exec('insertHorizontalRule') },
        { label: 'Quebra de página', icon: 'pageBreak', kbd: `${M}+Enter`, action: () => E().insertPageBreak() },
        { label: 'Data de hoje', icon: 'calendar', action: () => E().insertText(new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })) },
        { label: 'Números de página', icon: 'hash', checked: doc.page.pageNumbers, action: () => TW.store.setPage({ pageNumbers: !doc.page.pageNumbers }) },
        { label: 'Caracteres especiais', icon: 'type', submenu: ['—', '–', '…', '•', '©', '®', '™', '§', '¶', '°', '±', '×', '÷', '≠', '≤', '≥', '→', '←', '✓', '★', '€', '£', '“ ”', '« »'].map((c) => ({ label: c, action: () => E().insertText(c.replace(' ', '')) })) },
      ] },
      { label: 'Formatar', items: [
        { label: 'Texto', icon: 'bold', submenu: [
          { label: 'Negrito', icon: 'bold', kbd: `${M}+B`, checked: st.bold, action: () => E().exec('bold') },
          { label: 'Itálico', icon: 'italic', kbd: `${M}+I`, checked: st.italic, action: () => E().exec('italic') },
          { label: 'Sublinhado', icon: 'underline', kbd: `${M}+U`, checked: st.underline, action: () => E().exec('underline') },
          { label: 'Tachado', icon: 'strike', kbd: `${M}+Shift+X`, checked: st.strikeThrough, action: () => E().exec('strikeThrough') },
          { label: 'Sobrescrito', icon: 'superscript', kbd: `${M}+.`, checked: st.superscript, action: () => E().exec('superscript') },
          { label: 'Subscrito', icon: 'subscript', kbd: `${M}+,`, checked: st.subscript, action: () => E().exec('subscript') },
          '-',
          { label: 'Aumentar fonte', icon: 'plus', kbd: `${M}+Shift+>`, action: () => E().stepFontSize(1) },
          { label: 'Diminuir fonte', icon: 'minus', kbd: `${M}+Shift+<`, action: () => E().stepFontSize(-1) },
        ] },
        { label: 'Estilos de parágrafo', icon: 'heading', submenu: BLOCK_STYLES.map((b) => ({ label: b.label, kbd: b.kbd, checked: st.block === b.tag, action: () => E().setBlock(b.tag) })) },
        { label: 'Alinhar e recuar', icon: 'alignLeft', submenu: [
          { label: 'Esquerda', icon: 'alignLeft', kbd: `${M}+Shift+L`, checked: st.align === 'left', action: () => E().exec('justifyLeft') },
          { label: 'Centro', icon: 'alignCenter', kbd: `${M}+Shift+E`, checked: st.align === 'center', action: () => E().exec('justifyCenter') },
          { label: 'Direita', icon: 'alignRight', kbd: `${M}+Shift+R`, checked: st.align === 'right', action: () => E().exec('justifyRight') },
          { label: 'Justificado', icon: 'alignJustify', kbd: `${M}+Shift+J`, checked: st.align === 'justify', action: () => E().exec('justifyFull') },
          '-',
          { label: 'Aumentar recuo', icon: 'indent', action: () => E().indent(1) },
          { label: 'Diminuir recuo', icon: 'outdent', action: () => E().indent(-1) },
        ] },
        { label: 'Espaçamento', icon: 'lineSpacing', submenu: () => lineSpacingItems(E().getState()) },
        { label: 'Listas', icon: 'bullets', submenu: [
          { label: 'Marcadores', icon: 'bullets', kbd: `${M}+Shift+8`, action: () => E().exec('insertUnorderedList') },
          { label: 'Numerada', icon: 'numbers', kbd: `${M}+Shift+7`, action: () => E().exec('insertOrderedList') },
          { label: 'Lista de tarefas', icon: 'checklist', kbd: `${M}+Shift+9`, action: () => E().toggleChecklist() },
        ] },
        { label: 'Tabela', icon: 'table', disabled: !st.inTable, submenu: tableItems },
        '-',
        { label: 'Limpar formatação', icon: 'eraser', kbd: `${M}+\\`, action: () => E().clearFormatting() },
      ] },
      { label: 'Fontes', items: [
        { label: 'Gerenciar fontes…', icon: 'type', action: () => ui.fontsDialog() },
        { label: 'Importar arquivo de fonte…', icon: 'upload', action: () => ui.importFontFiles() },
        { label: 'Adicionar do Google Fonts…', icon: 'google', action: () => ui.fontsDialog() },
      ] },
      { label: 'Ajuda', items: [
        { label: 'Atalhos de teclado', icon: 'keyboard', kbd: `${M}+/`, action: () => ui.shortcutsDialog() },
        { label: 'Pesquisar comandos', icon: 'command', kbd: `${M}+Shift+P`, action: () => palette.open() },
      ] },
    ];
  }

  function lineSpacingItems(st) {
    return [
      ...LINE_HEIGHTS.map(([l, v]) => ({ label: l, checked: Math.abs(st.lineHeight - v) < 0.06, action: () => E().setLineHeight(String(v)) })),
      '-',
      { label: 'Alternar espaço antes do parágrafo', action: () => E().toggleSpace('before') },
      { label: 'Alternar espaço depois do parágrafo', action: () => E().toggleSpace('after') },
    ];
  }

  function tableItems() {
    return [
      { label: 'Inserir linha acima', action: () => E().tableOp('rowAbove') },
      { label: 'Inserir linha abaixo', action: () => E().tableOp('rowBelow') },
      { label: 'Inserir coluna à esquerda', action: () => E().tableOp('colLeft') },
      { label: 'Inserir coluna à direita', action: () => E().tableOp('colRight') },
      '-',
      { label: 'Alternar linha de cabeçalho', action: () => E().tableOp('header') },
      '-',
      { label: 'Excluir linha', danger: true, action: () => E().tableOp('delRow') },
      { label: 'Excluir coluna', danger: true, action: () => E().tableOp('delCol') },
      { label: 'Excluir tabela', danger: true, icon: 'trash', action: () => E().tableOp('delTable') },
    ];
  }

  /* ---------------- barra de menus ---------------- */
  function buildMenubar(el) {
    el.innerHTML = '';
    const defs = menus();
    let active = false;
    defs.forEach((m, i) => {
      const b = h('button', { class: 'menubar-btn' }, m.label);
      const open = () => {
        const items = menus()[i].items;
        active = true;
        ui.menu(b, items, { onClose: () => setTimeout(() => { if (!document.querySelector('.menubar-btn.open')) active = false; }, 0) });
      };
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => (b.classList.contains('open') ? ui.closePopovers() : open()));
      b.addEventListener('pointerenter', () => { if (active && document.querySelector('.menubar-btn.open') && !b.classList.contains('open')) open(); });
      el.appendChild(b);
    });
  }

  /* ---------------- barra de ferramentas ---------------- */
  const refs = {};
  function btn(icon, title, onClick, opts = {}) {
    const b = h('button', { class: 'tb-btn' + (opts.cls ? ' ' + opts.cls : ''), title, 'aria-label': title, html: TW.icon(icon, 18) });
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', (e) => onClick(e, b));
    if (opts.ref) refs[opts.ref] = b;
    return b;
  }
  const sep = () => h('span', { class: 'tb-sep' });

  function dropBtn(labelEl, title, onClick, cls = '') {
    const b = h('button', { class: 'tb-drop ' + cls, title });
    b.append(labelEl, h('span', { class: 'chev', html: TW.icon('chevronDown', 14) }));
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => onClick(b));
    return b;
  }

  function buildToolbar(el) {
    el.innerHTML = '';
    // zoom
    refs.zoomLabel = h('span', { class: 'tb-drop-label' }, '100%');
    const zoom = dropBtn(refs.zoomLabel, 'Zoom', (b) => ui.menu(b, [
      ...[50, 75, 90, 100, 125, 150, 200].map((z) => ({ label: z + '%', checked: Math.round(S.zoom * 100) === z, action: () => TW.store.setZoom(z / 100) })),
      '-', { label: 'Ajustar à largura', icon: 'fit', action: fitWidth },
    ]), 'w-zoom');

    refs.blockLabel = h('span', { class: 'tb-drop-label' }, 'Texto normal');
    const block = dropBtn(refs.blockLabel, 'Estilo do parágrafo', (b) => {
      const st = E().getState();
      const box = h('div', { class: 'menu styles-menu' });
      let pop;
      BLOCK_STYLES.forEach((s) => {
        const it = h('button', { class: 'menu-item style-item ' + s.cls + (st.block === s.tag ? ' checked' : '') },
          h('span', { class: 'mi-icon', html: st.block === s.tag ? TW.icon('check', 16) : '' }), h('span', { class: 'mi-label' }, s.label), s.kbd ? h('span', { class: 'mi-kbd' }, s.kbd) : null);
        it.addEventListener('mousedown', (e) => e.preventDefault());
        it.addEventListener('click', () => { pop.close(); E().setBlock(s.tag); });
        box.append(it);
      });
      pop = ui.popover(b, box, { class: 'menu-pop' });
    }, 'w-block');

    refs.fontLabel = h('span', { class: 'tb-drop-label' }, 'Arial');
    const font = dropBtn(refs.fontLabel, 'Fonte', (b) => ui.fontPicker(b, E().getState().font, (f) => E().setFont(f)), 'w-font');

    // tamanho
    refs.size = h('input', { class: 'tb-size', value: '11', inputmode: 'decimal', title: 'Tamanho da fonte', 'aria-label': 'Tamanho da fonte' });
    refs.size.addEventListener('focus', () => { E().rememberRange(); refs.size.select(); });
    refs.size.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const v = parseFloat(refs.size.value.replace(',', '.')); if (v > 0) E().setFontSize(v); }
      if (e.key === 'Escape') { E().focus(); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); E().stepFontSize(e.key === 'ArrowUp' ? 1 : -1); }
    });
    refs.size.addEventListener('dblclick', () => {
      const pop = ui.menu(refs.size, E().SIZES.map((s) => ({ label: String(s), action: () => E().setFontSize(s) })));
      return pop;
    });
    const sizeGroup = h('div', { class: 'tb-size-group' },
      btn('minus', 'Diminuir fonte', () => E().stepFontSize(-1), { cls: 'sm' }),
      refs.size,
      btn('plus', 'Aumentar fonte', () => E().stepFontSize(1), { cls: 'sm' }),
    );

    const colorBtn = btn('textColor', 'Cor do texto', (e, b) => ui.colorPicker(b, { current: E().getState().color, noneLabel: 'Automático', onPick: (c) => E().exec('foreColor', c || 'inherit') }), { ref: 'color', cls: 'color-btn' });
    colorBtn.append(h('span', { class: 'color-bar' }));
    const hlBtn = btn('highlight', 'Cor de destaque', (e, b) => ui.colorPicker(b, { current: E().getState().bg, noneLabel: 'Nenhuma', onPick: (c) => E().exec('hiliteColor', c || 'transparent') }), { ref: 'hl', cls: 'color-btn' });
    hlBtn.append(h('span', { class: 'color-bar' }));

    refs.alignIcon = h('span', { html: TW.icon('alignLeft', 18) });
    const align = dropBtn(refs.alignIcon, 'Alinhamento', (b) => {
      const st = E().getState();
      ui.menu(b, [
        { label: 'Esquerda', icon: 'alignLeft', checked: st.align === 'left', kbd: `${M}+Shift+L`, action: () => E().exec('justifyLeft') },
        { label: 'Centro', icon: 'alignCenter', checked: st.align === 'center', kbd: `${M}+Shift+E`, action: () => E().exec('justifyCenter') },
        { label: 'Direita', icon: 'alignRight', checked: st.align === 'right', kbd: `${M}+Shift+R`, action: () => E().exec('justifyRight') },
        { label: 'Justificado', icon: 'alignJustify', checked: st.align === 'justify', kbd: `${M}+Shift+J`, action: () => E().exec('justifyFull') },
      ]);
    }, 'icon-drop');
    const spacing = dropBtn(h('span', { html: TW.icon('lineSpacing', 18) }), 'Espaçamento entre linhas e parágrafos', (b) => ui.menu(b, lineSpacingItems(E().getState())), 'icon-drop');

    refs.table = h('div', { class: 'tb-ctx' },
      dropBtn(h('span', { class: 'tb-drop-label', html: TW.icon('table', 16) + 'Tabela' }), 'Opções da tabela', (b) => ui.menu(b, tableItems()), 'ctx'),
    );

    el.append(
      h('div', { class: 'tb-group' },
        btn('undo', `Desfazer (${M}+Z)`, () => TW.store.undo()),
        btn('redo', `Refazer (${M}+Y)`, () => TW.store.redo()),
        btn('printer', `Imprimir / PDF vetorial (${M}+P)`, () => TW.exporter.run('print')),
        zoom,
      ),
      sep(),
      h('div', { class: 'tb-group' }, block),
      sep(),
      h('div', { class: 'tb-group' }, font),
      sep(),
      sizeGroup,
      sep(),
      h('div', { class: 'tb-group' },
        btn('bold', `Negrito (${M}+B)`, () => E().exec('bold'), { ref: 'bold' }),
        btn('italic', `Itálico (${M}+I)`, () => E().exec('italic'), { ref: 'italic' }),
        btn('underline', `Sublinhado (${M}+U)`, () => E().exec('underline'), { ref: 'underline' }),
        btn('strike', `Tachado (${M}+Shift+X)`, () => E().exec('strikeThrough'), { ref: 'strikeThrough' }),
        colorBtn, hlBtn,
      ),
      sep(),
      h('div', { class: 'tb-group' },
        btn('link', `Link (${M}+K)`, () => ui.linkDialog(), { ref: 'link' }),
        btn('image', 'Inserir imagem como camada', () => ui.insertImage(), { cls: 'accent' }),
        btn('table', 'Inserir tabela', (e, b) => ui.tablePicker(b)),
      ),
      sep(),
      h('div', { class: 'tb-group' },
        align, spacing,
        btn('checklist', `Lista de tarefas (${M}+Shift+9)`, () => E().toggleChecklist(), { ref: 'check' }),
        btn('bullets', `Marcadores (${M}+Shift+8)`, () => E().exec('insertUnorderedList'), { ref: 'ul' }),
        btn('numbers', `Lista numerada (${M}+Shift+7)`, () => E().exec('insertOrderedList'), { ref: 'ol' }),
        btn('outdent', 'Diminuir recuo', () => E().indent(-1)),
        btn('indent', 'Aumentar recuo', () => E().indent(1)),
        btn('eraser', `Limpar formatação (${M}+\\)`, () => E().clearFormatting()),
      ),
      refs.table,
    );
    updateToolbar(E().getState());
  }

  function updateToolbar(st) {
    if (!refs.size || !st) return;
    for (const k of ['bold', 'italic', 'underline', 'strikeThrough']) refs[k] && refs[k].classList.toggle('on', !!st[k]);
    refs.ul.classList.toggle('on', st.list === 'ul');
    refs.ol.classList.toggle('on', st.list === 'ol');
    refs.check.classList.toggle('on', st.list === 'check');
    refs.link.classList.toggle('on', !!st.link);
    if (document.activeElement !== refs.size) refs.size.value = String(st.size).replace('.', ',');
    refs.fontLabel.textContent = st.font;
    refs.fontLabel.style.fontFamily = TW.fonts.stackFor(st.font);
    const bs = BLOCK_STYLES.find((b) => b.tag === st.block);
    refs.blockLabel.textContent = bs ? bs.label : 'Texto normal';
    refs.alignIcon.innerHTML = TW.icon({ left: 'alignLeft', center: 'alignCenter', right: 'alignRight', justify: 'alignJustify' }[st.align] || 'alignLeft', 18);
    refs.color.querySelector('.color-bar').style.background = st.color || 'currentColor';
    refs.hl.querySelector('.color-bar').style.background = st.bg || 'transparent';
    refs.table.classList.toggle('show', !!st.inTable);
  }

  function fitWidth() {
    const c = document.getElementById('canvas');
    const g = TW.store.geom();
    TW.store.setZoom((c.clientWidth - 64) / g.w);
  }

  /* ---------------- localizar e substituir ---------------- */
  const find = {
    el: null, matches: [], index: 0,
    open(replace) {
      const el = this.el;
      el.classList.add('show');
      el.classList.toggle('with-replace', !!replace);
      const q = el.querySelector('.find-q');
      const s = getSelection().toString();
      if (s && s.length < 80 && !s.includes('\n')) q.value = s;
      q.focus();
      q.select();
      this.search();
    },
    close() {
      this.el.classList.remove('show');
      this.clear();
      E().focus();
    },
    clear() {
      if (window.CSS && CSS.highlights) { CSS.highlights.delete('tw-find'); CSS.highlights.delete('tw-find-current'); }
    },
    search(keepIndex) {
      const el = this.el;
      if (!el.classList.contains('show')) return;
      const q = el.querySelector('.find-q').value;
      const cs = el.querySelector('.find-case').classList.contains('on');
      this.matches = [];
      if (q) {
        const texts = [];
        const w = document.createTreeWalker(E().root, NodeFilter.SHOW_TEXT);
        let n, str = '', lastBlock = null;
        while ((n = w.nextNode())) {
          const b = n.parentElement.closest('p,h1,h2,h3,h4,li,pre,blockquote,td,th,div');
          if (lastBlock && b !== lastBlock) str += '\n';
          lastBlock = b;
          texts.push({ n, start: str.length });
          str += n.data;
        }
        const hay = cs ? str : str.toLowerCase();
        const needle = cs ? q : q.toLowerCase();
        const locate = (i) => {
          let lo = 0, hi = texts.length - 1;
          while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (texts[mid].start <= i) lo = mid; else hi = mid - 1; }
          const t = texts[lo];
          return [t.n, i - t.start];
        };
        let i = hay.indexOf(needle);
        while (i >= 0 && this.matches.length < 5000) {
          const r = document.createRange();
          const [sn, so] = locate(i);
          const [en, eo] = locate(i + needle.length - 1);
          r.setStart(sn, so);
          r.setEnd(en, eo + 1);
          this.matches.push(r);
          i = hay.indexOf(needle, i + needle.length);
        }
      }
      if (!keepIndex) this.index = 0;
      this.index = Math.min(this.index, Math.max(0, this.matches.length - 1));
      this.paint();
    },
    paint(scroll) {
      const count = this.el.querySelector('.find-count');
      count.textContent = this.matches.length ? `${this.index + 1} de ${this.matches.length}` : this.el.querySelector('.find-q').value ? 'Nenhum' : '';
      if (window.CSS && CSS.highlights && window.Highlight) {
        CSS.highlights.set('tw-find', new Highlight(...this.matches));
        if (this.matches[this.index]) CSS.highlights.set('tw-find-current', new Highlight(this.matches[this.index]));
        else CSS.highlights.delete('tw-find-current');
      }
      const m = this.matches[this.index];
      if (m && scroll) {
        const c = document.getElementById('canvas');
        const r = m.getBoundingClientRect(), cr = c.getBoundingClientRect();
        if (r.top < cr.top + 60 || r.bottom > cr.bottom - 40) c.scrollTo({ top: c.scrollTop + r.top - cr.top - cr.height / 3, behavior: 'smooth' });
      }
    },
    step(d) {
      if (!this.matches.length) return;
      this.index = (this.index + d + this.matches.length) % this.matches.length;
      this.paint(true);
    },
    replace(all) {
      const rep = this.el.querySelector('.find-r').value;
      if (!this.matches.length) return;
      TW.pagination.strip();
      this.search(true);
      const list = all ? [...this.matches].reverse() : [this.matches[this.index]];
      E().root.focus({ preventScroll: true });
      for (const r of list) {
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(r);
        if (rep) document.execCommand('insertText', false, rep);
        else document.execCommand('delete');
      }
      E().history.record();
      E().afterChange();
      ui.toast(all ? `${list.length} substituição(ões)` : 'Substituído', 'success');
      this.search(true);
      this.paint(true);
      this.el.querySelector(all ? '.find-q' : '.find-r').focus();
    },
    init(el) {
      this.el = el;
      el.innerHTML = '';
      const q = h('input', { class: 'find-q', placeholder: 'Localizar no documento' });
      const r = h('input', { class: 'find-r', placeholder: 'Substituir por' });
      const caseBtn = h('button', { class: 'icon-btn sm find-case', title: 'Diferenciar maiúsculas', html: '<b style="font-size:12px">Aa</b>' });
      caseBtn.addEventListener('click', () => { caseBtn.classList.toggle('on'); this.search(); });
      el.append(
        h('div', { class: 'find-row' },
          h('span', { class: 'find-ico', html: TW.icon('search', 16) }), q, h('span', { class: 'find-count' }), caseBtn,
          h('button', { class: 'icon-btn sm', title: 'Anterior (Shift+Enter)', onclick: () => this.step(-1), html: TW.icon('arrowUp', 15) }),
          h('button', { class: 'icon-btn sm', title: 'Próximo (Enter)', onclick: () => this.step(1), html: TW.icon('arrowDown', 15) }),
          h('button', { class: 'icon-btn sm', title: 'Substituir', onclick: () => { el.classList.toggle('with-replace'); r.focus(); }, html: TW.icon('replace', 15) }),
          h('button', { class: 'icon-btn sm', title: 'Fechar (Esc)', onclick: () => this.close(), html: TW.icon('x', 15) }),
        ),
        h('div', { class: 'find-row replace-row' }, r,
          h('button', { class: 'btn ghost sm', onclick: () => this.replace(false) }, 'Substituir'),
          h('button', { class: 'btn primary sm', onclick: () => this.replace(true) }, 'Substituir tudo'),
        ),
      );
      q.addEventListener('input', () => { this.search(); this.paint(true); });
      for (const inp of [q, r]) inp.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); this.close(); }
        if (e.key === 'Enter' && inp === q) { e.preventDefault(); this.step(e.shiftKey ? -1 : 1); }
        if (e.key === 'Enter' && inp === r) { e.preventDefault(); this.replace(e.ctrlKey || e.metaKey); }
      });
      const re = TW.debounce(() => this.search(true), 250);
      TW.bus.on('content', () => { if (el.classList.contains('show')) re(); });
    },
  };

  /* ---------------- paleta de comandos ---------------- */
  const palette = {
    open() {
      const flat = [];
      const walk = (items, path) => {
        for (const it of items) {
          if (!it || it === '-' || it.header || it.disabled) continue;
          const sub = typeof it.submenu === 'function' ? it.submenu() : it.submenu;
          if (sub) walk(sub, [...path, it.label]);
          else if (it.action) flat.push({ ...it, path: path.join(' › ') });
        }
      };
      for (const m of menus()) walk(m.items, [m.label]);
      const input = h('input', { class: 'pal-input', placeholder: 'Pesquisar comandos… (ex.: “pdf”, “título”, “camada”)' });
      const list = h('div', { class: 'pal-list' });
      let sel = 0, shown = [];
      const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const render = () => {
        const q = norm(input.value.trim());
        shown = flat.filter((f) => !q || q.split(/\s+/).every((w) => norm(f.label + ' ' + f.path).includes(w))).slice(0, 60);
        sel = Math.min(sel, Math.max(0, shown.length - 1));
        list.innerHTML = '';
        shown.forEach((f, i) => {
          const it = h('button', { class: 'pal-item' + (i === sel ? ' on' : '') },
            h('span', { class: 'mi-icon', html: f.icon ? TW.icon(f.icon, 16) : '' }),
            h('span', { class: 'pal-label' }, f.label, h('small', null, f.path)),
            f.kbd ? h('span', { class: 'mi-kbd' }, f.kbd) : null);
          it.addEventListener('click', () => run(f));
          it.addEventListener('pointermove', () => { if (sel !== i) { sel = i; render(); } });
          list.append(it);
        });
        if (!shown.length) list.append(h('div', { class: 'fp-empty' }, 'Nenhum comando encontrado'));
      };
      const d = ui.dialog({ title: 'Comandos', body: h('div', { class: 'palette' }, input, list), width: 600, cls: 'palette-modal' });
      const run = (f) => { d.close(); setTimeout(() => f.action(), 10); };
      input.addEventListener('input', () => { sel = 0; render(); });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); render(); list.children[sel] && list.children[sel].scrollIntoView({ block: 'nearest' }); }
        if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); list.children[sel] && list.children[sel].scrollIntoView({ block: 'nearest' }); }
        if (e.key === 'Enter' && shown[sel]) { e.preventDefault(); run(shown[sel]); }
      });
      render();
      setTimeout(() => input.focus(), 50);
    },
  };

  /* ---------------- barra de status ---------------- */
  const status = {
    el: null,
    init(el) {
      this.el = el;
      el.innerHTML = '';
      this.words = h('button', { class: 'st-item', title: 'Contagem de palavras' });
      this.page = h('span', { class: 'st-item' });
      this.layers = h('button', { class: 'st-item', title: 'Abrir painel de camadas', onclick: () => ui.togglePanel('layers', true) });
      this.save = h('span', { class: 'st-item save' });
      this.zoomLabel = h('button', { class: 'st-zoom-label', title: 'Ajustar à largura', onclick: fitWidth });
      this.zoomRange = h('input', { type: 'range', min: 25, max: 300, step: 5, class: 'st-zoom-range', title: 'Zoom' });
      this.zoomRange.addEventListener('input', () => TW.store.setZoom(Number(this.zoomRange.value) / 100));
      this.words.addEventListener('click', () => {
        const t = E().getText();
        const words = (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
        ui.dialog({
          title: 'Contagem de palavras', width: 380,
          body: h('div', { class: 'wc' },
            ...[['Páginas', S.pages], ['Palavras', words], ['Caracteres', t.replace(/\n/g, '').length], ['Caracteres sem espaços', t.replace(/\s/g, '').length], ['Parágrafos', t.split(/\n+/).filter((x) => x.trim()).length], ['Imagens (camadas)', S.doc.layers.length], ['Tempo de leitura', Math.max(1, Math.round(words / 220)) + ' min']]
              .map(([a, b]) => h('div', { class: 'wc-row' }, h('span', null, a), h('strong', null, String(b))))),
        });
      });
      el.append(
        h('div', { class: 'st-left' }, this.save, this.page, this.words, this.layers),
        h('div', { class: 'st-right' },
          h('button', { class: 'icon-btn sm', title: 'Diminuir zoom', onclick: () => TW.store.setZoom(S.zoom - 0.1), html: TW.icon('minus', 14) }),
          this.zoomRange,
          h('button', { class: 'icon-btn sm', title: 'Aumentar zoom', onclick: () => TW.store.setZoom(S.zoom + 0.1), html: TW.icon('plus', 14) }),
          this.zoomLabel,
        ),
      );
      const counts = TW.debounce(() => this.counts(), 300);
      TW.bus.on('content', counts);
      TW.bus.on('layers', counts);
      TW.bus.on('pages', () => this.pageInfo());
      TW.bus.on('zoom', () => this.zoom());
      document.getElementById('canvas').addEventListener('scroll', TW.debounce(() => this.pageInfo(), 60));
      this.counts();
      this.zoom();
      this.pageInfo();
      this.saved(true);
    },
    counts() {
      if (!S.doc) return;
      const t = E().root.innerText || '';
      const words = (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
      this.words.textContent = `${words.toLocaleString('pt-BR')} palavra${words === 1 ? '' : 's'}`;
      const n = S.doc.layers.length;
      this.layers.innerHTML = TW.icon('layers', 14) + `${n} imagem${n === 1 ? '' : 'ns'}`;
    },
    pageInfo() {
      if (!S.doc) return;
      this.page.textContent = `Página ${TW.canvas.visiblePage() + 1} de ${S.pages}`;
    },
    zoom() {
      this.zoomLabel.textContent = Math.round(S.zoom * 100) + '%';
      this.zoomRange.value = String(Math.round(S.zoom * 100));
      if (refs.zoomLabel) refs.zoomLabel.textContent = Math.round(S.zoom * 100) + '%';
    },
    saved(ok) {
      this.save.innerHTML = ok ? TW.icon('cloudCheck', 15) + 'Salvo no navegador' : TW.icon('cloud', 15) + 'Salvando…';
      this.save.classList.toggle('pending', !ok);
    },
  };

  /* ---------------- atalhos globais ---------------- */
  function globalKeys(e) {
    if (!S.doc || document.getElementById('editorView').hidden) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (document.querySelector('.modal-back')) return;
    if (mod && k === 'p') { e.preventDefault(); TW.exporter.run('print'); }
    else if (mod && k === 'e' && !e.shiftKey) { e.preventDefault(); TW.exporter.dialog(); }
    else if (mod && k === 's') { e.preventDefault(); TW.app.saveNow(true); }
    else if (mod && k === 'f') { e.preventDefault(); find.open(false); }
    else if (mod && k === 'h') { e.preventDefault(); find.open(true); }
    else if (mod && k === 'k') { e.preventDefault(); ui.linkDialog(); }
    else if (mod && k === 'o') { e.preventDefault(); TW.importer.pickAndImport({ intoCurrent: false }); }
    else if ((mod && e.shiftKey && k === 'p') || (e.altKey && e.key === '/')) { e.preventDefault(); palette.open(); }
    else if (mod && e.key === '/') { e.preventDefault(); ui.shortcutsDialog(); }
    else if (mod && !e.altKey && (k === 'z' || k === 'y') && !(e.target.isContentEditable || /INPUT|TEXTAREA/.test(e.target.tagName))) {
      e.preventDefault();
      (k === 'y' || e.shiftKey) ? TW.store.redo() : TW.store.undo();
    } else if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); TW.store.setZoom(S.zoom + 0.1); }
    else if (mod && e.key === '-') { e.preventDefault(); TW.store.setZoom(S.zoom - 0.1); }
    else if (mod && e.key === '0') { e.preventDefault(); TW.store.setZoom(1); }
  }

  TW.toolbar = {
    init() {
      buildMenubar(document.getElementById('menubar'));
      buildToolbar(document.getElementById('toolbar'));
      find.init(document.getElementById('findBar'));
      status.init(document.getElementById('statusbar'));
      TW.bus.on('state', (st) => updateToolbar(st || E().getState()));
      TW.bus.on('zoom', () => status.zoom());
      document.addEventListener('keydown', globalKeys);
    },
    status, find, palette, fitWidth, menus,
  };
})(window.TW);
