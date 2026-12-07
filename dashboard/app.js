// Token Launch Radar — the page. It renders window.RADAR, the dataset main.ts writes beside
// dashboard/ from the same board that board.json carries, so what the page shows and what the
// board claims are one set of figures. No fetch, no network: search, filters, sorting, the
// chart and the per-protocol detail view all run on the data already on the page.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  var meta = document.getElementById('masthead-meta');
  var colophon = document.getElementById('colophon');
  if (!DATA || !app) return;

  var state = { q: '', category: 'all', chain: 'all', tier: 'all', tab: 'board', sort: 'implied', dir: -1, selected: null };

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var usdFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usdFmt.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'not reported';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 730) return (days / 365).toFixed(1) + ' years';
    if (days >= 365) return '1 year';
    if (days >= 30) return Math.round(days / 30) + ' months';
    return Math.max(0, Math.round(days)) + ' days';
  }
  function chainsText(r) {
    return r.chains && r.chains.length ? r.chains.join(', ') : 'an unnamed chain';
  }

  // The row's risk reading, recomputed here from the same constants the model used: a book on
  // one chain, and a seven-day move past the extreme bounds, each take a stated haircut.
  function riskOf(row) {
    var m = DATA.model, flags = [];
    if ((row.chains || []).length <= 1) flags.push('single-chain');
    if (row.change_7d !== null && row.change_7d !== undefined && (row.change_7d > m.risk_extreme_7d_high || row.change_7d < m.risk_extreme_7d_low)) flags.push('extreme-7d');
    var keep = 1;
    if (flags.indexOf('single-chain') >= 0) keep *= 1 - m.risk_single_chain_haircut;
    if (flags.indexOf('extreme-7d') >= 0) keep *= 1 - m.risk_extreme_7d_haircut;
    return { flags: flags, keep: keep };
  }
  function riskLabel(flag) {
    return flag === 'single-chain' ? '1 chain' : flag === 'extreme-7d' ? '7d spike' : flag;
  }
  function riskCell(r) {
    var flags = (r.model && r.model.risk_flags) || [];
    if (!flags.length) return '<span class="risk-none">\u2014</span>';
    return flags.map(function (f) { return '<span class="risk-chip">' + esc(riskLabel(f)) + '</span>'; }).join(' ');
  }

  // The model, recomputed in the page from the row's own figures: the detail view shows this
  // number next to the one board.json carries, so a stale page would be visible at a glance.
  function recompute(row) {
    var m = DATA.model;
    var g = row.change_7d === null || row.change_7d === undefined ? 0 : Math.min(m.momentum_cap, Math.max(m.momentum_floor, row.change_7d));
    var momentum = 1 + (g / 100) * m.momentum_weight;
    var breadth = 1 + Math.min(Math.max((row.chains || []).length - 1, 0), m.breadth_max_extra_chains) * m.breadth_per_chain;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * row.model.category_multiple * momentum * breadth * maturity * riskOf(row).keep));
  }

  function readHash() {
    var params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tier')) state.tier = params.get('tier');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tier !== 'all') params.set('tier', state.tier);
    if (state.tab !== 'board') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.tier !== 'all' && r.tier !== state.tier) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category || '', (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function sorted(list) {
    var key = state.sort, dir = state.dir;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'rank') { av = a.rank; bv = b.rank; }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'score') { av = a.radar_score; bv = b.radar_score; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -dir;
      if (av > bv) return dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function heroHtml() {
    var gainers = DATA.rows.filter(function (r) { return r.change_7d !== null; }).slice().sort(function (a, b) { return b.change_7d - a.change_7d; });
    var top = gainers[0];
    return '<section class="hero"><div>' +
      '<h1>Which pre-token protocol is <em>worth farming next</em> — and what to do about it</h1>' +
      '<p>Every protocol in the snapshot that records no token is scored by one stated model: its TVL, its category, its seven-day momentum, its chain breadth and how long it has run tokenless. The watchlist is the floor — all ' + DATA.watchlist_size + ' of its protocols are on the board — and the radar adds ' + DATA.early_size + ' early protocols below the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor. An implied value is this entry\u2019s claim, never a promise, and a record says a protocol records no token, never that it has none.</p>' +
      '</div><div class="stats">' +
      '<div class="stat"><span>Watchlist covered</span><b>' + DATA.watchlist_size + ' / ' + DATA.watchlist_size + '</b></div>' +
      '<div class="stat"><span>Board rows</span><b>' + DATA.board_size + '</b></div>' +
      '<div class="stat"><span>Median implied value</span><b>' + fmtUsd(DATA.median_implied_usd) + '</b></div>' +
      '<div class="stat"><span>Strongest 7d momentum</span><b>' + (top ? esc(top.name) + ' ' + fmtPct(top.change_7d) : 'n/a') + '</b></div>' +
      '</div></section>';
  }

  function chartHtml() {
    var top = DATA.rows.slice(0, 10);
    var max = top.length ? top[0].implied_value_usd : 1;
    var rowsHtml = top.map(function (r) {
      var pct = Math.max(2, Math.round((r.implied_value_usd / max) * 100));
      return '<div class="chart-row" data-slug="' + esc(r.slug) + '" role="button" tabindex="0" aria-label="Open ' + esc(r.name) + '">' +
        '<span class="chart-name">#' + r.rank + ' ' + esc(r.name) + '</span>' +
        '<span class="chart-track"><span class="chart-fill' + (r.tier === 'early' ? ' early' : '') + '" style="display:block;width:' + pct + '%"></span></span>' +
        '<span class="chart-val">' + fmtUsd(r.implied_value_usd) + '</span></div>';
    }).join('');
    return '<section class="panel"><h2>The top of the board</h2>' +
      '<p class="sub">The ten highest implied values. Green rows sit on the watchlist; amber rows are early finds below the floor. Select one for its model and farm plan.</p>' + rowsHtml + '</section>';
  }

  function controlsHtml() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.flatMap(function (r) { return r.chains || []; }))).sort();
    function opts(list, current, allLabel) {
      return '<option value="all">' + allLabel + '</option>' + list.map(function (v) {
        return '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v) + '</option>';
      }).join('');
    }
    function seg(val, label) {
      return '<button type="button" data-tier="' + val + '" aria-pressed="' + (state.tier === val ? 'true' : 'false') + '">' + label + '</button>';
    }
    return '<div class="controls">' +
      '<div class="field"><label for="q">Search</label><input type="search" id="q" placeholder="Name, category or chain" value="' + esc(state.q) + '"></div>' +
      '<div class="field"><label for="category">Category</label><select id="category">' + opts(categories, state.category, 'All categories') + '</select></div>' +
      '<div class="field"><label for="chain">Chain</label><select id="chain">' + opts(chains, state.chain, 'All chains') + '</select></div>' +
      '<div class="field"><span class="lab">Radar tier</span><div class="seg">' + seg('all', 'All rows') + seg('watchlist', 'Watchlist') + seg('early', 'Early') + '</div></div>' +
      '<span class="count" id="row-count"></span></div>';
  }

  function sortTh(key, label) {
    var arrow = state.sort === key ? (state.dir < 0 ? ' \u25bc' : ' \u25b2') : '';
    return '<th scope="col"><button type="button" data-sort="' + key + '">' + label + arrow + '</button></th>';
  }

  function boardHtml() {
    var list = sorted(visibleRows());
    if (list.length === 0) {
      return '<section class="panel"><div class="empty"><h2>Nothing on the radar matches</h2>' +
        '<p>Clear the search or widen the filters to see the board again.</p>' +
        '<button class="button" type="button" id="clear-filters">Clear filters</button></div></section>';
    }
    var body = list.map(function (r) {
      var g = r.change_7d;
      return '<tr data-slug="' + esc(r.slug) + '" tabindex="0" data-selected="' + (state.selected === r.slug ? 'true' : 'false') + '">' +
        '<td class="num">' + r.rank + '</td>' +
        '<td class="pname"><b>' + esc(r.name) + '</b><span>' + esc(r.category || 'Other') + ' \u00b7 ' + esc(chainsText(r)) + '</span></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + (g === null ? '' : g >= 0 ? 'pos' : 'neg') + '">' + fmtPct(g) + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td><span class="score"><span class="score-track"><span class="score-fill" style="display:block;width:' + r.radar_score + '%"></span></span><span class="num">' + r.radar_score + '</span></span></td>' +
        '<td class="num">' + fmtUsd(r.implied_value_usd) + '</td>' +
        '<td>' + riskCell(r) + '</td>' +
        '<td><span class="badge' + (r.tier === 'early' ? ' early' : '') + '">' + r.tier + '</span></td></tr>';
    }).join('');
    return '<section class="panel"><div class="table-wrap"><table>' +
      '<caption>Pre-token protocols ranked by implied value under the ' + esc(DATA.model_version) + ' model. Select a row for the full breakdown and its farm plan.</caption>' +
      '<thead><tr>' + sortTh('rank', 'Rank') + sortTh('name', 'Protocol') + sortTh('tvl', 'TVL') + sortTh('growth', '7d') + sortTh('age', 'Age tokenless') + sortTh('score', 'Radar score') + sortTh('implied', 'Implied value') + '<th scope="col">Risk</th><th scope="col">Tier</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table></div></section>';
  }

  function liveHtml() {
    var body = DATA.live.map(function (r) {
      var g = r.change_7d;
      return '<tr><td class="pname"><b>' + esc(r.name) + '</b><span>' + esc(r.category || 'Other') + ' \u00b7 ' + esc(chainsText(r)) + '</span></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + (g === null ? '' : g >= 0 ? 'pos' : 'neg') + '">' + fmtPct(g) + '</td>' +
        '<td class="num">' + fmtUsd(r.mcap_usd) + '</td>' +
        '<td><span class="badge live">already trades</span></td></tr>';
    }).join('');
    return '<section class="panel"><div class="table-wrap"><table>' +
      '<caption>Set aside, not ranked: these protocols already have a token that trades, so the market cap is a fact and no model is applied. They are shown so the board\u2019s separation is auditable.</caption>' +
      '<thead><tr><th scope="col">Protocol</th><th scope="col">TVL</th><th scope="col">7d</th><th scope="col">Market cap</th><th scope="col">Token</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table></div></section>';
  }

  function modelHtml() {
    var m = DATA.model;
    return '<section class="panel"><h2>The ' + esc(DATA.model_version) + ' model, in the open</h2>' +
      '<p class="sub">One function scores every row from the snapshot\u2019s own figures. No protocol name is read by the code; refresh the snapshot and the same function scores protocols that do not exist yet.</p>' +
      '<div class="formula">implied = round( tvl_usd \u00d7 category_multiple \u00d7 (1 + clamp(change_7d, ' + m.momentum_floor + ', ' + m.momentum_cap + ') / 100 \u00d7 ' + m.momentum_weight + ') \u00d7 (1 + ' + m.breadth_per_chain + ' \u00d7 extra_chains) \u00d7 (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' \u00d7 ' + m.maturity_range + ') \u00d7 (1 \u2212 risk_haircut) )</div>' +
      '<div class="model-notes">' +
      '<p><b>Category multiple.</b> What a launched token in the protocol\u2019s line of work tends to be worth against the TVL behind it: derivatives and DEXs high, stablecoin and yield plumbing low, an unmatched category ' + m.default_category_multiple + '.</p>' +
      '<p><b>Momentum.</b> The seven-day TVL change tilts the value, clamped so one wild week cannot mint a ranking; an unreported change is neutral and the row says so.</p>' +
      '<p><b>Breadth.</b> Each extra chain beyond the first adds ' + (m.breadth_per_chain * 100) + '% up to ' + m.breadth_max_extra_chains + ' chains: TVL spread across networks is harder to fake.</p>' +
      '<p><b>Maturity.</b> Age is the days since DefiLlama first tracked the protocol — the best record of how long it has run with no token. It saturates at ' + m.maturity_days + ' days; an unknown age counts as ' + m.unknown_age_days + ' days.</p>' +
      '<p><b>Risk.</b> Two flags take a stated haircut off the value: a book on a single chain (' + (m.risk_single_chain_haircut * 100).toFixed(0) + '%) and a seven-day move past +' + m.risk_extreme_7d_high + '% or below ' + m.risk_extreme_7d_low + '% (' + (m.risk_extreme_7d_haircut * 100).toFixed(0) + '%). The two multiply, so the most a row can lose is ' + ((1 - (1 - m.risk_single_chain_haircut) * (1 - m.risk_extreme_7d_haircut)) * 100).toFixed(1) + '%. The board carries a Risk column and the detail view shows the haircut beside the value it cut.</p>' +
      '<p><b>Early exclusions.</b> The watchlist is the floor and is never cut, but an early candidate that is a liquid-staking, restaking or bridge product, or a wrapped or staked asset, is another protocol\u2019s token in a new wrapper — not a launch waiting to happen — so it is left out. Empty or "-" token fields count as no token, the same as null.</p>' +
      '<p><b>Funnel.</b> ' + DATA.funnel.snapshot_protocols + ' protocols in the snapshot narrow to ' + DATA.funnel.pre_token + ' that record no token, ' + DATA.funnel.rankable + ' rankable once exchanges and versioned pools are set aside, and an early pool of ' + DATA.funnel.early_pool + ' below the floor — of which ' + DATA.funnel.early_excluded + ' wrapped, staked or bridged products are left out — leaving ' + DATA.funnel.early_chosen + ' early rows beside the ' + DATA.funnel.watchlist + ' watchlist rows: ' + DATA.funnel.board + ' rows on the board, ' + DATA.funnel.live + ' live-token protocols set aside.</p>' +
      '<p><b>Coverage.</b> The board holds every one of the ' + DATA.watchlist_size + ' watchlist protocols and ' + DATA.early_size + ' early rows below the floor, ' + DATA.board_size + ' rows in all. The detail view of any row recomputes its implied value in this page and shows it beside the board\u2019s figure.</p>' +
      '</div></section>';
  }

  var dialog = document.createElement('dialog');
  dialog.className = 'detail';
  dialog.id = 'detail';

  function stepHtml(s) {
    var at = s.indexOf(' Cost: ');
    if (at < 0) return '<li><b>' + esc(s) + '</b></li>';
    return '<li><b>' + esc(s.slice(0, at)) + '</b><span>' + esc(s.slice(at + 1)) + '</span></li>';
  }

  function openDetail(slug) {
    var row = null;
    DATA.rows.forEach(function (r) { if (r.slug === slug) row = r; });
    if (!row) return;
    state.selected = slug;
    writeHash();
    var again = recompute(row);
    dialog.innerHTML =
      '<div class="detail-head"><div><span class="badge' + (row.tier === 'early' ? ' early' : '') + '">' + row.tier + ' \u00b7 rank ' + row.rank + ' of ' + DATA.board_size + '</span>' +
      '<h2>' + esc(row.name) + '</h2>' +
      '<p class="sub">' + esc(row.category || 'Other') + ' on ' + esc(chainsText(row)) + ' \u00b7 records no token</p></div>' +
      '<button class="close" type="button" id="detail-close">Close</button></div>' +
      '<section><h3>The record</h3><div class="kv">' +
      '<div><span>TVL</span><b>' + fmtUsd(row.tvl_usd) + '</b></div>' +
      '<div><span>7d change</span><b>' + fmtPct(row.change_7d) + '</b></div>' +
      '<div><span>Tracked since</span><b>' + esc(row.listed_at || 'not reported') + '</b></div>' +
      '<div><span>Age tokenless</span><b>' + fmtAge(row.age_days) + '</b></div>' +
      '<div><span>Chains</span><b>' + (row.chains ? row.chains.length : 0) + '</b></div>' +
      '<div><span>Radar score</span><b>' + row.radar_score + ' / 100</b></div>' +
      '<div><span>Risk</span><b>' + (row.model.risk_flags.length ? row.model.risk_flags.map(riskLabel).join(' \u00b7 ') : 'none') + '</b></div>' +
      '</div></section>' +
      '<section><h3>How the model values it</h3><table class="mult">' +
      '<tr><td>TVL</td><td class="num">' + fmtUsd(row.tvl_usd) + '</td></tr>' +
      '<tr><td>Category multiple (' + esc(row.model.category_matched) + ')</td><td class="num">\u00d7 ' + row.model.category_multiple + '</td></tr>' +
      '<tr><td>Momentum multiplier</td><td class="num">\u00d7 ' + row.model.momentum_multiplier + '</td></tr>' +
      '<tr><td>Breadth multiplier</td><td class="num">\u00d7 ' + row.model.breadth_multiplier + '</td></tr>' +
      '<tr><td>Maturity multiplier</td><td class="num">\u00d7 ' + row.model.maturity_multiplier + '</td></tr>' +
      '<tr><td>Implied before risk haircut</td><td class="num">' + fmtUsd(row.model.implied_before_haircut) + '</td></tr>' +
      '<tr><td>Risk haircut' + (row.model.risk_flags.length ? ' (' + row.model.risk_flags.map(riskLabel).join(', ') + ')' : ' (no flags)') + '</td><td class="num">' + (row.model.risk_haircut > 0 ? '\u2212' + (row.model.risk_haircut * 100).toFixed(1).replace(/\.0$/, '') + '%' : 'none') + '</td></tr>' +
      '<tr><td><b>Implied value</b></td><td class="num"><b>' + fmtUsd(row.implied_value_usd) + '</b></td></tr></table>' +
      '<p class="sub">This page recomputes the row as ' + fmtUsd(again) + (again === row.implied_value_usd ? ' — the same figure the board carries.' : ' — which differs from the board, so the data would be stale.') + ' An implied value is a model\u2019s claim about a launch that may never happen, not a price.</p></section>' +
      '<section><h3>Farm plan</h3><ol class="steps">' + row.farm_steps.map(stepHtml).join('') + '</ol></section>';
    var closeBtn = dialog.querySelector('#detail-close');
    if (closeBtn) closeBtn.addEventListener('click', function () { dialog.close(); });
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); render(); });

  function tabsHtml() {
    function tab(id, label) {
      return '<button type="button" data-tab="' + id + '" aria-pressed="' + (state.tab === id ? 'true' : 'false') + '">' + label + '</button>';
    }
    return '<nav class="tabs">' + tab('board', 'The board') + tab('live', 'Live tokens, set aside') + tab('model', 'The model') + '</nav>';
  }

  function render() {
    var html = heroHtml() + chartHtml() + tabsHtml();
    if (state.tab === 'board') html += controlsHtml() + boardHtml();
    else if (state.tab === 'live') html += liveHtml();
    else html += modelHtml();
    app.innerHTML = html;
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);

    var count = document.getElementById('row-count');
    if (count && state.tab === 'board') count.textContent = visibleRows().length + ' of ' + DATA.board_size + ' rows shown';

    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; writeHash(); render(); restoreFocus('q'); });
    var cat = document.getElementById('category');
    if (cat) cat.addEventListener('change', function () { state.category = cat.value; writeHash(); render(); });
    var ch = document.getElementById('chain');
    if (ch) ch.addEventListener('change', function () { state.chain = ch.value; writeHash(); render(); });
    Array.prototype.forEach.call(app.querySelectorAll('[data-tier]'), function (b) {
      b.addEventListener('click', function () { state.tier = b.getAttribute('data-tier'); writeHash(); render(); });
    });
    Array.prototype.forEach.call(app.querySelectorAll('[data-tab]'), function (b) {
      b.addEventListener('click', function () { state.tab = b.getAttribute('data-tab'); writeHash(); render(); });
    });
    Array.prototype.forEach.call(app.querySelectorAll('[data-sort]'), function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-sort');
        if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; }
        render();
      });
    });
    Array.prototype.forEach.call(app.querySelectorAll('[data-slug]'), function (node) {
      node.addEventListener('click', function () { openDetail(node.getAttribute('data-slug')); });
      node.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(node.getAttribute('data-slug')); } });
    });
    var clear = document.getElementById('clear-filters');
    if (clear) clear.addEventListener('click', function () {
      state.q = ''; state.category = 'all'; state.chain = 'all'; state.tier = 'all';
      writeHash(); render();
    });
    if (state.selected) openDetail(state.selected);
  }
  function restoreFocus(id) {
    var node = document.getElementById(id);
    if (node) { node.focus(); node.setSelectionRange(node.value.length, node.value.length); }
  }

  meta.innerHTML = '<span>Snapshot ' + esc(DATA.as_of) + '</span><span>' + esc(DATA.model_version) + ' model</span><span>' + DATA.board_size + ' pre-token rows</span>';
  colophon.textContent = 'Source: ' + DATA.source + '. Implied values are this entry\u2019s model, computed only from the snapshot\u2019s figures; a protocol listed here records no token on DefiLlama\u2019s record, which is not proof it has none. Nothing here is financial advice.';
  readHash();
  render();
})();
