require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const FPL_API_BASE = (process.env.FPL_API_BASE || 'https://fantasy.premierleague.com/api').replace(/\/$/, '');

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// In-memory TTL cache
const cache = new Map();
function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}
function setCached(key, data, ttlMs) {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

// Fetch helper with timeout and User-Agent (FPL API requires a standard User-Agent)
async function fetchFplJson(endpoint, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${FPL_API_BASE}${endpoint}`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'FPL-AI-Coach/1.0 (+https://fantasy.premierleague.com)',
        'Accept': 'application/json'
      }
    });
    if (!res.ok) {
      throw new Error(`FPL API HTTP ${res.status} for ${endpoint}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// Clean offline fallback dataset if fantasy.premierleague.com is unreachable
function buildFallbackBootstrap() {
  const now = Date.now();
  const teams = [
    { id: 1, name: 'Arsenal', short_name: 'ARS', strength: 5 },
    { id: 2, name: 'Aston Villa', short_name: 'AVL', strength: 4 },
    { id: 3, name: 'Bournemouth', short_name: 'BOU', strength: 3 },
    { id: 4, name: 'Brentford', short_name: 'BRE', strength: 3 },
    { id: 5, name: 'Brighton', short_name: 'BHA', strength: 3 },
    { id: 6, name: 'Chelsea', short_name: 'CHE', strength: 4 },
    { id: 7, name: 'Crystal Palace', short_name: 'CRY', strength: 3 },
    { id: 8, name: 'Everton', short_name: 'EVE', strength: 2 },
    { id: 9, name: 'Fulham', short_name: 'FUL', strength: 3 },
    { id: 10, name: 'Ipswich', short_name: 'IPS', strength: 2 },
    { id: 11, name: 'Leicester', short_name: 'LEI', strength: 2 },
    { id: 12, name: 'Liverpool', short_name: 'LIV', strength: 5 },
    { id: 13, name: 'Man City', short_name: 'MCI', strength: 5 },
    { id: 14, name: 'Man Utd', short_name: 'MUN', strength: 3 },
    { id: 15, name: 'Newcastle', short_name: 'NEW', strength: 4 },
    { id: 16, name: "Nott'm Forest", short_name: 'NFO', strength: 4 },
    { id: 17, name: 'Southampton', short_name: 'SOU', strength: 2 },
    { id: 18, name: 'Spurs', short_name: 'TOT', strength: 4 },
    { id: 19, name: 'West Ham', short_name: 'WHU', strength: 3 },
    { id: 20, name: 'Wolves', short_name: 'WOL', strength: 2 }
  ];

  const events = Array.from({ length: 38 }, (_, i) => {
    const id = i + 1;
    const isCurrent = id === 18;
    const isNext = id === 19;
    const deadlineMs = now + (id - 18) * 7 * 24 * 3600 * 1000 + (id === 19 ? 2 * 24 * 3600 * 1000 + 5 * 3600 * 1000 : 0);
    return {
      id,
      name: `Gameweek ${id}`,
      deadline_time: new Date(deadlineMs).toISOString(),
      finished: id < 18,
      is_previous: id === 17,
      is_current: isCurrent,
      is_next: isNext
    };
  });

  const elements = [
    { id: 1, web_name: 'Raya', first_name: 'David', second_name: 'Raya', element_type: 1, team: 1, now_cost: 56, form: '5.5', points_per_game: '4.4', total_points: 79, ep_next: '5.2', selected_by_percent: '29.4', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 2, web_name: 'Sels', first_name: 'Matz', second_name: 'Sels', element_type: 1, team: 16, now_cost: 48, form: '6.0', points_per_game: '4.6', total_points: 83, ep_next: '5.4', selected_by_percent: '15.2', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 3, web_name: 'Pickford', first_name: 'Jordan', second_name: 'Pickford', element_type: 1, team: 8, now_cost: 49, form: '4.8', points_per_game: '4.0', total_points: 72, ep_next: '4.3', selected_by_percent: '14.1', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 4, web_name: 'Fabianski', first_name: 'Lukasz', second_name: 'Fabianski', element_type: 1, team: 19, now_cost: 41, form: '3.2', points_per_game: '3.0', total_points: 39, ep_next: '2.8', selected_by_percent: '18.7', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 5, web_name: 'Gabriel', first_name: 'Gabriel', second_name: 'Magalhaes', element_type: 2, team: 1, now_cost: 63, form: '5.8', points_per_game: '4.9', total_points: 84, ep_next: '5.5', selected_by_percent: '28.5', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 6, web_name: 'Saliba', first_name: 'William', second_name: 'Saliba', element_type: 2, team: 1, now_cost: 62, form: '5.2', points_per_game: '4.4', total_points: 75, ep_next: '4.9', selected_by_percent: '31.0', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 7, web_name: 'Alexander-Arnold', first_name: 'Trent', second_name: 'Alexander-Arnold', element_type: 2, team: 12, now_cost: 71, form: '6.2', points_per_game: '5.1', total_points: 82, ep_next: '5.8', selected_by_percent: '26.4', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 8, web_name: 'Virgil', first_name: 'Virgil', second_name: 'van Dijk', element_type: 2, team: 12, now_cost: 64, form: '5.4', points_per_game: '4.7', total_points: 85, ep_next: '5.1', selected_by_percent: '22.8', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 9, web_name: 'Aina', first_name: 'Ola', second_name: 'Aina', element_type: 2, team: 16, now_cost: 51, form: '6.5', points_per_game: '4.8', total_points: 86, ep_next: '5.6', selected_by_percent: '24.2', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 10, web_name: 'Robinson', first_name: 'Antonee', second_name: 'Robinson', element_type: 2, team: 9, now_cost: 49, form: '5.7', points_per_game: '4.3', total_points: 78, ep_next: '4.8', selected_by_percent: '21.9', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 11, web_name: 'Hall', first_name: 'Lewis', second_name: 'Hall', element_type: 2, team: 15, now_cost: 47, form: '6.1', points_per_game: '4.2', total_points: 71, ep_next: '5.0', selected_by_percent: '16.5', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 12, web_name: 'Mykolenko', first_name: 'Vitaliy', second_name: 'Mykolenko', element_type: 2, team: 8, now_cost: 44, form: '4.1', points_per_game: '3.4', total_points: 54, ep_next: '3.7', selected_by_percent: '8.3', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 13, web_name: 'M.Salah', first_name: 'Mohamed', second_name: 'Salah', element_type: 3, team: 12, now_cost: 135, form: '10.8', points_per_game: '9.6', total_points: 173, ep_next: '10.2', selected_by_percent: '66.8', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 14, web_name: 'Palmer', first_name: 'Cole', second_name: 'Palmer', element_type: 3, team: 6, now_cost: 112, form: '8.7', points_per_game: '7.8', total_points: 141, ep_next: '8.4', selected_by_percent: '61.5', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 15, web_name: 'Saka', first_name: 'Bukayo', second_name: 'Saka', element_type: 3, team: 1, now_cost: 104, form: '2.0', points_per_game: '6.6', total_points: 106, ep_next: '0.0', selected_by_percent: '32.0', status: 'i', news: 'Hamstring injury - Expected back 01 Mar', chance_of_playing_next_round: 0 },
    { id: 16, web_name: 'Mbeumo', first_name: 'Bryan', second_name: 'Mbeumo', element_type: 3, team: 4, now_cost: 77, form: '6.9', points_per_game: '6.1', total_points: 110, ep_next: '6.5', selected_by_percent: '33.4', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 17, web_name: 'Gordon', first_name: 'Anthony', second_name: 'Gordon', element_type: 3, team: 15, now_cost: 74, form: '6.6', points_per_game: '5.1', total_points: 87, ep_next: '6.1', selected_by_percent: '19.8', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 18, web_name: 'B.Fernandes', first_name: 'Bruno', second_name: 'Fernandes', element_type: 3, team: 14, now_cost: 84, form: '5.2', points_per_game: '4.9', total_points: 83, ep_next: '5.4', selected_by_percent: '17.4', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 19, web_name: 'Rogers', first_name: 'Morgan', second_name: 'Rogers', element_type: 3, team: 2, now_cost: 55, form: '6.2', points_per_game: '4.7', total_points: 80, ep_next: '5.5', selected_by_percent: '23.1', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 20, web_name: 'Luis Diaz', first_name: 'Luis', second_name: 'Diaz', element_type: 3, team: 12, now_cost: 75, form: '6.4', points_per_game: '5.6', total_points: 95, ep_next: '6.0', selected_by_percent: '20.5', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 21, web_name: 'Isak', first_name: 'Alexander', second_name: 'Isak', element_type: 4, team: 15, now_cost: 90, form: '9.4', points_per_game: '6.9', total_points: 111, ep_next: '8.8', selected_by_percent: '44.2', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 22, web_name: 'Haaland', first_name: 'Erling', second_name: 'Haaland', element_type: 4, team: 13, now_cost: 148, form: '4.2', points_per_game: '5.9', total_points: 107, ep_next: '6.3', selected_by_percent: '36.9', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 23, web_name: 'Wood', first_name: 'Chris', second_name: 'Wood', element_type: 4, team: 16, now_cost: 67, form: '7.1', points_per_game: '5.9', total_points: 106, ep_next: '6.4', selected_by_percent: '30.8', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 24, web_name: 'Cunha', first_name: 'Matheus', second_name: 'Cunha', element_type: 4, team: 20, now_cost: 71, form: '7.3', points_per_game: '5.8', total_points: 104, ep_next: '6.6', selected_by_percent: '25.6', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 25, web_name: 'N.Jackson', first_name: 'Nicolas', second_name: 'Jackson', element_type: 4, team: 6, now_cost: 82, form: '5.9', points_per_game: '5.4', total_points: 92, ep_next: '5.8', selected_by_percent: '22.4', status: 'a', news: '', chance_of_playing_next_round: 100 },
    { id: 26, web_name: 'Watkins', first_name: 'Ollie', second_name: 'Watkins', element_type: 4, team: 2, now_cost: 89, form: '4.4', points_per_game: '4.8', total_points: 86, ep_next: '5.1', selected_by_percent: '19.0', status: 'a', news: '', chance_of_playing_next_round: 100 }
  ];

  return { events, teams, elements, _fallback: true };
}

function buildFallbackFixtures() {
  const fixtures = [];
  const pairings = [
    [1, 10, 2, 4], [12, 19, 2, 3], [6, 17, 2, 4], [15, 11, 2, 4], [13, 8, 2, 3],
    [16, 18, 3, 3], [4, 5, 3, 3], [2, 7, 2, 3], [14, 20, 2, 3], [9, 3, 3, 3]
  ];
  let id = 1;
  for (let gw = 19; gw <= 23; gw++) {
    pairings.forEach(([h, a, hDiff, aDiff], idx) => {
      const flip = (gw + idx) % 2 === 1;
      fixtures.push({
        id: id++,
        event: gw,
        team_h: flip ? a : h,
        team_a: flip ? h : a,
        team_h_difficulty: flip ? aDiff : hDiff,
        team_a_difficulty: flip ? hDiff : aDiff,
        finished: false,
        kickoff_time: new Date(Date.now() + (gw - 18) * 7 * 86400000).toISOString()
      });
    });
  }
  return fixtures;
}

function buildFallbackEntry(teamId) {
  return {
    id: Number(teamId) || 123456,
    name: `Demo XI #${teamId || 123456}`,
    player_first_name: 'FPL',
    player_last_name: 'Manager',
    summary_overall_points: 1184,
    summary_overall_rank: 142500,
    current_event: 18,
    last_deadline_bank: 18,
    last_deadline_value: 1024,
    _fallback: true
  };
}

function buildFallbackPicks() {
  return {
    active_chip: null,
    entry_history: { event: 18, points: 74, total_points: 1184, bank: 18, value: 1024 },
    picks: [
      { element: 1, position: 1, multiplier: 1, is_captain: false, is_vice_captain: false },
      { element: 5, position: 2, multiplier: 1, is_captain: false, is_vice_captain: false },
      { element: 7, position: 3, multiplier: 1, is_captain: false, is_vice_captain: false },
      { element: 9, position: 4, multiplier: 1, is_captain: false, is_vice_captain: false },
      { element: 13, position: 5, multiplier: 2, is_captain: true, is_vice_captain: false },
      { element: 14, position: 6, multiplier: 1, is_captain: false, is_vice_captain: true },
      { element: 15, position: 7, multiplier: 1, is_captain: false, is_vice_captain: false },
      { element: 16, position: 8, multiplier: 1, is_captain: false, is_vice_captain: false },
      { element: 21, position: 9, multiplier: 1, is_captain: false, is_vice_captain: false },
      { element: 23, position: 10, multiplier: 1, is_captain: false, is_vice_captain: false },
      { element: 25, position: 11, multiplier: 1, is_captain: false, is_vice_captain: false },
      { element: 4, position: 12, multiplier: 0, is_captain: false, is_vice_captain: false },
      { element: 19, position: 13, multiplier: 0, is_captain: false, is_vice_captain: false },
      { element: 11, position: 14, multiplier: 0, is_captain: false, is_vice_captain: false },
      { element: 12, position: 15, multiplier: 0, is_captain: false, is_vice_captain: false }
    ],
    _fallback: true
  };
}

async function getBootstrapData() {
  const cached = getCached('bootstrap-static');
  if (cached) return cached;
  try {
    const data = await fetchFplJson('/bootstrap-static/');
    setCached('bootstrap-static', data, 5 * 60 * 1000);
    return data;
  } catch (err) {
    console.warn('[FPL Proxy] Using fallback bootstrap-static:', err.message);
    const fb = buildFallbackBootstrap();
    setCached('bootstrap-static', fb, 60 * 1000);
    return fb;
  }
}

async function getFixturesData() {
  const cached = getCached('fixtures');
  if (cached) return cached;
  try {
    const data = await fetchFplJson('/fixtures/');
    setCached('fixtures', data, 5 * 60 * 1000);
    return data;
  } catch (err) {
    console.warn('[FPL Proxy] Using fallback fixtures:', err.message);
    const fb = buildFallbackFixtures();
    setCached('fixtures', fb, 60 * 1000);
    return fb;
  }
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString()
  });
});

