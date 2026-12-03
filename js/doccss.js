/* Typewriter++ — estilos do conteúdo do documento.
   Ficam em JS para serem injetados tanto no app quanto nas exportações (PDF/HTML/PNG/impressão).
   Regra importante: blocos não usam margin vertical (só padding) — a paginação depende disso. */
window.TW = window.TW || {};

TW.DOC_CSS = `
.tw-paper{
  --doc-text:#1f1f22; --doc-muted:#62656d; --doc-border:#cfd3db; --doc-code:#f2f3f6; --doc-link:#2457d6;
  --doc-quote:#c7cbd4; --doc-th:#f3f4f7; --doc-accent:#6d5efc; --paper-bg:#ffffff;
}
.tw-paper.paper-dark{
  --doc-text:#e7e7ea; --doc-muted:#a3a6ae; --doc-border:#3b3d45; --doc-code:#26272d; --doc-link:#8ab4ff;
  --doc-quote:#4a4d57; --doc-th:#26272d; --paper-bg:#1d1e23;
}
.tw-doc{
  font-family: Arial, Helvetica, sans-serif; font-size: 11pt; line-height: 1.5; color: var(--doc-text);
  outline: none; overflow-wrap: break-word; word-break: normal; text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased; caret-color: var(--doc-accent); tab-size: 4;
  font-kerning: normal; font-variant-ligatures: common-ligatures;
}
.tw-doc *{ margin-top:0 !important; margin-bottom:0 !important; }
.tw-doc p, .tw-doc div:not([class]){ padding: 0 0 6pt; min-height: 1em; }
.tw-doc h1{ font-size: 22pt; line-height: 1.25; font-weight: 700; padding: 14pt 0 6pt; letter-spacing: -.01em; }
.tw-doc h2{ font-size: 17pt; line-height: 1.3; font-weight: 700; padding: 12pt 0 5pt; }
.tw-doc h3{ font-size: 14pt; line-height: 1.35; font-weight: 700; padding: 10pt 0 4pt; }
.tw-doc h4{ font-size: 12pt; line-height: 1.4; font-weight: 700; padding: 8pt 0 4pt; color: var(--doc-muted); }
.tw-doc > :first-child{ padding-top: 0; }
.tw-doc ul, .tw-doc ol{ padding: 0 0 6pt 26pt; }
.tw-doc li{ padding: 0 0 2pt; }
.tw-doc li > ul, .tw-doc li > ol{ padding-bottom: 0; padding-top: 2pt; }
.tw-doc li > p{ padding-bottom: 0; }
.tw-doc ul{ list-style: disc; } .tw-doc ul ul{ list-style: circle; } .tw-doc ul ul ul{ list-style: square; }
.tw-doc ol{ list-style: decimal; } .tw-doc ol ol{ list-style: lower-alpha; } .tw-doc ol ol ol{ list-style: lower-roman; }
.tw-doc ul.tw-checklist{ list-style: none; padding-left: 22pt; }
.tw-doc ul.tw-checklist > li{ position: relative; }
.tw-doc ul.tw-checklist > li::before{
  content: ''; position: absolute; left: -20pt; top: .28em; width: 11pt; height: 11pt; box-sizing: border-box;
  border: 1.5px solid var(--doc-muted); border-radius: 3.5px; cursor: pointer;
}
.tw-doc ul.tw-checklist > li[data-checked="true"]::before{
  background: var(--doc-accent) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E") center/80% no-repeat;
  border-color: var(--doc-accent);
}
.tw-doc ul.tw-checklist > li[data-checked="true"]{ color: var(--doc-muted); text-decoration: line-through; }
.tw-doc blockquote{ border-left: 3px solid var(--doc-quote); padding: 0 0 0 12pt; color: var(--doc-muted); }
.tw-doc pre{
  font-family: "JetBrains Mono", Consolas, "Cascadia Mono", "Courier New", monospace; font-size: 9.5pt; line-height: 1.55;
  background: var(--doc-code); padding: 8pt 10pt; border-radius: 5px; white-space: pre-wrap;
}
.tw-doc pre + *{ padding-top: 6pt; }
.tw-doc code{ font-family: "JetBrains Mono", Consolas, monospace; font-size: .92em; background: var(--doc-code); padding: 1px 4px; border-radius: 4px; }
.tw-doc pre code{ background: none; padding: 0; }
.tw-doc a{ color: var(--doc-link); text-decoration: underline; text-underline-offset: 2px; }
.tw-doc hr{ border: 0; height: 18px; margin: 0; background: linear-gradient(var(--doc-border), var(--doc-border)) center / 100% 1px no-repeat; }
.tw-doc .tw-table{ padding: 2pt 0 8pt; }
.tw-doc table{ border-collapse: collapse; width: 100%; table-layout: fixed; }
.tw-doc td, .tw-doc th{ border: 1px solid var(--doc-border); padding: 4pt 6pt; vertical-align: top; text-align: left; overflow-wrap: anywhere; }
.tw-doc th{ background: var(--doc-th); font-weight: 700; }
.tw-doc td > p, .tw-doc th > p{ padding-bottom: 0; }
.tw-doc sub, .tw-doc sup{ font-size: .7em; line-height: 0; }
.tw-doc .tw-page-break{ height: 0; padding: 0; min-height: 0; overflow: visible; position: relative; user-select: none; }
.tw-doc .tw-spacer{ display: block; padding: 0; min-height: 0; pointer-events: none; user-select: none; }
.tw-doc img{ max-width: 100%; }
.tw-page-num{ position: absolute; left: 0; right: 0; text-align: center; font: 9pt Arial, sans-serif; color: var(--doc-muted); }
`;
