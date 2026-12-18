(() => {
  'use strict';
  const counts = new Map();
  const number = new Intl.NumberFormat('zh-CN');
  const compact = new Intl.NumberFormat('zh-CN', {
    notation: 'compact', maximumFractionDigits: 1
  });
  const marker = '[data-x-home-views]';
  const svgNS = 'http://www.w3.org/2000/svg';
  function createBadge() {
    const badge = document.createElement('div');
    badge.dataset.xHomeViews = '';
    const icon = document.createElementNS(svgNS, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const bars = document.createElementNS(svgNS, 'path');
    bars.setAttribute('d', 'M4 20V11 M9.3 20V3.5 M14.7 20V8 M20 20V14');
    bars.setAttribute('stroke', 'currentColor');
    bars.setAttribute('stroke-width', '2.6');
    bars.setAttribute('stroke-linecap', 'round');
    icon.append(bars);
    const metric = document.createElement('span');
    metric.setAttribute('role', 'img');
    metric.append(icon, document.createElement('span'));
    badge.append(metric);
    return badge;
  }
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      document.querySelectorAll('article[data-testid="tweet"]').forEach(render);
    });
  }

  function views(tweet) {
    const n = tweet?.views?.count ?? tweet?.view_count ?? tweet?.viewCount;
    return /^\d+$/.test(n) && Number.isSafeInteger(+n) ? +n : undefined;
  }

  function remember(id, count) {
    if (!/^\d+$/.test(id) || count == null) return;
    counts.set(id, count);
    if (counts.size > 3000) counts.delete(counts.keys().next().value);
  }

  // Only process already-loaded tweet results. Never associate a quote's count
  // with the outer tweet or truncate a 64-bit id to a JS number.
  function collect(root) {
    const stack = [root];
    while (stack.length) {
      const obj = stack.pop();
      if (!obj || typeof obj !== 'object') continue;
      if (obj.rest_id || obj.id_str) remember(obj.rest_id ?? obj.id_str, views(obj));
      for (const child of Object.values(obj)) {
        if (child && typeof child === 'object') stack.push(child);
      }
    }
    schedule();
  }
  function timeline(url) {
    try {
      const u = new URL(url, location.href);
      return u.origin === location.origin &&
        /\/graphql\/[^/]+\/(Home\w*Timeline|UserTweets\w*|TweetDetail|TweetResultByRestId|ListLatestTweetsTimeline|SearchTimeline)$/.test(u.pathname);
    } catch { return false; }
  }
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', function () {
      if (!timeline(this.responseURL)) return;
      try {
        collect(this.responseType === 'json' ? this.response : JSON.parse(this.responseText));
      } catch { /* Not a JSON timeline. */ }
    }, { once: true });
    return send.apply(this, args);
  };
  const fetch = window.fetch;
  window.fetch = function (...args) {
    const result = fetch.apply(this, args);
    result.then(response => {
      if (timeline(response.url)) return response.clone().json().then(collect);
    }).catch(() => {});
    return result;
  };

  function componentCount(article, id) {
    const key = Object.keys(article).find(k => k.startsWith('__reactFiber$'));
    let node = article[key];
    for (let i = 0; node && i < 45; i++, node = node.return) {
      const p = node.memoizedProps;
      for (const t of [p?.tweet, p?.content?.tweet, p?.tweet?.retweeted_status]) {
        if ((t?.id_str ?? t?.rest_id) === id && views(t) != null) return views(t);
      }
    }
  }

  function render(article) {
    const old = article.querySelector(marker);
    const link = article.querySelector('[data-testid="User-Name"] time, a[href*="/status/"] time')?.closest('a');
    const id = link?.pathname.match(/\/status\/(\d+)\/?$/)?.[1];
    if (!id || location.pathname.endsWith('/status/' + id) ||
        article.querySelector(`a[href$="/status/${id}/analytics"]`)) {
      old?.remove();
      return;
    }
    const count = counts.get(id) ?? componentCount(article, id);
    const like = article.querySelector('[data-testid="like"], [data-testid="unlike"]');
    const group = like?.closest('[role="group"]');
    const slot = group && Array.from(group.children).find(el => el.contains(like));
    if (count == null || !slot) {
      old?.remove();
      return;
    }
    const title = `${number.format(count)} 次浏览`;
    const badge = old ?? createBadge();
    const metric = badge.firstElementChild;
    if (metric.title !== title) {
      metric.title = title;
      metric.setAttribute('aria-label', title);
      metric.lastElementChild.textContent = count < 10000 ? String(count) : compact.format(count);
    }
    if (slot.nextElementSibling !== badge) slot.after(badge);
  }
  new MutationObserver(schedule).observe(document, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['href']
  });
  schedule();
})();
