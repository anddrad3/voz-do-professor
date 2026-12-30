# Interface e navegação

## Portal 6.7

Veja [rotas](PORTAL6.md) e [validação](../NOTA-10.md). Menu lateral no desktop e inferior no celular, com rótulos visíveis sob os hologramas e nomes abreviados quando o espaço é curto. Controle de conta por foco, mouse e toque. Leitura em lista no mobile. CSS final em finish.css. Testar a lateral do radar, o teclado, o último botão após a barra de conversa e o menu com zoom antes de publicar. As notas abaixo preservam a evolução das versões anteriores.

## 4.3.0 — interações e navegação

- Radar: substitui o limite de altura da 4.2.3. Popup sem `maxHeight`, contatos com menos recuos, altura mínima do mapa via `--school-popup-space` medida por ResizeObserver/rAF. Fecha/desmonta removendo observers, frame e variável. Zoom de roda ativado, passo suave; não há rolagem dentro da ficha nem recorte do contato.
- Logo público (`data-action=home`) reinicia catálogo/página/filtro de conteúdo e vai a Direitos e Notícias, inclusive clicado na mesma rota. Preserva favoritos, tema e localização pessoal. Paginação usa âncoras de resultados com margem para o cabeçalho e scroll instantâneo; Radar e fila da gestão também.
- Liquid: `visual-effects/liquid-surface.js` refração e 12 rastros fundidos por WebGL, uma superfície ativa, resolução até 1200px/DPR1.5. Sem captura/envio de ponteiro. `liquid-reveal.js` descarta ao rolar, trocar rota, ocultar aba, Esc ou reduced-motion; restaura a imagem em até1.4s sem movimento. Perda de contexto/falha preserva imagem original. Botão Revelar dados permanece funcional por teclado/mobile. Referência visual observada: https://landonorris.com/; implementação e shaders próprios, sem copiar assets.
- Instagram: guia INSTAGRAM.md para post individual, abas e central simulada. QA deve cobrir desktop/390/320, temas, telefone, nomes longos, reinício pela logo, paginação, aba/foco/voltar e limpeza do canvas.

4.2.3: `modules/school-map-popup.js` renderiza a ficha escapada do Radar, com SVGs locais e contatos sem SDK adicional. `school-map.css` personaliza wrapper, ponta, fechar, conteúdo e navegação Leaflet usando os tokens do tema; acompanha a troca de tema com a ficha aberta. `popupSize()` e ResizeObserver limitam largura/altura ao mapa, com rolagem vertical para contatos longos. QA: temas claro/escuro, 320/390px, desktop, fechar, telefone/e-mail e seleção de escola.

4.2.2: `index.html` mantém o Instagram oficial no cabeçalho fixo (`.header-instagram` em `redesign.css`) e no rodapé. Símbolo + texto no desktop; símbolo com alvo de 44px no mobile, nome acessível e nova aba com noopener/noreferrer. Header flexível em 320px para acomodar logo, Instagram, busca, tema e Minha Sala sem overflow. Sem SDK social, embed ou nova chamada de IA. QA: 320/390/desktop, claro/escuro, destino oficial e navegação por teclado.

- `src/app.js`: hash router, render, eventos delegados e módulos lazy. `src/api.js`: estado/cache/favoritos, API.
- `src/ui.js`: escape h(), ícones Lucide/FontAwesome, cards e diálogos. Valores externos devem sempre ser escapados, URLs verificadas.
- `src/styles.css` + `redesign.css`: tokens/grades/cards/transições e overrides. Antes de alterar medidas, confira ambos.
- `modules/navigation.js`: pílulas e setas; `mobile-navigation.js` + `shared/navigation-order.js`: navbar mobile expansível/reordenável; sem overlay.
- `modules/motion.js`: transições e prefers-reduced-motion. `performance.js`: carregamento/performance.
- `modules/catalog.js`: notícias/direitos/detalhe; `assistant.js`: perguntas objetivas; `schools.js`: Radar; `voice.js`: relatos/PDF; `profile.js`: minha sala, favoritos/chats locais; `location.js`: localização local.
- `theme.js` + `public/theme-init.js`: sistema como padrão, com preferências manuais independentes para portal (`voz-theme`) e gestão (`voz-admin-theme`), inclusive antes do primeiro paint.
- `modules/admin.js`: tabs/forms/admin; `admin-idle.js`: inatividade; `photo-editor.js`, `personalization.js`: foto/corte/perfil.
- `instagram-phone.css` é importado pelo painel, não pelo público. Ver guia Instagram para estados/interações.

