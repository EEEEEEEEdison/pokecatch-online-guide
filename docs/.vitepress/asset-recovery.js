// Runs before the app module, even when its own hash has disappeared.
(() => {
  const retry = /[?&]__pc_reload=\d+$/.exec(location.search);
  if (retry) {
    // Keep the original query bytes, fragment, and history entry. The in-memory
    // flag still prevents a second automatic attempt if the CDN serves stale HTML.
    history.replaceState(history.state, '', location.origin + location.pathname + location.search.slice(0, retry.index) + location.hash);
  }
  const initial = location.href;
  const fresh = () => location.origin + location.pathname + location.search + (location.search ? '&' : '?') + '__pc_reload=' + Date.now() + location.hash;
  let interactive = false;
  for (const type of ['pointerdown', 'keydown', 'input', 'change', 'click', 'popstate']) {
    window.addEventListener(type, () => { interactive = true; }, { capture: true, once: true });
  }
  window.addEventListener('guide:retry', event => {
    event.preventDefault();
    location.replace(fresh());
  });

  let checking;
  async function checkDeployment(allowAutomatic) {
    if (checking === location.href || !navigator.onLine) return;
    const entry = document.querySelector('script[type="module"][src]');
    if (!entry) return;
    const page = location.href;
    const url = fresh();
    checking = page;
    let html;
    try {
      const response = await fetch(url, { cache: 'no-store', mode: 'same-origin', redirect: 'error' });
      if (!response.ok) return;
      html = await response.text();
    } catch {
      // A network failure is not evidence of a replacement build.
      return;
    } finally {
      if (checking === page) checking = undefined;
    }
    const src = html.match(/\x3cscript type="module" src="([^"]*\/assets\/app\.[\w-]+\.js)"/);
    if (!src || page !== location.href || src[1] === entry.getAttribute('src')) return;
    if (allowAutomatic && !retry && !interactive && page === initial && performance.now() < 15000) {
      location.replace(url);
      return;
    }
    // A deferred component normally supplies its own retry. The entry and
    // VitePress page imports can fail before that component exists.
    if (document.readyState === 'loading') await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
    if (page !== location.href || document.querySelector('.pc-load-retry')) return;
    const button = document.createElement('button');
    button.className = 'pc-load-retry';
    button.dataset.pcUpdate = '';
    button.type = 'button';
    button.textContent = document.documentElement.lang.startsWith('zh') ? '网站已更新，点击重新加载'
      : document.documentElement.lang.startsWith('ja') ? 'サイトが更新されました。再読み込みする' : 'Site updated. Reload page';
    button.onclick = () => location.replace(fresh());
    document.body.append(button);
  }
  window.addEventListener('error', event => {
    if (event.target instanceof HTMLScriptElement && event.target.matches('script[type="module"][src]')) checkDeployment(true);
  }, true);
  window.addEventListener('vite:preloadError', event => {
    if (/failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed/i.test(event.payload?.message)) {
      checkDeployment(true);
    }
  });
  // VitePress retries page imports with hashmap.json before rendering its 404.
  window.addEventListener('guide:missing-page', () => checkDeployment(false));
})();
