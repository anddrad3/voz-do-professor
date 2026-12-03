# Interface e navegação

- `src/app.js`: hash router, render, eventos delegados e módulos lazy. `src/api.js`: estado/cache/favoritos, API.
- `src/ui.js`: escape h(), ícones Lucide/FontAwesome, cards e diálogos. Valores externos devem sempre ser escapados, URLs verificadas.
- `src/styles.css` + `redesign.css`: tokens/grades/cards/transições e overrides. Antes de alterar medidas, confira ambos.
- `modules/navigation.js`: pílulas e setas; `mobile-navigation.js` + `shared/navigation-order.js`: navbar mobile expansível/reordenável; sem overlay.
- `modules/motion.js`: transições e prefers-reduced-motion. `performance.js`: carregamento/performance.
- `modules/catalog.js`: notícias/direitos/detalhe; `assistant.js`: perguntas objetivas; `schools.js`: Radar; `voice.js`: relatos/PDF; `profile.js`: minha sala, favoritos/chats locais; `location.js`: localização local.
- `theme.js` + `public/theme-init.js`: sistema ou preferência pública. `admin.html[data-admin]` força tema do dispositivo no painel, inclusive antes do primeiro paint.
- `modules/admin.js`: tabs/forms/admin; `admin-idle.js`: inatividade; `photo-editor.js`, `personalization.js`: foto/corte/perfil.
- `instagram-phone.css` é importado pelo painel, não pelo público. Ver guia Instagram para estados/interações.

QA mínimo: mobile320/390 e desktop; claro/escuro; navegação por teclado; abrir/voltar feed do telefone, scroll interno, More/navbar; sem overflow horizontal. Controles ilustrativos não devem prometer ação real.
