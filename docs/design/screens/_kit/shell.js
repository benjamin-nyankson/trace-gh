/* TraceGH app shell for design screens. Load BEFORE kit.js.
   <body data-nav="live-tracking" data-layers data-role="admin" data-sharing-when="state1 state2">
   <main class="app-main" id="main"> ... <header class="page-head"> ... </header> ... </main>
   - Builds the sidebar (nav, optional map layers, footer), the mobile drawer and menu button.
   - Adds the persistent sharing bar to the top of <main> in the listed states (or always with data-sharing-when="*"). */
(function () {
  var b = document.body;
  var NAV = [
    ['overview', 'Overview', 'layout-grid'],
    ['phone-lookup', 'Phone Lookup', 'search'],
    ['live-tracking', 'Live Tracking', 'radio'],
    ['devices', 'My Devices', 'smartphone'],
    ['location-history', 'Location History', 'history'],
    ['fraud', 'Fraud Intelligence', 'shield'],
    ['telecom-lab', 'Telecom Lab', 'flask-conical'],
    ['reports', 'Reports', 'flag'],
    ['settings', 'Settings', 'settings'],
  ];
  var ADMIN = [['moderation', 'Moderation', 'gavel'], ['audit-logs', 'Audit logs', 'scroll-text'], ['admin-overview', 'Admin overview', 'chart-column']];
  var LAYERS = [
    ['Ghana regions', true], ['Roads', null], ['Shared locations (authorized)', true], ['Accuracy circles', true],
    ['Opted-in trails', true], ['Report aggregates (10+)', true], ['Satellite', null], ['Terrain', null],
  ];
  var cur = b.dataset.nav;
  function navA(n) {
    return '<a class="nav-a" href="#" title="' + n[1] + '"' + (n[0] === cur ? ' aria-current="page"' : '') + '><lucide-icon name="' + n[2] + '"></lucide-icon><span class="lbl">' + n[1] + '</span></a>';
  }
  var h = '<div class="sb-brand"><span class="brand-mark" aria-hidden="true">T</span><span class="brand-text"><span class="brand-name">TraceGH</span><br><span class="brand-tag">Lookup · Safety · Consent</span></span>' +
    '<button class="btn btn-ghost btn-icon collapse" style="--h:32px" aria-label="Collapse sidebar"><lucide-icon name="panel-left-close"></lucide-icon></button></div>' +
    '<nav aria-label="Main">' + NAV.map(navA).join('');
  if (b.dataset.role === 'admin' || b.dataset.role === 'moderator') {
    h += '<div class="sb-sep"></div><div class="sb-label">Admin</div>' + ADMIN.filter(function (a) { return b.dataset.role === 'admin' || a[0] === 'moderation'; }).map(navA).join('');
  }
  h += '</nav>';
  if (b.hasAttribute('data-layers')) {
    h += '<div class="sb-sep"></div><div class="sb-label">Map layers</div><div role="group" aria-label="Map layers">' + LAYERS.map(function (l) {
      if (l[1] === null) return '<label class="layer off" title="Not available: no free licensed data"><input type="checkbox" disabled><span class="lbl">' + l[0] + '</span><lucide-icon name="lock" size="13"></lucide-icon></label>';
      return '<label class="layer"><input type="checkbox"' + (l[1] ? ' checked' : '') + '><span class="lbl">' + l[0] + '</span></label>';
    }).join('') + '</div>';
  }
  h += '<div class="sb-foot"><div>Data: <b>NCA numbering plan (Nov 2021)</b> · Demo data</div><div>Last updated<br><b>12 Dec, 14:02 GMT (Africa/Accra)</b></div></div>';

  var main = document.getElementById('main');
  var app = document.createElement('div');
  app.className = 'app';
  var sb = document.createElement('aside');
  sb.className = 'sb';
  sb.setAttribute('aria-label', 'Primary');
  sb.innerHTML = h;
  var scrim = document.createElement('div');
  scrim.className = 'scrim';
  main.parentNode.insertBefore(app, main);
  app.appendChild(scrim);
  app.appendChild(sb);
  app.appendChild(main);

  // Mobile menu button at the start of the page header
  var head = main.querySelector('.page-head');
  if (head) {
    var mb = document.createElement('button');
    mb.className = 'btn btn-icon menu-btn';
    mb.setAttribute('aria-label', 'Open navigation');
    mb.setAttribute('aria-expanded', 'false');
    mb.innerHTML = '<lucide-icon name="menu"></lucide-icon>';
    head.insertBefore(mb, head.firstChild);
    mb.addEventListener('click', function () { b.classList.add('drawer-open'); mb.setAttribute('aria-expanded', 'true'); });
    scrim.addEventListener('click', function () { b.classList.remove('drawer-open'); mb.setAttribute('aria-expanded', 'false'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { b.classList.remove('drawer-open'); mb.setAttribute('aria-expanded', 'false'); } });
  }

  // Persistent sharing bar
  var sw = b.dataset.sharingWhen;
  if (sw) {
    var bar = document.createElement('div');
    bar.className = 'share-bar';
    bar.setAttribute('role', 'status');
    bar.setAttribute('aria-live', 'polite');
    bar.innerHTML = '<span class="pulse" aria-hidden="true"></span><lucide-icon name="radio"></lucide-icon>' +
      '<span><strong>Sharing with Ama</strong> · <strong>52 min left</strong> <span class="muted">· Galaxy A14 · Live + history</span></span>' +
      '<button class="btn btn-danger"><lucide-icon name="square" size="14"></lucide-icon>Stop sharing</button>';
    if (sw !== '*') { bar.setAttribute('data-when', sw); bar.setAttribute('data-display', 'flex'); }
    main.insertBefore(bar, main.firstChild);
  }
})();
