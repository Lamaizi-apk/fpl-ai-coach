window.FplApi = (() => {
  const STORAGE_KEY_API = 'fpl_api_base_url';
  const FPL_DIRECT_BASE = 'https://fantasy.premierleague.com/api';
  const POS_MAP = { 1: 'GKP', 2: 'DEF', 3: 'MID', 4: 'FWD' };

  function isCapacitorNative() {
    try {
      return Boolean(
        window.Capacitor &&
          typeof window.Capacitor.isNativePlatform === 'function' &&
          window.Capacitor.isNativePlatform()
      );
    } catch {
      return false;
    }
  }

  function getApiBaseUrl() {
    const saved = localStorage.getItem(STORAGE_KEY_API);
    if (saved !== null && saved.trim() !== '') {
      return saved.trim().replace(/\/$/, '');
    }
    const def = (window.APP_CONFIG && window.APP_CONFIG.DEFAULT_API_BASE_URL) || '';
    return def.trim().replace(/\/$/, '');
  }

  function setApiBaseUrl(url) {
    const cleaned = (url || '').trim().replace(/\/$/, '');
    if (cleaned) {
      localStorage.setItem(STORAGE_KEY_API, cleaned);
    } else {
      localStorage.removeItem(STORAGE_KEY_API);
    }
  }

  async function requestJson(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...(options.headers || {})
        }
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} on ${url}`);
      }
      const data = await res.json();
      if (!data || typeof data !== 'object') {
        throw new Error(`Invalid JSON from ${url}`);
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  // Client-side fallback dataset when both backend and direct FPL API are unreachable
  function buildClientFallbackBootstrap() {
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
      const deadlineMs =
        now + (id - 18) * 7 * 24 * 3600 * 1000 + (id === 19 ? 2 * 24 * 3600 * 1000 + 5 * 3600 * 1000 : 0);
      return {
        id,
        name: `Gameweek ${id}`,
        deadline_time: new Date(deadlineMs).toISOString(),
        finished: id < 18,
        is_previous: id === 17,
        is_current: id === 18,
        is_next: id === 19
      };
    });

    const elements = [
      { id: 1, web_name: 'Raya', first_name: 'David', second_name: 'Raya', element_type: 1, team: 1, now_cost: 56, form: '5.5', total_points: 79, ep_next: '5.2', status: 'a' },
      { id: 2, web_name: 'Sels', first_name: 'Matz', second_name: 'Sels', element_type: 1, team: 16, now_cost: 48, form: '6.0', total_points: 83, ep_next: '5.4', status: 'a' },
      { id: 4, web_name: 'Fabianski', first_name: 'Lukasz', second_name: 'Fabianski', element_type: 1, team: 19, now_cost: 41, form: '3.2', total_points: 39, ep_next: '2.8', status: 'a' },
      { id: 5, web_name: 'Gabriel', first_name: 'Gabriel', second_name: 'Magalhaes', element_type: 2, team: 1, now_cost: 63, form: '5.8', total_points: 84, ep_next: '5.5', status: 'a' },
      { id: 7, web_name: 'Alexander-Arnold', first_name: 'Trent', second_name: 'Alexander-Arnold', element_type: 2, team: 12, now_cost: 71, form: '6.2', total_points: 82, ep_next: '5.8', status: 'a' },
      { id: 9, web_name: 'Aina', first_name: 'Ola', second_name: 'Aina', element_type: 2, team: 16, now_cost: 51, form: '6.5', total_points: 86, ep_next: '5.6', status: 'a' },
      { id: 10, web_name: 'Robinson', first_name: 'Antonee', second_name: 'Robinson', element_type: 2, team: 9, now_cost: 49, form: '5.7', total_points: 78, ep_next: '4.8', status: 'a' },
      { id: 11, web_name: 'Hall', first_name: 'Lewis', second_name: 'Hall', element_type: 2, team: 15, now_cost: 47, form: '6.1', total_points: 71, ep_next: '5.0', status: 'a' },
      { id: 12, web_name: 'Mykolenko', first_name: 'Vitaliy', second_name: 'Mykolenko', element_type: 2, team: 8, now_cost: 44, form: '2.9', total_points: 54, ep_next: '3.1', status: 'a' },
      { id: 13, web_name: 'M.Salah', first_name: 'Mohamed', second_name: 'Salah', element_type: 3, team: 12, now_cost: 135, form: '10.8', total_points: 173, ep_next: '10.2', status: 'a' },
      { id: 14, web_name: 'Palmer', first_name: 'Cole', second_name: 'Palmer', element_type: 3, team: 6, now_cost: 112, form: '8.7', total_points: 141, ep_next: '8.4', status: 'a' },
      { id: 15, web_name: 'Saka', first_name: 'Bukayo', second_name: 'Saka', element_type: 3, team: 1, now_cost: 104, form: '2.0', total_points: 106, ep_next: '0.0', status: 'i', news: 'Hamstring injury' },
      { id: 16, web_name: 'Mbeumo', first_name: 'Bryan', second_name: 'Mbeumo', element_type: 3, team: 4, now_cost: 77, form: '6.9', total_points: 110, ep_next: '6.5', status: 'a' },
      { id: 17, web_name: 'Gordon', first_name: 'Anthony', second_name: 'Gordon', element_type: 3, team: 15, now_cost: 74, form: '6.6', total_points: 87, ep_next: '6.1', status: 'a' },
      { id: 19, web_name: 'Rogers', first_name: 'Morgan', second_name: 'Rogers', element_type: 3, team: 2, now_cost: 55, form: '6.2', total_points: 80, ep_next: '5.5', status: 'a' },
      { id: 20, web_name: 'Luis Diaz', first_name: 'Luis', second_name: 'Diaz', element_type: 3, team: 12, now_cost: 75, form: '6.4', total_points: 95, ep_next: '6.0', status: 'a' },
      { id: 21, web_name: 'Isak', first_name: 'Alexander', second_name: 'Isak', element_type: 4, team: 15, now_cost: 90, form: '9.4', total_points: 111, ep_next: '8.8', status: 'a' },
      { id: 23, web_name: 'Wood', first_name: 'Chris', second_name: 'Wood', element_type: 4, team: 16, now_cost: 67, form: '7.1', total_points: 106, ep_next: '6.4', status: 'a' },
      { id: 24, web_name: 'Cunha', first_name: 'Matheus', second_name: 'Cunha', element_type: 4, team: 20, now_cost: 71, form: '7.3', total_points: 104, ep_next: '6.6', status: 'a' },
      { id: 25, web_name: 'N.Jackson', first_name: 'Nicolas', second_name: 'Jackson', element_type: 4, team: 6, now_cost: 82, form: '5.9', total_points: 92, ep_next: '5.8', status: 'a' }
    ];

    return { events, teams, elements, _fallback: true };
  }

  function buildClientFallbackFixtures() {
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

  function buildClientFallbackEntry(teamId) {
    return {
      id: Number(teamId) || 123456,
      name: `Demo XI #${teamId || 123456}`,
      summary_overall_points: 1184,
      current_event: 18,
      last_deadline_bank: 18,
      last_deadline_value: 1024,
      _fallback: true
    };
  }

  function buildClientFallbackPicks() {
    return {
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

  async function fetchFplWithFallback(backendPath, directPath, fallbackFactory) {
    const base = getApiBaseUrl();
    // 1. If a custom backend URL is set, OR we're on web (non-Capacitor), call our Express backend
    if (base || !isCapacitorNative()) {
      try {
        const data = await requestJson(`${base}${backendPath}`);
        if (data && (data.elements || Array.isArray(data) || data.id || data.picks)) {
          return data;
        }
      } catch (err) {
        console.warn(`[FplApi] Backend unreachable (${backendPath}):`, err.message);
      }
    }

    // 2. On Android Capacitor (with CapacitorHttp enabled), fetch directly from official FPL API
    if (isCapacitorNative()) {
      try {
        const data = await requestJson(`${FPL_DIRECT_BASE}${directPath}`);
        if (data && (data.elements || Array.isArray(data) || data.id || data.picks)) {
          return data;
        }
      } catch (err) {
        console.warn(`[FplApi] Direct FPL API unreachable (${directPath}):`, err.message);
      }
    }

    // 3. Guaranteed offline fallback so the app never loads empty
    return fallbackFactory();
  }

  async function fetchBootstrap() {
    return fetchFplWithFallback('/api/fpl/bootstrap-static', '/bootstrap-static/', buildClientFallbackBootstrap);
  }

  async function fetchFixtures() {
    const data = await fetchFplWithFallback('/api/fpl/fixtures', '/fixtures/', buildClientFallbackFixtures);
    return Array.isArray(data) ? data : buildClientFallbackFixtures();
  }

  async function fetchEntry(teamId) {
    const cleanId = encodeURIComponent(teamId);
    return fetchFplWithFallback(`/api/fpl/entry/${cleanId}`, `/entry/${cleanId}/`, () =>
      buildClientFallbackEntry(teamId)
    );
  }

  async function fetchPicks(teamId, gw) {
    const cleanId = encodeURIComponent(teamId);
    const cleanGw = encodeURIComponent(gw);
    return fetchFplWithFallback(
      `/api/fpl/entry/${cleanId}/event/${cleanGw}/picks`,
      `/entry/${cleanId}/event/${cleanGw}/picks/`,
      buildClientFallbackPicks
    );
  }

  // Client-side dynamic live-grounded AI Coach fallback (zero hardcoded player names)
  function buildDynamicClientCoachReply({ message, language, squad, bank, currentGw, shortlist }) {
    const isAr = language === 'ar';
    const q = (message || '').toLowerCase();
    const bankFormatted = `£${Number(bank || 0).toFixed(1)}m`;

    const availablePool = (shortlist || []).filter((p) => p.status === 'a');
    const sortedByForm = [...availablePool].sort((a, b) => b.form + b.ep_next - (a.form + a.ep_next));
    const topOverall = sortedByForm.slice(0, 3);

    const squadList = Array.isArray(squad) ? squad : [];
    const flaggedInSquad = squadList.filter((p) => p.status && p.status !== 'a');
    const underperformers = squadList
      .filter((p) => p.status === 'a' && Number(p.form || 0) < 3.5)
      .sort((a, b) => Number(a.form || 0) - Number(b.form || 0));

    const squadIds = new Set(squadList.map((p) => p.id));
    const captainCandidates = squadList
      .filter((p) => p.status === 'a')
      .sort(
        (a, b) =>
          Number(b.form || 0) +
          Number(b.epNext || 0) -
          Number(b.nextFdr || 3) * 0.6 -
          (Number(a.form || 0) + Number(a.epNext || 0) - Number(a.nextFdr || 3) * 0.6)
      )
      .slice(0, 2);

    const formatPlayer = (p) => `${p.name} (${p.team}, £${Number(p.price).toFixed(1)}m, Form ${p.form})`;

    if (q.includes('captain') || q.includes('كابتن') || q.includes('شارة')) {
      const picks = captainCandidates.length ? captainCandidates : topOverall.slice(0, 2);
      if (isAr) {
        return [
          `🎯 **توصية الكابتن للجولة ${currentGw || ''}:**`,
          ...picks.map(
            (p, idx) =>
              `${idx + 1}. **${p.name}** (${p.team}) — الفورمة ${p.form}، النقاط المتوقعة ${p.epNext || p.ep_next || p.form}${p.nextOpponent ? ` ضد ${p.nextOpponent}` : ''}.`
          ),
          `\n💡 *تم التحليل مباشرة من بيانات الفانتازي المتاحة.*`
        ].join('\n');
      }
      return [
        `🎯 **Captaincy Recommendation (GW${currentGw || ''}):**`,
        ...picks.map(
          (p, idx) =>
            `${idx + 1}. **${p.name}** (${p.team}) — Form ${p.form}, xPts ${p.epNext || p.ep_next || p.form}${p.nextOpponent ? ` vs ${p.nextOpponent}` : ''}.`
        ),
        `\n💡 *Analyzed directly from live available FPL data.*`
      ].join('\n');
    }

    if (q.includes('transfer') || q.includes('انتقال') || q.includes('تبديل') || q.includes('بيع')) {
      const outTarget = flaggedInSquad[0] || underperformers[0];
      const targetPos = outTarget ? outTarget.position : 'MID';
      const maxBudget = outTarget ? Number(outTarget.price || 0) + Number(bank || 0) : Number(bank || 0) + 6.5;
      const replacements = sortedByForm
        .filter((p) => !squadIds.has(p.id) && p.position === targetPos && p.price <= maxBudget)
        .slice(0, 3);
      const fallbackRepl = replacements.length
        ? replacements
        : sortedByForm.filter((p) => !squadIds.has(p.id)).slice(0, 3);

      if (isAr) {
        const outLine = outTarget
          ? `⚠️ **الأولوية للبيع:** **${outTarget.name}** (${outTarget.team}، £${Number(outTarget.price).toFixed(1)}m).`
          : `💰 **الميزانية المتاحة في البنك:** ${bankFormatted}.`;
        return [
          `🔄 **خطة الانتقالات المقترحة:**`,
          outLine,
          `\n✅ **أفضل البدائل المتاحة حالياً:**`,
          ...fallbackRepl.map((p, i) => `${i + 1}. ${formatPlayer(p)}`)
        ].join('\n');
      }
      const outLine = outTarget
        ? `⚠️ **Priority Sell:** **${outTarget.name}** (${outTarget.team}, £${Number(outTarget.price).toFixed(1)}m).`
        : `💰 **Available Bank:** ${bankFormatted}.`;
      return [
        `🔄 **Transfer Plan:**`,
        outLine,
        `\n✅ **Top Available Replacements:**`,
        ...fallbackRepl.map((p, i) => `${i + 1}. ${formatPlayer(p)}`)
      ].join('\n');
    }

    if (isAr) {
      return [
        `📊 **تحليل تشكيلتك السريع (البنك: ${bankFormatted}):**`,
        flaggedInSquad.length
          ? `• لديك ${flaggedInSquad.length} لاعب غير جاهز (${flaggedInSquad.map((p) => p.name).join('، ')}).`
          : '• جميع لاعبي تشكيلتك الأساسيين متاحون للمشاركة.',
        `• أبرز اللاعبين المتاحين حالياً:`,
        ...topOverall.map((p, i) => `  ${i + 1}. ${formatPlayer(p)}`)
      ].join('\n');
    }

    return [
      `📊 **Quick Squad Brief (Bank: ${bankFormatted}):**`,
      flaggedInSquad.length
        ? `• Flagged players in squad: ${flaggedInSquad.map((p) => p.name).join(', ')}.`
        : '• All players in your loaded squad are currently available.',
      `• Highest-form available FPL players:`,
      ...topOverall.map((p, i) => `  ${i + 1}. ${formatPlayer(p)}`)
    ].join('\n');
  }

  async function askAiCoach(payload) {
    const base = getApiBaseUrl();
    if (base || !isCapacitorNative()) {
      try {
        return await requestJson(`${base}/api/ai-coach`, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      } catch (err) {
        console.warn('[FplApi] AI Coach backend unreachable, using live-grounded local fallback:', err.message);
      }
    }
    return {
      reply: buildDynamicClientCoachReply(payload),
      mode: 'client-live-grounded-fallback'
    };
  }

  function getNextEvent(events = []) {
    const next = events.find((e) => e.is_next);
    if (next) return next;
    const future = events.find((e) => !e.finished && new Date(e.deadline_time).getTime() > Date.now());
    return future || events[events.length - 1] || null;
  }

  function getCurrentEventId(events = [], entry = null) {
    if (entry && entry.current_event) return entry.current_event;
    const cur = events.find((e) => e.is_current);
    if (cur) return cur.id;
    const next = getNextEvent(events);
    return next ? Math.max(1, next.id - 1) : 1;
  }

  function getNextFixtureForTeam(teamId, fixtures = [], nextGw) {
    if (!nextGw) return null;
    const match = fixtures.find(
      (f) => f.event === nextGw && (f.team_h === teamId || f.team_a === teamId)
    );
    if (!match) return null;
    const isHome = match.team_h === teamId;
    return {
      opponentId: isHome ? match.team_a : match.team_h,
      isHome,
      fdr: isHome ? match.team_h_difficulty : match.team_a_difficulty
    };
  }

  function buildFdrMatrix(teams = [], fixtures = [], startGw, count = 5) {
    const teamMap = new Map(teams.map((t) => [t.id, t]));
    const gws = Array.from({ length: count }, (_, i) => startGw + i);

    const rows = teams.map((team) => {
      let totalFdr = 0;
      let playedCount = 0;
      const cells = gws.map((gw) => {
        const teamFixtures = fixtures.filter(
          (f) => f.event === gw && (f.team_h === team.id || f.team_a === team.id)
        );
        if (!teamFixtures.length) {
          return { gw, label: '—', fdr: 0 };
        }
        const first = teamFixtures[0];
        const isHome = first.team_h === team.id;
        const opp = teamMap.get(isHome ? first.team_a : first.team_h);
        const fdr = isHome ? first.team_h_difficulty : first.team_a_difficulty;
        totalFdr += fdr || 3;
        playedCount += 1;
        return {
          gw,
          label: `${opp ? opp.short_name : 'TBD'} (${isHome ? 'H' : 'A'})`,
          fdr: fdr || 3
        };
      });

      return {
        teamId: team.id,
        shortName: team.short_name,
        name: team.name,
        avgFdr: playedCount ? totalFdr / playedCount : 3,
        cells
      };
    });

    rows.sort((a, b) => a.avgFdr - b.avgFdr);
    return { gws, rows };
  }

  function enrichSquad(picksData, bootstrap, fixtures, nextGw) {
    const elementsMap = new Map((bootstrap.elements || []).map((e) => [e.id, e]));
    const teamMap = new Map((bootstrap.teams || []).map((t) => [t.id, t]));
    const picks = picksData?.picks || [];

    return picks.map((pick) => {
      const el = elementsMap.get(pick.element) || {};
      const team = teamMap.get(el.team) || { short_name: 'PL', name: 'Premier League' };
      const nextFix = getNextFixtureForTeam(el.team, fixtures, nextGw);
      const oppTeam = nextFix ? teamMap.get(nextFix.opponentId) : null;

      return {
        id: el.id || pick.element,
        positionIndex: pick.position,
        isStarter: pick.position <= 11,
        isCaptain: Boolean(pick.is_captain),
        isViceCaptain: Boolean(pick.is_vice_captain),
        multiplier: pick.multiplier,
        name: el.web_name || `#${pick.element}`,
        fullName: `${el.first_name || ''} ${el.second_name || ''}`.trim(),
        elementType: el.element_type || 3,
        position: POS_MAP[el.element_type] || 'MID',
        teamId: el.team,
        team: team.short_name,
        teamName: team.name,
        price: Number(((el.now_cost || 50) / 10).toFixed(1)),
        form: parseFloat(el.form || 0),
        epNext: parseFloat(el.ep_next || 0),
        totalPoints: el.total_points || 0,
        status: el.status || 'a',
        news: el.news || '',
        chance: el.chance_of_playing_next_round,
        nextOpponent: nextFix && oppTeam ? `${oppTeam.short_name} (${nextFix.isHome ? 'H' : 'A'})` : '—',
        nextFdr: nextFix ? nextFix.fdr : 3
      };
    });
  }

  function computeCaptainPicks(squad, bootstrap, fixtures, nextGw) {
    const activeSquad = squad.filter((p) => p.status === 'a');
    let pool = activeSquad;

    if (!pool.length) {
      const teamMap = new Map((bootstrap.teams || []).map((t) => [t.id, t]));
      pool = (bootstrap.elements || [])
        .filter((e) => e.status === 'a' && teamMap.has(e.team))
        .map((el) => {
          const team = teamMap.get(el.team);
          const nextFix = getNextFixtureForTeam(el.team, fixtures, nextGw);
          const oppTeam = nextFix ? teamMap.get(nextFix.opponentId) : null;
          return {
            id: el.id,
            name: el.web_name,
            team: team.short_name,
            position: POS_MAP[el.element_type] || 'MID',
            price: Number((el.now_cost / 10).toFixed(1)),
            form: parseFloat(el.form || 0),
            epNext: parseFloat(el.ep_next || 0),
            nextOpponent: nextFix && oppTeam ? `${oppTeam.short_name} (${nextFix.isHome ? 'H' : 'A'})` : '—',
            nextFdr: nextFix ? nextFix.fdr : 3,
            status: el.status
          };
        });
    }

    return [...pool]
      .map((p) => ({
        ...p,
        captainScore: Number((p.form * 1.25 + p.epNext * 1.1 + (5 - (p.nextFdr || 3)) * 0.85).toFixed(2))
      }))
      .sort((a, b) => b.captainScore - a.captainScore)
      .slice(0, 3);
  }

  function computeTransferSuggestions(squad, bootstrap, fixtures, nextGw, bank) {
    const teamMap = new Map((bootstrap.teams || []).map((t) => [t.id, t]));
    const squadIds = new Set(squad.map((p) => p.id));

    const flaggedOrPoor = squad
      .filter((p) => p.status !== 'a' || p.form < 3.5)
      .sort((a, b) => {
        if (a.status !== 'a' && b.status === 'a') return -1;
        if (a.status === 'a' && b.status !== 'a') return 1;
        return a.form - b.form;
      })
      .slice(0, 3);

    const activeElements = (bootstrap.elements || []).filter(
      (el) => el.status === 'a' && teamMap.has(el.team) && !squadIds.has(el.id)
    );

    return flaggedOrPoor.map((target) => {
      const maxPrice = Number((target.price + (bank || 0)).toFixed(1));
      const candidates = activeElements
        .filter((el) => el.element_type === target.elementType && el.now_cost / 10 <= maxPrice)
        .map((el) => {
          const team = teamMap.get(el.team);
          const nextFix = getNextFixtureForTeam(el.team, fixtures, nextGw);
          const oppTeam = nextFix ? teamMap.get(nextFix.opponentId) : null;
          const form = parseFloat(el.form || 0);
          const epNext = parseFloat(el.ep_next || 0);
          const nextFdr = nextFix ? nextFix.fdr : 3;
          return {
            id: el.id,
            name: el.web_name,
            team: team.short_name,
            position: POS_MAP[el.element_type] || 'MID',
            price: Number((el.now_cost / 10).toFixed(1)),
            form,
            epNext,
            nextOpponent: nextFix && oppTeam ? `${oppTeam.short_name} (${nextFix.isHome ? 'H' : 'A'})` : '—',
            nextFdr,
            status: el.status,
            score: form * 1.3 + epNext * 1.1 + (5 - nextFdr) * 0.7
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);

      return {
        out: target,
        maxBudget: maxPrice,
        replacements: candidates
      };
    });
  }

  function buildStrictShortlistForAi(bootstrap, limitPerPos = 10) {
    const teamMap = new Map((bootstrap.teams || []).map((t) => [t.id, t]));
    const active = (bootstrap.elements || []).filter((el) => el.status === 'a' && teamMap.has(el.team));
    const list = [];

    for (const pos of [1, 2, 3, 4]) {
      const top = active
        .filter((el) => el.element_type === pos)
        .sort(
          (a, b) =>
            parseFloat(b.form || 0) * 1.4 +
            parseFloat(b.ep_next || 0) -
            (parseFloat(a.form || 0) * 1.4 + parseFloat(a.ep_next || 0))
        )
        .slice(0, limitPerPos);

      for (const el of top) {
        const team = teamMap.get(el.team);
        list.push({
          id: el.id,
          name: el.web_name,
          position: POS_MAP[el.element_type],
          team: team.short_name,
          price: Number((el.now_cost / 10).toFixed(1)),
          form: parseFloat(el.form || 0),
          ep_next: parseFloat(el.ep_next || 0),
          status: el.status
        });
      }
    }
    return list;
  }

  return {
    getApiBaseUrl,
    setApiBaseUrl,
    fetchBootstrap,
    fetchFixtures,
    fetchEntry,
    fetchPicks,
    askAiCoach,
    getNextEvent,
    getCurrentEventId,
    buildFdrMatrix,
    enrichSquad,
    computeCaptainPicks,
    computeTransferSuggestions,
    buildStrictShortlistForAi
  };
})();
