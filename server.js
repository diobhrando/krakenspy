const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = process.env.PORT || 4173;
const ROOT = __dirname;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".json": "application/json; charset=utf-8"
};

const IG_APP_ID = "936619743392459";

// Opcional: informe o valor do cookie "sessionid" de uma conta do Instagram
// para carregar a lista real de quem o perfil analisado segue (following).
// Pode ser definido por variavel de ambiente: IG_SESSIONID=...
const IG_SESSIONID = (process.env.IG_SESSIONID || "").trim();
const IG_CSRFTOKEN = (process.env.IG_CSRFTOKEN || "").trim();

const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// A página pública só entrega og:image/og:description com UA móvel.
const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";

const API_HEADERS = {
  "User-Agent": DESKTOP_UA,
  Accept: "*/*",
  "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
  "Cache-Control": "no-cache",
  Pragma: "no-cache",
  "x-ig-app-id": IG_APP_ID,
  "x-requested-with": "XMLHttpRequest",
  "X-ASBD-ID": "129477",
  "X-IG-WWW-Claim": "0",
  Origin: "https://www.instagram.com",
  "Sec-Fetch-Dest": "empty",
  "Sec-Fetch-Mode": "cors",
  "Sec-Fetch-Site": "same-origin"
};

function instagramAuthHeaders() {
  if (!IG_SESSIONID) return {};
  const headers = { Cookie: `sessionid=${IG_SESSIONID};` };
  if (IG_CSRFTOKEN) headers["X-CSRFToken"] = IG_CSRFTOKEN;
  return headers;
}

const HTML_HEADERS = {
  "User-Agent": MOBILE_UA,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
  "Cache-Control": "no-cache",
  Pragma: "no-cache",
  "Upgrade-Insecure-Requests": "1"
};

const ALLOWED_IMAGE_HOSTS = [
  /(^|\.)cdninstagram\.com$/i,
  /(^|\.)fbcdn\.net$/i,
  /(^|\.)instagram\.com$/i
];

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(body);
}

function fetchTimeout(ms = 12000) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

function proxiedImageUrl(rawUrl) {
  if (!rawUrl) return "";
  if (rawUrl.startsWith("/api/image?")) return rawUrl;
  return `/api/image?url=${encodeURIComponent(rawUrl)}`;
}

function decodeHtmlEntities(str) {
  if (!str) return "";
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/\\\//g, "/");
}

