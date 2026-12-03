import { ICONS } from "./icons.js";
import {
  formatCountPtBR,
  maskUsername,
  getWeekdayPtBR,
  buildProfileForUsername,
  STORIES_DATA,
  RELATED_FALLBACK_DATA,
  getPostsForProfile,
  NOTES_DATA,
  CHATS_DATA,
  ACTION_TEXTS,
  CTA_TESTIMONIALS,
  CTA_FAQS,
  makePostArtwork
} from "./data.js";

const appEl = document.getElementById("app");
const ageGateRoot = document.getElementById("age-gate-root");

// Decorative layers reuse the poster edges; the centre stays clear of its lettering.
function renderOceanBackdrop() {
  return `<div class="kraken-ocean" aria-hidden="true">
    <div class="kraken-ocean-edges"></div>
    <div class="kraken-water-light"></div>
    ${renderOceanBubbles()}
  </div>`;
}

function renderOceanBubbles() {
  const bubbles = [
    [7, 11, 19, -4, "12px"], [16, 5, 23, -15, "-10px"],
    [26, 4, 17, -8, "16px"], [73, 6, 21, -12, "-18px"],
    [86, 13, 24, -19, "14px"], [94, 7, 18, -6, "-12px"],
    [11, 4, 15, -11, "-8px"], [81, 5, 20, -3, "10px"]
  ];
  return `<div class="kraken-bubbles" aria-hidden="true">${bubbles.map(([left, size, duration, delay, drift]) =>
    `<span style="--bubble-left:${left}%;--bubble-size:${size}px;--bubble-duration:${duration}s;--bubble-delay:${delay}s;--bubble-drift:${drift};"></span>`
  ).join("")}</div>`;
}

function renderKrakenBrand(variant = "") {
  return `<div class="kraken-brand ${variant}"><img src="./assets/kraken-home.png" alt="KRAKENSPY" /></div>`;
}

function renderAnalyzeLabel() {
  return `<svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg><span>Analisar Agora</span><span class="kraken-action-arrow" aria-hidden="true">›</span>`;
}

const state = {
  route: "/",
  chatId: null,
  landingStage: "cta", // "cta" | "input"
  username: localStorage.getItem("espionado_username") || "instagram",
  profile: null,
  likedPosts: new Set(["p2", "p3"]),
  statsCount: parseInt(localStorage.getItem("stats_number") || "81895", 10),
  blockedPopupTimer: null,
  cleanupFns: []
};

const AVATAR_FALLBACKS = [
  "ana", "pedro", "zimme", "juliana", "lucas", "maria",
  "rafael", "beatriz", "camila", "thiago", "larissa", "gabriel"
].map((name) => `./assets/avatars/${name}.jpg`);

// Perfis antigos salvos no localStorage podiam trazer iniciais em SVG.
function sanitizeRelatedAvatars(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter((item) => {
    const username = String(item?.username || item?.display_name || "").toLowerCase();
    if (item?.is_real === false || !/^[a-z0-9_.]{1,30}$/.test(username) || seen.has(username)) return false;
    if (!item.is_real && !/^https?:|^\/api\/image\?/.test(item.avatar_url || item.profile_pic_url || "")) return false;
    seen.add(username);
    return true;
  }).map((item) => {
    const avatar = item.avatar_url || item.profile_pic_url || "";
    return {
      ...item,
      username: String(item.username || item.display_name).toLowerCase(),
      avatar_url: /^https?:\/\//i.test(avatar) ? `/api/image?url=${encodeURIComponent(avatar)}` :
        avatar.startsWith("/api/image?") ? avatar : "./assets/avatar-placeholder.svg"
    };
  });
}

function getRelatedProfiles(profile) {
  const list = Array.isArray(profile?.stories) ? profile.stories :
    Array.isArray(profile?.relatedProfiles) ? profile.relatedProfiles : profile?.related;
  return sanitizeRelatedAvatars(list);
}

function buildFeedPeople(profile) {
  const used = new Set([String(profile.username || "").toLowerCase()]);
  const people = [];
  for (const item of getRelatedProfiles(profile)) {
    if (used.has(item.username)) continue;
    used.add(item.username);
    people.push({ name: item.username, avatar: item.avatar_url, isReal: true, isFollowing: !!item.is_following });
  }
  // Never substitute random photos for real people. Reserve profiles only cover
  // unavailable/private results, preserving every real entry at the front.
  if (profile.is_private || people.length === 0) {
    for (const item of RELATED_FALLBACK_DATA) {
      if (people.length >= 12) break;
      const key = item.username.toLowerCase();
      if (used.has(key)) continue;
      used.add(key);
      people.push({ name: item.username, avatar: item.avatar, isReal: false, isFollowing: false });
    }
  }
  return { stories: people.slice(0, 7), suggestions: people.slice(7, 12) };
}

// Pessoas com foto para Notas e Direct. Usa os relacionados reais da API
// (já passando por /api/image) e completa com fotos locais, nunca iniciais.
function buildDirectPeople(limit = 12) {
  const people = [];
  const seen = new Set([String(state.profile && state.profile.username || "").toLowerCase()]);
  const add = (rawName, avatar) => {
    const name = String(rawName || "").trim();
    if (!name || !avatar || /^data:/i.test(avatar)) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    people.push({ name, avatar });
  };

  const related = state.profile && Array.isArray(state.profile.related) ? state.profile.related : [];
  for (const item of related) {
    add(item && (item.display_name || item.username), item && item.avatar_url);
  }
  for (const item of RELATED_FALLBACK_DATA) {
    if (people.length >= limit) break;
    add(item.username, item.avatar);
  }
  return people.slice(0, limit);
}

function getDirectChats() {
  // Conversas usam sempre pessoas reais (homens e mulheres) das fotos locais,
  // porque os relacionados da API podem ser marcas/logos.
  const people = RELATED_FALLBACK_DATA.map((item, index) => ({
    avatar: item.avatar || AVATAR_FALLBACKS[index % AVATAR_FALLBACKS.length]
  }));
  return CHATS_DATA.map((chat, index) => {
    if (!people.length) return chat;
    const person = people[(index + NOTES_DATA.length) % people.length];
    return { ...chat, avatar: person.avatar };
  });
}

try {
  const savedProfile = localStorage.getItem("instagram_profile");
  if (savedProfile) state.profile = JSON.parse(savedProfile);
} catch {}
if (!state.profile) state.profile = buildProfileForUsername(state.username);
if (state.profile) {
  state.profile.related = getRelatedProfiles(state.profile);
  state.profile.stories = state.profile.related;
}

function clearCleanups() {
  while (state.cleanupFns.length) {
    try { state.cleanupFns.pop()(); } catch {}
  }
}

function navigate(path) {
  if (path.startsWith("/chat/")) {
    state.route = "/chat";
    state.chatId = path.replace("/chat/", "");
  } else {
    state.route = path;
    state.chatId = null;
  }
  window.location.hash = "#" + path;
  render();
  window.scrollTo({ top: 0, behavior: "instant" });
}