QA mínimo: mobile320/390 e desktop; claro/escuro; navegação por teclado; abrir/voltar feed do telefone, scroll interno, More/navbar; sem overflow horizontal. Controles ilustrativos não devem prometer ação real.

Em 4.0.0, modules/visual-effects contém genie.js (saída/entrada cancelável), agentic-build.js (IntersectionObserver, máximo 3 cursores desktop/2 mobile, sem interceptar eventos), liquid-reveal.js (máscara no hover e toggle acessível) e effects.css. motion.js integra todos ao ciclo público/admin. Movimento reduzido é respeitado inclusive quando muda durante a sessão. Efeitos não fazem chamadas de IA, não coletam movimento do ponteiro e não ocultam conteúdo permanentemente. recordImage em ui.js compartilha metadados escapados; privateMedia usa api/admin/media, protegido por sessão e vínculo do arquivo no banco.

O efeito simplificado de cursores foi substituído pelo motor CursorSwarm; leia CURSOR-SWARM.md. A gestão usa voz-admin-theme (manual claro/escuro, sistema como padrão) e tem botão de tema no cabeçalho. O renderer HTML de leitura entrega conteúdo público antes do módulo JS.

## Correção 4.0.1 — grade e latência

`modules/masonry.js` usa offsetHeight, nunca getBoundingClientRect para calcular altura: Genie/hover transformam o retângulo visual e causavam spans pequenos. Lê todas as medidas antes de escrever; usa row-gap real; no mobile coluna única não tem spans nem linhas fixas. ResizeObserver acompanha cards e largura da grade.

`modules/public-cache.js` guarda somente GETs públicos em memória (máximo40 entradas, configuração15s, catálogo/detalhe/histórico60s, métricas10s). Deduplica chamadas simultâneas e remove falhas. `server/app.js` inclui configuração pública e catálogo já renderizado num JSON inerte, com < escapado; api.js consome/remove esse nó. Nenhuma credencial ou rascunho é incluído. Configuração revalida em segundo plano; endpoints continuam impondo permissões no servidor. Não prometer primeira visita instantânea independentemente da conexão.

Sem cloak na entrada. leaveContent apenas cancela efeitos; navegação não espera saída. Entrada rápida140ms; agentes automáticos trabalham com conceal:false e poucos alvos. Replay mantém a construção completa. QA: 24cards, mobile390 e desktop1280, zero interseções entre retângulos dos cards, grade/lista/retorno e imagens tardias. Testes: navigation-performance.test.js. Medida local performance `voz-route` registra a última renderização sem telemetria.

Histórico (substituído em4.1.0): 4.0.1 ativava desmontagem fora do viewport e reconstrução ao retornar nos dois sentidos. Um observador de saída com margem120px evita ocultar conteúdo que ainda está sendo lido; a altura nunca muda. Inclui resultados do Radar; aria-live de status e contadores continuam fora dos efeitos.

## Ajuste 4.0.2 — ritmo visual

A entrada Genie volta aos 480ms normais; Cursor Swarm aguarda apenas o término visual para medir posições estáveis. Construção automática e replay usam os mesmos alvos completos e velocidade padrão1, preservando preferências locais. leaveContent continua sem aguardar saída; cache, bootstrap público e correção da grade permanecem. Não confundir duração decorativa com latência de rede.

4.1.0: dados atrás das fotos usam tipografia compacta, quebra de identificador, imagem com altura mínima240px e overflow:hidden. Verificar clientWidth/scrollWidth e clientHeight/scrollHeight em320/390px; sem barras e sem conteúdo cortado. Rolagem contínua e tarefas fora da tela: CURSOR-SWARM.md.

Radar 4.2.0: school-map.js/css importa Leaflet apenas na aba; sugestões locais em municipios.json. Pontos reais de escolas via /schools/map, recorte do viewport (até4.000), Canvas, debounce180ms e descarte de respostas antigas. Pontos no mesmo endereço compartilham ficha navegável; /schools/item/:id carrega contatos sob demanda. Onde fica? usa camada de seleção persistente e scroll-margin; unload remove listeners/timers/ResizeObserver. Usar minha localização continua resolvendo cidade no aparelho e aproxima o mapa pela seleção. Sem Nominatim ou geocodificação online. Ver docs/escolas.md para cobertura e pipeline. Instagram oficial no rodapé.
