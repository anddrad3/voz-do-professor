# Reels locais — 4.1.1

Entrada: instagram.js → prepareReel (instagram-reel-policy.js) → instagram-reel.js → compositor isolado de quadros → FFmpeg. Credencial e publicação continuam em instagram-meta.js, com media_type=REELS/video_url; um container persistido nunca é recriado por resposta ambígua. Documentação oficial: https://developers.facebook.com/documentation/instagram-platform/content-publishing .

## Composição

24 segundos, 720×1280, 24fps, H.264/yuv420p + AAC estéreo44.1kHz. Três fotografias distintas, manchete7s, frase completa11s e convite6s. Montagem Sharp/FFmpeg local, sem IA adicional/narração. JPEG de capa e MP4 até5MB. Texto usa medida Pango, não reticências. Fotos originais com crédito e ilustrações Commons CC0; hash+URL respeitam bloqueio60 entradas/30dias. Créditos completos, fonte e link na legenda. Sem três imagens permitidas, a rotina normal mantém JPEG/texto.

Trilha fornecida pelo proprietário: The_Measured_Truth.mp3, SHA256 `3d649f09714a12f0602e2917fb42115769ab3a69e46eb0324f35eceeaadfbfea`. Proprietário informou criação por IA e autorizou uso; isto registra a autorização, não certifica exclusividade ou ausência universal de direitos. O original não é publicado no Git. Cópia de30s fica em diretório privado da hospedagem.

## Configuração privada

- INSTAGRAM_REELS_ENABLED=true
- INSTAGRAM_FFMPEG_PATH: executável absoluto, obtido do pacote imageio-ffmpeg0.8.2/PyPI, Linux x86_64 FFmpeg9.0.2. SHA256 do executável `0d709a0bed1a43f24cd2c420878c63afea4580671b6949ad19ed124572f3bc3d`.
- INSTAGRAM_REEL_AUDIO: caminho absoluto privado da trilha.
- INSTAGRAM_FREE_IMAGES=true; mantém os controles existentes da API.

Até um Reel automático reservado por dia de Brasília; demais itens seguem como imagens. Coordenador no host, compositor isolado e encoder sequenciais, um thread de codificação, limite120s FFmpeg/150s worker. Entrada JSON limitada50KB, caminhos de fotos validados por hash; argumentos spawn sem shell. Imagens sequenciais evitam três decodificadores simultâneos. Fontes até40MB/200arquivos; vídeos locais até80MB (reserva5MB antes do preparo).

Após30dias, somente MP4 de jobs confirmados published é removido; IDs, histórico, JPEGs de capa e post da Meta permanecem. Ambíguos nunca são limpos/republicados automaticamente. Falha de capacidade interrompe Reels, não habilita cobrança/upgrade.

## Teste autorizado

POST /api/admin/instagram/:id/reel-test, sessão do proprietário+CSRF+origem, body confirmation=PUBLICAR UM REEL DE TESTE. Aceita só notícia publicada da fila, identified/scheduled, zero tentativas e nenhum container/media_id. Registra a solicitação; prioriza somente esse job e permite execução fora da janela/intervalo. Quota Meta e deduplicação continuam obrigatórias. Não seleciona histórico anterior ao marco nem republica posts antigos. Não repetir chamadas ambíguas; conferir GET da fila. Botão genérico Verificar fila não cria solicitação de teste.

Painel: JPEG via /:id/image; MP4 via /:id/video (Range/sendFile e download opcional). Ambos privados. A Meta recebe /instagram-media/hash.mp4 público somente se referenciado por notícia publicada. Prévia do celular toca vídeos locais com controls/playsinline/preload=none.

Testes: instagram-reel.test.js, redesign.test.js, instagram-design.test.js. Renderizar uma amostra real com a trilha, inspecionar duração/codec/quadros e recursos do servidor antes de ativar. Não confundir teste de composição com confirmação de publicação na Meta.

## Memória no plano gratuito

`instagram-reel.js` coordena; `scripts/instagram-reel-frames.mjs` carrega Sharp em processo curto e termina antes do FFmpeg. `instagram-copy.js` mantém texto puro sem carregar Sharp no coordenador. No FFmpeg, converter scale/format **antes** de fps: converter depois cria centenas de cópias de quadros e pode exceder 256MB. Sem lookahead, um thread, três cenas com cortes e áudio com fade. Não mover conversão para depois de fps sem retestar memória na hospedagem.

Validação Alwaysdata em 11/12/2026: composição de amostra real em24s, MP4 de2.108.105bytes; pico individual medido por time105.964KB, sem contratação de recursos adicionais.