function parseHashRoute() {
  const h = (window.location.hash || "#/").replace(/^#/, "");
  if (h.startsWith("/chat/")) {
    state.route = "/chat";
    state.chatId = h.replace("/chat/", "");
  } else if (["/", "/analisar", "/feed", "/direct", "/notifications", "/cta"].includes(h)) {
    state.route = h;
    state.chatId = null;
  } else {
    state.route = "/";
  }
}

/* =========================================================
   PERFIL REAL (API /api/profile)
   ========================================================= */
function mergeRemoteProfile(base, data) {
  if (!data || typeof data !== "object") return base;
  const related = getRelatedProfiles(data);
  return {
    ...base,
    username: data.username || base.username,
    full_name: data.full_name || base.full_name,
    biography: data.biography || base.biography,
    media_count: Number.isFinite(data.media_count) ? data.media_count : base.media_count,
    follower_count: Number.isFinite(data.follower_count) ? data.follower_count : base.follower_count,
    following_count: Number.isFinite(data.following_count) ? data.following_count : base.following_count,
    is_verified: typeof data.is_verified === "boolean" ? data.is_verified : base.is_verified,
    is_private: typeof data.is_private === "boolean" ? data.is_private : base.is_private,
    profile_pic_url: data.profile_pic_url || base.profile_pic_url,
    posts: Array.isArray(data.posts) ? data.posts : [],
    related,
    stories: related,
    relatedProfiles: related,
    related_schema_version: data.related_schema_version || 0
  };
}

function formatRelativeTime(timestampSeconds) {
  if (!timestampSeconds) return "";
  const diffMs = Date.now() - timestampSeconds * 1000;
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "Agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `há ${days} dia${days > 1 ? "s" : ""}`;
  const weeks = Math.floor(days / 7);
  return `há ${weeks} semana${weeks > 1 ? "s" : ""}`;
}

function resolveFeedPosts(profile) {
  if (Array.isArray(profile.posts) && profile.posts.length) {
    const masked = maskUsername(profile.username);
    return profile.posts.map((post, index) => ({
      id: post.id || `remote-${index}`,
      author: masked,
      verified: profile.is_verified,
      avatar: profile.profile_pic_url,
      media: post.media_url,
      isVideo: !!post.is_video,
      likes: post.likes || 0,
      comments: post.comments || 0,
      reposts: 0,
      shares: 0,
      caption: post.caption || "",
      time: formatRelativeTime(post.taken_at) || "Recentemente"
    }));
  }
  return getPostsForProfile(profile);
}

/* =========================================================
   AGE GATE
   ========================================================= */
function renderAgeGateIfNeeded() {
  if (localStorage.getItem("ghost_age_verified") === "1") {
    ageGateRoot.innerHTML = "";
    return;
  }
  ageGateRoot.innerHTML = `
    <div id="ghost-age-gate" role="dialog" aria-modal="true" aria-label="Verificação de idade">
      ${renderOceanBackdrop()}
      <div class="ghost-gate-card">
        ${renderKrakenBrand("kraken-brand--wordmark")}
        <div id="ghost-age-main">
          <h2 class="ghost-gate-title">Você tem 18 anos<br/>ou mais?</h2>
          <p class="ghost-gate-sub">Confirme sua idade para continuar.</p>
          <button type="button" id="ghost-age-yes" class="ghost-gate-yes">SIM, TENHO 18 ANOS OU MAIS</button>
          <button type="button" id="ghost-age-no" class="ghost-gate-no">NÃO, TENHO MENOS DE 18 ANOS</button>
          <p class="ghost-gate-note">Ao continuar, você confirma ter lido e aceito os termos de uso.</p>
        </div>
        <div id="ghost-age-blocked" hidden>
          <h2 class="ghost-gate-blocked-title">Conteúdo restrito</h2>
          <p class="ghost-gate-blocked-text">O acesso ao KRAKENSPY é permitido apenas para maiores de 18 anos.</p>
          <button type="button" id="ghost-age-retry" class="ghost-gate-no">Voltar</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById("ghost-age-yes").addEventListener("click", () => {
    localStorage.setItem("ghost_age_verified", "1");
    const gate = document.getElementById("ghost-age-gate");
    gate.style.opacity = "0";
    setTimeout(() => { ageGateRoot.innerHTML = ""; }, 250);
  });

  document.getElementById("ghost-age-no").addEventListener("click", () => {
    document.getElementById("ghost-age-main").hidden = true;
    document.getElementById("ghost-age-blocked").hidden = false;
  });

  document.getElementById("ghost-age-retry").addEventListener("click", () => {
    document.getElementById("ghost-age-main").hidden = false;
    document.getElementById("ghost-age-blocked").hidden = true;
  });
}

/* =========================================================
   MODALS: BLOCKED POPUP, CONFIRM, TUTORIAL, LEGAL
   ========================================================= */
function openBlockedPopup(actionName = "", { previewExpired = false } = {}) {
  closeBlockedPopup();
  const detail = ACTION_TEXTS[actionName] || "a esta ação";
  const wrap = document.createElement("div");
  wrap.id = "blocked-popup-root";
  if (previewExpired) wrap.dataset.previewExpired = "true";
  wrap.innerHTML = `
    <div class="blocked-backdrop" id="blocked-backdrop"></div>
    <div class="blocked-modal" role="dialog" aria-modal="true">
      ${renderKrakenBrand("kraken-brand--wordmark")}
      <h3 style="margin:0 0 10px; font-size:16px; font-weight:700;">${previewExpired ? "Sua prévia terminou" : "⚠︎ Ação bloqueada"}</h3>
      <p style="margin:0 0 18px; font-size:13px; line-height:1.45; color:rgba(255,255,255,0.9);">
        ${previewExpired ? "Seus 5 minutos de prévia terminaram. Adquira o acesso VIP do KRAKENSPY para continuar." : `Seja um membro VIP do KRAKENSPY<br/>para ter acesso ${detail}`}
      </p>
      <button type="button" class="blocked-cta-btn" id="blocked-go-cta">Adquirir Acesso VIP</button>
    </div>
  `;
  document.body.appendChild(wrap);
  if (!previewExpired) document.getElementById("blocked-backdrop").addEventListener("click", closeBlockedPopup);
  document.getElementById("blocked-go-cta").addEventListener("click", () => {
    closeBlockedPopup();
    navigate("/cta");
  });
  if (!previewExpired) state.blockedPopupTimer = setTimeout(closeBlockedPopup, 5000);
}

function closeBlockedPopup() {
  if (state.blockedPopupTimer) {
    clearTimeout(state.blockedPopupTimer);
    state.blockedPopupTimer = null;
  }
  const el = document.getElementById("blocked-popup-root");
  if (el) el.remove();
}

function openLegalModal(type) {
  const title = type === "privacy" ? "Política de Privacidade" : "Termos de Uso";
  const body = type === "privacy"
    ? "Esta interface é uma demonstração técnica local do frontend KRAKENSPY. Nenhum dado pessoal, senha ou informação sensível é transmitido ou armazenado em servidores externos."
    : "Ao utilizar esta interface demonstrativa, você concorda que todos os perfis, métricas e mensagens exibidos no modo local são simulados para fins de visualização de layout e fluxo.";
  const wrap = document.createElement("div");
  wrap.className = "modal-overlay";
  wrap.innerHTML = `
    <div class="confirm-card" style="background:#fff; border:1px solid #E2E8F0; max-width:480px;">
      <h3 class="confirm-title gradient-text">${title}</h3>
      <p style="color:#475569; font-size:14px; line-height:1.6; margin:14px 0 20px;">${body}</p>
      <button type="button" class="btn-confirm" style="width:100%;" id="close-legal-btn">Fechar</button>
    </div>
  `;
  document.body.appendChild(wrap);
  wrap.addEventListener("click", (e) => { if (e.target === wrap) wrap.remove(); });
  document.getElementById("close-legal-btn").addEventListener("click", () => wrap.remove());
}

function openTutorialModal() {
  const wrap = document.createElement("div");
  wrap.className = "modal-overlay";
  wrap.innerHTML = `
    <div class="confirm-card" style="background:#fff; border:1px solid #E2E8F0; max-width:420px;">
      <h3 class="confirm-title gradient-text">Como pegar o @ correto?</h3>
      <p style="color:#475569; font-size:13px; text-align:center; margin:8px 0 16px;">
        Abra o perfil no Instagram e copie o nome de usuário que aparece no topo (ex: <strong>krakenspy.website</strong>), sem o símbolo <strong>@</strong>.
      </p>
      <div style="border:1px solid #E2E8F0; border-radius:16px; padding:14px; background:#F8FAFC; margin-bottom:16px;">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
          <span style="font-weight:700; color:#0E82F8; border:2px dashed #22C55E; padding:2px 8px; border-radius:8px;">krakenspy.website</span>
          <span style="font-size:11px; color:#16A34A; font-weight:600;">← Use este @</span>
        </div>
        <div style="display:flex; align-items:center; gap:14px;">
            ${renderKrakenBrand("kraken-brand--wordmark")}
          <div>
            <div style="font-weight:600; font-size:14px; color:#0F172A;">KRAKENSPY Tecnologia</div>
            <div style="font-size:12px; color:#64748B;">24 posts · 3.583 seguidores · 85 seguindo</div>
          </div>
        </div>
      </div>
      <button type="button" class="btn-confirm" style="width:100%;" id="close-tut-btn">Entendi</button>
    </div>
  `;
  document.body.appendChild(wrap);
  wrap.addEventListener("click", (e) => { if (e.target === wrap) wrap.remove(); });
  document.getElementById("close-tut-btn").addEventListener("click", () => wrap.remove());
}

function openConfirmModal(profile) {
  const wrap = document.createElement("div");
  wrap.className = "modal-overlay";
  wrap.innerHTML = `
    ${renderOceanBackdrop()}
    <div class="confirm-card">
      ${renderKrakenBrand("kraken-brand--wordmark")}
      <h3 class="confirm-title gradient-text">Confirme o Instagram</h3>
      <p class="confirm-subtitle">Você deseja analisar o perfil <strong style="color:#0F172A;">@${profile.username}</strong>?</p>
      <div class="confirm-profile-row">
        <div class="confirm-avatar">
          <img src="${profile.profile_pic_url}" alt="Foto de perfil"/>
        </div>
        <div class="confirm-stats">
          <div>
            <p class="confirm-stat-num">${formatCountPtBR(profile.media_count)}</p>
            <p class="confirm-stat-label">posts</p>
          </div>
          <div>
            <p class="confirm-stat-num">${formatCountPtBR(profile.follower_count)}</p>
            <p class="confirm-stat-label">seguidores</p>
          </div>
          <div>
            <p class="confirm-stat-num">${formatCountPtBR(profile.following_count)}</p>
            <p class="confirm-stat-label">seguindo</p>
          </div>
        </div>
      </div>
      ${profile.biography ? `<p class="confirm-bio">${profile.biography}</p>` : ""}
      <div class="confirm-warning" role="note">
        <span style="display:inline-flex; align-items:center; gap:6px; justify-content:center;">
          <span style="flex-shrink:0; display:inline-flex;">${ICONS.warning}</span>
          <span>Limite de apenas 1 pesquisa por dispositivo, certifique-se que digitou o usuário corretamente.</span>
        </span>
      </div>
      <div class="confirm-actions">
        <button type="button" class="btn-correct" id="btn-correct-handle">Corrigir @</button>
        <button type="button" class="btn-confirm" id="btn-confirm-handle">
          <span>Confirmar</span>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="m9 5 7 7-7 7"/></svg>
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);
  document.getElementById("btn-correct-handle").addEventListener("click", () => {
    wrap.remove();
  });

  document.getElementById("btn-confirm-handle").addEventListener("click", () => {
    wrap.remove();
    state.profile = profile;
    state.username = profile.username;
    localStorage.setItem("espionado_username", profile.username);
    localStorage.setItem("instagram_profile", JSON.stringify(profile));
    renderLoginCrackingScreen(profile.username);
  });
}

/* =========================================================
   LOGIN CRACKING SCREEN
   ========================================================= */
