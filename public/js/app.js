(() => {
  const PLAN_STORAGE_PREFIX = 'fpl_transfer_plan_v1_';

  const state = {
    lang: localStorage.getItem('fpl_lang') || 'en',
    activeTab: 'squad',
    bootstrap: null,
    fixtures: [],
    entry: null,
    picks: null,
    squad: [],
    bank: 0,
    totalPoints: 0,
    gwPoints: 0,
    squadValue: 0,
    currentGw: 1,
    nextEvent: null,
    countdownTimer: null,
    messages: [],
    isFallback: false,
    hasError: false,

    // Planner state
    plannerGw: null,
    planByGw: {},

    // Stats state
    statsPos: 'ALL',
    statsSort: 'xgi',
    statsSortDir: 'desc',

    // Best Picks state
    bestPicksGw: null,

    // Live state
    liveGw: null,
    liveSortKey: 'pts',
    liveSortDir: 'desc'
  };

  const $ = (id) => document.getElementById(id);

  function t(key) {
    const dict = window.I18N[state.lang] || window.I18N.en;
    return dict[key] !== undefined ? dict[key] : key;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getPlanKey() {
    const teamId = state.entry?.id || localStorage.getItem('fpl_team_id') || 'default';
    return `${PLAN_STORAGE_PREFIX}${teamId}`;
  }

  function loadPlanFromStorage() {
    try {
      const raw = localStorage.getItem(getPlanKey());
      state.planByGw = raw ? JSON.parse(raw) : {};
    } catch {
      state.planByGw = {};
    }
  }

  function savePlanToStorage() {
    try {
      localStorage.setItem(getPlanKey(), JSON.stringify(state.planByGw));
    } catch {}
  }

  function applyLanguage() {
    const isAr = state.lang === 'ar';
    document.documentElement.lang = isAr ? 'ar' : 'en';
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      el.textContent = t(key);
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      el.setAttribute('placeholder', t(key));
    });

    const langBtn = $('langToggleBtn');
    if (langBtn) langBtn.textContent = isAr ? 'EN' : 'عربي';

    renderChips();
    renderAll();
  }

  function startCountdown() {
    if (state.countdownTimer) clearInterval(state.countdownTimer);
    const update = () => {
      const box = $('deadlineCountdown');
      if (!box || !state.nextEvent) return;
      const diff = new Date(state.nextEvent.deadline_time).getTime() - Date.now();
      if (diff <= 0) {
        box.textContent = '00d : 00h : 00m : 00s';
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      const pad = (n) => String(n).padStart(2, '0');
      box.textContent = `${pad(d)}d : ${pad(h)}h : ${pad(m)}m : ${pad(s)}s`;
    };
    update();
    state.countdownTimer = setInterval(update, 1000);
  }

  function renderStats() {
    $('statTotalPts').textContent = state.totalPoints || '—';
    $('statBank').textContent = `£${Number(state.bank || 0).toFixed(1)}m`;
    $('statValue').textContent = `£${Number(state.squadValue || 0).toFixed(1)}m`;
    $('statGwPts').textContent = state.gwPoints || '—';

    const gwBadge = $('nextGwLabel');
    if (gwBadge && state.nextEvent) {
      gwBadge.textContent = `${t('gwPrefix')} ${state.nextEvent.id}`;
    }

    const banner = $('dataStatusBanner');
    if (banner) {
      const teamLabel = state.entry?.name ? `${state.entry.name} • ` : '';
      if (!state.bootstrap || !state.bootstrap.elements?.length) {
        banner.textContent = state.hasError ? t('offlineNotice') : t('loading');
      } else {
        let statusText = state.isFallback || state.hasError ? t('offlineNotice') : t('liveNotice');
        if (state.dataSource) statusText += ` (${state.dataSource})`;
        banner.textContent = `${teamLabel}${statusText}`;
      }
    }
  }

  function renderPlayerCard(p) {
    const flagged = p.status !== 'a';
    const fdrClass = `fdr-${Math.min(5, Math.max(0, p.nextFdr || 3))}`;
    const capHtml = p.isCaptain
      ? `<span class="badge-cap">${escapeHtml(t('captainBadge'))}</span>`
      : p.isViceCaptain
        ? `<span class="badge-vice">${escapeHtml(t('viceBadge'))}</span>`
        : '';
    const injHtml = flagged ? `<span class="badge-inj">!</span>` : '';

    const el = document.createElement('div');
    el.className = `player-node ${flagged ? 'flagged' : ''}`;
    el.title = p.fullName || p.name;
    el.innerHTML = `
        <div class="player-badges">${capHtml}${injHtml}</div>
        <div class="player-team-pos">${escapeHtml(p.team)} · ${escapeHtml(p.position)}</div>
        <div class="player-name">${escapeHtml(p.name)}</div>
        <div class="player-meta">£${p.price.toFixed(1)}m · ${p.form}</div>
        <div class="player-fdr ${fdrClass}">${escapeHtml(p.nextOpponent)}</div>
    `;
    el.addEventListener('click', () => openPlayerActionModal(p));
    return el;
  }

  function renderSquad() {
    const pitchEl = $('pitchRows');
    const benchEl = $('benchRow');
    if (!pitchEl || !benchEl) return;

    const starters = state.squad.filter((p) => p.isStarter);
    const bench = state.squad.filter((p) => !p.isStarter);

    pitchEl.innerHTML = '';
    [1, 2, 3, 4].forEach((posType) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'pitch-row';
      const players = starters.filter((p) => p.elementType === posType);
      players.forEach(p => rowEl.appendChild(renderPlayerCard(p)));
      pitchEl.appendChild(rowEl);
    });

    benchEl.innerHTML = '';
    bench.forEach(p => benchEl.appendChild(renderPlayerCard(p)));
  }

  // Long-Term Transfer Planner (GW+1 .. GW+6)
// ... existing code ...
  function renderPlanner() {
    try {
      if (!state.bootstrap || !state.squad.length) return;
      const startGw = state.nextEvent ? state.nextEvent.id : state.currentGw + 1;
      const gws = Array.from({ length: 6 }, (_, i) => startGw + i);
      if (!state.plannerGw || !gws.includes(state.plannerGw)) {
        state.plannerGw = gws[0];
      }

      const pillsEl = $('plannerGwPills');
      if (pillsEl) {
        pillsEl.innerHTML = gws
          .map(
            (gw) =>
              `<button type="button" class="pill-btn ${gw === state.plannerGw ? 'active' : ''}" data-gw="${gw}">${escapeHtml(t('gwPrefix'))} ${gw}</button>`
          )
          .join('');
        pillsEl.querySelectorAll('.pill-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            state.plannerGw = Number(btn.dataset.gw);
            renderPlanner();
          });
        });
      }

      const proj = window.FplApi.computeProjectedPlannerState(
        state.squad,
        state.bank,
        state.planByGw,
        state.bootstrap,
        state.fixtures,
        startGw,
        state.plannerGw
      );

      // Summary Bar
      const summaryBarEl = $('plannerSummaryBar');
      if (summaryBarEl) {
        summaryBarEl.innerHTML = `
          <div class="planner-gw-switcher">
            <button type="button" class="mini-btn" id="prevGwBtn">&lt;</button>
            <span>${t('gwPrefix')} ${state.plannerGw}</span>
            <button type="button" class="mini-btn" id="nextGwBtn">&gt;</button>
          </div>
          <div class="planner-summary-grid">
            <div class="stat-card"><div class="stat-label">FT</div><div class="stat-value">${proj.freeTransfers}</div></div>
            <div class="stat-card"><div class="stat-label">HIT</div><div class="stat-value">${proj.hitPoints}</div></div>
            <div class="stat-card"><div class="stat-label">BANK</div><div class="stat-value">£${Number(proj.bank || 0).toFixed(1)}m</div></div>
            <div class="stat-card"><div class="stat-label">xPts</div><div class="stat-value">${proj.projectedSquad.reduce((sum, p) => sum + Number(p.epNext || 0), 0).toFixed(1)}</div></div>
          </div>
        `;
        $('prevGwBtn').addEventListener('click', () => { if (state.plannerGw > startGw) { state.plannerGw--; renderPlanner(); } });
        $('nextGwBtn').addEventListener('click', () => { if (state.plannerGw < startGw + 5) { state.plannerGw++; renderPlanner(); } });
      }

      // Pitch Layout
      const pitchEl = $('plannerPitch');
      if (pitchEl) {
        const starters = proj.projectedSquad.filter((p) => p.isStarter);
        const bench = proj.projectedSquad.filter((p) => !p.isStarter);

        pitchEl.innerHTML = '';
        const containerEl = document.createElement('div');
        containerEl.className = 'pitch-container';
        containerEl.innerHTML = '<div class="pitch-half-line"></div>';

        [1, 2, 3, 4].forEach((posType) => {
          const rowEl = document.createElement('div');
          rowEl.className = 'pitch-row';
          const players = starters.filter((p) => p.elementType === posType);
          players.forEach(p => rowEl.appendChild(renderPlayerCard(p)));
          containerEl.appendChild(rowEl);
        });
        pitchEl.appendChild(containerEl);

        const benchWrap = document.createElement('div');
        benchWrap.className = 'bench-wrap';
        benchWrap.innerHTML = `<h3 class="bench-title">${t('bench')}</h3>`;
        const benchRow = document.createElement('div');
        benchRow.className = 'bench-row';
        bench.forEach(p => benchRow.appendChild(renderPlayerCard(p)));
        benchWrap.appendChild(benchRow);
        pitchEl.appendChild(benchWrap);
      }

      // Chips
      const chipsEl = $('plannerChips');
      if (chipsEl) {
        chipsEl.innerHTML = `
          <button class="chip-btn">Wildcard</button>
          <button class="chip-btn">Free Hit</button>
          <button class="chip-btn">Bench Boost</button>
          <button class="chip-btn">Triple Captain</button>
        `;
      }

      // Feature: Player Browser
      renderPlayerBrowser(proj);
    } catch (err) {
      console.error('Planner render error:', err);
      const plannerEl = $('view-planner');
      if (plannerEl) plannerEl.innerHTML = `<div class="card">Error: ${escapeHtml(err.message)}</div>`;
    }
  }

  window.sortStatsByHeader = function(key) {
    if (state.statsSort === key) {
        state.statsSortDir = state.statsSortDir === 'asc' ? 'desc' : 'asc';
    } else {
        state.statsSort = key;
        state.statsSortDir = 'desc';
    }
    renderStatsTab();
  };

  function renderPlayerBrowser(proj) {
      const browserEl = $('plannerPlayerBrowser') || (() => {
          const el = document.createElement('div');
          el.id = 'plannerPlayerBrowser';
          el.className = 'card';
          $('view-planner').appendChild(el);
          return el;
      })();

      if (!browserEl.innerHTML) {
          browserEl.innerHTML = `
              <h3 class="modal-title">Transfer Market</h3>
              <input type="text" id="browserSearch" class="team-input" placeholder="Search players..." style="margin-bottom: 8px;">
              <div id="browserPosPills" class="pill-strip"></div>
              <div id="browserList" class="modal-scroll"></div>
          `;

          $('browserSearch').addEventListener('input', () => updateBrowser(proj));
      }

      const posPills = $('browserPosPills');
      if (!posPills.innerHTML) {
          ['All', 'GKP', 'DEF', 'MID', 'FWD'].forEach(pos => {
              const btn = document.createElement('button');
              btn.className = `pill-btn ${pos === 'All' ? 'active' : ''}`;
              btn.textContent = pos;
              btn.dataset.pos = pos;
              btn.addEventListener('click', () => {
                  posPills.querySelectorAll('.pill-btn').forEach(b => b.classList.toggle('active', b === btn));
                  updateBrowser(proj);
              });
              posPills.appendChild(btn);
          });
      }

      updateBrowser(proj);
  }

  function updateBrowser(proj) {
      const searchTerm = $('browserSearch').value.toLowerCase();
      const pos = $('browserPosPills').querySelector('.pill-btn.active').dataset.pos;
      const elements = state.bootstrap?.elements || [];
      const teams = state.bootstrap?.teams || [];

      const filtered = elements.filter(e => {
          const nameMatch = e.web_name.toLowerCase().includes(searchTerm) ||
                            e.first_name.toLowerCase().includes(searchTerm) ||
                            e.second_name.toLowerCase().includes(searchTerm);
          const posMatch = pos === 'All' || {'GKP': 1, 'DEF': 2, 'MID': 3, 'FWD': 4}[pos] === e.element_type;
          return nameMatch && posMatch;
      });

      const matches = filtered
          .map(e => ({
            id: e.id,
            name: e.web_name,
            team: (teams.find(t => t.id === e.team) || {}).short_name || '',
            position: ['','GKP','DEF','MID','FWD'][e.element_type],
            price: e.now_cost / 10,
            form: Number(e.form || 0)
          }))
          .sort((a, b) => b.form - a.form)
          .slice(0, 25);

      $('browserList').innerHTML = matches.map(p => `
          <div class="planner-row">
            <div class="planner-row-main">
              <div class="planner-row-name">${escapeHtml(p.name)} <span style="color:var(--text-secondary);font-size:11px;">(${escapeHtml(p.team)})</span></div>
              <div class="planner-row-sub">£${p.price.toFixed(1)}m · Form ${p.form} · ${escapeHtml(p.position)}</div>
            </div>
          </div>
      `).join('');
  }

