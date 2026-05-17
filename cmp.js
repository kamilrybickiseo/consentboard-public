/*!
 * NPROFIT CMP — Cookie Management Platform
 * (c) nprofit.pl / adshock.pl — 2026
 * Compliance: RODO art. 7, ePrivacy 2002/58/WE art. 5(3), Prawo komunikacji elektronicznej art. 174 (PL od 10.11.2024), UODO Przewodnik e-commerce 03/2025, EDPB Guidelines 03/2022
 * Includes: auto-block (type=text/plain swap + MutationObserver) + Google Consent Mode v2 + GPC signal honor + bot-aware
 */
(function(){
'use strict';
if(window.__NPROFIT_CMP__)return;window.__NPROFIT_CMP__=1;

var SCRIPT=document.currentScript||(function(){var s=document.getElementsByTagName('script');return s[s.length-1];})();
var SRC=SCRIPT.src||'';
var SITE_ID=(SRC.match(/[?&]id=([a-zA-Z0-9]+)/)||[])[1]||SCRIPT.getAttribute('data-id')||'';
if(!SITE_ID){console.warn('[CMP] brak ?id=');return;}
// API base — preferuj data-api (same-domain proxy) → src origin → fallback consent.crawlpro.pl
var dataApi=SCRIPT.getAttribute('data-api');
var srcOrigin=(SRC.match(/^(https?:\/\/[^\/]+)/)||['','https://consent.crawlpro.pl'])[1];
var API=dataApi||srcOrigin;
// API paths — można override przez data-config-path i data-consent-path (np. /_cmp/config zamiast /api/cmp-config.php)
var CONFIG_PATH=SCRIPT.getAttribute('data-config-path')||'/api/cmp-config.php';
var CONSENT_PATH=SCRIPT.getAttribute('data-consent-path')||'/api/cmp-consent.php';
var CK='cmp_consent';
var CK_DAYS=365;
var LS_KEY='cmp_consent_ls';
var SS_KEY='cmp_consent_session';

// ═══ Force-reshow mode (DT/preview) — ?cmp_force=1 OR ?preview=1 w URL parent strony lub w SRC bannera ═══
// Czyści zapisaną zgodę i pokazuje banner ponownie. Używane przez panel preview iframe + DT testing.
var FORCE_MODE=false;
try{
  var qs=(window.location&&window.location.search)||'';
  if(/[?&](cmp_force|preview)=1/.test(qs)||/[?&](cmp_force|preview)=1/.test(SRC)){
    FORCE_MODE=true;
    // Wyczyść cookie i localStorage — niech banner się pokaże od nowa.
    // Multi-variant delete (różne legacy domain forms żeby zawsze sprzątnąć)
    document.cookie=CK+'=;max-age=0;path=/';
    document.cookie=CK+'=;max-age=0;path=/;domain='+location.hostname;
    document.cookie=CK+'=;max-age=0;path=/;domain=.'+location.hostname.replace(/^www\./,'');
    document.cookie=CK+'=;max-age=0;path=/;domain=.'+(location.hostname||'').replace(/^www\./,'').split('.').slice(-2).join('.');
    try{localStorage.removeItem(CK);}catch(e){}
  }
}catch(e){}

// ═══ Google Consent Mode v2 DEFAULT (denied all non-essential) ═══
window.dataLayer=window.dataLayer||[];
function gtag(){window.dataLayer.push(arguments);}
gtag('consent','default',{
  ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',
  analytics_storage:'denied',functionality_storage:'denied',personalization_storage:'denied',
  security_storage:'granted',wait_for_update:500
});
// URL passthrough + ads_data_redaction (Consent Mode v2 conversion modeling). Try/catch żeby nie zatrzymać reszty.
try{gtag('set','url_passthrough',true);}catch(e){}
try{gtag('set','ads_data_redaction',true);}catch(e){}

// ═══ Cookie utils ═══
// Cookie domain: zawsze leading-dot na 2-segment root żeby www i non-www współdzieliły
// (klient.pl / www.klient.pl = jeden cookie). Bez psl lookup — heurystyka 2-segment OK dla 99% case'ów PL.
// Edge case: subdomena typu shop.klient.pl też dostaje .klient.pl → współdzieli z głównym.
function getCookieDomain(){
  var h=(location.hostname||'').replace(/^www\./,'');
  var parts=h.split('.');
  // IP address — nie ustawiamy domain
  if(/^\d+\.\d+\.\d+\.\d+$/.test(h))return '';
  // 1-segment (localhost) — nie ustawiamy
  if(parts.length<2)return '';
  // 2-segment lub więcej → root jest 2-segment (klient.pl, klient.com itp). PSL aware byłby lepszy ale 2-seg = 99% PL.
  return parts.slice(-2).join('.'); // bez leading-dot — Firefox/iOS ETP-friendly (17.05)
}
var COOKIE_DOMAIN=getCookieDomain();
function getCk(n){var v=('; '+document.cookie).split('; '+n+'=');return v.length===2?decodeURIComponent(v.pop().split(';').shift()):null;}
function setCk(n,v,d){
  var e=new Date();e.setTime(e.getTime()+d*864e5);
  var s=(location.protocol==='https:'?';secure':'');
  var dom=COOKIE_DOMAIN?';domain='+COOKIE_DOMAIN:'';
  document.cookie=n+'='+encodeURIComponent(v)+';expires='+e.toUTCString()+';path=/;samesite=lax'+s+dom;
}
function delCk(n,dom){
  // Try multiple domain variants żeby nawet stare cookies (bez .leading-dot) zostały usunięte
  document.cookie=n+'=;max-age=0;path=/'+(dom?';domain='+dom:'');
  if(!dom&&COOKIE_DOMAIN){document.cookie=n+'=;max-age=0;path=/;domain='+COOKIE_DOMAIN;}
}

// ═══ Bootstrap rules — hardcoded, używane natychmiast PRZED fetch config ═══
// (powieleone z DB cmp_blocking_rules — top 33 vendor; po fetch config rules są nadpisywane)
var BOOTSTRAP_RULES=[
  {vendor:'google_analytics_4',category:'statistics',match_strategy:'script_src',match_pattern:'googletagmanager\\.com/gtag/js',vendor_display:'Google Analytics 4'},
  {vendor:'google_analytics_ua',category:'statistics',match_strategy:'script_src',match_pattern:'google-analytics\\.com/(analytics|ga)\\.js',vendor_display:'GA UA'},
  {vendor:'google_tag_manager',category:'statistics',match_strategy:'script_src',match_pattern:'googletagmanager\\.com/gtm\\.js',vendor_display:'GTM'},
  {vendor:'google_ads',category:'marketing',match_strategy:'script_src',match_pattern:'googleadservices\\.com|googlesyndication\\.com',vendor_display:'Google Ads'},
  {vendor:'meta_pixel',category:'marketing',match_strategy:'script_src',match_pattern:'connect\\.facebook\\.net/.*/fbevents',vendor_display:'Meta Pixel'},
  {vendor:'meta_pixel_inline',category:'marketing',match_strategy:'inline_script',match_pattern:'fbq\\(\\s*[\\\'"](init|track)',vendor_display:'Meta Pixel (inline)'},
  {vendor:'hotjar',category:'statistics',match_strategy:'script_src',match_pattern:'static\\.hotjar\\.com|script\\.hotjar\\.com',vendor_display:'Hotjar'},
  {vendor:'hotjar_inline',category:'statistics',match_strategy:'inline_script',match_pattern:'_hjSettings',vendor_display:'Hotjar inline'},
  {vendor:'microsoft_clarity',category:'statistics',match_strategy:'script_src',match_pattern:'clarity\\.ms',vendor_display:'MS Clarity'},
  {vendor:'tiktok_pixel',category:'marketing',match_strategy:'script_src',match_pattern:'analytics\\.tiktok\\.com',vendor_display:'TikTok Pixel'},
  {vendor:'linkedin_insight',category:'marketing',match_strategy:'script_src',match_pattern:'snap\\.licdn\\.com',vendor_display:'LinkedIn'},
  {vendor:'linkedin_inline',category:'marketing',match_strategy:'inline_script',match_pattern:'_linkedin_partner_id',vendor_display:'LinkedIn (inline)'},
  {vendor:'pinterest_tag',category:'marketing',match_strategy:'script_src',match_pattern:'s\\.pinimg\\.com/ct/core',vendor_display:'Pinterest'},
  {vendor:'snapchat_pixel',category:'marketing',match_strategy:'script_src',match_pattern:'sc-static\\.net/scevent',vendor_display:'Snapchat'},
  {vendor:'twitter_pixel',category:'marketing',match_strategy:'script_src',match_pattern:'static\\.ads-twitter\\.com|t\\.co/i/adsct',vendor_display:'X/Twitter'},
  {vendor:'reddit_pixel',category:'marketing',match_strategy:'script_src',match_pattern:'www\\.redditstatic\\.com/ads/pixel',vendor_display:'Reddit'},
  {vendor:'quora_pixel',category:'marketing',match_strategy:'script_src',match_pattern:'a\\.quora\\.com/qevents',vendor_display:'Quora'},
  {vendor:'mixpanel',category:'statistics',match_strategy:'script_src',match_pattern:'cdn\\.mxpnl\\.com',vendor_display:'Mixpanel'},
  {vendor:'amplitude',category:'statistics',match_strategy:'script_src',match_pattern:'cdn\\.amplitude\\.com',vendor_display:'Amplitude'},
  {vendor:'segment',category:'statistics',match_strategy:'script_src',match_pattern:'cdn\\.segment\\.com/analytics',vendor_display:'Segment'},
  {vendor:'intercom',category:'preferences',match_strategy:'script_src',match_pattern:'widget\\.intercom\\.io',vendor_display:'Intercom'},
  {vendor:'drift',category:'preferences',match_strategy:'script_src',match_pattern:'js\\.driftt\\.com|js\\.drift\\.com',vendor_display:'Drift'},
  {vendor:'tawk_to',category:'preferences',match_strategy:'script_src',match_pattern:'embed\\.tawk\\.to',vendor_display:'Tawk'},
  {vendor:'crisp_chat',category:'preferences',match_strategy:'script_src',match_pattern:'client\\.crisp\\.chat',vendor_display:'Crisp'},
  {vendor:'zendesk_widget',category:'preferences',match_strategy:'script_src',match_pattern:'static\\.zdassets\\.com/ekr',vendor_display:'Zendesk'},
  {vendor:'hubspot',category:'marketing',match_strategy:'script_src',match_pattern:'js\\.hs-scripts\\.com|js\\.hsforms\\.net',vendor_display:'HubSpot'},
  {vendor:'mailchimp_popup',category:'marketing',match_strategy:'script_src',match_pattern:'chimpstatic\\.com/mcjs',vendor_display:'MailChimp'},
  {vendor:'klaviyo',category:'marketing',match_strategy:'script_src',match_pattern:'static\\.klaviyo\\.com|static-tracking\\.klaviyo\\.com',vendor_display:'Klaviyo'},
  {vendor:'yandex_metrika',category:'statistics',match_strategy:'script_src',match_pattern:'mc\\.yandex\\.(ru|com)/metrika',vendor_display:'Yandex'},
  {vendor:'youtube_embed',category:'marketing',match_strategy:'iframe_src',match_pattern:'youtube\\.com/embed|youtube-nocookie\\.com/embed',vendor_display:'YouTube'},
  {vendor:'vimeo_embed',category:'marketing',match_strategy:'iframe_src',match_pattern:'player\\.vimeo\\.com/video',vendor_display:'Vimeo'},
  {vendor:'google_maps',category:'preferences',match_strategy:'iframe_src',match_pattern:'google\\.com/maps/embed|maps\\.google\\.com',vendor_display:'Google Maps'},
  {vendor:'google_fonts',category:'necessary',match_strategy:'script_src',match_pattern:'fonts\\.googleapis\\.com|fonts\\.gstatic\\.com',vendor_display:'Google Fonts'}
];

// ═══ State ═══
var state={
  config:null,
  consent:null,
  blockingRules:BOOTSTRAP_RULES,
  rejectedScripts:[]
};

// ═══ Failsafe: POST z localStorage queue + flush przy load ═══
// Gdy serwer pada (network error / 5xx / DNS) — zgoda ląduje w cmp_pending_consents[]
// i jest retransmitowana przy kolejnych załadowaniach strony. Nigdy nie tracimy proof-of-consent
// (RODO art. 7 ust. 1). client_ts jest stemplowany lokalnie — server użyje go jako created_at.
var PENDING_KEY='cmp_pending_consents';
var PENDING_MAX=50;
function postConsent(body){
  if(!body.client_ts)body.client_ts=Math.floor(Date.now()/1000);
  var json=JSON.stringify(body);
  // sendBeacon = gwarancja delivery (browser-native, przeżywa zamknięcie strony, omija ETP/uBlock fetch blocking)
  try{
    if(navigator.sendBeacon){
      // text/plain żeby uniknąć CORS preflight (sendBeacon default credentials=include)
      // Server cmp-consent.php parsuje JSON z php://input niezależnie od Content-Type.
      var blob=new Blob([json],{type:'text/plain;charset=UTF-8'});
      if(navigator.sendBeacon(API+CONSENT_PATH,blob))return;
    }
  }catch(e){}
  // Fallback fetch z keepalive (sendBeacon failed lub niedostępny)
  try{
    fetch(API+CONSENT_PATH,{method:'POST',headers:{'Content-Type':'application/json'},body:json,keepalive:true,credentials:'omit'})
      .then(function(r){if(!r||!r.ok)throw new Error('http_'+(r&&r.status));})
      .catch(function(){queueConsent(body);});
  }catch(e){queueConsent(body);}
}
function queueConsent(body){
  try{
    var q=JSON.parse(localStorage.getItem(PENDING_KEY)||'[]');
    if(!Array.isArray(q))q=[];
    q.push(body);
    if(q.length>PENDING_MAX)q=q.slice(-PENDING_MAX);
    localStorage.setItem(PENDING_KEY,JSON.stringify(q));
  }catch(e){}
}
function flushPendingConsents(){
  var q;
  try{q=JSON.parse(localStorage.getItem(PENDING_KEY)||'[]');}catch(e){return;}
  if(!Array.isArray(q)||!q.length)return;
  var remaining=q.slice();
  function saveRemaining(){try{localStorage.setItem(PENDING_KEY,JSON.stringify(remaining));}catch(e){}}
  q.forEach(function(item){
    try{
      fetch(API+CONSENT_PATH,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(item),keepalive:true,credentials:'omit'})
        .then(function(r){if(r&&r.ok){var i=remaining.indexOf(item);if(i>=0){remaining.splice(i,1);saveRemaining();}}})
        .catch(function(){});
    }catch(e){}
  });
}
try{flushPendingConsents();}catch(e){}

// Natychmiastowy bootstrap-block: skanuj istniejące skrypty PRZED MutationObserver (gdy DOM jeszcze parse'uje, scripts już mogą być dodane)
function scanExisting(){
  document.querySelectorAll('script:not([data-cmp-processed])').forEach(maybeBlockScript);
  document.querySelectorAll('iframe:not([data-cmp-processed])').forEach(maybeBlockIframe);
}

// Wczytaj zapisaną zgodę (skip w trybie force/preview)
if(!FORCE_MODE){
  var _stored=null;
  try{_stored=getCk(CK);}catch(_){}
  if(!_stored){try{_stored=localStorage.getItem(LS_KEY);}catch(_){}}
  if(!_stored){try{_stored=sessionStorage.getItem(SS_KEY);}catch(_){}}
  if(_stored){
    try{state.consent=JSON.parse(_stored);}
    catch(e){
      // corrupt — cleanup wszystkich 3 storage
      try{setCk(CK,'',-1);}catch(_){}
      try{localStorage.removeItem(LS_KEY);}catch(_){}
      try{sessionStorage.removeItem(SS_KEY);}catch(_){}
    }
  }
}

// Restore-sync gtag dla returning visitors. try/catch + safe property access (consent może być różny shape).
try{
  if(state.consent && state.consent.is_bot !== true){
    gtag('consent','update',{
      ad_storage: state.consent.marketing ? 'granted' : 'denied',
      ad_user_data: state.consent.marketing ? 'granted' : 'denied',
      ad_personalization: state.consent.marketing ? 'granted' : 'denied',
      analytics_storage: state.consent.statistics ? 'granted' : 'denied',
      functionality_storage: state.consent.preferences ? 'granted' : 'denied',
      personalization_storage: state.consent.preferences ? 'granted' : 'denied'
    });
  }
}catch(e){if(window.console)console.warn('[cmp] restore-sync failed:', e.message);}

// ═══ Bot detection — Googlebot/Bingbot widzi pełen content (SEO friendly, auto-accept) ═══
var BOT_UA_RE=/Googlebot|bingbot|Slurp|DuckDuckBot|Baiduspider|YandexBot|facebookexternalhit|twitterbot|LinkedInBot|WhatsApp|Applebot|Discordbot|Slackbot|TelegramBot/i;
state.isBot=!FORCE_MODE&&BOT_UA_RE.test(navigator.userAgent||'');
if(state.isBot){
  // Bot dostaje "wszystko OK" — nie pokazujemy bannera (zaśmieca SEO), nie blokujemy skryptów
  state.consent={necessary:true,preferences:true,statistics:true,marketing:true,banner_version:1,ts:Date.now(),is_bot:true};
  // Nie zapisuj cookie dla bota (cookie wybudzą duplikat content w przeszukiwaniach)
}

// ═══ GPC signal honor — Global Privacy Control (EDPB 03/2022, US CCPA, niektóre kraje wymagają) ═══
// Spec: https://globalprivacycontrol.org/  ▸  navigator.globalPrivacyControl === true znaczy "user explicit reject"
state.gpcSignal=(typeof navigator!=='undefined'&&navigator.globalPrivacyControl===true);
if(state.gpcSignal&&!state.consent){
  // Auto-reject — user globalnie odmówił przez browser
  state.consent={necessary:true,preferences:false,statistics:false,marketing:false,banner_version:1,ts:Date.now(),via:'gpc_signal'};
  setCk(CK,JSON.stringify(state.consent),CK_DAYS);try{localStorage.setItem(LS_KEY,JSON.stringify(state.consent));}catch(_){}try{sessionStorage.setItem(SS_KEY,JSON.stringify(state.consent));}catch(_){}
}

// ═══ AUTO-BLOCK — przed wszystkim ═══
// Hook: type=text/javascript → text/plain dla skryptów spełniających blocking_rules
// Tworzymy MutationObserver natychmiast, ZANIM banner jest gotowy (config dotrze async).
var observer=new MutationObserver(function(mutations){
  mutations.forEach(function(m){
    m.addedNodes.forEach(function(n){
      if(n.nodeType!==1)return;
      if(n.tagName==='SCRIPT')maybeBlockScript(n);
      else if(n.tagName==='IFRAME')maybeBlockIframe(n);
      else if(n.querySelectorAll){
        n.querySelectorAll('script').forEach(maybeBlockScript);
        n.querySelectorAll('iframe').forEach(maybeBlockIframe);
      }
    });
  });
});
observer.observe(document.documentElement,{childList:true,subtree:true});

// Bootstrap-block natychmiast (BEZ czekania na config) — używa BOOTSTRAP_RULES.
// Pokrywa scenariusze gdy DOM już ma <script> elementy przed cmp.js się załaduje.
try{scanExisting();}catch(e){}
// Re-skan na każde przejście do DOMContentLoaded (catch-all)
if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',function(){scanExisting();});}

function maybeBlockScript(s){
  if(!s||s.dataset.cmpProcessed)return;
  s.dataset.cmpProcessed='1';
  if(s.dataset.cmpBypass==='1')return; // klient może oznaczyć skrypt jako always-allow
  var matched=findMatchingRule(s);
  if(!matched)return;
  if(isConsentGranted(matched.category))return;
  // Zablokuj — zmień type, zachowaj original info
  s.dataset.cmpVendor=matched.vendor;
  s.dataset.cmpCategory=matched.category;
  s.dataset.cmpOrigType=s.type||'text/javascript';
  s.type='text/plain';
  // Jeśli ma src — usuń (browser może już zacząć fetch); zachowaj w dataset
  if(s.src){s.dataset.cmpOrigSrc=s.src;s.removeAttribute('src');}
  state.rejectedScripts.push(s);
}

function maybeBlockIframe(f){
  if(!f||f.dataset.cmpProcessed)return;
  f.dataset.cmpProcessed='1';
  if(f.dataset.cmpBypass==='1')return;
  var src=f.src||f.getAttribute('src')||'';
  if(!src)return;
  var matched=null;
  for(var i=0;i<state.blockingRules.length;i++){
    var r=state.blockingRules[i];
    if(r.match_strategy==='iframe_src'&&new RegExp(r.match_pattern).test(src)){matched=r;break;}
  }
  if(!matched)return;
  if(isConsentGranted(matched.category))return;
  f.dataset.cmpVendor=matched.vendor;
  f.dataset.cmpCategory=matched.category;
  f.dataset.cmpOrigSrc=src;
  f.removeAttribute('src');
  // Placeholder visual — kwadrat z info
  f.style.cssText='display:flex;align-items:center;justify-content:center;background:#f3f4f6;color:#6b7280;font:14px/1.4 system-ui,-apple-system,sans-serif;text-align:center;padding:20px;border:1px dashed #d1d5db;min-height:200px;';
  f.srcdoc='<div style="font-family:system-ui;padding:20px;text-align:center;color:#6b7280"><p>Treść z <b>'+matched.vendor_display+'</b> jest zablokowana do czasu wyrażenia zgody.</p><button onclick="parent.postMessage({_cmp:\'open\'},\'*\')" style="margin-top:10px;padding:8px 16px;background:#1e40af;color:#fff;border:0;border-radius:4px;cursor:pointer">Ustawienia cookies</button></div>';
  state.rejectedScripts.push(f);
}

function findMatchingRule(scriptEl){
  var src=scriptEl.src||scriptEl.getAttribute('src')||'';
  var inline=src?'':(scriptEl.textContent||'');
  for(var i=0;i<state.blockingRules.length;i++){
    var r=state.blockingRules[i];
    try{
      var re=new RegExp(r.match_pattern);
      if(r.match_strategy==='script_src'&&src&&re.test(src))return r;
      if(r.match_strategy==='inline_script'&&inline&&re.test(inline))return r;
    }catch(e){}
  }
  return null;
}

function isConsentGranted(category){
  if(!state.consent)return false;
  if(category==='necessary')return true;
  return state.consent[category]===true;
}

function unblockScripts(){
  // Po zgodzie — odblokowanie tylko tych dla których kategoria=granted
  state.rejectedScripts.forEach(function(s){
    var cat=s.dataset.cmpCategory;
    if(!cat||!isConsentGranted(cat))return;
    // Re-inject (script musi być replaced, nie tylko zmiana type — browser ignoruje)
    if(s.tagName==='SCRIPT'){
      var ns=document.createElement('script');
      [].slice.call(s.attributes).forEach(function(a){
        if(a.name==='type')return;
        if(a.name==='data-cmp-orig-src')ns.src=a.value;
        else if(a.name.indexOf('data-cmp-')===0)return;
        else ns.setAttribute(a.name,a.value);
      });
      ns.type=s.dataset.cmpOrigType||'text/javascript';
      if(!ns.src&&s.textContent)ns.textContent=s.textContent;
      s.parentNode.replaceChild(ns,s);
    }else if(s.tagName==='IFRAME'){
      s.removeAttribute('srcdoc');
      s.style.cssText='';
      s.src=s.dataset.cmpOrigSrc;
    }
    s.dataset.cmpUnblocked='1';
  });
  state.rejectedScripts=state.rejectedScripts.filter(function(s){return s.dataset.cmpUnblocked!=='1';});
}

// ═══ Fetch config ═══
fetch(API+CONFIG_PATH+'?id='+SITE_ID,{credentials:'omit'}).then(function(r){return r.json();}).then(function(cfg){
  if(!cfg||!cfg.ok){console.warn('[CMP] config error',cfg);return;}
  state.config=cfg;
  state.blockingRules=cfg.blocking_rules||[];
  // Sprawdź czy aktualna zgoda jest dla aktualnej wersji bannera
  if(state.consent&&typeof state.consent.banner_version==='number'&&state.consent.banner_version<cfg.banner_version){
    if(window.console&&window.console.warn) console.warn('[ConsentBoard] re-consent: cookie v'+state.consent.banner_version+' < config v'+cfg.banner_version);
    state.consent=null; // wymuś re-consent po zmianie wersji
  }
  // Re-skanuj DOM (skrypty które dodano przed configiem)
  document.querySelectorAll('script:not([data-cmp-processed])').forEach(maybeBlockScript);
  document.querySelectorAll('iframe:not([data-cmp-processed])').forEach(maybeBlockIframe);
  // Bot: cisza, akceptuje wszystko (SEO friendly) — pominięty banner i settings button
  if(state.isBot){applyConsent(state.consent);return;}
  // GPC signal: loguj rejection (nie pokazuj banner — user już wyraził preferencje)
  if(state.gpcSignal&&state.consent&&state.consent.via==='gpc_signal'){
    logGpcConsentIfNeeded();
    applyConsent(state.consent);
    ensureSettingsButton(); // pozwól zmienić jeśli chce
    return;
  }
  if(!state.consent){showBanner();}else{applyConsent(state.consent);ensureSettingsButton();}
}).catch(function(e){
  // Failsafe: serwer config padł → bootstrap mode (banner z BOOTSTRAP_RULES + minimal config)
  // Skrypty tracking są blokowane (BOOTSTRAP_RULES = 33 vendor), banner pokazuje się z defaults,
  // zgoda ląduje w localStorage queue do retry. Klient strony klienta NIE widzi błędu.
  console.warn('[CMP] fetch config failed — fallback bootstrap mode',e&&e.message);
  state.config={ok:true,fallback:true,banner_version:(state.consent&&state.consent.banner_version)||1,brand:'nprofit',banner_position:'center',languages:['pl','en','de'],default_language:'pl',policy_url:'',blocking_rules:BOOTSTRAP_RULES};
  state.blockingRules=BOOTSTRAP_RULES;
  document.querySelectorAll('script:not([data-cmp-processed])').forEach(maybeBlockScript);
  document.querySelectorAll('iframe:not([data-cmp-processed])').forEach(maybeBlockIframe);
  if(state.isBot){applyConsent(state.consent);return;}
  if(!state.consent){showBanner();}else{applyConsent(state.consent);ensureSettingsButton();}
});

// ═══ TRANSLATIONS ═══
var T={
  pl:{title:'Wykorzystujemy pliki cookies',intro:'Aby zapewnić prawidłowe działanie strony (Niezbędne), zapamiętać Twoje preferencje, mierzyć ruch (Statystyki) oraz spersonalizować treści i reklamy (Marketing), używamy plików cookies i podobnych technologii. Dzielimy się również informacjami o Twoim korzystaniu z tej strony z partnerami w zakresie mediów społecznościowych, analityki i reklamy, którzy mogą łączyć je z innymi danymi. Możesz w każdej chwili zmienić lub wycofać swoją zgodę.',accept:'Akceptuj wszystkie',reject:'Odrzuć wszystkie',settings:'Dostosuj',save:'Akceptuj wybór',close:'Zamknij',policy:'Polityka prywatności',cat_necessary:'Niezbędne',cat_necessary_desc:'Pliki cookies konieczne do działania strony (sesja, koszyk, bezpieczeństwo). Zawsze włączone.',cat_preferences:'Preferencje',cat_preferences_desc:'Zapamiętują wybory użytkownika: język, region, motyw, czat support.',cat_statistics:'Statystyki',cat_statistics_desc:'Anonimowe analizy ruchu (Google Analytics, Hotjar, Clarity).',cat_marketing:'Marketing',cat_marketing_desc:'Personalizacja reklam i mierzenie konwersji (Meta Pixel, Google Ads, TikTok).',powered:'Powered by',powered_free:'Darmowy consent mode od',settings_btn:'Ustawienia cookies'},
  en:{title:'Cookies',intro:'We use cookies to ensure the website works correctly, analyze traffic and personalize ads. Select your preferences below or accept all. You can change settings at any time.',accept:'Accept all',reject:'Reject all',settings:'Customize',save:'Save choice',close:'Close',policy:'Privacy Policy',cat_necessary:'Necessary',cat_necessary_desc:'Cookies required for the site to function (session, cart, security). Always enabled.',cat_preferences:'Preferences',cat_preferences_desc:'Remember user choices: language, region, theme, chat support.',cat_statistics:'Statistics',cat_statistics_desc:'Anonymous traffic analytics (Google Analytics, Hotjar, Clarity).',cat_marketing:'Marketing',cat_marketing_desc:'Ad personalization and conversion tracking (Meta Pixel, Google Ads, TikTok).',powered:'Powered by',powered_free:'Free consent mode by',settings_btn:'Cookie settings'},
  de:{title:'Cookies',intro:'Wir verwenden Cookies für die korrekte Funktion der Website, zur Verkehrsanalyse und Werbeoptimierung. Wählen Sie Ihre Präferenzen oder akzeptieren Sie alle. Einstellungen können Sie jederzeit ändern.',accept:'Alle akzeptieren',reject:'Alle ablehnen',settings:'Anpassen',save:'Auswahl speichern',close:'Schließen',policy:'Datenschutz',cat_necessary:'Notwendig',cat_necessary_desc:'Für die Funktion der Website erforderlich (Sitzung, Warenkorb, Sicherheit). Immer aktiv.',cat_preferences:'Präferenzen',cat_preferences_desc:'Speichern Benutzerwahl: Sprache, Region, Chat-Support.',cat_statistics:'Statistiken',cat_statistics_desc:'Anonyme Analyse des Datenverkehrs (Google Analytics, Hotjar, Clarity).',cat_marketing:'Marketing',cat_marketing_desc:'Werbepersonalisierung und Konversionsmessung (Meta Pixel, Google Ads, TikTok).',powered:'Powered by',powered_free:'Kostenloser Consent Mode von',settings_btn:'Cookie-Einstellungen'},
  cs:{title:'Cookies. Váš souhlas',intro:'Používáme soubory cookies pro správnou funkci webu, analýzu provozu a přizpůsobení reklam. Nastavení můžete kdykoli změnit.',accept:'Přijmout vše',reject:'Odmítnout vše',settings:'Upravit',save:'Uložit volbu',close:'Zavřít',policy:'Zásady ochrany soukromí',cat_necessary:'Nezbytné',cat_necessary_desc:'Cookies nutné pro fungování webu. Vždy aktivní.',cat_preferences:'Preference',cat_preferences_desc:'Pamatují volby uživatele: jazyk, region.',cat_statistics:'Statistiky',cat_statistics_desc:'Anonymní analýza provozu.',cat_marketing:'Marketing',cat_marketing_desc:'Personalizace reklam a měření konverzí.',powered:'Powered by',powered_free:'Bezplatný consent mode od',settings_btn:'Nastavení cookies'},
  sk:{title:'Cookies. Váš súhlas',intro:'Používame súbory cookies pre správnu funkciu stránky, analýzu návštevnosti a prispôsobenie reklám. Nastavenia môžete kedykoľvek zmeniť.',accept:'Prijať všetky',reject:'Odmietnuť všetky',settings:'Upraviť',save:'Uložiť voľbu',close:'Zatvoriť',policy:'Zásady ochrany súkromia',cat_necessary:'Nevyhnutné',cat_necessary_desc:'Cookies potrebné pre fungovanie stránky. Vždy aktívne.',cat_preferences:'Preferencie',cat_preferences_desc:'Pamätajú voľby používateľa: jazyk, región.',cat_statistics:'Štatistiky',cat_statistics_desc:'Anonymná analýza návštevnosti.',cat_marketing:'Marketing',cat_marketing_desc:'Personalizácia reklám a meranie konverzií.',powered:'Powered by',powered_free:'Bezplatný consent mode od',settings_btn:'Nastavenia cookies'},
  fr:{title:'Cookies. Votre consentement',intro:'Nous utilisons des cookies pour assurer le bon fonctionnement du site, analyser le trafic et personnaliser les publicités. Vous pouvez modifier vos préférences à tout moment.',accept:'Tout accepter',reject:'Tout refuser',settings:'Personnaliser',save:'Enregistrer mon choix',close:'Fermer',policy:'Politique de confidentialité',cat_necessary:'Nécessaires',cat_necessary_desc:'Cookies requis au fonctionnement du site. Toujours actifs.',cat_preferences:'Préférences',cat_preferences_desc:'Mémorisent les choix utilisateur: langue, région.',cat_statistics:'Statistiques',cat_statistics_desc:'Analyse anonyme du trafic.',cat_marketing:'Marketing',cat_marketing_desc:'Personnalisation des publicités et mesure des conversions.',powered:'Powered by',powered_free:'Consent mode gratuit par',settings_btn:'Préférences cookies'},
  it:{title:'Cookie',intro:'Utilizziamo cookie per garantire il corretto funzionamento del sito, analizzare il traffico e personalizzare gli annunci. Puoi modificare le preferenze in qualsiasi momento.',accept:'Accetta tutti',reject:'Rifiuta tutti',settings:'Personalizza',save:'Salva scelta',close:'Chiudi',policy:'Privacy Policy',cat_necessary:'Necessari',cat_necessary_desc:'Cookie necessari al funzionamento. Sempre attivi.',cat_preferences:'Preferenze',cat_preferences_desc:'Memorizzano scelte utente: lingua, regione.',cat_statistics:'Statistiche',cat_statistics_desc:'Analisi anonima del traffico.',cat_marketing:'Marketing',cat_marketing_desc:'Personalizzazione annunci e misurazione conversioni.',powered:'Powered by',powered_free:'Consent mode gratuito di',settings_btn:'Impostazioni cookie'},
  es:{title:'Cookies. Tu consentimiento',intro:'Utilizamos cookies para el correcto funcionamiento del sitio, analizar el tráfico y personalizar anuncios. Puedes cambiar tus preferencias en cualquier momento.',accept:'Aceptar todas',reject:'Rechazar todas',settings:'Personalizar',save:'Guardar elección',close:'Cerrar',policy:'Política de privacidad',cat_necessary:'Necesarias',cat_necessary_desc:'Cookies necesarias para el funcionamiento. Siempre activas.',cat_preferences:'Preferencias',cat_preferences_desc:'Recuerdan elecciones del usuario: idioma, región.',cat_statistics:'Estadísticas',cat_statistics_desc:'Análisis anónimo del tráfico.',cat_marketing:'Marketing',cat_marketing_desc:'Personalización de anuncios y medición de conversiones.',powered:'Powered by',powered_free:'Consent mode gratuito de',settings_btn:'Configuración de cookies'},
  uk:{title:'Cookies. Ваша згода',intro:'Ми використовуємо файли cookies для коректної роботи сайту, аналізу трафіку та персоналізації реклами. Налаштування можна змінити в будь-який момент.',accept:'Прийняти всі',reject:'Відхилити всі',settings:'Налаштувати',save:'Зберегти вибір',close:'Закрити',policy:'Політика конфіденційності',cat_necessary:'Необхідні',cat_necessary_desc:'Cookies необхідні для роботи сайту. Завжди активні.',cat_preferences:'Налаштування',cat_preferences_desc:'Запам\'ятовують вибір: мова, регіон.',cat_statistics:'Статистика',cat_statistics_desc:'Анонімний аналіз трафіку.',cat_marketing:'Маркетинг',cat_marketing_desc:'Персоналізація реклами та вимірювання конверсій.',powered:'Powered by',powered_free:'Безкоштовний consent mode від',settings_btn:'Налаштування cookies'}
};

// Auto-detect języka: browser preference → config default → 'pl' fallback
function detectLanguage(){
  if(state.config&&state.config.languages){
    var browserLangs=[];
    if(navigator.languages)browserLangs=navigator.languages.map(function(l){return l.slice(0,2).toLowerCase();});
    else if(navigator.language)browserLangs=[navigator.language.slice(0,2).toLowerCase()];
    for(var i=0;i<browserLangs.length;i++){
      if(state.config.languages.indexOf(browserLangs[i])>=0&&T[browserLangs[i]])return browserLangs[i];
    }
  }
  return(state.config&&state.config.default_language)||'pl';
}
function t(k){var l=state.detectedLang||detectLanguage();state.detectedLang=l;return(T[l]&&T[l][k])||T.pl[k]||k;}

// ═══ Banner UI ═══
function brandLogo(){
  var brand=state.config&&state.config.brand||'nprofit';
  // SVG inline — nie ma external load, kompresuje się świetnie z gzip
  if(brand==='adshock'){
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40" height="28" aria-label="adshock"><text x="0" y="28" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-weight="700" font-size="26" fill="#ea580c">adshock</text><text x="125" y="28" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-weight="300" font-size="26" fill="#525252">.pl</text></svg>';
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40" height="28" aria-label="NPROFIT"><text x="0" y="28" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-weight="700" font-size="26" fill="#1e40af" letter-spacing="-0.5">NPROFIT</text></svg>';
}

function showBanner(){
  if(document.getElementById('cmp-banner'))return;
  var primary=(state.config&&state.config.custom_primary_color)||(state.config&&state.config.brand==='adshock'?'#ea580c':'#1e40af');
  // Subtle gradient — premium feel zamiast flat color
  var primaryDark=state.config&&state.config.brand==='adshock'?'#c2410c':'#1e3a8a';
  var pos=state.config&&state.config.banner_position||'center';
  // FIX: center position MUSI być w wrapper'ze, animacja nie może nadpisywać transform
  // Bottom uses bottom positioning, center uses flexbox parent
  var isCenter=pos==='center';
  var posStyle=isCenter
    ? 'position:relative;max-width:540px;width:100%;border-radius:18px;margin:auto'
    : ({
        'bottom':'left:24px;right:24px;bottom:24px;max-width:1100px;margin:0 auto;border-radius:18px',
        'bottom-left':'left:24px;bottom:24px;max-width:440px;border-radius:18px',
        'bottom-right':'right:24px;bottom:24px;max-width:440px;border-radius:18px'
      }[pos]);
  var wrapperStyle=isCenter
    ? 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;z-index:2147483647;pointer-events:none'
    : '';
  // Polityka prywatności/cookies — priorytet: klient → fallback auto-polityka generowana na tools.crawlpro.pl
  var policyUrl=(state.config&&state.config.policy_url)||(API+'/cmp-cookies.php?id='+SITE_ID);
  var html=
  (isCenter
    ? '<div id="cmp-banner-backdrop" style="position:fixed;inset:0;background:rgba(15,23,42,0.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:2147483646;animation:cmpFadeIn .25s ease-out both"></div>'+
      '<div id="cmp-banner-wrapper" style="'+wrapperStyle+'"><div id="cmp-banner" role="dialog" aria-labelledby="cmp-title" aria-describedby="cmp-intro" aria-modal="true" style="'+posStyle+';background:#fff;box-shadow:0 32px 64px -16px rgba(0,0,0,0.25),0 16px 32px -8px rgba(0,0,0,0.10),0 0 0 1px rgba(15,23,42,0.08);font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;animation:cmpSlideIn .4s cubic-bezier(.16,1,.3,1) both;max-height:calc(100vh - 40px);overflow:hidden;display:flex;flex-direction:column;pointer-events:auto">'
    : '<div id="cmp-banner-backdrop" style="position:fixed;inset:0;background:rgba(15,23,42,0.5);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);z-index:2147483646;display:none;animation:cmpFadeIn .25s ease-out both"></div>'+
      '<div id="cmp-banner" role="dialog" aria-labelledby="cmp-title" aria-describedby="cmp-intro" aria-modal="false" style="position:fixed;'+posStyle+';background:#fff;box-shadow:0 24px 48px -12px rgba(0,0,0,0.18),0 12px 24px -8px rgba(0,0,0,0.08),0 0 0 1px rgba(15,23,42,0.06);z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;animation:cmpSlideIn .4s cubic-bezier(.16,1,.3,1) both;overflow:hidden">'
  )+
    '<div style="padding:28px 32px 16px;flex-shrink:0;border-bottom:1px solid #f1f5f9">'+
      '<div style="display:flex;align-items:center;gap:14px">'+
        '<div style="width:48px;height:48px;background:linear-gradient(135deg,'+primary+','+primaryDark+');border-radius:14px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:24px;flex-shrink:0;box-shadow:0 6px 16px '+primary+'40">🍪</div>'+
        '<h2 id="cmp-title" style="flex:1;font-size:20px;font-weight:700;margin:0;color:#0f172a;letter-spacing:-0.01em;line-height:1.25">'+t('title')+'</h2>'+
      '</div>'+
    '</div>'+
    '<div style="padding:18px 32px 0;flex:1 1 auto;overflow-y:auto;min-height:0">'+
      '<p id="cmp-intro" style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#475569">'+t('intro')+' <a href="'+policyUrl+'" target="_blank" rel="noopener" style="color:'+primary+';font-weight:600;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:2px">'+t('policy')+'</a>.</p>'+
      // Toggle UKRYTE domyślnie — pokazują się po kliknięciu "Dostosuj"
      '<div id="cmp-toggles-inline" style="display:none;flex-wrap:wrap;gap:14px;padding:14px 16px;margin-bottom:18px;background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0">'+
        renderInlineToggle('necessary',true,true)+
        renderInlineToggle('preferences',false,false)+
        renderInlineToggle('statistics',false,false)+
        renderInlineToggle('marketing',false,false)+
      '</div>'+
      // Pełne karty z opisami — ukryte (rozwija się po kliknięciu "Pokaż szczegóły kategorii")
      '<div id="cmp-categories" style="display:none;margin-bottom:18px;padding-top:6px">'+
        renderCategory('necessary',true,true)+
        renderCategory('preferences',false,false)+
        renderCategory('statistics',false,false)+
        renderCategory('marketing',false,false)+
      '</div>'+
      '<div id="cmp-details-row" style="display:none;text-align:center;margin:4px 0 14px"><a href="#" id="cmp-details-toggle" style="font-size:12px;color:#64748b;text-decoration:none;border-bottom:1px dashed #94a3b8">Pokaż szczegóły kategorii</a></div>'+
    '</div>'+
    // Footer — STAŁY, ZAWSZE WIDOCZNY
    '<div style="padding:16px 32px 18px;flex-shrink:0;border-top:1px solid #f1f5f9;background:#fafbfc">'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap">'+
        '<button id="cmp-reject" type="button" style="flex:1;min-width:120px;padding:13px 18px;background:#f1f5f9;color:#0f172a;border:1.5px solid #cbd5e1;border-radius:10px;font-weight:600;font-size:14px;cursor:pointer;transition:all .15s;font-family:inherit">'+t('reject')+'</button>'+
        '<button id="cmp-customize" type="button" style="flex:1;min-width:120px;padding:13px 18px;background:#fff;color:'+primary+';border:1.5px solid '+primary+';border-radius:10px;font-weight:600;font-size:14px;cursor:pointer;transition:all .15s;font-family:inherit">'+t('settings')+'</button>'+
        '<button id="cmp-save" type="button" style="display:none;flex:1;min-width:120px;padding:13px 18px;background:#fff;color:'+primary+';border:1.5px solid '+primary+';border-radius:10px;font-weight:600;font-size:14px;cursor:pointer;transition:all .15s;font-family:inherit">'+t('save')+'</button>'+
        '<button id="cmp-accept" type="button" style="flex:1;min-width:140px;padding:13px 18px;background:linear-gradient(135deg,'+primary+','+primaryDark+');color:#fff;border:1.5px solid transparent;border-radius:10px;font-weight:600;font-size:14px;cursor:pointer;transition:all .15s;font-family:inherit;box-shadow:0 4px 12px '+primary+'40">'+t('accept')+'</button>'+
      '</div>'+
      (function(){
        // Per-brand watermark routing — nprofit/adshock → cross-sell agencja, consentboard → SaaS
        // Pro plan = no watermark (white-label). requires_watermark flag z config.
        if(state.config&&state.config.requires_watermark===false)return'';
        var brand=(state.config&&state.config.brand)||'consentboard';
        var wmCfg={
          nprofit:    {name:'NPROFIT',     href:'https://nprofit.net/pl/consent-mode/'},
          adshock:    {name:'AdShock',     href:'https://adshock.pl/'},
          consentboard:{name:'ConsentBoard',href:'https://consentboard.com/'}
        }[brand]||{name:'ConsentBoard',href:'https://consentboard.com/'};
        // Signup badge — partner attribution: gdy site referred przez partnera, pokaż "Wdrożone przez X" jako link follow (bez rel=nofollow → default follow w HTML)
        var partnerBadge='';
        if(state.config&&state.config.partner_agency_name&&state.config.partner_agency_url){
          var pName=String(state.config.partner_agency_name).replace(/[<>&"]/g,'');
          var pUrl=String(state.config.partner_agency_url).replace(/[<>"]/g,'');
          var pLabel=(state.config.partner_badge_text||'Wdrożone przez');
          partnerBadge='<a href="'+pUrl+'" target="_blank" style="color:#475569;text-decoration:none;font-weight:600;border-left:1px solid #cbd5e1;margin-left:8px;padding-left:8px">'+pLabel+' <span style="color:'+primary+'">'+pName+'</span> ↗</a>';
        }
        // Free/Starter (requires_watermark=true) → "Darmowy consent mode od X"; Pro już zwrócił '' wcześniej.
        var poweredLabel=t('powered_free')||t('powered');
        return '<div style="margin-top:10px;font-size:11px;color:#94a3b8;text-align:center;letter-spacing:0.02em">'+poweredLabel+' <a href="'+wmCfg.href+'" target="_blank" style="color:#64748b;text-decoration:none;font-weight:600">'+wmCfg.name+'</a>'+partnerBadge+'</div>';
      })()+
    '</div>'+
  '</div>'+(isCenter?'</div>':'');
  var wrap=document.createElement('div');
  wrap.id='cmp-root';
  // Premium styling — animations, hover, focus, accessibility, responsive
  wrap.innerHTML='<style>'+
    '@keyframes cmpSlideIn{from{transform:translateY(40px) scale(0.96);opacity:0}to{transform:translateY(0) scale(1);opacity:1}}'+
    '@keyframes cmpFadeIn{from{opacity:0}to{opacity:1}}'+
    '#cmp-banner *{box-sizing:border-box}'+
    '#cmp-banner #cmp-accept:hover{transform:translateY(-1px);box-shadow:0 6px 16px '+primary+'55!important;filter:brightness(1.05)}'+
    '#cmp-banner #cmp-accept:active{transform:translateY(0);filter:brightness(0.95)}'+
    '#cmp-banner #cmp-reject:hover{background:#e2e8f0!important;border-color:#94a3b8!important}'+
    '#cmp-banner #cmp-reject:active{background:#cbd5e1!important}'+
    '#cmp-banner #cmp-settings:hover{background:#f8fafc!important;border-color:#94a3b8!important;color:#0f172a!important}'+
    '#cmp-banner button:focus-visible{outline:2.5px solid '+primary+';outline-offset:2px}'+
    '#cmp-banner a:focus-visible{outline:2px solid '+primary+';outline-offset:2px;border-radius:2px}'+
    '#cmp-banner .cmp-toggle{position:relative;display:inline-block;width:46px;height:26px;flex-shrink:0}'+
    '#cmp-banner .cmp-toggle input{opacity:0;width:0;height:0}'+
    '#cmp-banner .cmp-slider{position:absolute;cursor:pointer;inset:0;background:#cbd5e1;transition:all .2s cubic-bezier(.4,0,.2,1);border-radius:26px}'+
    '#cmp-banner .cmp-slider:before{position:absolute;content:"";height:20px;width:20px;left:3px;bottom:3px;background:#fff;transition:all .2s cubic-bezier(.4,0,.2,1);border-radius:50%;box-shadow:0 2px 4px rgba(0,0,0,0.15)}'+
    '#cmp-banner input:checked+.cmp-slider{background:'+primary+'}'+
    '#cmp-banner input:checked+.cmp-slider:before{transform:translateX(20px)}'+
    '#cmp-banner input:disabled+.cmp-slider{opacity:0.5;cursor:not-allowed}'+
    '#cmp-banner input:focus-visible+.cmp-slider{outline:2px solid '+primary+';outline-offset:2px}'+
    '#cmp-banner{max-height:88vh;overflow-y:auto;-webkit-overflow-scrolling:touch}'+
    '#cmp-banner::-webkit-scrollbar{width:6px}'+
    '#cmp-banner::-webkit-scrollbar-track{background:transparent}'+
    '#cmp-banner::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:3px}'+
    '@media (max-width:768px){#cmp-banner-wrapper{padding:12px!important}#cmp-banner > div{padding-left:20px!important;padding-right:20px!important}#cmp-banner button{padding:13px 14px!important;font-size:14px!important;min-width:0!important}#cmp-banner h2{font-size:17px!important}#cmp-banner p{font-size:13px!important;line-height:1.6!important}}'+
    '@media (max-width:480px){#cmp-banner > div{padding-left:16px!important;padding-right:16px!important}}'+
    '@media (prefers-reduced-motion:reduce){#cmp-banner{animation:none!important}#cmp-banner-backdrop{animation:none!important}#cmp-banner *{transition:none!important}}'+
  '</style>'+html;
  document.body.appendChild(wrap);
  if(pos==='center')document.getElementById('cmp-banner-backdrop').style.display='block';

  // Upgrade-bar block WYŁĄCZONY 16.05 (rollback po incydencie). TODO: bind handlers PRZED bar render żeby exception w bar nie blockował submitu.

  document.getElementById('cmp-accept').addEventListener('click',function(){submit('accept_all',{preferences:true,statistics:true,marketing:true});});
  document.getElementById('cmp-reject').addEventListener('click',function(){submit('reject_all',{preferences:false,statistics:false,marketing:false});});
  // "Dostosuj" → pokazuje toggle switches + zamienia się na "Akceptuj wybór"
  document.getElementById('cmp-customize').addEventListener('click',function(){
    document.getElementById('cmp-toggles-inline').style.display='flex';
    document.getElementById('cmp-details-row').style.display='block';
    this.style.display='none';
    document.getElementById('cmp-save').style.display='block';
  });
  document.getElementById('cmp-save').addEventListener('click',function(){
    submit('custom',{
      preferences:document.getElementById('cmp-cat-preferences').checked,
      statistics:document.getElementById('cmp-cat-statistics').checked,
      marketing:document.getElementById('cmp-cat-marketing').checked
    });
  });
  // Sync inline toggles z full-category toggles (gdy user otworzy szczegóły)
  ['preferences','statistics','marketing'].forEach(function(k){
    var inline=document.getElementById('cmp-cat-'+k);
    if(inline)inline.addEventListener('change',function(){
      var full=document.querySelectorAll('#cmp-categories input[id="cmp-cat-'+k+'"]');
      full.forEach(function(el){el.checked=inline.checked;});
    });
  });
  // Toggle "Szczegóły kategorii" — rozwija pełne karty z opisem
  document.getElementById('cmp-details-toggle').addEventListener('click',function(e){
    e.preventDefault();
    var cats=document.getElementById('cmp-categories');
    var inline=document.getElementById('cmp-toggles-inline');
    if(cats.style.display==='none'){
      cats.style.display='block';
      inline.style.display='none';
      this.textContent='Schowaj szczegóły';
    }else{
      cats.style.display='none';
      inline.style.display='flex';
      this.textContent='Szczegóły kategorii';
    }
  });
  // A11y: ESC = reject + focus
  document.getElementById('cmp-banner').addEventListener('keydown',function(e){
    if(e.key==='Escape'){e.preventDefault();submit('reject_all',{preferences:false,statistics:false,marketing:false});}
  });
  setTimeout(function(){var first=document.getElementById('cmp-reject');if(first)first.focus();},100);

  // Upgrade-required pasek - DOPIERO PO bind handlers (16.05 incydent: render przed bind blokował klik Accept).
  // try/catch żeby exception w bar render nie miał wpływu na nic innego.
  try{
    if(cfg.over_limit_days && cfg.over_limit_days >= 37){
      var _isPL=(navigator.language||'').toLowerCase().indexOf('pl')===0;
      var _starter=_isPL?'44,99 PLN':'€9.99';
      var _pro=_isPL?'109,99 PLN':'€24.99';
      var _msg=_isPL
        ?'Ta strona przekroczyła limit planu Free ('+(cfg.total_pages_estimate||'?')+' stron, limit 50). Wybierz plan:'
        :'This site exceeded the Free plan limit ('+(cfg.total_pages_estimate||'?')+' pages, limit 50). Pick a plan:';
      var _bar=document.createElement('div');
      _bar.id='cmp-upgrade-bar';
      _bar.style.cssText='position:fixed;top:0;left:0;right:0;background:linear-gradient(135deg,#dc2626,#b91c1c);color:#fff;padding:10px 16px;z-index:2147483646;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;font-size:13px;display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap;box-shadow:0 2px 8px rgba(0,0,0,0.2)';
      var _host=encodeURIComponent(location.hostname);
      _bar.innerHTML='<span>⚠ '+_msg+'</span>'+
        '<a href="https://consentboard.com/cb-checkout.php?plan=starter&utm_source=cmp_bar&utm_medium='+_host+'" target="_blank" style="background:#fff;color:#1e40af;padding:6px 14px;border-radius:6px;text-decoration:none;font-weight:700;white-space:nowrap">Starter '+_starter+'/mc</a>'+
        '<a href="https://consentboard.com/cb-checkout.php?plan=pro&utm_source=cmp_bar&utm_medium='+_host+'" target="_blank" style="background:#fff;color:#10b981;padding:6px 14px;border-radius:6px;text-decoration:none;font-weight:700;white-space:nowrap">Pro '+_pro+'/mc</a>';
      document.body.appendChild(_bar);
    }
  }catch(e){if(window.console)console.warn('[cmp] upgrade-bar render failed:',e.message);}
}

// Inline toggle row — kompaktowy widok widoczny od razu (jak na nprofit.pl)
function renderInlineToggle(key,checked,disabled){
  var icons={necessary:'🔒',preferences:'⚙️',statistics:'📊',marketing:'🎯'};
  return '<label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#0f172a;font-weight:500;cursor:'+(disabled?'not-allowed':'pointer')+';flex:1 1 calc(50% - 7px);min-width:130px">'+
    '<span class="cmp-toggle" aria-label="'+t('cat_'+key)+'">'+
      '<input type="checkbox" id="cmp-cat-'+key+'"'+(checked?' checked':'')+(disabled?' disabled':'')+'>'+
      '<span class="cmp-slider"></span>'+
    '</span>'+
    '<span style="display:flex;align-items:center;gap:6px"><span style="font-size:15px">'+icons[key]+'</span>'+t('cat_'+key)+'</span>'+
  '</label>';
}

function renderCategory(key,checked,disabled){
  var icons={necessary:'🔒',preferences:'⚙️',statistics:'📊',marketing:'🎯'};
  return '<div style="display:flex;justify-content:space-between;align-items:flex-start;padding:14px 16px;margin-bottom:8px;background:#f8fafc;border-radius:10px;gap:14px;border:1px solid #e2e8f0">'+
    '<div style="flex:1;min-width:0">'+
      '<div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px;color:#0f172a;margin-bottom:4px">'+
        '<span style="font-size:16px">'+icons[key]+'</span>'+t('cat_'+key)+
      '</div>'+
      '<div style="font-size:12.5px;line-height:1.55;color:#64748b">'+t('cat_'+key+'_desc')+'</div>'+
    '</div>'+
    '<label class="cmp-toggle" aria-label="'+t('cat_'+key)+'">'+
      '<input type="checkbox" id="cmp-cat-'+key+'"'+(checked?' checked':'')+(disabled?' disabled':'')+'>'+
      '<span class="cmp-slider"></span>'+
    '</label>'+
  '</div>';
}

function ensureSettingsButton(){
  if(document.getElementById('cmp-settings-btn'))return;
  if(!document.body){
    // body jeszcze nie sparsowane (cmp.js sync w <head>) — odłóż
    if(document.readyState==='loading'){
      document.addEventListener('DOMContentLoaded',function(){ensureSettingsButton();},{once:true});
    }else{
      setTimeout(ensureSettingsButton,50);
    }
    return;
  }
  var primary=(state.config&&state.config.custom_primary_color)||(state.config&&state.config.brand==='adshock'?'#ea580c':'#1e40af');
  var btn=document.createElement('button');
  btn.id='cmp-settings-btn';btn.type='button';btn.setAttribute('aria-label',t('settings_btn'));btn.title=t('settings_btn');
  btn.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
  btn.style.cssText='position:fixed;left:20px;bottom:20px;width:44px;height:44px;border-radius:50%;background:'+primary+';color:#fff;border:0;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.15);z-index:2147483645;display:flex;align-items:center;justify-content:center;transition:transform .15s';
  btn.onmouseenter=function(){btn.style.transform='scale(1.08)';};
  btn.onmouseleave=function(){btn.style.transform='scale(1)';};
  btn.addEventListener('click',function(){
    var existing=document.getElementById('cmp-banner');
    if(existing){existing.remove();var bd=document.getElementById('cmp-banner-backdrop');if(bd)bd.remove();}
    showBanner();
  });
  document.body.appendChild(btn);
}

// Cross-iframe: kliknięcie "Ustawienia cookies" w placeholder iframe → otwórz banner
window.addEventListener('message',function(e){
  if(e&&e.data&&e.data._cmp==='open'){
    var existing=document.getElementById('cmp-banner');
    if(existing){existing.remove();var bd=document.getElementById('cmp-banner-backdrop');if(bd)bd.remove();}
    showBanner();
  }
});

// BFcache / Speculation Rules / prerender restore: chrome od 124+ prerenderuje subpages.
// Po nawigacji DOM jest restored z prerender ALE scripts nie re-execute → nasz cog button + GA page_view brakuje.
// pageshow event firse PO każdej aktywacji strony (fresh load + bfcache restore + prerender activation).
// e.persisted=true → bfcache restore. document.prerendering=false po speculation activation.
window.addEventListener('pageshow', function(e){
  // 1. Cog button: re-create gdy brakuje (state.consent z cookie ale DOM bez button)
  if(state && state.consent && !document.getElementById('cmp-settings-btn')){
    try{ ensureSettingsButton(); }catch(err){}
  }
  // 2. GA4 page_view rehit — tylko gdy strona została aktywowana z cache (NIE fresh navigation żeby uniknąć double pageview).
  // GA4 sam nie obsługuje speculation rules prerender activation, więc wymuszamy ręcznie.
  // Wysyłamy TYLKO gdy statistics consent granted (inaczej narusza compliance).
  if(e && (e.persisted || (document.wasDiscarded === false && performance && performance.getEntriesByType))){
    var navEntries = (performance && performance.getEntriesByType && performance.getEntriesByType('navigation')) || [];
    var isActivation = e.persisted || (navEntries[0] && navEntries[0].activationStart > 0); // activationStart > 0 = prerender activation
    if(isActivation && state && state.consent && state.consent.statistics === true){
      try{
        if(window.gtag) gtag('event','page_view',{
          page_location: location.href,
          page_title: document.title,
          page_referrer: document.referrer || '',
          _cb_activation: e.persisted ? 'bfcache' : 'prerender'
        });
      }catch(err){}
    }
  }
});

// Po wczytaniu config — jeśli GPC sygnał był i nie zalogowano jeszcze do API → loguj
function logGpcConsentIfNeeded(){
  if(!state.gpcSignal||!state.consent||state.consent.via!=='gpc_signal'||state._gpcLogged)return;
  state._gpcLogged=true;
  try{
    postConsent({
      site_id:SITE_ID,action:'reject_all',
      consent_preferences:0,consent_statistics:0,consent_marketing:0,
      banner_version:(state.config&&state.config.banner_version)||1,
      language:(navigator.language||'').slice(0,2),
      referrer:'gpc_signal'
    });
  }catch(e){}
}

// ═══ Submit consent ═══
function submit(action,choices){
  var consent={
    necessary:true,
    preferences:choices.preferences,
    statistics:choices.statistics,
    marketing:choices.marketing,
    banner_version:(state.config&&state.config.banner_version)||1,
    ts:Date.now()
  };
  state.consent=consent;
  setCk(CK,JSON.stringify(consent),CK_DAYS);try{localStorage.setItem(LS_KEY,JSON.stringify(consent));}catch(_){}try{sessionStorage.setItem(SS_KEY,JSON.stringify(consent));}catch(_){}

  // Update Google Consent Mode
  gtag('consent','update',{
    ad_storage:choices.marketing?'granted':'denied',
    ad_user_data:choices.marketing?'granted':'denied',
    ad_personalization:choices.marketing?'granted':'denied',
    analytics_storage:choices.statistics?'granted':'denied',
    functionality_storage:choices.preferences?'granted':'denied',
    personalization_storage:choices.preferences?'granted':'denied'
  });

  // Extra dataLayer events dla GTM triggerów (różne agencje używają różnych nazw)
  // — daje 4 popularne nazwy żeby zadziałało bez konfiguracji custom triggera w GTM.
  window.dataLayer.push({event:'consent_updated', consent_state:choices, action:action});
  window.dataLayer.push({event:'cookie_consent_update', consent_state:choices});
  window.dataLayer.push({event:'cookie_consent_accept'});
  window.dataLayer.push({event:'CookieConsent.onAccept'});
  // Virtual GA4 page_view po accept — wymusza wysyłkę hit'a (bo GA tag z trigger "All Pages" wystrzelił PRZED accept z denied state i nie powtórzy się automatycznie).
  // Dwa wzorce: dataLayer.push({event:'page_view'}) dla GTM custom triggera + gtag('event','page_view') dla GA4 standalone (gtag.js loaded bez GTM).
  // Bez gtag() pure GA4 nie wystrzeli /g/collect bo {event:...} push nie jest natywnie rozumiane przez gtag.js.
  if(choices.statistics){
    window.dataLayer.push({event:'page_view', page_location:location.href, page_title:document.title, page_referrer:document.referrer||''});
    try{ if(window.gtag) gtag('event','page_view',{page_location:location.href, page_title:document.title, page_referrer:document.referrer||''}); }catch(e){}
  }

  // Log do API (z failsafe queue do localStorage gdy serwer pada)
  try{
    var lang=document.documentElement.lang||(navigator.language||'').slice(0,2);
    postConsent({
      site_id:SITE_ID,
      action:action,
      consent_preferences:choices.preferences?1:0,
      consent_statistics:choices.statistics?1:0,
      consent_marketing:choices.marketing?1:0,
      banner_version:consent.banner_version,
      language:lang,
      referrer:document.referrer||''
    });
  }catch(e){}

  // Po reject_all — usuń wszystkie znane tracking cookies (best effort, multi-domain)
  // CNIL SHEIN €150M (09.2025): Reject all MUSI faktycznie usuwać cookies, nie tylko pokazywać przycisk.
  if(action==='reject_all'){
    var trackingNames=['_ga','_gid','_gat','_gcl_au','_fbp','_fbc','_ttp','lidc','_clck','_clsk','CLID','_hjid','_hjSession','_hjSessionUser','_hjIncludedInSessionSample','tt_appInfo','tt_pixel_session_index','_pinterest_sess','_pin_unauth','UserMatchHistory','AnalyticsSyncHistory','bcookie','_ym_uid','_ym_d','_ym_isad','ajs_anonymous_id','ajs_user_id','hubspotutk','__hssc','__hssrc','__hstc','intercom-id','intercom-session','drift_aid','tawk_uuid','crisp_session'];
    var hostname=location.hostname.replace(/^www\./,'');
    var hostParts=hostname.split('.');
    var rootDomain=hostParts.length>=2?'.'+hostParts.slice(-2).join('.'):hostname;
    trackingNames.forEach(function(n){
      delCk(n);
      delCk(n,hostname);
      delCk(n,'.'+hostname);
      delCk(n,rootDomain);
    });
    // Plus delete wildcard prefiksów (_ga_*, _gat_*, _hj*, __hs*, _gcl_*, mp_*, amplitude_*)
    document.cookie.split(';').forEach(function(c){
      var name=c.split('=')[0].trim();
      if(/^_ga_|^_gat_|^_gcl_|^_hj|^__hs|^mp_|^amplitude_|^intercom-/.test(name)){
        delCk(name);delCk(name,hostname);delCk(name,'.'+hostname);delCk(name,rootDomain);
      }
    });
  }

  applyConsent(consent);
  var banner=document.getElementById('cmp-banner');if(banner)banner.remove();
  var bd=document.getElementById('cmp-banner-backdrop');if(bd)bd.remove();
  ensureSettingsButton();
}

function applyConsent(consent){
  // Update wewn. state i odblokuj skrypty
  unblockScripts();
  // Custom event dla developera klienta (jeśli słucha)
  window.dispatchEvent(new CustomEvent('cmp:consent',{detail:consent}));
}

// Public API
window.NPROFIT_CMP={
  open:function(){var ex=document.getElementById('cmp-banner');if(ex){ex.remove();var bd=document.getElementById('cmp-banner-backdrop');if(bd)bd.remove();}showBanner();},
  withdraw:function(){setCk(CK,'',-1);try{localStorage.removeItem(LS_KEY);}catch(_){}try{sessionStorage.removeItem(SS_KEY);}catch(_){}state.consent=null;location.reload();},
  state:function(){return state.consent;}
};
})();