function renderLoginCrackingScreen(username) {
  clearCleanups();
  appEl.innerHTML = `
    <div class="login-screen">
      ${renderOceanBackdrop()}
      <div class="login-card-box">
        <div class="login-ig-logo kraken-login-art" role="img" aria-label="KRAKENSPY"></div>

        <div style="display:flex; flex-direction:column; gap:14px;">
          <div class="login-field">${username}</div>
          <div style="position:relative;">
            <div id="crack-pass-input" class="login-field login-password-field" aria-label="Senha em processamento">**************</div>
          </div>

          <div class="login-attempt-panel">
            <p class="login-attempt-warning" id="login-attempt-warning" role="alert" aria-live="polite"></p>
          </div>

          <button type="button" disabled class="login-enter-btn" id="login-enter-btn" style="opacity:0.55;">
            <span id="login-enter-text">Entrar</span>
          </button>

          <div style="text-align:center; margin-top:4px;">
            <a href="#/" style="font-size:13px; color:#0095F6; text-decoration:none;">Esqueceu a senha?</a>
          </div>
        </div>

        <div style="display:flex; align-items:center; margin:24px 0;">
          <div style="flex:1; border-top:1px solid #CBD5E1;"></div>
          <span style="padding:0 16px; font-size:13px; color:#64748B; font-weight:600;">OU</span>
          <div style="flex:1; border-top:1px solid #CBD5E1;"></div>
        </div>

        <button type="button" style="width:100%; background:none; border:none; display:flex; align-items:center; justify-content:center; gap:8px; color:#0095F6; font-weight:600; font-size:14px;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
          </svg>
          <span>Entrar com o Facebook</span>
        </button>

        <div style="text-align:center; margin-top:28px; padding-top:20px; border-top:1px solid #E2E8F0; font-size:13px; color:#64748B;">
          Não tem uma conta? <span style="color:#0095F6; font-weight:600;">Cadastre-se.</span>
        </div>
      </div>
    </div>
  `;

  const passInput = document.getElementById("crack-pass-input");
  const enterBtn = document.getElementById("login-enter-btn");
  const enterText = document.getElementById("login-enter-text");
  const warningEl = document.getElementById("login-attempt-warning");

  const TOTAL = 3 + Math.floor(Math.random() * 5); // 3, 4, 5, 6 ou 7 tentativas
  const WARNING_TEXT = "A senha que você inseriu está incorreta.";
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
  const timers = [];
  let finished = false;

  const schedule = (fn, ms) => {
    const id = setTimeout(fn, ms);
    timers.push(id);
    return id;
  };

  const makeCandidate = () => {
    const len = 9 + Math.floor(Math.random() * 4);
    let out = "";
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  };

  function showWarning() {
    warningEl.textContent = WARNING_TEXT;
    warningEl.classList.remove("is-visible");
    void warningEl.offsetWidth;
    warningEl.classList.add("is-visible");
  }

  function hideWarning() {
    warningEl.classList.remove("is-visible");
    warningEl.textContent = "";
  }

  function typeCandidate(text, done) {
    passInput.textContent = "";
    let i = 0;
    const step = () => {
      if (finished) return;
      i += 1;
      passInput.textContent = "*".repeat(i);
      if (i < text.length) {
        schedule(step, 35 + Math.floor(Math.random() * 20));
      } else {
        done();
      }
    };
    step();
  }

  function runSuccess() {
    finished = true;
    hideWarning();
    passInput.style.borderColor = "#0095FF";
    enterBtn.style.opacity = "1";
    enterBtn.disabled = false;

    schedule(() => {
      enterText.textContent = "Carregando...";
      schedule(() => {
        navigate("/feed");
      }, 700);
    }, 550);
  }

  let attempt = 0;

  function runAttempt() {
    if (finished) return;
    attempt += 1;
    const isLast = attempt >= TOTAL;


    typeCandidate(makeCandidate(), () => {
      if (finished) return;
      schedule(() => {
        if (finished) return;
        if (isLast) {
          runSuccess();
        } else {
          showWarning();
          schedule(runAttempt, 900);
        }
      }, isLast ? 200 : 100);
    });
  }

  schedule(runAttempt, 200);
  state.cleanupFns.push(() => {
    finished = true;
    timers.forEach((id) => clearTimeout(id));
  });
}

/* =========================================================
   HOME / LANDING VIEW
   ========================================================= */
function renderHome() {
  appEl.innerHTML = `
    <main class="kraken-home">
      ${renderOceanBackdrop()}
      <div class="kraken-home-art">
        <img src="./assets/kraken-home.png" alt="KRAKENSPY — Analisar Agora" fetchpriority="high" />
        <div class="kraken-water-light kraken-home-light" aria-hidden="true"></div>
        ${renderOceanBubbles()}
        <button type="button" class="kraken-home-hotspot kraken-action" aria-label="Analisar Agora"></button>
      </div>
    </main>`;
  appEl.querySelector(".kraken-home-hotspot").addEventListener("click", () => navigate("/analisar"));
}

function renderProfileSearch() {
  appEl.innerHTML = `
    <main class="kraken-search-page">
      ${renderOceanBackdrop()}
      <div class="kraken-search-content">
        ${renderKrakenBrand()}
        <ol class="kraken-steps" aria-label="Etapas da análise">
          <li>01 <span>Início</span></li><li class="is-current" aria-current="step">02 <span>Perfil</span></li><li>03 <span>Análise</span></li>
        </ol>
        <section class="kraken-search-card" aria-labelledby="kraken-search-title">
      <span class="kraken-eyebrow">PRÓXIMO PASSO</span>
      <h1 id="kraken-search-title">Qual perfil você quer <span>analisar?</span></h1>
      <p>Digite o usuário do Instagram.<br/>Confira o perfil antes de iniciar a análise.</p>
      <form id="kraken-search-form" autocomplete="off" data-bwignore="true" data-1p-ignore="true" data-lpignore="true">
        <label class="kraken-input-label" for="usernameInput">Nome de usuário no Instagram</label>
        <label class="kraken-search-field"><span>@</span><input id="usernameInput" aria-label="Nome de usuário do Instagram" placeholder="Ex: nomedoconjuge_10" autocomplete="off" data-bwignore="true" data-1p-ignore="true" data-lpignore="true" required /></label>
        <div id="username-error-box" role="alert"></div>
        <button type="submit" id="usernameSubmitBtn" class="kraken-button kraken-action">${renderAnalyzeLabel()}</button>
      </form>
      <div class="kraken-search-notes"><span>✓ Digite apenas o @</span><span>✓ Sem sua senha</span><span>✓ Confirme o perfil</span></div>
        </section>
        <p class="kraken-search-caption">KRAKENSPY · Explore além da superfície</p>
      </div>
    </main>`;
  const wrap = appEl.querySelector(".kraken-search-page");
  const input = wrap.querySelector("input");
  const submit = wrap.querySelector("[type=submit]");
  const controller = new AbortController();
  state.cleanupFns.push(() => controller.abort());
  wrap.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const username = input.value.trim().replace(/^@+/, "").toLowerCase();
    const error = wrap.querySelector("#username-error-box");
    if (!/^(?=.*[a-z])[a-z0-9_.]{5,30}$/.test(username)) {
      error.textContent = "Informe um usuário válido, com 5 a 30 caracteres (letras, números, _ ou .).";
      input.focus();
      return;
    }
    error.textContent = "";
    submit.disabled = true;
    submit.textContent = "Buscando perfil…";
    let profile = buildProfileForUsername(username);
    try {
      const response = await fetch(`/api/profile?username=${encodeURIComponent(username)}`, { signal: controller.signal });
      if (response.ok) profile = mergeRemoteProfile(profile, await response.json());
    } catch (err) {
      if (controller.signal.aborted) return;
    }
    if (!wrap.isConnected) return;
    submit.disabled = false;
    submit.innerHTML = renderAnalyzeLabel();
    openConfirmModal(profile);
  });
}

/* =========================================================
   SHARED IG SHELL & PREVIEW BANNER
   ========================================================= */
function renderIgShell(activeTab, mainHtml, rightColHtml = "") {
  appEl.innerHTML = `
    <div class="ig-shell">
      <aside class="ig-sidebar">
        <div>
          <div style="padding:10px 12px 24px; cursor:pointer;" id="ig-logo-home">
            ${ICONS.igGlyph}
          </div>
          <nav style="display:flex; flex-direction:column; gap:4px;">
            <button type="button" class="ig-nav-btn ${activeTab === "feed" ? "active" : ""}" data-nav="/feed">
              <span class="ig-nav-icon">${ICONS.home}</span><span>Página inicial</span>
            </button>
            <button type="button" class="ig-nav-btn" data-block="Reels">
              <span class="ig-nav-icon">${ICONS.reels}</span><span>Reels</span>
            </button>
            <button type="button" class="ig-nav-btn ${activeTab === "direct" ? "active" : ""}" data-nav="/direct">
              <span class="ig-nav-icon" style="position:relative;">${ICONS.messages}<span class="ig-badge-count">3</span></span><span>Mensagens</span>
            </button>
            <button type="button" class="ig-nav-btn" data-block="Buscar">
              <span class="ig-nav-icon">${ICONS.search}</span><span>Pesquisa</span>
            </button>
            <button type="button" class="ig-nav-btn" data-block="Reels">
              <span class="ig-nav-icon">${ICONS.explore}</span><span>Explorar</span>
            </button>
            <button type="button" class="ig-nav-btn ${activeTab === "notifications" ? "active" : ""}" data-nav="/notifications">
              <span class="ig-nav-icon" style="position:relative;">${ICONS.notifications}<span class="ig-badge-dot"></span></span><span>Notificações</span>
            </button>
            <button type="button" class="ig-nav-btn" data-block="Adicionar conteúdo">
              <span class="ig-nav-icon">${ICONS.create}</span><span>Criar</span>
            </button>
            <button type="button" class="ig-nav-btn" data-block="Perfil">
              <span class="ig-nav-icon">${ICONS.panel}</span><span>Painel</span>
            </button>
            <button type="button" class="ig-nav-btn" data-block="Perfil">
              <span class="ig-nav-icon"><img src="${state.profile.profile_pic_url}" alt="Perfil" style="width:24px; height:24px; border-radius:50%; object-fit:cover; border:1px solid #CBD5E1;"/></span><span>Perfil</span>
            </button>
          </nav>
        </div>
        <div style="display:flex; flex-direction:column; gap:4px;">
          <button type="button" class="ig-nav-btn" data-block="Mais opções"><span class="ig-nav-icon">${ICONS.more}</span><span>Mais</span></button>
          <button type="button" class="ig-nav-btn" data-block="Mais opções"><span class="ig-nav-icon">${ICONS.meta}</span><span>Também da Meta</span></button>
        </div>
      </aside>

      <header class="ig-mobile-header">
        <img src="./assets/extracted/logo-insta.png" alt="Instagram" style="height:28px; object-fit:contain; filter:brightness(0.15);" />
        <div style="display:flex; gap:16px; align-items:center;">
          <button type="button" data-nav="/notifications" style="background:none; border:none; cursor:pointer; position:relative; display:inline-flex;">
            ${ICONS.notifications}
            <span style="position:absolute; top:-2px; right:-2px; width:8px; height:8px; background:#EF4444; border-radius:50%;"></span>
          </button>
          <button type="button" data-nav="/direct" style="background:none; border:none; cursor:pointer; position:relative; display:inline-flex;">
            ${ICONS.messages}
            <span style="position:absolute; top:-6px; right:-7px; background:#EF4444; color:#fff; font-size:10px; font-weight:700; border-radius:99px; min-width:18px; height:18px; display:flex; align-items:center; justify-content:center; padding:0 4px;">3</span>
          </button>
        </div>
      </header>

      <main class="ig-main-area">
        <div class="ig-feed-col">${mainHtml}</div>
        ${rightColHtml ? `<aside class="ig-right-col">${rightColHtml}</aside>` : ""}
      </main>

      <nav class="ig-mobile-bottom">
        <button type="button" data-nav="/feed" style="background:none; border:none; cursor:pointer; display:inline-flex;">${ICONS.home}</button>
        <button type="button" data-block="Buscar" style="background:none; border:none; cursor:pointer; display:inline-flex;">${ICONS.search}</button>
        <button type="button" data-block="Adicionar conteúdo" style="background:none; border:none; cursor:pointer; display:inline-flex;">${ICONS.create}</button>
        <button type="button" data-block="Reels" style="background:none; border:none; cursor:pointer; display:inline-flex;">${ICONS.reels}</button>
        <button type="button" data-nav="/direct" style="background:none; border:none; cursor:pointer; display:inline-flex;"><img src="${state.profile.profile_pic_url}" alt="Perfil" style="width:24px; height:24px; border-radius:50%; object-fit:cover; border:1.5px solid #0F172A;"/></button>
      </nav>
    </div>

    <div class="preview-banner" id="preview-banner">
      <button type="button" class="preview-banner-vip" id="banner-vip-btn">Virar VIP</button>
      <div style="padding-right:84px;">
        <p style="margin:0; font-size:13px; font-weight:700; display:flex; align-items:center; gap:5px;">
          <span>Prévia disponível por <span id="preview-countdown">5:00</span></span>
          <span style="display:inline-flex; align-items:center;">${ICONS.clock}</span>
        </p>
        <p style="margin:4px 0 0; font-size:11px; color:rgba(255,255,255,0.92); line-height:1.35;">
          Você tem 5 minutos de prévia. Para continuar e liberar todas as funcionalidades, adquira o acesso VIP KRAKENSPY.
        </p>
      </div>
    </div>
  `;

  appEl.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.getAttribute("data-nav")));
  });
  appEl.querySelectorAll("[data-block]").forEach((btn) => {
    btn.addEventListener("click", () => openBlockedPopup(btn.getAttribute("data-block")));
  });
  const resetBtn = document.getElementById("reset-demo-btn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      state.landingStage = "cta";
      navigate("/");
    });
  }
  document.getElementById("ig-logo-home").addEventListener("click", () => navigate("/feed"));
  document.getElementById("preview-banner").addEventListener("click", () => navigate("/cta"));

  startCountdown();
}

