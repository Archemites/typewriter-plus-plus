# Typewriter++

Editor de documentos no estilo Google Docs, feito só com HTML, CSS e JavaScript puro (sem React, sem build).

## Como abrir

- **Online:** https://archemites.github.io/typewriter-plus-plus/
- **Direto:** dê dois cliques em `index.html` (Chrome/Edge recomendados).
- **Com servidor local (recomendado):** na pasta do projeto, rode um servidor estático, por exemplo:

  ```powershell
  python -m http.server 5182
  ```

  e abra http://localhost:5182

Os documentos e as fontes ficam salvos no próprio navegador (IndexedDB). Para levar um documento para outro computador, exporte como **Projeto (.twpp)**.

## O que tem

- Páginas reais (A4, A5, A3, Carta, Ofício; retrato/paisagem; margens, inclusive ABNT), com o texto quebrando de página como no Google Docs.
- Modo escuro nativo (claro / escuro / sistema), com opção de papel escuro ou papel branco.
- **Imagens como camadas**: cada imagem fica numa camada própria, *à frente* ou *atrás* do texto, e nunca empurra nem deforma o texto. Mover, redimensionar (Shift = livre, Alt = do centro), girar (Shift = passos de 15°), opacidade, cantos arredondados, espelhar, travar, ocultar e reordenar no painel **Camadas**.
  - Imagem atrás do texto: clique onde não há letras, ou use Alt+clique.
- **Fontes**: importe arquivos TTF/OTF/WOFF/WOFF2 ou busque entre as 1.840 fontes do Google Fonts, com prévia de cada uma e filtro por categoria (menu **Fontes** ou direto no seletor de fonte da barra de ferramentas). As fontes ficam salvas, funcionam offline e vão embutidas nas exportações.
  - O catálogo fica em `js/gfonts-catalog.js`. Uma fonte lançada depois pode ser baixada pelo nome exato, no botão "Tentar baixar".
- Formatação completa: títulos, fontes, tamanhos, cores, realce, listas, checklist, tabelas, links, alinhamento, espaçamento, quebra de página e numeração de páginas.
- Localizar e substituir (Ctrl+F / Ctrl+H), paleta de comandos (Ctrl+Shift+P), sumário, contagem de palavras e zoom.

## Exportar (Ctrl+E)

| Formato | Observação |
|---|---|
| PDF | Idêntico à tela, com imagens e fontes |
| PDF vetorial | Pela impressão do navegador ("Salvar como PDF"); texto selecionável |
| Word (.docx) | Imagens flutuantes nas mesmas posições, atrás ou à frente do texto |
| PNG | Uma imagem por página (.zip se houver várias) |
| HTML | Arquivo único com imagens e fontes embutidas |
| Markdown / TXT | Só o texto (o Markdown leva as imagens embutidas) |
| Projeto (.twpp) | Backup completo para reabrir no app |

## Importar

.docx, .md, .html, .txt, .twpp e imagens, pelo botão **Importar** da tela inicial ou arrastando os arquivos para a janela. As imagens de um .docx viram camadas.

## Observações

- Baixar fontes do Google Fonts precisa de internet; depois de salvas, elas funcionam offline.
- Os atalhos usam Ctrl no Windows e ⌘ no Mac.