// FPL Proxy Routes
app.get('/api/fpl/bootstrap-static', async (req, res) => {
  const data = await getBootstrapData();
  res.json(data);
});

app.get('/api/fpl/fixtures', async (req, res) => {
  const data = await getFixturesData();
  res.json(data);
});

app.get('/api/fpl/entry/:teamId', async (req, res) => {
  const teamId = String(req.params.teamId || '').replace(/[^0-9]/g, '');
  if (!teamId) {
    return res.status(400).json({ error: 'Invalid Team ID' });
  }
  const cacheKey = `entry:${teamId}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const data = await fetchFplJson(`/entry/${teamId}/`);
    setCached(cacheKey, data, 60 * 1000);
    return res.json(data);
  } catch (err) {
    console.warn(`[FPL Proxy] Entry ${teamId} fallback:`, err.message);
    return res.json(buildFallbackEntry(teamId));
  }
});

app.get('/api/fpl/entry/:teamId/event/:gw/picks', async (req, res) => {
  const teamId = String(req.params.teamId || '').replace(/[^0-9]/g, '');
  const gw = String(req.params.gw || '').replace(/[^0-9]/g, '');
  if (!teamId || !gw) {
    return res.status(400).json({ error: 'Invalid Team ID or Gameweek' });
  }
  const cacheKey = `picks:${teamId}:${gw}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const data = await fetchFplJson(`/entry/${teamId}/event/${gw}/picks/`);
    setCached(cacheKey, data, 60 * 1000);
    return res.json(data);
  } catch (err) {
    console.warn(`[FPL Proxy] Picks ${teamId}/GW${gw} fallback:`, err.message);
    return res.json(buildFallbackPicks());
  }
});

