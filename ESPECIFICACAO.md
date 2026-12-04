# Especificação Técnica — GhostSpy (`https://stalkeia.ai/`)

Documento gerado a partir de inspeção com o servidor MCP **REA** (`list_browser_targets`, `inspect_web_page`, `capture_web_screenshot`, `observe_web_session`, `capture_browser_scenario`, `export_evidence_bundle`, `export_web_scripts` e `analyze_javascript_application`).

---

## 1. Arquitetura Geral e Stack Observada

- **Framework Frontend**: React + React Router v7 (SPA mode com `window.__reactRouterManifest`, `entry.client-DD9rnkTc.js`, `chunk-EPOLDU6W-CkoexLYk.js`).
- **Estilização**: Tailwind CSS (`root-zQuPsh3d.css`) + tema customizado (`ghost-theme.css`) com escopos separados para as páginas da oferta (`.ghost-home-scope`, `.cta-page`, `.ghostspy-ext-*`) e para o clone do Instagram (`/feed`, `/direct`, `/chat/:chatId`, tela de login).
- **Roteamento Observado no Manifesto (`manifest-958455cb.js`)**:
  - `/` (`routes/home`) — Landing page, Age Gate (+18), input de `@username`, modal de confirmação de perfil, tutorial interativo e animação de login/quebra de senha.
  - `/feed` (`routes/feed`) — Clone do feed do Instagram (sidebar esquerda desktop, header mobile, carrossel de stories com perfis mascarados/cadeado, posts com vídeo/imagem e interações bloqueadas, sidebar direita de sugestões e `PreviewBanner` fixo com cronômetro de 10 minutos).
  - `/direct` (`routes/direct`) — Clone do Direct do Instagram (barra de pesquisa Meta AI, carrossel de notas com músicas/áudios e lista de conversas mascaradas com timestamps e previews).
  - `/chat/:chatId` (`routes/chat.$chatId`) — Tela de conversa individual com mensagens bloqueadas/borradas e popups VIP.
  - `/notifications` (`routes/notifications`) — Tela de notificações.
  - `/cta` (`routes/cta`) — Página de oferta VIP com barra fixa de contagem regressiva (`10:00`), card do perfil investigado, grade de mídias censuradas, preview de chat, bloco de preço, depoimentos, FAQ e garantia.
  - Rotas de funil/variação: `/white-page`, `/inicio1`..`/inicio4`, `/in-ghostspy`, `/in-ghostspy/results`, `/ghostspy-v2`, `/ghostspy-v2/results`, `/ghostspy-v2/backredirect`.

---

## 2. Estrutura de Página e Layout

### 2.1. Age Gate (`#ghost-age-gate`)
- Renderizado via script inline no `<body>` quando `.ghost-home-scope` está presente e `localStorage.getItem("ghost_age_verified") !== "1"`.
- Overlay fixo (`z-index: 2147483000`) com fundo radial suave `#F8FAFC` e card central branco (`max-width: 640px`, `border-radius: clamp(18px, 4vw, 28px)`).
- Ícone circular azul (`#EFF6FF` / `#0E82F8`), título *"Você tem 18 anos ou mais?"*, subtítulo *"Confirme sua idade para continuar."*, botão CTA primário *"SIM, TENHO 18 ANOS OU MAIS"*, botão secundário *"NÃO, TENHO MENOS DE 18 ANOS"* (que alterna para a tela *"Conteúdo restrito"*) e nota legal de aceite dos termos.

### 2.2. Landing Page (`/`)
- **Background**: `MatrixCanvas` (`<canvas>` fixo em tela cheia, `opacity: 0.525`, caracteres de `"GHOSTSPY.WEBSITE"` caindo em estilo Matrix com fonte `13px monospace` em azul `#0E82F8` e `#0D54A3` sobre `#F8FAFC`).
- **Card Central (`.glass-card`)**: `max-width: 420px`, `border-radius: 28px`, `padding: 23px`, borda `1.5px solid #60A5FA`, sombra suave.
  - **Logo**: `/images/logos/logo-vert-transparente.png?v=20261103` (`max-width: 97px`).
  - **Título (`<h1>`)**: *"O que seu Cônjuge faz quando está no Instagram?"* (com `"Cônjuge"` em `.gradient-text`).
  - **Subtítulo (`<h2>`)**: *"Descubra a verdade sobre qualquer pessoa, acessando o instagram dela!"* (com `"qualquer pessoa"` em `.gradient-text`).
  - **Estado 1 (CTA)**: Botão pill (`border-radius: 24px`) *"Analisar Agora"* com ícone de olho animado (`animate-eye-blink`) e efeito shimmer, seguido por 3 selos de confiança (*100% Anônimo*, *Sem Senha*, *Teste Grátis*).
  - **Estado 2 (Input de Usuário)**: Ao clicar em *"Analisar Agora"*, o subtítulo muda para *"Digite o nome de usuário da pessoa a ser analisada, sem o arroba '@'"* e aparece o campo `#usernameInput` (`rounded-full`, prefixo `@` em `#0E82F8`, placeholder `"Ex: nomedoconjuge_10"`) com botão de envio circular/quadrado arredondado à direita (exibido quando `username.length >= 5` e contém ao menos 1 letra).
