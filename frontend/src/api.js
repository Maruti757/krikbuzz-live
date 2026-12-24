const TOKEN_KEY = 'krikbuzz_token';
const SCORECARD_CACHE_PREFIX = 'krikbuzz_scorecard_';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function cacheScorecard(matchId, scorecard) {
  try {
    localStorage.setItem(
      `${SCORECARD_CACHE_PREFIX}${matchId}`,
      JSON.stringify({ scorecard, cachedAt: new Date().toISOString() })
    );
  } catch {
    // ignore quota errors
  }
}

export function getCachedScorecard(matchId) {
  try {
    const raw = localStorage.getItem(`${SCORECARD_CACHE_PREFIX}${matchId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const activeToken = token ?? getStoredToken();
  if (activeToken) {
    headers.Authorization = `Bearer ${activeToken}`;
  }

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  health: () => request('/api/health'),
  signup: (payload) => request('/api/auth/signup', { method: 'POST', body: payload }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
  me: (token) => request('/api/auth/me', { token }),
  listMatches: () => request('/api/matches'),
  getMatch: (matchId) => request(`/api/matches/${encodeURIComponent(matchId)}`),
  getBalls: (matchId, since = 0) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`),
  getPredictions: (matchId) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/predictions`),
  submitPrediction: (matchId, payload) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
      method: 'POST',
      body: payload,
    }),
  getLeaderboard: (matchId) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`),
  getChat: (matchId) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/chat?limit=50`),
  sendChat: (matchId, text) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      body: { text },
    }),
  askMatch: (matchId, question) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: { question },
    }),
  simulate: (matchId, payload = { action: 'ball' }) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
      method: 'POST',
      body: payload,
    }),
};