// Helper: Build strict live-data shortlist of active (status === 'a') players
function buildStrictShortlist(bootstrap, limitPerPos = 10) {
  const teamMap = new Map((bootstrap.teams || []).map(t => [t.id, t]));
  const posNames = { 1: 'GKP', 2: 'DEF', 3: 'MID', 4: 'FWD' };
  const active = (bootstrap.elements || []).filter(el => el.status === 'a' && teamMap.has(el.team));

  const byPos = { 1: [], 2: [], 3: [], 4: [] };
  for (const el of active) {
    if (byPos[el.element_type]) {
      byPos[el.element_type].push(el);
    }
  }

  const shortlist = [];
  for (const pos of [1, 2, 3, 4]) {
    const sorted = byPos[pos]
      .sort((a, b) => {
        const scoreA = parseFloat(a.form || 0) * 1.4 + parseFloat(a.ep_next || 0) + (a.total_points || 0) * 0.05;
        const scoreB = parseFloat(b.form || 0) * 1.4 + parseFloat(b.ep_next || 0) + (b.total_points || 0) * 0.05;
        return scoreB - scoreA;
      })
      .slice(0, limitPerPos);

    for (const el of sorted) {
      const team = teamMap.get(el.team);
      shortlist.push({
        id: el.id,
        name: el.web_name,
        full_name: `${el.first_name} ${el.second_name}`,
        position: posNames[el.element_type],
        team: team.short_name,
        team_name: team.name,
        price: Number((el.now_cost / 10).toFixed(1)),
        form: parseFloat(el.form || 0),
        ep_next: parseFloat(el.ep_next || 0),
        total_points: el.total_points || 0,
        selected_by: el.selected_by_percent,
        status: el.status
      });
    }
  }
  return shortlist;
}

