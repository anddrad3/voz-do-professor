# Instagram oficial e prévia

## 4.3.0 — navegação dentro do telefone

`instagram-phone.js` renderiza somente o post selecionado, mantém modo/posição da grade ao voltar e pausa vídeo antes de substituir o DOM. Abrir leva ao topo do telefone e zera rolagem interna, sem uma lista de posts anteriores. `shared/instagram-presentation.js` filtra Imagens/Reels pelos tipos oficiais e pelo asset MP4 da fila; Publicados inclui ambos e sinaliza Reels com play FontAwesome.

`instagram-phone-controls.js/css`: barra com SVG de sinal, relógio local, bateria100 ilustrativa; toque ou arraste para baixo abre central. Toggles só mudam o estado visual em memória. Brilho35–100 aplica camada escura inerte somente à prévia; nunca mexe no sistema real, permissões, rede ou Meta. Fechar/Esc restaura foco, aplicativo atrás fica inert, listeners removidos no cleanup. Controles recebem rótulo de simulação. Sem chamadas Meta novas, alteração de publicação, métricas ou orçamento. Limitações oficiais para edição/arquivamento mantidas.

- `instagram-store.js`: migra tabelas, marco de ativação, histórico protegido, deduplicação, fila, legenda/link portal+fonte.
- `instagram.js`: máquina de estados; timer60s; janela10–20 Brasília/intervalo30min configuráveis. Uma falha ambígua vira uncertain e exige conciliação; nunca repetir POST cegamente.
- `instagram-meta.js`: cliente Bearer privado, hosts fixos, timeout/limite. Login unificado; credencial em arquivo privado, gerenciada por `instagram-credentials.js`.
- `instagram-image.js` + worker: Sharp local 1080x1350; manchete medida, subtítulo extraído de uma frase completa de até240caracteres, foto/crédito/fonte. Nenhuma geração por IA adicional.
- `instagram-metrics.js`: snapshot diário após19h, até20 posts, null para métrica indisponível. História de seguidores e soma de views acumuladas da amostra: não somar dias, não chamar de novas views diárias.
- `instagram-profile.js`: snapshot oficial perfil/posts (50recentes), atualização mínima15min; falha preserva última leitura. Proxy de imagens privado só aceita URL de CDN Meta previamente retornada, limite8MB/16Mpx, recodifica JPEG, cache80arquivos. Não recebe URL arbitrária do cliente.
- `src/modules/instagram-admin.js`: controles operacionais existentes. `instagram-phone.js/css`: mockphone acima dos controles, relógio local, contagens oficiais, fila/horários estimados, modal interno em feed, download. Timer de UI não prolonga sessão.
- Likes/saves da prévia são efêmeros e nunca mutações Meta. Stories/plus/dots são decorativos. Editar bio/legenda publicada, listar arquivados e arquivar NÃO estão disponíveis nesta conexão oficial: links encaminham ao Instagram, sem simulação de sucesso.

Referências: https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media e https://developers.facebook.com/docs/graph-api/reference/shadow-ig-user/ (conferir novamente se API mudar). Links nas legendas são texto; sua clicabilidade depende do Instagram, não do portal. Não apagar posts para simular arquivamento.

Em 3.8.2, cada tick pode preparar um JPEG local fora da janela, sem criar container ou publicar na Meta. Busca somente itens sem asset nesse período, uma imagem por ciclo. planned_at considera o último slot anterior; download privado disponível após preparo. Janela, intervalo, deduplicação e conciliação continuam obrigatórios.

Em 3.8.3, a prévia ocupa uma coluna centralizada. Clique/toque duplo na foto (até400ms, até24px de distância, mesmo post) adiciona like local; repetir não descurte. O botão alterna o estado. Nenhuma requisição Meta; estados limpos ao voltar ao perfil.
Foto e nome do autor (cabeçalho e legenda) usam a ação home para voltar ao perfil simulado, sem abrir o Instagram real.

Histórico: em 3.9.0, instagram-image usa dois layouts alternados por publication_seq (persistidos no payload) e subtítulo completo medido. instagram-free-images busca três temas neutros no Commons, somente CC0, até três downloads, limite de 16Mpx e 4MB por download. Cache 7 dias, falha 6h, máximo 40 arquivos imutáveis. Ativar INSTAGRAM_FREE_IMAGES=true. Imagens alternativas são ilustrativas com créditos na legenda; não alteram a foto pública da matéria. Sem foto permitida, texto centralizado. Jobs já preparados/publicados não são modificados.


## 4.1.0 — foto inteira e intervalo de repetição

instagram-image-policy.js reserva imagens por arquivo e URL Commons nas últimas60 entradas preparadas ou nos últimos30dias (o bloqueio dura até ambos os critérios liberarem), incluindo entregas ambíguas. Fontes ilustrativas usam um conjunto em cache com licença CC0, até40 candidatos/tema e3 downloads/tentativa; hash JPEG detecta arquivos idênticos em entradas diferentes. Não há novas chamadas de IA. Original repetida é substituída apenas no payload social por outra ilustração ou fallback textual; foto do portal permanece.

Renderer aceita somente foto de fundo inteira ou texto centralizado, inclusive quando um payload antigo pede editorial-frame. Apenas prévias locais identified/scheduled sem nenhuma tentativa, container ou media_id são invalidadas para nova geração (policy2). Itens publicados/ambíguos não são apagados nem reenviados. Histórico/fila/limites e rotina mantidos. Testes: scroll-and-image-policy, instagram-design, redesign.

Reels e teste único: [REELS.md](REELS.md). Na versão4.1.0, o acervo ilustrativo admite até200 arquivos e40MB, em vez do antigo limite40. Downloads continuam limitados por tentativa, com licença e hash.

## Plano M · 6.6.2

Em ig_art.py, primeiro usar foto da matéria com crédito ou ilustração local disponível. Se faltarem fotos, priorizar temas com candidatos inéditos, reconsultar títulos diretamente no Commons com miniatura de 960 px, conferir CC0, autoria, tamanho e origem. Até três consultas e cinco tentativas de download por seleção. Preservar o catálogo se o serviço estiver ocupado. O comando privado python3 -I PACOTE.zip photo-test, executado na pasta do aplicativo, lê somente os metadados das imagens, testa imagens novas e capas em pasta temporária, sem acessar contas, SQLite, Render ou Meta.

Em ig_worker.py, somente com fila habitual ociosa e modo API, uma falha por falta de foto pode ter uma nova seleção 45 minutos depois, até 24 horas da identificação. O evento photo-recheck evita repetir a recuperação. Exigir origem automática, registro ativo posterior ao marco, zero tentativas e ausência de legenda, arte, contêiner, mídia e qualquer histórico de envio ou intervenção manual. Aguardar a janela e os limites usuais para enviar. Revisão por outros motivos e incertezas não entram nessa recuperação. Testes sintéticos em ig_test.py. A ferramenta check-automation.mjs separa motivos agregados desde o corte sem ler o banco ativo.

## 30/12/2026 · entrega confirmada na HostGator

O verificador check-automation.mjs passou com a cópia cifrada das 21h de 30/12, marco em 28/12 às 20h41min25s de Brasília. Três publicações após o corte, incluindo um Reel, correspondem aos identificadores de mídia, legendas com links do domínio novo e permalinks do perfil oficial. Métricas completas de 29 e 30/12. Nenhuma inconsistência de link na fila ativa. Continuam duas tentativas históricas sem confirmação. Não reenviar. Use a cópia cifrada offline para conferir novas entregas e mantenha as chaves fora do projeto.
