// Utilitários e dados simulados fiéis à captura do GhostSpy

export function formatCountPtBR(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(".", ",") + " mi";
  if (n >= 1e5) return Math.floor(n / 1e3) + " mil";
  if (n >= 11e3) return (n / 1e3).toFixed(1).replace(".", ",") + " mil";
  return Number(n || 0).toLocaleString("pt-BR");
}

export function maskUsername(username) {
  if (!username) return "use*****";
  const clean = username.replace(/^@+/, "");
  const prefix = clean.slice(0, 3);
  return `${prefix}*****`;
}

export function getWeekdayPtBR() {
  return ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"][new Date().getDay()];
}

export function makeAvatarSvg(initials, c1 = "#0E82F8", c2 = "#0D54A3") {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><text x="50" y="57" text-anchor="middle" font-family="Inter,sans-serif" font-weight="700" font-size="34" fill="#fff">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function makePostArtwork(label, c1, c2, accent) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 750"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="50%" stop-color="${c2}"/><stop offset="100%" stop-color="${accent}"/></linearGradient></defs><rect width="600" height="750" fill="url(#bg)"/><circle cx="460" cy="180" r="140" fill="rgba(255,255,255,0.14)"/><circle cx="150" cy="590" r="170" fill="rgba(255,255,255,0.10)"/><rect x="60" y="290" width="480" height="170" rx="26" fill="rgba(15,23,42,0.35)"/><text x="300" y="370" text-anchor="middle" font-family="Inter,sans-serif" font-weight="700" font-size="28" fill="#FFFFFF">${label}</text><text x="300" y="410" text-anchor="middle" font-family="Inter,sans-serif" font-weight="500" font-size="16" fill="rgba(255,255,255,0.8)">Prévia exclusiva GhostSpy</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function buildProfileForUsername(rawUsername) {
  const username = rawUsername.trim().replace(/^@+/, "").toLowerCase();
  if (username === "instagram") {
    return {
      username: "instagram",
      full_name: "Instagram",
      biography: "Discover what's new on Instagram 🔎✨",
      media_count: 8662,
      follower_count: 684200000,
      following_count: 181,
      is_verified: true,
      is_private: false,
      profile_pic_url: makeAvatarSvg("IG", "#f09433", "#bc1888")
    };
  }
  const seed = username.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const photoPool = [
    "ana", "pedro", "zimme", "juliana", "lucas", "maria",
    "rafael", "beatriz", "camila", "thiago", "larissa", "gabriel"
  ];
  return {
    username,
    full_name: username.charAt(0).toUpperCase() + username.slice(1).replace(/[._]/g, " "),
    biography: "✨ Vivendo momentos | 📍 Brasil\n🔒 Conta analisada via GhostSpy",
    media_count: 42 + (seed % 280),
    follower_count: 1240 + (seed * 37) % 48500,
    following_count: 180 + (seed * 13) % 850,
    is_verified: false,
    is_private: seed % 3 === 0,
    profile_pic_url: `./assets/avatars/${photoPool[seed % photoPool.length]}.jpg`
  };
}

export const STORIES_DATA = [
  { id: "own", displayName: "Seu story", isOwn: true, avatar: "./assets/avatars/ana.jpg" },
  { id: "s1", displayName: "zimme***", isCloseFriend: true, avatar: "./assets/avatars/zimme.jpg" },
  { id: "s2", displayName: "ju.mora***", isCloseFriend: true, avatar: "./assets/avatars/juliana.jpg" },
  { id: "s3", displayName: "bea.cos***", isCloseFriend: true, avatar: "./assets/avatars/beatriz.jpg" },
  { id: "s4", displayName: "lucas_ol***", isCloseFriend: false, avatar: "./assets/avatars/lucas.jpg" },
  { id: "s5", displayName: "camila_***", isCloseFriend: false, avatar: "./assets/avatars/camila.jpg" },
  { id: "s6", displayName: "ana.cl***", isCloseFriend: false, avatar: "./assets/avatars/ana.jpg" },
  { id: "s7", displayName: "pedro_***", isCloseFriend: false, avatar: "./assets/avatars/pedro.jpg" },
  { id: "s8", displayName: "rafa***", isCloseFriend: false, avatar: "./assets/avatars/rafael.jpg" }
];

export const SUGGESTIONS_DATA = [
  { username: "zimme***", subtitle: "Seguido(a) por alguém", avatar: "./assets/avatars/zimme.jpg" },
  { username: "ju.mora***", subtitle: "Seguido(a) por alguém", avatar: "./assets/avatars/juliana.jpg" },
  { username: "pedro_***", subtitle: "Seguido(a) por alguém", avatar: "./assets/avatars/pedro.jpg" },
  { username: "ana.cl***", subtitle: "Seguido(a) por alguém", avatar: "./assets/avatars/ana.jpg" },
  { username: "lucas_ol***", subtitle: "Seguido(a) por alguém", avatar: "./assets/avatars/lucas.jpg" }
];

// Reserva de pessoas com fotos reais em cache local. Usada apenas quando a
// coleta pública não devolve gente suficiente; nunca gera círculos de iniciais.
export const RELATED_FALLBACK_DATA = [
  { username: "ana.cl***", avatar: "./assets/avatars/ana.jpg" },
  { username: "pedro_***", avatar: "./assets/avatars/pedro.jpg" },
  { username: "zimme***", avatar: "./assets/avatars/zimme.jpg" },
  { username: "ju.mora***", avatar: "./assets/avatars/juliana.jpg" },
  { username: "lucas_ol***", avatar: "./assets/avatars/lucas.jpg" },
  { username: "mari.edu***", avatar: "./assets/avatars/maria.jpg" },
  { username: "rafa***", avatar: "./assets/avatars/rafael.jpg" },
  { username: "bea.cos***", avatar: "./assets/avatars/beatriz.jpg" },
  { username: "camila_***", avatar: "./assets/avatars/camila.jpg" },
  { username: "thiago***", avatar: "./assets/avatars/thiago.jpg" },
  { username: "lari***", avatar: "./assets/avatars/larissa.jpg" },
  { username: "gabriel_***", avatar: "./assets/avatars/gabriel.jpg" }
];

export function getPostsForProfile(profile) {
  const masked = maskUsername(profile.username);
  return [
    {
      id: "p1",
      author: masked,
      verified: profile.is_verified,
      avatar: profile.profile_pic_url,
      media: makePostArtwork("Vídeo em Destaque #InTheMoment", "#ec4899", "#a855f7", "#3b82f6"),
      isVideo: true,
      likes: 56700,
      comments: 2444,
      reposts: 8,
      shares: 2,
      caption: "This chapter in three words? “Unforgettable, iconic and pure magic” ✨",
      time: "Agora"
    },
    {
      id: "p2",
      author: masked,
      verified: profile.is_verified,
      avatar: profile.profile_pic_url,
      media: makePostArtwork("Bastidores & Reels Exclusivos", "#0ea5e9", "#2563eb", "#1e1b4b"),
      isVideo: true,
      likes: 553600,
      comments: 5343,
      reposts: 0,
      shares: 3,
      caption: "@bubbleman.oo understood the assignment 🫧 #InTheMoment",
      time: "há 1 dia"
    },
    {
      id: "p3",
      author: masked,
      verified: profile.is_verified,
      avatar: profile.profile_pic_url,
      media: makePostArtwork("Publicação Privada Recuperada", "#f97316", "#db2777", "#7c3aed"),
      isVideo: false,
      likes: 336500,
      comments: 6966,
      reposts: 0,
      shares: 3,
      caption: "Small surface, big ideas 💅 Painting and sculpture came first...",
      time: "há 3 dias"
    }
  ];
}

export const NOTES_DATA = [
  { user: "hig*****", note: "Preguiça Hoje 🥱🥱", avatar: "./assets/avatars/ana.jpg" },
  { user: "dra*****", note: "🎵 Coração Partido (Ao Vivo)", avatar: "./assets/avatars/pedro.jpg" },
  { user: "dan*****", note: "01/12 ❤️", avatar: "./assets/avatars/zimme.jpg" },
  { user: "_ja*****", note: "alguém?? #tedio", avatar: "./assets/avatars/lucas.jpg" },
  { user: "zim*****", note: "🎵 365 Dias (Vida Mansa)", avatar: "./assets/avatars/maria.jpg" },
  { user: "ang*****", note: "Já não aguento mais!", avatar: "./assets/avatars/rafael.jpg" }
];

export const CHATS_DATA = [
  {
    id: "chat-1",
    name: "Fer*****",
    avatar: "./assets/avatars/juliana.jpg",
    preview: "adivinha o que vc esqueceu aqui? kkkkk",
    time: "Agora",
    unread: true,
    messages: [
      { from: "them", text: "Oi! Tá acordado ainda?", time: "23:41" },
      { from: "me", text: "Tô sim, acabei de chegar em casa", time: "23:43" },
      { from: "them", type: "audio", duration: "0:28", time: "23:44" },
      { from: "them", type: "sensitive", label: "Foto bloqueada (conteúdo sensível)", time: "23:45" },
      { from: "them", text: "adivinha o que vc esqueceu aqui? kkkkk", time: "Agora" }
    ]
  },
  {
    id: "chat-2",
    name: "hig*****",
    avatar: "./assets/avatars/thiago.jpg",
    preview: "Encaminhou um reel de jonas.milgrau",
    time: "33 min",
    unread: true,
    messages: [
      { from: "them", text: "Mano olha isso aqui kkkk", time: "20:01" },
      { from: "them", type: "sensitive", label: "Reel encaminhado (bloqueado na prévia)", time: "20:02" }
    ]
  },
  {
    id: "chat-3",
    name: "mor*****",
    avatar: "./assets/avatars/beatriz.jpg",
    preview: "Blz depois a gente se fala",
    time: "2 h",
    unread: false,
    messages: [
      { from: "me", text: "Apaguei aquela conversa lá", time: "18:10" },
      { from: "them", text: "Blz depois a gente se fala", time: "18:15" }
    ]
  },
  {
    id: "chat-4",
    name: "And*****",
    avatar: "./assets/avatars/gabriel.jpg",
    preview: "Reagiu com 👍 à sua mensagem",
    time: "6 h",
    unread: false,
    messages: [
      { from: "me", text: "Combinado amanhã no mesmo horário", time: "14:20" },
      { from: "them", text: "👍", time: "14:22" }
    ]
  },
  {
    id: "chat-5",
    name: "𝕭𝖗𝖚****",
    avatar: "./assets/avatars/larissa.jpg",
    preview: "4 novas mensagens",
    time: "22 h",
    unread: true,
    messages: [
      { from: "them", type: "sensitive", label: "4 mensagens ocultadas — Seja VIP", time: "Ontem" }
    ]
  }
];

export const ACTION_TEXTS = {
  "Visualizar story": "aos stories",
  "Adicionar story": "ao adicionar story",
  "Curtir": "às curtidas",
  "Comentar": "aos comentários",
  "Repostar": "ao repostar",
  "Enviar": "ao enviar",
  "Salvar": "ao salvar",
  "Buscar": "à busca",
  "Adicionar conteúdo": "ao adicionar conteúdo",
  "Reels": "aos reels",
  "Perfil": "ao perfil",
  "Notificações": "às notificações",
  "Mensagens": "às mensagens",
  "Mais opções": "às opções",
  "Home": "ao home",
  "Meta AI": "à interação com a Meta AI",
  "Câmera": "à câmera",
  "Nova mensagem": "a nova mensagem",
  "Pedidos": "aos pedidos de mensagens",
  "desbloquear essa conversa": "a desbloquear essa conversa",
  "Ver mídia bloqueada": "às mídias bloqueadas",
  "Ver localização em tempo real": "à localização em tempo real",
  "Ver conteúdo restrito": "ao conteúdo restrito",
  "Enviar áudio": "ao enviar áudio",
  "Pesquisar": "à pesquisa"
};

export const CTA_TESTIMONIALS = [
  { name: "Mariana S.", city: "São Paulo, SP", text: "Achei que fosse mentira, mas em 2 minutos consegui ver as conversas apagadas e descobri tudo. Valeu cada centavo." },
  { name: "Rafael M.", city: "Belo Horizonte, MG", text: "Interface idêntica, super discreto e não pede senha nenhuma. O acesso VIP liberou todas as mídias na hora." },
  { name: "Camila R.", city: "Curitiba, PR", text: "Estava desconfiada há meses. O relatório em tempo real e o histórico de curtidas tiraram todas as minhas dúvidas." }
];

export const CTA_FAQS = [
  { q: "A pessoa vai saber que eu analisei o perfil dela?", a: "Não! O processo é 100% anônimo e criptografado. Nenhuma notificação ou alerta é enviado para a conta analisada." },
  { q: "Preciso informar minha senha do Instagram?", a: "Nunca. Não solicitamos sua senha nem login pessoal. Todo o acesso é feito pelos nossos servidores dedicados." },
  { q: "Funciona em contas privadas?", a: "Sim, nossa tecnologia analisa perfis públicos e privados com a mesma eficiência após a liberação do acesso VIP." },
  { q: "O pagamento é único ou mensalidade?", a: "Pagamento único com acesso vitalício ao painel VIP e garantia incondicional de 7 dias." }
];