const PREVIEW_DURATION_MS = 5 * 60 * 1000;
const PREVIEW_STORAGE_KEY = "kraken_preview_start_5min";
let previewInterval = null;

function startCountdown() {
  clearInterval(previewInterval);
  const storageKey = PREVIEW_STORAGE_KEY;
  let start = parseInt(localStorage.getItem(storageKey) || "0", 10);
  if (!Number.isFinite(start) || start <= 0 || start > Date.now()) {
    start = Date.now();
    localStorage.setItem(storageKey, String(start));
  }
  const update = () => {
    if (!["/feed", "/direct", "/chat", "/notifications"].includes(state.route)) return;
    const el = document.getElementById("preview-countdown");
    const rem = Math.max(0, PREVIEW_DURATION_MS - (Date.now() - start));
    const sec = Math.ceil(rem / 1000);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (el) el.textContent = `${m}:${String(s).padStart(2, "0")}`;
    if (rem === 0 && !document.querySelector('[data-preview-expired="true"]')) {
      openBlockedPopup("", { previewExpired: true });
    }
  };
  update();
  previewInterval = setInterval(update, 1000);
  const interval = previewInterval;
  state.cleanupFns.push(() => clearInterval(interval));
}

/* =========================================================
   FEED VIEW
   ========================================================= */
const relatedRefreshes = new Set();

async function refreshSavedRelations(profile) {
  const username = profile.username;
  if (profile.related_schema_version === 2 || relatedRefreshes.has(username)) return;
  relatedRefreshes.add(username);
  try {
    const response = await fetch(`/api/profile?username=${encodeURIComponent(username)}`);
    if (!response.ok) return;
    const data = await response.json();
    if (state.profile !== profile || data.related_schema_version !== 2) return;
    const related = getRelatedProfiles(data);
    state.profile = { ...profile, related, stories: related, relatedProfiles: related, related_schema_version: 2 };
    localStorage.setItem("instagram_profile", JSON.stringify(state.profile));
    if (state.route === "/feed") render();
  } catch {
    // Keep existing entries when the public upstream is temporarily unavailable.
  }
}

function renderFeed() {
  const p = state.profile;
  refreshSavedRelations(p);
  const posts = resolveFeedPosts(p);

  const ownStory = STORIES_DATA.find((st) => st.isOwn) || {
    id: "own",
    displayName: "Seu story",
    isOwn: true,
    avatar: p.profile_pic_url
  };

  const { stories: storyPeople, suggestions: suggestionPeople } = buildFeedPeople(p);

  const relatedStories = storyPeople.map((person, index) => ({
    id: `rel-${index}`,
    displayName: person.name,
    avatar: person.avatar,
    isReal: person.isReal
  }));

  const storyItems = [ownStory, ...relatedStories];

  const suggestions = suggestionPeople.map((person) => ({
    username: person.name,
    subtitle: person.isFollowing ? "Seguido(a) por este perfil" : person.isReal ? "Relacionado(a) ao perfil" : "Sugestão para você",
    avatar: person.avatar
  }));

  const storiesHtml = `
    <div class="ig-stories-row">
      ${storyItems.map((st, index) => `
        <button type="button" class="story-item" data-story="${st.isOwn ? "Adicionar story" : "Visualizar story"}">
          <div class="story-ring ${st.isOwn ? "own" : st.isCloseFriend ? "close-friend" : ""}">
            <div class="story-inner">
              ${st.isLocked
                ? `<div style="width:100%; height:100%; background:#374151; display:flex; align-items:center; justify-content:center; color:#fff;">${ICONS.lock}</div>`
                : `<img class="story-avatar-img" src="${st.isOwn ? (p.profile_pic_url || './assets/avatar-placeholder.svg') : st.avatar}" alt="${st.displayName}" onerror="this.onerror=null;this.src='./assets/avatar-placeholder.svg'" style="${st.isBlurred ? "filter:blur(5px); transform:scale(1.1);" : ""}"/>`
              }
            </div>
            ${st.isOwn ? `<span class="story-plus-badge">+</span>` : ""}
          </div>
          <span class="story-label">${st.displayName}</span>
        </button>
      `).join("")}
    </div>
  `;

  const postsHtml = posts.map((post) => {
    const isLiked = state.likedPosts.has(post.id);
    const likeCount = post.likes + (isLiked ? 1 : 0);
    return `
      <article class="ig-post-card">
        <div class="ig-post-header">
          <div style="display:flex; align-items:center; gap:10px;">
            <img src="${post.avatar}" alt="${post.author}" onerror="this.onerror=null;this.src='${AVATAR_FALLBACKS[0]}'" style="width:32px; height:32px; border-radius:50%; object-fit:cover; border:1px solid #E2E8F0;"/>
            <span style="font-weight:600; font-size:14px; color:#0F172A;">${post.author}</span>
            ${post.verified ? `<span style="display:inline-flex; align-items:center;">${ICONS.verified}</span>` : ""}
          </div>
          <button type="button" class="ig-action-btn" data-block="Mais opções">${ICONS.dotsVertical}</button>
        </div>
        <div class="ig-post-media">
          <img src="${post.media}" alt="Post de ${post.author}"/>
          ${post.isVideo ? `<button type="button" class="ig-play-circle" data-block="Reels">${ICONS.play}</button>` : ""}
        </div>
        <div class="ig-post-actions">
          <div style="display:flex; align-items:center; gap:14px;">
            <button type="button" class="ig-action-btn ${isLiked ? "liked" : ""}" data-like="${post.id}">
              <span style="display:inline-flex;">${isLiked ? ICONS.heartFilled : ICONS.heartOutline}</span>
              <span>${formatCountPtBR(likeCount)}</span>
            </button>
            <button type="button" class="ig-action-btn" data-block="Comentar"><span style="display:inline-flex;">${ICONS.comment}</span><span>${formatCountPtBR(post.comments)}</span></button>
            <button type="button" class="ig-action-btn" data-block="Repostar"><span style="display:inline-flex;">${ICONS.repost}</span><span>${post.reposts}</span></button>
            <button type="button" class="ig-action-btn" data-block="Enviar"><span style="display:inline-flex;">${ICONS.share}</span><span>${post.shares}</span></button>
          </div>
          <button type="button" class="ig-action-btn" data-block="Salvar">${ICONS.save}</button>
        </div>
        <p style="margin:4px 0; font-size:14px; line-height:1.4;">
          <strong>${post.author}</strong> ${post.caption}
        </p>
        <p style="margin:4px 0 0; font-size:11px; color:#64748B;">${post.time}</p>
      </article>
    `;
  }).join("");

  const rightHtml = `
    <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:20px;">
      <div style="display:flex; align-items:center; gap:12px;">
        <img src="${p.profile_pic_url}" alt="${p.username}" onerror="this.onerror=null;this.src='${AVATAR_FALLBACKS[0]}'" style="width:44px; height:44px; border-radius:50%; object-fit:cover;"/>
        <div>
          <div style="font-weight:700; font-size:14px;">${p.username}</div>
          <div style="font-size:13px; color:#64748B;">${p.full_name}</div>
        </div>
      </div>
      <button type="button" id="mudar-perfil-btn" style="background:none; border:none; color:#0E82F8; font-weight:600; font-size:12px; cursor:pointer;">Mudar</button>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
      <span style="font-size:14px; font-weight:600; color:#64748B;">Sugestões para você</span>
      <button type="button" data-block="Perfil" style="background:none; border:none; font-size:12px; font-weight:600; cursor:pointer;">Ver tudo</button>
    </div>

    <div style="display:flex; flex-direction:column; gap:12px;">
      ${suggestions.map((s, index) => `
        <div style="display:flex; align-items:center; justify-content:space-between;">
          <div style="display:flex; align-items:center; gap:10px;">
            <img src="${s.avatar}" alt="${s.username}" onerror="this.onerror=null;this.src='./assets/avatar-placeholder.svg'" style="width:36px; height:36px; border-radius:50%; object-fit:cover;"/>
            <div>
              <div style="font-weight:600; font-size:13px;">${s.username}</div>
              <div style="font-size:11px; color:#64748B;">${s.subtitle}</div>
            </div>
          </div>
          <button type="button" data-block="Perfil" style="background:#F1F5F9; border:none; border-radius:8px; padding:6px 12px; font-size:12px; font-weight:600; cursor:pointer;">Seguindo</button>
        </div>
      `).join("")}
    </div>

    <p style="margin-top:24px; font-size:11px; color:#94A3B8; line-height:1.5;">
      Sobre • Ajuda • Imprensa • API • Carreiras • Privacidade • Termos • Localizações • Idioma • Meta Verified
    </p>
  `;

  renderIgShell("feed", storiesHtml + postsHtml, rightHtml);

  appEl.querySelectorAll("[data-story]").forEach((el) => {
    el.addEventListener("click", () => openBlockedPopup(el.getAttribute("data-story")));
  });
  appEl.querySelectorAll("[data-like]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-like");
      if (state.likedPosts.has(id)) state.likedPosts.delete(id);
      else state.likedPosts.add(id);
      renderFeed();
    });
  });
  const mudar = document.getElementById("mudar-perfil-btn");
  if (mudar) {
    mudar.addEventListener("click", () => {
      navigate("/analisar");
    });
  }
}