// ... existing code ...


  function openReplacementModal(outPlayer, proj) {
    const modal = $('plannerModal');
    const sub = $('plannerModalSub');
    const list = $('plannerModalList');
    const maxBudget = Number((outPlayer.price + proj.bank).toFixed(1));
    const squadIds = new Set(proj.projectedSquad.map((p) => p.id));

    sub.textContent = `${outPlayer.name} (${outPlayer.position}) • Max £${maxBudget.toFixed(1)}m • ${t('gwPrefix')} ${state.plannerGw}`;

    const candidates = window.FplApi
      .getTopPlayersLeaderboard(state.bootstrap, state.fixtures, state.plannerGw, outPlayer.position, 'xgi', 40)
      .filter((p) => !squadIds.has(p.id) && p.price <= maxBudget)
      .slice(0, 15);

    list.innerHTML = candidates
      .map(
        (c) => `
        <div class="planner-row">
          <div class="planner-row-main">
            <div class="planner-row-name">${escapeHtml(c.name)} <span style="color:var(--text-secondary);font-size:11px;">(${escapeHtml(c.team)})</span></div>
            <div class="planner-row-sub">£${c.price.toFixed(1)}m · xGI ${c.xgi} · Form ${c.form}</div>
          </div>
          <div class="planner-row-actions">
            <span class="fdr-pill fdr-${Math.min(5, Math.max(0, c.nextFdr || 3))}">${escapeHtml(c.nextOpponent)}</span>
            <button type="button" class="mini-btn accent pick-in-btn" data-id="${c.id}">+</button>
          </div>
        </div>`
      )
      .join('');

    list.querySelectorAll('.pick-in-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inId = Number(btn.dataset.id);
        if (!state.planByGw[state.plannerGw]) state.planByGw[state.plannerGw] = [];
        state.planByGw[state.plannerGw].push({ outId: outPlayer.id, inId });
        savePlanToStorage();
        modal.classList.remove('open');
        renderPlanner();
      });
    });

    modal.classList.add('open');
  }

  // Underlying Stats Tab (xG / xGI / xA / xGC)
  function renderStatsTab() {
    try {
      if (!state.bootstrap) return;
      const nextGw = state.nextEvent ? state.nextEvent.id : state.currentGw + 1;

      const posList = [
        { key: 'ALL', label: t('posAll') },
        { key: 'GKP', label: t('posGkp') },
        { key: 'DEF', label: t('posDef') },
        { key: 'MID', label: t('posMid') },
        { key: 'FWD', label: t('posFwd') }
      ];

      const posPillsEl = $('statsPosPills');
      if (posPillsEl) {
        posPillsEl.innerHTML = posList
          .map(
            (p) =>
              `<button type="button" class="pill-btn ${state.statsPos === p.key ? 'active' : ''}" data-pos="${p.key}">${escapeHtml(p.label)}</button>`
          )
          .join('');
        posPillsEl.querySelectorAll('.pill-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            state.statsPos = btn.dataset.pos;
            // When switching to GKP, default to 'saves' sort
            if (state.statsPos === 'GKP') state.statsSort = 'saves';
            renderStatsTab();
          });
        });
      }

      const players = window.FplApi.getTopPlayersLeaderboard(
        state.bootstrap,
        state.fixtures,
        nextGw,
        state.statsPos,
        state.statsSort,
        20
      );

      // Apply sorting
      players.sort((a, b) => {
          const valA = a[state.statsSort] ?? 0;
          const valB = b[state.statsSort] ?? 0;
          return state.statsSortDir === 'desc' ? valB - valA : valA - valB;
      });

      // Stats Table
      const pHead = $('playersStatsHead');
      const pBody = $('playersStatsBody');
      if (pHead && pBody) {
        const isGkp = state.statsPos === 'GKP';
        const cols = isGkp
            ? [{key: 'name', label: t('playerCol')}, {key: 'saves', label: 'Saves'}, {key: 'cleanSheets', label: 'CS'}, {key: 'xgc', label: 'xGC'}, {key: 'price', label: 'Price'}, {key: 'form', label: t('formLabel')}]
            : [{key: 'name', label: t('playerCol')}, {key: 'xgi', label: 'xGI'}, {key: 'xg', label: 'xG'}, {key: 'xa', label: 'xA'}, {key: 'defCon', label: 'DefCon'}, {key: 'price', label: 'Price'}, {key: 'form', label: t('formLabel')}];

        pHead.innerHTML = `
          <tr>
            ${cols.map(c => `<th class="${c.key === 'name' ? 'fdr-sticky' : 'sort-header'}" onclick="window.sortStatsByHeader('${c.key}')">${escapeHtml(c.label)} ${state.statsSort === c.key ? (state.statsSortDir === 'desc' ? '▼' : '▲') : ''}</th>`).join('')}
          </tr>
        `;

        pBody.innerHTML = players
          .map(
            (p) => `
            <tr>
              <td class="fdr-sticky">${escapeHtml(p.name)} <span style="color:var(--text-muted);font-size:10px;">${escapeHtml(p.team)}</span></td>
              ${cols.slice(1).map(c => `<td class="num-cell">${c.key === 'price' ? `£${Number(p[c.key] || 0).toFixed(1)}m` : Number(p[c.key] || 0).toFixed(c.key === 'defCon' || c.key === 'form' ? 1 : 2)}</td>`).join('')}
            </tr>`
          )
          .join('');
      }

      const teamStats = window.FplApi.getTeamUnderlyingStats(state.bootstrap);
      const tHead = $('teamStatsHead');
      const tBody = $('teamStatsBody');
      if (tHead && tBody) {
        tHead.innerHTML = `
          <tr>
            <th class="fdr-sticky">${escapeHtml(t('teamCol'))}</th>
            <th>${escapeHtml(t('attackXg'))}</th>
            <th>${escapeHtml(t('defenseXgc'))}</th>
            <th>${escapeHtml(t('netXg'))}</th>
          </tr>
        `;
        tBody.innerHTML = teamStats
          .map(
            (tm) => `
            <tr>
              <td class="fdr-sticky">${escapeHtml(tm.shortName)}</td>
              <td class="num-cell" style="color:var(--accent-emerald);">${Number(tm.attackXg || 0).toFixed(2)}</td>
              <td class="num-cell" style="color:#fca5a5;">${Number(tm.defenseXgc || 0).toFixed(2)}</td>
              <td class="num-cell">${Number(tm.netXg || 0) > 0 ? '+' : ''}${Number(tm.netXg || 0).toFixed(2)}</td>
            </tr>`
          )
          .join('');
      }
    } catch (err) {
      console.error('Stats render error:', err);
      const statsEl = $('view-stats');
      if (statsEl) statsEl.innerHTML = `<div class="card">Error: ${escapeHtml(err.message)}</div>`;
    }
  }


  // Best Picks per Gameweek (GW+1..GW+5)
  function renderBestPicks() {
    if (!state.bootstrap) return;
    const startGw = state.nextEvent ? state.nextEvent.id : state.currentGw + 1;
    const gws = Array.from({ length: 5 }, (_, i) => startGw + i);
    if (!state.bestPicksGw || !gws.includes(state.bestPicksGw)) {
      state.bestPicksGw = gws[0];
    }

    const pillsEl = $('bestPicksGwPills');
    if (pillsEl) {
      pillsEl.innerHTML = gws
        .map(
          (gw) =>
            `<button type="button" class="pill-btn ${gw === state.bestPicksGw ? 'active' : ''}" data-gw="${gw}">${escapeHtml(t('gwPrefix'))} ${gw}</button>`
        )
        .join('');
      pillsEl.querySelectorAll('.pill-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.bestPicksGw = Number(btn.dataset.gw);
          renderBestPicks();
        });
      });
    }

    const picksByPos = window.FplApi.getBestPicksForGw(state.bootstrap, state.fixtures, state.bestPicksGw);
    const container = $('bestPicksContainer');
    if (!container) return;

    container.innerHTML = ['GKP', 'DEF', 'MID', 'FWD']
      .map((pos) => {
        const list = picksByPos[pos] || [];
        return `
          <div class="best-pick-pos">
            <h3 class="best-pick-pos-title">${escapeHtml(pos)}</h3>
            ${list
              .map(
                (p) => `
                <div class="planner-row">
                  <div class="planner-row-main">
                    <div class="planner-row-name">${escapeHtml(p.name)} <span style="color:var(--text-secondary);font-size:11px;">(${escapeHtml(p.team)})</span></div>
                    <div class="planner-row-sub">£${p.price.toFixed(1)}m · xGI ${p.xgi} · Form ${p.form}</div>
                  </div>
                  <div class="planner-row-actions">
                    <span class="fdr-pill fdr-${Math.min(5, Math.max(0, p.nextFdr || 3))}">${escapeHtml(p.nextOpponent)}</span>
                    <button type="button" class="mini-btn accent add-to-plan-btn" data-id="${p.id}" data-pos="${p.elementType}" data-price="${p.price}">${escapeHtml(t('addToPlan'))}</button>
                  </div>
                </div>`
              )
              .join('')}
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('.add-to-plan-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inId = Number(btn.dataset.id);
        const posType = Number(btn.dataset.pos);
        const inPrice = Number(btn.dataset.price);
        const targetGw = state.bestPicksGw;

        const proj = window.FplApi.computeProjectedPlannerState(
          state.squad,
          state.bank,
          state.planByGw,
          state.bootstrap,
          state.fixtures,
          startGw,
          targetGw
        );

        const alreadyIn = proj.projectedSquad.some((p) => p.id === inId);
        if (alreadyIn) {
          state.plannerGw = targetGw;
          switchTab('planner');
          renderPlanner();
          return;
        }

        const outCandidate = proj.projectedSquad
          .filter((p) => p.elementType === posType && p.price + proj.bank >= inPrice)
          .sort((a, b) => (a.status !== 'a' ? -1 : b.status !== 'a' ? 1 : a.form - b.form))[0];

        if (!outCandidate) {
          alert(t('noAffordableSlot'));
          return;
        }

        if (!state.planByGw[targetGw]) state.planByGw[targetGw] = [];
        state.planByGw[targetGw].push({ outId: outCandidate.id, inId });
        savePlanToStorage();
        state.plannerGw = targetGw;
        switchTab('planner');
        renderPlanner();
      });
    });
  }

  function renderInsights() {
    if (!state.bootstrap) return;
    const nextGwId = state.nextEvent ? state.nextEvent.id : state.currentGw + 1;

    const captains = window.FplApi.computeCaptainPicks(
      state.squad,
      state.bootstrap,
      state.fixtures,
      nextGwId
    );
    const capContainer = $('captainList');
    if (capContainer) {
      capContainer.innerHTML = captains
        .map(
          (c, i) => `
          <div class="captain-item">
            <div class="captain-rank">#${i + 1}</div>
            <div class="captain-info">
              <div class="captain-name">${escapeHtml(c.name)} <span style="color:var(--text-secondary);font-size:12px;">(${escapeHtml(c.team)})</span></div>
              <div class="captain-sub">${escapeHtml(t('formLabel'))}: ${c.form} · xPts: ${c.epNext} · ${escapeHtml(c.nextOpponent)}</div>
            </div>
            <div class="captain-score">
              <span class="score-pill">${c.captainScore}</span>
            </div>
          </div>`
        )
        .join('');
    }

    const suggestions = window.FplApi.computeTransferSuggestions(
      state.squad,
      state.bootstrap,
      state.fixtures,
      nextGwId,
      state.bank
    );
    const transContainer = $('transferList');
    if (transContainer) {
      if (!suggestions.length) {
        transContainer.innerHTML = `<p style="font-size:13px;color:var(--text-secondary);margin:4px 0;">${escapeHtml(t('noUrgentTransfers'))}</p>`;
      } else {
        transContainer.innerHTML = suggestions
          .map(
            (group) => `
            <div class="transfer-group">
              <div class="sell-row">
                <div>
                  <strong>${escapeHtml(group.out.name)}</strong>
                  <span style="color:var(--text-secondary);font-size:12px;"> (${escapeHtml(group.out.team)} · £${group.out.price.toFixed(1)}m)</span>
                </div>
                <span class="tag-warn">${escapeHtml(group.out.status !== 'a' ? t('injuredFlag') : `${t('lowFormFlag')} (${group.out.form})`)}</span>
              </div>
              <div style="font-size:11px;color:var(--text-secondary);margin-bottom:6px;">
                ${escapeHtml(t('affordableRepl'))} (≤ £${group.maxBudget.toFixed(1)}m):
              </div>
              <div class="repl-list">
                ${group.replacements
                  .map(
                    (r) => `
                    <div class="repl-item">
                      <div>
                        <strong>${escapeHtml(r.name)}</strong>
                        <span style="color:var(--text-secondary);"> (${escapeHtml(r.team)} · ${escapeHtml(r.nextOpponent)})</span>
                      </div>
                      <div style="direction:ltr;font-weight:700;color:var(--accent-emerald);">
                        £${r.price.toFixed(1)}m · ${r.form}
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>
            </div>`
          )
          .join('');
      }
    }

    renderBestPicks();
  }

  function renderFdrMatrix() {
    if (!state.bootstrap) return;
    const startGw = state.nextEvent ? state.nextEvent.id : state.currentGw + 1;
    const matrix = window.FplApi.buildFdrMatrix(
      state.bootstrap.teams || [],
      state.fixtures || [],
      startGw,
      5
    );

    const headEl = $('fdrTableHead');
    const bodyEl = $('fdrTableBody');
    if (!headEl || !bodyEl) return;

    headEl.innerHTML = `
      <tr>
        <th class="fdr-sticky">${escapeHtml(t('teamCol'))}</th>
        ${matrix.gws.map((gw) => `<th>${escapeHtml(t('gwPrefix'))} ${gw}</th>`).join('')}
      </tr>
    `;

    bodyEl.innerHTML = matrix.rows
      .map(
        (row) => `
        <tr>
          <td class="fdr-sticky">${escapeHtml(row.shortName)}</td>
          ${row.cells
            .map((c) => `<td><div class="fdr-cell fdr-${c.fdr}">${escapeHtml(c.label)}</div></td>`)
            .join('')}
        </tr>`
      )
      .join('');
  }

  function renderChips() {
    const container = $('coachChips');
    if (!container) return;
    const chips = t('chips');
    container.innerHTML = chips
      .map((text) => `<button type="button" class="chip-btn">${escapeHtml(text)}</button>`)
      .join('');

    container.querySelectorAll('.chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        sendCoachMessage(btn.textContent);
      });
    });
  }

  function renderMessages() {
    const list = $('coachMessages');
    if (!list) return;
    if (!state.messages.length) {
      list.innerHTML = `<div class="msg-bubble assistant">${escapeHtml(t('coachWelcome'))}</div>`;
      return;
    }
    list.innerHTML = state.messages
      .map((m) => `<div class="msg-bubble ${m.role}">${escapeHtml(m.text)}</div>`)
      .join('');
    list.scrollTop = list.scrollHeight;
  }

  function renderAll() {
    renderStats();
    renderSquad();
    renderPlanner();
    renderStatsTab();
    renderInsights();
    renderFdrMatrix();
    renderMessages();
  }

  async function sendCoachMessage(text) {
    const trimmed = (text || '').trim();
    if (!trimmed) return;

    state.messages.push({ role: 'user', text: trimmed });
    renderMessages();

    const input = $('coachInput');
    if (input) input.value = '';

    const sendBtn = $('coachSendBtn');
    if (sendBtn) sendBtn.disabled = true;

    try {
      const nextGw = state.nextEvent ? state.nextEvent.id : state.currentGw + 1;
      const shortlist = state.bootstrap
        ? window.FplApi.buildStrictShortlistForAi(state.bootstrap, 10)
        : [];

      const upcomingFixtures = (state.fixtures || [])
        .filter((f) => f.event >= nextGw && f.event < nextGw + 3)
        .slice(0, 15);

      const res = await window.FplApi.askAiCoach({
        message: trimmed,
        language: state.lang,
        squad: state.squad,
        bank: state.bank,
        totalPoints: state.totalPoints,
        currentGw: nextGw,
        upcomingFixtures,
        shortlist
      });

      state.messages.push({ role: 'assistant', text: res.reply || '...' });
    } catch {
      state.messages.push({
        role: 'assistant',
        text: state.lang === 'ar'
          ? 'تعذر الاتصال بالمدرب الذكي. تحقق من إعدادات رابط الخادم.'
          : 'Unable to reach AI Coach. Please check your Backend API URL in Settings.'
      });
    } finally {
      if (sendBtn) sendBtn.disabled = false;
      renderMessages();
    }
  }

  async function loadTeam(teamId) {
    const cleanId = String(teamId || '').replace(/[^0-9]/g, '');
    if (!cleanId) {
      alert(t('invalidTeamId'));
      return;
    }

    const btn = $('loadTeamBtn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = t('loading');
    }

    try {
      localStorage.setItem('fpl_team_id', cleanId);
      const entry = await window.FplApi.fetchEntry(cleanId);
      state.entry = entry;
      loadPlanFromStorage();

      const events = state.bootstrap?.events || [];
      const currentGw = window.FplApi.getCurrentEventId(events, entry);
      state.currentGw = currentGw;

      const picks = await window.FplApi.fetchPicks(cleanId, currentGw);
      state.picks = picks;

      const nextGwId = state.nextEvent ? state.nextEvent.id : currentGw + 1;
      state.squad = window.FplApi.enrichSquad(picks, state.bootstrap, state.fixtures, nextGwId);

      const hist = picks.entry_history || {};
      state.bank = (hist.bank ?? entry.last_deadline_bank ?? 0) / 10;
      state.squadValue = (hist.value ?? entry.last_deadline_value ?? 1000) / 10;
      state.totalPoints = hist.total_points ?? entry.summary_overall_points ?? 0;
      state.gwPoints = hist.points ?? 0;
      state.isFallback = Boolean(state.bootstrap?._fallback || entry?._fallback || picks?._fallback);
      state.dataSource = state.bootstrap?._source || picks?._source || entry?._source || 'unknown';
      state.hasError = false;

      renderAll();
    } catch (err) {
      console.error('Failed loading team:', err);
      state.hasError = true;
      state.isFallback = true;
      state.dataSource = 'error';
      renderAll();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = t('loadTeam');
      }
    }
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${tabName}`);
    });
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
  }

  function setupModals() {
    // ... existing modal setup ...
    const settingsModal = $('settingsModal');
    const urlInput = $('apiBaseUrlInput');

    $('settingsBtn')?.addEventListener('click', () => {
      urlInput.value = window.FplApi.getApiBaseUrl();
      settingsModal.classList.add('open');
    });
    $('closeSettingsBtn')?.addEventListener('click', () => settingsModal.classList.remove('open'));
    settingsModal?.addEventListener('click', (e) => {
      if (e.target === settingsModal) settingsModal.classList.remove('open');
    });
    $('resetSettingsBtn')?.addEventListener('click', () => {
      urlInput.value = '';
    });
    $('saveSettingsBtn')?.addEventListener('click', () => {
      window.FplApi.setApiBaseUrl(urlInput.value);
      settingsModal.classList.remove('open');
      initData();
    });

    const plannerModal = $('plannerModal');
    $('closePlannerModalBtn')?.addEventListener('click', () => plannerModal.classList.remove('open'));
    plannerModal?.addEventListener('click', (e) => {
      if (e.target === plannerModal) plannerModal.classList.remove('open');
    });

    // Create player action modal if not exists
    if (!$('playerActionModal')) {
        const modal = document.createElement('div');
        modal.id = 'playerActionModal';
        modal.className = 'modal-backdrop';
        modal.innerHTML = `
            <div class="modal-card">
                <h3 class="modal-title" id="playerActionModalTitle">Player Actions</h3>
                <div class="modal-actions">
                    <button type="button" class="secondary-btn" id="transferOutBtn">Transfer Out</button>
                    <button type="button" class="secondary-btn" id="swapBtn">Swap</button>
                    <button type="button" class="secondary-btn" id="captainBtn">Set Captain</button>
                    <button type="button" class="secondary-btn" id="closePlayerActionModalBtn">Close</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        $('closePlayerActionModalBtn').addEventListener('click', () => modal.classList.remove('open'));
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.remove('open');
        });
    }
  }

  function openPlayerActionModal(p) {
    const modal = $('playerActionModal');
    if (!modal) return;
    $('playerActionModalTitle').textContent = p.name;

    const startGw = state.nextEvent ? state.nextEvent.id : state.currentGw + 1;
    const proj = window.FplApi.computeProjectedPlannerState(
        state.squad,
        state.bank,
        state.planByGw,
        state.bootstrap,
        state.fixtures,
        startGw,
        state.plannerGw || startGw
      );

    // Set up button actions
    $('transferOutBtn').onclick = () => {
        modal.classList.remove('open');
        openReplacementModal(p, proj);
    };

    $('swapBtn').onclick = () => {
        // Find swap candidates (other players)
        alert('Swap functionality not yet fully implemented.');
        modal.classList.remove('open');
    };

    $('captainBtn').onclick = () => {
        // Captain toggle logic
        p.isCaptain = !p.isCaptain;
        if(p.isCaptain) p.isViceCaptain = false;
        renderAll();
        modal.classList.remove('open');
    };

    modal.classList.add('open');
  }

  async function initData() {
    try {
      const [bootstrap, fixtures] = await Promise.all([
        window.FplApi.fetchBootstrap(),
        window.FplApi.fetchFixtures()
      ]);
      state.bootstrap = bootstrap;
      state.fixtures = Array.isArray(fixtures) ? fixtures : [];
      state.nextEvent = window.FplApi.getNextEvent(bootstrap.events || []);
      state.isFallback = Boolean(bootstrap._fallback);
      state.dataSource = bootstrap._source || 'unknown';
      state.hasError = false;

      startCountdown();

      const savedTeamId =
        localStorage.getItem('fpl_team_id') ||
        (window.APP_CONFIG && window.APP_CONFIG.DEFAULT_TEAM_ID) ||
        '123456';

      const teamInput = $('teamIdInput');
      if (teamInput && !teamInput.value) {
        teamInput.value = savedTeamId;
      }

      await loadTeam(savedTeamId);
    } catch (err) {
      console.error('Bootstrap error:', err);
      state.hasError = true;
      state.isFallback = true;
      state.dataSource = 'error';
      renderAll();
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  async function renderLiveTab() {
    const container = $('view-live');
    if (!container || !state.bootstrap) return;

    const events = state.bootstrap.events || [];
    if (!state.liveGw) {
        state.liveGw = events.find(e => e.is_current)?.id || events.filter(e => e.finished).pop()?.id || 1;
    }

    container.innerHTML = `<div class="card">Loading data for GW ${state.liveGw}...</div>`;

    try {
        const [liveData, fixtures] = await Promise.all([
            window.FplApi.fetchLiveEvent(state.liveGw),
            window.FplApi.fetchFixtures()
        ]);

        const elementsMap = new Map((state.bootstrap.elements || []).map(e => [e.id, e]));
        const teamsMap = new Map((state.bootstrap.teams || []).map(t => [t.id, t]));
        const gwFixtures = fixtures.filter(f => f.event === state.liveGw);

        const firstMatch = gwFixtures[0];
        if (!firstMatch) {
            container.innerHTML = `<div class="card">No fixtures found for GW ${state.liveGw}.</div>`;
            return;
        }

        const renderPitch = (teamId, players) => {
            const positions = { 1: 'GKP', 2: 'DEF', 3: 'MID', 4: 'FWD' };
            return `
                <div class="pitch-container" style="margin-bottom: 10px;">
                    ${[1, 2, 3, 4].map(pos => `
                        <div class="pitch-row">
                            ${players.filter(p => elementsMap.get(p.id).element_type === pos && p.stats.minutes > 0).map(p => {
                                const el = elementsMap.get(p.id);
                                return `<div class="player-node" onclick="alert('${el.web_name}: Pts ${p.stats.total_points}, Min ${p.stats.minutes}')">
                                    <div class="player-name">${el.web_name}</div>
                                    <div class="player-meta">${p.stats.total_points}</div>
                                </div>`;
                            }).join('')}
                        </div>
                    `).join('')}
                </div>
            `;
        };

        const renderTable = (matchElements, match) => {
            const sorted = [...matchElements].sort((a, b) => {
                const valA = state.liveSortKey === 'pts' ? a.stats.total_points : state.liveSortKey === 'bps' ? a.stats.bps : a.stats.defensive_contribution || 0;
                const valB = state.liveSortKey === 'pts' ? b.stats.total_points : state.liveSortKey === 'bps' ? b.stats.bps : b.stats.defensive_contribution || 0;
                return state.liveSortDir === 'desc' ? valB - valA : valA - valB;
            });
            const bps = [...matchElements].sort((a, b) => b.stats.bps - a.stats.bps).slice(0, 3);

            const homePlayers = matchElements.filter(e => elementsMap.get(e.id).team === match.team_h);
            const awayPlayers = matchElements.filter(e => elementsMap.get(e.id).team === match.team_a);

            return `
                <h3 class="section-sub">BPS Top 3</h3>
                <div class="stats-strip">${bps.map((p,i) => `
                    <div class="stat-card">
                        <div class="stat-label">${['3', '2', '1'][i]} pts</div>
                        <div class="stat-value">${elementsMap.get(p.id).web_name} (${p.stats.bps})</div>
                    </div>
                `).join('')}</div>
                <div class="pitch-layout">
                    ${renderPitch(match.team_h, homePlayers)}
                    ${renderPitch(match.team_a, awayPlayers)}
                </div>
                <div class="fdr-scroll-wrap" style="margin-top:10px;">
                    <table class="stats-table" id="liveStatsTable">
                        <thead>
                            <tr>
                                <th data-sort-key="name">Player ${state.liveSortKey === 'name' ? (state.liveSortDir === 'asc' ? '▲' : '▼') : ''}</th>
                                <th data-sort-key="team">Team ${state.liveSortKey === 'team' ? (state.liveSortDir === 'asc' ? '▲' : '▼') : ''}</th>
                                <th data-sort-key="min">Min ${state.liveSortKey === 'min' ? (state.liveSortDir === 'asc' ? '▲' : '▼') : ''}</th>
                                <th data-sort-key="pts">Pts ${state.liveSortKey === 'pts' ? (state.liveSortDir === 'asc' ? '▲' : '▼') : ''}</th>
                                <th data-sort-key="defCon">DefCon ${state.liveSortKey === 'defCon' ? (state.liveSortDir === 'asc' ? '▲' : '▼') : ''}</th>
                                <th data-sort-key="bps">BPS ${state.liveSortKey === 'bps' ? (state.liveSortDir === 'asc' ? '▲' : '▼') : ''}</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${sorted.map(e => {
                                const el = elementsMap.get(e.id);
                                return `<tr>
                                    <td>${el.web_name}</td>
                                    <td>${teamsMap.get(el.team).short_name}</td>
                                    <td>${e.stats.minutes}</td>
                                    <td>${e.stats.total_points}</td>
                                    <td>${e.stats.defensive_contribution || 0}</td>
                                    <td>${e.stats.bps}</td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        };

        container.innerHTML = `
            <div class="card">
                <h2 class="section-title">Live Matchday GW ${state.liveGw}</h2>
                <div id="matchSwitcher" class="pill-strip" style="margin-bottom:10px;">
                    ${gwFixtures.map((f, i) => {
                        const home = teamsMap.get(f.team_h);
                        const away = teamsMap.get(f.team_a);
                        return `<button type="button" class="pill-btn ${i === 0 ? 'active' : ''}" data-match-id="${f.id}">
                            ${home.short_name} ${f.team_h_score || 0} - ${f.team_a_score || 0} ${away.short_name}
                        </button>`;
                    }).join('')}
                </div>
                <div id="matchDetails"></div>
            </div>
        `;

        window.renderMatchDetails = (matchId) => {
            const match = gwFixtures.find(f => f.id == matchId);
            const matchElements = (liveData.elements || []).filter(e => {
                const el = elementsMap.get(e.id);
                return el && (el.team === match.team_h || el.team === match.team_a);
            });
            $('matchDetails').innerHTML = renderTable(matchElements, match);
        };

        container.addEventListener('click', (e) => {
            const th = e.target.closest('th[data-sort-key]');
            if (th) {
                const key = th.dataset.sortKey;
                if (state.liveSortKey === key) {
                    state.liveSortDir = state.liveSortDir === 'desc' ? 'asc' : 'desc';
                } else {
                    state.liveSortKey = key;
                    state.liveSortDir = 'desc';
                }
                const matchId = container.querySelector('.pill-btn.active').dataset.matchId;
                window.renderMatchDetails(matchId);
            }
        });

        window.renderMatchDetails(firstMatch.id);
        container.querySelectorAll('.pill-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                container.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                window.renderMatchDetails(e.target.dataset.matchId);
            });
        });

    } catch (e) {
        container.innerHTML = `<div class="card">Failed to load live data: ${escapeHtml(e.message)}</div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    registerServiceWorker();
    setupModals();

    $('langToggleBtn')?.addEventListener('click', () => {
      state.lang = state.lang === 'en' ? 'ar' : 'en';
      localStorage.setItem('fpl_lang', state.lang);
      applyLanguage();
    });

    $('teamForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      loadTeam($('teamIdInput').value);
    });

    $('coachForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      sendCoachMessage($('coachInput').value);
    });

    $('statsSortSelect')?.addEventListener('change', (e) => {
      state.statsSort = e.target.value;
      renderStatsTab();
    });

    $('resetPlanBtn')?.addEventListener('click', () => {
      state.planByGw = {};
      savePlanToStorage();
      renderPlanner();
    });

    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
          switchTab(btn.dataset.tab);
          if (btn.dataset.tab === 'live') renderLiveTab();
      });
    });

    applyLanguage();
    initData();
  });
})();
