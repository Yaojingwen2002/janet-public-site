// One edition snapshot per page. Don't mix different deployments across the globe, audio and text.
(() => {
  'use strict';
  const requests = new Map();
  function json(path) {
    const url = new URL(path, document.baseURI).href;
    if (!requests.has(url)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const request = fetch(url, { cache: 'no-cache', signal: controller.signal })
        .then(response => {
          if (!response.ok) throw new Error('HTTP ' + response.status);
          return response.json();
        })
        .catch(error => { requests.delete(url); throw error; })
        .finally(() => clearTimeout(timeout));
      requests.set(url, request);
    }
    return requests.get(url);
  }
  window.JanetBriefing = { json };

  const target = document.querySelector('[data-briefing-audio]:not([data-content-url])');
  if (!target) return;
  const banner = document.createElement('div');
  banner.className = 'briefing-update';
  banner.setAttribute('role', 'status');
  target.before(banner);
  const day = new Date().toISOString().slice(0, 10); // 08:00 Taipei is midnight UTC.
  const dateNode = document.querySelector('[data-signal-edition]');
  const shortcuts = document.querySelectorAll('[data-latest-link]');
  json('data/news-index.json').then(index => {
    const edition = index.editions.find(item => item.edition_id === index.latest_edition_id);
    const date = edition?.date;
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^data\/\d{4}-\d\d-\d\d(?:-v\d+)?\/output\.html$/.test(edition.url)) {
      throw new Error('Unknown edition');
    }
    if (dateNode) dateNode.textContent = date;
    shortcuts.forEach(link => {
      link.href = edition.url;
      link.textContent = '读 ' + date.slice(5).replace('-', '/') + ' 晨报';
      link.setAttribute('aria-label', '阅读 ' + date + ' 晨报 · ' + edition.title);
    });
    const strip = document.querySelector('[data-edition-strip]');
    if (strip) {
      strip.href = edition.url;
      strip.querySelector('small').textContent = date + '  /  ' + edition.edition_items_count + ' 条新闻';
      strip.querySelector('strong').textContent = edition.title;
      const image = document.createElement('img');
      image.alt = '';
      image.fetchPriority = 'high';
      image.addEventListener('error', () => image.remove());
      image.src = edition.url.replace('output.html','preview.webp');
      strip.prepend(image);
    }
    const delayed = date < day;
    banner.classList.toggle('is-delayed', delayed);
    const copy = document.createElement('span');
    copy.textContent = delayed ? day + ' 晨报尚未发布 · 最近一期 ' + date : '最新一期 ' + date;
    const link = document.createElement('a');
    link.href = 'news-desk.html';
    link.textContent = '查看来源与采集 ↗';
    banner.replaceChildren(copy, link);
  }).catch(() => {
    if (dateNode) dateNode.textContent = '暂不可用';
    banner.textContent = '暂时无法核对更新日期，请稍后重试。';
  });
})();
