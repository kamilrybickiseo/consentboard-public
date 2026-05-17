/*!
 * ConsentBoard — external bootstrap (auto-updating)
 * URL: https://consentboard.com/snippet.js?id=PUBLIC_ID
 *
 * Cel: klient kopiuje krótki inline snippet do <head> RAZ. Każda nasza
 * zmiana w bootstrap blocker / multi-CDN loader / cmp.js loader → auto-update
 * (cache 5 min). Klient nie musi nigdy ponownie kopiować snippet.
 *
 * Działanie:
 *   1. Pełen bootstrap blocker — 30+ vendor pattern + inline JS heuristics
 *      (rozszerzenie minimum inline blocker w snippet klienta)
 *   2. Multi-CDN loader cmp.js — consentboard.com → jsdelivr → fallback
 *   3. sendBeacon test (preflight check że storage działa)
 *
 * Cache: 300s (5 min). Cf-Cache plus browser-cache.
 */
(function () {
  // Public ID przyjmowany z 2 źródeł:
  //   (a) data-cb-id na script tag (nowy snippet)
  //   (b) querystring ?id= (legacy / external load)
  var thisScript = document.currentScript || (function(){var a=document.getElementsByTagName('script');return a[a.length-1];})();
  var ID = '';
  if (thisScript) {
    ID = thisScript.getAttribute('data-cb-id') || '';
    if (!ID && thisScript.src) {
      var m = thisScript.src.match(/[?&]id=([a-zA-Z0-9]{8,32})/);
      if (m) ID = m[1];
    }
  }
  if (!/^[a-zA-Z0-9]{8,32}$/.test(ID)) { console.warn('[CMP-snippet] missing data-cb-id'); return; }

  // Rozszerzony blocker — 30+ vendor (uzupełnia minimum inline w snippet klienta)
  var P = /google-analytics\.com|googletagmanager\.com\/(gtag|gtm)|connect\.facebook\.net\/.*\/(fbevents|sdk)|hotjar\.com|static\.hotjar|clarity\.ms|tiktok\.com\/i18n|tiktokcdn|linkedin\.com\/li\.lms|snap\.licdn|analytics\.snapchat|sc-static\.net|pinimg\.com|reddit\.com\/api\/v2\/conversions|redditstatic\.com|amplitude\.com|mixpanel\.com|cdn\.segment|matomo|piwik\.|yandex\.ru\/metrika|yastatic\.net\/awaps|stats\.g\.doubleclick|googleadservices|googlesyndication|googletagservices|criteo\.net|smartadserver|adnxs\.com|crwdcntrl|bidswitch|outbrain\.com|taboola\.com|hubspot\.com\/hub|cdn\.heapanalytics|fullstory\.com\/s\/fs|cdn\.optimizely|cdn\.mouseflow|cdn\.crazyegg|sentry-cdn|userreport\.com|yotpo\.com|trustpilot\.com\/bootstrap|gemius\.pl/i;

  var IP = /fbq\(\s*['"](init|track)|gtag\(\s*['"](consent|config|event)|_hjSettings|clarity\(\s*['"](consent|set)|ttq\.load|piq\.load|qf\(\s*['"]|_paq\.push|amplitude\.init|mixpanel\.init|analytics\.load|hj\(\s*['"](identify|trigger)|Sentry\.init|optimizelyEdge|crazyegg\.com\/v\d+/i;

  function block(n) {
    if (!n || n.tagName !== 'SCRIPT') return;
    if (n.getAttribute('data-cb-bb') || n.getAttribute('data-cb-mb')) return;
    var src = n.src || '';
    var inl = n.textContent || '';
    if ((src && P.test(src)) || (!src && IP.test(inl))) {
      n.type = 'text/plain';
      n.setAttribute('data-cb-bb', '1');
    }
  }

  // Block already-loaded scripts
  var existing = document.getElementsByTagName('script');
  for (var i = 0; i < existing.length; i++) block(existing[i]);

  // MutationObserver — łapie scripts dodawane dynamicznie
  if (window.MutationObserver) {
    new MutationObserver(function (mu) {
      for (var i = 0; i < mu.length; i++) {
        var r = mu[i];
        for (var j = 0; j < r.addedNodes.length; j++) block(r.addedNodes[j]);
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  // Multi-CDN loader cmp.js — primary (OVH WAW) → secondary OVH SBG → jsdelivr tertiary
  var CDNS = [
    'https://consentboard.com/cmp.js?id=' + ID,
    'https://cdn.consentboard.com/cmp.js?id=' + ID,
    'https://cdn.jsdelivr.net/gh/nprofit/consentboard-public@main/cmp.js?id=' + ID,
  ];
  var idx = 0;
  function loadCmpNext() {
    if (idx >= CDNS.length) {
      console.warn('[CMP-snippet] all CDNs failed - bootstrap blocker stays active. Compliance OK (trackery zablokowane), brak banner UI.');
      try { document.dispatchEvent(new CustomEvent('cb_offline', { detail: { id: ID } })); } catch (_) {}
      return;
    }
    var s = document.createElement('script');
    s.id = 'ConsentBoardCmpMain';
    s.src = CDNS[idx++];
    s.onerror = loadCmpNext;
    document.head.appendChild(s);
  }
  // Tylko jeśli main cmp.js jeszcze nie został załadowany przez inline snippet (idempotent)
  if (!document.getElementById('ConsentBoardCmpMain')) loadCmpNext();
})();