- **Rodapé externo ao card**: Links *"Política de Privacidade · Termos de Uso"* e contador dinâmico em tempo real (`+81.455 perfis analisados hoje (<dia-da-semana>)`, incrementando a cada 1s entre +11 e +31 e persistindo em `localStorage["stats_number"]`).

### 2.3. Modal de Confirmação de Perfil
- Overlay escuro translúcido (`rgba(15, 23, 42, 0.65)` com `backdrop-filter: blur(8px)`) + `MatrixCanvas` secundário (`opacity: 0.35`).
- Card branco (`max-width: md`, `rounded-3xl`):
  - Título em gradiente azul: *"Confirme o Instagram"*.
  - Texto: *"Você deseja analisar o perfil @username?"*.
  - Avatar (`81x81px` circular) + estatísticas formatadas em `pt-BR` (`posts`, `seguidores`, `seguindo`) + biografia.
  - Alerta vermelho suave (`rgba(239, 68, 68, 0.1)`): *"Limite de apenas 1 pesquisa por dispositivo, certifique-se que digitou o usuário corretamente."*
  - Botões: *"Corrigir @"* (cinza claro `#F1F5F9`) e *"Confirmar >"* (gradiente azul `#0E82F8` -> `#0D54A3`).

### 2.4. Animação de Login / Quebra de Criptografia
- Tela estilo login do Instagram (logo Instagram, campo de usuário preenchido, campo de senha mascarada com `*` sendo testada em loop com fonte monoespaçada, indicador de progresso *"Quebrando criptografia da conta / Testando senha..."* -> *"Criptografia quebrada com sucesso!"* -> *"Carregando feed do Instagram / Redirecionando para o perfil..."*, toast superior verde/azul e barra de progresso inferior no botão *"Entrar"*).

### 2.5. Feed (`/feed`)
- **Layout Desktop (3 colunas)** e **Mobile (header fixo + bottom nav)**:
  - **Sidebar Esquerda**: Ícone Instagram, *Página inicial*, *Reels*, *Mensagens* (com badge `3`), *Pesquisa*, *Explorar*, *Notificações* (ponto vermelho), *Criar*, *Painel*, *Perfil*, *Mais*, *Também da Meta*.
  - **Carrossel de Stories**: Primeiro item *"Seu story"* com botão `+`, seguido de stories com anel gradiente Instagram (`#f09433`..`#bc1888`) ou verde Close Friends (`#44B051`), nomes mascarados (`zim*****`, `dra*****`, etc.) e itens bloqueados com cadeado/blur.
  - **Feed de Posts**: Cards de publicação com header (`avatar`, username mascarado, selo verificado, botão opções), mídia (imagem/vídeo com botão play), barra de ações (Curtir, Comentar, Repostar, Enviar, Salvar) e contagem formatada em `pt-BR` (`56,7 mil`, etc.). Qualquer ação restrita abre o `BlockedPopup`.
  - **Sidebar Direita**: Perfil investigado (`Mudar`), *"Sugestões para você"* (`Ver tudo`) e lista de contas sugeridas com botão *"Seguindo"*.
  - **PreviewBanner Fixo**: Barra inferior com gradiente vibrante Instagram (`linear-gradient(118deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888)`), contagem regressiva de 10 minutos (`⚡ Prévia disponível por 9:55`), descrição e botão branco *"Virar VIP"*.

