/* Soundslinger Tasks: "J.D. dances" when a task is completed.
   Paper-cutout style: J.D.'s face cutouts (from his Halloween costumes) on drawn bodies wearing the
   same outfits, moving in held poses like cutout animation. A different dance plays each time.
   Used by the phone app (index.html) and the desktop admin app (admin.html): call window.ssgCelebrate().
   Plain ES5 and plain ASCII so it runs on older phones. Skipped when the device is set to Reduce Motion. */
(function () {
  'use strict';
  var script = document.currentScript;
  var BASE = (script && script.src ? script.src.replace(/[^\/?#]*([?#].*)?$/, '') : './') + 'celebrate/';
  var running = null, last = -1;

  // ---- Drawing helpers (SVG, viewBox 0 0 200 330; left-side limbs are drawn, right side is mirrored) ----
  var INK = '#1d1d1f', SKIN = '#e9b18f';
  var S = ' stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
  var THIN = ' stroke="' + INK + '" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"';
  function mirror(s) { return '<g transform="translate(200 0) scale(-1 1)">' + s + '</g>'; }
  function torsoD(yb) {
    return 'M58 144 Q100 136 142 144 Q153 147 155 159 L158 ' + (yb - 6) + ' Q158 ' + yb + ' 152 ' + yb +
      ' L48 ' + yb + ' Q42 ' + yb + ' 42 ' + (yb - 6) + ' L45 159 Q47 147 58 144 Z';
  }
  // o: {sleeve, short, deco, cuff, hand}
  function arm(o) {
    var s = '';
    if (o.short) {
      s += '<rect x="46" y="170" width="14" height="48" rx="7" fill="' + SKIN + '"' + S + '/>';
      s += '<rect x="43" y="148" width="19" height="30" rx="8" fill="' + o.sleeve + '"' + S + '/>';
    } else {
      s += '<rect x="43" y="148" width="19" height="70" rx="9" fill="' + o.sleeve + '"' + S + '/>';
    }
    if (o.deco) s += o.deco;
    if (o.cuff) s += '<rect x="43.5" y="206" width="18" height="11" rx="3" fill="' + o.cuff + '"' + S + '/>';
    s += '<circle cx="52.5" cy="225" r="9.5" fill="' + (o.hand || SKIN) + '"' + S + '/>';
    return s;
  }
  // o: {pants, shorts, sock, rip, shoe, sole, toe, lace, boot, noPants}
  function leg(o) {
    var s = '';
    if (o.shorts) {
      s += '<rect x="71" y="236" width="18" height="60" rx="6" fill="' + SKIN + '"' + S + '/>';
      if (o.sock) s += '<rect x="71" y="282" width="18" height="12" rx="3" fill="' + o.sock + '"' + S + '/>';
    } else if (!o.noPants) {
      s += '<rect x="68" y="224" width="24" height="72" rx="5" fill="' + o.pants + '"' + S + '/>';
    }
    if (o.rip) s += '<ellipse cx="80" cy="262" rx="7.5" ry="4.5" fill="' + SKIN + '" stroke="#f4f4f4" stroke-width="1.6"/>' +
      '<path d="M73 259 l14 0 M73 265 l14 0" stroke="#f4f4f4" stroke-width="1"/>';
    if (o.boot) s += '<rect x="67" y="268" width="26" height="28" rx="4" fill="' + o.shoe + '"' + S + '/>' +
      '<path d="M71 276 q9 4 18 0" fill="none" stroke="#4a2d16" stroke-width="1.4"/>';
    s += '<path d="M92 291 L92 305 L62 305 Q55 305 57 298 Q60 290 72 290 Z" fill="' + o.shoe + '"' + S + '/>';
    if (o.toe) s += '<path d="M58 299 Q59 292 67 291 L68 303 L57 303 Z" fill="' + o.toe + '" stroke="none"/>';
    if (o.lace) s += '<path d="M73 293 l7 0 M72 297 l8 0" stroke="' + o.lace + '" stroke-width="1.6"/>';
    s += '<path d="M55 302 L93 302 L93 309 L60 309 Q54 309 55 302 Z" fill="' + (o.sole || o.shoe) + '"' + S + '/>';
    return s;
  }
  function waist(fill, h) { return '<rect x="47" y="220" width="106" height="' + (h || 24) + '" rx="5" fill="' + fill + '"' + S + '/>'; }
  function star(cx, cy, r, fill) {
    var p = [];
    for (var i = 0; i < 10; i++) {
      var a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      p.push((cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1));
    }
    return '<path d="M' + p.join(' L') + ' Z" fill="' + fill + '"' + THIN + '/>';
  }

  var DEFS =
    '<filter id="ssgc-edge" x="-8%" y="-8%" width="116%" height="116%"><feMorphology in="SourceAlpha" operator="dilate" radius="2.2" result="d"/>' +
      '<feFlood flood-color="#fff"/><feComposite in2="d" operator="in" result="w"/><feMerge><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
    '<filter id="ssgc-white"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter>' +
    '<pattern id="ssgc-plaid" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#2d4f86"/>' +
      '<rect width="16" height="5" fill="#6d8fc6" opacity=".75"/><rect width="5" height="16" fill="#6d8fc6" opacity=".75"/>' +
      '<rect y="8" width="16" height="1.4" fill="#eef3fa"/><rect x="10" width="1.4" height="16" fill="#eef3fa"/></pattern>' +
    '<pattern id="ssgc-pink" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#eaa9a3"/>' +
      '<rect x="1" y="1" width="2.2" height="2.2" fill="#9b3a3a"/><rect x="4.5" y="4.5" width="1.4" height="1.4" fill="#f6dcd8"/></pattern>' +
    '<pattern id="ssgc-candy" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="12" height="12" fill="#f7f3ee"/>' +
      '<rect width="12" height="6" fill="#d42a2a"/></pattern>' +
    '<pattern id="ssgc-floral" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#f4f8f2"/>' +
      '<circle cx="2" cy="2" r="1.4" fill="#e889a6"/><circle cx="6" cy="6" r="1.2" fill="#7fbf7a"/><circle cx="6" cy="2" r=".9" fill="#f2c94c"/></pattern>' +
    '<pattern id="ssgc-fur" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="#8ea13a"/>' +
      '<path d="M1 8 l2 -6 M5 9 l1.5 -7 M8 7 l-1 -5" stroke="#6f7f26" stroke-width="1.2"/><path d="M3 9 l1 -4" stroke="#b3c45a" stroke-width="1"/></pattern>';

  // ---- The nine outfits, matching the costume photos ----
  // Each returns {back, legs, waist, torso, arm, front, extraL}
  var OUTFITS = {
    // Mustache: police uniform, duty belt, and badge
    cop: function () {
      var B = '#a9c8e8', D = '#7f9fc4';
      return {
        legs: leg({ pants: '#3d4048', shoe: '#141414', sole: '#2a2a2a' }),
        waist: waist('#3d4048'),
        torso: '<path d="' + torsoD(232) + '" fill="' + B + '"' + S + '/>' +
          '<path d="M100 150 L100 230" stroke="' + D + '" stroke-width="1.6"/>' +
          '<circle cx="100" cy="172" r="2" fill="#f4f4f4" stroke="' + D + '"/><circle cx="100" cy="190" r="2" fill="#f4f4f4" stroke="' + D + '"/><circle cx="100" cy="208" r="2" fill="#f4f4f4" stroke="' + D + '"/>' +
          '<rect x="58" y="166" width="26" height="22" rx="2" fill="' + B + '" stroke="' + D + '" stroke-width="1.6"/><rect x="57" y="162" width="28" height="9" rx="2" fill="#1d1d1f"/>' +
          '<rect x="116" y="166" width="26" height="22" rx="2" fill="' + B + '" stroke="' + D + '" stroke-width="1.6"/><rect x="115" y="162" width="28" height="9" rx="2" fill="#1d1d1f"/>' +
          '<rect x="47" y="145" width="20" height="7" rx="2" fill="#26334d"/><rect x="133" y="145" width="20" height="7" rx="2" fill="#26334d"/>' +
          star(71, 154, 6.5, '#cfd5dd') +
          '<path d="M84 142 L100 160 L91 167 L77 149 Z" fill="' + B + '"' + S + '/><path d="M116 142 L100 160 L109 167 L123 149 Z" fill="' + B + '"' + S + '/>' +
          '<rect x="46" y="221" width="108" height="13" rx="3" fill="#161616"' + S + '/><rect x="94" y="222.5" width="12" height="10" rx="2" fill="#cfd5dd"' + THIN + '/>' +
          '<rect x="54" y="218" width="15" height="19" rx="3" fill="#232323"' + THIN + '/><rect x="131" y="218" width="15" height="19" rx="3" fill="#232323"' + THIN + '/>' +
          '<circle cx="64" cy="244" r="5" fill="none" stroke="#cfd5dd" stroke-width="2.2"/>',
        arm: arm({ sleeve: B, cuff: B, deco: '<circle cx="52.5" cy="164" r="6.5" fill="#2f6f3e" stroke="#f2c94c" stroke-width="2"/>' })
      };
    },
    // Aviators: light-blue sunset tee, baby carrier, and leather shoulder bag
    baby: function () {
      var T = '#9fd0ee';
      return {
        legs: leg({ pants: '#f2f2ee', shoe: '#7a4f2a', sole: '#4d311b' }),
        waist: waist('#f2f2ee'),
        torso: '<path d="' + torsoD(236) + '" fill="' + T + '"' + S + '/>' +
          '<path d="M82 142 Q100 154 118 142" fill="none"' + S + '/>' +
          '<g clip-path="url(#ssgc-clip)"><path d="M100 206 m-24 0 a24 24 0 0 1 48 0 Z" fill="#f6a03b"/><path d="M78 196 h44 M80 188 h40 M85 181 h30" stroke="#e8572e" stroke-width="2.6"/>' +
          '<path d="M74 210 L86 194 L93 201 L104 186 L116 203 L126 210 Z" fill="#2a3f6b"/></g>' +
          '<path d="M64 146 L140 222" stroke="#4a2c1d" stroke-width="5"/>' +
          '<path d="M60 146 L72 196" stroke="#1f3566" stroke-width="8"/><path d="M140 146 L106 192" stroke="#1f3566" stroke-width="8"/>' +
          '<rect x="120" y="214" width="34" height="34" rx="3" fill="#4a2c1d"' + S + '/><path d="M120 214 h34 v12 q-17 6 -34 0 Z" fill="#5d3824"' + THIN + '/>' +
          '<rect x="126" y="224" width="5" height="9" fill="#2e1a10"/><rect x="143" y="224" width="5" height="9" fill="#2e1a10"/>',
        front: '<g class="ssgc-baby"><rect x="54" y="186" width="50" height="48" rx="12" fill="#1f3566"' + S + '/><rect x="62" y="194" width="34" height="30" rx="8" fill="#9ee0d6" opacity=".6"/>' +
          '<rect x="44" y="196" width="18" height="9" rx="4.5" fill="#f3c9b5"' + THIN + '/>' +
          '<rect x="64" y="228" width="9" height="22" rx="4.5" fill="#f3c9b5"' + THIN + '/><rect x="80" y="228" width="9" height="22" rx="4.5" fill="#f3c9b5"' + THIN + '/>' +
          '<circle cx="62" cy="184" r="13" fill="#f3c9b5"' + S + '/><path d="M56 184 q2 2 4 0 M64 184 q2 2 4 0" fill="none" stroke="' + INK + '" stroke-width="1.4"/></g>',
        arm: arm({ sleeve: T, short: true })
      };
    },
    // Lightning bolt: powder-blue three-piece suit, black tie, and the unicorn
    ziggy: function () {
      var B = '#9cc3ea', D = '#6f97c2';
      var uni = '<g transform="translate(54 240) rotate(-8) scale(1.6)"><ellipse cx="0" cy="0" rx="13" ry="11" fill="#f7f3ee"' + S + '/><ellipse cx="-11" cy="5" rx="6" ry="5" fill="#f2e8e2"' + THIN + '/>' +
        '<path d="M-2 -10 L5 -34 L8 -9 Z" fill="#f3a7c8"' + THIN + '/><path d="M0 -15 l6 1 M1 -21 l5 1 M3 -27 l4 1" stroke="#e0b64a" stroke-width="1.6"/>' +
        '<circle cx="-4" cy="-2" r="1.8" fill="' + INK + '"/><path d="M-12 -4 Q0 2 10 -6" fill="none" stroke="#e889a6" stroke-width="2"/></g>';
      return {
        legs: leg({ pants: B, shoe: '#111', sole: '#111' }),
        waist: waist(B),
        torso: '<path d="' + torsoD(240) + '" fill="' + B + '"' + S + '/>' +
          '<path d="M84 150 L100 184 L116 150 L122 232 L78 232 Z" fill="#93bce5" stroke="' + D + '" stroke-width="1.6"/>' +
          '<circle cx="100" cy="196" r="2" fill="' + D + '"/><circle cx="100" cy="208" r="2" fill="' + D + '"/><circle cx="100" cy="220" r="2" fill="' + D + '"/>' +
          '<path d="M86 143 L100 176 L114 143 Z" fill="#fbfbfb"' + THIN + '/><path d="M96.5 148 L103.5 148 L105.5 170 L100 178 L94.5 170 Z" fill="#111"/>' +
          '<path d="M59 146 L86 146 L93 198 L77 168 Z" fill="' + B + '"' + S + '/><path d="M141 146 L114 146 L107 198 L123 168 Z" fill="' + B + '"' + S + '/>' +
          '<path d="M93 198 L89 240 M107 198 L111 240" stroke="' + INK + '" stroke-width="1.8"/>' +
          '<rect x="55" y="208" width="22" height="5" rx="2" fill="' + D + '"/><rect x="123" y="208" width="22" height="5" rx="2" fill="' + D + '"/><rect x="121" y="166" width="18" height="4" rx="2" fill="' + D + '"/>' +
          '<ellipse cx="68" cy="180" rx="8" ry="5" fill="#2b2b2b"/><path d="M63 180 h10" stroke="#ddd" stroke-width="1"/>',
        arm: arm({ sleeve: B, deco: '<rect x="45" y="208" width="15" height="7" rx="2" fill="#fbfbfb"' + THIN + '/>' }),
        extraL: uni
      };
    },
    // Blond wig: open plaid flannel over a white graphic tee, ripped jeans, and drumsticks
    garth: function () {
      var stick = '<rect x="50" y="220" width="5" height="50" rx="2.5" fill="#e3bf86"' + THIN + ' transform="rotate(-52 52.5 225)"/>';
      return {
        legs: leg({ pants: '#a8c0db', rip: true, shoe: '#2a2a2a', sole: '#eeeeee' }),
        waist: waist('#a8c0db'),
        torso: '<path d="' + torsoD(242) + '" fill="url(#ssgc-plaid)"' + S + '/>' +
          '<g clip-path="url(#ssgc-clip)"><path d="M83 140 L117 140 L120 244 L80 244 Z" fill="#f4f4f2"' + S + '/>' +
          '<circle cx="100" cy="188" r="14" fill="#3a62a8"' + THIN + '/><circle cx="100" cy="188" r="8" fill="none" stroke="#c0392b" stroke-width="2.4"/>' +
          '<path d="M84 182 q8 -8 12 2 M116 182 q-8 -8 -12 2" fill="none" stroke="#f2c94c" stroke-width="2.2"/></g>' +
          '<path d="M86 141 L74 160 L82 168 L92 146 Z" fill="url(#ssgc-plaid)"' + S + '/><path d="M114 141 L126 160 L118 168 L108 146 Z" fill="url(#ssgc-plaid)"' + S + '/>',
        arm: arm({ sleeve: 'url(#ssgc-plaid)', cuff: 'url(#ssgc-plaid)' }) + stick
      };
    },
    // Bucket hat: patchwork jacket, pink patterned shirt, blue short shorts, and red sneakers
    fear: function () {
      return {
        legs: leg({ shorts: true, sock: '#9a9a9a', shoe: '#d62828', sole: '#f4f4f4', toe: '#f4f4f4', lace: '#f4f4f4' }),
        waist: '<path d="M47 222 L153 222 L156 254 L104 254 L100 244 L96 254 L44 254 Z" fill="#1f9ad1"' + S + '/>',
        torso: '<path d="' + torsoD(240) + '" fill="#c8a467"' + S + '/>' +
          '<g clip-path="url(#ssgc-clip)">' +
          '<rect x="40" y="196" width="32" height="26" fill="#b3312c"/><rect x="40" y="160" width="26" height="22" fill="#b8bcc2"/><rect x="118" y="148" width="44" height="26" fill="#d9bd72"/>' +
          '<rect x="126" y="200" width="36" height="24" fill="#8c6a44"/><rect x="112" y="176" width="24" height="20" fill="#b8bcc2"/><rect x="60" y="222" width="30" height="22" fill="#d9bd72"/>' +
          '<path d="M40 182 h40 M72 196 v30 M118 174 h44 M126 200 v24" stroke="#7a5a33" stroke-width="1.2" stroke-dasharray="3 2"/>' +
          '<path d="M86 140 L114 140 L112 244 L88 244 Z" fill="url(#ssgc-pink)"' + S + '/></g>' +
          '<path d="M88 141 L100 158 L82 168 L70 150 Z" fill="url(#ssgc-pink)"' + S + '/><path d="M112 141 L100 158 L118 168 L130 150 Z" fill="url(#ssgc-pink)"' + S + '/>' +
          '<rect x="58" y="204" width="20" height="16" rx="2" fill="#b8bcc2"' + THIN + '/>',
        arm: arm({ sleeve: '#b3312c', cuff: '#b8bcc2', deco: '<rect x="43.5" y="176" width="18" height="16" fill="#d9bd72"' + THIN + '/>' })
      };
    },
    // Beanie: yellow rain jacket over a black graphic tee, black joggers
    beanie: function () {
      var Y = '#f6c12c';
      return {
        back: '<path d="M68 152 Q66 132 100 128 Q134 132 132 152 Z" fill="' + Y + '"' + S + '/>',
        legs: leg({ pants: '#222226', shoe: '#232323', sole: '#f1f1f1', toe: '#6f8796' }) + '<rect x="69" y="282" width="22" height="9" rx="3" fill="#18181b"' + THIN + '/>',
        waist: waist('#222226'),
        torso: '<path d="' + torsoD(248) + '" fill="' + Y + '"' + S + '/>' +
          '<g clip-path="url(#ssgc-clip)"><path d="M85 140 L115 140 L114 250 L86 250 Z" fill="#1d1d20"' + S + '/>' +
          '<rect x="90" y="166" width="20" height="26" fill="#d9d9d9"/><circle cx="100" cy="176" r="5" fill="#3a3a3a"/><path d="M93 190 q7 -10 14 0 Z" fill="#3a3a3a"/>' +
          '<rect x="88" y="194" width="24" height="6" fill="#c0392b"/></g>' +
          '<path d="M85 146 L86 248 M115 146 L114 248" stroke="#2a2a2a" stroke-width="1.6" stroke-dasharray="2 2"/>' +
          '<path d="M54 206 L64 224 M146 206 L136 224" stroke="' + INK + '" stroke-width="2.2"/>',
        arm: arm({ sleeve: Y, cuff: Y, deco: '<path d="M47 156 L47 210" stroke="#2a2a2a" stroke-width="1.2"/>' })
      };
    },
    // Chip bag: black hoodie with a big 7, jeans
    chips: function () {
      var K = '#1f1f22', K2 = '#2c2c30';
      return {
        back: '<path d="M60 156 Q56 112 100 110 Q144 112 140 156 Z" fill="' + K2 + '"' + S + '/>',
        legs: leg({ pants: '#6f8fb3', shoe: '#9aa0a6', sole: '#f1f1f1', lace: '#f1f1f1' }),
        waist: waist('#6f8fb3'),
        torso: '<path d="' + torsoD(248) + '" fill="' + K + '"' + S + '/>' +
          '<text x="100" y="206" text-anchor="middle" font-family="Arial Black, Helvetica, Arial, sans-serif" font-weight="900" font-size="54" fill="#e9e9e9">7</text>' +
          '<path d="M66 216 L134 216 L142 240 L58 240 Z" fill="' + K2 + '"' + THIN + '/>' +
          '<rect x="44" y="238" width="112" height="10" rx="3" fill="' + K2 + '"' + THIN + '/>' +
          '<path d="M91 148 L89 178 M109 148 L111 178" stroke="#f1f1f1" stroke-width="2.4"/><rect x="86.5" y="176" width="5" height="7" rx="2" fill="#f1f1f1"/><rect x="108.5" y="176" width="5" height="7" rx="2" fill="#f1f1f1"/>',
        arm: arm({ sleeve: K, cuff: K2 })
      };
    },
    // Gray wig: white western shirt, fringed suede vest, jeans, and boots
    wig: function () {
      var V = '#9b6b3f', W = '#f5f2ea';
      var fringe = '';
      for (var i = 0; i < 9; i++) fringe += '<rect x="' + (46 + i * 4.2).toFixed(1) + '" y="232" width="2.6" height="' + (22 + (i % 3) * 4) + '" rx="1.3" fill="' + V + '"/>';
      for (var j = 0; j < 9; j++) fringe += '<rect x="' + (117 + j * 4.2).toFixed(1) + '" y="232" width="2.6" height="' + (22 + (j % 3) * 4) + '" rx="1.3" fill="' + V + '"/>';
      return {
        legs: leg({ pants: '#6b8fc0', boot: true, shoe: '#6b4423', sole: '#3c2614' }),
        waist: waist('#6b8fc0'),
        torso: '<path d="' + torsoD(234) + '" fill="' + W + '"' + S + '/>' +
          '<path d="M50 162 Q76 172 100 156 Q124 172 150 162" fill="none" stroke="#c9c3b5" stroke-width="1.6"/>' +
          '<circle cx="100" cy="176" r="2.2" fill="#fff" stroke="#aaa"/><circle cx="100" cy="192" r="2.2" fill="#fff" stroke="#aaa"/><circle cx="100" cy="208" r="2.2" fill="#fff" stroke="#aaa"/><circle cx="100" cy="222" r="2.2" fill="#fff" stroke="#aaa"/>' +
          '<path d="M86 142 L100 160 L90 168 L74 148 Z" fill="' + W + '"' + S + '/><path d="M114 142 L100 160 L110 168 L126 148 Z" fill="' + W + '"' + S + '/>' +
          '<path d="M46 150 L78 146 L86 234 L44 234 Z" fill="' + V + '"' + S + '/><path d="M154 150 L122 146 L114 234 L156 234 Z" fill="' + V + '"' + S + '/>' +
          '<path d="M56 178 l12 12 M68 178 l-12 12 M132 178 l12 12 M144 178 l-12 12" stroke="#6e4a2a" stroke-width="1.8"/>' +
          '<rect x="47" y="226" width="106" height="9" rx="2" fill="#5a3b1e"' + THIN + '/><rect x="94" y="225" width="12" height="11" rx="2" fill="#cfd5dd"' + THIN + '/>',
        front: '<g class="ssgc-fringe">' + fringe + '</g>',
        arm: arm({ sleeve: W, cuff: 'url(#ssgc-floral)' })
      };
    },
    // Grinch: green fur, candy-stripe sleeves with bells, the HOHOHO tree sweater, and white sneakers
    grinch: function () {
      var bells = '<circle cx="52" cy="168" r="2.6" fill="#cfd5dd"' + THIN + '/><circle cx="56" cy="186" r="2.6" fill="#cfd5dd"' + THIN + '/><circle cx="50" cy="202" r="2.6" fill="#cfd5dd"' + THIN + '/>';
      return {
        back: '<path d="M64 160 Q62 136 100 134 Q138 136 136 160 Z" fill="url(#ssgc-fur)"' + S + '/>',
        legs: '<rect x="66" y="222" width="28" height="74" rx="10" fill="url(#ssgc-fur)"' + S + '/>' + leg({ noPants: true, shoe: '#f4f4f4', sole: '#dddddd', lace: '#d42a2a' }),
        waist: '<rect x="47" y="220" width="106" height="24" rx="8" fill="url(#ssgc-fur)"' + S + '/>',
        torso: '<path d="' + torsoD(242) + '" fill="#f7f3ee"' + S + '/>' +
          '<path d="M80 143 Q100 156 120 143" fill="none" stroke="#d42a2a" stroke-width="5"/>' +
          '<path d="M100 158 L120 186 L110 186 L126 208 L74 208 L90 186 L80 186 Z" fill="#2e8b3a" stroke="#d42a2a" stroke-width="1.6"/>' +
          '<rect x="96" y="208" width="8" height="7" fill="#6b4423"/>' + star(100, 157, 5.5, '#f2c94c') +
          '<circle cx="94" cy="182" r="2.2" fill="#d42a2a"/><circle cx="108" cy="194" r="2.2" fill="#2f6bd4"/><circle cx="90" cy="200" r="2.2" fill="#f2c94c"/><circle cx="112" cy="204" r="2.2" fill="#d42a2a"/>' +
          '<text x="100" y="236" text-anchor="middle" font-family="Arial Black, Helvetica, Arial, sans-serif" font-weight="900" font-size="15" fill="#d42a2a" letter-spacing="-.5">HOHOHO</text>',
        arm: arm({ sleeve: 'url(#ssgc-candy)', hand: '#8ea13a', deco: bells })
      };
    }
  };

  // ---- Moves (held poses, like cutout animation) ----
  function two(n, a, b) { return '@keyframes ssgc-' + n + '{0%,49.9%{transform:' + a + '}50%,100%{transform:' + b + '}}'; }
  function four(n, a, b, c, d) {
    return '@keyframes ssgc-' + n + '{0%,24.9%{transform:' + a + '}25%,49.9%{transform:' + b + '}50%,74.9%{transform:' + c + '}75%,100%{transform:' + d + '}}';
  }
  var CSS = [
    '.ssgc-stage{position:fixed;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;z-index:2147483000}',
    '.ssgc-fig{position:absolute;bottom:calc(env(safe-area-inset-bottom,0px) + 70px);left:0;will-change:transform}',
    '.ssgc-svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 6px 6px rgba(0,0,0,.35))}',
    '.ssgc-svg g{transform-box:view-box}',
    '.ssgc-bubble{position:absolute;bottom:100%;left:50%;transform:translate(-50%,-18px);background:#fff;color:#111;border:2px solid #222;border-radius:14px;padding:4px 10px;font:800 15px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;white-space:nowrap;opacity:0;animation:ssgc-pop .25s steps(1,end) .5s forwards}',
    '.ssgc-bubble:after{content:"";position:absolute;top:100%;left:50%;border:7px solid transparent;border-top-color:#222;transform:translateX(-50%)}',
    '@keyframes ssgc-pop{to{opacity:1}}',
    '@keyframes ssgc-ltr{from{transform:translateX(-100%)}to{transform:translateX(100vw)}}',
    '@keyframes ssgc-rtl{from{transform:translateX(100vw)}to{transform:translateX(-100%)}}',
    '@keyframes ssgc-inout{0%{transform:translateX(100vw)}22%,78%{transform:translateX(calc(50vw - 50%))}100%{transform:translateX(-100%)}}',
    '@keyframes ssgc-rise{0%{transform:translate(calc(50vw - 50%),115%)}16%,84%{transform:translate(calc(50vw - 50%),0)}100%{transform:translate(calc(50vw - 50%),115%)}}',
    two('bob', 'translateY(0)', 'translateY(-6px)'),
    two('hop', 'translateY(0) rotate(-4deg)', 'translateY(-30px) rotate(5deg)'),
    two('tilt', 'rotate(-6deg)', 'rotate(6deg)'),
    two('walkL', 'rotate(14deg)', 'rotate(-12deg)'), two('walkR', 'rotate(-12deg)', 'rotate(14deg)'),
    two('swingL', 'rotate(6deg)', 'rotate(32deg)'), two('swingR', 'rotate(-32deg)', 'rotate(-6deg)'),
    two('drumL', 'rotate(-18deg)', 'rotate(-46deg)'), two('drumR', 'rotate(46deg)', 'rotate(18deg)'),
    two('pointR', 'rotate(-150deg)', 'rotate(-22deg)'),
    two('sway', 'rotate(-4deg)', 'rotate(4deg)'),
    two('outL', 'rotate(68deg)', 'rotate(96deg)'), two('outR', 'rotate(-96deg)', 'rotate(-68deg)'),
    two('kneeL', 'rotate(6deg)', 'rotate(-6deg)'), two('kneeR', 'rotate(-6deg)', 'rotate(6deg)'),
    two('runL', 'rotate(-34deg) translateY(-12px)', 'rotate(14deg)'), two('runR', 'rotate(14deg)', 'rotate(-34deg) translateY(-12px)'),
    two('pumpL', 'rotate(-30deg)', 'rotate(36deg)'), two('pumpR', 'rotate(-36deg)', 'rotate(30deg)'),
    two('kickR', 'rotate(0deg)', 'rotate(-50deg)'), two('kickL', 'rotate(8deg)', 'rotate(0deg)'),
    two('waveL', 'rotate(112deg)', 'rotate(150deg)'), two('waveR', 'rotate(-150deg)', 'rotate(-112deg)'),
    two('scoot', 'translateX(-6px)', 'translateX(6px)'),
    four('talk', 'translateY(0)', 'translateY(10px)', 'translateY(3px)', 'translateY(8px)'),
    four('skew', 'skewX(-8deg)', 'skewX(0) translateY(-4px)', 'skewX(8deg)', 'skewX(0) translateY(-4px)'),
    four('robL', 'rotate(90deg)', 'rotate(0deg)', 'rotate(90deg)', 'rotate(172deg)'),
    four('robR', 'rotate(0deg)', 'rotate(-90deg)', 'rotate(-172deg)', 'rotate(-90deg)'),
    four('robHead', 'rotate(-9deg)', 'rotate(0)', 'rotate(9deg)', 'rotate(0)'),
    four('robBody', 'translateX(-5px)', 'translateX(0)', 'translateX(5px)', 'translateX(0)'),
    four('bootL', 'rotate(0)', 'rotate(32deg)', 'rotate(0)', 'rotate(0)'),
    four('bootR', 'rotate(0)', 'rotate(0)', 'rotate(0)', 'rotate(-32deg)'),
    '@keyframes ssgc-sprinkle{0%,13.9%{transform:rotate(-70deg)}14%,27.9%{transform:rotate(-82deg)}28%,41.9%{transform:rotate(-94deg)}42%,55.9%{transform:rotate(-106deg)}' +
      '56%,69.9%{transform:rotate(-118deg)}70%,83.9%{transform:rotate(-130deg)}84%,100%{transform:rotate(-70deg)}}'
  ].join('\n');

  // Each face: image aspect (width / height) and the mouth box [left, right, top, bottom] as fractions of the
  // image (found with Apple Vision face landmarks; the Grinch mask was placed by eye)
  var FACES = {
    cop: { a: 0.71, m: [0.387, 0.628, 0.738, 0.805] }, baby: { a: 0.64, m: [0.253, 0.447, 0.589, 0.646] },
    ziggy: { a: 0.84, m: [0.468, 0.593, 0.663, 0.733] }, garth: { a: 0.65, m: [0.424, 0.640, 0.523, 0.584] },
    fear: { a: 0.91, m: [0.500, 0.712, 0.736, 0.858] }, beanie: { a: 0.85, m: [0.470, 0.636, 0.734, 0.809] },
    chips: { a: 0.66, m: [0.265, 0.424, 0.541, 0.587] }, wig: { a: 0.59, m: [0.341, 0.601, 0.721, 0.765] },
    grinch: { a: 0.66, m: [0.416, 0.684, 0.675, 0.725] }
  };
  var SAYINGS = ['\u00a1Buen trabajo!', 'Great job!', '\u00a1Excelente!', 'Nice work!', '\u00a1Bien hecho!', 'Way to go!',
    '\u00a1Felicidades!', 'Task complete!', '\u00a1Lo lograste!', 'You crushed it!', '\u00a1Eso es!', 'Done and done!'];

  // Which head and outfit, the path across the screen, and the moves for each dance.
  // parts: [animation, seconds per loop] or 'static:<transform>'
  var DANCES = [
    { head: 'cop', path: 'inout', dur: 3.6, parts: { armL: ['robL', 0.9], armR: ['robR', 0.9], head: ['robHead', 0.9], body: ['robBody', 0.9] } },
    { head: 'baby', path: 'ltr', dur: 3.4, parts: { legL: ['walkL', 0.36], legR: ['walkR', 0.36], armL: ['swingL', 0.36], armR: ['swingR', 0.36], body: ['bob', 0.36], head: ['tilt', 0.72], baby: ['bob', 0.24] } },
    { head: 'ziggy', path: 'ltr', dur: 3.6, parts: { armR: ['pointR', 0.6], armL: 'static:rotate(22deg)', body: ['sway', 0.6], legL: ['kneeL', 0.6], head: ['tilt', 0.6] } },
    { head: 'garth', path: 'rise', dur: 3.0, parts: { armL: ['drumL', 0.2], armR: ['drumR', 0.2], head: ['tilt', 0.4] } },
    { head: 'fear', path: 'inout', dur: 3.4, parts: { armL: ['outL', 0.36], armR: ['outR', 0.36], body: ['skew', 0.36], legL: ['kneeL', 0.36], legR: ['kneeR', 0.36], head: ['tilt', 0.72] } },
    { head: 'beanie', path: 'inout', dur: 3.4, parts: { legL: ['runL', 0.4], legR: ['runR', 0.4], armL: ['pumpL', 0.4], armR: ['pumpR', 0.4], body: ['bob', 0.2], head: ['tilt', 0.8] } },
    { head: 'chips', path: 'inout', dur: 3.6, parts: { armL: 'static:rotate(152deg)', armR: ['sprinkle', 1.0], head: ['tilt', 1.0], body: ['bob', 0.5] } },
    { head: 'wig', path: 'rtl', dur: 3.6, parts: { legL: ['bootL', 0.8], legR: ['bootR', 0.8], armL: 'static:rotate(20deg)', armR: 'static:rotate(-20deg)', body: ['scoot', 0.4], fringe: ['sway', 0.2], head: ['tilt', 0.8] } },
    { head: 'grinch', path: 'ltr', dur: 3.2, parts: { body: ['hop', 0.32], legR: ['kickR', 0.32], legL: ['kickL', 0.32], armL: ['waveL', 0.32], armR: ['waveR', 0.32] } }
  ];
  var ORIGIN = { jaw: '100px 100px', body: '100px 300px', head: '100px 152px', armL: '52.5px 154px', armR: '147.5px 154px', legL: '80px 226px', legR: '120px 226px', fringe: '100px 232px', baby: '78px 210px' };

  // The face is cut at the lips: the top stays put and the chin piece drops open while "talking"
  var OPEN = 10;
  function headSVG(name, src) {
    var f = FACES[name], w = 170 * f.a, x0 = 100 - w / 2, y0 = -14;
    var mw = (f.m[1] - f.m[0]) * w, mx0 = x0 + f.m[0] * w - mw * 0.45, mx1 = x0 + f.m[1] * w + mw * 0.45;
    var yc = y0 + (f.m[2] + f.m[3]) / 2 * 170;
    var img = function (extra) { return '<image href="' + src + '" xlink:href="' + src + '" x="' + x0.toFixed(1) + '" y="' + y0 + '" width="' + w.toFixed(1) + '" height="170"' + (extra || '') + '/>'; };
    var jaw = 'M' + mx0.toFixed(1) + ' ' + yc.toFixed(1) + ' H' + mx1.toFixed(1) + ' V160 H' + mx0.toFixed(1) + ' Z';
    return '<defs><clipPath id="ssgc-up"><path clip-rule="evenodd" d="M-60 -60 H260 V400 H-60 Z ' + jaw + '"/></clipPath>' +
        '<clipPath id="ssgc-jawc"><path d="' + jaw + '"/></clipPath>' +
        '<mask id="ssgc-mm" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="460">' + img(' filter="url(#ssgc-white)"') + '</mask></defs>' +
      '<g class="ssgc-head" filter="url(#ssgc-edge)">' +
        '<g mask="url(#ssgc-mm)"><rect x="' + mx0.toFixed(1) + '" y="' + (yc - 1).toFixed(1) + '" width="' + (mx1 - mx0).toFixed(1) + '" height="' + (OPEN + 4) + '" fill="#2b0f0f"/>' +
          '<rect x="' + (mx0 + mw * 0.4).toFixed(1) + '" y="' + (yc - 1).toFixed(1) + '" width="' + (mw * 1.0).toFixed(1) + '" height="3" rx="1" fill="#f3efe6"/></g>' +
        img(' clip-path="url(#ssgc-up)"') +
        '<g class="ssgc-jaw">' + img(' clip-path="url(#ssgc-jawc)"') + '</g>' +
      '</g>';
  }

  function figureSVG(d) {
    var o = OUTFITS[d.head]();
    var limb = function (cls, s) { return '<g class="ssgc-' + cls + '">' + s + '</g>'; };
    var src = BASE + 'h-' + d.head + '.webp';
    return '<svg class="ssgc-svg" viewBox="0 0 200 330" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
      '<defs>' + DEFS + '<clipPath id="ssgc-clip"><path d="' + torsoD(250) + '"/></clipPath></defs>' +
      '<g class="ssgc-body">' +
        (o.back || '') +
        limb('legL', o.legs) + limb('legR', mirror(o.legs)) +
        (o.waist || '') + o.torso +
        limb('armL', o.arm + (o.extraL || '')) + limb('armR', mirror(o.arm)) +
        headSVG(d.head, src) +
        (o.front || '') +
      '</g></svg>';
  }

  function size() { return Math.round(Math.min(window.innerHeight * 0.44, 360)); }
  function addStyles() {
    if (document.getElementById('ssgc-css')) return;
    var s = document.createElement('style'); s.id = 'ssgc-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }
  function play(stage, d) {
    var h = size();
    var fig = document.createElement('div');
    fig.className = 'ssgc-fig';
    fig.style.height = h + 'px'; fig.style.width = Math.round(h * 200 / 330) + 'px';
    fig.innerHTML = figureSVG(d);
    fig.style.animation = 'ssgc-' + d.path + ' ' + d.dur + 's linear forwards';
    var jaw = fig.querySelector('.ssgc-jaw');
    if (jaw) jaw.style.animation = 'ssgc-talk 0.56s linear infinite';
    Object.keys(d.parts).forEach(function (k) {
      var g = fig.querySelector('.ssgc-' + k), v = d.parts[k];
      if (!g) return;
      g.style.transformOrigin = ORIGIN[k];
      if (typeof v === 'string') g.style.transform = v.replace('static:', '');
      else g.style.animation = 'ssgc-' + v[0] + ' ' + v[1] + 's linear infinite';
    });
    var b = document.createElement('div'); b.className = 'ssgc-bubble';
    b.textContent = SAYINGS[Math.floor(Math.random() * SAYINGS.length)];
    fig.appendChild(b);
    stage.appendChild(fig);
    return Math.round(d.dur * 1000) + 100;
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
      var stage = document.createElement('div');
      stage.className = 'ssgc-stage';
      stage.setAttribute('aria-hidden', 'true');
      document.body.appendChild(stage);
      var ms = play(stage, DANCES[i]);
      running = { stage: stage, timer: setTimeout(function () { if (stage.parentNode) stage.parentNode.removeChild(stage); running = null; }, ms) };
    } catch (e) { /* a celebration must never get in the way */ }
  };
  window.ssgCelebrate.count = DANCES.length;
  window.ssgCelebrate.names = DANCES.map(function (d) { return d.head; });
  window.ssgCelebrate.images = DANCES.map(function (d) { return BASE + 'h-' + d.head + '.webp'; });

  // Fetch the faces in the background a few seconds after the app opens, so the first dance isn't blank
  window.addEventListener('load', function () {
    setTimeout(function () { window.ssgCelebrate.images.forEach(function (u) { var im = new Image(); im.src = u; }); }, 4000);
  });
})();