/* =========================================================
   DIRECT & CHAT VIEWS
   ========================================================= */
function renderDirect() {
  const notePeople = buildDirectPeople(NOTES_DATA.length);
  const chats = getDirectChats();
  const html = `
    <div class="direct-shell">
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:16px;">
        <div style="display:flex; align-items:center; gap:12px;">
          <button type="button" id="direct-back-btn" style="background:none; border:none; cursor:pointer; display:inline-flex;">${ICONS.arrowLeft}</button>
          <h1 style="margin:0; font-size:20px; font-weight:700;">${state.profile.username}</h1>
        </div>
        <button type="button" data-block="Nova mensagem" style="background:none; border:none; cursor:pointer; display:inline-flex;">${ICONS.newMessage}</button>
      </div>

      <input type="text" placeholder="Pergunte à Meta AI ou pesquise" id="direct-search-input"
        style="width:100%; padding:10px 16px; border-radius:999px; border:1px solid #E2E8F0; background:#F8FAFC; font-size:14px; margin-bottom:8px;" />

      <div class="notes-row">
        <div class="note-card" data-block="Adicionar story">
          <div class="note-bubble">Conte as novidades</div>
          <img src="${state.profile.profile_pic_url}" style="width:64px; height:64px; border-radius:50%; object-fit:cover; border:2px solid #E2E8F0;"/>
          <span style="font-size:11px; color:#64748B; margin-top:4px;">Sua nota</span>
        </div>
        ${NOTES_DATA.map((n, index) => {
          const person = notePeople[index] || { avatar: AVATAR_FALLBACKS[index % AVATAR_FALLBACKS.length] };
          return `
          <div class="note-card" data-block="Conversa">
            <div class="note-bubble">${n.note}</div>
            <img class="note-avatar" src="${person.avatar}" alt="${n.user}" onerror="this.onerror=null;this.src='${AVATAR_FALLBACKS[index % AVATAR_FALLBACKS.length]}'"/>
            <span style="font-size:11px; color:#334155; margin-top:4px;">${n.user}</span>
          </div>
        `;
        }).join("")}
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; margin:10px 0 12px;">
        <h2 style="margin:0; font-size:16px; font-weight:700;">Mensagens</h2>
        <button type="button" data-block="Pedidos" style="background:none; border:none; color:#0E82F8; font-weight:600; font-size:14px; cursor:pointer;">Pedidos (4)</button>
      </div>

      <div style="display:flex; flex-direction:column; gap:4px;">
        ${chats.map((c) => `
          <div class="chat-row" data-open-chat="${c.id}">
            <span class="gs-chat-list-avatar"><img src="${c.avatar}" alt="${c.name}"/></span>
            <div style="flex:1; min-width:0;">
              <div style="font-weight:${c.unread ? "700" : "500"}; font-size:14px;">${c.name}</div>
              <div style="font-size:13px; color:${c.unread ? "#0F172A" : "#64748B"}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${c.preview} • ${c.time}
              </div>
            </div>
            ${c.unread ? `<span style="width:8px; height:8px; border-radius:50%; background:#0E82F8;"></span>` : ""}
          </div>
        `).join("")}
      </div>
    </div>
  `;

  renderIgShell("direct", html);
  document.getElementById("direct-back-btn").addEventListener("click", () => navigate("/feed"));
  document.getElementById("direct-search-input").addEventListener("focus", () => openBlockedPopup("Meta AI"));
  appEl.querySelectorAll("[data-open-chat]").forEach((el) => {
    el.addEventListener("click", () => navigate(`/chat/${el.getAttribute("data-open-chat")}`));
  });
}