### 2.6. Direct (`/direct`) e Chat (`/chat/:chatId`)
- **Direct**: Header com botão voltar, `@username` investigado, ícone de nova mensagem, campo *"Pergunte à Meta AI ou pesquise"*, carrossel horizontal de *Notas* (incluindo notas com ícone de ondas sonoras animadas e músicas), título *"Mensagens"* + *"Pedidos (4)"*, lista de conversas com avatares, nomes mascarados e preview da última mensagem/tempo.
- **Chat**: Mensagens de texto, áudios bloqueados (*"Seja membro VIP para liberar o volume"*), mídias sensíveis/bloqueadas com blur e overlay de cadeado + botão *"Ver foto"* / *"Virar VIP"*.

### 2.7. Página de Oferta (`/cta`)
- **Barra fixa superior (`.cta-timer-bar`)**: Cronômetro regressivo *"Finalize sua compra em 10:00"* + botão *"Desbloquear Acesso Agora"*.
- **Hero + Card do Perfil**: Logo `ghostspy-logo.png`, título *"A maior ferramenta de Investigação do Brasil"*, card com borda `#0E82F8` mostrando avatar, nome, `@username`, stats e badge *"Análise 100% finalizada! 🥳"*.
- **Seção de Recursos**: Grade de mídias censuradas (`blur(12px)` + cadeado), preview de chat, mapa/localização, notificações.
- **Bloco de Preço, Depoimentos, FAQ Accordion e Garantia**: Cards brancos com borda `#E2E8F0` / `#BFDBFE` e CTA apontando para checkout.

---

## 3. Paleta de Cores

| Uso | Cor / Gradiente |
| :--- | :--- |
| Fundo principal (Oferta / Home / CTA) | `#F8FAFC` com glow radial `rgba(14, 130, 248, 0.05)` |
| Superfície de cards (Oferta / Modais) | `#FFFFFF` |
| Borda destaque / Card Home & CTA | `#60A5FA` / `#0E82F8` |
| Borda sutil / Divisores | `#E2E8F0` / `#CBD5E1` |
| Azul Primário (Brand / CTAs / Links) | `#0E82F8` -> `#0D54A3` (`linear-gradient(135deg, #0E82F8 0%, #0D54A3 100%)`) |
| Texto Principal (Light Theme) | `#0F172A` |
| Texto Secundário / Muted | `#475569` / `#64748B` / `#94A3B8` |
| Alerta de Limite (Erro suave) | Fundo `rgba(239, 68, 68, 0.1)`, borda `rgba(239, 68, 68, 0.2)`, texto `#EF4444` |
| Fundo Dark Mode (Header Feed / Login) | `#0B1014` / `rgb(4, 6, 7)` / `rgb(12, 16, 17)` |
| Gradiente Stories & PreviewBanner | `linear-gradient(118deg, #f09433 0%, #e6683c 22%, #dc2743 50%, #cc2366 76%, #bc1888 100%)` |
| Close Friends Ring | `#44B051` |
| BlockedPopup Glass | `rgba(14, 130, 248, 0.15)` + `backdrop-filter: blur(20px) saturate(180%)` |

---

## 4. Tipografia

- **Fonte Principal**: `'Inter', system-ui, -apple-system, sans-serif` (carregada via Google Fonts nos pesos `400, 500, 600, 700`).
- **Fonte Secundária**: `'Roboto', sans-serif` (`300, 400, 600`).
- **Fonte Monoespaçada**: `'SF Mono', 'Menlo', 'Consolas', monospace` (usada no `MatrixCanvas` em `13px` e no campo de senha da animação de login em `12px`).
- **Ícones**: SVGs inline (Heroicons / Instagram icons) + Font Awesome `6.4.0` (`cdnjs.cloudflare.com`).
- **Escala Tipográfica**:
  - `h1` Home: `clamp(25.2px, 4.2vw, 37.8px)`, `font-weight: 700`, `line-height: 1.3`, `letter-spacing: -0.02em`.
  - `h2` Home: `18px`, `font-weight: 500`, `line-height: 1.3`, `letter-spacing: -0.01em`.
  - Botões principais: `16px`, `font-weight: 600`.
  - Badges de confiança: `11px`, `font-weight: 400`.

---

## 5. Imagens e Recursos Estáticos

