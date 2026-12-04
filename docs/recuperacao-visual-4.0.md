# Recuperação do visual — 4.0.0

- `v3.9.0`: renderizador Instagram com duas composições e fonte CC0, antes dos efeitos do portal.
- `v4.0.0`: adiciona Genie, montagem por cursores e revelação das fotos, em `src/modules/visual-effects/`.
- Nenhuma alteração destrutiva no esquema ou nos dados nesta atualização. Não restaurar SQLite, apagar filas ou reenviar containers Meta para voltar o visual.
- Para voltar apenas a interface, preparar um novo release a partir da tag v3.9.0, preservar `.env`, credencial privada e diretórios compartilhados, compilar, testar e trocar `current`. Reiniciar somente o serviço Node Voz do Professor. Conferir `/api/versions` e o painel.
- Para retirar um efeito isoladamente, ajustar a integração em `src/modules/motion.js`; revelação também usa `recordImage` em `src/ui.js`. Manter alternativa por toque/teclado e a preferência de movimento reduzido.
- Fotografias ilustrativas: `INSTAGRAM_FREE_IMAGES=true`, consulta Commons CC0 limitada e cache privado. Nunca transformar crédito em presunção de licença. Não modificar posts já publicados ou envios ambíguos.