function renderChat() {
  startCountdown();
  const chats = getDirectChats();
  const chat = chats.find((c) => c.id === state.chatId) || chats[0];

  const ic = {
    phone: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
    video: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`,
    camera: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
    mic: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>`,
    gallery: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
    sticker: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>`,
    heart: `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`,
    play: `<svg width="14" height="14" viewBox="0 0 24 24" fill="#0b1014" style="margin-left:2px;"><polygon points="6,3 20,12 6,21"/></svg>`,
    pause: `<svg width="14" height="14" viewBox="0 0 24 24" fill="#0b1014"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`,
    eyeOff: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
    speakerOff: `<svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`
  };

  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));

  const miniAvatar = `<span class="gs-chat-mini-avatar"><img src="${chat.avatar}" alt=""></span>`;

  const dateDivider = (label) => `
    <div class="gs-day-divider"><span>${label}</span></div>
  `;

  const waveBars = (seed) => Array.from({ length: 36 })
    .map((_, i) => {
      const height = 5 + Math.round(Math.abs(Math.sin((i + seed) * 1.15)) * 17);
      return `<span style="height:${height}px;"></span>`;
    })
    .join("");

  const audioCard = ({ from, duration, seed = 1 }) => {
    const isMe = from === "me";
    const [minutes, seconds] = duration.split(":").map(Number);
    const total = Math.max(minutes * 60 + seconds, 1);
    const barsHtml = waveBars(seed);
    return `
      <div class="gs-chat-row ${isMe ? "me" : ""}">
        ${isMe ? "" : miniAvatar}
        <div class="gs-msg-stack ${isMe ? "me" : ""}">
          <div class="gs-audio-card ${isMe ? "me" : ""}" style="--dur:${total}s" data-duration="${total}" data-initial-dur="${duration}">
            <div class="gs-audio-main">
              <button type="button" class="gs-audio-play" aria-label="Reproduzir áudio">${ic.play}</button>
              <div class="gs-audio-wave">
                <div class="gs-audio-wave-base">${barsHtml}</div>
                <div class="gs-audio-wave-progress">${barsHtml}</div>
              </div>
              <span class="gs-audio-dur">${duration}</span>
            </div>
            <button type="button" class="gs-transcript">Ver transcrição</button>
          </div>
        </div>
      </div>
    `;
  };

  const textRow = ({ from, html, reaction = "" }) => {
    const isMe = from === "me";
    return `
      <div class="gs-chat-row ${isMe ? "me" : ""}">
        ${isMe ? "" : miniAvatar}
        <div class="gs-msg-stack ${isMe ? "me" : ""}">
          <div class="gs-chat-bubble ${isMe ? "me" : ""}">
            <span class="gs-chat-text">${html}</span>
          </div>
          ${reaction ? `<span class="gs-msg-reaction">${reaction}</span>` : ""}
        </div>
      </div>
    `;
  };

  const quotedRow = ({ from, label, quote, text }) => {
    const isMe = from === "me";
    return `
      <div class="gs-chat-row ${isMe ? "me" : ""}">
        ${isMe ? "" : miniAvatar}
        <div class="gs-msg-stack ${isMe ? "me" : ""}">
          <div class="gs-quoted ${isMe ? "me" : ""}">
            <span class="gs-quoted-label">${label}</span>
            <span class="gs-quoted-text">${quote}</span>
          </div>
          <div class="gs-chat-bubble ${isMe ? "me" : ""}">
            <span class="gs-chat-text">${text}</span>
          </div>
        </div>
      </div>
    `;
  };

  const photoCard = ({ from, showEye = true, reaction = "", locked = false }) => {
    const isMe = from === "me";
    return `
      <div class="gs-chat-row ${isMe ? "me" : ""}">
        ${isMe ? "" : miniAvatar}
        <div class="gs-photo-card ${isMe ? "me" : ""}" ${locked ? 'role="button" tabindex="0" data-chat-block="midia" aria-label="Ver foto bloqueada"' : ""}>
          <div class="gs-photo-bg"></div>
          ${showEye ? `<span class="gs-photo-eye">${ic.eyeOff}</span>` : ""}
          ${reaction ? `<span class="gs-photo-reaction">${reaction}</span>` : ""}
        </div>
      </div>
    `;
  };

  const bigEmoji = (emoji, from = "them") => {
    const isMe = from === "me";
    return `
      <div class="gs-chat-row ${isMe ? "me" : ""}">
        ${isMe ? "" : miniAvatar}
        <div class="gs-big-emoji">${emoji}</div>
      </div>
    `;
  };

  const profileFirstName = (() => {
    const raw = String(
      state.profile?.full_name || state.profile?.display_name || state.profile?.username || ""
    ).replace(/^@+/, "").trim();
    const token = raw.split(/[\s._-]+/).filter(Boolean)[0] || "";
    return token ? token.charAt(0).toLocaleUpperCase("pt-BR") + token.slice(1) : "";
  })();
  const finalMessage = profileFirstName
    ? `${escapeHtml(profileFirstName)} adivinha o que vc esqueceu aqui? kkkk`
    : "Ei, adivinha o que vc esqueceu aqui? kkkk";

  const history = `
    <div class="gs-chat-history-blur" aria-hidden="true">
      ${dateDivider("5 DIAS ATRÁS, 19:40")}
      ${textRow({ from: "them", html: "Oi, meu bem! Passando pra dizer que cheguei bem em casa e que já estou com saudade de você. Depois me conta como foi seu dia." })}
      ${audioCard({ from: "me", duration: "0:18", seed: 3 })}
      ${photoCard({ from: "them", showEye: true })}
      ${textRow({ from: "me", html: "😍🥰😘" })}
      ${textRow({ from: "them", html: "Nossa, que delícia! Fiquei com mais vontade ainda de te ver hoje." })}
      ${textRow({ from: "me", html: "Então deixa eu terminar as coisas por aqui e já te aviso, tá? A gente combina direitinho e eu passo aí pra te buscar.", reaction: "❤️" })}
      ${bigEmoji("❤️", "them")}
      ${photoCard({ from: "me", showEye: false })}
      ${audioCard({ from: "them", duration: "0:24", seed: 6 })}
      ${textRow({ from: "me", html: "Boa noite, meu amor" })}
      ${textRow({ from: "them", html: "Bom dia! Dormiu bem?" })}
      ${textRow({ from: "me", html: "Dormi sim, sonhei com você kkkk" })}
    </div>
  `;

  const mainMessages = `
    ${dateDivider("3 DIAS ATRÁS, 11:12")}
    ${textRow({ from: "them", html: "Oi minha delícia" })}
    ${textRow({ from: "me", html: "Oi amor da minha vidq" })}
    ${textRow({ from: "me", html: "vida*" })}
    ${textRow({ from: "me", html: "To com saudade" })}
    ${photoCard({ from: "them", showEye: true, reaction: "❤️", locked: true })}
    ${textRow({ from: "them", html: "Disso??" })}
    ${textRow({ from: "me", html: "😍😍😍😍😍😍" })}
    ${textRow({ from: "them", html: '<span class="gs-chat-text-blur">Eu tava pensando em você agora, sabia? Fiquei com vergonha de mandar isso.</span>' })}
    ${audioCard({ from: "me", duration: "0:11", seed: 11 })}
    ${textRow({ from: "them", html: 'em Alhandra <span class="gs-chat-text-blur">BoaVistaPaulista</span>' })}
    ${textRow({ from: "me", html: "Dboa, amanhã ou depois de amanhã", reaction: "👍" })}
    ${dateDivider("ONTEM, 21:34")}
    ${textRow({ from: "them", html: "Amor" })}
    ${textRow({ from: "them", html: "Ta podendo falar?" })}
    ${quotedRow({ from: "me", label: "Você respondeu", quote: "Amor", text: "Oii bb" })}
    ${textRow({ from: "them", html: 'Perai que <span class="gs-chat-text-blur">a minha mãe tá aqui do lado</span>' })}
    ${textRow({ from: "me", html: "kkkkkkkkk" })}
    ${textRow({ from: "them", html: "🦌🦌🦌 kkkk", reaction: "😂" })}
    ${textRow({ from: "them", html: 'Tô em Alhandra aqui. já, só pra avisar <span class="gs-chat-text-blur">que cheguei bem</span>', reaction: "❤️" })}
    ${bigEmoji("❤️", "them")}
    ${textRow({ from: "me", html: "Tá aonde" })}
    ${textRow({ from: "me", html: "Na sua prima?" })}
    ${quotedRow({ from: "them", label: "respondeu a você", quote: "Na sua prima?", text: "Não" })}
    ${textRow({ from: "them", html: 'Casa de <span class="gs-chat-text-blur">uma amiga minha</span>' })}
    ${textRow({ from: "me", html: "Tá bom 🥰" })}
    ${textRow({ from: "me", html: 'Vou <span class="gs-chat-text-blur">chegar daqui a pouco</span>', reaction: "❤️" })}
    ${audioCard({ from: "them", duration: "0:32", seed: 16 })}
    ${audioCard({ from: "them", duration: "0:07", seed: 21 })}
    ${textRow({ from: "me", html: "Pode deixar" })}
    ${bigEmoji("❤️", "them")}
    ${dateDivider("22:02")}
    ${textRow({ from: "them", html: finalMessage })}
  `;

  appEl.innerHTML = `
    <div class="gs-chat">
      <header class="gs-chat-top">
        <button type="button" id="chat-back-btn" class="gs-chat-back" aria-label="Voltar">${ICONS.arrowLeft}</button>
        <span class="gs-chat-avatar-wrap">
          <img class="gs-chat-avatar" src="${chat.avatar}" alt="${chat.name}">
        </span>
        <div class="gs-chat-user">
          <div class="gs-chat-name">${chat.name}</div>
          <div class="gs-chat-status">Online há 13 h</div>
        </div>
        <div class="gs-chat-actions">
          <button type="button" data-block="Chamada de voz" aria-label="Ligar">${ic.phone}</button>
          <button type="button" data-block="Chamada de vídeo" aria-label="Chamada de vídeo">${ic.video}</button>
        </div>
      </header>

      <div id="chat-messages" class="gs-chat-messages">
        ${history}
        ${mainMessages}
      </div>

      <div class="gs-chat-inputwrap">
        <div id="gs-chat-inputbar" class="gs-chat-inputbar">
          <button type="button" class="gs-chat-camera" data-block="Câmera" aria-label="Câmera">${ic.camera}</button>
          <input id="chat-msg-input" class="gs-chat-input" type="text" placeholder="Mensagem..." autocomplete="off" readonly />
          <div class="gs-chat-inputicons">
            <button type="button" data-block="Mensagem de voz" aria-label="Microfone">${ic.mic}</button>
            <button type="button" data-block="Galeria" aria-label="Galeria">${ic.gallery}</button>
            <button type="button" data-block="Figurinhas" aria-label="Figurinha">${ic.sticker}</button>
            <button type="button" id="chat-send-btn" aria-label="Enviar">${ic.heart}</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const openChatVip = () => {
    const old = document.getElementById("chat-vip-root");
    if (old) old.remove();
    const root = document.createElement("div");
    root.id = "chat-vip-root";
    root.innerHTML = `
      <div class="chat-vip-backdrop"></div>
      <div class="chat-vip-modal" role="dialog" aria-modal="true" aria-labelledby="chat-vip-title">
        ${renderKrakenBrand("kraken-brand--wordmark")}
        <h3 id="chat-vip-title">⚠️ Ação bloqueada</h3>
        <p>Seja um membro VIP do KRAKENSPY para ter acesso a esta ação</p>
        <button type="button" id="chat-vip-cta">Adquirir Acesso VIP</button>
      </div>
    `;
    document.body.appendChild(root);
    root.querySelector(".chat-vip-backdrop").addEventListener("click", () => root.remove());
    root.querySelector("#chat-vip-cta").addEventListener("click", () => {
      root.remove();
      navigate("/cta");
    });
  };

  const showVolumePopup = () => {
    const old = document.getElementById("gs-volume-popup");
    if (old) old.remove();
    const root = document.createElement("div");
    root.id = "gs-volume-popup";
    root.className = "gs-volume-popup";
    const dots = Array.from({ length: 16 }, () => "<span></span>").join("");
    root.innerHTML = `
      <div class="gs-volume-card">
        <div class="gs-volume-text">Seja membro VIP do KRAKENSPY para liberar o volume</div>
        <div class="gs-volume-icon">${ic.speakerOff}</div>
        <div class="gs-volume-dots">${dots}</div>
      </div>
    `;
    document.body.appendChild(root);
    requestAnimationFrame(() => root.classList.add("is-visible"));
    setTimeout(() => {
      root.classList.remove("is-visible");
      setTimeout(() => root.remove(), 220);
    }, 2500);
  };

  document.getElementById("chat-back-btn").addEventListener("click", () => navigate("/direct"));

  appEl.querySelectorAll("[data-block]").forEach((el) => {
    el.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openChatVip();
    });
  });

  appEl.querySelectorAll("[data-chat-block]").forEach((el) => {
    el.addEventListener("click", openChatVip);
    el.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openChatVip();
      }
    });
  });

  appEl.querySelectorAll(".gs-audio-play").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      const card = btn.closest(".gs-audio-card");
      if (!card) return;
      const isPlaying = card.classList.contains("is-playing");
      const duration = parseFloat(card.style.getPropertyValue("--dur")) || 10;
      const durSpan = card.querySelector(".gs-audio-dur");
      const initialText = card.getAttribute("data-initial-dur") || durSpan.textContent;

      if (isPlaying) {
        card.classList.remove("is-playing");
        btn.innerHTML = ic.play;
        if (card._audioTimer) clearTimeout(card._audioTimer);
        if (card._countdownInterval) clearInterval(card._countdownInterval);
        durSpan.textContent = initialText;
      } else {
        card.classList.add("is-playing");
        btn.innerHTML = ic.pause;
        showVolumePopup();

        let timeLeft = duration;
        if (card._countdownInterval) clearInterval(card._countdownInterval);
        card._countdownInterval = setInterval(() => {
          timeLeft -= 1;
          if (timeLeft <= 0) {
            clearInterval(card._countdownInterval);
          }
          const m = Math.floor(Math.max(timeLeft, 0) / 60);
          const s = Math.floor(Math.max(timeLeft, 0) % 60);
          durSpan.textContent = `${m}:${s < 10 ? '0' : ''}${s}`;
        }, 1000);

        if (card._audioTimer) clearTimeout(card._audioTimer);
        card._audioTimer = setTimeout(() => {
          card.classList.remove("is-playing");
          btn.innerHTML = ic.play;
          durSpan.textContent = initialText;
          if (card._countdownInterval) clearInterval(card._countdownInterval);
        }, duration * 1000);
      }
    });
  });

  appEl.querySelectorAll(".gs-transcript").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (btn.dataset.done) return;
      btn.dataset.done = "1";
      btn.disabled = true;
      btn.classList.add("is-error");
      btn.textContent = "Não foi possível transcrever a mensagem. Requer acesso VIP";
    });
  });

  const inputBar = document.getElementById("gs-chat-inputbar");
  const sendBtn = document.getElementById("chat-send-btn");
  const input = document.getElementById("chat-msg-input");
  inputBar.addEventListener("click", (event) => {
    if (event.target.closest("[data-block]") || event.target.closest("#chat-send-btn")) return;
    openChatVip();
  });
  sendBtn.addEventListener("click", (event) => {
    event.preventDefault();
    openChatVip();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      openChatVip();
    }
  });

  const messagesEl = document.getElementById("chat-messages");
  const scrollToEnd = () => {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  };
  requestAnimationFrame(() => {
    scrollToEnd();
    requestAnimationFrame(scrollToEnd);
  });

  let scrollArmed = true;
  messagesEl.addEventListener("scroll", () => {
    if (messagesEl.scrollTop > 240) {
      scrollArmed = true;
    } else if (messagesEl.scrollTop <= 180 && scrollArmed) {
      scrollArmed = false;
      openChatVip();
    }
  });
}

/* =========================================================
   NOTIFICATIONS VIEW
   ========================================================= */
function renderNotifications() {
  const html = `
    <div class="direct-shell">
      <div style="display:flex; align-items:center; gap:12px; margin-bottom:18px;">
        <button type="button" id="notif-back-btn" style="background:none; border:none; font-size:20px; cursor:pointer;">←</button>
        <h1 style="margin:0; font-size:20px; font-weight:700;">Notificações</h1>
      </div>
      <div style="display:flex; flex-direction:column; gap:12px;">
        ${CHATS_DATA.map((c) => `
          <div class="chat-row" data-block="Notificações" style="border:1px solid #F1F5F9;">
            <img src="${c.avatar}" style="width:44px; height:44px; border-radius:50%;"/>
            <div style="flex:1; font-size:13px;">
              <strong>${c.name}</strong> interagiu com @${state.profile.username} • <span style="color:#64748B;">${c.time}</span>
            </div>
            <span style="font-size:12px; color:#0E82F8; font-weight:600;">Ver</span>
          </div>
        `).join("")}
      </div>
    </div>
  `;
  renderIgShell("notifications", html);
  document.getElementById("notif-back-btn").addEventListener("click", () => navigate("/feed"));
}