// Dynamic, squad-aware mock fallback built strictly from live FPL shortlist (zero hardcoded player names)
function buildDynamicMockCoachReply({ message, language, squad, bank, currentGw, shortlist }) {
  const isAr = language === 'ar';
  const q = (message || '').toLowerCase();
  const bankFormatted = `£${Number(bank || 0).toFixed(1)}m`;

  const availablePool = (shortlist || []).filter(p => p.status === 'a');
  const sortedByForm = [...availablePool].sort((a, b) => (b.form + b.ep_next) - (a.form + a.ep_next));
  const topOverall = sortedByForm.slice(0, 3);

  const squadList = Array.isArray(squad) ? squad : [];
  const flaggedInSquad = squadList.filter(p => p.status && p.status !== 'a');
  const underperformers = squadList
    .filter(p => p.status === 'a' && Number(p.form || 0) < 3.5)
    .sort((a, b) => Number(a.form || 0) - Number(b.form || 0));

  const squadIds = new Set(squadList.map(p => p.id));
  const captainCandidates = squadList
    .filter(p => p.status === 'a')
    .sort((a, b) => (Number(b.form || 0) + Number(b.ep_next || 0) - Number(b.nextFdr || 3) * 0.6) - (Number(a.form || 0) + Number(a.ep_next || 0) - Number(a.nextFdr || 3) * 0.6))
    .slice(0, 2);

  const formatPlayer = (p) => `${p.name} (${p.team}, £${Number(p.price).toFixed(1)}m, Form ${p.form})`;

  // Captain query
  if (q.includes('captain') || q.includes('كابتن') || q.includes('شارة')) {
    const picks = captainCandidates.length ? captainCandidates : topOverall.slice(0, 2);
    if (isAr) {
      return [
        `🎯 **توصية الكابتن للجولة ${currentGw || ''}:**`,
        ...picks.map((p, idx) => `${idx + 1}. **${p.name}** (${p.team}) — الفورمة ${p.form}، النقاط المتوقعة ${p.ep_next || p.form}${p.nextOpponent ? ` ضد ${p.nextOpponent}` : ''}.`),
        `\n💡 *تم توليد الرد من بيانات الفانتازي الحية المتاحة حالياً.*`
      ].join('\n');
    }
    return [
      `🎯 **Captaincy Recommendation (GW${currentGw || ''}):**`,
      ...picks.map((p, idx) => `${idx + 1}. **${p.name}** (${p.team}) — Form ${p.form}, xPts ${p.ep_next || p.form}${p.nextOpponent ? ` vs ${p.nextOpponent}` : ''}.`),
      `\n💡 *Generated from live available FPL dataset.*`
    ].join('\n');
  }

  // Transfer query
  if (q.includes('transfer') || q.includes('انتقال') || q.includes('تبديل') || q.includes('بيع') || q.includes('شراء')) {
    const outTarget = flaggedInSquad[0] || underperformers[0];
    const targetPos = outTarget ? outTarget.position : 'MID';
    const maxBudget = outTarget ? Number(outTarget.price || 0) + Number(bank || 0) : Number(bank || 0) + 6.5;
    const replacements = sortedByForm
      .filter(p => !squadIds.has(p.id) && p.position === targetPos && p.price <= maxBudget)
      .slice(0, 3);
    const fallbackRepl = replacements.length ? replacements : sortedByForm.filter(p => !squadIds.has(p.id)).slice(0, 3);

    if (isAr) {
      const outLine = outTarget
        ? `⚠️ **الأولوية للبيع:** **${outTarget.name}** (${outTarget.team}، £${Number(outTarget.price).toFixed(1)}m) — ${outTarget.status !== 'a' ? 'غير متاح/مصاب' : `فورمة منخفضة (${outTarget.form})`}.`
        : `💰 **الميزانية المتاحة في البنك:** ${bankFormatted}.`;
      return [
        `🔄 **خطة الانتقالات المقترحة:**`,
        outLine,
        `\n✅ **أفضل البدائل المتاحة حالياً:**`,
        ...fallbackRepl.map((p, i) => `${i + 1}. ${formatPlayer(p)}`)
      ].join('\n');
    }
    const outLine = outTarget
      ? `⚠️ **Priority Sell:** **${outTarget.name}** (${outTarget.team}, £${Number(outTarget.price).toFixed(1)}m) — ${outTarget.status !== 'a' ? 'flagged/unavailable' : `low form (${outTarget.form})`}.`
      : `💰 **Available Bank:** ${bankFormatted}.`;
    return [
      `🔄 **Transfer Plan:**`,
      outLine,
      `\n✅ **Top Available Replacements:**`,
      ...fallbackRepl.map((p, i) => `${i + 1}. ${formatPlayer(p)}`)
    ].join('\n');
  }

  // General squad overview
  if (isAr) {
    const capText = captainCandidates[0] ? `**${captainCandidates[0].name}** (${captainCandidates[0].team})` : (topOverall[0] ? `**${topOverall[0].name}**` : '');
    const flagText = flaggedInSquad.length
      ? `لديك ${flaggedInSquad.length} لاعب غير جاهز (${flaggedInSquad.map(p => p.name).join('، ')}).`
      : 'جميع لاعبي تشكيلتك الأساسيين متاحون للمشاركة.';
    return [
      `📊 **تحليل تشكيلتك السريع (البنك: ${bankFormatted}):**`,
      `• ${flagText}`,
      capText ? `• أفضل خيار للكابتن حالياً: ${capText}.` : '',
      `• أبرز اللاعبين المتاحين حالياً في الدوري:`,
      ...topOverall.map((p, i) => `  ${i + 1}. ${formatPlayer(p)}`)
    ].filter(Boolean).join('\n');
  }

  const capText = captainCandidates[0] ? `**${captainCandidates[0].name}** (${captainCandidates[0].team})` : (topOverall[0] ? `**${topOverall[0].name}**` : '');
  const flagText = flaggedInSquad.length
    ? `You have ${flaggedInSquad.length} flagged player(s): ${flaggedInSquad.map(p => p.name).join(', ')}.`
    : 'All players in your loaded squad are currently available.';
  return [
    `📊 **Quick Squad Brief (Bank: ${bankFormatted}):**`,
    `• ${flagText}`,
    capText ? `• Top captaincy pick right now: ${capText}.` : '',
    `• Highest-form available FPL players right now:`,
    ...topOverall.map((p, i) => `  ${i + 1}. ${formatPlayer(p)}`)
  ].filter(Boolean).join('\n');
}

