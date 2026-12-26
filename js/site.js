/* ==========================================================================
   mpielvitori.github.io — site behaviour (vanilla JS, no dependencies)
   - Drives the 3D glyph scene (scene.js): one shape per section, set by scroll
   - Decode title, typed phrases, reveal on scroll, counters, nav, contact form
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var win = window;
  var isCoarse = win.matchMedia ? win.matchMedia('(pointer: coarse)').matches : false;
  var isSmall = function () { return win.innerWidth < 720; };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  /* ------------------------------------------------------------------ prefs */
  // On by default: the FX toggle is the only control (the OS reduced-motion setting is ignored on purpose).
  var fxEnabled = true;
  try { fxEnabled = win.localStorage.getItem('fx') !== 'off'; } catch (e) { /* storage unavailable */ }
  function animated() { return fxEnabled; }

  /* --------------------------------------------------------------- state */
  var scrollY = win.pageYOffset || 0;
  var mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  var heroProgress = 0; // 0 at top → 1 once the hero is scrolled away

  /* ========================================================================
     SCENE — 3D glyphs (scene.js), one shape per section
     ======================================================================== */
  var sceneCanvas = doc.getElementById('scene');
  var glyphs = sceneCanvas ? win.GlyphScene : null;
  // sections where the next shape takes over: sphere, floor and walls, ">_"
  var shapeStarts = ['skills', 'experience', 'contact'].map(function (id) { return doc.getElementById(id); });

  var contactLinks = doc.querySelector('#contact .contact-links ul');
  var footer = doc.querySelector('.footer');
  var twoColumns = win.matchMedia ? win.matchMedia('(min-width: 961px)') : { matches: false };

  function scrollLeftToEnd() {
    return Math.max(0, doc.documentElement.scrollHeight - win.innerHeight - scrollY);
  }

  // where the ">_" goes: under the contact links, beside the form; centred when there is one column
  function signSpot() {
    var w = win.innerWidth, h = win.innerHeight;
    if (twoColumns.matches && contactLinks && footer) {
      var box = contactLinks.getBoundingClientRect();
      var room = footer.getBoundingClientRect().top - box.bottom;
      return {
        x: box.left + box.width / 2 - w / 2,
        // the spot it will have at the end of the page, so it assembles in place instead of scrolling in
        y: box.bottom - scrollLeftToEnd() + room / 2 - h / 2,
        unit: Math.min(box.width * 0.42, room * 0.45)
      };
    }
    return { x: 0, y: h * 0.07, unit: Math.min(w * 0.38, h * 0.24) };
  }

  function buildScene() {
    if (glyphs) { glyphs.build(sceneCanvas, isSmall(), isCoarse ? 120 : 0); }
  }

  // shape to draw (0 rain … 4 ">_") and opacity of the whole backdrop
  function backdrop() {
    // still frame: the rain stays put and dims past the hero
    if (!animated()) { return { opacity: 1 - 0.65 * heroProgress, shape: 0 }; }
    var h = win.innerHeight;
    var shape = clamp((scrollY / h - 0.1) / 0.75, 0, 1); // rain → tunnel over the hero
    var left = scrollLeftToEnd();
    shapeStarts.forEach(function (section, i) {
      if (!section) { return; }
      var t = (h * 0.9 - section.getBoundingClientRect().top) / (h * 0.65);
      if (i === shapeStarts.length - 1) {
        // two columns: the ">_" lives at the end of the page, so it assembles over the last stretch of scroll.
        // One column: it sits in the middle; on tall screens the end of the page completes it.
        t = twoColumns.matches ? 1 - left / (h * 0.7) : Math.max(t, 1 - left / (h * 0.4));
      }
      shape += clamp(t, 0, 1);
    });
    return { opacity: 1, shape: shape };
  }

  function drawScene(dt) {
    if (!glyphs) { return; }
    var b = backdrop();
    sceneCanvas.style.opacity = b.opacity.toFixed(3);
    glyphs.draw(dt, { scroll: scrollY, shape: b.shape, mx: mouse.x, my: mouse.y, sign: signSpot() });
  }

  /* ========================================================================
     LOOP
     ======================================================================== */
  var rafId = 0, lastT = 0;

  function frame(t) {
    rafId = 0;
    if (!animated() || doc.hidden) { return; }
    var dt = Math.min((t - lastT) / 1000 || 0.016, 0.1);
    lastT = t;

    // ease mouse
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 4);
    mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 4);

    drawScene(dt);
    rafId = win.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId || !animated() || doc.hidden) { return; }
    lastT = win.performance.now();
    rafId = win.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
  }

  function renderStatic() {
    mouse.x = mouse.y = mouse.tx = mouse.ty = 0;
    drawScene(0);
  }

  function setupFx() {
    buildScene();
    if (animated()) { drawScene(0); startLoop(); } else { renderStatic(); }
  }

  /* ------------------------------------------------------------- scroll */
  var scrollTick = false;
  function onScroll() {
    scrollY = win.pageYOffset || 0;
    heroProgress = clamp(scrollY / (win.innerHeight * 0.75), 0, 1);
    if (!scrollTick) {
      scrollTick = true;
      win.requestAnimationFrame(function () {
        scrollTick = false;
        var nav = doc.getElementById('nav');
        if (nav) { nav.classList.toggle('scrolled', scrollY > 24); }
        if (!animated()) { drawScene(0); }
      });
    }
  }

  win.addEventListener('scroll', onScroll, { passive: true });

  if (!isCoarse) {
    win.addEventListener('pointermove', function (e) {
      mouse.tx = (e.clientX / win.innerWidth - 0.5) * 2;
      mouse.ty = (e.clientY / win.innerHeight - 0.5) * 2;
    }, { passive: true });
    doc.addEventListener('mouseleave', function () { mouse.tx = 0; mouse.ty = 0; });
  }

  var resizeT = 0;
  var lastW = win.innerWidth;
  win.addEventListener('resize', function () {
    win.clearTimeout(resizeT);
    resizeT = win.setTimeout(function () {
      // ignore height-only changes (mobile URL bar) to avoid rebuilding while scrolling
      if (Math.abs(win.innerWidth - lastW) < 2 && isCoarse) { return; }
      lastW = win.innerWidth;
      onScroll();
      setupFx();
    }, 180);
  });

  doc.addEventListener('visibilitychange', function () {
    if (doc.hidden) { stopLoop(); } else { startLoop(); }
  });

  /* ---------------------------------------------------------- FX toggle */
  var fxBtn = doc.getElementById('fx-toggle');
  var fxLabel = doc.getElementById('fx-state');
  function refreshFxState() {
    var on = animated();
    doc.documentElement.classList.toggle('fx-off', !on);
    if (fxBtn) { fxBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    if (fxLabel) { fxLabel.textContent = on ? 'on' : 'off'; }
    if (on) { startLoop(); } else { stopLoop(); renderStatic(); }
  }
  if (fxBtn) {
    fxBtn.addEventListener('click', function () {
      fxEnabled = !fxEnabled;
      try { win.localStorage.setItem('fx', fxEnabled ? 'on' : 'off'); } catch (e) { /* ignore */ }
      refreshFxState();
      typeController.refresh();
    });
  }

  /* ========================================================================
     TEXT EFFECTS
     ======================================================================== */
  var SCRAMBLE = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿ01{}<>/=+*#$%';

  function decode(el, finalText, duration) {
    var start = win.performance.now();
    var len = finalText.length;
    function tick(now) {
      var p = clamp((now - start) / duration, 0, 1);
      var reveal = Math.floor(p * len);
      var out = '';
      for (var i = 0; i < len; i++) {
        var ch = finalText.charAt(i);
        if (ch === ' ' || i < reveal) { out += ch; } else { out += pick(SCRAMBLE.split('')); }
      }
      el.textContent = out;
      if (p < 1) { win.requestAnimationFrame(tick); } else { el.textContent = finalText; }
    }
    win.requestAnimationFrame(tick);
  }

  var typeController = (function () {
    var el = doc.getElementById('typed');
    var phrases = el ? el.getAttribute('data-phrases').split('|') : [];
    var staticText = el ? el.textContent : '';
    var timer = 0, idx = 0, pos = 0, deleting = false, running = false;

    function loop() {
      if (!running) { return; }
      var full = phrases[idx];
      if (!deleting) {
        pos++;
        el.textContent = full.slice(0, pos);
        if (pos === full.length) { deleting = true; timer = win.setTimeout(loop, 1500); return; }
        timer = win.setTimeout(loop, rand(45, 90));
      } else {
        pos--;
        el.textContent = full.slice(0, pos);
        if (pos === 0) { deleting = false; idx = (idx + 1) % phrases.length; timer = win.setTimeout(loop, 350); return; }
        timer = win.setTimeout(loop, 28);
      }
    }
    function start() {
      if (!el || running) { return; }
      running = true; idx = 0; pos = 0; deleting = false; el.textContent = '';
      timer = win.setTimeout(loop, 900);
    }
    function stop() {
      running = false; win.clearTimeout(timer);
      if (el) { el.textContent = staticText; }
    }
    return {
      refresh: function () { if (animated()) { start(); } else { stop(); } },
      start: start, stop: stop
    };
  })();

  /* ============================================================ reveal */
  function setupReveal() {
    var items = [].slice.call(doc.querySelectorAll('.reveal'));
    [].forEach.call(doc.querySelectorAll('[data-stagger]'), function (group) {
      [].forEach.call(group.querySelectorAll(':scope > .reveal'), function (el, i) {
        el.style.setProperty('--d', (i * 70) + 'ms');
      });
    });
    if (!('IntersectionObserver' in win) || !animated()) {
      items.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    items.forEach(function (el) { io.observe(el); });
  }

  /* =========================================================== counters */
  function setupCounters() {
    var els = [].slice.call(doc.querySelectorAll('[data-count]'));
    if (!els.length || !('IntersectionObserver' in win) || !animated()) { return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) { return; }
        io.unobserve(en.target);
        if (!animated()) { return; }
        var el = en.target, to = parseInt(el.getAttribute('data-count'), 10) || 0;
        var suffix = el.getAttribute('data-suffix') || '';
        var t0 = win.performance.now(), dur = 1300;
        (function tick(now) {
          var p = clamp((now - t0) / dur, 0, 1);
          var eased = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(to * eased) + (p < 1 ? '' : suffix);
          if (p < 1) { win.requestAnimationFrame(tick); }
        })(t0);
      });
    }, { threshold: 0.6 });
    els.forEach(function (el) { io.observe(el); });
  }

  /* =============================================================== nav */
  function setupNav() {
    var toggle = doc.getElementById('nav-toggle');
    var menu = doc.getElementById('nav-menu');
    var nav = doc.getElementById('nav');

    function setOpen(open) {
      if (!toggle || !menu) { return; }
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      menu.classList.toggle('open', open);
      if (nav) { nav.classList.toggle('menu-open', open); }
    }
    if (toggle) {
      toggle.addEventListener('click', function () { setOpen(toggle.getAttribute('aria-expanded') !== 'true'); });
    }
    [].forEach.call(doc.querySelectorAll('.nav-menu a'), function (a) {
      a.addEventListener('click', function () { setOpen(false); });
    });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setOpen(false); } });

    // active section highlight
    var links = {};
    [].forEach.call(doc.querySelectorAll('.nav-menu li a'), function (a) { links[a.getAttribute('href').slice(1)] = a; });
    if ('IntersectionObserver' in win) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            Object.keys(links).forEach(function (k) { links[k].classList.remove('active'); });
            if (links[en.target.id]) { links[en.target.id].classList.add('active'); }
          }
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      // the hero is observed too, so no link stays highlighted at the top
      ['home'].concat(Object.keys(links)).forEach(function (id) { var s = doc.getElementById(id); if (s) { io.observe(s); } });
    }
  }

  /* ========================================================================
     SKILLS GRAPH — built from the .skill cards (they stay as the list view)
     ======================================================================== */
  function setupSkillGraph() {
    var section = doc.getElementById('skills');
    var grid = doc.getElementById('skill-grid');
    if (!section || !grid || !doc.createElementNS) { return; }

    var NS = 'http://www.w3.org/2000/svg';
    function svgEl(name, attrs, parent) {
      var n = doc.createElementNS(NS, name);
      for (var k in attrs) { if (Object.prototype.hasOwnProperty.call(attrs, k)) { n.setAttribute(k, attrs[k]); } }
      if (parent) { parent.appendChild(n); }
      return n;
    }
    function htmlEl(tag, cls, text) {
      var n = doc.createElement(tag);
      if (cls) { n.className = cls; }
      if (text) { n.textContent = text; }
      return n;
    }

    // ---- data from the cards
    var cards = [].slice.call(grid.querySelectorAll('.skill'));
    var data = cards.map(function (card) {
      var h = card.querySelector('h3').cloneNode(true);
      var small = h.querySelector('small'); if (small) { h.removeChild(small); }
      var node = h.querySelector('.node'); if (node) { h.removeChild(node); }
      var title = h.textContent.trim();
      var SHORT = { 'Languages & frameworks': 'Languages', 'Architecture & APIs': 'Architecture' };
      return {
        title: title,
        short: SHORT[title] || title,
        slug: title.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        hot: card.classList.contains('skill-hot'),
        items: [].map.call(card.querySelectorAll('.chips li'), function (li) { return li.textContent.trim(); })
      };
    });
    var N = data.length;
    if (!N) { return; }

    // positions around the ellipse: big groups top/bottom, small ones on the sides
    var ORDER = [0, 3, 6, 7, 4, 5, 1, 8, 2]; // data index per slot (slot 0 = top)
    var order = N === ORDER.length ? ORDER : data.map(function (_, i) { return i; });

    var W = 1240, H = 800, cx = W / 2, cy = H / 2, rx = 440, ry = 265;

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H, 'class': 'g-svg', role: 'group',
      'aria-label': 'Skills graph. Select a group to see its skills.'
    });
    svgEl('ellipse', { cx: cx, cy: cy, rx: rx, ry: ry, 'class': 'g-guide' }, svg);
    var spokesLayer = svgEl('g', {}, svg);
    var groupsLayer = svgEl('g', {}, svg);

    var groups = [];
    order.forEach(function (di, slot) {
      var d = data[di];
      var theta = -Math.PI / 2 + slot * 2 * Math.PI / N;
      var hx = cx + rx * Math.cos(theta), hy = cy + ry * Math.sin(theta);
      var n = d.items.length;
      var R = Math.max(46 + n * 4.6, d.short.length * 4.2 + 18); // orbit clears the title
      var phi = Math.atan2(hy - cy, hx - cx);

      var spoke = svgEl('line', { x1: cx, y1: cy, x2: hx, y2: hy, 'class': 'g-spoke' + (d.hot ? ' hot' : '') }, spokesLayer);
      svgEl('circle', { r: 3, 'class': 'g-pulse' }, spokesLayer)
        .appendChild(svgEl('animateMotion', {
          dur: (3.2 + (slot % 4) * 0.7).toFixed(1) + 's', repeatCount: 'indefinite',
          begin: (slot * 0.6).toFixed(1) + 's', path: 'M' + hx.toFixed(1) + ' ' + hy.toFixed(1) + ' L' + cx + ' ' + cy
        }));

      var g = svgEl('g', { 'class': 'g-group' + (d.hot ? ' hot' : ''), 'data-i': di }, groupsLayer);
      svgEl('circle', { cx: hx, cy: hy, r: R + 20, 'class': 'g-hit' }, g);
      svgEl('circle', { cx: hx, cy: hy, r: R, 'class': 'g-orbit' }, g);

      var ring = svgEl('g', { 'class': 'g-ring' + (slot % 2 ? ' rev' : '') }, g);
      ring.style.transformOrigin = hx.toFixed(1) + 'px ' + hy.toFixed(1) + 'px';
      ring.style.setProperty('--dur', (70 + slot * 9) + 's');
      var nodes = d.items.map(function (label, i) {
        var ang = phi + (i - (n - 1) / 2) * (2 * Math.PI / n);
        var c = svgEl('circle', {
          cx: (hx + R * Math.cos(ang)).toFixed(1), cy: (hy + R * Math.sin(ang)).toFixed(1), r: 4.5, 'class': 'g-node'
        }, ring);
        svgEl('title', {}, c).textContent = label;
        return c;
      });

      var hub = svgEl('g', {
        'class': 'g-hub', role: 'button', tabindex: '0', 'aria-pressed': 'false',
        'aria-label': d.title + ', ' + n + ' skills: ' + d.items.join(', ')
      }, g);
      svgEl('circle', { cx: hx, cy: hy, r: 17, 'class': 'g-hub-c' }, hub);
      svgEl('circle', { cx: hx, cy: hy, r: 6, 'class': 'g-hub-d' }, hub);
      svgEl('text', {
        x: hx.toFixed(1), y: (hy + 36).toFixed(1), 'text-anchor': 'middle',
        'dominant-baseline': 'central', 'class': 'g-title'
      }, hub).textContent = d.short;

      groups[di] = { el: g, hub: hub, spoke: spoke, nodes: nodes };
    });

    // ---- wrapper, toolbar, panel
    var wrap = htmlEl('div', 'skill-view reveal');
    wrap.id = 'skill-view';
    var bar = htmlEl('div', 'view-bar');
    bar.appendChild(htmlEl('p', 'view-hint mono', '// hover a node group to preview · click to pin'));
    var toggle = htmlEl('div', 'view-toggle');
    toggle.setAttribute('role', 'group');
    toggle.setAttribute('aria-label', 'Skills view');
    var btnGraph = htmlEl('button', '', 'Graph');
    var btnList = htmlEl('button', '', 'List');
    btnGraph.type = btnList.type = 'button';
    toggle.appendChild(btnGraph); toggle.appendChild(btnList);
    bar.appendChild(toggle);

    var stage = htmlEl('div', 'skill-graph');
    var panel = htmlEl('div', 'graph-panel');
    panel.setAttribute('aria-live', 'polite');
    stage.appendChild(svg); stage.appendChild(panel);
    wrap.appendChild(bar); wrap.appendChild(stage);
    grid.parentNode.insertBefore(wrap, grid);

    // ---- state
    var pinned = 0, hover = null, panelFor = -2, hideT = 0, hl = null;
    function current() { return hover !== null ? hover : pinned; }

    function setHighlight(di, i) {
      if (hl) { hl.classList.remove('hl'); hl = null; }
      if (di !== null && groups[di] && groups[di].nodes[i]) { hl = groups[di].nodes[i]; hl.classList.add('hl'); }
    }

    function buildPanel(a) {
      panel.textContent = '';
      setHighlight(null);
      if (a === null) {
        panel.classList.remove('hot');
        panel.appendChild(htmlEl('p', 'panel-path mono', '~/skills'));
        panel.appendChild(htmlEl('p', 'panel-empty', 'Select a group to list its skills.'));
        return;
      }
      var d = data[a];
      panel.classList.toggle('hot', !!d.hot);
      var path = htmlEl('p', 'panel-path mono', '~/skills/');
      path.appendChild(htmlEl('b', '', d.slug));
      path.appendChild(doc.createTextNode(' · ' + d.items.length));
      panel.appendChild(path);
      var ul = htmlEl('ul', 'chips');
      d.items.forEach(function (label, i) {
        var li = htmlEl('li', '', label);
        li.addEventListener('mouseenter', function () { setHighlight(a, i); });
        li.addEventListener('mouseleave', function () { setHighlight(null); });
        ul.appendChild(li);
      });
      panel.appendChild(ul);
    }

    function render() {
      var a = current();
      groups.forEach(function (gr, di) {
        var on = di === a;
        gr.el.classList.toggle('is-active', on);
        gr.el.classList.toggle('pinned', di === pinned);
        gr.spoke.classList.toggle('is-active', on);
        gr.hub.setAttribute('aria-pressed', di === pinned ? 'true' : 'false');
      });
      if (a !== panelFor) { panelFor = a; buildPanel(a); }
    }

    function scheduleLeave() {
      win.clearTimeout(hideT);
      hideT = win.setTimeout(function () { hover = null; render(); }, 240);
    }
    function cancelLeave() { win.clearTimeout(hideT); }

    groups.forEach(function (gr, di) {
      gr.el.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch') { return; }
        cancelLeave(); hover = di; render();
      });
      gr.el.addEventListener('pointerleave', function (e) {
        if (e.pointerType === 'touch') { return; }
        scheduleLeave();
      });
      gr.el.addEventListener('click', function () {
        pinned = pinned === di ? null : di;
        if (pinned !== null) { hover = null; }
        render();
      });
      gr.hub.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pinned = pinned === di ? null : di; hover = null; render();
        }
      });
      gr.hub.addEventListener('focus', function () { cancelLeave(); hover = di; render(); });
      gr.hub.addEventListener('blur', function () { scheduleLeave(); });
    });
    panel.addEventListener('pointerenter', cancelLeave);
    panel.addEventListener('pointerleave', scheduleLeave);

    // ---- graph / list view
    var view = 'graph';
    var mq = win.matchMedia ? win.matchMedia('(min-width: 900px)') : { matches: false };
    function applyView() {
      var on = mq.matches && view === 'graph';
      section.classList.toggle('view-graph', on);
      grid.setAttribute('aria-hidden', on ? 'true' : 'false');
      btnGraph.setAttribute('aria-pressed', view === 'graph' ? 'true' : 'false');
      btnList.setAttribute('aria-pressed', view === 'list' ? 'true' : 'false');
    }
    btnGraph.addEventListener('click', function () { view = 'graph'; applyView(); });
    btnList.addEventListener('click', function () { view = 'list'; applyView(); });
    if (mq.addEventListener) { mq.addEventListener('change', applyView); }

    render();
    applyView();
  }

  /* ============================================================= form */
  function setupForm() {
    var form = doc.getElementById('contact-form');
    if (!form) { return; }
    var status = doc.getElementById('form-status');
    var btn = doc.getElementById('form-submit');
    var ACTION = 'https://docs.google.com/forms/d/1mrwqJNt4cucQeBN9QHfUnbIM4RbR6cMJ7w5bUkksVac/formResponse';

    function setStatus(msg, cls, html) {
      status.className = 'form-status mono' + (cls ? ' ' + cls : '');
      if (html) { status.innerHTML = msg; } else { status.textContent = msg; }
    }

    // clear the error mark as soon as a field becomes valid
    form.addEventListener('input', function (e) {
      var f = e.target;
      if (f.getAttribute('aria-invalid') === 'true' && f.checkValidity() && f.value.trim() !== '') {
        f.setAttribute('aria-invalid', 'false');
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fields = form.querySelectorAll('input, textarea');
      var valid = true;
      [].forEach.call(fields, function (f) {
        var ok = f.checkValidity() && f.value.trim() !== '';
        f.setAttribute('aria-invalid', ok ? 'false' : 'true');
        if (!ok) { valid = false; }
      });
      if (!valid) { setStatus('Please complete all fields with a valid email.', 'err'); return; }

      btn.disabled = true; btn.textContent = 'Sending…';
      setStatus('', '');
      var body = new URLSearchParams(new FormData(form)).toString();
      win.fetch(ACTION, {
        method: 'POST', mode: 'no-cors',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body
      }).then(function () {
        form.reset();
        setStatus('Thanks! I will get back to you shortly.', 'ok');
      }).catch(function () {
        setStatus('Could not send. Email me at <a href="mailto:martinpielvitori@gmail.com">martinpielvitori@gmail.com</a>.', 'err', true);
      }).then(function () {
        btn.disabled = false; btn.textContent = 'Send message';
      });
    });
  }

  /* =============================================================== boot */
  function boot() {
    var yr = doc.getElementById('year');
    if (yr) { yr.textContent = new Date().getFullYear(); }

    onScroll();
    setupFx();
    refreshFxState();
    setupSkillGraph();
    setupReveal();
    setupCounters();
    setupNav();
    setupForm();
    // redraw the glyph atlas once the web fonts are in
    if (glyphs && doc.fonts) { doc.fonts.ready.then(function () { glyphs.buildAtlas(); if (!animated()) { drawScene(0); } }); }

    var title = doc.querySelector('[data-decode]');
    if (title && animated()) { decode(title, title.getAttribute('data-decode'), 1100); }
    typeController.refresh();
  }

  if (doc.readyState === 'loading') { doc.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})();
