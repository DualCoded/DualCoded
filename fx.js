// Side transitions. Each run(swap) covers the screen, calls swap() while covered, then reveals.
//   Full scenes, each played once per visit:
//     732: colorful cross wall, night city (box logo), DÜALCODED tag, in random order.
//     508: a pile of thrifted clothes falls in and stacks up, then the whole pile drops off the bottom.
//   Quick ones (under a second), once a side has no full scene left. Random, never the same one twice in a row:
//     both: pin door, a cross (732) or a price tag (508) grows over the screen, then opens onto the store.
//     732: box logo slam.   508: clothes toss, tape rip, hanger slide.
//   neutral: the two racks slam together and part again (back to map / "all").
(function () {
  const REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const svgURI = s => "url(\"data:image/svg+xml," + encodeURIComponent(s) + "\")";

  // ---------- shared overlay ----------
  function layer(cls) {
    const el = document.createElement("div");
    el.className = "fx " + (cls || "");
    document.body.appendChild(el);
    return el;
  }
  const done = a => a.finished.catch(() => {});
  // frame-driven tween: step(easedT) every frame for `duration` ms
  function play(duration, step, curve = t => 1 - Math.pow(1 - t, 3)) {
    return new Promise(res => {
      let last = 0, ran = 0;   // counts from the first drawn frame; after a late frame it carries on from where it was instead of jumping
      const f = now => {
        ran += last ? Math.min(34, now - last) : 0; last = now;
        const t = Math.min(1, ran / duration);
        step(curve(t));
        if (t < 1) requestAnimationFrame(f); else res();
      };
      requestAnimationFrame(f);
    });
  }

  // cubic-bezier as a function, for scenes drawn on a canvas
  const bez = (x1, y1, x2, y2) => t => {
    if (t <= 0) return 0; if (t >= 1) return 1;
    let lo = 0, hi = 1, s = t;
    for (let k = 0; k < 14; k++) { s = (lo + hi) / 2; const x = 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s; if (x < t) lo = s; else hi = s; }
    return 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s;
  };
  const mix = (a, b, t) => a + (b - a) * t;
  // calls step(now) every frame until it returns false; resolves then
  const frames = step => new Promise(res => { const f = now => step(now) === false ? res() : requestAnimationFrame(f); requestAnimationFrame(f); });

  // ================== 732 · COLOR CROSS WALL ==================
  // Heraldic "cross fleury" (flared arms, three-petal ends, long bottom arm) in flat print colors: [fill, outline]
  const CEM = {
    pink: ["#f5a8bc", "#b8607a"], yellow: ["#f2d43a", "#9e8410"], blue: ["#1f6fe4", "#0c3f96"],
    green: ["#1fa24b", "#0d6a2e"], red: ["#e3262b", "#8f1216"], white: ["#f2f2f2", "#9a9a9a"],
  };
  const CEM_NAMES = Object.keys(CEM);
  function arm(L) {
    return `M-4,-6 Q-5,${-.5 * L} -10,${-.72 * L} Q-17.5,${-.8 * L} -15.5,${-.99 * L} Q-10,${-.93 * L} -6.5,${-.86 * L} ` +
           `Q-7.5,${-1.03 * L} 0,${-1.15 * L} Q7.5,${-1.03 * L} 6.5,${-.86 * L} Q10,${-.93 * L} 15.5,${-.99 * L} ` +
           `Q17.5,${-.8 * L} 10,${-.72 * L} Q5,${-.5 * L} 4,-6 Z`;
  }
  function grooves(L) {
    return `M0,${-.5 * L} L0,${-1.06 * L} M-8.5,${-.77 * L} Q-12,${-.85 * L} -13.5,${-.95 * L} M8.5,${-.77 * L} Q12,${-.85 * L} 13.5,${-.95 * L}`;
  }
  const ARMS = [[32, 0], [32, 90], [32, -90], [54, 180]];
  function cemSVG(name) {
    const [c, d] = CEM[name] || CEM.white;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -40 80 105">
      <g fill="${c}" stroke="${d}" stroke-width="1.5" stroke-linejoin="round">${ARMS.map(([L, r]) => `<path d="${arm(L)}" transform="rotate(${r})"/>`).join("")}</g>
      <g fill="none" stroke="${d}" stroke-width="1.2" stroke-linecap="round">${ARMS.map(([L, r]) => `<path d="${grooves(L)}" transform="rotate(${r})"/>`).join("")}</g>
      <circle r="8.2" fill="${c}" stroke="${d}" stroke-width="1.5"/><circle r="4.2" fill="none" stroke="${d}" stroke-width="1"/></svg>`;
  }
  const CEM_URI = {};
  CEM_NAMES.forEach(n => CEM_URI[n] = "data:image/svg+xml," + encodeURIComponent(cemSVG(n)));
  const CROSS_RATIO = 105 / 80, CROSS_CY = 40 / 105;   // height/width, center height fraction
  function bannerSVG(text) {
    return `<svg viewBox="0 0 420 100" xmlns="http://www.w3.org/2000/svg">
      <g fill="#000" stroke="#fff" stroke-width="2.6" stroke-linejoin="round">
        <path d="M44,34 L4,30 L22,52 L4,74 L48,72 Z"/><path d="M376,34 L416,30 L398,52 L416,74 L372,72 Z"/>
        <path d="M44,34 L62,44 L62,78 L48,72 Z"/><path d="M376,34 L358,44 L358,78 L372,72 Z"/>
        <path d="M40,24 Q210,6 380,24 L380,70 Q210,52 40,70 Z"/></g>
      <path id="bnArc" d="M60,58 Q210,40 360,58" fill="none"/>
      <text font-family="UnifrakturCook, serif" font-weight="700" font-size="40" fill="#fff" text-anchor="middle">
        <textPath href="#bnArc" startOffset="50%">${text}</textPath></text></svg>`;
  }

  // The crosses as bitmaps, made while the browser is idle. The whole wall is drawn on one canvas: a couple of hundred
  // crosses as separate elements (two images and a shadow each) is too much for a phone or a big screen.
  const CEM_BMP = {};
  async function castCrosses() {
    const w = innerWidth < 760 ? 120 : 190, k = Math.min(2, devicePixelRatio || 1) * 1.1, pw = Math.round(w * k), ph = Math.round(w * CROSS_RATIO * k);
    for (const n of CEM_NAMES) {
      const im = new Image();
      im.src = "data:image/svg+xml," + encodeURIComponent(cemSVG(n).replace("<svg ", `<svg width="${pw}" height="${ph}" `));
      await im.decode();
      const cv = document.createElement("canvas"), g = cv.getContext("2d"); cv.width = pw; cv.height = ph;
      g.shadowColor = "rgba(0,0,0,.6)"; g.shadowOffsetY = k; g.drawImage(im, 0, 0, pw, ph);
      CEM_BMP[n] = cv;
    }
  }
  let crossesReady = null;
  if (!REDUCE) (window.requestIdleCallback || (f => setTimeout(f, 900)))(() => { crossesReady = castCrosses().catch(() => {}); });

  async function cluster(swap, label, side, fromMap) {
    if (!CEM_BMP.white) await Promise.race([crossesReady = crossesReady || castCrosses().catch(() => {}), sleep(400)]);
    if (CEM_NAMES.some(n => !CEM_BMP[n])) return door(swap, "732", fromMap);
    const { W, H, root, g, clear } = board();
    root.classList.add("fx-cluster");
    const back = document.createElement("div");
    back.className = "fx-cluster-back";
    root.prepend(back);
    const cw = W < 760 ? 120 : 190, ch = cw * CROSS_RATIO;
    const sx = cw * .72, sy = ch * .5;
    const cx = W / 2, cy = H / 2;
    const items = [];
    const rowsUp = Math.ceil(cy / sy) + 2, colsSide = Math.ceil(cx / sx) + 2;
    for (let r = -rowsUp; r <= rowsUp; r++) {
      for (let c = -colsSide; c <= colsSide; c++) {
        const x = cx + c * sx + (Math.abs(r) % 2) * sx / 2, y = cy + r * sy;
        if (x < -cw * .6 || x > W + cw * .6 || y < -ch * .4 || y > H + ch * .7) continue;
        const d = Math.abs(x - cx) / sx + Math.abs(y - cy) / sy;      // diamond distance, like the print
        const color = (Math.random() * CEM_NAMES.length) | 0;
        // each cross has its color, plus the next one, which fades in on top as the wave passes
        items.push({ x, y: y + ch * (.5 - CROSS_CY), a: CEM_BMP[CEM_NAMES[color]], b: CEM_BMP[CEM_NAMES[(color + 1) % CEM_NAMES.length]], d, rot: rnd(-5, 5), z: Math.random() });
      }
    }
    items.sort((p, q) => p.z - q.z);
    const far = Math.max(...items.map(i => i.d));
    const banner = document.createElement("div");
    banner.className = "fx-banner";
    banner.innerHTML = bannerSVG("Dualcoded");
    root.appendChild(banner);

    const OUT = "cubic-bezier(0.23, 1, 0.32, 1)", out = bez(.23, 1, .32, 1), stamp = bez(.2, .8, .25, 1), RAD = Math.PI / 180;
    let t0 = 0, wave = 0, leave = 0;
    const put = (im, it, scale, rot, alpha) => {
      if (alpha <= .004) return;
      g.save(); g.globalAlpha = alpha; g.translate(it.x, it.y); g.rotate(rot * RAD); g.scale(scale, scale); g.drawImage(im, -cw / 2, -ch / 2, cw, ch); g.restore();
    };
    const draw = now => {
      clear();
      for (const it of items) {
        if (leave) {   // falls away, center first
          const p = out(Math.min(1, Math.max(0, (now - leave - 40 - it.d * 28) / 360)));
          put(it.b, it, mix(1, .7, p), it.rot + 24 * p, 1 - p);
        } else if (wave) {   // the color wave: a small bump while the next color fades in
          const at = now - wave - 80 - it.d * 24, p = out(Math.min(1, Math.max(0, at / 300))), f = out(Math.min(1, Math.max(0, at / 180)));
          const k = p < .35 ? mix(1, 1.08, p / .35) : mix(1.08, 1, (p - .35) / .65);
          if (f < 1) put(it.a, it, k, it.rot, 1);
          put(it.b, it, k, it.rot, f);
        } else {   // stamped on: drops in a little large and settles, like a print hitting fabric
          const p = stamp(Math.min(1, Math.max(0, (now - t0 - it.d * 40) / 440)));
          if (p < .62) { const q = p / .62; put(it.a, it, mix(1.6, .94, q), it.rot + mix(-18, 2, q), q); }
          else { const q = (p - .62) / .38; put(it.a, it, mix(.94, 1, q), it.rot + mix(2, 0, q), 1); }
        }
      }
    };
    const run = until => frames(now => { t0 = t0 || now; draw(now); return now < until(); });

    back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: OUT, fill: "both" });
    // 1) crosses stamp down onto the wall, spreading from the center as a diamond
    await run(() => t0 + far * 40 + 450);
    // 2) banner unfurls from its center, color wave rolls out through the wall
    banner.animate([{ transform: "translate(-50%,-50%) scaleX(.25)", opacity: 0 },
                    { transform: "translate(-50%,-50%) scaleX(1.04)", opacity: 1, offset: .7 },
                    { transform: "translate(-50%,-50%) scaleX(1)", opacity: 1 }],
      { duration: 500, easing: "cubic-bezier(.2,.9,.25,1)", fill: "both" });
    wave = performance.now();
    await run(() => wave + Math.min(700, 80 + far * 24 + 310));
    await sleep(Math.max(0, wave + 720 - performance.now()));
    await swap();
    // 3) out: banner lifts off, crosses fall away center-first so the store opens from the middle
    banner.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: "translate(-50%,-50%) scale(1.15)", opacity: 0 }],
      { duration: 240, easing: OUT, fill: "forwards" });
    back.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 150, easing: OUT, fill: "forwards" });
    leave = performance.now();
    await run(() => leave + 40 + far * 28 + 370);
    root.remove();
  }

  // ================== shared: haze texture (night city) ==================
  // Fog textures: tileable fractal noise rendered once to a canvas, white with soft alpha.
  function fogTexture(seed, density, w = 512, h = 192) {
    let s = seed;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const octs = [[4, 2, .5], [8, 4, .26], [16, 8, .14], [32, 14, .08]];   // grid w, grid h, amplitude
    const grids = octs.map(([gx, gy]) => Float32Array.from({ length: gx * gy }, rand));
    const sm = t => t * t * (3 - 2 * t);
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(w, h), px = img.data;
    for (let y = 0; y < h; y++) {
      const fall = Math.sin(Math.PI * y / h);                          // fade out at top and bottom
      for (let x = 0; x < w; x++) {
        let v = 0;
        for (let k = 0; k < octs.length; k++) {
          const [gx, gy, amp] = octs[k], g = grids[k];
          const fx = x / w * gx, fy = y / h * gy, x0 = Math.floor(fx), y0 = Math.floor(fy);
          const tx = sm(fx - x0), ty = sm(fy - y0);
          const at = (i, j) => g[(j % gy) * gx + (i % gx)];              // wraps in x, so it tiles sideways
          const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
          const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
          v += amp * (a + (b - a) * ty);
        }
        const al = Math.max(0, Math.min(1, (v - (1 - density)) / .42)) * fall;
        const i = (y * w + x) * 4;
        px[i] = 255; px[i + 1] = 252; px[i + 2] = 248; px[i + 3] = al * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL("image/png");
  }
  let FOG = null;
  const makeFog = () => FOG || (FOG = { mid: fogTexture(29, .5) });
  // build the textures when the browser is idle so the first transition doesn't pause
  (window.requestIdleCallback || (f => setTimeout(f, 1200)))(() => makeFog());

  // ================== 732 · NIGHT CITY ==================
  // Moody aerial night skyline (real photo), slow drone drift, haze. The red "dualcoded" box slams in,
  // then the camera dives into the box until the screen is solid red, and the red lifts off to the store.
  // Photo: Midtown Manhattan at night with the Empire State Building and One Vanderbilt ("city with high rise
  // buildings during night time"), free under the Unsplash License (https://unsplash.com/photos/IBnLN2anGkg).
  const CITY_URL = "https://images.unsplash.com/photo-1607606823587-85c1bbd76c8c?auto=format&fit=crop&q=78&w=" +
    (innerWidth < 760 ? 1100 : 2200);
  const cityImg = new Image();
  cityImg.referrerPolicy = "no-referrer";
  cityImg.alt = "";
  cityImg.src = CITY_URL;
  cityImg.decode?.().catch(() => {});

  async function nightcity(swap) {
    const W = innerWidth, H = innerHeight;
    const fog = makeFog();
    const usePhoto = cityImg.complete && cityImg.naturalWidth > 0;
    const root = layer("fx-city");
    root.innerHTML = `<div class="nc-scene">${usePhoto ? "" : '<div class="nc-fallback"></div>'}</div>
      <div class="nc-haze" style="background-image:url(${fog.mid});background-size:${W * 1.2}px 100%"></div>
      <div class="nc-grade"></div>
      <div class="nc-glow"></div>
      <div class="fb-box nc-box"><span>dualcoded</span></div>
      <div class="nc-red"></div>`;
    const $ = s => root.querySelector(s);
    const scene = $(".nc-scene"), haze = $(".nc-haze"), glow = $(".nc-glow"), box = $(".nc-box"), red = $(".nc-red");
    if (usePhoto) scene.prepend(cityImg);
    // how far the box has to grow to cover the screen (measured up front, untransformed size)
    const k = Math.max(W / box.offsetWidth, H / box.offsetHeight) * 1.25;

    // 1) up from black: slow drone drift down and in over the skyline, haze sliding across
    root.style.opacity = .01;
    const drift = scene.animate([{ transform: "translate3d(1.5%,-2%,0) scale(1.14)" }, { transform: "translate3d(0,0,0) scale(1.04)" }],
      { duration: 2300, easing: "cubic-bezier(.25,.6,.35,1)", fill: "both" });
    haze.animate([{ transform: "translate3d(-4%,0,0)" }, { transform: "translate3d(-22%,0,0)" }], { duration: 3000, easing: "linear", fill: "both" });
    await drawn(3);   // the big photo and the haze reach the graphics chip while still unseen
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: "ease-out", fill: "both" });
    await sleep(380);
    // 2) the box slams in with a red light spill on the city, then the word wipes across it
    box.animate([{ transform: "translate(-50%,-50%) scale(1.9)", opacity: 0 },
                 { transform: "translate(-50%,-50%) scale(.94)", opacity: 1, offset: .6 },
                 { transform: "translate(-50%,-50%) scale(1.02)", offset: .8 },
                 { transform: "translate(-50%,-50%) scale(1)", opacity: 1 }],
      { duration: 460, easing: "cubic-bezier(.3,.7,.3,1)", fill: "both" });
    glow.animate([{ opacity: 0 }, { opacity: 1, offset: .35 }, { opacity: .75 }], { duration: 900, easing: "ease-out", fill: "both" });
    box.firstChild.animate([{ clipPath: "inset(-20% 105% -20% -10%)" }, { clipPath: "inset(-20% -15% -20% -10%)" }],
      { duration: 380, delay: 160, easing: "cubic-bezier(.6,0,.2,1)", fill: "both" });
    await sleep(860);
    // 3) the dive: the city rushes toward the camera while the box grows past the screen edges
    drift.pause();
    scene.animate([{ transform: "translate3d(0,0,0) scale(1.04)" }, { transform: "translate3d(0,0,0) scale(1.5)" }],
      { duration: 500, easing: "cubic-bezier(.6,0,.9,.4)", fill: "both" });
    box.firstChild.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "both" });
    await done(box.animate([{ transform: "translate(-50%,-50%) scale(1)" }, { transform: `translate(-50%,-50%) scale(${k})` }],
      { duration: 500, easing: "cubic-bezier(.65,0,.85,.35)", fill: "both" }));
    // screen is solid red: swap in the store underneath and drop everything but the red panel
    red.style.opacity = 1;
    [scene, haze, glow, box, $(".nc-grade")].forEach(el => el.remove());
    root.style.background = "transparent";
    await swap();
    // 4) the red lifts off the top, its lower edge darkening like a shutter
    await done(red.animate([{ transform: "translate3d(0,0,0)" }, { transform: "translate3d(0,-104%,0)" }],
      { duration: 520, easing: "cubic-bezier(.7,0,.2,1)", fill: "both" }));
    root.remove();
  }

  // ================== 732 · TAG (hand-styled DÜALCODED signature) ==================
  // The word is written out stroke by stroke like a marker tag in white ink on black, each open stroke
  // end swells into a round "bone" blob, the Ü's two dots drop in last, then the tag punches toward the
  // camera while the black lifts off to the store. Letterforms drawn from scratch for dualcoded.
  const STROKES = [
    // D: tall leaning stem that drips low, sharp chevron bowl
    { d: "M124 96 C121 200 116 330 110 470", b: "se" },
    { d: "M122 176 L204 262 L118 372", b: "" },
    // Ü: left leg down, kicks up into the right leg, which drops past the line
    { d: "M232 250 L222 362 L262 324", b: "s" },
    { d: "M272 240 C274 300 276 360 282 424", b: "se" },
    // a: spiky bowl + stem
    { d: "M368 262 L318 354 L370 340", b: "" },
    { d: "M372 246 L378 386", b: "e" },
    // l: tallest stroke
    { d: "M414 64 C418 170 418 290 422 392", b: "se" },
    // C: pointed, both tips swell
    { d: "M530 196 L454 284 L530 370", b: "se" },
    // o: angular loop
    { d: "M586 256 L552 318 L588 368 L620 312 Z", b: "" },
    // d
    { d: "M716 270 L660 344 L718 352", b: "" },
    { d: "M718 90 C720 190 722 300 726 392", b: "se" },
    // e: sharp loop
    { d: "M752 322 L812 304 L780 256 L748 332 L812 366", b: "e" },
    // final d: stem plunges way below, signature tail
    { d: "M898 272 L842 344 L900 354", b: "" },
    { d: "M900 118 C902 260 904 400 910 536", b: "se" },
    // crossbar slicing through the tall strokes
    { d: "M346 150 C480 146 640 146 786 140", b: "se" },
    // long low slash, coming in from the left across the word
    { d: "M40 352 C240 342 520 338 668 330", b: "se" },
  ];
  const DOTS = [[236, 196, 18, 21], [276, 186, 17, 20]];   // Ü dots: cx, cy, rx, ry

  const NS = "http://www.w3.org/2000/svg";
  function build() {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 1000 560");
    svg.setAttribute("class", "tg-art");
    svg.setAttribute("aria-hidden", "true");
    // a little ink wobble on the edges so it reads hand-made, not vector-clean
    svg.innerHTML = `<defs><filter id="tgInk" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="1" seed="7" result="n"/>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="5" result="d"/>
        <feGaussianBlur in="d" stdDeviation="3.2" result="b"/>
        <feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="g"/>
        <feComposite in="d" in2="g" operator="atop"/></filter></defs><g filter="url(#tgInk)"></g>`;
    const g = svg.querySelector("g");
    const strokes = STROKES.map(s => {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", s.d);
      g.appendChild(p);
      return { el: p, spec: s };
    });
    return { svg, g, strokes };
  }

  // a bone-end blob, a little fatter than the stroke and stretched along its direction
  function bulb(g, path, atEnd) {
    const L = path.getTotalLength();
    const a = path.getPointAtLength(atEnd ? L : 0), b = path.getPointAtLength(atEnd ? Math.max(0, L - 6) : Math.min(L, 6));
    const ang = Math.atan2(a.y - b.y, a.x - b.x) * 180 / Math.PI;
    const e = document.createElementNS(NS, "ellipse");
    e.setAttribute("class", "bulb");
    e.setAttribute("rx", 20); e.setAttribute("ry", 16.5);
    e.setAttribute("cx", a.x + Math.cos(ang * Math.PI / 180) * 3); e.setAttribute("cy", a.y + Math.sin(ang * Math.PI / 180) * 3);
    e.style.transformBox = "fill-box"; e.style.transformOrigin = "center";
    e.dataset.rot = `rotate(${ang.toFixed(1)}deg)`;
    e.style.transform = e.dataset.rot;
    g.appendChild(e);
    return e;
  }

  async function tag(swap) {
    const root = layer("fx-sig");
    root.innerHTML = `<div class="tg-paper"></div><div class="tg-sub">Holmdel NJ · 732</div>`;
    const { svg, g, strokes } = build();
    root.appendChild(svg);
    const paper = root.querySelector(".tg-paper"), sub = root.querySelector(".tg-sub");
    const lens = strokes.map(s => s.el.getTotalLength());
    strokes.forEach((s, i) => { s.el.style.strokeDasharray = lens[i]; s.el.style.strokeDashoffset = lens[i]; });

    // the ink effect is slow the first time it is drawn: run it once, unseen, before anything moves
    root.style.opacity = .01; strokes[0].el.style.strokeDashoffset = 0;
    const blot = bulb(g, strokes[0].el, true);
    blot.animate([{ transform: "scale(.5)" }, { transform: "scale(1)" }], 600);
    svg.style.transform = "translate(-50%,-50%) scale(1.35)"; await drawn(2);   // at the size it leaves at,
    svg.style.transform = ""; await drawn(2);                                    // and the size it is written at
    blot.remove(); strokes[0].el.style.strokeDashoffset = lens[0];

    // 1) black comes up fast
    await done(root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out", fill: "both" }));

    // 2) write it: strokes overlap a little, timed by length so the "pen" moves at a steady pace
    let t = 0;
    const writes = strokes.map((s, i) => {
      const dur = Math.max(55, lens[i] / 2.7), start = t;
      t += dur * .62;
      const a = s.el.animate([{ strokeDashoffset: lens[i] }, { strokeDashoffset: 0 }],
        { duration: dur, delay: start, easing: "cubic-bezier(.45,.05,.35,1)", fill: "both" });
      const pops = [];
      if (s.spec.b.includes("s")) pops.push([bulb(g, s.el, false), start]);
      if (s.spec.b.includes("e")) pops.push([bulb(g, s.el, true), start + dur]);
      pops.forEach(([e, at]) => e.animate(
        [{ transform: e.dataset.rot + " scale(0)" }, { transform: e.dataset.rot + " scale(1.25)", offset: .6 }, { transform: e.dataset.rot + " scale(1)" }],
        { duration: 240, delay: at - 40, easing: "cubic-bezier(.3,1.4,.5,1)", fill: "both" }));
      return a;
    });
    // 3) the Ü dots drop in last
    const end = t + 120;
    DOTS.forEach(([cx, cy, rx, ry], k) => {
      const d = document.createElementNS(NS, "ellipse");
      d.setAttribute("class", "dot");
      d.setAttribute("cx", cx); d.setAttribute("cy", cy); d.setAttribute("rx", rx); d.setAttribute("ry", ry);
      d.style.transformBox = "fill-box"; d.style.transformOrigin = "center";
      g.appendChild(d);
      d.animate([{ transform: "translateY(-46px) scale(.4)", opacity: 0 }, { transform: "translateY(4px) scale(1.15,.85)", opacity: 1, offset: .65 }, { transform: "none", opacity: 1 }],
        { duration: 300, delay: end + k * 110, easing: "cubic-bezier(.3,.9,.4,1)", fill: "both" });
    });
    sub.animate([{ opacity: 0, transform: "translate(-50%, 8px)" }, { opacity: .7, transform: "translate(-50%, 0)" }],
      { duration: 380, delay: end, easing: "cubic-bezier(.16,1,.3,1)", fill: "both" });
    await Promise.all(writes.map(done));
    await sleep(end - t + 110 + 300 + 120);

    // 4) hand-off: the tag punches toward the camera while the black lifts away to the store
    // the ink is dry: drop the finished stroke animations so the whole word moves as one flat picture
    strokes.forEach(s => { s.el.style.strokeDasharray = "none"; s.el.style.strokeDashoffset = 0; });
    svg.getAnimations({ subtree: true }).forEach(a => a.cancel());
    await swap();
    // (it holds its last pose until the scene is gone: letting it finish makes the browser redraw the ink at the new size)
    svg.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1, easing: "cubic-bezier(.5,0,.75,0)" },
                 { transform: "translate(-50%,-50%) scale(1.35)", opacity: 0, offset: .42 }, { transform: "translate(-50%,-50%) scale(1.35)", opacity: 0 }],
      { duration: 1000, fill: "forwards" });
    sub.animate([{ opacity: .7 }, { opacity: 0 }], { duration: 160, fill: "forwards" });
    await done(paper.animate([{ transform: "translateY(0)" }, { transform: "translateY(-104%)" }],
      { duration: 560, delay: 120, easing: "cubic-bezier(.7,0,.2,1)", fill: "both" }));
    root.remove();
  }

  // ================== 508 · CLOTHES PILE ==================
  const PALETTE = ["#2d3a52", "#2b2a28", "#5b5a3a", "#9c4a2a", "#c79a3a", "#e6dcc4", "#4b6688", "#6f8db0", "#6e2430",
                   "#2f4a3a", "#8f8c86", "#a9783d", "#3f5b45", "#b8b1a2", "#7a3b2e", "#d8c9a3"];
  const SEAM = 'stroke="rgba(0,0,0,.28)" stroke-width="1.2" fill="none" stroke-linecap="round"';
  const GARMENTS = {
    tee: (c, d) => `<path d="M30 8 Q50 18 70 8 L96 22 L86 42 L76 37 L76 96 L24 96 L24 37 L14 42 L4 22 Z" fill="${c}"/>
      <path d="M38 9 Q50 22 62 9" ${SEAM}/><path d="M24 37 L24 30 M76 37 L76 30" ${SEAM}/>${d}`,
    hoodie: (c, d) => `<path d="M33 10 Q50 0 67 10 L94 24 L98 84 L84 86 L78 44 L78 96 L22 96 L22 44 L16 86 L2 84 L6 24 Z" fill="${c}"/>
      <path d="M36 12 Q50 32 64 12" ${SEAM}/><path d="M34 70 L66 70 L62 84 L38 84 Z" ${SEAM}/><path d="M46 22 L45 40 M54 22 L55 40" stroke="#ddd" stroke-width="1.4"/>${d}`,
    jeans: (c, d) => `<path d="M22 4 L78 4 L84 98 L58 98 L50 34 L42 98 L16 98 Z" fill="${c}"/>
      <path d="M22 12 L78 12" ${SEAM}/><path d="M50 12 L50 34" ${SEAM}/><path d="M28 14 Q34 26 44 22 M72 14 Q66 26 56 22" ${SEAM}/>
      <path d="M22 90 L42 90 M58 90 L84 90" stroke="rgba(255,255,255,.18)" stroke-width="2"/>`,
    jacket: (c, d) => `<path d="M30 8 L42 4 L50 14 L58 4 L70 8 L96 24 L94 88 L80 88 L78 46 L78 96 L22 96 L22 46 L20 88 L6 88 L4 24 Z" fill="${c}"/>
      <path d="M42 4 L46 22 L50 14 L54 22 L58 4" fill="#5a3a22"/><path d="M50 16 L50 96" stroke="rgba(0,0,0,.35)" stroke-width="1.6"/>
      <rect x="28" y="58" width="14" height="14" ${SEAM}/><rect x="58" y="58" width="14" height="14" ${SEAM}/>${d}`,
    longsleeve: (c, d) => `<path d="M32 8 Q50 18 68 8 L92 20 L98 90 L86 92 L78 40 L78 96 L22 96 L22 40 L14 92 L2 90 L8 20 Z" fill="${c}"/>
      <path d="M40 9 Q50 20 60 9" ${SEAM}/>${d}`,
    shorts: (c, d) => `<path d="M18 20 L82 20 L90 82 L58 82 L50 50 L42 82 L10 82 Z" fill="${c}"/><path d="M18 28 L82 28" ${SEAM}/>`,
  };
  const KINDS = ["tee", "tee", "hoodie", "jeans", "jacket", "longsleeve", "tee", "hoodie", "shorts", "jeans"];
  function decor(kind) {
    const r = Math.random();
    if (kind === "jeans" || kind === "shorts") return "";
    if (r < .22) return `<g opacity=".55">${[0, 1, 2, 3, 4, 5].map(i => `<path d="M24 ${44 + i * 9} L76 ${44 + i * 9}" stroke="${PALETTE[(Math.random() * PALETTE.length) | 0]}" stroke-width="3.5"/>`).join("")}</g>`; // stripes
    if (r < .42) return `<rect x="38" y="40" width="24" height="18" rx="2" fill="${PALETTE[(Math.random() * PALETTE.length) | 0]}" opacity=".9"/><path d="M41 45 L59 45 M41 50 L55 50" stroke="rgba(255,255,255,.5)" stroke-width="1.6"/>`; // graphic
    if (r < .52) return `<circle cx="50" cy="50" r="10" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2.4"/>`;
    return "";
  }
  function garmentSVG(size = "") {
    const kind = KINDS[(Math.random() * KINDS.length) | 0];
    const c = PALETTE[(Math.random() * PALETTE.length) | 0];
    const body = GARMENTS[kind](kind === "jeans" ? ["#3e5878", "#5f7fa6", "#2e3f57", "#7d98ba", "#2b2a28"][(Math.random() * 5) | 0] : c, decor(kind));
    return `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 100 100"><g style="filter:drop-shadow(0 2px 1.5px rgba(0,0,0,.45))">${body}</g></svg>`;
  }

  async function pile(swap, label, side, fromMap) {
    if (!stocked()) await sleep(350);
    if (!stocked()) return door(swap, "508", fromMap);
    const { W, H, root, g, clear } = board();
    root.classList.add("fx-pile");
    const floor = document.createElement("div");
    floor.className = "fx-pile-floor";
    root.prepend(floor);
    const s = Math.max(W, H) * (W < 760 ? .3 : .24), RAD = Math.PI / 180;
    const pieces = [];
    let r = 0;
    for (let y = H - s * .32; y > -s * .55; y -= s * .42, r++) {
      for (let x = -s * .35 + (r % 2) * s * .25; x < W + s * .1; x += s * .5) {
        const sz = s * rnd(.9, 1.2), rot = rnd(-40, 40), cy = y + rnd(-s * .1, s * .1);
        pieces.push({ im: anyGarment(), sz, r, rot, x: x + rnd(-s * .12, s * .12) + s * .25, y: cy, z: r * 100 + Math.random() * 90,
          from: -(cy - sz / 2 + s * 1.4) - rnd(0, H * .25), spin: rot + rnd(-160, 160), inDur: rnd(500, 660), inAt: r * 80 + rnd(0, 140),
          to: H + sz + rnd(0, 200), turn: rot + rnd(-120, 120), outDur: rnd(540, 700), outAt: rnd(0, 90) });
      }
    }
    const rows = r;
    pieces.sort((p, q) => p.z - q.z);
    const tag = document.createElement("div");
    tag.className = "fx-tag";
    tag.innerHTML = `<span>${label || "Vintage / Y2K"}</span><b>508</b>`;
    root.appendChild(tag);

    const fall = bez(.55, 0, .85, .4), drop = bez(.6, 0, .9, .6), soft = bez(0, 0, .58, 1);
    const put = (p, dy, rot, sy) => {
      if (p.y + dy < -p.sz || p.y + dy > H + p.sz) return;
      g.save(); g.translate(p.x, p.y + dy); g.rotate(rot * RAD); g.scale(1, sy); g.drawImage(p.im, -p.sz / 2, -p.sz / 2, p.sz, p.sz); g.restore();
    };
    floor.animate([{ transform: "translateY(100%)" }, { transform: "translateY(0)" }],
      { duration: 320 + rows * 95, delay: 60, easing: "cubic-bezier(.3,0,.3,1)", fill: "both" });
    // 1) fall in, bottom rows first; each piece lands, squashes a little, settles
    const landed = Math.max(...pieces.map(p => p.inAt + p.inDur)) + 10;
    let t0 = 0;
    await frames(now => {
      t0 = t0 || now; clear();
      for (const p of pieces) {
        const t = fall(Math.min(1, Math.max(0, (now - t0 - p.inAt) / p.inDur)));
        if (t < .78) { const q = t / .78; put(p, mix(p.from, 6, q), mix(p.spin, p.rot, q), mix(1, .92, q)); }
        else if (t < .9) { const q = soft((t - .78) / .12); put(p, mix(6, -4, q), p.rot, mix(.92, 1.02, q)); }
        else { const q = (t - .9) / .1; put(p, mix(-4, 0, q), p.rot, mix(1.02, 1, q)); }
      }
      return now - t0 < landed;
    });
    tag.animate([{ transform: "translate(-50%,-50%) rotate(-14deg) scale(1.6)", opacity: 0 },
                 { transform: "translate(-50%,-50%) rotate(-5deg) scale(.96)", opacity: 1, offset: .7 },
                 { transform: "translate(-50%,-50%) rotate(-6deg) scale(1)", opacity: 1 }],
      { duration: 380, easing: "cubic-bezier(.2,.9,.3,1)", fill: "both" });
    await sleep(400);
    await swap();
    // 2) the pile gives way: top rows tumble first, everything drops off the bottom
    tag.animate([{ opacity: 1, transform: "translate(-50%,-50%) rotate(-6deg) scale(1)" }, { opacity: 0, transform: "translate(-50%,60%) rotate(8deg) scale(.96)" }],
      { duration: 320, easing: "cubic-bezier(.55,0,.85,.4)", fill: "forwards" });   // falls with the pile
    floor.animate([{ transform: "translateY(0)" }, { transform: "translateY(100%)" }],
      { duration: 600, delay: 260, easing: "cubic-bezier(.6,0,.9,.6)", fill: "forwards" });
    const gone = Math.max(860, ...pieces.map(p => (rows - p.r) * 35 + p.outAt + p.outDur));
    let t1 = 0;
    await frames(now => {
      t1 = t1 || now; clear();
      for (const p of pieces) { const t = drop(Math.min(1, Math.max(0, (now - t1 - (rows - p.r) * 35 - p.outAt) / p.outDur))); put(p, p.to * t, mix(p.rot, p.turn, t), 1); }
      return now - t1 < gone;
    });
    root.remove();
  }

  // ================== PIN DOOR (every visit to a side after the first) ==================
  // Drawn on one canvas, so the edge stays sharp at any size. The shape grows over the old page, the page is swapped,
  // then the same shape opens as a hole onto the new one. Scale moves exponentially, which reads as a steady zoom.
  const DOOR = {
    "732": { fill: "#0a0a0a", edge: "#f2f2f2", r: 7.5, rot: .5, path() {
      const p = new Path2D(), c = new Path2D(); c.arc(0, 0, 8.2, 0, 7); p.addPath(c);
      ARMS.forEach(([L, deg]) => p.addPath(new Path2D(arm(L)), new DOMMatrix().rotate(deg)));
      return p; } },
    "508": { fill: "#e9dfbf", edge: "#1d1914", r: 21, rot: -.35, path: () => new Path2D("M0,-44 L24,-22 L24,40 L-24,40 L-24,-22 Z") },
  };
  async function door(swap, side, fromMap) {
    const D = DOOR[side], path = D.path(), W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
    const root = layer("fx-door"), cv = document.createElement("canvas"), g = cv.getContext("2d");
    cv.width = W * dpr; cv.height = H * dpr; root.appendChild(cv);
    const s1 = Math.hypot(W, H) / 2 / D.r * 1.06, s0 = fromMap && side === "732" ? 2.45 : .9;   // from the map it grows out of the zoomed pin
    const draw = (s, rot, hole, fill = D.fill) => {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, cv.width, cv.height);
      if (hole) { g.fillStyle = D.fill; g.fillRect(0, 0, cv.width, cv.height); }
      g.setTransform(dpr * s, 0, 0, dpr * s, cv.width / 2, cv.height / 2); g.rotate(rot);
      // outline first (at least 2px, a little heavier as it nears the camera), then the shape itself on top or cut out
      g.lineJoin = "round"; g.strokeStyle = D.edge; g.lineWidth = 2 * Math.min(1.6, Math.max(2 / s, .9)); g.stroke(path);
      if (hole) g.globalCompositeOperation = "destination-out";
      g.fillStyle = fill; g.fill(path);
    };
    const ex = t => s0 * Math.pow(s1 / s0, t);
    await play(340, t => {
      const v = Math.round(242 - 232 * Math.min(1, t * 2.2));   // from the map the white cross pin darkens as it grows
      draw(ex(t), D.rot * (fromMap ? t : t - 1), false, fromMap && side === "732" ? `rgb(${v},${v},${v})` : D.fill);
    }, t => t * (.8 + .2 * t));
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = D.fill; g.fillRect(0, 0, cv.width, cv.height);
    await swap();
    const h0 = .9, hx = t => h0 * Math.pow(s1 / h0, t);
    await play(460, t => draw(hx(t), D.rot * (1 - t), true), t => t * (.85 + .15 * t));
    root.remove();
  }

  // ================== QUICK ONES ==================
  // Same contract as the scenes (cover, await swap(), reveal) in about 0.85s, which leaves room under a second
  // for the page swap itself. Each one is a few composited elements, or one canvas.
  const linear = t => t;
  function board() {
    const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
    const root = layer("fx-board"), cv = document.createElement("canvas"), g = cv.getContext("2d");
    cv.width = W * dpr; cv.height = H * dpr; root.appendChild(cv);
    const clear = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, cv.width, cv.height); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    return { W, H, dpr, root, g, clear };
  }

  // Garments drawn to bitmaps while the browser is idle, so the quick 508 ones never wait on an image
  const STOCK = [];
  async function stockUp() {
    const px = innerWidth < 760 ? 384 : 640;
    for (let i = 0; i < 16; i++) {
      const im = new Image();
      im.src = "data:image/svg+xml," + encodeURIComponent(garmentSVG(`width="${px}" height="${px}"`));
      await im.decode();
      const cv = document.createElement("canvas"); cv.width = cv.height = px;
      cv.getContext("2d").drawImage(im, 0, 0, px, px);
      STOCK.push(await createImageBitmap(cv));   // really painted now, not the first time it is used
    }
  }
  if (!REDUCE) (window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => stockUp().catch(() => {}));
  const stocked = () => STOCK.length > 5;
  const anyGarment = () => STOCK[(Math.random() * STOCK.length) | 0];

  // 732 · the red box logo slams down, bursts to the edges, then snaps back to a bar that shoots off sideways
  async function boxSlam(swap) {
    const root = layer("fx-slam");
    root.innerHTML = `<div class="qs-red"><div class="fb-box"><span>dualcoded</span></div></div>`;
    const red = root.firstChild, box = red.firstChild;
    const x = (innerWidth - box.offsetWidth) / 2, y = (innerHeight - box.offsetHeight) / 2;
    const small = `inset(${y}px ${x}px ${y}px ${x}px)`, full = "inset(0px 0px 0px 0px)", bar = `inset(${y}px 0px ${y}px 0px)`;
    await done(red.animate([
      { clipPath: small, transform: "scale(2.3) rotate(-5deg)", opacity: 0 },
      { clipPath: small, transform: "scale(2.1) rotate(-4.5deg)", opacity: 1, offset: .1, easing: "cubic-bezier(.5,0,.9,.5)" },
      { clipPath: small, transform: "scale(.93) rotate(0deg)", opacity: 1, offset: .42 },
      { clipPath: small, transform: "scale(1) rotate(0deg)", opacity: 1, offset: .6, easing: "cubic-bezier(.6,0,.3,1)" },
      { clipPath: full, transform: "scale(1) rotate(0deg)", opacity: 1 }], { duration: 400, fill: "both" }));
    await swap();
    await done(red.animate([
      { clipPath: full, transform: "translateX(0)", easing: "cubic-bezier(.3,.8,.3,1)" },
      { clipPath: bar, transform: "translateX(0)", offset: .4, easing: "cubic-bezier(.4,.1,.8,.8)" },
      { clipPath: bar, transform: "translateX(102%)" }], { duration: 420, fill: "both" }));
    root.remove();
  }

  // 508 · an armful of clothes gets thrown across the screen and keeps going
  async function clothesToss(swap) {
    const { W, H, root, g, clear } = board();
    const s = Math.max(W, H) * (W < 760 ? .3 : .24), D = W + s * 1.6, pieces = [];
    for (let y = 0; y < H + s * .4; y += s * .46) for (let x = -s * .1; x < W + s * .35; x += s * .5) {
      const edge = x < s * .5 || x > W - s * .5;     // the outer columns stay with the backing and hide its edge
      pieces.push({ im: anyGarment(), x: x + rnd(-.1, .1) * s, y: y + rnd(-.1, .1) * s, sz: s * rnd(.95, 1.25), rot: rnd(-.7, .7),
        k: edge ? 1 : rnd(.94, 1.3), lift: rnd(-.8, .8) * H * (edge ? .25 : 1), spin: rnd(-3, 3) });
    }
    pieces.sort(() => Math.random() - .5);
    const draw = q => {                               // q: -1 off left, 0 covering, 1 off right
      clear();
      g.fillStyle = "#2a2119"; g.fillRect(q * D, 0, W, H);
      pieces.forEach(p => {
        g.save(); g.translate(p.x + q * D * p.k, p.y + q * q * p.lift); g.rotate(p.rot + q * p.spin);
        g.drawImage(p.im, -p.sz / 2, -p.sz / 2, p.sz, p.sz); g.restore();
      });
    };
    await play(410, t => draw(t - 1), t => 1 - Math.pow(1 - t, 1.5));
    await swap();
    await play(400, draw, t => Math.pow(t, 1.4));
    root.remove();
  }

  // 508 · two sheets of kraft paper shut, a strip of tape is slapped over the seam, then it all rips apart
  async function tapeRip(swap) {
    const root = layer("fx-rip");
    const pts = Array.from({ length: 27 }, (_, i) => [i / 26 * 100, 50 + rnd(-1.5, 1.5) + (i % 2 ? .7 : -.7)]);
    const line = (dy, rev) => (rev ? [...pts].reverse() : pts).map(([x, y]) => `${x.toFixed(2)}% ${(y + dy).toFixed(2)}%`).join(",");
    const strip = `<div class="rp-tape"><b>508</b><span>Vintage / Y2K</span><b>508</b></div>`;
    // the top sheet has a pale torn-fiber lip that tucks under the bottom one, so no gap shows at the seam
    root.innerHTML = `<div class="rp" style="clip-path:polygon(0 0,100% 0,${line(.9, true)})"><div class="rp-lip"></div><div class="rp-sheet" style="clip-path:polygon(0 0,100% 0,${line(0, true)})">${strip}</div></div>
      <div class="rp" style="clip-path:polygon(${line(0)},100% 100%,0 100%)"><div class="rp-sheet">${strip}</div></div>`;
    const [top, bot] = root.children, IN = "cubic-bezier(.5,0,.4,1)";
    top.animate([{ transform: "translateY(-54%)" }, { transform: "translateY(0)" }], { duration: 230, easing: IN, fill: "both" });
    bot.animate([{ transform: "translateY(54%)" }, { transform: "translateY(0)" }], { duration: 230, easing: IN, fill: "both" });
    await Promise.all([...root.querySelectorAll(".rp-tape")].map(el => done(el.animate(
      [{ clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)" }], { duration: 180, delay: 190, easing: "cubic-bezier(.3,.7,.3,1)", fill: "both" }))));
    await sleep(30);
    await swap();
    // the tear opens from the right, then both sheets let go
    const rip = (el, d) => done(el.animate([
      { transform: "translateY(0) rotate(0deg)", easing: "cubic-bezier(.3,.6,.5,1)" },
      { transform: `translateY(${d * 2}%) rotate(${d * 3}deg)`, offset: .3, easing: "cubic-bezier(.4,.2,.8,.8)" },
      { transform: `translateY(${d * 85}%) rotate(${d * 9}deg)` }], { duration: 400, fill: "both" }));
    top.style.transformOrigin = bot.style.transformOrigin = "0% 50%";
    await Promise.all([rip(top, -1), rip(bot, 1)]);
    root.remove();
  }

  // 508 · full rails of clothes run in from both sides, swing on their hangers, and run on out
  async function hangerSlide(swap) {
    const { W, H, root, g, clear } = board();
    const n = W < 760 ? 3 : 2, rh = H / n, s = rh * .88, D = W + s * .9;
    const rows = Array.from({ length: n }, (_, r) => {
      const list = [];
      for (let x = s * .1; x < W + s * .3; x += s * .56) list.push({ im: anyGarment(), x: x + rnd(-.05, .05) * s, a: rnd(.22, .42), k: rnd(1, 1.12) });
      return { y: r * rh, dir: r % 2 ? -1 : 1, list, bg: r % 2 ? "#d8c9a3" : "#e9dfbf" };
    });
    const draw = (q, swing) => {                      // q: 1 off to its own side, 0 covering, -1 off the other
      clear();
      rows.forEach(({ y, dir, list, bg }) => {
        const off = q * dir * D, rail = y + rh * .06;
        g.fillStyle = bg; g.fillRect(off, Math.floor(y), W, Math.ceil(rh) + 1);
        g.fillStyle = "#1d1914"; g.fillRect(off, rail - 3, W, 6);
        list.forEach(p => {
          g.save(); g.translate(p.x + off * p.k, rail); g.rotate(swing * dir * p.a);
          g.strokeStyle = "#1d1914"; g.lineWidth = Math.max(2, s * .011); g.lineCap = g.lineJoin = "round";
          g.beginPath(); g.arc(0, 0, s * .025, Math.PI, Math.PI * 2.5); g.lineTo(0, s * .06);
          g.moveTo(-s * .24, s * .15); g.lineTo(0, s * .06); g.lineTo(s * .24, s * .15); g.stroke();
          g.drawImage(p.im, -s / 2, s * .05, s, s); g.restore();
        });
      });
    };
    await play(410, t => { const e = 1 - Math.pow(1 - t, 1.5); draw(1 - e, Math.cos(t * Math.PI * 1.5) * (1 - t * .35)); }, linear);
    await swap();
    await play(420, t => draw(-Math.pow(t, 1.4), Math.sin(t * Math.PI * .8)), linear);
    root.remove();
  }

  // ================== BOTH RACKS (back to map / "all") ==================
  // Harrison's black half and Bao's paper half slam together on a slanted seam, then part again.
  async function racks(swap) {
    const root = layer("fx-racks");
    root.innerHTML = `<div class="rk rk-l"><b>732</b></div><div class="rk rk-r"><b>508</b></div><i class="rk-x">×</i>`;
    const [l, r, x] = root.children, IN = "cubic-bezier(.45,.05,.75,.7)", OUT = "cubic-bezier(.45,0,.4,1)";
    const slide = (el, d, from, to, dur, easing) => el.animate([{ transform: `translateX(${from * d}%)` }, { transform: `translateX(${to * d}%)` }], { duration: dur, easing, fill: "both" });
    slide(r, 1, 102, 0, 320, IN);
    await done(slide(l, -1, 102, 0, 320, IN));
    // impact: a short knock, and the × lands on the seam
    root.animate([{ translate: "0 0" }, { translate: "-5px 1px" }, { translate: "4px -1px" }, { translate: "0 0" }], { duration: 170, easing: "ease-out" });
    x.animate([{ transform: "translate(-50%,-50%) rotate(-90deg) scale(2)", opacity: 0 }, { transform: "translate(-50%,-50%) rotate(6deg) scale(.92)", opacity: 1, offset: .65 }, { transform: "translate(-50%,-50%)", opacity: 1 }],
      { duration: 260, easing: "cubic-bezier(.2,.8,.25,1)", fill: "both" });
    await sleep(330);
    await swap();
    x.animate([{ transform: "translate(-50%,-50%)", opacity: 1 }, { transform: "translate(-50%,-50%) rotate(90deg) scale(.4)", opacity: 0 }], { duration: 180, easing: "ease-in", fill: "forwards" });
    slide(r, 1, 0, 102, 520, OUT);
    await done(slide(l, -1, 0, 102, 520, OUT));
    root.remove();
  }

  // Hand-off: while a transition covers the screen, the page underneath holds its entrance (body.fx-hold),
  // and it starts the moment the cover begins to lift, so the store comes alive as it's revealed
  // instead of having finished its entrance unseen.
  let waiters = [];
  const holding = () => document.body.classList.contains("fx-hold");
  function release() {
    if (!holding()) return;
    document.body.classList.remove("fx-hold");
    const w = waiters; waiters = []; w.forEach(f => f());
  }
  const whenRevealed = () => holding() ? new Promise(r => waiters.push(r)) : Promise.resolve();

  // Full scenes are a greeting: each plays once per visit (this browser tab), then the side's quick ones take over.
  const pinDoor = (swap, label, side, fromMap) => door(swap, side, fromMap);
  const FULL = { "732": { cluster, nightcity, tag }, "508": { pile } };
  const QUICK = { "732": { door: pinDoor, boxSlam }, "508": { door: pinDoor, clothesToss, tapeRip, hangerSlide } };
  const NEEDS_STOCK = ["clothesToss", "hangerSlide"];

  const FULL_KEY = "dc_fx_full", LAST_KEY = "dc_fx_last";
  let played = [], last = "";
  try { played = JSON.parse(sessionStorage.getItem(FULL_KEY) || "[]"); last = sessionStorage.getItem(LAST_KEY) || ""; } catch (e) {}
  const remember = (key, v) => { try { sessionStorage.setItem(key, v); } catch (e) {} };
  const pick = list => list[(Math.random() * list.length) | 0];
  const fullLeft = side => Object.keys(FULL[side] || {}).filter(n => !played.includes(n));
  const isRepeat = side => !!FULL[side] && !fullLeft(side).length;   // true once this side is on its quick ones
  function next(side) {
    const left = fullLeft(side);
    if (left.length) {
      const name = pick(left);
      played.push(name); remember(FULL_KEY, JSON.stringify(played));
      return FULL[side][name];
    }
    const name = pick(Object.keys(QUICK[side]).filter(n => n !== last && (stocked() || !NEEDS_STOCK.includes(n))));
    last = name; remember(LAST_KEY, name);
    return QUICK[side][name];
  }

  const frame = () => new Promise(requestAnimationFrame);
  const shown = new Set();
  // resolves once `need` frames in a row come through on time (at most 300ms, so a slow phone never gets stuck behind the cover)
  async function drawn(need = 1) {
    const t0 = await frame();
    for (let last = t0, now, ok = 0; last - t0 < 300; last = now) { now = await frame(); ok = now - last < 24 ? ok + 1 : 0; if (ok >= need) return; }
  }

  let running = false;
  async function run(kind, swap, label, fromMap) {
    if (REDUCE || running) { swap(); return; }
    await perform(FULL[kind] ? next(kind) : racks, swap, label, kind, fromMap);
  }
  async function perform(fx, swap, ...args) {
    running = true;
    document.body.classList.add("fx-hold");
    // The cover holds still until the new page is really drawn, then the page's entrance and the reveal start together.
    // A fixed wait was too short whenever drawing the store took longer: the reveal froze half open.
    // The first time a page shows, its pieces are painted from scratch once they're let go, so hold on a little longer.
    const swapAndRelease = async () => {
      swap(); await drawn(); release();
      const page = document.body.dataset.theme || "", fresh = !shown.has(page);
      shown.add(page);
      await drawn(fresh ? 4 : 1);
      performance.mark("fx-open");   // the reveal starts here (read by the speed tests)
    };
    try { await fx(swapAndRelease, ...args); }
    catch (e) { console.error(e); document.querySelectorAll(".fx").forEach(n => n.remove()); swap(); }   // clear the cover first: never leave a stuck screen
    finally { running = false; release(); }
  }
  // plays one transition by name, for the local test page
  const _play = (side, name, swap, fromMap) => REDUCE || running ? swap()
    : perform((FULL[side] || {})[name] || (QUICK[side] || {})[name] || racks, swap, "", side, fromMap);

  // faint crosses for the band behind the featured piece on 732 and All
  function printURI(fill, line) {
    const x = `<g fill="${fill}" stroke="${line}" stroke-width="1.5" stroke-linejoin="round">${ARMS.map(([L, r]) => `<path d="${arm(L)}" transform="rotate(${r})"/>`).join("")}</g><circle r="8.2" fill="${fill}" stroke="${line}" stroke-width="1.5"/>`;
    return svgURI(`<svg xmlns="http://www.w3.org/2000/svg" width="116" height="152" viewBox="0 0 116 152"><g transform="translate(29 34) scale(.72)">${x}</g><g transform="translate(87 110) scale(.72)">${x}</g></svg>`);
  }
  window.DCFX = { printURI, run, isRepeat, whenRevealed, _play, _nightcity: nightcity, _tag: tag, cemURI: n => CEM_URI[n] || CEM_URI.white, CEM, CEM_NAMES, CROSS_RATIO };
})();
