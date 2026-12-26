/* ==========================================================================
   3D glyph scene (vanilla canvas 2D, own perspective projection)
   The same glyphs rearrange as you scroll:
   0 rain · 1 tunnel · 2 sphere · 3 floor and walls · 4 giant ">_"
   site.js owns the loop and decides shape / opacity; this file only draws.
   ========================================================================== */
(function (win, doc) {
  'use strict';

  var KATA = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789<>{}[]/=+*;:';
  var WORDS = ['MCP', 'AGENT', 'CLAUDE', 'ASYNC', 'KUBECTL', 'GITOPS', 'HOOKS', 'SKILLS', 'TYPESCRIPT', 'PYTHON', 'NODE', 'DOCKER', 'TERRAFORM', 'FLUXCD', 'SUBAGENT'];
  var SPHERE_WORDS = ['MCP', 'AGENT', 'CLAUDE', 'SKILLS', 'SUBAGENT', 'HOOKS']; // AI only: the sphere is cyan
  var CHARS = KATA + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; // latin letters are only used by the words

  var RAIN = 0, TUNNEL = 1, SPHERE = 2, ROOM = 3, SIGN = 4;

  var FOCAL = 600;                 // at z = FOCAL one world unit is one CSS pixel
  var GLYPH = 19, LINE = 21;       // glyph size and rain line height (world units)
  var Z_NEAR = 110, Z_FAR = 2100;  // tunnel / room depth range
  var DEPTH = Z_FAR - Z_NEAR;
  var DZ = 62;                     // spacing between glyphs along the depth axis
  var BALL_Z = 850, BALL_DEPTH = 320, TILT = -0.35; // sphere: centre depth, flattened depth radius, tilt
  var SIGN_Z = 700, SIGN_LAYER = 55; // ">_": centre depth, gap between its three layers
  var CELL = 64, FONT = 48;        // atlas cell and font size (px)
  var BUF = 32;                    // glyphs kept per strand (power of two)

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function smooth(v) { return v * v * (3 - 2 * v); }
  function frac(v) { return v - Math.floor(v); }
  function randomGlyph() { return (Math.random() * KATA.length) | 0; }
  function codes(word) { return word.split('').map(function (c) { return CHARS.indexOf(c); }); }

  var canvas = null, ctx = null;
  var w = 0, h = 0, hDraw = 0, dpr = 1;
  var strands = [], sign = [];
  var signUnit = 1; // size the ">_" points were generated at
  var atlas = null;
  var drift = 0, clock = 0, camScroll = null, camShape = 0;
  var f = {}; // values shared by every glyph of the current frame
  var A = {}, B = {}; // pose in the shape we leave / the shape we reach

  function makeAtlas(color) {
    var c = doc.createElement('canvas');
    c.width = CELL * CHARS.length;
    c.height = CELL;
    var g = c.getContext('2d');
    g.font = FONT + 'px "JetBrains Mono", ui-monospace, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    for (var i = 0; i < CHARS.length; i++) { g.fillText(CHARS.charAt(i), i * CELL + CELL / 2, CELL / 2); }
    return c;
  }

  // call again once web fonts are ready, so the atlas uses them
  function buildAtlas() {
    atlas = { body: makeAtlas('#2ee6a6'), head: makeAtlas('#c2ffe6'), word: makeAtlas('#5de4ff') };
  }

  function makeStrand(n, count, small) {
    var k = n % 9;
    var s = {
      u: ((n + Math.random()) / count) * 2 - 1,         // rain: horizontal position, -1..1 of the screen
      z: rand(380, 1350),                               // rain: depth
      angle: frac(n * 0.618034) * Math.PI * 2,          // tunnel: position around the wall
      radius: rand(0.88, 1.22),
      z0: rand(0, DEPTH),                               // tunnel / room: depth offset
      side: k < 5 ? 0 : k < 7 ? -1 : 1,                 // room: floor, left wall, right wall
      lane: 0,
      len: Math.round(small ? rand(8, 14) : rand(10, 22)),
      speed: rand(7, 13),                               // rows per second
      delay: rand(0, 0.4),                              // staggers the morph between shapes
      lon: n * 2.39996,                                 // sphere: starting longitude
      label: n % 5 === 0 ? codes(SPHERE_WORDS[(n / 5) % SPHERE_WORDS.length]) : null,
      chars: new Uint8Array(BUF),
      cyan: new Uint8Array(BUF),
      sign: [],                                         // per glyph: target in ">_", or -1
      head: 0, rows: 0, fog: 0, cosLat: 0, sinLat: 0
    };
    var q = frac(n * 0.754877);
    s.lane = s.side ? Math.round(q * 5) / 5 * 1.7 - 0.7 : Math.round(q * 10) / 5 - 1;
    var lat = Math.asin((frac(n * 0.569840) * 2 - 1) * (s.label ? 0.75 : 0.97));
    s.cosLat = Math.cos(lat);
    s.sinLat = Math.sin(lat);
    s.fog = clamp(1.15 - (s.z - 380) / 1400, 0.3, 1) * 0.8;
    s.rows = Math.ceil(hDraw * s.z / FOCAL / LINE) + s.len;
    s.head = rand(0, s.rows);
    for (var i = 0; i < BUF; i++) { s.chars[i] = randomGlyph(); }
    if (Math.random() < 0.14) {
      var word = codes(WORDS[(Math.random() * WORDS.length) | 0]);
      var at = (Math.random() * BUF) | 0;
      for (var c = 0; c < word.length; c++) {
        s.chars[(at + c) % BUF] = word[c];
        s.cyan[(at + c) % BUF] = 1;
      }
    }
    return s;
  }

  // Points that draw ">_": each stroke is three lanes wide and three layers deep
  function makeSign(small) {
    var unit = signUnit = Math.min(w * 0.38, h * 0.24);
    var step = small ? 15 : 20, lane = small ? 10 : 16;
    var strokes = [
      [-1, -0.75, -0.15, 0],
      [-0.15, 0, -1, 0.75],
      [0.1, 0.75, 1, 0.75]
    ];
    var out = [];
    strokes.forEach(function (st) {
      var x0 = st[0] * unit, y0 = st[1] * unit;
      var dx = st[2] * unit - x0, dy = st[3] * unit - y0;
      var length = Math.sqrt(dx * dx + dy * dy);
      var count = Math.round(length / step);
      for (var j = 0; j <= count; j++) {
        for (var side = -1; side <= 1; side++) {
          for (var layer = -1; layer <= 1; layer++) {
            out.push({
              x: x0 + dx * j / count - dy / length * side * lane,
              y: y0 + dy * j / count + dx / length * side * lane,
              layer: layer
            });
          }
        }
      }
    });
    return out;
  }

  // spread the ">_" points evenly over all the glyphs; the rest fade into the background
  function assignSign() {
    var total = 0, g = 0;
    strands.forEach(function (s) { total += s.len; });
    strands.forEach(function (s) {
      for (var i = 0; i < s.len; i++, g++) {
        var t = Math.floor(g * sign.length / total);
        var prev = g ? Math.floor((g - 1) * sign.length / total) : -1;
        s.sign[i] = t !== prev ? t : -1;
      }
    });
  }

  function build(el, small, extraBottom) {
    canvas = el;
    ctx = canvas.getContext('2d');
    w = win.innerWidth; h = win.innerHeight; hDraw = h + extraBottom;
    dpr = Math.min(win.devicePixelRatio || 1, small ? 1 : 1.5);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hDraw * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = hDraw + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildAtlas();
    var count = small ? 48 : clamp(Math.round(w / 11), 80, 130);
    strands = [];
    for (var n = 0; n < count; n++) { strands.push(makeStrand(n, count, small)); }
    sign = makeSign(small);
    assignSign();
  }

  function depthAt(s, i) { return Z_NEAR + (((s.z0 + i * DZ - f.travel) % DEPTH) + DEPTH) % DEPTH; }
  function depthFade(z) { return clamp((Z_FAR - z) / 1200, 0, 1) * clamp((z - Z_NEAR) / 220, 0, 1); }

  // where glyph i of strand s sits in a given shape, how bright, and which character it shows
  function pose(kind, s, i, row, trail, out) {
    var slot = row & (BUF - 1);
    out.ch = s.chars[slot];
    out.img = s.cyan[slot] ? atlas.word : i === 0 ? atlas.head : atlas.body;

    if (kind === RAIN) {
      out.x = s.u * (w / 2 + 40) * s.z / FOCAL;
      out.y = -f.cy * s.z / FOCAL + row * LINE;
      out.z = s.z;
      out.a = row >= 0 ? trail * s.fog : 0;
      if (i === 0) { out.a = Math.min(1, out.a * 1.25); }
    } else if (kind === TUNNEL) {
      var angle = s.angle + f.twist;
      out.x = Math.cos(angle) * f.rx * s.radius;
      out.y = Math.sin(angle) * f.ry * s.radius;
      out.z = depthAt(s, i);
      out.a = (0.25 + 0.6 * trail) * depthFade(out.z);
      if (i === 0) { out.a = Math.min(1, out.a * 1.25); }
    } else if (kind === SPHERE) {
      var lon = s.lon + f.spin - i * f.dlon / s.cosLat;
      var sy = s.sinLat, sz = s.cosLat * Math.cos(lon); // sz > 0 faces the viewer
      var y = sy * f.cosT - sz * f.sinT;
      var face = (sy * f.sinT + sz * f.cosT + 1) / 2;
      out.x = s.cosLat * Math.sin(lon) * f.ball;
      out.y = y * f.ball;
      out.z = BALL_Z - (face * 2 - 1) * BALL_DEPTH;
      var edge = 1 - Math.abs(face * 2 - 1); // 1 on the outline
      var rim = 0.4 * edge * edge * edge;
      out.a = 0.06 + 0.45 * face * face + rim;
      out.img = atlas.word;
      if (s.label) {
        var k = s.label.length - 1 - i; // i grows to the left, so the word reads left to right
        if (k >= 0) { out.ch = s.label[k]; out.a = 0.08 + 0.92 * face * face; }
        else if (k === -1) { out.a = 0; }
      }
    } else if (kind === ROOM) {
      out.x = s.side ? s.side * f.roomX : s.lane * f.roomX;
      out.y = s.side ? s.lane * f.roomY : f.roomY;
      out.z = depthAt(s, i);
      out.a = (0.6 + 0.4 * trail) * clamp((Z_FAR - out.z) / 800, 0, 1) * clamp((out.z - Z_NEAR) / 220, 0, 1);
    } else {
      var t = s.sign[i];
      if (t < 0) { pose(ROOM, s, i, row, trail, out); out.a *= 0.15; return; }
      var p = sign[t];
      var zo = p.layer * SIGN_LAYER;
      var px = p.x * f.signScale;
      out.x = (f.signX + px * f.cosP - zo * f.sinP) * SIGN_Z / FOCAL;
      out.y = (f.signY + p.y * f.signScale) * SIGN_Z / FOCAL;
      out.z = SIGN_Z + px * f.sinP + zo * f.cosP;
      out.a = p.layer < 0 ? 0.95 : p.layer === 0 ? 0.6 : 0.3;
      out.img = atlas.body;
    }
  }

  // view: { scroll, shape (0 rain … 4 ">_"), mx, my, sign }. dt = 0 draws a still frame.
  // sign: centre of the ">_" relative to the middle of the screen, and its half width
  function draw(dt, view) {
    if (!ctx) { return; }
    var ease = Math.min(1, dt * 8);
    camScroll = camScroll === null || !dt ? view.scroll : camScroll + (view.scroll - camScroll) * ease;
    // the ">_" assembles slowly, so it can be seen even after a fast jump to the end
    var shapeEase = camShape > SIGN - 1.05 && view.shape > camShape ? Math.min(1, dt * 2.2) : ease;
    camShape = !dt ? view.shape : camShape + (view.shape - camShape) * shapeEase;
    var shape = clamp(camShape, RAIN, SIGN);
    var from = Math.min(Math.floor(shape), SIGN - 1);
    var mix = shape - from;

    clock += dt;
    drift += dt * 45 * Math.min(1, shape);
    var rain = Math.max(0, shape < 1 ? 1 - 0.6 * shape : 0.4 * (2 - shape)); // glyphs stop falling from the sphere on

    var cx = w / 2, cy = h / 2;
    var camX = view.mx * 28, camY = view.my * 18;
    var ballR = Math.min(h * 0.47, Math.max(w * 0.45, 190)); // on-screen radius of the sphere
    var phi = Math.sin(clock * 0.6) * 0.28 + view.mx * 0.2;
    f.cy = cy;
    f.travel = drift + camScroll * 1.2;
    f.twist = f.travel * 0.00025;
    f.rx = Math.max(w * 0.48, 300);
    f.ry = Math.max(h * 0.52, 260);
    f.ball = ballR * BALL_Z / FOCAL;
    f.dlon = 22 / (ballR * 1.6); // about 22px between letters on the front face
    f.spin = clock * 0.18 + camScroll * 0.0012;
    f.cosT = Math.cos(TILT); f.sinT = Math.sin(TILT);
    f.roomX = Math.max(w * 0.5, 240);
    f.roomY = h * 0.46;
    f.cosP = Math.cos(phi); f.sinP = Math.sin(phi);
    f.signX = view.sign.x; f.signY = view.sign.y; f.signScale = view.sign.unit / signUnit;

    ctx.clearRect(0, 0, w, hDraw);

    for (var n = 0; n < strands.length; n++) {
      var s = strands[n];
      if (dt) {
        s.head += s.speed * dt * rain;
        if (s.head >= s.rows) { s.head = -rand(0, 14); }
        if (Math.random() < dt * 2) {
          var at = (Math.random() * BUF) | 0;
          if (!s.cyan[at]) { s.chars[at] = randomGlyph(); }
        }
      }

      var m = smooth(clamp(mix * 1.4 - s.delay, 0, 1));
      var headRow = Math.floor(s.head);

      for (var i = 0; i < s.len; i++) {
        var row = headRow - i;
        var trail = Math.pow(1 - i / s.len, 1.3);
        var P = A;
        if (m <= 0) { pose(from, s, i, row, trail, A); }
        else if (m >= 1) { pose(from + 1, s, i, row, trail, B); P = B; }
        else {
          pose(from, s, i, row, trail, A);
          pose(from + 1, s, i, row, trail, B);
          P = m < 0.5 ? A : B; // character and colour flip halfway
        }
        var blend = m > 0 && m < 1;
        var alpha = blend ? A.a + (B.a - A.a) * m : P.a;
        if (alpha < 0.03) { continue; }

        var x = blend ? A.x + (B.x - A.x) * m : P.x;
        var y = blend ? A.y + (B.y - A.y) * m : P.y;
        var k = FOCAL / (blend ? A.z + (B.z - A.z) * m : P.z);
        var px = cx + (x - camX) * k;
        var py = cy + (y - camY) * k;
        var size = GLYPH * k * (CELL / FONT);
        if (px < -size || px > w + size || py < -size || py > hDraw + size) { continue; }

        ctx.globalAlpha = alpha;
        ctx.drawImage(P.img, P.ch * CELL, 0, CELL, CELL, px - size / 2, py - size / 2, size, size);
      }
    }
    ctx.globalAlpha = 1;
  }

  win.GlyphScene = { build: build, draw: draw, buildAtlas: buildAtlas };
})(window, document);
