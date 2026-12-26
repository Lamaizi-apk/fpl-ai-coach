(() => {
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
    isFallback: false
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
        banner.textContent = `${teamLabel}${state.isFallback || state.hasError ? t('offlineNotice') : t('liveNotice')}`;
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

    return `
      <div class="player-node ${flagged ? 'flagged' : ''}" title="${escapeHtml(p.fullName || p.name)}">
        <div class="player-badges">${capHtml}${injHtml}</div>
        <div class="player-team-pos">${escapeHtml(p.team)} · ${escapeHtml(p.position)}</div>
        <div class="player-name">${escapeHtml(p.name)}</div>
        <div class="player-meta">£${p.price.toFixed(1)}m · ${p.form}</div>
        <div class="player-fdr ${fdrClass}">${escapeHtml(p.nextOpponent)}</div>
      </div>
    `;
  }

  function renderSquad() {
    const pitchEl = $('pitchRows');
    const benchEl = $('benchRow');
    if (!pitchEl || !benchEl) return;

    const starters = state.squad.filter((p) => p.isStarter);
    const bench = state.squad.filter((p) => !p.isStarter);

    const rows = [1, 2, 3, 4].map((posType) => {
      const players = starters.filter((p) => p.elementType === posType);
      return `<div class="pitch-row">${players.map(renderPlayerCard).join('')}</div>`;
    });

    pitchEl.innerHTML = rows.join('');
    benchEl.innerHTML = bench.map(renderPlayerCard).join('');
  }

  function renderInsights() {
    if (!state.bootstrap) return;
    const nextGwId = state.nextEvent ? state.nextEvent.id : state.currentGw + 1;

    // 1. Captain Picker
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

    // 2. Transfer Suggestions (strictly active status === 'a' replacements)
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
    } catch (err) {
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

      state.hasError = false;
      renderAll();
    } catch (err) {
      console.error('Failed loading team:', err);
      state.hasError = true;
      state.isFallback = true;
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

  function setupSettingsModal() {
    const modal = $('settingsModal');
    const openBtn = $('settingsBtn');
    const closeBtn = $('closeSettingsBtn');
    const saveBtn = $('saveSettingsBtn');
    const resetBtn = $('resetSettingsBtn');
    const urlInput = $('apiBaseUrlInput');

    openBtn?.addEventListener('click', () => {
      urlInput.value = window.FplApi.getApiBaseUrl();
      modal.classList.add('open');
    });

    closeBtn?.addEventListener('click', () => {
      modal.classList.remove('open');
    });

    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });

    resetBtn?.addEventListener('click', () => {
      urlInput.value = '';
    });

    saveBtn?.addEventListener('click', () => {
      window.FplApi.setApiBaseUrl(urlInput.value);
      modal.classList.remove('open');
      initData();
    });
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
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    registerServiceWorker();
    setupSettingsModal();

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

    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    applyLanguage();
    initData();
  });
})();
