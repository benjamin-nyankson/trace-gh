/* TraceGH design kit runtime (design-review prototype only).
   - Theme: ?theme=dark|light, else saved choice, else dark. Elements with [data-theme-toggle] switch it.
   - States: <body data-states="default,loading,..."> lists the screen's states. ?state=x or #x picks one.
     Elements with data-when="a b" are shown only in those states (class "on", "on-flex" or "on-grid").
   - ?clean hides the review toolbar (for screenshots).
   - Lucide icons: <lucide-icon name="search" size="16">, loaded from unpkg (ISC licence). */
(function () {
  var body = document.body;
  var qs = new URLSearchParams(location.search);
  var KEY = 'tgh-design-theme';

  function setTheme(t) {
    body.dataset.theme = t;
    try { localStorage.setItem(KEY, t); } catch (e) {}
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      var next = t === 'dark' ? 'light' : 'dark';
      b.setAttribute('aria-label', 'Switch to ' + next + ' theme');
      b.title = 'Switch to ' + next + ' theme';
      var ic = b.querySelector('lucide-icon');
      if (ic) ic.setAttribute('name', t === 'dark' ? 'sun' : 'moon');
    });
    var sel = document.getElementById('rv-theme');
    if (sel) sel.value = t;
  }
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  var theme = qs.get('theme') || saved || 'dark';

  var states = (body.dataset.states || 'default').split(',').map(function (s) { return s.trim(); });
  function setState(s) {
    if (states.indexOf(s) < 0) s = states[0];
    body.dataset.state = s;
    document.querySelectorAll('[data-when]').forEach(function (el) {
      var on = el.getAttribute('data-when').split(/\s+/).indexOf(s) >= 0;
      var mode = el.getAttribute('data-display') || '';
      el.classList.remove('on', 'on-flex', 'on-grid');
      if (on) el.classList.add(mode ? 'on-' + mode : 'on');
    });
    var sel = document.getElementById('rv-state');
    if (sel) sel.value = s;
    document.dispatchEvent(new CustomEvent('tg:state', { detail: s }));
  }

  if (qs.has('clean')) body.classList.add('clean');

  // Review toolbar
  var bar = document.createElement('div');
  bar.className = 'review-bar';
  bar.setAttribute('aria-label', 'Design review controls');
  var html = '<strong>Review</strong><label>Theme <select id="rv-theme"><option value="dark">Dark</option><option value="light">Light</option></select></label>';
  if (states.length > 1) {
    html += '<label>State <select id="rv-state">' + states.map(function (s) { return '<option value="' + s + '">' + s + '</option>'; }).join('') + '</select></label>';
  }
  bar.innerHTML = html;
  body.appendChild(bar);
  document.getElementById('rv-theme').addEventListener('change', function (e) { setTheme(e.target.value); });
  var rs = document.getElementById('rv-state');
  if (rs) rs.addEventListener('change', function (e) { history.replaceState(null, '', '#' + e.target.value); setState(e.target.value); });

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-theme-toggle]');
    if (t) setTheme(body.dataset.theme === 'dark' ? 'light' : 'dark');
    var go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); history.replaceState(null, '', '#' + go.dataset.go); setState(go.dataset.go); }
    var pw = e.target.closest('[data-pw-toggle]');
    if (pw) {
      var inp = document.getElementById(pw.dataset.pwToggle);
      var show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      pw.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      pw.setAttribute('aria-pressed', String(show));
      pw.querySelector('lucide-icon').setAttribute('name', show ? 'eye-off' : 'eye');
    }
  });
  window.addEventListener('hashchange', function () { setState(location.hash.slice(1)); });

  setTheme(theme);
  setState(qs.get('state') || location.hash.slice(1) || states[0]);

  // Lucide icon element
  var pas = function (n) { return n.split('-').map(function (s) { return s.charAt(0).toUpperCase() + s.slice(1); }).join(''); };
  var NS = 'http://www.w3.org/2000/svg';
  class LucideIcon extends HTMLElement {
    static get observedAttributes() { return ['name', 'size']; }
    connectedCallback() { this.r(); }
    attributeChangedCallback() { if (this.isConnected) this.r(); }
    r() {
      var L = window.lucide, self = this;
      if (!L || !L.icons) { clearTimeout(this._t); this._t = setTimeout(function () { self.r(); }, 120); return; }
      var node = L.icons[pas(this.getAttribute('name') || '')];
      var root = this.shadowRoot || this.attachShadow({ mode: 'open' });
      if (!node) { root.replaceChildren(); return; }
      if (node[0] === 'svg') node = node[2];
      var s = this.getAttribute('size') || 16, svg = document.createElementNS(NS, 'svg');
      var at = { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': this.getAttribute('stroke') || 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
      Object.keys(at).forEach(function (k) { svg.setAttribute(k, at[k]); });
      node.forEach(function (c) { var e = document.createElementNS(NS, c[0]); Object.keys(c[1] || {}).forEach(function (k) { e.setAttribute(k, c[1][k]); }); svg.appendChild(e); });
      svg.style.display = 'block';
      root.replaceChildren(svg);
    }
  }
  if (!customElements.get('lucide-icon')) customElements.define('lucide-icon', LucideIcon);
  var sc = document.createElement('script');
  sc.src = 'https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js';
  document.head.appendChild(sc);
})();
