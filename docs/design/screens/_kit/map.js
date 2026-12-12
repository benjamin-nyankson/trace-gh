/* TraceGH design map: Ghana regions as SVG plus map controls, legend, scale and attribution.
   TG.map(el, { view: [lonMin, latMin, lonMax, latMax], cities: true, legend: [[swatchCss, label], ...] })
   returns { draw(points) }. points: [{ lon, lat, label, color, acc (px radius), stale, mine, trail: [[lon,lat],...], trailColor }]
   Needs ghana.js. Points are synthetic demo positions. */
(function () {
  var G = window.TG_GHANA;
  var NS = 'http://www.w3.org/2000/svg';
  var CITIES = [['Accra', -0.19, 5.6], ['Kumasi', -1.62, 6.69], ['Tamale', -0.84, 9.4], ['Takoradi', -1.76, 4.9], ['Cape Coast', -1.25, 5.1], ['Ho', 0.47, 6.6], ['Sunyani', -2.33, 7.34], ['Koforidua', -0.26, 6.09], ['Bolgatanga', -0.85, 10.79], ['Wa', -2.5, 10.06]];
  function el(tag, at) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); return e; }

  window.TG = window.TG || {};
  window.TG.map = function (host, o) {
    o = o || {};
    host.classList.add('map');
    var v = o.view || [-3.3, 4.7, 1.25, 11.2];
    var a = G.project(v[0], v[3]), z = G.project(v[2], v[1]);
    var vb = [a[0], a[1], z[0] - a[0], z[1] - a[1]];
    var svg = el('svg', { class: 'base', viewBox: vb.join(' '), preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': o.label || 'Map of Ghana' });
    var scale = 1; // svg units per screen px; recomputed from the rendered size
    function measure() { var w = host.clientWidth || 600, h = host.clientHeight || 400; scale = 1 / Math.min(w / vb[2], h / vb[3]); }
    var gR = el('g', {});
    G.regions.forEach(function (r) { var p = el('path', { d: r.d, class: 'rg' + ((o.focus || []).indexOf(r.iso) >= 0 ? ' focus' : '') }); var t = el('title', {}); t.textContent = r.name; p.appendChild(t); gR.appendChild(p); });
    svg.appendChild(gR);
    var gC = el('g', {});
    svg.appendChild(gC);
    var gP = el('g', {});
    svg.appendChild(gP);
    host.appendChild(svg);

    function cities(hide) {
      gC.replaceChildren();
      if (o.cities === false) return;
      CITIES.forEach(function (c) {
        if (c[1] < v[0] || c[1] > v[2] || c[2] < v[1] || c[2] > v[3]) return;
        var q = G.project(c[1], c[2]);
        var near = hide.some(function (h) { return Math.hypot(h[0] - q[0], h[1] - q[1]) < 40 * scale; });
        if (near) return;
        gC.appendChild(el('circle', { cx: q[0], cy: q[1], r: 2 * scale, class: 'city-dot' }));
        var t = el('text', { x: q[0] + 5 * scale, y: q[1] + 4 * scale, class: 'city', style: 'font-size:' + 11 * scale + 'px' });
        t.textContent = c[0];
        gC.appendChild(t);
      });
    }

    // Controls
    var ctl = document.createElement('div');
    ctl.className = 'map-ctl';
    ctl.innerHTML = '<div class="grp"><button aria-label="Zoom in"><lucide-icon name="plus"></lucide-icon></button><button aria-label="Zoom out"><lucide-icon name="minus"></lucide-icon></button></div>' +
      '<div class="grp"><button aria-label="Reset rotation"><lucide-icon name="compass"></lucide-icon></button><button aria-label="Reset view to Ghana"><lucide-icon name="house"></lucide-icon></button><button aria-label="Fullscreen map"><lucide-icon name="maximize"></lucide-icon></button></div>';
    host.appendChild(ctl);

    // Scale bar: km per px at view centre
    var kmPerUnit = 111.32 / G.k; // 1 svg unit = this many km (cos factor already in x)
    var sc = document.createElement('div');
    sc.className = 'map-scale';
    host.appendChild(sc);
    function paintScale() {
      var w = host.clientWidth, h = host.clientHeight;
      var pxPerUnit = Math.min(w / vb[2], h / vb[3]);
      var target = 90 / pxPerUnit * kmPerUnit;
      var nice = [5, 10, 20, 25, 50, 100, 200, 250, 500].reduce(function (p, c) { return Math.abs(c - target) < Math.abs(p - target) ? c : p; });
      sc.innerHTML = '<i style="width:' + Math.round(nice / kmPerUnit * pxPerUnit) + 'px"></i>' + nice + ' km';
    }
    paintScale();
    window.addEventListener('resize', paintScale);

    if (o.legend) {
      var lg = document.createElement('details');
      lg.className = 'map-legend';
      if (!window.matchMedia('(max-width: 767px)').matches) lg.open = true;
      lg.innerHTML = '<summary>Legend<lucide-icon name="chevron-down" size="14"></lucide-icon></summary>' + o.legend.map(function (l) { return '<div class="li"><span class="sw" style="' + l[0] + '"></span>' + l[1] + '</div>'; }).join('');
      host.appendChild(lg);
    }
    var at = document.createElement('div');
    at.className = 'map-attr';
    at.innerHTML = o.attribution || 'Boundaries © <a href="https://www.geoboundaries.org/">geoBoundaries</a> (CC BY-SA 2.0) · Locations: synthetic demo sessions';
    host.appendChild(at);

    var last = [], api;
    window.addEventListener('resize', function () { if (api) api.draw(last); });
    return api = {
      svg: svg,
      draw: function (points) {
        measure();
        last = points;
        gP.replaceChildren();
        var occupied = [];
        (points || []).forEach(function (p) {
          var q = G.project(p.lon, p.lat);
          occupied.push(q);
          var col = p.stale ? 'var(--muted)' : p.color || 'var(--accent-fg)';
          var tcol = p.stale ? col : p.trailColor || col;
          if (p.trail) {
            gP.appendChild(el('polyline', { points: p.trail.map(function (t) { return G.project(t[0], t[1]).join(','); }).join(' '), fill: 'none', stroke: tcol, 'stroke-width': 2 * scale, 'stroke-dasharray': p.stale ? 4 * scale + ' ' + 3 * scale : 'none', opacity: 0.8, 'stroke-linejoin': 'round' }));
            p.trail.forEach(function (t) { var tq = G.project(t[0], t[1]); gP.appendChild(el('circle', { cx: tq[0], cy: tq[1], r: 2.2 * scale, fill: tcol, opacity: 0.8 })); });
          }
          if (p.acc) gP.appendChild(el('circle', { cx: q[0], cy: q[1], r: p.acc * scale, fill: col, 'fill-opacity': 0.14, stroke: col, 'stroke-opacity': 0.6, 'stroke-width': 1 * scale, 'stroke-dasharray': p.stale ? 3 * scale + ' ' + 3 * scale : 'none' }));
          if (p.stale) {
            gP.appendChild(el('circle', { cx: q[0], cy: q[1], r: 6 * scale, fill: 'var(--inset)', stroke: col, 'stroke-width': 1.5 * scale, 'stroke-dasharray': 2 * scale + ' ' + 2 * scale }));
          } else {
            gP.appendChild(el('circle', { cx: q[0], cy: q[1], r: 7 * scale, fill: 'var(--surface)', stroke: col, 'stroke-width': 2 * scale }));
            gP.appendChild(el('circle', { cx: q[0], cy: q[1], r: 4 * scale, fill: col }));
          }
          if (p.label) {
            var t = el('text', { x: q[0] + 11 * scale, y: q[1] + 4 * scale, class: 'pt-label', style: 'font-size:' + 11.5 * scale + 'px;stroke-width:' + 3 * scale + 'px', fill: p.stale ? 'var(--muted)' : 'var(--text)' });
            if (p.left) { t.setAttribute('x', q[0] - 11 * scale); t.setAttribute('text-anchor', 'end'); }
            t.textContent = p.label;
            gP.appendChild(t);
          }
        });
        cities(occupied);
      },
    };
  };
})();
