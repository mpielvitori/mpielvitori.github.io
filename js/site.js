/* ==========================================================================
   mpielvitori.github.io — site behaviour (vanilla JS, no dependencies)
   - Layered matrix rain (3 depth layers, mouse + scroll parallax)
   - Node network backdrop that takes over as you scroll past the hero
   - Decode title, typed phrases, reveal on scroll, counters, nav, contact form
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var win = window;
  var reduceMotionMQ = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var isCoarse = win.matchMedia ? win.matchMedia('(pointer: coarse)').matches : false;
  var isSmall = function () { return win.innerWidth < 720; };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  /* ------------------------------------------------------------------ prefs */
  var fxEnabled = true;
  try { fxEnabled = win.localStorage.getItem('fx') !== 'off'; } catch (e) { /* storage unavailable */ }
  function animated() { return fxEnabled && !reduceMotionMQ.matches; }

  /* --------------------------------------------------------------- state */
  var scrollY = win.pageYOffset || 0;
  var mouse = { x: 0, y: 0, tx: 0, ty: 0, inside: false, px: -9999, py: -9999 };
  var heroProgress = 0; // 0 at top → 1 once the hero is scrolled away

  /* ========================================================================
     RAIN — three stacked canvases, each its own depth
     ======================================================================== */
  var KATA = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789<>{}[]/=+*;:'.split('');
  var WORDS = ['MCP', 'AGENT', 'CLAUDE', 'ASYNC', 'KUBECTL', 'GITOPS', 'HOOKS', 'SKILLS', 'TYPESCRIPT', 'PYTHON', 'NODE', 'DOCKER', 'TERRAFORM', 'FLUXCD', 'SUBAGENT'];

  var layerDefs = [
    { id: 'rain-far',  size: 12, speed: 8,  fade: 0.07, color: [0, 170, 100],  head: [90, 220, 160],  base: 0.40, mx: 7,  sy: 0.04, words: 0 },
    { id: 'rain-mid',  size: 17, speed: 13, fade: 0.08, color: [0, 225, 135],  head: [160, 255, 205], base: 0.65, mx: 16, sy: 0.12, words: 0 },
    { id: 'rain-near', size: 26, speed: 18, fade: 0.09, color: [0, 255, 156],  head: [225, 255, 240], base: 0.95, mx: 30, sy: 0.24, words: 0.10 }
  ];
  var EXTRA_TOP = 60, EXTRA_SIDE = 60, EXTRA_BOTTOM = 280;
  var layers = [];
  var dpr = 1;

  function buildLayers() {
    dpr = Math.min(win.devicePixelRatio || 1, isSmall() ? 1 : 1.5);
    var cssW = win.innerWidth + EXTRA_SIDE * 2;
    var cssH = win.innerHeight + EXTRA_TOP + EXTRA_BOTTOM;

    layers = layerDefs.map(function (def) {
      var canvas = doc.getElementById(def.id);
      if (!canvas) { return null; }
      var sizeScale = isSmall() ? 0.8 : 1;
      var size = Math.round(def.size * sizeScale);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = size + 'px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      var cols = Math.ceil(cssW / size);
      var drops = [];
      for (var i = 0; i < cols; i++) {
        drops.push({ y: -rand(0, cssH / size), word: null, wi: 0 });
      }
      return {
        def: def, canvas: canvas, ctx: ctx, size: size, cols: cols, drops: drops,
        w: cssW, h: cssH, acc: 0, ox: 0, oy: 0
      };
    }).filter(Boolean);
  }

  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  function stepLayer(L) {
    var ctx = L.ctx, size = L.size, def = L.def;
    // fade existing glyphs (works on a transparent canvas)
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,' + def.fade + ')';
    ctx.fillRect(0, 0, L.w, L.h);
    ctx.globalCompositeOperation = 'source-over';

    for (var i = 0; i < L.cols; i++) {
      var d = L.drops[i];
      var x = i * size + size / 2;
      var y = d.y * size;
      if (y > -size) {
        var ch, isWord = false;
        if (d.word) {
          ch = d.word.charAt(d.wi++);
          isWord = true;
          if (d.wi >= d.word.length) { d.word = null; }
        } else {
          ch = pick(KATA);
        }
        // previous head turns into a normal glyph, new head glows
        ctx.fillStyle = isWord ? rgba([93, 228, 255], 0.95) : rgba(def.head, 0.95);
        ctx.fillText(ch, x, y);
        ctx.fillStyle = isWord ? rgba([93, 228, 255], 0.5) : rgba(def.color, 0.55);
        ctx.fillText(ch, x, y - size * 0.02);
      }
      d.y += 1;
      if (y > L.h && Math.random() > 0.975) {
        d.y = -rand(2, 22);
        if (def.words && Math.random() < def.words) { d.word = pick(WORDS); d.wi = 0; }
      }
    }
  }

  function prerunRain(steps) {
    layers.forEach(function (L) {
      for (var s = 0; s < steps; s++) { stepLayer(L); }
    });
  }

  function updateRainTransforms() {
    var rainOpacity = clamp(1 - heroProgress * 1.15, 0, 1);
    for (var i = 0; i < layers.length; i++) {
      var L = layers[i];
      var tx = animated() ? -EXTRA_SIDE + (mouse.x * L.def.mx) : -EXTRA_SIDE;
      var ty = -EXTRA_TOP + (animated() ? mouse.y * L.def.mx * 0.6 : 0) - scrollY * L.def.sy;
      L.canvas.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0)';
      L.canvas.style.opacity = (rainOpacity * L.def.base).toFixed(3);
      L.canvas.style.visibility = rainOpacity <= 0.01 ? 'hidden' : 'visible';
    }
  }

  /* ========================================================================
     NETWORK — drifting nodes, links and data pulses
     ======================================================================== */
  var net = { canvas: null, ctx: null, w: 0, h: 0, nodes: [], pulses: [], nextPulse: 0, linkDist: 150 };

  function buildNet() {
    net.canvas = doc.getElementById('net');
    if (!net.canvas) { return; }
    var cssW = win.innerWidth, cssH = win.innerHeight;
    var ratio = Math.min(win.devicePixelRatio || 1, isSmall() ? 1 : 1.5);
    net.canvas.width = Math.round(cssW * ratio);
    net.canvas.height = Math.round(cssH * ratio);
    net.ctx = net.canvas.getContext('2d');
    net.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    net.w = cssW; net.h = cssH;
    net.linkDist = clamp(cssW / 7, 105, 165);
    var count = clamp(Math.round(cssW * cssH / 20000), 22, isSmall() ? 36 : 72);
    net.nodes = [];
    for (var i = 0; i < count; i++) {
      var z = rand(0.25, 1);
      net.nodes.push({
        x: rand(0, cssW), y: rand(-100, cssH + 100),
        vx: rand(-0.12, 0.12) * z, vy: rand(-0.1, 0.1) * z,
        z: z, r: 1.2 + z * 1.8, hue: Math.random() < 0.22 ? 1 : 0
      });
    }
    net.pulses = [];
  }

  function netPos(n, out) {
    var H = net.h + 200;
    var px = n.x + (animated() ? mouse.x * n.z * 26 : 0);
    var py = n.y - scrollY * n.z * 0.18 + (animated() ? mouse.y * n.z * 16 : 0);
    py = ((py + 100) % H + H) % H - 100;
    out.x = px; out.y = py;
  }

  var tmpA = { x: 0, y: 0 }, tmpB = { x: 0, y: 0 };
  var posCache = [];

  function drawNet(dt, moving) {
    var ctx = net.ctx;
    if (!ctx) { return; }
    var progress = clamp((heroProgress - 0.12) / 0.55, 0, 1);
    net.canvas.style.opacity = progress.toFixed(3);
    if (progress <= 0.01) { return; }

    ctx.clearRect(0, 0, net.w, net.h);
    var nodes = net.nodes, n = nodes.length, D = net.linkDist, D2 = D * D;

    // advance + wrap positions
    if (moving) {
      for (var i = 0; i < n; i++) {
        var nd = nodes[i];
        nd.x += nd.vx * dt * 60; nd.y += nd.vy * dt * 60;
        if (nd.x < -40) { nd.x = net.w + 40; } else if (nd.x > net.w + 40) { nd.x = -40; }
      }
    }
    for (var k = 0; k < n; k++) {
      netPos(nodes[k], tmpA);
      var c = posCache[k] || (posCache[k] = { x: 0, y: 0 });
      c.x = tmpA.x; c.y = tmpA.y;
    }

    // links
    ctx.lineWidth = 1;
    for (var a = 0; a < n; a++) {
      var pa = posCache[a];
      for (var b = a + 1; b < n; b++) {
        var pb = posCache[b];
        var dx = pa.x - pb.x, dy = pa.y - pb.y;
        var d2 = dx * dx + dy * dy;
        if (d2 < D2) {
          var alpha = (1 - Math.sqrt(d2) / D) * 0.32 * Math.min(nodes[a].z, nodes[b].z + 0.2);
          ctx.strokeStyle = 'rgba(0,255,156,' + alpha.toFixed(3) + ')';
          ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
        }
      }
    }

    // cursor links
    if (moving && mouse.inside) {
      for (var m = 0; m < n; m++) {
        var pm = posCache[m];
        var mx = pm.x - mouse.px, my = pm.y - mouse.py;
        var md2 = mx * mx + my * my;
        if (md2 < D2 * 1.6) {
          var ma = (1 - Math.sqrt(md2) / (D * 1.26)) * 0.5;
          ctx.strokeStyle = 'rgba(93,228,255,' + ma.toFixed(3) + ')';
          ctx.beginPath(); ctx.moveTo(pm.x, pm.y); ctx.lineTo(mouse.px, mouse.py); ctx.stroke();
        }
      }
    }

    // pulses travelling along links
    if (moving) {
      net.nextPulse -= dt;
      if (net.nextPulse <= 0 && net.pulses.length < 10) {
        net.nextPulse = rand(0.25, 0.7);
        var s = (Math.random() * n) | 0, best = -1, bestD = D2;
        for (var t = 0; t < n; t++) {
          if (t === s) { continue; }
          var ddx = posCache[s].x - posCache[t].x, ddy = posCache[s].y - posCache[t].y;
          var dd = ddx * ddx + ddy * ddy;
          if (dd < bestD && Math.random() < 0.6) { best = t; bestD = dd; }
        }
        if (best >= 0) { net.pulses.push({ a: s, b: best, t: 0, sp: rand(0.5, 1.1) }); }
      }
      for (var p = net.pulses.length - 1; p >= 0; p--) {
        var pu = net.pulses[p];
        pu.t += dt * pu.sp;
        if (pu.t >= 1) { net.pulses.splice(p, 1); continue; }
        var A = posCache[pu.a], B = posCache[pu.b];
        var px = A.x + (B.x - A.x) * pu.t, py = A.y + (B.y - A.y) * pu.t;
        var glow = ctx.createRadialGradient(px, py, 0, px, py, 9);
        glow.addColorStop(0, 'rgba(180,255,225,0.95)');
        glow.addColorStop(1, 'rgba(0,255,156,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(px, py, 9, 0, 6.2832); ctx.fill();
      }
    }

    // nodes
    for (var q = 0; q < n; q++) {
      var nn = nodes[q], pq = posCache[q];
      ctx.fillStyle = nn.hue ? 'rgba(93,228,255,' + (0.35 + nn.z * 0.5).toFixed(2) + ')'
                             : 'rgba(0,255,156,' + (0.3 + nn.z * 0.55).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(pq.x, pq.y, nn.r, 0, 6.2832); ctx.fill();
    }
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

    updateRainTransforms();
    if (heroProgress < 1) {
      for (var i = 0; i < layers.length; i++) {
        var L = layers[i];
        L.acc += dt * L.def.speed;
        var guard = 0;
        while (L.acc >= 1 && guard++ < 3) { L.acc -= 1; stepLayer(L); }
        if (L.acc > 3) { L.acc = 0; }
      }
    }
    drawNet(dt, true);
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
    updateRainTransforms();
    drawNet(0, false);
  }

  function setupFx() {
    buildLayers();
    buildNet();
    prerunRain(70);
    posCache = [];
    if (animated()) { updateRainTransforms(); drawNet(0, false); startLoop(); } else { renderStatic(); }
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
        if (!animated()) { updateRainTransforms(); drawNet(0, false); }
      });
    }
  }

  win.addEventListener('scroll', onScroll, { passive: true });

  if (!isCoarse) {
    win.addEventListener('pointermove', function (e) {
      mouse.tx = (e.clientX / win.innerWidth - 0.5) * 2;
      mouse.ty = (e.clientY / win.innerHeight - 0.5) * 2;
      mouse.px = e.clientX; mouse.py = e.clientY; mouse.inside = true;
    }, { passive: true });
    doc.addEventListener('mouseleave', function () { mouse.inside = false; mouse.tx = 0; mouse.ty = 0; });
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

  if (reduceMotionMQ.addEventListener) {
    reduceMotionMQ.addEventListener('change', function () { refreshFxState(); });
  }

  /* ---------------------------------------------------------- FX toggle */
  var fxBtn = doc.getElementById('fx-toggle');
  var fxLabel = doc.getElementById('fx-state');
  function refreshFxState() {
    var on = animated();
    if (fxBtn) { fxBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    if (fxLabel) { fxLabel.textContent = on ? 'on' : 'off'; }
    if (on) { startLoop(); } else { stopLoop(); renderStatic(); }
  }
  if (fxBtn) {
    fxBtn.addEventListener('click', function () {
      if (reduceMotionMQ.matches) { fxEnabled = true; } else { fxEnabled = !fxEnabled; }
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
    if (!('IntersectionObserver' in win) || reduceMotionMQ.matches) {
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
    if (!els.length || !('IntersectionObserver' in win) || reduceMotionMQ.matches) { return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) { return; }
        io.unobserve(en.target);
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
          if (en.isIntersecting && links[en.target.id]) {
            Object.keys(links).forEach(function (k) { links[k].classList.remove('active'); });
            links[en.target.id].classList.add('active');
          }
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      Object.keys(links).forEach(function (id) { var s = doc.getElementById(id); if (s) { io.observe(s); } });
    }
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
    setupReveal();
    setupCounters();
    setupNav();
    setupForm();

    var title = doc.querySelector('[data-decode]');
    if (title && animated()) { decode(title, title.getAttribute('data-decode'), 1100); }
    typeController.refresh();
  }

  if (doc.readyState === 'loading') { doc.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})();