/* =========================================================
   CTA VIP PAGE (/cta)
   ========================================================= */
function renderCTA() {
  const p = state.profile || {
    username: "felipeamorim",
    full_name: "Felipe Miranda Amorim",
    profile_pic_url: "./assets/avatars/avatar-1.jpg",
    media_count: 142,
    follower_count: 971,
    following_count: 1618,
    biography: "Católico, Pós-Graduado em Teologia Sistemática e Pós-Graduando em Apologética Católica. Devoto da Santíssima Virgem Maria e do Glorioso São José."
  };
  const profileName = p.full_name || p.username || "Felipe Miranda Amorim";
  const firstName = profileName.split(" ")[0];
  const profileUsername = p.username || "felipeamorim";
  const profileAvatar = p.profile_pic_url || "./assets/avatars/avatar-1.jpg";
  const profileBio = p.biography || "Católico, Pós-Graduado em Teologia Sistemática...";

  const mediaArts = [
    "./assets/media-0.jpg",
    "./assets/media-1.jpg",
    "./assets/media-2.jpg",
    "./assets/media-3.jpg",
    "./assets/media-4.jpg",
    "./assets/media-5.jpg",
    "./assets/media-6.jpg"
  ];

  const svgIcons = {
    media: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0B66FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`,
    location: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0B66FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
    eye: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0B66FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
    chat: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0B66FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`
  };

  const arrowDown = `<div style="display:flex; justify-content:center; margin:6px 0;"><div style="width:32px; height:32px; border-radius:50%; background:#EFF6FF; color:#0B66FF; font-weight:800; font-size:16px; border:1px solid #BFDBFE; display:flex; align-items:center; justify-content:center; box-shadow:0 2px 8px rgba(11,102,255,0.12);">↓</div></div>`;

  appEl.innerHTML = `
    <div class="kraken-cta" style="background:#010409; color:#FFFFFF; min-height:100vh; padding:24px 16px 80px; font-family:inherit;">
      ${renderOceanBackdrop()}
      <div style="max-width:480px; margin:0 auto; display:flex; flex-direction:column; gap:16px;">

        <!-- Header Logo & Title -->
        <div style="text-align:center;">
          ${renderKrakenBrand()}
          <h1 style="font-size:22px; font-weight:800; line-height:1.3; color:#0f172a; margin:0;">
            A maior ferramenta<br/>de <span style="color:#0B66FF;">Investigação</span> do Brasil
          </h1>
        </div>

        <!-- Target Profile Card -->
        <div style="background:#FFFFFF; border:2px solid #BFDBFE; border-radius:20px; padding:18px; box-shadow:0 10px 30px rgba(11,102,255,0.06);">
          <div style="display:flex; align-items:flex-start; gap:14px; margin-bottom:12px;">
            <img src="${profileAvatar}" alt="${profileName}" style="width:60px; height:60px; border-radius:50%; object-fit:cover; border:2px solid #0B66FF; flex-shrink:0;"/>
            <div style="min-width:0; flex:1;">
              <h2 style="font-size:15px; font-weight:700; margin:0 0 2px; color:#0f172a; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${profileName}</h2>
              <p style="font-size:13px; color:#64748B; margin:0 0 10px;">@${profileUsername}</p>
              <div style="display:flex; gap:16px; font-size:12px; color:#334155;">
                <span><strong style="color:#0f172a;">${formatCountPtBR(p.media_count ?? 0)}</strong> posts</span>
                <span><strong style="color:#0f172a;">${formatCountPtBR(p.follower_count ?? 0)}</strong> seguidores</span>
                <span><strong style="color:#0f172a;">${formatCountPtBR(p.following_count ?? 0)}</strong> seguindo</span>
              </div>
            </div>
          </div>
          <p style="font-size:12.5px; color:#475569; margin:0; line-height:1.45; border-top:1px solid #F1F5F9; padding-top:10px;">${profileBio}</p>
        </div>

        <!-- Analysis Complete Badge -->
        <div style="background:#EFF6FF; border:1px solid #BFDBFE; border-radius:14px; padding:14px; text-align:center; color:#1E40AF; font-size:13px; font-weight:600; line-height:1.4;">
          <strong>Análise 100% finalizada! 🥳</strong><br/>
          Adquira seu acesso VIP e tenha acesso imediatamente a:
        </div>

        ${arrowDown}

        <!-- Block 1: Veja Mídias (5 mídias censuradas) -->
        <div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:20px; padding:20px; box-shadow:0 4px 16px rgba(0,0,0,0.04);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
            ${svgIcons.media}
            <h3 style="font-size:16px; font-weight:700; margin:0; color:#0f172a;">Veja Mídias de ${firstName}</h3>
          </div>
          <p style="font-size:13px; color:#64748B; margin:0 0 16px;">Veja todas as mídias recebidas e enviadas, incluindo itens apagados.</p>
          <div class="kraken-media-grid">
            ${mediaArts.slice(0, 5).map((src, index) => `
              <button type="button" class="kraken-media-tile" aria-label="Ver mídia ${index + 1} bloqueada" data-block="Ver mídia bloqueada">
                <img src="${src}" alt="Mídia" style="width:100%; height:100%; object-fit:cover; filter:blur(12px) brightness(0.6);"/>
                <div style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:#ffffff;">${ICONS.lock}</div>
              </button>
            `).join("")}
          </div>
        </div>

        ${arrowDown}

        <!-- Block 2: Localização em tempo real -->
        <div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:20px; padding:20px; box-shadow:0 4px 16px rgba(0,0,0,0.04);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
            ${svgIcons.location}
            <h3 style="font-size:16px; font-weight:700; margin:0; color:#0f172a;">Localização em tempo real</h3>
          </div>
          <p style="font-size:13px; color:#64748B; margin:0 0 16px;">Veja onde ${firstName} está agora, e os últimos locais por onde passou.</p>
          <div class="kraken-map" style="position:relative; height:160px; border-radius:14px; overflow:hidden; display:flex; align-items:center; justify-content:center;">
            <div style="position:absolute; inset:0; opacity:0.35; background-image: radial-gradient(#64748b 1px, transparent 1px); background-size: 16px 16px;"></div>
            <div style="position:relative; z-index:2; display:flex; flex-direction:column; align-items:center; gap:6px;">
              <div style="width:44px; height:44px; border-radius:50%; border:3px solid #0B66FF; overflow:hidden; box-shadow:0 4px 12px rgba(0,0,0,0.3);">
                <img src="${profileAvatar}" style="width:100%; height:100%; object-fit:cover;" alt=""/>
              </div>
              <div style="background:#0f172a; color:#fff; padding:4px 12px; border-radius:99px; font-size:11.5px; font-weight:600; box-shadow:0 2px 8px rgba(0,0,0,0.2);">
                Localização Atual • @${profileUsername}
              </div>
            </div>
          </div>
          <button type="button" style="width:100%; margin-top:14px; background:#0B66FF; color:#fff; border:none; border-radius:12px; padding:12px; font-size:14px; font-weight:700; cursor:pointer;" data-block="Ver localização">Ver localização</button>
        </div>

        ${arrowDown}

        <!-- Block 3: Stories e posts ocultos -->
        <div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:20px; padding:20px; box-shadow:0 4px 16px rgba(0,0,0,0.04);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
            ${svgIcons.eye}
            <h3 style="font-size:16px; font-weight:700; margin:0; color:#0f172a;">Stories e posts ocultos</h3>
          </div>
          <p style="font-size:13px; color:#64748B; margin:0 0 16px;">Veja stories de "Melhores Amigos" e posts que ${firstName} ocultou de você.</p>
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
            <div style="aspect-ratio: 9 / 16; width: 100%; border-radius:14px; background:#1e293b; position:relative; overflow:hidden; cursor:pointer;" data-block="Stories ocultos">
              <img src="./assets/media-5.jpg" style="width:100%; height:100%; object-fit:cover; filter:blur(12px) brightness(0.6);" alt=""/>
              <div style="position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; color:#fff;">
                ${ICONS.lock}
                <span style="font-size:12px; font-weight:600; background:rgba(0,0,0,0.5); padding:3px 8px; border-radius:6px;">Conteúdo restrito</span>
              </div>
            </div>
            <div style="aspect-ratio: 9 / 16; width: 100%; border-radius:14px; background:#1e293b; position:relative; overflow:hidden; cursor:pointer;" data-block="Posts ocultos">
              <img src="./assets/media-6.jpg" style="width:100%; height:100%; object-fit:cover; filter:blur(12px) brightness(0.6);" alt=""/>
              <div style="position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; color:#fff;">
                ${ICONS.lock}
                <span style="font-size:12px; font-weight:600; background:rgba(0,0,0,0.5); padding:3px 8px; border-radius:6px;">Conteúdo restrito</span>
              </div>
            </div>
          </div>
        </div>

        ${arrowDown}

        <!-- Block 4: Mensagens do Direct -->
        <div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:20px; padding:20px; box-shadow:0 4px 16px rgba(0,0,0,0.04);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
            ${svgIcons.chat}
            <h3 style="font-size:16px; font-weight:700; margin:0; color:#0f172a;">Mensagens suspeitas</h3>
          </div>
          <p style="font-size:13px; color:#64748B; margin:0 0 16px;">Veja literalmente todas as mensagens de ${firstName}, incluindo mensagens temporárias.</p>
          <div style="background:#0b1014; border:1px solid rgba(255,255,255,0.08); border-radius:16px; padding:12px; display:flex; flex-direction:column; gap:10px; cursor:pointer; overflow:hidden;" data-block="Mensagens do Direct">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.06);">
              <div style="display:flex; align-items:center; gap:10px; flex:1;">
                <img src="${profileAvatar}" style="width:34px; height:34px; border-radius:50%; object-fit:cover; border:1px solid rgba(255,255,255,0.2);" alt=""/>
                <div>
                  <div style="font-size:13px; font-weight:700; color:#ffffff;">${firstName}</div>
                  <div style="font-size:11px; color:#22c55e; display:flex; align-items:center; gap:4px;"><span style="width:5px; height:5px; background:#22c55e; border-radius:50%; display:inline-block;"></span> Online</div>
                </div>
              </div>
              <div style="font-size:11px; color:#3b82f6; font-weight:600; background:rgba(59,130,246,0.15); padding:3px 8px; border-radius:6px;">VIP</div>
            </div>
            <div style="display:flex; flex-direction:column; gap:8px; padding:4px 0; font-size:13px;">
              <div style="display:flex; align-items:flex-end; gap:6px; animation: chat-msg-pop 0.4s ease-out;">
                <div style="max-width:80%; padding:8px 12px; border-radius:14px; border-bottom-left-radius:4px; background:#262626; color:#f5f5f5; line-height:1.35;">
                  <span class="kraken-censored">Oi, tudo bem? Tava te procurando... confidencial</span>
                </div>
              </div>
              <div style="display:flex; align-items:flex-end; gap:6px; flex-direction:row-reverse; animation: chat-msg-pop 0.5s ease-out 0.2s both;">
                <div style="max-width:80%; padding:8px 12px; border-radius:14px; border-bottom-right-radius:4px; background:#5851db; color:#ffffff; line-height:1.35;">
                  <span class="kraken-censored">Vi que você saiu ontem à noite. Onde foi?</span>
                </div>
              </div>
              <div style="display:flex; align-items:flex-end; gap:6px; animation: chat-msg-pop 0.5s ease-out 0.4s both;">
                <div style="max-width:80%; padding:8px 12px; border-radius:14px; border-bottom-left-radius:4px; background:#262626; color:#f5f5f5; line-height:1.35; display:flex; align-items:center; gap:6px;">
                  <span style="font-style:italic; color:#a8a8a8;">Digitando mensagem...</span>
                  <span class="typing-dots" style="display:inline-flex; gap:2px;">
                    <span style="width:4px; height:4px; background:#a8a8a8; border-radius:50%; animation: bounce 1s infinite;"></span>
                    <span style="width:4px; height:4px; background:#a8a8a8; border-radius:50%; animation: bounce 1s infinite 0.2s;"></span>
                    <span style="width:4px; height:4px; background:#a8a8a8; border-radius:50%; animation: bounce 1s infinite 0.4s;"></span>
                  </span>
                </div>
              </div>
            </div>
            <div style="background:#1a2332; border:1px solid rgba(59,130,246,0.3); border-radius:10px; padding:10px; text-align:center; color:#3b82f6; font-size:12px; font-weight:700;">
              🔓 Clique para desbloquear todas as conversas do Direct
            </div>
          </div>
        </div>

        ${arrowDown}

        <!-- Checkout Offer Card -->
        <div style="background:#FFFFFF; border:2px solid #0B66FF; border-radius:24px; padding:24px; box-shadow:0 16px 40px rgba(11,102,255,0.12); text-align:center;" id="cta-pricing-box">
          ${renderKrakenBrand("kraken-brand--wordmark")}
          <h3 style="font-size:16.5px; font-weight:700; color:#0f172a; margin:0 0 16px; line-height:1.4;">
            Com o KRAKENSPY você vai ter acesso completo ao Instagram de ${firstName} por apenas:
          </h3>

          <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:16px; padding:18px; margin-bottom:20px; position:relative;">
            <div class="kraken-off" style="position:absolute; top:-11px; right:18px; color:#fff; font-size:11px; font-weight:800; padding:3px 10px; border-radius:99px; text-transform:uppercase;">OFF</div>
            <div style="font-size:13px; text-decoration:line-through; color:#94A3B8; margin-bottom:4px;">De R$ 279,90 por</div>
            <div style="font-size:38px; font-weight:900; color:#0B66FF; line-height:1; margin-bottom:6px;">R$ 47<span style="font-size:20px; font-weight:700;">,00</span></div>
            <div style="display:flex; justify-content:center; gap:12px; font-size:11.5px; color:#64748B; font-weight:600; margin-top:8px;">
              <span>✓ Pagamento único</span>
              <span>✓ Acesso imediato</span>
              <span>✓ 100% Seguro</span>
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:10px; text-align:left; margin-bottom:20px; font-size:13.5px; color:#334155;">
            <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:10px 12px; display:flex; align-items:center; gap:8px;">
              <span style="color:#0B66FF; font-weight:800;">✓</span> Todas as mensagens do direct de ${firstName}
            </div>
            <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:10px 12px; display:flex; align-items:center; gap:8px;">
              <span style="color:#0B66FF; font-weight:800;">✓</span> Todas as fotos sem censura (incluindo apagadas)
            </div>
            <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:10px 12px; display:flex; align-items:center; gap:8px;">
              <span style="color:#0B66FF; font-weight:800;">✓</span> Localização em tempo real e locais que esteve
            </div>
            <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:10px 12px; display:flex; align-items:center; gap:8px;">
              <span style="color:#0B66FF; font-weight:800;">✓</span> Alerta sempre que ${firstName} interagir com alguém
            </div>
            <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:10px 12px; display:flex; align-items:center; gap:8px;">
              <span style="color:#0B66FF; font-weight:800;">✓</span> 2 bônus surpresa avaliados em R$ 120,00
            </div>
          </div>

          <button type="button" id="cta-checkout-btn" style="width:100%; background:#0B66FF; color:#fff; border:none; border-radius:16px; padding:16px; font-size:16px; font-weight:800; cursor:pointer; box-shadow:0 8px 24px rgba(11,102,255,0.35); transition:transform 0.1s ease;">
            Acessar tudo agora mesmo
            <div style="font-size:11px; font-weight:500; opacity:0.9; margin-top:2px;">Acesso liberado em até 2 minutos</div>
          </button>
        </div>

        ${arrowDown}

        <!-- Testimonials -->
        <div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:20px; padding:20px;">
          <h3 style="font-size:16px; font-weight:700; text-align:center; margin:0 0 14px; color:#0f172a;">Veja o que falam as pessoas que usam o KRAKENSPY</h3>
          <div class="kraken-testimonials" aria-label="Depoimentos" tabindex="0">
            ${CTA_TESTIMONIALS.map((testimonial) => `
              <article class="kraken-testimonial">
                <strong>${testimonial.name}</strong>
                <p class="kraken-stars" aria-label="5 de 5 estrelas">★★★★★</p>
                <p>${testimonial.text}</p>
              </article>
            `).join("")}
          </div>
          <div class="kraken-carousel-controls">
            <button type="button" data-testimonial-step="-1" aria-label="Depoimento anterior">←</button>
            <span>Deslize para ver mais</span>
            <button type="button" data-testimonial-step="1" aria-label="Próximo depoimento">→</button>
          </div>
        </div>

        <!-- Warning Notice Banner -->
        <div style="background:#FFFBEB; border:1px solid #FDE68A; border-radius:14px; padding:12px 14px; display:flex; align-items:flex-start; gap:10px; color:#92400E; font-size:12px; line-height:1.4;">
          <span style="font-size:16px;">⚠️</span>
          <span>As informações acessadas são extremamente sensíveis. Use com responsabilidade.</span>
        </div>

        <!-- FAQ -->
        <div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:20px; padding:20px;">
          <h3 style="font-size:16px; font-weight:700; text-align:center; margin:0 0 14px; color:#0f172a;">Perguntas Frequentes</h3>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${CTA_FAQS.map((f, idx) => `
              <div style="border:1px solid #E2E8F0; border-radius:12px; overflow:hidden; background:#F8FAFC;">
                <button type="button" class="cta-faq-new-btn" data-faq="${idx}" aria-expanded="false" aria-controls="faq-ans-${idx}" style="width:100%; padding:14px; background:none; border:none; display:flex; justify-content:space-between; align-items:center; text-align:left; font-weight:700; font-size:13px; color:#0f172a; cursor:pointer;">
                  <span>${f.q}</span>
                  <span style="font-size:16px; color:#0B66FF;" id="faq-icon-${idx}">+</span>
                </button>
                <div class="hidden" id="faq-ans-${idx}" style="padding:0 14px 14px; font-size:12.5px; color:#475569; line-height:1.45;">
                  ${f.a}
                </div>
              </div>
            `).join("")}
          </div>
        </div>

        <!-- Guarantee Footer -->
        <div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:20px; padding:20px; text-align:center;">
          <div style="display:flex; justify-content:center; margin-bottom:8px; color:#10B981;">🛡️</div>
          <h4 style="font-size:15px; font-weight:700; margin:0 0 6px; color:#0f172a;">Garantia de 30 Dias</h4>
          <p style="font-size:12.5px; color:#64748B; margin:0 0 16px; line-height:1.4;">Teste sem risco! Se não gostar ou por algum motivo não se adaptar, devolvemos 100% do seu dinheiro.</p>
          <p class="kraken-secure">✓ Compra 100% Segura</p>
          <button type="button" id="cta-back-feed-btn" style="background:#F1F5F9; color:#0B66FF; border:1px solid #CBD5E1; border-radius:12px; padding:10px 16px; font-size:13px; font-weight:600; cursor:pointer;">← Voltar para a Prévia</button>
        </div>

      </div>
    </div>
  `;

  document.getElementById("cta-checkout-btn").addEventListener("click", () => {
    alert("Modo demonstração local: checkout simulado para @" + profileUsername + ".");
  });
  document.getElementById("cta-back-feed-btn").addEventListener("click", () => navigate("/feed"));
  appEl.querySelectorAll("[data-testimonial-step]").forEach((button) => {
    button.addEventListener("click", () => {
      const track = appEl.querySelector(".kraken-testimonials");
      track.scrollBy({ left: Number(button.dataset.testimonialStep) * (track.clientWidth + 12), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    });
  });

  appEl.querySelectorAll("[data-block]").forEach((el) => {
    el.addEventListener("click", () => openBlockedPopup(el.getAttribute("data-block")));
  });

  appEl.querySelectorAll("[data-faq]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = btn.getAttribute("data-faq");
      const ans = document.getElementById(`faq-ans-${idx}`);
      const icon = document.getElementById(`faq-icon-${idx}`);
      ans.classList.toggle("hidden");
      btn.setAttribute("aria-expanded", String(!ans.classList.contains("hidden")));
      icon.textContent = ans.classList.contains("hidden") ? "+" : "×";
    });
  });
}

/* =========================================================
   ROUTER DISPATCH
   ========================================================= */
function render() {
  clearCleanups();
  if (state.route === "/analisar") renderProfileSearch();
  else if (state.route === "/feed") renderFeed();
  else if (state.route === "/direct") renderDirect();
  else if (state.route === "/chat") renderChat();
  else if (state.route === "/notifications") renderNotifications();
  else if (state.route === "/cta") renderCTA();
  else renderHome();
}

window.addEventListener("hashchange", () => {
  parseHashRoute();
  render();
});

parseHashRoute();
renderAgeGateIfNeeded();
render();