- `/favicon.png?v=20261103`
- `/images/logos/logo-vert-transparente.png?v=20261103` (logo vertical GhostSpy)
- `/images/logos/ghostspy-logo.png?v=20261103-blue` (logo da página CTA)
- `/images/logos/logo-insta.png` (logo tipográfico do Instagram)
- `/images/avatars/perfil-sem-foto.jpeg` e `/images/avatars/fallback/av-fallback-1.jpg`
- `/images/icons/verificado-ig.png` (selo verificado)
- `/images/screenshots/*` (`pack1.1.chat2.png`, `nudes1-chat1.jpg`, `nudes1-chat2.jpg`, `fotoblur1.jpg`, `chat2.nudes1.png`, `chat5.1a.png`)
- Imagens externas do Instagram proxied via `/api/proxy/image-proxy.php?url=...` e `https://proxt-insta.projetinho-solo.workers.dev/?url=...`.

---

## 6. Animações e Interações

- **`MatrixCanvas`**: Loop `requestAnimationFrame` a ~30 FPS desenhando colunas de caracteres `"GHOSTSPY.WEBSITE"` em queda contínua, responsivo ao `resize` e `visibilitychange`.
- **Typing Effect (`F` / `W`)**: Digitação caractere a caractere (controlada por `window.__ENABLE_TYPING_ANIMATION__`) no tutorial e modal de confirmação.
- **Tutorial Interativo**: Animação de rabisco SVG (`stroke-dasharray` / `stroke-dashoffset`) circulando o `@username` e o nome completo no mockup de perfil.
- **Eye Blink & Arrow Slide & Shimmer**: Ícone do olho piscando no botão *"Analisar Agora"*, seta deslizando no botão *"Confirmar"*, shimmer nos botões CTA.
- **Cracking Login Loop**: Geração de senhas aleatórias mascaradas com `*` (`setTimeout` 5ms por caractere) até o pre-fetch completar, alternando estados `testing` -> `success` -> `redirecting`.
- **`BlockedPopup`**: Modal glassmorphism centralizado que fecha automaticamente após `5000ms` ou ao clicar no backdrop, exibindo mensagem contextual conforme a ação clicada (*Curtir*, *Comentar*, *Visualizar story*, *Ver mídia bloqueada*, etc.).
- **Cronômetros (`PreviewBanner` e `/cta`)**: Contagem regressiva persistida em `localStorage` (`previewStartTime`, `shared_timer_start`, `cta_timer_expired`) com duração de `10:00` (`600000ms`).

---

## 7. Requisições de Rede Observadas

Durante a captura no REA (`capture_browser_scenario` e `inspect_web_page`), foram observadas as seguintes origens e endpoints:

1. **Aplicação e Assets (`https://stalkeia.ai`)**:
   - Documento HTML `/`, scripts `/assets/*.js`, estilos `/assets/root-zQuPsh3d.css` e `/assets/ghost-theme.css`.
   - Proxy de API interna:
     - `GET /api/proxy/instagram.php?tipo=perfil&username=<user>` (com headers `X-Site-Key` e `CF-Turnstile-Token`)
     - `GET /api/proxy/instagram.php?tipo=busca_completa&username=<user>&is_private=<bool>`
     - `GET /api/proxy/hikerapi.php?path=...` (fallback HikerAPI: `/v2/user/by/username`, `/v2/user/following`, `/g2/user/medias`)
     - `GET /api/proxy/leads.php?action=check_status_by_ip&ip=<ip>&username=<user>`
     - `POST /api/proxy/leads.php?action=save_search`
     - `GET /api/proxy/image-proxy.php?url=<encoded_cdn_url>`
2. **Descoberta de IP e Geolocalização**:
   - `GET https://api.ipify.org/?format=json`
   - `GET https://api64.ipify.org/?format=json`
   - `GET https://get.geojs.io/v1/ip/geo.json`
   - `GET https://nominatim.openstreetmap.org/reverse?format=json&lat=...&lon=...&zoom=10&accept-language=pt` (para cidade do usuário e cidades próximas)
3. **Proteção / Anti-Bot**:
   - `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` (`sitekey: 0x4AAAAAAGUSsuxYJlGgf2ci`)
   - `https://hagen.challenges.cloudflare.com/...`
4. **Analytics, Tagging e CDN**:
   - `https://sst.stalkeia.ai/78xijfmcshk.js` e eventos `page_view` (Server-Side GTM / Stape)
   - `https://cdn.utmify.com.br/scripts/utms/latest.js`
   - `https://static.cloudflareinsights.com/beacon.min.js/...`
   - `https://fonts.googleapis.com` / `https://fonts.gstatic.com` (Inter e Roboto)
   - `https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css`
   - `https://scontent-*.cdninstagram.com` (mídias carregadas no feed)
