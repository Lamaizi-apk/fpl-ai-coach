window.FplApi = (() => {
  const STORAGE_KEY_API = 'fpl_api_base_url';
  const POS_MAP = { 1: 'GKP', 2: 'DEF', 3: 'MID', 4: 'FWD' };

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

  async function requestJson(path, options = {}) {
    const base = getApiBaseUrl();
    const url = `${base}${path}`;
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} on ${path}`);
    }
    return res.json();
  }

  async function fetchBootstrap() {
    return requestJson('/api/fpl/bootstrap-static');
  }

  async function fetchFixtures() {
    return requestJson('/api/fpl/fixtures');
  }

  async function fetchEntry(teamId) {
    return requestJson(`/api/fpl/entry/${encodeURIComponent(teamId)}`);
  }

  async function fetchPicks(teamId, gw) {
    return requestJson(`/api/fpl/entry/${encodeURIComponent(teamId)}/event/${encodeURIComponent(gw)}/picks`);
  }

  async function askAiCoach(payload) {
    return requestJson('/api/ai-coach', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  function getNextEvent(events = []) {
    const next = events.find(e => e.is_next);
    if (next) return next;
    const future = events.find(e => !e.finished && new Date(e.deadline_time).getTime() > Date.now());
    return future || events[events.length - 1] || null;
  }

  function getCurrentEventId(events = [], entry = null) {
    if (entry && entry.current_event) return entry.current_event;
    const cur = events.find(e => e.is_current);
    if (cur) return cur.id;
    const next = getNextEvent(events);
    return next ? Math.max(1, next.id - 1) : 1;
  }

  function getNextFixtureForTeam(teamId, fixtures = [], nextGw) {
    if (!nextGw) return null;
    const match = fixtures.find(
      f => f.event === nextGw && (f.team_h === teamId || f.team_a === teamId)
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
    const teamMap = new Map(teams.map(t => [t.id, t]));
    const gws = Array.from({ length: count }, (_, i) => startGw + i);

    const rows = teams.map(team => {
      let totalFdr = 0;
      let playedCount = 0;
      const cells = gws.map(gw => {
        const teamFixtures = fixtures.filter(
          f => f.event === gw && (f.team_h === team.id || f.team_a === team.id)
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
    const elementsMap = new Map((bootstrap.elements || []).map(e => [e.id, e]));
    const teamMap = new Map((bootstrap.teams || []).map(t => [t.id, t]));
    const picks = picksData?.picks || [];

    return picks.map(pick => {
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
    const activeSquad = squad.filter(p => p.status === 'a');
    let pool = activeSquad;

    if (!pool.length) {
      const teamMap = new Map((bootstrap.teams || []).map(t => [t.id, t]));
      pool = (bootstrap.elements || [])
        .filter(e => e.status === 'a' && teamMap.has(e.team))
        .map(el => {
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
      .map(p => ({
        ...p,
        captainScore: Number((p.form * 1.25 + p.epNext * 1.1 + (5 - (p.nextFdr || 3)) * 0.85).toFixed(2))
      }))
      .sort((a, b) => b.captainScore - a.captainScore)
      .slice(0, 3);
  }

  // Strict live-data transfer suggestions: only status === 'a' elements from bootstrap-static
  function computeTransferSuggestions(squad, bootstrap, fixtures, nextGw, bank) {
    const teamMap = new Map((bootstrap.teams || []).map(t => [t.id, t]));
    const squadIds = new Set(squad.map(p => p.id));

    const flaggedOrPoor = squad
      .filter(p => p.status !== 'a' || p.form < 3.5)
      .sort((a, b) => {
        if (a.status !== 'a' && b.status === 'a') return -1;
        if (a.status === 'a' && b.status !== 'a') return 1;
        return a.form - b.form;
      })
      .slice(0, 3);

    const activeElements = (bootstrap.elements || []).filter(
      el => el.status === 'a' && teamMap.has(el.team) && !squadIds.has(el.id)
    );

    return flaggedOrPoor.map(target => {
      const maxPrice = Number((target.price + (bank || 0)).toFixed(1));
      const candidates = activeElements
        .filter(el => el.element_type === target.elementType && (el.now_cost / 10) <= maxPrice)
        .map(el => {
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
    const teamMap = new Map((bootstrap.teams || []).map(t => [t.id, t]));
    const active = (bootstrap.elements || []).filter(el => el.status === 'a' && teamMap.has(el.team));
    const list = [];

    for (const pos of [1, 2, 3, 4]) {
      const top = active
        .filter(el => el.element_type === pos)
        .sort((a, b) => (parseFloat(b.form || 0) * 1.4 + parseFloat(b.ep_next || 0)) - (parseFloat(a.form || 0) * 1.4 + parseFloat(a.ep_next || 0)))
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
