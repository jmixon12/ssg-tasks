/* Soundslinger Tasks: "J.D. dances" when a task is completed.
   Paper-cutout style: J.D.'s photo cutouts (costume photos) and his face on simple construction-paper
   bodies, moving in held poses like cutout animation. A different dance is picked each time.
   Used by the phone app (index.html) and the desktop admin app (admin.html): call window.ssgCelebrate().
   Plain ES5 so it runs on older phones. Skipped when the device is set to Reduce Motion. */
(function () {
  'use strict';
  var script = document.currentScript;
  var BASE = (script && script.src ? script.src.replace(/[^\/?#]*([?#].*)?$/, '') : './') + 'celebrate/';
  var IMAGES = ['body33.webp', 'body35.webp', 'body39.webp', 'head35.webp', 'head38.webp', 'head41.webp', 'head40.webp'];
  var running = null, last = -1;

  var CSS = [
    '.ssgc-stage{position:fixed;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;z-index:2147483000}',
    '.ssgc-fig{position:absolute;bottom:calc(env(safe-area-inset-bottom,0px) + 70px);left:0;will-change:transform}',
    '.ssgc-cut{filter:drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 2px 0 #fff) drop-shadow(0 -2px 0 #fff) drop-shadow(0 6px 6px rgba(0,0,0,.35))}',
    '.ssgc-photo{display:block;height:100%;width:auto}',
    /* puppet: box is H tall, .6H wide; every part is placed in % of that box */
    '.ssgc-pup{position:relative;width:100%;height:100%}',
    '.ssgc-pup>*{position:absolute}',
    '.ssgc-head{left:50%;top:0;height:44%;transform:translateX(-50%);z-index:5;transform-origin:50% 90%}',
    '.ssgc-torso{left:22%;top:39%;width:56%;height:35%;border:2px solid #222;z-index:3;clip-path:polygon(14% 0,86% 0,100% 100%,0 100%);border-radius:6px}',
    '.ssgc-hips{left:24%;top:69%;width:52%;height:11%;border:2px solid #222;z-index:2;border-radius:3px}',
    '.ssgc-leg{top:76%;width:11%;height:17%;border:2px solid #222;border-top:0;z-index:1;transform-origin:50% 0}',
    '.ssgc-leg.l{left:29%}.ssgc-leg.r{left:60%}',
    '.ssgc-shoe{position:absolute;bottom:-9%;left:-35%;width:170%;height:34%;border:2px solid #222;border-radius:50% 60% 20% 20%}',
    '.ssgc-arm{top:42%;width:11%;height:27%;border:2px solid #222;border-radius:30px;z-index:4;transform-origin:50% 8%}',
    '.ssgc-arm.l{left:9%}.ssgc-arm.r{left:80%}',
    '.ssgc-hand{position:absolute;bottom:-14%;left:-20%;width:140%;height:30%;border:2px solid #222;border-radius:50%}',
    '.ssgc-stick{position:absolute;top:88%;left:35%;width:26%;height:85%;background:#e8c48a;border:1.5px solid #222;border-radius:3px;transform-origin:50% 0;z-index:-1}',
    '.ssgc-arm.l .ssgc-stick{transform:rotate(-55deg)}.ssgc-arm.r .ssgc-stick{transform:rotate(55deg)}',
    '.ssgc-bubble{position:absolute;bottom:100%;left:50%;transform:translate(-50%,-8px);background:#fff;color:#111;border:2px solid #222;border-radius:14px;padding:4px 10px;font:800 15px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;white-space:nowrap;opacity:0;animation:ssgc-pop .25s steps(1,end) .5s forwards}',
    '.ssgc-bubble:after{content:"";position:absolute;top:100%;left:50%;border:7px solid transparent;border-top-color:#222;transform:translateX(-50%)}',
    '@keyframes ssgc-pop{to{opacity:1}}',
    /* travel */
    '@keyframes ssgc-ltr{from{transform:translateX(-100%)}to{transform:translateX(100vw)}}',
    '@keyframes ssgc-rtl{from{transform:translateX(100vw)}to{transform:translateX(-100%)}}',
    '@keyframes ssgc-in-out{0%{transform:translateX(100vw)}25%,75%{transform:translateX(calc(50vw - 50%))}100%{transform:translateX(-100%)}}',
    '@keyframes ssgc-rise{0%{transform:translate(calc(50vw - 50%),110%)}18%,82%{transform:translate(calc(50vw - 50%),0)}100%{transform:translate(calc(50vw - 50%),110%)}}',
    /* held-pose loops (two or four poses, like cutout animation) */
    '@keyframes ssgc-hop{0%,49.9%{transform:translateY(0) rotate(-7deg)}50%,100%{transform:translateY(-22%) rotate(9deg)}}',
    '@keyframes ssgc-bob{0%,49.9%{transform:translateY(0)}50%,100%{transform:translateY(-4%)}}',
    '@keyframes ssgc-sway{0%,24.9%{transform:rotate(-6deg)}25%,49.9%{transform:rotate(0)}50%,74.9%{transform:rotate(6deg)}75%,100%{transform:rotate(0)}}',
    '@keyframes ssgc-shimmy{0%,24.9%{transform:skewX(-9deg)}25%,49.9%{transform:skewX(0) translateY(-3%)}50%,74.9%{transform:skewX(9deg)}75%,100%{transform:skewX(0) translateY(-3%)}}',
    '@keyframes ssgc-legA{0%,49.9%{transform:rotate(16deg)}50%,100%{transform:rotate(-14deg)}}',
    '@keyframes ssgc-legB{0%,49.9%{transform:rotate(-14deg)}50%,100%{transform:rotate(16deg)}}',
    '@keyframes ssgc-armA{0%,49.9%{transform:rotate(8deg)}50%,100%{transform:rotate(38deg)}}',
    '@keyframes ssgc-armB{0%,49.9%{transform:rotate(-8deg)}50%,100%{transform:rotate(-38deg)}}',
    '@keyframes ssgc-head{0%,49.9%{transform:translateX(-50%) rotate(-5deg)}50%,100%{transform:translateX(-50%) rotate(5deg)}}',
    '@keyframes ssgc-drumL{0%,49.9%{transform:rotate(-30deg)}50%,100%{transform:rotate(-75deg)}}',
    '@keyframes ssgc-drumR{0%,49.9%{transform:rotate(75deg)}50%,100%{transform:rotate(30deg)}}',
    '@keyframes ssgc-jackArmL{0%,49.9%{transform:rotate(12deg)}50%,100%{transform:rotate(160deg)}}',
    '@keyframes ssgc-jackArmR{0%,49.9%{transform:rotate(-12deg)}50%,100%{transform:rotate(-160deg)}}',
    '@keyframes ssgc-jackLegL{0%,49.9%{transform:rotate(4deg)}50%,100%{transform:rotate(30deg)}}',
    '@keyframes ssgc-jackLegR{0%,49.9%{transform:rotate(-4deg)}50%,100%{transform:rotate(-30deg)}}',
    '@keyframes ssgc-jump{0%,49.9%{transform:translateY(0)}50%,100%{transform:translateY(-12%)}}'
  ].join('\n');

  function el(tag, cls, style) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (style) e.setAttribute('style', style);
    return e;
  }
  function anim(e, name, dur, extra) { e.style.animation = name + ' ' + dur + 's ' + (extra || 'linear infinite'); return e; }
  function size() { return Math.round(Math.min(window.innerHeight * 0.42, 340)); }
  function bubble(parent) {
    var b = el('div', 'ssgc-bubble');
    b.textContent = ['\u00a1Listo! Done!', '\u00a1Bien hecho!', 'Nice work!', '\u00a1Excelente!'][Math.floor(Math.random() * 4)];
    parent.appendChild(b);
  }

  // A full-body photo cutout; returns {fig, inner}
  function photo(file, h) {
    var fig = el('div', 'ssgc-fig', 'height:' + h + 'px');
    var inner = el('div', '', 'height:100%;transform-origin:50% 100%');
    var img = el('img', 'ssgc-photo ssgc-cut');
    img.src = BASE + file; img.alt = '';
    inner.appendChild(img); fig.appendChild(inner);
    return { fig: fig, inner: inner };
  }

  // A construction-paper body with J.D.'s photo face. c: colors {shirt, shirt2, pants, skin, shoes, sleeve}
  function puppet(head, c, h) {
    var fig = el('div', 'ssgc-fig', 'height:' + h + 'px;width:' + Math.round(h * 0.6) + 'px');
    var p = el('div', 'ssgc-pup');
    var parts = {};
    parts.legL = el('div', 'ssgc-leg l', 'background:' + c.skin);
    parts.legR = el('div', 'ssgc-leg r', 'background:' + c.skin);
    if (c.socks) { parts.legL.style.background = parts.legR.style.background = c.socks; }
    parts.legL.appendChild(el('div', 'ssgc-shoe', 'background:' + c.shoes));
    parts.legR.appendChild(el('div', 'ssgc-shoe', 'background:' + c.shoes));
    parts.hips = el('div', 'ssgc-hips', 'background:' + c.pants);
    parts.torso = el('div', 'ssgc-torso', 'background:' + c.shirt);
    parts.armL = el('div', 'ssgc-arm l', 'background:' + (c.sleeve || c.shirt));
    parts.armR = el('div', 'ssgc-arm r', 'background:' + (c.sleeve || c.shirt));
    parts.armL.appendChild(el('div', 'ssgc-hand', 'background:' + c.skin));
    parts.armR.appendChild(el('div', 'ssgc-hand', 'background:' + c.skin));
    parts.head = el('img', 'ssgc-head ssgc-cut');
    parts.head.src = BASE + head; parts.head.alt = '';
    ['legL', 'legR', 'hips', 'torso', 'armL', 'armR', 'head'].forEach(function (k) { p.appendChild(parts[k]); });
    fig.appendChild(p);
    parts.fig = fig; parts.body = p;
    return parts;
  }

  // -- The dances -----------------------------
  var DANCES = [
    // The Grinch: hops across with a kick
    function (stage, h) {
      var f = photo('body33.webp', h);
      anim(f.fig, 'ssgc-ltr', 3.2, 'linear forwards');
      anim(f.inner, 'ssgc-hop', 0.32);
      stage.appendChild(f.fig);
      return 3300;
    },
    // Bucket hat and patchwork jacket: the paper-cutout shuffle, right to left
    function (stage, h) {
      var p = puppet('head35.webp', { shirt: 'repeating-linear-gradient(90deg,#c9a46a 0 22%,#b8322c 22% 34%,#a7a7a7 34% 52%,#c9a46a 52% 70%,#d9cbb0 70% 100%)', sleeve: '#c9a46a', pants: '#1d9bd1', skin: '#e9b48f', shoes: '#d62828' }, h);
      anim(p.fig, 'ssgc-rtl', 3.4, 'linear forwards');
      anim(p.body, 'ssgc-bob', 0.36);
      anim(p.legL, 'ssgc-legA', 0.36); anim(p.legR, 'ssgc-legB', 0.36);
      anim(p.armL, 'ssgc-armA', 0.36); anim(p.armR, 'ssgc-armB', 0.36);
      anim(p.head, 'ssgc-head', 0.72);
      stage.appendChild(p.fig);
      return 3500;
    },
    // Blond wig and plaid: pops up and plays the air drums
    function (stage, h) {
      var p = puppet('head38.webp', { shirt: 'repeating-linear-gradient(0deg,#2f4f8f 0 10%,#7d96c8 10% 14%,#2f4f8f 14% 24%),#2f4f8f', sleeve: '#2f4f8f', pants: '#9fb6cf', skin: '#e9b48f', shoes: '#333' }, h);
      p.armL.appendChild(el('div', 'ssgc-stick')); p.armR.appendChild(el('div', 'ssgc-stick'));
      anim(p.fig, 'ssgc-rise', 3.0, 'linear forwards');
      anim(p.armL, 'ssgc-drumL', 0.2); anim(p.armR, 'ssgc-drumR', 0.2);
      anim(p.head, 'ssgc-head', 0.4);
      bubble(p.fig);
      stage.appendChild(p.fig);
      return 3100;
    },
    // Yellow headband: jumping jacks in the middle, then off
    function (stage, h) {
      var p = puppet('head41.webp', { shirt: '#7a1f2b', pants: '#f2c230', skin: '#e9b48f', socks: 'repeating-linear-gradient(180deg,#fff 0 30%,#5a2a1a 30% 38%,#f2c230 38% 46%,#fff 46% 100%)', shoes: '#222' }, h);
      anim(p.fig, 'ssgc-in-out', 3.6, 'linear forwards');
      anim(p.body, 'ssgc-jump', 0.42);
      anim(p.armL, 'ssgc-jackArmL', 0.42); anim(p.armR, 'ssgc-jackArmR', 0.42);
      anim(p.legL, 'ssgc-jackLegL', 0.42); anim(p.legR, 'ssgc-jackLegR', 0.42);
      bubble(p.fig);
      stage.appendChild(p.fig);
      return 3700;
    },
    // Powder-blue suit: a slow strut left to right
    function (stage, h) {
      var f = photo('body39.webp', h);
      anim(f.fig, 'ssgc-ltr', 3.6, 'linear forwards');
      anim(f.inner, 'ssgc-sway', 0.8);
      stage.appendChild(f.fig);
      return 3700;
    },
    // Bucket hat, arms out: slides in, shimmies, slides out
    function (stage, h) {
      var f = photo('body35.webp', h);
      anim(f.fig, 'ssgc-in-out', 3.4, 'linear forwards');
      anim(f.inner, 'ssgc-shimmy', 0.36);
      bubble(f.fig);
      stage.appendChild(f.fig);
      return 3500;
    },
    // Aviators and a light-blue tee: the cutout shuffle, left to right
    function (stage, h) {
      var p = puppet('head40.webp', { shirt: '#9cc3e6', pants: '#eef1f4', skin: '#e9b48f', shoes: '#5a3a24' }, h);
      anim(p.fig, 'ssgc-ltr', 3.4, 'linear forwards');
      anim(p.body, 'ssgc-bob', 0.36);
      anim(p.legL, 'ssgc-legA', 0.36); anim(p.legR, 'ssgc-legB', 0.36);
      anim(p.armL, 'ssgc-armA', 0.36); anim(p.armR, 'ssgc-armB', 0.36);
      anim(p.head, 'ssgc-head', 0.72);
      stage.appendChild(p.fig);
      return 3500;
    }
  ];

  function addStyles() {
    if (document.getElementById('ssgc-css')) return;
    var s = el('style'); s.id = 'ssgc-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  // n (optional): which dance, for testing
  window.ssgCelebrate = function (n) {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      addStyles();
      if (running) { clearTimeout(running.timer); if (running.stage.parentNode) running.stage.parentNode.removeChild(running.stage); }
      var i = typeof n === 'number' ? n % DANCES.length : Math.floor(Math.random() * DANCES.length);
      if (typeof n !== 'number' && i === last) i = (i + 1) % DANCES.length;   // never the same one twice in a row
      last = i;
      var stage = el('div', 'ssgc-stage');
      stage.setAttribute('aria-hidden', 'true');
      document.body.appendChild(stage);
      var ms = DANCES[i](stage, size());
      running = { stage: stage, timer: setTimeout(function () { if (stage.parentNode) stage.parentNode.removeChild(stage); running = null; }, ms) };
    } catch (e) { /* a celebration must never get in the way */ }
  };
  window.ssgCelebrate.count = DANCES.length;

  // Fetch the pictures in the background a few seconds after the app opens, so the first dance isn't blank
  window.addEventListener('load', function () {
    setTimeout(function () { IMAGES.forEach(function (f) { var im = new Image(); im.src = BASE + f; }); }, 4000);
  });
})();