function extractMetaContent(html, property) {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tagRegex = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
    "i"
  );
  const tag = html.match(tagRegex);
  if (!tag) return "";
  const content = tag[0].match(/content=(["'])([\s\S]*?)\1/i);
  return content ? decodeHtmlEntities(content[2]) : "";
}

function parseApproxCount(numStr, suffix) {
  if (!numStr) return 0;
  const raw = String(numStr).trim();
  if (suffix) {
    const n = parseFloat(raw.replace(",", "."));
    const mult = { K: 1e3, M: 1e6, B: 1e9 }[String(suffix).toUpperCase()] || 1;
    return Number.isFinite(n) ? Math.round(n * mult) : 0;
  }
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? parseInt(digits, 10) : 0;
}

function parseOgDescription(text) {
  const out = { followers: 0, following: 0, posts: 0 };
  if (!text) return out;
  let m = text.match(/([\d.,]+)\s*([KMB])?\s*(?:seguidores|followers)/i);
  if (m) out.followers = parseApproxCount(m[1], m[2]);
  m =
    text.match(/seguindo\s+([\d.,]+)\s*([KMB])?/i) ||
    text.match(/following\s+([\d.,]+)\s*([KMB])?/i);
  if (m) out.following = parseApproxCount(m[1], m[2]);
  m = text.match(/([\d.,]+)\s*([KMB])?\s*(?:posts|publicações|publicacoes)/i);
  if (m) out.posts = parseApproxCount(m[1], m[2]);
  return out;
}

function addRelatedUsername(map, name, owner, extra) {
  if (!name) return;
  const clean = String(name).trim().replace(/^@+/, "").toLowerCase();
  if (!/^[a-z0-9_.]{2,30}$/.test(clean)) return;
  if (owner && clean === String(owner).toLowerCase()) return;

  const current = map.get(clean) || { username: clean, full_name: "", avatar_url: "" };
  const fullName = extra && extra.full_name;
  const avatar = extra && (extra.avatar_url || extra.profile_pic_url);
  if (!current.full_name && fullName) current.full_name = fullName;
  if (!current.avatar_url && avatar && /^https?:\/\//i.test(avatar)) {
    current.avatar_url = avatar;
  }
  map.set(clean, current);
}

function avatarFromUser(obj) {
  if (!obj) return "";
  const candidates = [
    obj.profile_pic_url_hd,
    obj.profile_pic_url,
    obj.user && obj.user.profile_pic_url_hd,
    obj.user && obj.user.profile_pic_url,
    obj.owner && obj.owner.profile_pic_url_hd,
    obj.owner && obj.owner.profile_pic_url
  ];
  return candidates.find((value) => typeof value === "string" && value) || "";
}

function addUserObject(map, owner, obj) {
  if (!obj) return;
  const username =
    obj.username || (obj.user && obj.user.username) || (obj.owner && obj.owner.username);
  const fullName =
    obj.full_name ||
    (obj.user && obj.user.full_name) ||
    (obj.owner && obj.owner.full_name) ||
    "";
  addRelatedUsername(map, username, owner, {
    full_name: fullName,
    avatar_url: avatarFromUser(obj)
  });
}

// Coleta @menções, coautores, tagged users e autores de comentários de um nó de mídia,
// guardando também a foto de perfil quando o JSON do Instagram já a expõe.
function collectRelatedFromMediaNode(node, owner, map) {
  if (!node || !map) return;
  collectBioMentions(map, owner, typeof node.caption === "string" ? node.caption : node.caption?.text);
  for (const tagged of node.usertags?.in || []) addUserObject(map, owner, tagged.user);
  for (const comment of node.preview_comments || []) addUserObject(map, owner, comment.user || comment.owner);

  const captionEdges = (node.edge_media_to_caption && node.edge_media_to_caption.edges) || [];
  for (const edge of captionEdges) {
    const text = edge && edge.node && edge.node.text;
    if (!text) continue;
    for (const match of text.matchAll(/@([A-Za-z0-9_.]{2,30})/g)) {
      addRelatedUsername(map, match[1], owner);
    }
  }

  for (const coauthor of node.coauthor_producers || []) {
    if (typeof coauthor === "string") addRelatedUsername(map, coauthor, owner);
    else addUserObject(map, owner, coauthor);
  }

  const userContainers = [
    node.edge_media_to_tagged_user,
    node.edge_media_to_sponsor_user,
    node.edge_media_to_comment,
    node.edge_media_preview_comment,
    node.edge_media_to_parent_comment
  ];
  for (const container of userContainers) {
    const edges = (container && container.edges) || [];
    for (const edge of edges) {
      const n = edge && edge.node;
      if (!n) continue;
      addUserObject(map, owner, n.user || n.owner || n);
    }
  }

  const childEdges = (node.edge_sidecar_to_children && node.edge_sidecar_to_children.edges) || [];
  for (const edge of childEdges) {
    if (edge && edge.node) collectRelatedFromMediaNode(edge.node, owner, map);
  }
}

// Perfis que o próprio Instagram sugere para a conta analisada.
function collectRelatedProfiles(map, owner, user) {
  if (!user || !map) return;
  const edges = (user.edge_related_profiles && user.edge_related_profiles.edges) || [];
  for (const edge of edges) {
    const node = edge && (edge.node || edge);
    if (node) addUserObject(map, owner, node);
  }
}

// @menções na biografia também são pessoas reais ligadas ao perfil.
function collectBioMentions(map, owner, biography) {
  if (!biography || !map) return;
  for (const match of String(biography).matchAll(/@([A-Za-z0-9_.]{2,30})/g)) {
    addRelatedUsername(map, match[1], owner);
  }
}

// Extrai um objeto JSON balanceado a partir do primeiro "{" encontrado após fromIndex.
function extractBalancedObject(text, fromIndex) {
  const start = text.indexOf("{", fromIndex);
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const raw = text.slice(start, i + 1);
        try {
          return JSON.parse(raw);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

// Extrai o valor (string JSON escapada) de uma chave como "contextJSON".
function extractEscapedJsonString(html, key) {
  const marker = `"${key}":"`;
  const start = html.indexOf(marker);
  if (start === -1) return null;
  let out = "";
  for (let i = start + marker.length; i < html.length; i++) {
    const ch = html[i];
    if (ch === "\\") {
      out += ch + html[i + 1];
      i++;
      continue;
    }
    if (ch === '"') break;
    out += ch;
  }
  return out;
}

function extractEmbeddedUser(html) {
  const marker = '"xig_user_by_igid_v2"';
  const idx = html.indexOf(marker);
  if (idx !== -1) {
    const obj = extractBalancedObject(html, idx + marker.length);
    if (obj && (obj.username || obj.profile_pic_url)) return obj;
  }

  // Fallback: localiza o objeto que contém follower_count.
  let pos = html.indexOf('"follower_count"');
  while (pos !== -1) {
    for (let i = pos; i >= 0 && i > pos - 20000; i--) {
      if (html[i] === "{") {
        const obj = extractBalancedObject(html, i);
        if (obj && (obj.username || obj.profile_pic_url)) return obj;
      }
    }
    pos = html.indexOf('"follower_count"', pos + 1);
  }
  return null;
}

function normalizeMediaNode(node, owner, relatedMap) {
  if (relatedMap) collectRelatedFromMediaNode(node, owner, relatedMap);
  const captionEdges = (node.edge_media_to_caption && node.edge_media_to_caption.edges) || [];
  const caption = captionEdges[0] && captionEdges[0].node ? captionEdges[0].node.text : "";
  const likes =
    (node.edge_liked_by && node.edge_liked_by.count) ||
    (node.edge_media_preview_like && node.edge_media_preview_like.count) ||
    0;
  const comments = (node.edge_media_to_comment && node.edge_media_to_comment.count) || 0;
  return {
    id: node.id || node.shortcode || `media-${Math.random().toString(36).slice(2)}`,
    media_url: node.display_url || node.thumbnail_src || node.thumbnail_url || "",
    is_video: !!node.is_video,
    caption,
    likes,
    comments,
    taken_at: node.taken_at_timestamp || null,
    shortcode: node.shortcode || ""
  };
}

function emptyProfile(username) {
  return {
    username,
    full_name: "",
    biography: "",
    media_count: 0,
    follower_count: 0,
    following_count: 0,
    is_verified: false,
    is_private: false,
    profile_pic_url: "",
    posts: []
  };
}

function mergeProfile(base, extra) {
  if (!extra) return base;
  const merged = { ...base };
  for (const key of ["username", "full_name", "biography", "profile_pic_url"]) {
    if (extra[key]) merged[key] = extra[key];
  }
  for (const key of ["media_count", "follower_count", "following_count"]) {
    if (Number.isFinite(extra[key]) && extra[key] > 0) merged[key] = extra[key];
  }
  if (typeof extra.is_verified === "boolean") merged.is_verified = extra.is_verified;
  if (typeof extra.is_private === "boolean") merged.is_private = extra.is_private;
  if (Array.isArray(extra.posts) && extra.posts.length) merged.posts = extra.posts;
  return merged;
}

function finalizeProfile(profile) {
  const related = (profile.related || []).filter((item) => item.is_real !== false).map((item) => ({
    ...item,
    avatar_url: /^https?:\/\//i.test(item.avatar_url || "")
      ? proxiedImageUrl(item.avatar_url)
      : item.avatar_url || ""
  }));
  return {
    ...profile,
    profile_pic_url: proxiedImageUrl(profile.profile_pic_url),
    posts: (profile.posts || []).map((post) => ({
      ...post,
      media_url: proxiedImageUrl(post.media_url)
    })),
    related,
    stories: related,
    relatedProfiles: related,
    related_schema_version: 2
  };
}

/* ---------------------------------------------------------
   Camada 1: API pública web_profile_info
   --------------------------------------------------------- */
async function fetchInstagramUser(username) {
  const endpoints = [
    `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`,
    `https://i.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`
  ];

  let lastError = null;
  for (const target of endpoints) {
    const host = new URL(target).host;
    try {
      const resp = await fetch(target, {
        headers: {
          ...API_HEADERS,
          ...instagramAuthHeaders(),
          Referer: `https://www.instagram.com/${encodeURIComponent(username)}/`
        },
        signal: fetchTimeout()
      });
      console.log(`[api/profile]  API ${host} -> HTTP ${resp.status}`);
      if (!resp.ok) {
        lastError = new Error(`API ${host} status ${resp.status}`);
        continue;
      }
      const json = await resp.json();
      const user = json && json.data && json.data.user;
      if (user) return user;
      lastError = new Error(`API ${host} sem data.user`);
    } catch (err) {
      console.log(`[api/profile]  API ${host} -> ERRO ${err.message}`);
      lastError = err;
    }
  }
  throw lastError || new Error("API não retornou o usuário");
}

/* ---------------------------------------------------------
   Lista real de "seguindo" (apenas com IG_SESSIONID configurado)
   --------------------------------------------------------- */
async function fetchFollowingUsers(userId) {
  if (!IG_SESSIONID || !userId) return [];
  const users = [];
  let maxId = "";

  for (let page = 0; page < 2; page++) {
    const params = new URLSearchParams({ count: "50" });
    if (maxId) params.set("max_id", maxId);
    const endpoints = [
      `https://www.instagram.com/api/v1/friendships/${encodeURIComponent(userId)}/following/?${params}`,
      `https://i.instagram.com/api/v1/friendships/${encodeURIComponent(userId)}/following/?${params}`
    ];

    let json = null;
    for (const target of endpoints) {
      try {
        const resp = await fetch(target, {
          headers: {
            ...API_HEADERS,
            ...instagramAuthHeaders(),
            Referer: `https://www.instagram.com/`
          },
          signal: fetchTimeout(12000)
        });
        if (!resp.ok) {
          console.log(`[api/profile]  following pagina ${page + 1} -> HTTP ${resp.status}`);
          continue;
        }
        json = await resp.json();
        break;
      } catch (err) {
        console.log(`[api/profile]  following pagina ${page + 1} -> ERRO ${err.message}`);
      }
    }

    if (!json || !Array.isArray(json.users)) break;
    users.push(...json.users);
    maxId = json.next_max_id || "";
    if (!maxId) break;
  }

  return users;
}

async function loadFollowingProfiles(map, owner, userId) {
  if (!IG_SESSIONID || !userId || !map) return 0;
  const users = await fetchFollowingUsers(userId);
  for (const user of users) {
    addUserObject(map, owner, user);
    const name = String(user.username || "").trim().toLowerCase();
    const entry = name ? map.get(name) : null;
    if (entry) entry.is_following = true;
  }
  console.log(`[api/profile] Following carregado: ${users.length} perfis`);
  return users.length;
}

function normalizeUser(user, relatedMap) {
  collectRelatedProfiles(relatedMap, user.username, user);
  collectBioMentions(relatedMap, user.username, user.biography);
  const mediaEdges =
    (user.edge_owner_to_timeline_media && user.edge_owner_to_timeline_media.edges) || [];
  return {
    username: user.username || "",
    full_name: user.full_name || "",
    biography: user.biography || "",
    media_count: user.edge_owner_to_timeline_media
      ? user.edge_owner_to_timeline_media.count
      : user.media_count || 0,
    follower_count: user.edge_followed_by
      ? user.edge_followed_by.count
      : user.follower_count || 0,
    following_count: user.edge_follow ? user.edge_follow.count : user.following_count || 0,
    is_verified: !!user.is_verified,
    is_private: !!user.is_private,
    profile_pic_url: user.profile_pic_url_hd || user.profile_pic_url || "",
    posts: mediaEdges.map((edge) =>
      normalizeMediaNode(edge.node || {}, user.username, relatedMap)
    )
  };
}

/* ---------------------------------------------------------
   Camada 2: HTML público (og:image / og:description + JSON embutido)
   --------------------------------------------------------- */
async function fetchHtmlPage(username) {
  const url = `https://www.instagram.com/${encodeURIComponent(username)}/`;
  const resp = await fetch(url, {
    headers: HTML_HEADERS,
    redirect: "follow",
    signal: fetchTimeout(15000)
  });
  console.log(
    `[api/profile]  HTML https://www.instagram.com/${username}/ -> HTTP ${resp.status} (final: ${resp.url})`
  );
  if (!resp.ok) throw new Error(`HTML status ${resp.status}`);
  return { status: resp.status, finalUrl: resp.url, html: await resp.text() };
}

function profileFromHtmlPage(username, html, relatedMap) {
  const ogImage = extractMetaContent(html, "og:image");
  const ogDescription = extractMetaContent(html, "og:description");
  const embedded = extractEmbeddedUser(html) || {};
  const stats = parseOgDescription(ogDescription);
  collectRelatedProfiles(relatedMap, username, embedded);
  collectBioMentions(relatedMap, username, embedded.biography);
  const normalized = normalizeUser({ ...embedded, username: embedded.username || username }, relatedMap);

  return {
    id: embedded.id || embedded.pk || embedded.user_id || "",
    username: embedded.username || username,
    full_name: embedded.full_name || "",
    biography: embedded.biography || "",
    follower_count: Number.isFinite(embedded.follower_count)
      ? embedded.follower_count
      : stats.followers,
    following_count: Number.isFinite(embedded.following_count)
      ? embedded.following_count
      : stats.following,
    media_count: stats.posts,
    is_verified: embedded.is_verified,
    is_private: embedded.is_private,
    profile_pic_url: ogImage || embedded.profile_pic_url || "",
    posts: normalized.posts
  };
}

/* ---------------------------------------------------------
   Camada 3: embed público (contextJSON com foto + posts)
   --------------------------------------------------------- */
async function fetchEmbedPage(username) {
  const url = `https://www.instagram.com/${encodeURIComponent(username)}/embed/`;
  const resp = await fetch(url, {
    headers: HTML_HEADERS,
    redirect: "follow",
    signal: fetchTimeout(15000)
  });
  console.log(
    `[api/profile]  EMBED https://www.instagram.com/${username}/embed/ -> HTTP ${resp.status} (final: ${resp.url})`
  );
  if (!resp.ok) throw new Error(`EMBED status ${resp.status}`);
  return resp.text();
}

function profileFromEmbedPage(username, html, relatedMap) {
  const raw = extractEscapedJsonString(html, "contextJSON");
  if (!raw) throw new Error("EMBED sem contextJSON");

  let parsed;
  try {
    parsed = JSON.parse(JSON.parse(`"${raw}"`));
  } catch {
    throw new Error("EMBED contextJSON inválido");
  }

  const ctx = (parsed && parsed.context) || {};
  collectRelatedProfiles(relatedMap, ctx.username || username, ctx);
  collectBioMentions(relatedMap, ctx.username || username, ctx.biography);
  const media = Array.isArray(ctx.graphql_media) ? ctx.graphql_media : [];
  const posts = media
    .map((item) => item.shortcode_media || item.node || item)
    .map((node) => normalizeMediaNode(node, ctx.username || username, relatedMap))
    .filter((post) => Boolean(post.media_url));

  return {
    id: ctx.id || ctx.pk || ctx.user_id || "",
    username: ctx.username || username,
    full_name: ctx.full_name || "",
    biography: "",
    profile_pic_url: ctx.profile_pic_url || "",
    follower_count: Number.isFinite(ctx.followers_count) ? ctx.followers_count : undefined,
    media_count: Number.isFinite(ctx.posts_count) ? ctx.posts_count : undefined,
    is_verified: typeof ctx.is_verified === "boolean" ? ctx.is_verified : ctx.verified,
    posts
  };
}

async function fetchRelatedAvatar(username) {
  try {
    const url = `https://www.instagram.com/${encodeURIComponent(username)}/embed/`;
    const resp = await fetch(url, {
      headers: HTML_HEADERS,
      redirect: "follow",
      signal: fetchTimeout(8000)
    });
    if (!resp.ok) {
      console.log(`[api/profile]  avatar @${username} -> HTTP ${resp.status}`);
    } else {
      const html = await resp.text();
      const raw = extractEscapedJsonString(html, "contextJSON");
      if (raw) {
        const parsed = JSON.parse(JSON.parse(`"${raw}"`));
        const ctx = (parsed && parsed.context) || {};
        if (ctx.profile_pic_url) {
          return {
            username: ctx.username || username,
            full_name: ctx.full_name || "",
            avatar_url: ctx.profile_pic_url
          };
        }
      }
    }
  } catch (err) {
    console.log(`[api/profile]  avatar @${username} -> ERRO ${err.message}`);
  }

  // A API pública também pode fornecer a foto sem sessão.
  {
    try {
      const user = await fetchInstagramUser(username);
      const avatar = user && (user.profile_pic_url_hd || user.profile_pic_url);
      if (avatar) {
        return {
          username: user.username || username,
          full_name: user.full_name || "",
          avatar_url: avatar
        };
      }
    } catch (err) {
      console.log(`[api/profile]  avatar @${username} (API) -> ERRO ${err.message}`);
    }
  }

  try {
    const page = await fetchHtmlPage(username);
    const embedded = extractEmbeddedUser(page.html);
    const avatar = avatarFromUser(embedded) || extractMetaContent(page.html, "og:image");
    if (avatar) return { username, full_name: embedded?.full_name || "", avatar_url: avatar };
  } catch (err) {
    console.log(`[api/profile]  avatar @${username} (HTML) -> ERRO ${err.message}`);
  }
  return null;
}

// Fetch every discovered missing avatar, in bounded parallel batches.
const RELATED_LOOKUP_CONCURRENCY = 6;

async function buildRelatedProfiles(ownerUsername, relatedMap) {
  const owner = String(ownerUsername || "").toLowerCase();
  const candidates = [...(relatedMap ? relatedMap.values() : [])]
    .filter((item) => item && item.username && item.username !== owner)
    .sort((a, b) => (b.is_following ? 1 : 0) - (a.is_following ? 1 : 0));

  console.log(`[api/profile] Relacionados candidatos: ${candidates.length}`);

  const missingAvatar = candidates.filter((item) => !item.avatar_url);
  for (let offset = 0; offset < missingAvatar.length; offset += RELATED_LOOKUP_CONCURRENCY) {
    const batch = missingAvatar.slice(offset, offset + RELATED_LOOKUP_CONCURRENCY);
    const settled = await Promise.allSettled(
      batch.map((item) => fetchRelatedAvatar(item.username))
    );
    settled.forEach((result, index) => {
      if (result.status !== "fulfilled" || !result.value) return;
      const item = batch[index];
      item.avatar_url = result.value.avatar_url || item.avatar_url;
      item.full_name = item.full_name || result.value.full_name || "";
    });
  }

  const related = candidates.map((item) => ({
      username: item.username,
      display_name: item.username,
      full_name: item.full_name || "",
      avatar_url: /^https?:\/\//i.test(item.avatar_url || "") ? item.avatar_url : "",
      is_following: !!item.is_following,
      is_real: true
    }));

  console.log(
    `[api/profile] Relacionados finais: ${related.length} (${related.filter((r) => r.is_real).length} reais)`
  );
  return related;
}

async function collectRecentPostRelations(profile, relatedMap) {
  if (profile.is_private) return;
  const tasks = (profile.posts || []).slice(0, 6).flatMap((post) => {
    const urls = [];
    if (/^\d+$/.test(String(post.id || ""))) {
      urls.push(`https://www.instagram.com/api/v1/media/${encodeURIComponent(post.id)}/comments/?can_support_threading=true`);
    }
    if (post.shortcode) {
      urls.push(`https://www.instagram.com/p/${encodeURIComponent(post.shortcode)}/?__a=1&__d=dis`);
    }
    return urls.map(async (url) => {
      const response = await fetch(url, {
        headers: { ...API_HEADERS, ...instagramAuthHeaders(), Referer: `https://www.instagram.com/${profile.username}/` },
        signal: fetchTimeout(6000)
      });
      if (!response.ok) return;
      const json = await response.json();
      for (const comment of json.comments || []) {
        addUserObject(relatedMap, profile.username, comment.user || comment.owner);
        collectBioMentions(relatedMap, profile.username, comment.text);
      }
      const nodes = [json.graphql?.shortcode_media, json.data?.shortcode_media, ...(json.items || [])];
      for (const node of nodes) {
        if (!node) continue;
        collectRelatedFromMediaNode(node, profile.username, relatedMap);
        collectBioMentions(relatedMap, profile.username, node.caption?.text);
        for (const tagged of node.usertags?.in || []) addUserObject(relatedMap, profile.username, tagged.user);
        for (const comment of node.preview_comments || []) addUserObject(relatedMap, profile.username, comment.user);
      }
    });
  });
  await Promise.allSettled(tasks);
}

async function completeRelatedProfile(profile, relatedMap, username) {
  await collectRecentPostRelations(profile, relatedMap);
  profile.related = await buildRelatedProfiles(username, relatedMap);
  return finalizeProfile(profile);
}

/* ---------------------------------------------------------
   Orquestração das camadas
   --------------------------------------------------------- */
async function buildProfile(username) {
  console.log(`\n[api/profile] ===== Buscando @${username} =====`);
  let profile = emptyProfile(username);
  let anySuccess = false;
  let igUserId = "";
  let followingLoaded = false;
  const relatedMap = new Map();

  console.log("[api/profile] Camada 1/3: web_profile_info");
  try {
    const user = await fetchInstagramUser(username);
    igUserId = String(user.id || user.pk || user.user_id || "");
    const p = normalizeUser(user, relatedMap);
    profile = mergeProfile(profile, p);
    anySuccess = true;
    console.log(
      `[api/profile]  Camada 1 OK: foto=${p.profile_pic_url ? "sim" : "nao"} posts=${p.posts.length}`
    );
    if (IG_SESSIONID && igUserId) {
      followingLoaded = (await loadFollowingProfiles(relatedMap, username, igUserId)) > 0;
    }
    if (profile.profile_pic_url && profile.posts.length) {
      console.log("[api/profile] Dados completos na camada 1.");
      return await completeRelatedProfile(profile, relatedMap, username);
    }
  } catch (err) {
    console.log(`[api/profile]  Camada 1 FALHOU: ${err.message}`);
  }

  console.log("[api/profile] Camada 2/3: HTML publico (og:image/og:description)");
  try {
    const page = await fetchHtmlPage(username);
    const p = profileFromHtmlPage(username, page.html, relatedMap);
    if (!igUserId && p.id) igUserId = String(p.id);
    if (p.profile_pic_url || p.full_name) {
      profile = mergeProfile(profile, p);
      anySuccess = true;
      console.log(
        `[api/profile]  Camada 2 OK: og:image=${p.profile_pic_url ? "sim" : "nao"} nome="${p.full_name}"`
      );
    } else {
      console.log("[api/profile]  Camada 2 sem og:image/dados uteis.");
    }
  } catch (err) {
    console.log(`[api/profile]  Camada 2 FALHOU: ${err.message}`);
  }

  if (!profile.profile_pic_url || !profile.posts.length) {
    console.log("[api/profile] Camada 3/3: embed publico (contextJSON)");
    try {
      const embedHtml = await fetchEmbedPage(username);
      const p = profileFromEmbedPage(username, embedHtml, relatedMap);
      if (!igUserId && p.id) igUserId = String(p.id);
      if (p.profile_pic_url || p.posts.length) {
        profile = mergeProfile(profile, p);
        anySuccess = true;
        console.log(
          `[api/profile]  Camada 3 OK: foto=${p.profile_pic_url ? "sim" : "nao"} posts=${p.posts.length}`
        );
      } else {
        console.log("[api/profile]  Camada 3 sem dados uteis.");
      }
    } catch (err) {
      console.log(`[api/profile]  Camada 3 FALHOU: ${err.message}`);
    }
  } else {
    console.log("[api/profile] Camada 3 ignorada (ja temos foto e posts).");
  }

  if (!anySuccess || (!profile.profile_pic_url && !profile.posts.length)) {
    throw new Error("Nenhuma camada conseguiu extrair o perfil.");
  }

  if (IG_SESSIONID && igUserId && !followingLoaded) {
    followingLoaded = (await loadFollowingProfiles(relatedMap, username, igUserId)) > 0;
  }

  return completeRelatedProfile(profile, relatedMap, username);
}

function isAllowedImage(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    return ALLOWED_IMAGE_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

async function proxyImage(res, urlStr) {
  if (!isAllowedImage(urlStr)) {
    res.writeHead(400);
    return res.end("Bad image url");
  }
  const resp = await fetch(urlStr, {
    headers: { "User-Agent": DESKTOP_UA, Referer: "https://www.instagram.com/" },
    signal: fetchTimeout(15000)
  });
  if (!resp.ok) {
    res.writeHead(resp.status);
    return res.end("Upstream error");
  }
  const contentType = resp.headers.get("content-type") || "image/jpeg";
  const buffer = Buffer.from(await resp.arrayBuffer());
  res.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=3600"
  });
  res.end(buffer);
}

async function handleApi(req, res, parsed) {
  const pathname = parsed.pathname;

  if (pathname === "/api/profile") {
    const username = (parsed.searchParams.get("username") || "").trim().replace(/^@+/, "");
    if (!/^[a-zA-Z0-9_.]{1,30}$/.test(username)) {
      return sendJson(res, 400, { error: "Nome de usuário inválido." });
    }
    console.log(`[api/profile] Requisicao recebida para @${username}`);
    try {
      const profile = await buildProfile(username);
      return sendJson(res, 200, profile);
    } catch (err) {
      console.log(`[api/profile] ERRO FINAL @${username}: ${err.message}`);
      return sendJson(res, 502, {
        error: "Não foi possível buscar o perfil agora.",
        detail: String((err && err.message) || err)
      });
    }
  }

  if (pathname === "/api/image") {
    const target = parsed.searchParams.get("url");
    if (!target) {
      res.writeHead(400);
      return res.end("Missing url");
    }
    try {
      return await proxyImage(res, target);
    } catch {
      res.writeHead(502);
      return res.end("Image fetch failed");
    }
  }

  return false;
}

const server = http.createServer(async (req, res) => {
  let parsed;
  try {
    parsed = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  } catch {
    res.writeHead(400);
    return res.end("Bad request");
  }

  if (parsed.pathname.startsWith("/api/")) {
    const handled = await handleApi(req, res, parsed);
    if (handled !== false) return;
    res.writeHead(404);
    return res.end("Not found");
  }

  const urlPath = decodeURIComponent(parsed.pathname || "/");
  let filePath = path.join(ROOT, urlPath === "/" ? "index.html" : urlPath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      filePath = path.join(ROOT, "index.html");
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`GhostSpy clone running at http://127.0.0.1:${PORT}/`);
});
