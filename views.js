(() => {
  'use strict';
  const counts = new Map();
  // Only expose loading stages, never tweet IDs or response contents.
  let stage = 'ready';
  function report(value) {
    stage = value;
    if (document.documentElement) document.documentElement.dataset.xViews112 = stage;
  }
  document.addEventListener('DOMContentLoaded', () => report(stage), { once: true });
  const number = new Intl.NumberFormat('en-US');
  const compact = ['en-US', 'zh-CN'].map(locale => new Intl.NumberFormat(locale, {
    notation: 'compact', maximumFractionDigits: 1
  }));
  const marker = '[data-x-home-views]';
  const svgNS = 'http://www.w3.org/2000/svg';
  function darkBackdrop(el) {
    for (; el; el = el.parentElement) {
      const color = getComputedStyle(el).backgroundColor;
      if (!color.startsWith('rgb')) continue;
      const [r, g, b, alpha = 1] = color.match(/[\d.]+/g).map(Number);
      if (alpha >= 0.8) return r * .213 + g * .715 + b * .072 < 128;
    }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  }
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
    const metric = document.createElement('button');
    metric.type = 'button';
    metric.append(icon, document.createElement('span'));
    const tip = document.createElement('div');
    tip.popover = 'auto';
    metric.popoverTargetElement = tip;
    const author = document.createElement('a');
    author.href = 'https://x.com/0xluffy_eth';
    author.target = '_blank';
    author.rel = 'noopener noreferrer';
    author.hidden = true;
    tip.append(document.createElement('span'), author);
    badge.append(metric, tip);
    let timer, pinned = false;
    const open = () => tip.matches(':popover-open');
    function hide() {
      clearTimeout(timer);
      if (open()) tip.hidePopover();
      pinned = false;
    }
    function show() {
      if (!badge.isConnected || open()) return;
      tip.toggleAttribute('data-dark', darkBackdrop(badge));
      tip.showPopover();
      const r = metric.getBoundingClientRect();
      tip.style.left = `${Math.max(4, Math.min(innerWidth - tip.offsetWidth - 4,
        r.left + (r.width - tip.offsetWidth) / 2))}px`;
      tip.style.top = `${r.top > 38 ? r.top - tip.offsetHeight - 6 : r.bottom + 6}px`;
      document.addEventListener('scroll', hide, {capture:true, once:true});
      window.addEventListener('resize', hide, {once:true});
    }
    tip.addEventListener('beforetoggle', e => {
      metric.setAttribute('aria-expanded', String(e.newState === 'open'));
      if (e.newState === 'closed') {
        pinned = false;
        author.hidden = true;
        tip.getAnimations().forEach(animation => animation.cancel());
        document.removeEventListener('scroll', hide, true);
        window.removeEventListener('resize', hide);
      }
    });
    metric.addEventListener('pointerenter', e => {
      clearTimeout(timer);
      if (e.pointerType !== 'touch') timer = setTimeout(show, 550);
    });
    tip.onpointerenter = () => clearTimeout(timer);
    metric.onpointerleave = tip.onpointerleave = () => {
      clearTimeout(timer);
      if (!pinned) timer = setTimeout(hide, 180);
    };
    badge.onclick = e => e.stopPropagation();
    metric.onclick = e => {
      e.preventDefault();
      clearTimeout(timer);
      if (pinned) return hide();
      show();
      pinned = true;
      const from = tip.getBoundingClientRect();
      author.hidden = false;
      const to = Math.max(4, Math.min(from.left, innerWidth - tip.offsetWidth - 4));
      tip.style.left = `${to}px`;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const timing = {duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)'};
        tip.animate([
          {width: `${from.width}px`, transform: `translateX(${from.left - to}px)`},
          {width: `${tip.offsetWidth}px`, transform: 'translateX(0)'}
        ], timing);
        author.animate([
          {opacity: 0, transform: 'translateX(-5px)'},
          {opacity: 1, transform: 'translateX(0)'}
        ], {...timing, duration: 210, delay: 65, fill: 'backwards'});
      }
    };
    return badge;
  }
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      document.querySelectorAll('article').forEach(render);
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
    report(counts.size ? 'counts' : 'no-counts');
    schedule();
  }
  function timeline(url) {
    try {
      const u = new URL(url, location.href);
      return [location.origin, 'https://api.x.com', 'https://api.twitter.com'].includes(u.origin) &&
        /\/graphql\/[^/]+\/(Home\w*Timeline|UserTweets\w*|User(?:Originals|Replies|Media|Highlights|Articles)Timeline|TweetDetail|TweetResultByRestId|ListLatestTweetsTimeline|SearchTimeline)$/.test(u.pathname);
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

  // Direct profile loads can render the first page before any timeline request.
  // Read only tweet-shaped props matching this exact status, never a quoted ID.
  function profileCount(props, id, depth = 0) {
    if (!props || typeof props !== 'object' || depth > 5) return;
    if ((props.rest_id ?? props.id_str ?? props.legacy?.id_str ?? props.id) === id) {
      const n = views(props) ?? views(props.legacy);
      if (n != null) return n;
    }
    for (const field of ['tweet', 'tweetResult', 'tweet_results', 'result', 'content',
      'data', 'item', 'itemContent', 'entry', 'post', 'retweeted_status_result']) {
      if (!props[field]) continue;
      const n = profileCount(props[field], id, depth + 1);
      if (n != null) return n;
    }
  }

  function componentCount(article, id) {
    const key = Object.keys(article).find(k => k.startsWith('__reactFiber$'));
    let node = article[key];
    for (let i = 0; node && i < 45; i++, node = node.return) {
      const p = node.memoizedProps;
      if (location.pathname !== '/home') {
        const n = profileCount(p, id);
        if (n != null) {
          remember(id, n);
          return n;
        }
      }
      for (const t of [p?.tweet, p?.content?.tweet, p?.tweet?.retweeted_status]) {
        if ((t?.id_str ?? t?.rest_id) === id && views(t) != null) return views(t);
      }
    }
  }

  function actionSlot(article) {
    const like = article.querySelector('[data-testid="like"], [data-testid="unlike"]');
    const group = like?.closest('[role="group"]');
    if (group) return Array.from(group.children).find(el => el.contains(like));
    // New X layout: three separate action cells followed by a tools cluster.
    // Skip video controls and nested quoted posts, regardless of UI language.
    for (const row of article.querySelectorAll('[role="group"]')) {
      if (row.closest('article') !== article || row.children.length < 4) continue;
      const cells = Array.from(row.children).filter(el => !el.matches(marker));
      if (cells.length >= 4 && cells.slice(0, 3).every(cell =>
        cell.querySelectorAll('button,[role="button"]').length === 1
      ) && cells.slice(3).some(cell => cell.querySelector('button,[role="button"]'))) {
        return cells[2];
      }
    }
  }

  function render(article) {
    const old = article.querySelector(marker);
    const link = article.querySelector('[data-testid="User-Name"] time, a[href*="/status/"] time')?.closest('a')
      ?? Array.from(article.querySelectorAll('a[href*="/status/"]')).find(a =>
        a.closest('article') === article && /\/status\/\d+\/?$/.test(a.pathname));
    const id = link?.pathname.match(/\/status\/(\d+)\/?$/)?.[1];
    if (!id || location.pathname.endsWith('/status/' + id) ||
        article.querySelector(`a[href$="/status/${id}/analytics"]`)) {
      old?.remove();
      return;
    }
    const count = counts.get(id) ?? componentCount(article, id);
    const slot = count != null && actionSlot(article);
    if (count == null || !slot) {
      old?.remove();
      return;
    }
    const zh = /^zh\b/i.test(document.documentElement.lang || navigator.language);
    const title = `${number.format(count)} ${zh ? '次浏览' : count === 1 ? 'view' : 'views'}`;
    const badge = old ?? createBadge();
    const metric = badge.firstElementChild;
    if (metric.getAttribute('aria-label') !== title) {
      badge.lastElementChild.firstElementChild.textContent = number.format(count);
      metric.setAttribute('aria-label', title);
      metric.lastElementChild.textContent = count < (zh ? 10000 : 1000)
        ? String(count) : compact[Number(zh)].format(count);
      const author = badge.lastElementChild.lastElementChild;
      author.textContent = zh ? '作者 路飞 ↗' : 'By Luffy ↗';
      author.setAttribute('aria-label', zh ? '查看插件作者路飞的 X 主页' : 'View Luffy’s profile on X');
    }
    if (slot.nextElementSibling !== badge) slot.after(badge);
  }
  new MutationObserver(schedule).observe(document, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['href', 'lang']
  });
  schedule();
})();
