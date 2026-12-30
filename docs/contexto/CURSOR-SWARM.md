## Portal 6.7

O fluxo padrão usa motion.js e agentic-build.js. A abertura só roda uma vez no navegador, em paralelo à primeira tela já visível. Sem ocultar conteúdo ou reconstruir ao subir. O limite é de 2,95 s incluindo a importação. Movimento reduzido evita a execução. A chave voz-introducao-67 guarda somente a exibição. A repetição manual continua disponível. As demais opções abaixo descrevem o motor.

# Cursor Swarm — construção visual

Ponto de entrada: `src/modules/visual-effects/agentic-build.js`. Motor independente: `cursor-swarm.js`; defaults, detecção e paletas: `swarm-options.js`; aparência: `cursor-swarm.css`. `motion.js` coordena Genie + Swarm + Liquid. Não reler o frontend inteiro.

## Contratos

O motor nunca substitui texto, HTML interno ou valores de formulários. Revela os nós existentes com opacity/transform/recorte; letras e palavras usam retângulos de Range dos textos originais. Overlay único e inerte (`pointer-events:none`, `aria-hidden=true`), com agentes, seleção, caret, guias, partículas e HUD. Não há IA, telemetria ou chamadas de rede do efeito; avatars opcionais aceitam somente imagens da própria origem.

Preserva e restaura somente as propriedades inline que altera, incluindo suas prioridades; não sobrescreve ajustes concorrentes de layout. `destroy()` restaura tudo e desconecta observadores/listeners. `stop()` sempre revela por segurança, mesmo com reveal:false; para congelar uma apresentação, usar pause(). Não gera conteúdo nem simula colaboradores reais: HUD informa animação local.

## Configuração

```js
import { CursorSwarm } from './src/modules/visual-effects/cursor-swarm.js';
const swarm = new CursorSwarm({
  root: document.querySelector('main'), mode: 'scroll', preset: 'multiplayer',
  cursors: 3, names: ['Paulo Freire', 'Dermeval Saviani', 'Anísio Teixeira'], palette: 'portalDark',
  speed: 1, adaptiveSpeed: true, maxSpeed: 4, trigger: .88,
  marquee: true, caret: true, guides: false, sparks: true, hud: true,
}).init();
```

- `mode`: scroll (padrão), first-screen ou whole-page. `preset`: multiplayer/solo. Mobile limita a dois cursores; limite geral12. Agentes podem definir name/color/avatar/role e startPosition.
- `startPosition`: center/random/corners/top/bottom/left/right/outside, objeto {x,y} ou função(i,n). `palette`: default/neon/pastel/sunset/ocean/forest/candy/mono/ink; `colors` customizados em #rrggbb. Mono aceita uma cor base e deriva tons. Contraste das etiquetas calculado por luminância.
- `targets`, `ignore`, `frames`; defaults no arquivo de opções. Senhas, diálogos, mapas, regiões aria-live e métricas dinâmicas são excluídos. Até600 nós por render, com leitura de geometria antes das escritas. Excedentes continuam normalmente visíveis.
- `typeDuration` até1600ms; copyPaste e relocation entre0–1 (desligados por padrão). Copy-paste é uma silhueta de seleção, sem duplicar HTML/IDs. humanTyping opcional simula recuo/correção no recorte, sem escrever erros no texto verdadeiro.
- `deconstruct` desligado na integração a pedido do proprietário em4.1.0; cada alvo é construído uma vez por render. Rolagem para cima não oculta conteúdo já pronto. A API isolada conserva o método unbuild para demonstrações, sem observador automático de saída.

- `idle`: dim/stay/hide; `exitAfterBuild`: nearest/home/stay. Spawn e movimentos curvos; variação limitada de duração. Multiplayer encerra a construção com fade em conjunto.
- `hudPosition`: bottom-left/bottom-right/top-left/top-right; `labels` por tipo, `labelSize`: S/M/L; marquee/guides/sparks/caret/spawn/hud ligáveis. zIndex configurável e limitado ao máximo CSS.
- `respectReducedMotion`: padrão true. A mudança de preferência cancela imediatamente. Esc, foco ou clique liberam o conteúdo. Fila visível aguardando900ms é revelada imediatamente; conteúdo nunca fica à espera de uma decoração.

API: init, pause, resume, toggle, stop({reveal}), destroy, buildAll, refresh, add(el,type), setSpeed, setPalette, on/off. Propriedades state/progress/agents. Eventos start/build(el,type,name)/unbuild/idle(name)/done/pause/resume/stop/destroy.

Atributos: data-cs=frame|pop|type|words|media; none exclui só o nó; skip e data-cs-ignore excluem a subárvore; data-cs-dir=l|r|t; data-cs-label; data-cs-copy e data-cs-relocate=true|false.

## Integração e falha segura

`public/theme-init.js` não aplica mais cloak desde4.0.1: o HTML inicial fica visível. Desde4.0.2, integração automática e replay usam conceal:true, alvos completos e velocidade padrão1 (preferências locais preservadas). Genie entra em480ms e o motor retoma depois para medir o layout estável. Isso não bloqueia a carga de dados nem reinstala a espera de saída. Motor falhando restaura os elementos. Rodapé oferece replay; Meu perfil na gestão permite modo/preset/desativação, em cache local (`voz-swarm-options`).

O portal antes era apenas SPA. `server/modules/reading-html.js` agora entrega catálogo e notícia em HTML em `/`, `/leitura?page=N` e `/leitura/:id`, com os estilos existentes. Sem JS há leitura, paginação, fontes e formulário PDF. Consultas de IA, filtros interativos e gestão continuam exigindo JS; não afirmar que todo o aplicativo funciona sem ele.

## Verificação

`node scripts/visual-smoke.mjs` abre um servidor **somente local** na porta3105. A página tem controles de demonstração e teste de restauração exata do DOM, textos/inputs/links, Esc, reduced-motion, pause/resume, mobile e overlay inerte. Não usar banco/contas de produção.

Testes Node: `tests/cursor-swarm.test.js`, `tests/visual-effects.test.js`; integração HTTP/segurança na suíte geral. Verificar portal e gestão em390px e desktop, rolagem rápida, navegação consecutiva e temas. Teste Chromium realizado; não alegar certificação Safari/Firefox ou60fps universais sem medir nesses ambientes.

## 4.1.0 — rolagem adaptativa e limpeza

scroll-speed.js mede velocidade em px/ms; até4x, com prazo de segurança de900ms na leitura normal e250ms na rolagem rápida. O prazo alcança tarefas ativas e enfileiradas. Trabalhos fora da área visível são finalizados silenciosamente; alvos pulados acima ficam prontos. Posição dos agentes acompanha a geometria atual, nunca o alvo anterior à rolagem. Sem desmontagem/reconstrução automática.

Navbar pública/privada e cabeçalho não recebem pintura do overlay. ResizeObserver acompanha a expansão da navbar. Agentes/HUD ociosos ficam ocultos; encerramento atrasado verifica se ainda não há trabalho. Esc/destroy restauram estilos/listeners. Rótulos: Paulo Freire, Dermeval Saviani, Anísio Teixeira. Paletas portalLight (vinho/cinza) e portalDark (rosado/cinza claro), atualizadas por observer de data-theme.
