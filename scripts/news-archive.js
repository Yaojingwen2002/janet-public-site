(function() {
  const state = {
    index: null,
    query: '',
    date: 'all',
    source: 'all',
    category: 'all',
    visibleCount: 24
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function loadJson(path) {
    if (window.JanetBriefing) return window.JanetBriefing.json(path);
    const response = await fetch(path, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Cannot load ${path}`);
    return response.json();
  }

  function option(value, label) {
    return `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  }
  const categoryLabel = value => ({news:'全球要闻',models:'模型动态',insights:'技术深度',insights2:'投资与商业',tools:'工具箱',agents:'智能体',research:'研究',business:'商业',open_source:'开放项目',creator_tools:'创作工具',china:'中国动态',creator:'创作者',papers:'论文'})[value] || value;

  function fillFilters(index) {
    const dateEl = document.getElementById('news-date-filter');
    const sourceEl = document.getElementById('news-source-filter');
    const categoryEl = document.getElementById('news-category-filter');
    if (dateEl) dateEl.innerHTML = option('all', '全部日期') + [...new Set(index.editions.map(e => e.date))].map(date => option(date, date)).join('');
    if (sourceEl) sourceEl.innerHTML = option('all', '全部来源') + index.sources.map((source) => option(source, source)).join('');
    if (categoryEl) categoryEl.innerHTML = option('all', '全部分类') + index.categories.map((category) => option(category, categoryLabel(category))).join('');
  }

  function matchedStory(edition) {
    const query = state.query.trim().toLowerCase();
    return query && state.search?.[edition.edition_id]?.find(([title,source]) =>
      [title,source].join(' ').toLowerCase().includes(query));
  }

  function editionMatches(edition) {
    const q = state.query.trim().toLowerCase();
    if (state.date !== 'all' && edition.date !== state.date) return false;
    if (state.source !== 'all' && !(edition.top_sources || []).includes(state.source)) return false;
    if (state.category !== 'all' && !(edition.top_categories || []).includes(state.category)) return false;
    if (!q) return true;
    return !!matchedStory(edition) || [
      edition.title,
      edition.summary,
      edition.date,
      ...(edition.top_sources || []),
      ...(edition.top_categories || []),
      ...(edition.top_categories || []).map(categoryLabel),
      edition.lead_story?.title
    ].join(' ').toLowerCase().includes(q);
  }

  function editionEngagement(edition, compact) {
    const editionId = edition.edition_id || edition.date || '';
    const title = edition.title || 'Janet 快车箱';
    const url = edition.url || '#';
    const commentUrl = url && url !== '#' ? String(url).split('#')[0] + '#daily-comments' : '#daily-comments';
    const actionClass = compact ? 'news-secondary-actions' : 'news-card-actions';
    const safeEditionId = escapeHtml(editionId);
    const safeTitle = escapeHtml(title);
    const safeUrl = escapeHtml(url);
    const safeCommentUrl = escapeHtml(commentUrl);

    return `
      <div class="${actionClass} engagement-triplet">
        <div class="news-reactions" data-edition-id="${safeEditionId}" data-edition-title="${safeTitle}" data-edition-url="${safeUrl}" aria-label="本期反馈">
          <button class="reaction-btn" type="button" data-reaction-type="like" aria-label="觉得有用">
            <span class="engagement-symbol" aria-hidden="true">+</span><span>有用</span><span class="reaction-count" data-reaction-count>0</span>
          </button>
        </div>
        <a class="comment-toggle-btn" href="${safeCommentUrl}" data-edition-id="${safeEditionId}" data-edition-title="${safeTitle}">
          <span class="engagement-symbol" aria-hidden="true">··</span><span>评论</span><span class="comment-count" data-comment-count data-edition-id="${safeEditionId}">0</span>
        </a>
        <div class="share-wrap">
          <button class="share-btn" type="button" data-share-toggle aria-haspopup="menu" aria-expanded="false"><span class="engagement-symbol" aria-hidden="true">↗</span><span>转发</span></button>
          <div class="share-menu" role="menu" hidden>
            <button class="share-item" type="button" data-share-action="copy">复制链接</button>
            <button class="share-item" type="button" data-share-action="x">转发到 X</button>
            <button class="share-item" type="button" data-share-action="weibo">转发到微博</button>
          </div>
        </div>
      </div>
    `;
  }

  function editionOpenAction(url, className, label) {
    if (!url || url === '#') {
      return `<span class="${className} is-disabled" aria-disabled="true">仅保留数据</span>`;
    }
    return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="${className}">${escapeHtml(label)}</a>`;
  }

  function editionCard(edition, featured) {
    const sources = (edition.top_sources || []).slice(0, 4).map((source) => `<span>${escapeHtml(source)}</span>`).join('');
    const categories = (edition.top_categories || []).slice(0, 4).map((category) => `<span>${escapeHtml(categoryLabel(category))}</span>`).join('');
    const date = new Date(`${edition.date}T00:00:00+08:00`);
    const month = Number.isNaN(date.getTime()) ? edition.date.slice(5, 7) : date.toLocaleString('en-US', { month: 'short', timeZone: 'Asia/Taipei' });
    const day = edition.date ? edition.date.slice(8, 10) : '--';
    const year = edition.date ? edition.date.slice(0, 4) : '----';
    const signalCount = edition.edition_items_count || edition.signal_count || 0;
    const sourceCount = (edition.top_sources || []).length;
    const match = !featured && matchedStory(edition);
    const summary = match ? match.filter(Boolean).join(' · ') : edition.summary || edition.lead_story?.title || '';
    const url = edition.url || '#';

    if (featured) {
      return `
        <article class="le-card news-edition-card news-edition-card--featured rv-scale">
          <div class="le-body">
            <div class="le-meta">
              <span class="le-issue">${escapeHtml(edition.date)}</span>
              <span>完整晨报 · 全文播报</span>
            </div>
            <h3 class="le-title">${escapeHtml(edition.title || 'Janet 快车箱')}</h3>
            <p class="le-thesis">${escapeHtml(summary)}</p>
            <div class="news-chip-row">${sources}${categories}</div>
            <div class="le-stats">
              <div class="le-stat"><strong>${escapeHtml(signalCount)}</strong>条信号</div>
              <div class="le-stat"><strong>${escapeHtml(sourceCount)}</strong>个主要来源</div>
            </div>
            <div class="news-edition-actions">
              ${editionOpenAction(url, 'news-edition-open', '打开本期 ↗')}
            </div>
            ${editionEngagement(edition, false)}
          </div>
          <div class="le-panel" data-issue="${escapeHtml(edition.date)}">
            ${/^\d{4}-\d{2}-\d{2}$/.test(edition.date) ? `<img class="news-cover-preview" src="data/${escapeHtml(edition.edition_id)}/preview.webp" alt="本期晨报封面" loading="lazy">` : ''}
            <div class="le-panel-tag">Latest</div>
            <div class="le-panel-num">${escapeHtml(signalCount)}<span>条精选</span></div>
          </div>
        </article>
      `;
    }

    return `
      <article class="edition-card news-edition-card rv-fade">
        <div class="ec-date-panel">
          <div class="ec-month">${escapeHtml(month)}</div>
          <div class="ec-day">${escapeHtml(day)}</div>
          <div class="ec-year">${escapeHtml(year)}</div>
        </div>
        <div class="ec-body">
          <div class="ec-title">${escapeHtml(edition.title || 'Janet 快车箱')}</div>
          <p class="ec-thesis">${escapeHtml(summary)}</p>
          <div class="ec-tags news-chip-row">${sources}${categories}</div>
        </div>
        <div class="ec-action">
          <div class="ec-stats">
            <div class="ec-stat"><strong>${escapeHtml(signalCount)}</strong> 条信号</div>
            <div class="ec-stat"><strong>${escapeHtml(sourceCount)}</strong> 个主要来源</div>
          </div>
          ${editionOpenAction(url, 'ec-open', '打开本期 →')}
          ${editionEngagement(edition, true)}
        </div>
      </article>
    `;
  }

  function renderLatest(index) {
    const latest = index.editions.find((edition) => edition.edition_id === index.latest_edition_id) || index.editions[0];
    const container = document.getElementById('latest-edition');
    if (!container || !latest) return;
    container.innerHTML = `
      <span class="section-kicker">Latest</span>
      ${editionCard(latest, true)}
    `;
  }

  function renderList(notify = true) {
    const list = document.getElementById('news-archive-list');
    const count = document.getElementById('news-result-count');
    if (!list || !state.index) return;
    const editions = state.index.editions.filter(editionMatches);
    if (count) count.textContent = `${editions.length} 期`;
    const count2 = document.getElementById('news-result-count-2');
    if (count2) count2.textContent = `${editions.length} 期`;
    list.innerHTML = editions.length
      ? editions.slice(0, state.visibleCount).map((edition) => editionCard(edition, false)).join('')
      : '<p class="news-empty">没有匹配的晨报，请调整关键词或清除筛选。</p>';
    const more = document.getElementById('news-load-more');
    if (more) { more.hidden = editions.length <= state.visibleCount; more.textContent = `加载更多晨报（还剩 ${Math.max(0, editions.length-state.visibleCount)} 期）`; }
    if (notify) document.dispatchEvent(new CustomEvent('janet:content-rendered'));
  }

  function bindFilters() {
    const controls = {
      query: document.getElementById('news-search'),
      date: document.getElementById('news-date-filter'),
      source: document.getElementById('news-source-filter'),
      category: document.getElementById('news-category-filter')
    };
    const clear = document.getElementById('news-clear');
    const more = document.getElementById('news-load-more');
    const initial = new URL(location.href);
    const limit = Math.max(24, Math.ceil(state.index.editions.length / 24) * 24);
    const requested = Number(initial.searchParams.get('limit'));
    if (Number.isInteger(requested) && requested > 0) state.visibleCount = Math.min(limit, Math.ceil(requested / 24) * 24);
    let timer;
    function refresh(reset = true) {
      clearTimeout(timer);
      if (reset) state.visibleCount = 24;
      const url = new URL(location.href);
      for (const [key, field] of Object.entries(controls)) {
        state[key] = field.value;
        if (field.value === (key === 'query' ? '' : 'all')) url.searchParams.delete(key);
        else url.searchParams.set(key, field.value);
      }
      if (state.visibleCount === 24) url.searchParams.delete('limit');
      else url.searchParams.set('limit', state.visibleCount);
      if (url.href !== location.href) history.replaceState(history.state, '', url);
      clear.disabled = !state.query && [state.date, state.source, state.category].every(x => x === 'all');
      renderList();
    }
    for (const [key, field] of Object.entries(controls)) {
      const value = initial.searchParams.get(key);
      if (value && (key === 'query' || [...field.options].some(option => option.value === value))) field.value = value;
      state[key] = field.value;
      if (key === 'query') field.addEventListener('input', event => {
        if (event.isComposing) return;
        clearTimeout(timer);
        timer = setTimeout(refresh, 180);
      });
      else field.addEventListener('change', () => refresh());
    }
    clear.disabled = !state.query && [state.date, state.source, state.category].every(x => x === 'all');
    clear.addEventListener('click', () => {
      for (const [key, field] of Object.entries(controls)) field.value = key === 'query' ? '' : 'all';
      refresh();
      controls.query.focus({ preventScroll: true });
    });
    more.addEventListener('click', () => {
      const firstNew = state.visibleCount;
      state.visibleCount += 24;
      refresh(false);
      const card = document.getElementById('news-archive-list').children[firstNew];
      if (card) { card.tabIndex = -1; card.focus({ preventScroll: true }); }
    });
  }

  async function init() {
    try {
      state.index = await loadJson('data/news-index.json');
      fillFilters(state.index);
      renderLatest(state.index);
      bindFilters();
      renderList(false);
      loadJson('data/archive-search.json').then(data => {
        if (data.latest !== state.index.latest_edition_id) return;
        state.search = data.search;
        if (state.query) renderList();
      }).catch(() => { document.getElementById('news-search').placeholder = '搜索期刊、来源或摘要'; });
      document.dispatchEvent(new CustomEvent('janet:content-rendered'));
    } catch (error) {
      const list = document.getElementById('news-archive-list');
      document.querySelectorAll('#news-result-count, #news-result-count-2').forEach(n => { n.textContent = '暂不可用'; });
      if (list) list.innerHTML = '<p class="news-empty">晨报索引暂时不可用。<a href="news.html">重新载入归档</a></p>';
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
