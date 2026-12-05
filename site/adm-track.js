/* adm-track.js (05/12/2026) · tracking da Além da Métrica com consentimento (RGPD).
   Browser: píxel da Meta + GA4 só depois do "Aceitar". Servidor: cada evento vai também para a fila
   track_eventos (Supabase, RPC track_in) e o Poco envia-o à Conversions API e ao GA4 Measurement Protocol.
   A Meta deduplica browser e servidor pelo event_id. No GA4 o servidor só envia quando o gtag não carregou
   (bloqueador), para não contar duas vezes.
   Uso:  window.ADM_TRACK = {site:'alemdametrica', pixel:'123', ga4:'G-XXXX'};  <script src="/adm-track.js" defer>
         ADMT.track('Lead', {content_name:'formulario'});   ADMT.abrir()  // reabre a escolha de cookies */
(function () {
  var C = window.ADM_TRACK || {};
  var RPC = C.rpc || 'https://odjdqzdjfsvhxpavcdpv.supabase.co/rest/v1/rpc/track_in';
  var KEY = C.key || 'sb_publishable_t71KrNT7cYLufRjqPZIyNg_yLxh_F83';
  var LS = 'adm_consent_v1', fila = [], pronto = false, gaOk = false;

  function ler() { try { return JSON.parse(localStorage.getItem(LS)) || null; } catch (e) { return null; } }
  function cookie(n) { var m = document.cookie.match('(?:^|; )' + n + '=([^;]*)'); return m ? decodeURIComponent(m[1]) : ''; }
  function poeCookie(n, v, dias) { document.cookie = n + '=' + v + '; Max-Age=' + dias * 86400 + '; Path=/; SameSite=Lax; Secure'; }
  function uid() { return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); }
  var consent = ler();

  function cid() { // client_id do GA4: o do cookie _ga; se o gtag estiver bloqueado, um próprio (1.ª parte)
    var g = cookie('_ga').split('.'); if (g.length >= 4) return g[2] + '.' + g[3];
    var p = localStorage.getItem('adm_cid'); if (!p) { p = Math.floor(Math.random() * 2e9) + '.' + Math.floor(Date.now() / 1000); localStorage.setItem('adm_cid', p); }
    return p;
  }
  function sid() { if (!C.ga4) return ''; var s = cookie('_ga_' + C.ga4.replace('G-', '')).split('.'); return s[2] || ''; }
  function fbc() {
    var c = cookie('_fbc'); if (c) return c;
    var f = new URLSearchParams(location.search).get('fbclid');
    if (f) { c = 'fb.1.' + Date.now() + '.' + f; poeCookie('_fbc', c, 90); }
    return c;
  }

  function carregaMeta() {
    if (!C.pixel || window.fbq) return;
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0;
      t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s) }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', C.pixel);
  }
  function carregaGA4() {
    if (!C.ga4 || window.gtag) return;
    window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); };
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    gtag('js', new Date()); gtag('config', C.ga4, { send_page_view: false });
    var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + C.ga4;
    s.onload = function () { gaOk = true; }; document.head.appendChild(s);
  }

  var GA = { PageView: 'page_view', Lead: 'generate_lead', Contact: 'contact', ViewContent: 'view_item' };
  function envia(nome, custom, user) {
    var id = uid(), mk = !!consent.marketing, an = !!consent.analytics;
    if (mk && window.fbq) fbq(nome === 'PageView' ? 'track' : (GA[nome] ? 'track' : 'trackCustom'), nome, custom || {}, { eventID: id });
    if (an && window.gtag && gaOk) gtag('event', GA[nome] || nome.toLowerCase(), Object.assign({ event_id: id }, custom || {}));
    var c = Object.assign({}, custom || {}); if (an && gaOk) c._gab = 1; // GA4 já foi pelo browser
    var corpo = { e: { site: C.site, event_name: nome, event_id: id, event_time: Math.floor(Date.now() / 1000), url: location.href,
      referrer: document.referrer, fbp: mk ? cookie('_fbp') : '', fbc: mk ? fbc() : '', ga_cid: an ? cid() : '', ga_sid: an ? sid() : '',
      consent: { marketing: mk, analytics: an }, user: user || {}, custom: c } };
    try { fetch(RPC, { method: 'POST', keepalive: true, headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(corpo) }); } catch (e) {}
  }
  function track(nome, custom, user) {
    if (!consent || !(consent.marketing || consent.analytics)) return;
    if (!pronto) { fila.push([nome, custom, user]); return; }
    envia(nome, custom, user);
  }
  function arranca() {
    if (consent.marketing) carregaMeta();
    if (consent.analytics) carregaGA4();
    setTimeout(function () { pronto = true; track('PageView'); fila.splice(0).forEach(function (a) { envia(a[0], a[1], a[2]); }); }, 1200);
  }

  function escolhe(mk, an) {
    consent = { marketing: mk, analytics: an, t: Date.now() };
    localStorage.setItem(LS, JSON.stringify(consent));
    var b = document.getElementById('adm-cookies'); if (b) b.remove();
    if (mk || an) arranca();
  }
  function abrir() {
    if (document.getElementById('adm-cookies')) return;
    var d = document.createElement('div'); d.id = 'adm-cookies'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Cookies');
    d.innerHTML = '<style>#adm-cookies{position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;max-width:520px;background:#fff;color:#0F1112;border:1px solid #D0D3CC;border-radius:14px;padding:16px 18px;box-shadow:0 8px 30px rgba(0,0,0,.12);font:14px/1.45 Archivo,system-ui,sans-serif}'
      + '#adm-cookies p{margin:0 0 12px}#adm-cookies .b{display:flex;gap:8px;flex-wrap:wrap}#adm-cookies button{font:inherit;font-weight:700;padding:9px 14px;border-radius:9px;cursor:pointer;border:1px solid #0F1112;background:#fff;color:#0F1112}'
      + '#adm-cookies button.s{background:#0F1112;color:#fff}#adm-cookies a{color:#3D4DF0}</style>'
      + '<p>Uso cookies de medição (Google Analytics) e de publicidade (Meta) para perceber que anúncios trazem contactos. Só ativo com a sua autorização. <a href="/privacidade/">Privacidade</a></p>'
      + '<div class="b"><button class="s" data-a="1">Aceitar</button><button data-a="2">Só medição</button><button data-a="0">Recusar</button></div>';
    d.addEventListener('click', function (e) { var a = e.target.getAttribute && e.target.getAttribute('data-a'); if (a === '1') escolhe(true, true); else if (a === '2') escolhe(false, true); else if (a === '0') escolhe(false, false); });
    document.body.appendChild(d);
  }

  window.ADMT = { track: track, abrir: abrir };
  if (consent) { if (consent.marketing || consent.analytics) arranca(); }
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', abrir); else abrir();
})();