// POST /api/ai-coach
app.post('/api/ai-coach', async (req, res) => {
  try {
    const {
      message = '',
      language = 'en',
      squad = [],
      bank = 0,
      totalPoints = 0,
      currentGw = 1,
      upcomingFixtures = [],
      shortlist: clientShortlist = []
    } = req.body || {};

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Always ensure we have a strictly grounded shortlist from live/cached bootstrap-static
    const bootstrap = await getBootstrapData();
    const serverShortlist = buildStrictShortlist(bootstrap, 10);

    // Filter any client-provided shortlist items against active server elements so nothing invalid slips in
    const activeIds = new Set((bootstrap.elements || []).filter(e => e.status === 'a').map(e => e.id));
    const mergedMap = new Map();
    for (const item of serverShortlist) {
      mergedMap.set(item.id, item);
    }
    if (Array.isArray(clientShortlist)) {
      for (const item of clientShortlist) {
        if (item && activeIds.has(item.id) && !mergedMap.has(item.id)) {
          mergedMap.set(item.id, item);
        }
      }
    }
    const strictShortlist = Array.from(mergedMap.values()).slice(0, 45);

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      const reply = buildDynamicMockCoachReply({
        message,
        language,
        squad,
        bank,
        currentGw,
        shortlist: strictShortlist
      });
      return res.json({ reply, mode: 'live-grounded-fallback' });
    }

    const systemInstruction = [
      'You are FPL AI Coach, an elite Fantasy Premier League tactical analyst.',
      'CRITICAL GROUNDING RULE: Only recommend players from the provided JSON shortlist. Do not mention or suggest any player not listed there, and verify their current team and price from the data.',
      `Respond in ${language === 'ar' ? 'Arabic (natural, concise sports analytics tone)' : 'English (concise, actionable FPL tone)'}.`,
      'Use bullet points and bold player names with their team and £price.'
    ].join(' ');

    const contextPayload = {
      currentGameweek: currentGw,
      bankMillion: bank,
      totalPoints,
      userSquad: squad,
      upcomingFixtures: (upcomingFixtures || []).slice(0, 15),
      availablePlayersShortlist: strictShortlist
    };

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const geminiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Context JSON:\n${JSON.stringify(contextPayload)}\n\nManager Question: ${message}`
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 700
        }
      })
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.warn('[Gemini API] Falling back due to error:', geminiRes.status, errText);
      const reply = buildDynamicMockCoachReply({
        message,
        language,
        squad,
        bank,
        currentGw,
        shortlist: strictShortlist
      });
      return res.json({ reply, mode: 'live-grounded-fallback' });
    }

    const geminiData = await geminiRes.json();
    const reply = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!reply) {
      const fallbackReply = buildDynamicMockCoachReply({
        message,
        language,
        squad,
        bank,
        currentGw,
        shortlist: strictShortlist
      });
      return res.json({ reply: fallbackReply, mode: 'live-grounded-fallback' });
    }

    return res.json({ reply, mode: 'gemini' });
  } catch (err) {
    console.error('[/api/ai-coach] Error:', err);
    return res.status(500).json({ error: 'AI Coach service error' });
  }
});

// Fallback to index.html for SPA routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`FPL AI Coach server running on http://localhost:${PORT}`);
});
