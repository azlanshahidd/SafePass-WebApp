// Smooth cross-page navigation. Modern Chromium handles this natively via
// the `@view-transition { navigation: auto; }` rule in main.css — nothing
// to do there. For browsers without that support, this intercepts internal
// link clicks and fades the page out before navigating, so it never feels
// like an abrupt hard-cut between pages.
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Heuristic: browsers new enough to support same-document view transitions
  // are also the ones most likely to support the cross-document version this
  // site relies on — let them handle it natively rather than double-animating.
  if ('startViewTransition' in document) return;

  const FADE_MS = 220;

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    const link = e.target.closest('a[href]');
    if (!link) return;
    if (link.target && link.target !== '_self') return;
    if (link.hasAttribute('download')) return;

    let url;
    try {
      url = new URL(link.href, window.location.href);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) return;
    // Let same-page anchor jumps (e.g. #faq) behave normally.
    if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return;

    e.preventDefault();
    document.body.classList.add('page-leaving');
    setTimeout(() => { window.location.href = link.href; }, FADE_MS);
  });

  // Back/forward cache restores can leave the fade-out class applied — clear it.
  window.addEventListener('pageshow', () => {
    document.body.classList.remove('page-leaving');
  });
})();
