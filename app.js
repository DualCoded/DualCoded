// dualcoded.supply storefront: map landing -> 732 / 508 / all -> item view.
(function () {
  const C = window.DC_CONFIG, SIDES = C.SIDES;
  const $ = s => document.querySelector(s);
  const IG_URL = `https://www.instagram.com/${C.INSTAGRAM}/`;
  const DM_URL = `https://ig.me/m/${C.INSTAGRAM}`;
  const REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let ITEMS = [];
  let view = "map";
  let modalOpen = false, modalPushed = false, busy = false;
  const st = { side: "all", cat: "All", size: "", q: "", sort: "new", brand: "" };
  let map = null;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Depop photo at a smaller size instead of the 1280px original: P4 210px, P5 320px, P6 480px, P1 640px, P7 960px. Other URLs pass through.
  const pic = (u, size) => String(u ?? "").replace(/(\/\/media-photos\.depop\.com\/.+\/)P0\.jpg(?=$|\?)/, `$1${size}.jpg`);
  // the piece with its background removed, if there is one for its current main photo (see cutouts.js)
  const cutFor = i => { const k = String(i.id).slice(0, 8), key = window.DC_CUTOUTS?.[k]; return key && i.status !== "sold" && i.photos?.[0]?.includes(key) ? `cutouts/${k}.webp` : ""; };
  const money = n => { const v = Number(n); return v ? "$" + (v % 1 ? v.toFixed(2) : v) : ""; };
  const avail = side => ITEMS.filter(i => i.status !== "sold" && (side === "all" || i.side === side));
  const isNew = i => i.created_at && (Date.now() - Date.parse(i.created_at)) < 7 * 864e5;
  // 732 hero: a taped-up "sold" counter sticker with a silver cross charm swinging off its corner.
  // Each piece sits in an .hc wrapper so it takes the scroll drift; the number is filled in by heroCounter().
  function clusterHTML() {
    return `<div class="hero-cluster hk-wrap" aria-hidden="true">
      <i class="hc" data-dx="-30" data-dy="10"><div class="hk"><span class="hk-n">&nbsp;</span><span class="hk-l">sold</span>
        <span class="hk-r"><em>★★★★★</em> <b class="hk-rate"></b></span><span class="hk-f">Ships from Holmdel NJ</span></div></i>
      <i class="hc" data-dx="60" data-dy="-50"><div class="hk-charm"><i class="hk-chain"></i><i class="hk-ring"></i><img src="${DCFX.cemURI("white")}" alt=""></div></i>
    </div>`;
  }
  // fills the counter once the shop stats are in; counts up the first time per hero render
  function heroCounter() {
    const n = document.querySelector("#hero .hk-n");
    if (!n || !STATS || n.dataset.done) return;
    n.dataset.done = "1";
    const total = soldOnline(STATS) + soldInPerson(), r = Number(STATS.rating);
    const rate = n.closest(".hk").querySelector(".hk-rate");
    rate.textContent = `${r.toFixed(1)} · ${STATS.reviews} reviews`;
    if (REDUCE) { n.textContent = total; return; }
    const t0 = performance.now() + 300, D = 1300;
    (function tick(now) {
      const k = Math.max(0, Math.min(1, (now - t0) / D));
      n.textContent = Math.round(total * (1 - Math.pow(1 - k, 4)));
      if (k < 1 && n.isConnected) requestAnimationFrame(tick);
    })(performance.now());
  }
  const hash = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return h; };

  for (const id of ["landIg", "headIg", "footIg"]) $("#" + id).href = IG_URL;
  $("#footDepop").href = C.DEPOP_SHOP;

  function theme(t) { document.body.dataset.theme = t; }

  // a piece's other side, for hovering and the featured spot (cutouts.js): { src, full, name, main }, or null
  const otherSide = i => {
    const k = String(i.id).slice(0, 8), o = cutFor(i) && window.DC_OTHER_SIDE?.[k], full = o && i.photos.find(p => p.includes(o[0]));
    return full ? { src: `cutouts/${k}-b.webp`, full, name: o[1], main: o[2] } : null;
  };

  // ======================= MAP =======================
  function buildMap() {
    const svg = d3.select("#map");
    const world = svg.append("g").attr("transform", "translate(0,0) scale(1)");
    const gWater = world.append("rect").attr("class", "water");
    const gStates = world.append("g");
    const gRoute = world.append("g");
    const gMarkers = world.append("g");

    const miles = Math.round(d3.geoDistance([SIDES["732"].lon, SIDES["732"].lat], [SIDES["508"].lon, SIDES["508"].lat]) * 3959);
    let proj, path, W, H, mobile, tight, heap, states = null, hovered = null;

    function layout(quiet) {
      W = innerWidth; H = innerHeight; mobile = W < 760;
      svg.attr("viewBox", `0 0 ${W} ${H}`);
      // from the bottom up: the bin's front, the heap of clothes, and the map in what's left
      const top = $(".land-copy").getBoundingClientRect().bottom, nav = $("#landSides").getBoundingClientRect(), foot = mobile ? nav.bottom + 14 : H;
      const lip = mobile ? 48 : 60, base = mobile ? nav.top - 8 - lip : foot - lip, high = mobile ? Math.max(140, Math.min(280, H * .3)) : Math.max(170, H * .38);
      heap = { base, high, low: mobile ? high * .84 : Math.max(90, Math.min(high * .74, base - nav.bottom - 22)), w: Math.min(W * (mobile ? .36 : .155), high * .78, 330) };
      $("#bin").style.cssText = `top:${base}px;--lip:${lip}px`;
      const low = base - high - 8;
      tight = mobile;   // phones: just the codes next to the pins
      const [x0, x1, y0] = mobile ? [46, W - 84, top + 30] : [Math.max(W * .4, nav.right + 150), W - 180, 96], slope = .73;   // slope: how much the way from 732 to 508 climbs
      let dx = x1 - x0;
      while (dx > 60 && y0 + slope * dx + (mobile ? 22 : 80) > low) dx -= 4;
      [gMarkers, gRoute].forEach(g => g.style("visibility", dx < 84 ? "hidden" : null));
      const spare = Math.max(0, low - (y0 + slope * dx + (mobile ? 22 : 80))), l = x0 + (x1 - x0 - dx) / 2, t = y0 + spare * .5;
      proj = d3.geoMercator().fitExtent([[l, t], [l + dx, t + slope * dx]], { type: "MultiPoint", coordinates: ["732", "508"].map(k => [SIDES[k].lon, SIDES[k].lat]) });
      path = d3.geoPath(proj);
      render();
      if (ITEMS.length && !quiet) justIn(null);
    }

    const ends = () => ["732", "508"].map(k => proj([SIDES[k].lon, SIDES[k].lat]));

    function render() {
      gWater.attr("x", -W * 10).attr("y", -H * 10).attr("width", W * 21).attr("height", H * 21);
      if (states) {
        // only the states near the screen: the zoom redraws every one of them, each frame
        const near = states.filter(d => { const [[x0, y0], [x1, y1]] = path.bounds(d); return x1 > -W * .15 && x0 < W * 1.15 && y1 > -H * .15 && y0 < H * 1.15; });
        gStates.selectAll("path").data(near, d => d.id).join("path")
          .attr("class", d => "state" + (d.id === "25" || d.id === "34" ? " home" : "")).attr("d", path);
      }

      const [a, b] = ends(), dx = b[0] - a[0], dy = b[1] - a[1], cx = (a[0] + b[0]) / 2 + dy * .22, cy = (a[1] + b[1]) / 2 - dx * .22;
      gRoute.selectAll("path").data([0]).join("path").attr("class", "route").attr("d", `M${a[0]},${a[1]} Q${cx},${cy} ${b[0]},${b[1]}`);
      gRoute.selectAll("text").data([0]).join("text").attr("class", "route-lbl").attr("text-anchor", "middle")
        .attr("x", (a[0] + b[0]) / 2 + dx * .16).attr("y", (a[1] + b[1]) / 2 + 18).text(`${miles} miles apart`).style("display", dx < 180 ? "none" : null);

      const code = tight ? 34 : mobile ? 54 : 76;
      gMarkers.selectAll("g.marker").data(["732", "508"], d => d).join(enter => {
        const g = enter.append("g").attr("class", "marker").attr("tabindex", 0).attr("role", "button")
          .attr("aria-label", d => `${d}: ${SIDES[d].owner}, ${SIDES[d].name}`);
        const inner = g.append("g").attr("class", "marker-in").style("animation-delay", (d, i) => (.35 + i * .18) + "s");
        inner.append("circle").attr("class", "hit").attr("r", 46);
        inner.append("rect").attr("class", "hit");
        inner.each(function (d) {
          const el = d3.select(this);
          // live radar pings behind the pin (three staggered rings, CSS-animated)
          const rings = el.append("g").attr("class", "rings").attr("aria-hidden", "true");
          ["", " d2", " d3"].forEach(k => rings.append("circle").attr("class", `ring r${d}${k}`).attr("r", 8));
          if (d === "732") {
            el.append("image").attr("class", "pin").attr("href", DCFX.cemURI("white")).attr("x", -14).attr("y", -14).attr("width", 28).attr("height", 37);
          }
          else {
            const p = el.append("g").attr("class", "pin");
            p.append("path").attr("d", "M-9,-13 L9,-13 L9,9 L0,16 L-9,9 Z").attr("fill", "#e9dfbf").attr("stroke", "#1d1914").attr("stroke-width", 1).attr("transform", "rotate(180)");
            p.append("circle").attr("cx", 0).attr("cy", 8).attr("r", 2.2).attr("fill", "#0b0b0b");
            p.append("text").attr("x", 0).attr("y", 1).attr("text-anchor", "middle").attr("font-family", "Permanent Marker").attr("font-size", 9).attr("fill", "#1d1914").text("$");
          }
        });
        const lbl = inner.append("g").attr("class", "lbl");
        lbl.append("text").attr("class", "code").text(d => d);
        lbl.append("text").attr("class", "who");
        lbl.append("text").attr("class", "what").text(d => d === "732" ? "Streetwear, artist merch" : "Vintage, Y2K, workwear");
        lbl.append("text").attr("class", "go").attr("fill", d => d === "508" ? "#d9894a" : "#e6e6e6").text(d => `Enter ${d} →`);
        g.on("mouseenter", (e, d) => hover(d)).on("mouseleave", () => hover(null))
          .on("click", (e, d) => pickSide(d))
          .on("keydown", (e, d) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickSide(d); } });
        return g;
      }).attr("transform", d => `translate(${proj([SIDES[d].lon, SIDES[d].lat])})`)
        .each(function (d) {
          const g = d3.select(this);
          let anchor, x, y;
          if (tight) { anchor = "start"; x = d === "508" ? 22 : -16; y = d === "508" ? 12 : -26; }
          else if (mobile) { anchor = d === "508" ? "end" : "start"; x = d === "508" ? 24 : -34; y = -62; }
          else if (d === "508") { anchor = "start"; x = 30; y = 26; }
          else { anchor = "end"; x = -30; y = 26; }
          g.selectAll(".lbl text").attr("text-anchor", anchor).attr("x", x);
          g.select(".code").attr("y", y).style("font-size", code + "px");
          // the whole label can be tapped, not just the pin and the ink of the digits
          const [hx, hy, hw, hh] = tight ? (d === "508" ? [-30, -30, 108, 60] : [-30, -62, 84, 92]) : d === "508" ? [-30, -40, 200, 134] : [-190, -40, 220, 134];
          g.select("rect.hit").attr("x", hx).attr("y", hy).attr("width", hw).attr("height", hh);
          g.select(".who").text(mobile ? SIDES[d].place : `${SIDES[d].owner} · ${SIDES[d].place}`).attr("y", y + 22).style("display", tight ? "none" : null);
          g.select(".what").attr("y", y + 40);
          g.select(".go").attr("y", y + 62).style("display", mobile ? "none" : null);
          g.select(".what").style("display", mobile ? "none" : null);
        });
    }

    function hover(side) {
      hovered = side;
      gStates.selectAll("path").classed("hot-508", d => side === "508" && d.id === "25").classed("hot-732", d => side === "732" && d.id === "34");
    }

    // ---- The bins: every piece for sale in one heap. Push it around with the mouse, grab a piece and toss it, tap one to open
    //      it, or Dig to turn the heap over. Pieces are picked by their real outline, not their picture's box. ----
    const strip = $("#landNew"), digBtn = $("#binDig");
    let turn = 0, bits = [], seats = [], nTop = 0, raf = 0, last = 0, held = null, over = null, mouse = null;
    const DPR = Math.min(2, devicePixelRatio || 1), PAD = 24;
    // the picture with its shadow already in it: moving a heap of live CSS shadows is what would make this lag
    const BAKED = {};   // kept for the next time the map opens
    function bake(im, w, dark) {
      const had = BAKED[im.src]; if (had?.w === w) return had.cv;
      const cv = document.createElement("canvas"), g = cv.getContext("2d", { willReadFrequently: true }), h = w * 1.25;   // drawn right here, not all at once when first shown
      cv.width = (w + PAD * 2) * DPR; cv.height = (h + PAD * 2) * DPR; g.scale(DPR, DPR);
      g.imageSmoothingQuality = "high";
      if (dark) { g.shadowColor = "rgba(255,255,255,.5)"; g.shadowBlur = 2.5 * DPR; g.drawImage(im, PAD, PAD, w, h); }   // a thin lit edge
      g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 13 * DPR; g.shadowOffsetY = 6 * DPR; g.drawImage(im, PAD, PAD, w, h);
      cv.style.cssText = `position:absolute;left:${-PAD}px;top:${-PAD}px;width:${w + PAD * 2}px;height:${h + PAD * 2}px`;
      BAKED[im.src] = { w, cv }; return cv;
    }
    // where pieces can lie, from the back row (top of the heap) to the front row (half behind the bin's edge)
    function makeSeats(count) {
      const { base, high, low, w } = heap, h = w * 1.25;
      let s = 20; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, out = [];
      let rows = [.84, .76, .62].map(k => Math.ceil(W / (w * k)));
      const all = rows.reduce((a, b) => a + b); if (all > count) { rows = rows.map(r => Math.floor(r * count / all)); rows[2] += count - rows.reduce((a, b) => a + b); }
      rows.forEach((c, r) => {
        for (let k = 0; k < c; k++) {
          const t = (k + .5 + (rnd() - .5) * .5) / c, x = W * (-.02 + 1.04 * t), tall = mobile ? low + (high - low) * Math.sin(Math.PI * t) : low + (high - low) * t;
          const back = base - tall + h * .4, front = base - h * .16;
          out.push({ x, y: Math.min(front, back + (front - back) * r / 2) + (rnd() - .5) * h * .1, r: (rnd() - .5) * 58, row: r });
        }
      });
      nTop = rows[2]; return out;
    }
    const surface = x => { const t = Math.max(0, Math.min(1, x / W)), l = heap; return l.base - (mobile ? l.low : l.low + (l.high - l.low) * t) + l.w * .5; };
    function seat(p, n) {   // n: place in the heap, 0 = deepest; the ones without a seat wait down in the bin
      const s = seats[n - (bits.length - seats.length)]; p.n = n; p.in = !!s;
      p.home = s ? { ...s } : { x: p.x || W / 2, y: heap.base + heap.w, r: 0 };
      p.el.tabIndex = s ? 0 : -1; p.el.classList.toggle("show", !!s && s.row === 2 && n % 3 === 0);
    }
    const put = p => { p.el.style.transform = `translate3d(${(p.x - heap.w / 2).toFixed(1)}px,${(p.y - heap.w * .625).toFixed(1)}px,0) scale(${p.s.toFixed(3)})`; p.ci.style.setProperty("--tilt", p.r.toFixed(2) + "deg"); };
    const lift = () => held || over;
    function goal(p) {
      if (p === held) return { x: held.gx, y: held.gy, r: Math.max(-28, Math.min(28, p.vx * .02)) + p.home.r * .3, s: 1.1 };
      const h = p.home;
      if (p === over) return { x: h.x, y: h.y - heap.w * (h.row === 2 ? .3 : .22), r: h.r * .25, s: 1.1 };
      let { x, y } = h;
      if (mouse && p.in) { const dx = x - mouse.x, dy = y - mouse.y, d = Math.hypot(dx, dy) || 1, R = heap.w * 1.15; if (d < R) { const k = (1 - d / R) * heap.w * .16; x += dx / d * k; y += dy / d * k * .6; } }
      return { x, y, r: h.r, s: 1 };
    }
    function tick(now) {
      let dt = Math.min(.034, (now - last) / 1000 || .016), busyBits = 0; last = now;
      for (const p of bits) {
        if (p.wait > 0) { p.wait -= dt; busyBits++; continue; }
        const g = goal(p), k = p === held ? 900 : 190, c = p === held ? 52 : 21;
        for (let n = 0; n < 2; n++) {
          const h = dt / 2;
          p.vx += (k * (g.x - p.x) - c * p.vx) * h; p.vy += (k * (g.y - p.y) - c * p.vy) * h; p.vr += (150 * (g.r - p.r) - 15 * p.vr) * h; p.vs += (320 * (g.s - p.s) - 30 * p.vs) * h;
          p.x += p.vx * h; p.y += p.vy * h; p.r += p.vr * h; p.s += p.vs * h;
        }
        const moving = Math.abs(p.vx) + Math.abs(p.vy) > 3 || Math.abs(p.vr) > 2 || Math.abs(g.x - p.x) + Math.abs(g.y - p.y) > .6 || Math.abs(g.s - p.s) > .004;
        if (moving) { busyBits++; p.still = false; p.el.style.visibility = ""; put(p); }
        else if (!p.still) { p.still = true; Object.assign(p, g, { vx: 0, vy: 0, vr: 0, vs: 0 }); put(p); if (!p.in) p.el.style.visibility = "hidden"; }
        if (p.nextZ != null && p.vy >= 0) { p.el.style.zIndex = p.nextZ; p.nextZ = null; }   // sinks in or comes up at the top of its hop
      }
      raf = busyBits || held ? requestAnimationFrame(tick) : 0;
    }
    function wake() {
      if (REDUCE) { bits.forEach(p => { Object.assign(p, goal(p), { vx: 0, vy: 0, vr: 0, vs: 0 }); if (p.nextZ != null) { p.el.style.zIndex = p.nextZ; p.nextZ = null; } p.el.style.visibility = p.in ? "" : "hidden"; put(p); }); return; }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }
    function hit(x, y) {
      let best = null, z = -1;
      for (const p of bits) {
        if (!p.in || p.wait > 0) continue;
        const at = o => {
          const a = -o.r * Math.PI / 180, dx = (x - o.x) / o.s, dy = (y - o.y) / o.s, u = (dx * Math.cos(a) - dy * Math.sin(a)) / heap.w + .5, v = (dx * Math.sin(a) + dy * Math.cos(a)) / (heap.w * 1.25) + .5;
          return u >= 0 && u < 1 && v >= 0 && v < 1 && (!p.mask || p.mask[(v * 100 | 0) * 80 + (u * 80 | 0)]);
        };
        // the lifted piece also counts where it was lying, so it doesn't flicker as it rises
        if (at(p) || (p === over && at({ ...p.home, s: 1 }))) { const q = p === over ? 1e4 : p.n; if (q > z) { z = q; best = p; } }
      }
      return best;
    }
    // the bin's empty air lies over the 732 pin: what isn't a piece goes through to the map
    const pinAt = (x, y) => document.elementsFromPoint(x, y).map(e => e.closest(".marker")).find(Boolean);
    let pinned = null, onPiece = false;
    function setPin(m) {
      if (m === pinned) return;
      pinned?.classList.remove("hot"); pinned = m || null; pinned?.classList.add("hot");
      hover(m ? d3.select(m).datum() : null); if (!over) strip.style.cursor = m ? "pointer" : "";
    }
    function setOver(p) {
      if (p === over) return;
      if (over) { over.el.classList.remove("up"); over.el.style.zIndex = over.n; }
      over = p; if (p) { p.el.classList.add("up"); p.el.style.zIndex = 900; }
      strip.style.cursor = p ? "grab" : "";
    }
    const drop = () => { mouse = null; setOver(null); wake(); };
    strip.addEventListener("pointermove", e => {
      if (held) {
        held.gx = e.clientX - held.ox; held.gy = e.clientY - held.oy;
        if (Math.hypot(e.clientX - held.sx, e.clientY - held.sy) > 7) held.moved = true;
        mouse = { x: e.clientX, y: e.clientY };
      } else if (e.pointerType === "mouse") { mouse = { x: e.clientX, y: e.clientY }; setOver(hit(e.clientX, e.clientY)); setPin(over ? null : pinAt(e.clientX, e.clientY)); }
      wake();
    });
    strip.addEventListener("pointerleave", () => { setPin(null); if (!held) drop(); });
    strip.addEventListener("pointerdown", e => {
      if (e.button || held || busy) return;
      const p = hit(e.clientX, e.clientY); onPiece = !!p; if (!p) return;
      e.preventDefault(); try { strip.setPointerCapture(e.pointerId); } catch (err) {}
      setOver(p); held = Object.assign(p, { ox: e.clientX - p.x, oy: e.clientY - p.y, gx: p.x, gy: p.y, sx: e.clientX, sy: e.clientY, moved: false });
      strip.style.cursor = "grabbing"; wake();
    });
    const letGo = e => {
      if (!held) return;
      const p = held; held = null; strip.style.cursor = "";
      if (!p.moved) { if (e.type === "pointerup") openItemNav(p.i.id, p.el); drop(); return; }
      // it lands where it was thrown, on top of the heap
      const x = Math.max(heap.w * .3, Math.min(W - heap.w * .3, p.x + p.vx * .16));
      const rest = bits.filter(b => b !== p).sort((a, b) => a.n - b.n); rest.push(p); rest.forEach((b, n) => { b.n = n; if (b !== p) b.el.style.zIndex = n; });
      p.home = { x, y: Math.max(surface(x), Math.min(heap.base - heap.w * .3, p.y + p.vy * .05)), r: Math.max(-40, Math.min(40, p.r + p.vx * .012)), row: 2 };
      p.el.classList.add("show"); over = p; drop();
    };
    strip.addEventListener("pointerup", letGo); strip.addEventListener("pointercancel", letGo);
    strip.addEventListener("click", e => {   // keyboard (Enter on a focused piece); the mouse and fingers go through the outlines above
      const el = e.target.closest(".ln");
      if (!el && !onPiece) { const m = pinAt(e.clientX, e.clientY); if (m) { setPin(null); pickSide(d3.select(m).datum()); } return; }
      if (!el || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); openItemNav(el.dataset.id, el);
    });
    strip.addEventListener("focusin", e => { const p = bits.find(b => b.el === e.target); if (p && p.el.matches(":focus-visible")) { setOver(p); wake(); } });
    strip.addEventListener("focusout", drop);
    // Dig: the top layer goes to the bottom of the bin and everything under it comes up
    function dig() {
      if (!bits.length || held) return;
      setOver(null);
      const deep = bits.slice().sort((a, b) => a.n - b.n), up = deep.splice(deep.length - nTop, nTop);
      [...up, ...deep].forEach((p, n) => {
        const top = up.includes(p), was = p.in;
        seat(p, n); if (!was && p.in) { p.x = p.home.x; p.y = heap.base + heap.w * .7; p.still = false; }
        p.nextZ = n; if (!was) { p.el.style.zIndex = n; p.nextZ = null; }
        if (was || p.in) { p.vy -= (top ? 1500 : 700) * (.7 + Math.random() * .6) * Math.min(1, heap.w / 200); p.vx += (Math.random() - .5) * (top ? 1500 : 500); p.vr += (Math.random() - .5) * 420; p.wait = REDUCE ? 0 : Math.random() * .09; }
      });
      wake();
    }
    digBtn.addEventListener("click", dig);

    function emptyBin() { turn++; cancelAnimationFrame(raf); raf = 0; held = over = mouse = null; bits = []; strip.innerHTML = ""; }
    async function justIn(delay) {   // delay: ms before they start dropping in; null = place without animating
      emptyBin(); const mine = turn;
      const all = avail("all").filter(i => i.status !== "hold" && cutFor(i)).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)).slice(0, 48);
      seats = makeSeats(all.length);
      strip.style.cssText = `top:0;height:${heap.base}px;clip-path:polygon(0 ${heap.base - heap.high - heap.w * .5}px, 100% ${heap.base - heap.high - heap.w * .5}px, 100% 100%, 0 100%)`;
      const got = (await Promise.all(all.map(async i => {
        const im = new Image(); im.src = cutFor(i);
        const m = await Promise.race([Promise.all([measure(cutFor(i)), im.decode()]).then(r => r[0], () => null), new Promise(r => setTimeout(r, 6000, null))]);
        return m && { i, im, m };
      }))).filter(Boolean);
      if (mine !== turn || !got.length) return;
      seats = makeSeats(got.length);
      // newest on top, with a dark piece after every two bright ones so they set each other off
      const dark = got.filter(p => p.m.sinks), bright = got.filter(p => !p.m.sinks), deep = [];
      while (dark.length || bright.length) deep.unshift(...bright.splice(0, 2), ...dark.splice(0, 1));
      // a couple of pictures per frame, so preparing them never freezes the page
      for (let n = 0, t = performance.now(); n < deep.length; n++) {
        bake(deep[n].im, heap.w, deep[n].m.sinks);
        if (performance.now() - t > 7) { await new Promise(r => { requestAnimationFrame(r); setTimeout(r, 60); }); t = performance.now(); if (mine !== turn) return; }
      }
      // let the page finish starting up (six smooth frames in a row, a second at most), or the first drop would stutter
      if (delay != null && !REDUCE) {
        for (let calm = 0, t0 = performance.now(), t = t0; calm < 6 && t - t0 < 1000;) { await new Promise(r => { requestAnimationFrame(r); setTimeout(r, 120); }); const n = performance.now(); calm = n - t < 30 ? calm + 1 : 0; t = n; }
        if (mine !== turn) return;
      }
      const frag = document.createDocumentFragment();
      bits = deep.map(({ i, im, m }) => {
        const el = document.createElement("a"); el.className = "ln"; el.dataset.id = i.id; el.dataset.side = i.side; el.href = "#/i/" + shortId(i.id);
        el.setAttribute("aria-label", `${i.title}, ${money(i.price)}`); el.draggable = false; el.style.width = heap.w + "px"; el.style.setProperty("--tag", Math.max(12, Math.min(20, heap.w * .1)) + "px");
        el.innerHTML = `<span class="card-img cut"><img src="${cutFor(i)}" alt="" draggable="false"></span><b class="ln-tag">${money(i.price)}</b>`;
        const ci = el.firstElementChild; ci.prepend(bake(im, heap.w, m.sinks)); frag.append(el);
        return { i, el, ci, mask: m.mask, vx: 0, vy: 0, vr: 0, vs: 0, s: 1, x: 0, y: 0, r: 0 };
      });
      const drops = delay != null && !REDUCE;
      bits.forEach((p, n) => {
        seat(p, n); p.el.style.zIndex = n;
        Object.assign(p, p.home, { s: 1, still: false });
        if (drops && p.in) { p.y = heap.base - heap.high - heap.w * 1.6 - Math.random() * 200; p.r += (Math.random() - .5) * 120; p.vy = 500; p.wait = delay / 1000 + (n - bits.length + seats.length) * .022; }
        if (!p.in || (drops && p.in)) p.el.style.visibility = "hidden";
        put(p);
      });
      strip.append(frag); wake();
    }

    // Labels and pings step out of the picture while the camera moves: laying out text again at every zoom step is what
    // made the zoom stutter. They fade first, then leave the drawing until the camera is back.
    const soft = () => [gMarkers.selectAll(".lbl"), gMarkers.selectAll(".rings"), gRoute];
    let away = 0, cam = null;
    // The camera move itself is drawn on one canvas under the (then empty) SVG: zooming the SVG made the browser lay out
    // every state outline again on each frame.
    const pinImg = new Image(); pinImg.src = DCFX.cemURI("white");
    const solid = () => [gWater, gStates, gMarkers.selectAll(".pin")];
    function camera(side, from, to, dur, ease, go) {
      const cv = cam?.cv || document.createElement("canvas"), g = cv.getContext("2d"), k = Math.min(2, devicePixelRatio || 1);
      cam?.stop();
      cv.width = Math.round(W * k); cv.height = Math.round(H * k);
      cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
      const [x, y] = proj([SIDES[side].lon, SIDES[side].lat]);
      const COL = { "732": ["#222", "#9a9a9a"], "508": ["#2a1d12", "#c8742a"] }, HOME = { "34": "732", "25": "508" };
      const shapes = gStates.selectAll("path").data().map(d => {
        const h = HOME[d.id];
        return { p: new Path2D(path(d)), top: h ? 1 : 0, c: h === side ? COL[h] : h ? ["#191919", "#3a3a3a"] : ["#151515", "#2f2f2f"] };
      }).sort((a, b) => a.top - b.top);
      const pins = ["732", "508"].map(s => [s, proj([SIDES[s].lon, SIDES[s].lat])]);
      const flag = new Path2D("M9,13 L-9,13 L-9,-9 L0,-16 L9,-9 Z");
      const draw = t => {
        const z = from + (to - from) * t, f = (z - 1) / 6;   // f: 0 = whole map, 1 = on the pin
        const tx = (W / 2 - 7 * x) * f, ty = (H / 2 - 7 * y) * f;
        g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#0b0b0b"; g.fillRect(0, 0, cv.width, cv.height);
        g.setTransform(k * z, 0, 0, k * z, k * tx, k * ty); g.lineWidth = .8 / z;
        for (const s of shapes) { g.fillStyle = s.c[0]; g.strokeStyle = s.c[1]; g.fill(s.p); g.stroke(s.p); }
        for (const [s, [px, py]] of pins) {
          g.save(); g.translate(px, py);
          if (s === "732") { if (pinImg.complete && pinImg.naturalWidth) g.drawImage(pinImg, -14, -14, 28, 37); }
          else {
            g.fillStyle = "#e9dfbf"; g.strokeStyle = "#1d1914"; g.lineWidth = 1; g.fill(flag); g.stroke(flag);
            g.fillStyle = "#0b0b0b"; g.beginPath(); g.arc(0, 8, 2.2, 0, 7); g.fill();
            g.fillStyle = "#1d1914"; g.font = '9px "Permanent Marker"'; g.textAlign = "center"; g.fillText("$", 0, 1);
          }
          g.restore();
        }
      };
      let on = true;
      cam = { cv, stop: () => { on = false; } };
      draw(0);
      if (!cv.isConnected) svg.node().before(cv);
      solid().forEach(s => s.style("visibility", "hidden"));
      return new Promise(res => {
        let t0 = 0;
        const f = now => { t0 = t0 || now; const t = Math.min(1, (now - t0) / dur); if (!on) return res(); draw(ease(t)); t < 1 ? requestAnimationFrame(f) : res(); };
        Promise.resolve(go).then(() => requestAnimationFrame(f));
      });
    }
    function cameraOff() { solid().forEach(s => s.style("visibility", null)); if (cam) { cam.stop(); cam.cv.remove(); cam = null; } }

    async function zoomIn(side) {
      hover(null);
      soft().forEach(s => s.transition().duration(REDUCE ? 280 : 130).style("opacity", 0));
      clearTimeout(away); if (!REDUCE) away = setTimeout(() => soft().forEach(s => s.style("display", "none")), 140);
      gStates.selectAll("path").classed("hot-508", d => side === "508" && d.id === "25").classed("hot-732", d => side === "732" && d.id === "34");
      if (REDUCE) return;
      await camera(side, 1, 7, 720, d3.easeCubicInOut);
    }

    // go: the map gets ready right away (behind the transition) and the camera leaves once this resolves
    async function zoomOut(fromSide, go) {
      emptyBin(); layout(true);   // the clothes come back once the camera has landed
      gStates.selectAll("path").classed("hot-508", false).classed("hot-732", false);
      clearTimeout(away);
      if (SIDES[fromSide] && !REDUCE) {
        soft().forEach(s => s.interrupt().style("opacity", 0).style("display", "none"));
        await camera(fromSide, 7, 1, 800, d3.easeCubicOut, go);
      }
      cameraOff();
      soft().forEach(s => s.style("display", null).transition().duration(400).style("opacity", 1));
      justIn(100);
    }

    layout();
    let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (view === "map") layout(); }, 150); });
    fetch("https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json").then(r => r.json())
      .then(us => { states = topojson.feature(us, us.objects.states).features; render(); }).catch(() => {});
    return { zoomIn, zoomOut, justIn };
  }

  $("#landSides").addEventListener("click", e => {
    const b = e.target.closest("a"); if (!b || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); pickSide(b.dataset.side);
  });

  // ======================= NAVIGATION =======================
  const fxLabel = s => s === "732" ? "Streetwear" : s === "508" ? "Vintage / Y2K" : "Everything";

  async function pickSide(side) {
    if (busy) return; busy = true;
    try {
      $("#landing").classList.add("leaving");
      // the transition starts while the camera is still pushing in, so the map never stops and waits
      if (side !== "all") { const z = map.zoomIn(side); await (REDUCE ? z : new Promise(r => setTimeout(r, DCFX.isRepeat(side) ? 660 : 520))); }
      await DCFX.run(side, () => { history.pushState(null, "", "#/" + side); showStore(side); }, fxLabel(side), true);
    } finally { busy = false; }
  }

  function showStore(side) {
    view = "store";
    $("#landing").classList.remove("is-active");
    $("#store").classList.add("is-active");
    setSide(side, true);
    scrollTo(0, 0);
  }

  async function backToMap() {
    if (busy) return; busy = true;
    const from = st.side;
    let open, zoom;
    const opened = new Promise(r => { open = r; });
    try {
      await DCFX.run("wipe", () => {
        view = "map"; theme("map");
        $("#store").classList.remove("is-active");
        $("#landing").classList.add("is-active");
        $("#landing").classList.remove("leaving");
        zoom = map.zoomOut(from, opened);
      }, "508 × 732");
      open();
      await zoom;
    } finally { open(); busy = false; }
  }
  $("#toMap").addEventListener("click", () => { history.pushState(null, "", "#/"); backToMap(); });

  async function switchSide(side) {
    if (busy || side === st.side) return; busy = true;
    try { await DCFX.run(side === "all" ? "wipe" : side, () => { setSide(side); scrollTo(0, 0); }, fxLabel(side)); }
    finally { busy = false; }
  }
  $("#switch").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b || b.dataset.side === st.side) return;
    history.pushState(null, "", "#/" + b.dataset.side);
    switchSide(b.dataset.side);
  });

  // ======================= STORE =======================
  // ---- brand chips: counts from the item's brand + title; "always" brands show dimmed at 0 ----
  const BRANDS = Object.fromEntries(Object.entries(C.BRANDS || {}).map(([s, list]) =>
    [s, list.map(([name, pat, always]) => ({ name, re: new RegExp(pat, "i"), always: !!always, side: s }))]));
  const brandText = i => `${i.brand || ""} ${i.title || ""}`;
  // the brand chips a piece falls under: the set ones for its side (config.js), or else its own brand, so every piece has one
  function chipsOf(i) {
    const own = String(i.brand || "").trim(), set = (BRANDS[i.side] || []).filter(b => b.re.test(brandText(i))).map(b => b.name);
    return set.length ? set : [own || "Unbranded"];
  }
  function brandsFor(side) {
    const n = new Map(), defs = side === "all" ? [...(BRANDS["732"] || []), ...(BRANDS["508"] || [])] : (BRANDS[side] || []);
    defs.forEach(b => { if (b.always && side !== "all") n.set(b.name, 0); });
    avail(side).forEach(i => chipsOf(i).forEach(c => n.set(c, (n.get(c) || 0) + 1)));
    const at = name => { const k = defs.findIndex(b => b.name === name); return k < 0 ? 999 : k; };
    return [...n].map(([name, n]) => ({ name, n })).sort((a, b) => (b.n > 0) - (a.n > 0) || at(a.name) - at(b.name) || b.n - a.n);   // in stock first, the ones at 0 go last
  }
  const promise = side => side === "all" ? `${C.PROMISE["732"]} · ${C.PROMISE["508"].toLowerCase()}` : C.PROMISE[side];

  function heroHTML(side) {
    const line = who => `<div class="hero-line"><p class="hero-who">${who}</p><p class="hero-promise"><i aria-hidden="true">✓</i>${esc(promise(side))}</p></div>`;
    const from = s => `<b>${esc(SIDES[s].owner)}</b> · ${esc(SIDES[s].place)}`;
    if (side === "732") return `<div class="hero-732">
        ${clusterHTML()}
        <div class="ht"><h1 class="hero-title">Streetwear</h1></div>${line(from("732"))}</div>`;
    if (side === "508") return `<div class="hero-508">
        <span class="hero-tape">508</span>
        <div class="ht"><h1 class="hero-title"><span class="hw">Vintage /</span> <span class="hw">Y2K</span></h1></div>${line(from("508"))}</div>`;
    return `<div class="hero-all">
        <div class="ht"><h1 class="hero-title"><b class="hl">732</b> <span>×</span> <b class="hr">508</b></h1></div>${line(`<b>${esc(SIDES["732"].owner)}</b> + <b>${esc(SIDES["508"].owner)}</b>`)}</div>`;
  }

  // The chrome title and the charm cost the graphics chip a fifth of a second the first time they are drawn, which used to
  // land right on the reveal. Draw them once behind the map while the page is still loading.
  function warmHero() {
    if (REDUCE || view !== "map") return;
    const w = document.createElement("div");
    w.setAttribute("aria-hidden", "true"); w.inert = true;
    w.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none";
    w.innerHTML = `<section class="hero">${heroHTML("732")}</section>`;
    $("#landing").prepend(w);
    setTimeout(() => w.remove(), 900);
  }

  function setSide(side, force) {
    if (!force && side === st.side) return;
    st.side = side; st.cat = "All"; st.size = ""; st.q = ""; st.brand = ""; st.sort = "new"; $("#search").value = ""; $("#sort").value = "new"; filterPanel(false);
    theme(side);
    document.querySelectorAll("#switch button").forEach(b => b.classList.toggle("on", b.dataset.side === side));
    moveBar();
    const hero = $("#hero");
    hero.innerHTML = heroHTML(side);
    hero.classList.remove("anim"); void hero.offsetWidth; hero.classList.add("anim");
    setupHeroScroll();
    heroCounter();
    buildFilters(); renderGrid(); renderSold(); playJustSold();
  }

  // ---- scroll-linked hero: the title sinks back slower than the page, the 732 crosses drift apart and fade ----
  let heroFX = null, heroTick = false;
  function setupHeroScroll() {
    const hero = $("#hero");
    heroFX = { hero, ht: hero.querySelector(".ht"),
      hcs: [...hero.querySelectorAll(".hc")].map((el, i) => ({ el, i, dx: +el.dataset.dx || 0, dy: +el.dataset.dy || 0 })) };
    heroScroll();
  }
  function heroScroll() {
    heroTick = false;
    if (!heroFX || REDUCE || view !== "store") return;
    const { hero, ht, hcs } = heroFX;
    const p = Math.min(1, Math.max(0, scrollY / Math.max(1, hero.offsetHeight * .9)));
    const e = 1 - (1 - p) * (1 - p);
    if (ht) { ht.style.transform = e ? `translate3d(0,${(e * 50).toFixed(1)}px,0) scale(${(1 - e * .12).toFixed(4)})` : ""; ht.style.opacity = e ? (1 - e * .35).toFixed(3) : ""; }
    hcs.forEach(({ el, i, dx, dy }) => {
      if (!e) { el.style.transform = ""; el.style.opacity = ""; return; }
      const s = e * 1.6;
      el.style.transform = `translate3d(${(dx * s).toFixed(1)}px,${(dy * s - e * 40).toFixed(1)}px,0) rotate(${(e * (i % 2 ? 24 : -24)).toFixed(1)}deg) scale(${(1 - e * .25).toFixed(3)})`;
      el.style.opacity = Math.max(0, 1 - e * 1.1).toFixed(3);
    });
  }
  addEventListener("scroll", () => { if (!heroTick && heroFX && view === "store") { heroTick = true; requestAnimationFrame(heroScroll); } }, { passive: true });

  function moveBar() {
    const on = document.querySelector("#switch button.on"), bar = $("#switchBar");
    if (!on) return;
    bar.style.width = on.offsetWidth + "px";
    bar.style.transform = `translateX(${on.offsetLeft}px)`;
  }
  addEventListener("resize", moveBar);

  // ---- sizes: sellers type them freely ("Kids Large (10-12) Women’s Small"), so the filter groups them into simple
  //      ones. A piece can sit in more than one group; its own page keeps the full text. ----
  const LETTER = { xxs: "XS", xs: "XS", "x-small": "XS", "extra small": "XS", small: "S", s: "S", medium: "M", med: "M", m: "M", large: "L", l: "L",
    "x-large": "XL", "extra large": "XL", xl: "XL", "xx-large": "XXL+", xxl: "XXL+", "2xl": "XXL+", xxxl: "XXL+", "3xl": "XXL+" };
  const LETTER_RE = /\b(xxs|xs|x-small|extra small|small|s|medium|med|m|xx-large|x-large|extra large|large|l|xxxl|3xl|xxl|2xl|xl)\b/g;
  const KID_RE = /\b(kids?|youth|toddler|boys?|girls?|child|children)\b/;
  function sizeGroups(i) {
    const t = String(i.size || "").toLowerCase().replace(/[’‘`]/g, "'").replace(/'s\b|s'(?=\s|$)/g, "");
    const out = new Set();
    if (!t.trim()) return [];
    if (i.category === "Shoes" || /\b(us|uk|eu)\s*\d/.test(t)) {
      t.split(/[\/,]|\bor\b/).forEach(p => {
        const n = p.match(/\d{1,2}(\.5)?/);
        if (KID_RE.test(p)) out.add("Kids");
        else if (n) out.add(`Shoe ${n[0]}${/\bwom[ae]n/.test(p) ? " women’s" : ""}`);
      });
    } else {
      const waist = i.category === "Bottoms" && t.match(/\b(2[2-9]|3\d|4\d)\b/);
      if (waist) out.add(`Waist ${waist[0]}`);
      // "kids ... women's ..." in one line: read each half on its own; a bare age range like (7/8) or 10-12 means kids
      else t.split(/(?=\bwom[ae]n)/).forEach(p => {
        if (KID_RE.test(p) || (!/^wom/.test(p) && /(^|[^\d.])([2-9]|1[0-8])(?![\dx])/.test(p))) out.add("Kids");
        else (p.match(LETTER_RE) || []).forEach(m => out.add(LETTER[m]));
      });
    }
    if (!out.size) out.add(/one size|o\/?s\b/.test(t) ? "One size" : "Other");
    return [...out];
  }
  const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL+", "One size", "Waist", "Shoe", "Kids", "Other"];
  const sizeRank = g => SIZE_ORDER.indexOf(/^(Waist|Shoe) /.test(g) ? g.split(" ")[0] : g) * 100 + (parseFloat(g.replace(/^\D+/, "")) || 0);

  // one row: All, categories, then brands
  function buildFilters() {
    const items = avail(st.side), counts = {}, sizes = {};
    items.forEach(i => { const c = i.category || "Other"; counts[c] = (counts[c] || 0) + 1; sizeGroups(i).forEach(g => sizes[g] = (sizes[g] || 0) + 1); });
    const chip = (attr, val, label, n, on) => `<button class="brand${n ? "" : " zero"}${on ? " on" : ""}" ${attr}="${esc(val)}" aria-pressed="${on}">${esc(label)} <em>${n}</em></button>`;
    const brands = brandsFor(st.side);
    $("#rail").innerHTML = chip("data-all", "", "All", items.length, st.cat === "All" && !st.brand)
      + C.CATEGORIES.filter(c => counts[c]).map(c => chip("data-cat", c, c, counts[c], st.cat === c)).join("")
      + (brands.length ? `<i class="rail-sep" aria-hidden="true"></i>` + brands.map(b => chip("data-brand", b.name, b.name, b.n, st.brand === b.name)).join("") : "");
    $("#rail").scrollLeft = 0;
    $("#size").innerHTML = `<option value="">All sizes</option>` + Object.keys(sizes).sort((a, b) => sizeRank(a) - sizeRank(b))
      .map(g => `<option value="${esc(g)}">${esc(g)} (${sizes[g]})</option>`).join("");
    markFilters(); railEdges();
  }
  function markFilters() {
    $("#rail").querySelectorAll(".brand").forEach(b => {
      const on = "all" in b.dataset ? st.cat === "All" && !st.brand : b.dataset.cat ? b.dataset.cat === st.cat : b.dataset.brand === st.brand;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
    });
    const n = !!st.size + !!st.q + (st.sort !== "new");   // what's set behind the phone Filter button
    $("#filterN").textContent = n; $("#filterN").hidden = !n;
  }
  // mouse users can't swipe the row: small arrows show up when there's more to either side
  function railEdges() {
    const r = $("#rail"), max = r.scrollWidth - r.clientWidth;
    $("#railPrev").hidden = r.scrollLeft < 4; $("#railNext").hidden = r.scrollLeft > max - 4;
  }
  $("#rail").addEventListener("scroll", railEdges, { passive: true });
  addEventListener("resize", railEdges);
  for (const [id, d] of [["railPrev", -1], ["railNext", 1]])
    $("#" + id).addEventListener("click", () => $("#rail").scrollBy({ left: d * $("#rail").clientWidth * .7, behavior: REDUCE ? "auto" : "smooth" }));
  $("#rail").addEventListener("click", e => {
    const b = e.target.closest(".brand"); if (!b) return;
    if ("all" in b.dataset) { st.cat = "All"; st.brand = ""; }
    // one chip at a time, so two chips can never add up to nothing; tapping the active one again clears it
    else if (b.dataset.cat) { st.cat = b.dataset.cat === st.cat ? "All" : b.dataset.cat; st.brand = ""; }
    else { st.brand = b.dataset.brand === st.brand ? "" : b.dataset.brand; st.cat = "All"; }
    markFilters(); renderGrid(true);
  });
  function filterPanel(open) { $("#filters").classList.toggle("open", open); $("#filterBtn").setAttribute("aria-expanded", open); }
  $("#filterBtn").addEventListener("click", () => filterPanel(!$("#filters").classList.contains("open")));
  $("#size").addEventListener("change", e => { st.size = e.target.value; markFilters(); renderGrid(true); });
  $("#sort").addEventListener("change", e => { st.sort = e.target.value; markFilters(); renderGrid(true); });
  let qt; $("#search").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(() => { st.q = e.target.value.trim().toLowerCase(); markFilters(); renderGrid(); }, 120); });

  // ---- featured piece: the one marked featured, else the priciest one you can buy. Steps aside for filters and search. ----
  function featuredFor() { return st.brand || st.cat !== "All" || st.size || st.q ? null : featuredOn(st.side); }
  function featuredOn(side) {
    const pool = avail(side).filter(i => i.status === "available" && i.photos?.[0]);
    const newest = (a, b) => (b.created_at || "").localeCompare(a.created_at || "");
    return pool.filter(i => i.featured).sort(newest)[0] || pool.sort((a, b) => (+b.price || 0) - (+a.price || 0) || newest(a, b))[0] || null;
  }
  function renderFeat(fresh) {
    const i = featuredFor(), el = $("#feat");
    el.hidden = !i;
    if (!i || (!fresh && el.firstElementChild?.dataset.id === String(i.id))) return i;
    const mark = st.side === "all" ? `<span class="side-mark t${esc(i.side)}">${esc(i.side)}</span>` : "";
    const photo = (p, alt) => `<img src="${esc(pic(p, "P7"))}" alt="${esc(alt)}" decoding="async" referrerpolicy="no-referrer">`;
    const cut = cutFor(i), back = otherSide(i);
    el.innerHTML = `<article class="feat-card" data-id="${esc(i.id)}">
      <div class="feat-stage">${mark}
        <div class="feat-pair">
          <div class="card-img${cut ? " cut" : ""}" style="--tilt:0deg">${cut ? `<img src="${cut}" data-full="${esc(pic(i.photos[0], "P7"))}" alt="${esc(i.title)}${back ? ", " + back.main.toLowerCase() : ""}" decoding="async">` : photo(i.photos[0], i.title)}</div>
          ${back ? `<div class="card-img cut feat-2" style="--tilt:0deg"><img src="${back.src}" data-full="${esc(pic(back.full, "P7"))}" alt="${esc(i.title)}, ${back.name.toLowerCase()}" decoding="async"></div>` : ""}
        </div>
      </div>
      <div class="feat-info">
        <p class="feat-k">Featured piece</p>
        <h2>${esc(i.title).replace(/\//g, "/<wbr>")}</h2>
        ${i.size ? `<p class="feat-size">Size ${esc(i.size)}</p>` : ""}
        <p class="feat-price">${money(i.price)}</p>
        <button class="btn primary">See this piece</button>
      </div></article>`;
    band(false); trimFeat();
    return i;
  }
  // the printed band behind the featured piece: crosses on black (or silver) for 732 and All, reworked denim for 508
  function band(pale) {
    const el = $("#feat"), s = st.side === "508" ? "508" : "732";
    el.classList.toggle("pale", !!pale && s === "732");
    el.style.setProperty("--print", s === "508" ? 'url("denim.webp")' : pale ? DCFX.printURI("#c9cccf", "#babdc0") : DCFX.printURI("#161617", "#262628"));
  }
  // the denim is a ready-made picture (drawing it live made the 508 reveal stutter), fetched before anyone heads there
  const denim = new Image();
  setTimeout(() => { denim.src = "denim.webp"; denim.decode?.().catch(() => {}); }, 600);
  // Trim a cutout to the piece itself: how much of its picture is empty above (t) and below (f) it, and whether the piece is
  // dark. Measured off the main thread, for both sides' featured pieces as soon as the inventory is in, so nothing is left to
  // work out during a transition.
  const TRIM = {};
  const measure = src => TRIM[src] || (TRIM[src] = (async () => {
    const w = 80, h = 100, r = { t: 0, f: 0, dark: false };
    try {
      const bmp = await createImageBitmap(await (await fetch(src)).blob(), { resizeWidth: w, resizeHeight: h });
      const cv = document.createElement("canvas"), g = cv.getContext("2d", { willReadFrequently: true });
      cv.width = w; cv.height = h; g.drawImage(bmp, 0, 0);
      const px = g.getImageData(0, 0, w, h).data, row = y => { let n = 0; for (let x = 0; x < w; x++) n += px[(y * w + x) * 4 + 3] > 90; return n > 1; };
      r.mask = new Uint8Array(w * h); for (let p = 0; p < w * h; p++) r.mask[p] = px[p * 4 + 3] > 90 ? 1 : 0;
      while (r.t < 45 && !row(r.t)) r.t++;
      while (r.f < 45 && !row(h - 1 - r.f)) r.f++;
      let light = 0, seen = 0, vivid = 0;
      for (let p = 0; p < px.length; p += 4) if (px[p + 3] > 200) { light += px[p] * .3 + px[p + 1] * .59 + px[p + 2] * .11; vivid += Math.max(px[p], px[p + 1], px[p + 2]); seen++; }
      r.sinks = seen > 0 && vivid / seen < 90;     // black, charcoal, navy: can't be seen on the map (a bright blue or red can)
      r.dark = seen > 0 && light / seen < 78;   // would sink into the black band, so it gets the light one
    } catch (err) {}
    return TRIM[src].done = r;
  })());
  function warmFeat() {
    ["732", "508", "all"].forEach(side => {
      const i = featuredOn(side), back = i && otherSide(i);
      if (i && cutFor(i)) measure(cutFor(i));
      if (back) measure(back.src);
    });
  }
  function trimFeat() {
    document.querySelectorAll("#feat .card-img.cut").forEach(box => {
      const src = box.querySelector("img").getAttribute("src");
      const set = r => {
        if (!box.isConnected) return;
        box.style.setProperty("--top", r.t / 100); box.style.setProperty("--foot", r.f / 100);
        if (!box.classList.contains("feat-2")) band(r.dark);
      };
      const m = measure(src); m.done ? set(m.done) : m.then(set);
    });
  }
  // a cutout that can't load falls back to the normal photo
  $("#store").addEventListener("error", e => {
    const im = e.target;
    if (im.matches?.(".cut img.alt")) { im.remove(); return; }
    if (!im.dataset?.full) return;
    im.parentElement.querySelector("img.alt")?.remove();
    im.closest(".card-img").classList.remove("cut"); im.referrerPolicy = "no-referrer"; im.src = im.dataset.full; delete im.dataset.full;
  }, true);
  // the front only steps aside on hover once the back is there to replace it
  $("#store").addEventListener("load", e => { if (e.target.matches?.(".cut img.alt")) e.target.parentElement.classList.add("two"); }, true);
  // the popup opens on the real photo: start loading it as soon as someone reaches for a cutout card
  const warmed = new Set();
  $("#store").addEventListener("pointerover", e => {
    const id = e.target.closest?.(".card, .feat-card")?.dataset.id, i = id && !warmed.has(id) && findItem(id);
    if (i && cutFor(i)) { warmed.add(id); const im = new Image(); im.referrerPolicy = "no-referrer"; im.src = pic(i.photos[0], "P7"); }
  }, { passive: true });
  $("#feat").addEventListener("click", e => { const c = e.target.closest(".feat-card"); if (c) openItemNav(c.dataset.id, c); });

  function filtered() {
    let list = avail(st.side);
    if (st.brand) list = list.filter(i => chipsOf(i).includes(st.brand));
    if (st.cat !== "All") list = list.filter(i => (i.category || "Other") === st.cat);
    if (st.size) list = list.filter(i => sizeGroups(i).includes(st.size));
    if (st.q) list = list.filter(i => `${i.title} ${i.brand} ${i.category} ${i.description}`.toLowerCase().includes(st.q));
    if (st.sort === "low") list.sort((a, b) => (+a.price || 0) - (+b.price || 0));
    else if (st.sort === "high") list.sort((a, b) => (+b.price || 0) - (+a.price || 0));
    else list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.created_at || "").localeCompare(a.created_at || ""));
    return list;
  }

  const io = new IntersectionObserver(entries => {
    let n = 0;
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const d = Math.min(n++, 7) * 45;
      en.target.style.transitionDelay = d + "ms";
      en.target.classList.add("seen"); io.unobserve(en.target);
      if (en.target.querySelector(".card-tag")) DCFX.whenRevealed().then(() => playDrop(en.target, d));   // flip plays where it can be seen
    });
  }, { rootMargin: "0px 0px -30px 0px" });

  // ---- "just dropped": a new piece first shows as a hang tag that flips over to the photo, then a NEW stamp lands.
  //      Plays once per piece per visitor (remembered in this browser), so returning buyers aren't shown it again.
  const DROP_KEY = "dc_drop_seen_v1";
  const dropSeen = (() => { try { return new Set(JSON.parse(localStorage.getItem(DROP_KEY) || "[]")); } catch (e) { return new Set(); } })();
  const markDropSeen = id => { dropSeen.add(String(id)); try { localStorage.setItem(DROP_KEY, JSON.stringify([...dropSeen].slice(-200))); } catch (e) {} };
  function playDrop(card, delay) {
    const tag = card.querySelector(".card-tag"), img = card.querySelector(".card-img"), badge = img.querySelector(".badge");
    if (!tag) return;
    markDropSeen(card.dataset.id);
    const tilt = img.style.getPropertyValue("--tilt").trim(), rot = tilt && tilt !== "0deg" ? `rotate(${tilt}) ` : "";
    const ease = "cubic-bezier(.2,.7,.25,1)";
    img.style.visibility = "hidden";
    if (badge) badge.style.opacity = "0";
    tag.animate([{ transform: `${rot}rotateY(0deg)` }, { transform: `${rot}rotateY(0deg) translateY(-4px)`, offset: .4 }, { transform: `${rot}rotateY(90deg)` }],
      { duration: 520, delay: delay + 450, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" }).finished.then(() => {
        tag.remove();
        img.style.visibility = "";
        img.animate([{ transform: `${rot}rotateY(-90deg)` }, { transform: `${rot}rotateY(10deg)`, offset: .75 }, { transform: `${rot}rotateY(0deg)` }], { duration: 480, easing: ease });
        if (badge) {
          badge.style.opacity = "";
          const b = getComputedStyle(badge).transform, base = b === "none" ? "" : b + " ";
          badge.animate([{ opacity: 0, transform: `${base}scale(2.4)` }, { opacity: 1, transform: `${base}scale(.92)`, offset: .7 }, { opacity: 1, transform: `${base}scale(1)` }],
            { duration: 380, delay: 420, easing: "cubic-bezier(.5,0,.3,1)", fill: "backwards" });
        }
        card.animate([{ translate: "0 0" }, { translate: "1px -1px" }, { translate: "-1px 1px" }, { translate: "0 0" }], { duration: 160, delay: 690 });
      }).catch(() => { tag.remove(); img.style.visibility = ""; if (badge) badge.style.opacity = ""; });
  }

  const CAN_HOVER = matchMedia("(hover: hover)").matches;   // phones never show the hover photo, so they skip loading it
  function cardHTML(i) {
    const vintage = st.side === "508", cut = cutFor(i);
    const tilt = vintage && !cut ? ((hash(i.id) % 5) - 2) * 0.45 : 0;
    const badge = i.status === "hold" ? `<span class="badge hold">On hold</span>` : isNew(i) ? `<span class="badge">New</span>` : "";
    const mark = st.side === "all" ? (i.side === "732" ? `<span class="side-mark t732">732</span>` : `<span class="side-mark t508">508</span>`) : "";
    const back = cut && CAN_HOVER && otherSide(i);   // hovering shows the other side; a cutout without one just stays put
    const alt = back ? `<img class="alt" src="${back.src}" alt="" loading="lazy" decoding="async">`
      : !cut && i.photos?.[1] ? `<img class="alt" src="${esc(pic(i.photos[1], "P6"))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : "";
    const tape = vintage ? `<span class="tape">${money(i.price)}${i.size ? `<small>size ${esc(i.size)}</small>` : ""}</span>` : "";
    const drop = !REDUCE && i.status !== "hold" && isNew(i) && !dropSeen.has(String(i.id))
      ? `<div class="card-tag" aria-hidden="true" style="${tilt ? `transform:rotate(${tilt}deg)` : ""}"><b>just dropped</b><span>dualcoded · ${esc(i.side)}</span></div>` : "";
    return `<article class="card" data-id="${esc(i.id)}" tabindex="0">
      <div class="card-img${cut ? " cut" : ""}" style="--tilt:${tilt}deg">${badge}${mark}
        <img src="${cut || esc(pic(i.photos?.[0], "P6"))}"${cut ? ` data-full="${esc(pic(i.photos[0], "P6"))}"` : ""} alt="${esc(i.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">${alt}${tape}<span class="shine" aria-hidden="true"></span><span class="sold-stamp" aria-hidden="true">SOLD</span></div>${drop}
      <div class="card-info">
        <p class="card-brand">${esc(i.brand)}</p>
        <h3 class="card-title">${esc(i.title)}</h3>
        ${vintage ? "" : `<div class="card-meta"><span>${esc(i.size)}</span><b>${money(i.price)}</b></div>`}
      </div></article>`;
  }

  // ---- SOLD stamp: pieces that were for sale on this visitor's last visit and have sold since get a red SOLD stamp,
  //      then move into "Recently sold". Each sale plays once per browser. ----
  const SEEN_AVAIL_KEY = "dc_seen_avail_v1";
  let JUST_SOLD = [];
  function computeJustSold() {
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem(SEEN_AVAIL_KEY) || "null"); } catch (e) {}
    if (Array.isArray(prev)) { const p = new Set(prev); JUST_SOLD = ITEMS.filter(i => i.status === "sold" && p.has(String(i.id))); }
    try { localStorage.setItem(SEEN_AVAIL_KEY, JSON.stringify(ITEMS.filter(i => i.status !== "sold").map(i => String(i.id)))); } catch (e) {}
  }
  const soldIO = new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting) return;
    soldIO.unobserve(en.target);
    setTimeout(() => stampSold(en.target), 350 + (+en.target.dataset.n || 0) * 700);
  }), { threshold: .5 });
  function playJustSold() {
    if (REDUCE || !JUST_SOLD.length) return;
    const mine = JUST_SOLD.filter(i => st.side === "all" || i.side === st.side).slice(0, 3);
    if (!mine.length) return;
    JUST_SOLD = JUST_SOLD.filter(i => !mine.includes(i));
    const grid = $("#grid"), tmp = document.createElement("div");
    mine.slice().reverse().forEach((i, n) => {
      tmp.innerHTML = cardHTML(i);
      const c = tmp.firstElementChild;
      c.querySelector(".card-tag")?.remove(); c.querySelector(".badge")?.remove();
      c.classList.add("seen", "just-sold"); c.dataset.n = mine.length - 1 - n;
      grid.prepend(c); soldIO.observe(c);
    });
  }
  async function stampSold(card) {
    if (!card.isConnected) return;
    const ci = card.querySelector(".card-img"), stamp = card.querySelector(".sold-stamp"), img = ci.querySelector("img");
    stamp.animate([{ opacity: 0, transform: "translate(-50%,-50%) rotate(-12deg) scale(2.6)" }, { opacity: 1, transform: "translate(-50%,-50%) rotate(-12deg) scale(.9)", offset: .72 },
      { opacity: 1, transform: "translate(-50%,-50%) rotate(-12deg) scale(1)" }], { duration: 360, easing: "cubic-bezier(.55,0,.3,1)", fill: "forwards" });
    card.animate([{ translate: "0 0" }, { translate: "2px -2px" }, { translate: "-2px 1px" }, { translate: "0 0" }], { duration: 180, delay: 250 });
    img.animate([{ filter: "none" }, { filter: "grayscale(1) contrast(.9) brightness(.8)" }], { duration: 700, delay: 300, fill: "forwards" });
    await new Promise(r => setTimeout(r, 1500));
    if (!card.isConnected) return;
    // into "Recently sold" if it's close by, otherwise it just leaves the rack; the grid closes the gap either way
    const grid = $("#grid"), from = ci.getBoundingClientRect();
    const target = $(`#soldRow .sold-item[data-id="${CSS.escape(card.dataset.id)}"]`), tr = target?.getBoundingClientRect();
    const others = [...grid.querySelectorAll(".card")].filter(c => c !== card), before = others.map(c => c.getBoundingClientRect());
    let fly = false;
    if (target && tr.top < innerHeight * 1.3 && tr.bottom > 0) {
      fly = true;
      target.style.visibility = "hidden";
    } else {
      // "Recently sold" is off screen: the card shrinks off the rack first
      await card.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.8) translateY(10px)" }],
        { duration: 260, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "forwards" }).finished.catch(() => {});
      before.splice(0, before.length, ...others.map(c => c.getBoundingClientRect()));
    }
    const f = fly ? flight([img], from, from, from, 1, 1, 1, t => t) : null;   // parked on the card's spot for the swap
    if (f) { f.el.querySelectorAll("img").forEach(im => im.style.filter = "grayscale(1) contrast(.9) brightness(.8)"); f.el.style.visibility = ""; }
    card.remove();
    others.forEach((c, k) => { const a = before[k], b = c.getBoundingClientRect(); if (a.left !== b.left || a.top !== b.top) c.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" }); });
    if (f) {
      const t = target.querySelector("img").getBoundingClientRect();
      const f2 = flight([img], from, t, from, 1, 1, 700, bez(.6, 0, .25, 1));
      f2.el.querySelectorAll("img").forEach(im => im.style.filter = "grayscale(1) contrast(.9) brightness(.8)");
      await f2.ready;
      f2.go(); f.el.remove();
      await f2.go();
      f2.el.remove(); target.style.visibility = "";
      target.querySelector("span")?.animate([{ transform: "translate(-50%,-50%) rotate(-10deg) scale(1.6)", opacity: 0 }, { transform: "translate(-50%,-50%) rotate(-10deg) scale(1)", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.5,0,.3,1)" });
    }
    $("#empty").hidden = grid.querySelectorAll(".card").length > 0 || !$("#feat").hidden;
  }

  const parked = new Map();   // cards filtered out by the morph, kept for reuse (cleared when the grid is rebuilt)
  function renderGrid(morph) {
    const feat = featuredFor(), list = filtered().filter(i => i !== feat), grid = $("#grid"), empty = $("#empty");
    empty.hidden = list.length > 0 || !!feat;
    // nothing to show: a brand you're out of turns into an invitation to DM instead of a dead end
    empty.innerHTML = st.brand && !list.length && !st.size && !st.q
      ? `No ${esc(st.brand)} right now. <a href="${DM_URL}" target="_blank" rel="noopener">DM us what you're looking for →</a> We find pieces all the time.`
      : `Nothing here right now. New pieces go up all the time, <a href="${DM_URL}" target="_blank" rel="noopener">DM us what you're looking for →</a>`;
    if (!morph || REDUCE || !grid.children.length) {
      renderFeat(!morph);
      parked.clear();
      grid.innerHTML = list.map(cardHTML).join("");
      grid.querySelectorAll(".card").forEach(c => REDUCE ? c.classList.add("seen") : io.observe(c));
      return;
    }
    // ---- morph (filters): cards that stay glide to their new spot, leavers shrink away, arrivals pop in ----
    grid.querySelectorAll(".card.just-sold").forEach(c => { soldIO.unobserve(c); c.remove(); });   // temporary sold cards don't take part
    const old = new Map([...grid.querySelectorAll(".card")].filter(c => !c.classList.contains("leaving"))
      .map(c => [c.dataset.id, { el: c, r: c.getBoundingClientRect() }]));
    renderFeat();   // may appear or step aside, which moves the grid: measure the grid after it
    const gb = grid.getBoundingClientRect();
    const keep = new Set(list.map(i => String(i.id)));
    old.forEach(({ el, r }, id) => {
      if (keep.has(id)) return;
      el.classList.add("leaving");
      Object.assign(el.style, { position: "absolute", left: (r.left - gb.left) + "px", top: (r.top - gb.top) + "px", width: r.width + "px", margin: "0", zIndex: "0", pointerEvents: "none" });
      const park = () => {   // keep the node (photos already decoded) so it can come back without a hitch
        el.getAnimations().forEach(a => a.cancel()); el.remove();
        el.classList.remove("leaving"); el.removeAttribute("style"); el.classList.add("seen");
        parked.set(id, el);
      };
      el.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.9)" }], { duration: 200, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "forwards" })
        .finished.then(park, park);
    });
    const tmp = document.createElement("div"), arrivals = [];
    list.forEach(i => {
      const id = String(i.id);
      let el = old.get(id)?.el;
      if (!el && parked.has(id)) { el = parked.get(id); parked.delete(id); arrivals.push(el); }
      if (!el) { tmp.innerHTML = cardHTML(i); el = tmp.firstElementChild; el.classList.add("seen"); el.querySelector(".card-tag")?.remove(); arrivals.push(el); }
      grid.appendChild(el);
    });
    old.forEach(({ el, r }, id) => {
      if (!keep.has(id)) return;
      const n = el.getBoundingClientRect(), dx = r.left - n.left, dy = r.top - n.top;
      if (dx || dy) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 560, easing: "cubic-bezier(.2,.8,.2,1)" });
    });
    arrivals.forEach((el, n) => el.animate([{ opacity: 0, transform: "scale(.86) translateY(14px)" }, { opacity: 1, transform: "none" }],
      { duration: 480, delay: 140 + n * 55, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" }));
  }
  $("#grid").addEventListener("click", e => { const c = e.target.closest(".card"); if (c && !c.classList.contains("just-sold")) openItemNav(c.dataset.id, c); });

  // ---- tilt & shine (desktop mouse only; Bao's paper-print cards keep their own lift) ----
  const FINE = matchMedia("(pointer: fine)").matches;
  let tiltCard = null, tiltRaf = 0;
  function untilt() {
    if (!tiltCard) return;
    const im = tiltCard.querySelector(".card-img");
    im.classList.remove("tilting"); im.style.transform = ""; im.style.boxShadow = "";
    tiltCard = null;
  }
  if (FINE && !REDUCE) {
    $("#grid").addEventListener("pointermove", e => {
      const card = e.target.closest(".card");
      if (card !== tiltCard) untilt();
      if (!card || st.side === "508" || document.body.dataset.theme === "508" || card.classList.contains("leaving")) return;
      tiltCard = card;
      const im = card.querySelector(".card-img"), r = im.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      cancelAnimationFrame(tiltRaf);
      tiltRaf = requestAnimationFrame(() => {
        im.classList.add("tilting");
        im.style.transform = `perspective(800px) rotateX(${((.5 - y) * 10).toFixed(2)}deg) rotateY(${((x - .5) * 12).toFixed(2)}deg) scale(1.02)`;
        im.style.boxShadow = `${((.5 - x) * 18).toFixed(1)}px ${(18 + (.5 - y) * 10).toFixed(1)}px 40px -18px rgba(0,0,0,.9)`;
        im.style.setProperty("--sx", (x * 100).toFixed(1) + "%"); im.style.setProperty("--sy", (y * 100).toFixed(1) + "%");
      });
    });
    $("#grid").addEventListener("pointerleave", () => { cancelAnimationFrame(tiltRaf); untilt(); });
  }
  $("#grid").addEventListener("keydown", e => { const c = e.target.closest(".card"); if (c && e.key === "Enter") openItemNav(c.dataset.id); });

  const SOLD_MAX = 10;
  function renderSold() {
    const all = ITEMS.filter(i => i.status === "sold" && (st.side === "all" || i.side === st.side))
      .sort((a, b) => (b.sold_at || b.created_at || "").localeCompare(a.sold_at || a.created_at || ""));
    const sold = all.slice(0, SOLD_MAX);
    $("#soldWrap").hidden = !sold.length;
    $("#soldRow").innerHTML = sold.map(i => `<button class="sold-item" data-id="${esc(i.id)}" aria-label="${esc(i.title)}, sold">
        <img src="${esc(pic(i.photos?.[0], "P5"))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">
        <p>${esc(i.title)}</p>${money(i.price) ? `<small>Sold for ${money(i.price)}</small>` : ""}</button>`).join("")
      + (all.length > SOLD_MAX || STATS ? `<a class="sold-more" href="${esc(C.DEPOP_SHOP)}" target="_blank" rel="noopener">
        <b>${soldOnline(STATS) || all.length}</b><span>sold online${soldInPerson() ? ` · ${soldInPerson()} in person` : ""}</span><em>See them on Depop ↗</em></a>` : "");
  }
  $("#soldRow").addEventListener("click", e => { const b = e.target.closest(".sold-item"); if (b) openItemNav(b.dataset.id); });

  // ======================= DEPOP RATING / SOLD =======================
  let STATS = null;
  // sold online = Depop (live from the sync) + Vinted + eBay; in person kept separate (config SOLD_ELSEWHERE)
  const soldOnline = s => s ? (Number(s.sold) || 0) + (Number(C.SOLD_ELSEWHERE?.vinted) || 0) + (Number(C.SOLD_ELSEWHERE?.ebay) || 0) : 0;
  // in person: live from the database (the admin "Sold in person" button adds to it), else the number in config.js
  const soldInPerson = () => Number(STATS?.in_person ?? C.SOLD_ELSEWHERE?.in_person) || 0;
  function stars(r) {
    const pct = Math.max(0, Math.min(5, Number(r) || 0)) / 5 * 100;
    return `<span class="stars" aria-hidden="true"><span>★★★★★</span><span class="stars-on" style="width:${pct}%">★★★★★</span></span>`;
  }
  function renderStats(s) {
    if (!s) return;
    STATS = s;
    const r = Number(s.rating);
    const online = soldOnline(s), inPerson = soldInPerson();
    $("#landWho").innerHTML = `<a href="${esc(C.DEPOP_SHOP)}" target="_blank" rel="noopener" aria-label="Rated ${r.toFixed(1)} out of 5 from ${s.reviews} reviews, ${online} sold online, ${inPerson} sold in person">
      <span class="ls-line">${stars(r)}<b>${r.toFixed(1)}</b><span class="ls-dim">${s.reviews} reviews</span></span>
      <span class="ls-line"><b>${online}</b> sold online${inPerson ? ` <span class="ls-dim">·</span> <b>${inPerson}</b> in person` : ""}</span></a>`;
    $("#soldCount").innerHTML = `<b>${online}</b> sold online${inPerson ? ` · <b>${inPerson}</b> in person` : ""}`;
    heroCounter();
  }

  renderStats(C.DEPOP_STATS);
  DC.stats().then(s => { if (s) { renderStats(s); if (view === "store") renderSold(); } }).catch(() => {});

  // ======================= ITEM =======================
  // short links: #/i/<first 8 characters of the id> (Instagram-friendly); the old #/item/<full id> still works
  const shortId = id => String(id).slice(0, 8);
  const findItem = code => {
    code = String(code || "").toLowerCase();
    return ITEMS.find(x => String(x.id).toLowerCase() === code) ||
      (code.length >= 6 ? ITEMS.find(x => String(x.id).toLowerCase().startsWith(code)) : undefined);
  };
  function openItemNav(id, fromCard) {
    history.pushState(null, "", "#/i/" + shortId(id));
    modalPushed = true; openItem(id, fromCard);
  }

  // ---- the tapped card's photo flies into the popup (and back out on close) ----
  let flyFrom = null;
  // never let a flight hold the page hostage (background tabs, slow phones): finish it after a cap
  const capped = (anim, ms) => { const t = setTimeout(() => { try { anim.finish(); } catch (e) {} }, ms); return anim.finished.catch(() => {}).finally(() => clearTimeout(t)); };
  // cubic-bezier as a JS function, so the flight can be baked into keyframes
  const bez = (x1, y1, x2, y2) => t => {
    let lo = 0, hi = 1, s = t;
    for (let k = 0; k < 18; k++) { s = (lo + hi) / 2; const x = 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s; if (x < t) lo = s; else hi = s; }
    return 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s;
  };
  const EASE_OUT = bez(.2, .8, .2, 1), EASE_BACK = bez(.4, 0, .2, 1);
  // The box (overflow hidden) morphs from one shape to the other while each photo inside is counter-scaled
  // every step, so it always looks object-fit: cover and never stretches. Only transforms/opacity animate.
  // imgs: source <img>s (2nd = hover photo to fade out), base: the bigger rect the flyer is laid out at.
  // rot: the card's hover tilt at the start ({rx, ry, rz, s}); it eases out to flat over the flight.
  // The flight is built paused: call go() once the photos are decoded, so the first frames never stall.
  // cut: the card shows a cutout, so the real photo fades in on the way to the popup and out on the way home
  //      ({ ci, photo, out }); the flyer has no card behind it.
  function flight(imgs, from, to, base, z0, z1, dur, ease, rot, cut) {
    const W = base.width, H = base.height, N = 40, R = rot || { rx: 0, ry: 0, rz: 0, s: 1 };
    const f = document.createElement("div"); f.className = "flyer";
    Object.assign(f.style, { left: base.left + "px", top: base.top + "px", width: W + "px", height: H + "px" });
    if (cut) { const cs = getComputedStyle(cut.ci); f.style.background = `${cs.backgroundImage} ${cs.backgroundColor}`; imgs = [...imgs, cut.photo?.naturalWidth ? cut.photo : null]; }
    const steps = [...Array(N + 1)].map((_, k) => {
      const e = ease(k / N), L = (a, b) => a + (b - a) * e;
      return { x: L(from.left, to.left), y: L(from.top, to.top), w: Math.max(1, L(from.width, to.width)), h: Math.max(1, L(from.height, to.height)), z: L(z0, z1), q: 1 - e };
    });
    const tilt = s => R.rx || R.ry || R.rz || R.s !== 1
      ? `translate(${s.w / 2}px,${s.h / 2}px) perspective(800px) rotateX(${R.rx * s.q}deg) rotateY(${R.ry * s.q}deg) rotate(${R.rz * s.q}deg) scale(${1 + (R.s - 1) * s.q}) translate(${-s.w / 2}px,${-s.h / 2}px) ` : "";
    const anims = [f.animate(steps.map(s => ({ transform: `translate(${s.x - base.left}px,${s.y - base.top}px) ${tilt(s)}scale(${s.w / W},${s.h / H})` })), { duration: dur, fill: "both" })];
    const pics = [];
    imgs.filter(Boolean).forEach((src, n) => {
      const nw = src.naturalWidth || W, nh = src.naturalHeight || H, s1 = Math.max(W / nw, H / nh);
      const im = document.createElement("img");
      im.decoding = "sync"; im.alt = ""; im.referrerPolicy = "no-referrer"; im.src = src.currentSrc || src.src;
      Object.assign(im.style, { position: "absolute", width: nw * s1 + "px", height: nh * s1 + "px", left: (W - nw * s1) / 2 + "px", top: (H - nh * s1) / 2 + "px", objectFit: "fill", transformOrigin: "50% 50%", willChange: "transform" });
      f.appendChild(im); pics.push(im);
      anims.push(im.animate(steps.map(s => { const c = Math.max(s.w / nw, s.h / nh) * s.z / s1; return { transform: `scale(${c * W / s.w},${c * H / s.h})` }; }), { duration: dur, fill: "both" }));
      if (cut && src === cut.photo) anims.push(im.animate(cut.out ? [{ opacity: 1 }, { opacity: 1, offset: .35 }, { opacity: 0, offset: .85 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1, offset: .5 }, { opacity: 1 }], { duration: dur, fill: "both" }));
      else if (cut && !cut.out && !n && imgs[1] && imgs[1] !== cut.photo) anims.push(im.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * .35, easing: "ease-out", fill: "both" }));   // leaving while the back is showing
      else if (n) anims.push(im.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur * .35, easing: "ease-out", fill: "forwards" }));
    });
    anims.forEach(a => a.pause());
    f.style.visibility = "hidden";
    document.body.appendChild(f);
    let done;
    const go = () => { if (!done) { f.style.visibility = ""; anims.forEach(a => a.play()); done = Promise.all(anims.map(a => capped(a, dur + 500))); } return done; };
    // decode at flight size before the first frame (capped: a slow phone still flies, just maybe a beat late)
    const ready = Promise.race([Promise.all(pics.map(im => im.decode().catch(() => {}))), new Promise(r => setTimeout(r, 160))]);
    return { el: f, ready, go };
  }
  // the photo's on-screen box inside a card (508 cards inset the photo inside a paper border) and its hover zoom
  function cardPhotoBox(ci) {
    const img = ci.querySelector("img:not(.alt)"), b = ci.getBoundingClientRect(), r = img ? img.getBoundingClientRect() : b;
    return r.width < b.width - 1 ? { rect: r, zoom: 1 } : { rect: b, zoom: r.width / b.width || 1 };
  }
  async function flyIn(card) {
    const ci = card.querySelector(".card-img") || card, srcImg = ci?.querySelector("img:not(.alt)"), target = $("#galTrack img"), mcard = $(".modal-card");
    if (!srcImg || !target) return;
    // the card may be leaning toward the cursor (732 tilt) or pinned at an angle (508 paper prints):
    // read that pose, lay the card flat to measure it, and let the flyer ease out of the same pose
    const tf = ci.style.transform || "", num = re => +((tf.match(re) || [])[1] || 0);
    const rot = { rx: num(/rotateX\((-?[\d.]+)deg/), ry: num(/rotateY\((-?[\d.]+)deg/), rz: parseFloat(ci.style.getPropertyValue("--tilt")) || 0, s: num(/scale\(([\d.]+)\)/) || 1 };
    // measure where the popup really ends up: its CSS entrance (slide up 50px) must be off first
    mcard.style.animation = "none"; mcard.style.opacity = "0";
    const keep = [ci.style.transition, ci.style.transform];
    ci.style.transition = "none"; ci.style.transform = "none";
    const { rect: from, zoom } = cardPhotoBox(ci), to = target.getBoundingClientRect();
    [ci.style.transition, ci.style.transform] = keep;   // measured flat; nothing painted in between
    if (!from.width || !to.width || from.bottom < 0 || from.top > innerHeight) { mcard.style.opacity = ""; mcard.style.animation = ""; return; }
    flyFrom = card;
    const alt = ci.querySelector("img.alt"), altOn = alt && alt.complete && +getComputedStyle(alt).opacity > .5;
    const cut = ci.classList.contains("cut") && { ci, photo: target };
    if (cut) await Promise.race([target.decode().catch(() => {}), new Promise(r => setTimeout(r, 140))]);
    const f = flight([srcImg, altOn && alt], from, to, to, zoom, 1, 560, EASE_OUT, rot, cut);
    target.decode().catch(() => {});   // the gallery photo decodes alongside the flight
    await f.ready;
    if (!modalOpen) { f.el.remove(); mcard.style.opacity = ""; return; }   // closed (e.g. Escape) before the photo was ready
    untilt();
    ci.style.transition = "none"; ci.style.transform = "none"; ci.style.visibility = "hidden";   // flat again for the trip back
    target.style.visibility = "hidden";   // one photo on screen at a time: the popup's own copy waits for the flyer to land
    f.go();
    // the popup fades in underneath while the photo is still landing: no hard swap at the end
    mcard.style.opacity = "";
    capped(mcard.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 340, delay: 200, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }), 1000);
    await f.go();
    try { await Promise.race([target.decode(), new Promise(r => setTimeout(r, 300))]); } catch (e) {}   // never reveal a not-yet-painted photo
    // if the popup's layout moved while flying (window resized, late font), glide the last few px instead of snapping
    const now = target.getBoundingClientRect();
    if (Math.abs(now.left - to.left) + Math.abs(now.top - to.top) + Math.abs(now.width - to.width) + Math.abs(now.height - to.height) > 2)
      await capped(f.el.animate([{ transform: "none" }, { transform: `translate(${now.left - to.left}px,${now.top - to.top}px) scale(${now.width / to.width},${now.height / to.height})` }],
        { duration: 160, easing: "ease-out", fill: "forwards" }), 400);
    target.style.visibility = "";
    f.el.remove();
  }
  async function flyOut() {
    const card = flyFrom; flyFrom = null;
    if (!card || !card.isConnected) return false;
    const ci = card.querySelector(".card-img") || card, photo = [...$("#galTrack").querySelectorAll("img")]
      .find(im => { const r = im.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth && r.width; });
    const done = () => { ci.style.visibility = ""; ci.style.transition = ""; ci.style.transform = ""; };   // 508 prints swing back to their angle
    if (!photo || REDUCE) { done(); return false; }
    const from = photo.getBoundingClientRect(), { rect: to } = cardPhotoBox(ci);
    if (!to.width || to.bottom < 0 || to.top > innerHeight) { done(); return false; }
    const cut = ci.classList.contains("cut") && { ci, photo, out: true };
    const f = flight([cut ? ci.querySelector("img:not(.alt)") : photo], from, to, from, 1, 1, 440, EASE_BACK, null, cut);
    await f.ready;
    f.go();
    $(".modal-card").style.visibility = "hidden";
    $(".modal-back").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, fill: "forwards" });
    await f.go();
    f.el.remove(); done();
    $(".modal-card").style.visibility = ""; $(".modal-back").getAnimations().forEach(a => a.cancel());
    return true;
  }
  // locking page scroll hides the scrollbar on desktop; pad for it so the page behind doesn't jump sideways
  function lockScroll(on) {
    const b = document.body, sb = innerWidth - document.documentElement.clientWidth;
    b.style.overflow = on ? "hidden" : "";
    b.style.paddingRight = on && sb > 0 ? sb + "px" : "";
  }

  function openItem(id, fromCard) {
    const i = findItem(id);
    curItem = i;
    if (!i) { closeModal(); return; }
    const s = SIDES[i.side];
    const photos = (i.photos || []).filter(Boolean);
    $("#galTrack").innerHTML = photos.map((p, n) => `<img src="${esc(pic(p, "P7"))}" alt="${esc(i.title)}, photo ${n + 1}" referrerpolicy="no-referrer"${n ? ' loading="lazy"' : ""}>`).join("");
    $("#galThumbs").innerHTML = photos.length > 1 ? photos.map((p, n) => `<button data-n="${n}" class="${n ? "" : "on"}" aria-label="Photo ${n + 1}"><img src="${esc(pic(p, "P4"))}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join("") : "";
    $("#mSide").innerHTML = `${esc(i.brand || "")}${i.brand ? " · " : ""}from <b>${esc(s?.owner || "")}</b>'s side (${esc(i.side)})`;
    $("#mTitle").textContent = i.title || "";
    $("#mPrice").textContent = i.status === "sold" ? "Sold" : money(i.price);
    $("#bbPrice").textContent = money(i.price);
    $("#mOffer").hidden = i.status === "sold";
    const specs = [["Size", i.size], ["Condition", i.condition], ["Measurements", i.measurements], ["Status", i.status === "hold" ? "On hold" : ""]];
    $("#mSpecs").innerHTML = specs.filter(x => x[1]).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
    $("#mDesc").textContent = i.description || "";
    const acts = [];
    if (i.status === "sold") acts.push(`<p class="m-soldnote">This one sold. DM us, we might have something close.</p>`);
    else {
      if (i.status === "available" && (C.CARD_CHECKOUT || i.square_url)) {
        acts.push(delivHTML());
        acts.push(`<button class="btn primary" data-card="${esc(i.id)}">Buy now<span class="btn-sub">Secure checkout by Square</span></button><p class="m-final">All sales final. Flaws are always shown in the photos.</p>`);
        if (!i.square_url) acts.push(cartBtnHTML(i));
      }
      // "Buy on Depop" (config DEPOP_BUY can turn it off)
      if (C.DEPOP_BUY && i.depop_url) acts.push(`<a class="btn${i.status === "available" && (C.CARD_CHECKOUT || i.square_url) ? "" : " primary"}" href="${esc(i.depop_url)}" target="_blank" rel="noopener">Buy on Depop<span class="btn-sub">Protected checkout · Depop buyer protection</span></a>`);
    }
    const otherBuy = i.status === "available" && (C.CARD_CHECKOUT || i.square_url || (C.DEPOP_BUY && i.depop_url));
    // pieces you can buy here skip the DM button (the "Offers welcome" line above still links to Instagram)
    if (!otherBuy) acts.push(`<a class="btn${i.status !== "sold" ? " primary" : ""}" href="${DM_URL}" target="_blank" rel="noopener">${i.status === "sold" ? "Ask about it on Instagram" : "DM us on Instagram to buy"}</a>`);
    // proof where the decision happens: the shop's Depop record + this side's promise
    if (i.status !== "sold" && STATS) {
      const r = Number(STATS.rating);
      acts.push(`<p class="m-trust"><span><span class="m-stars" aria-hidden="true">★★★★★</span> <b>${r.toFixed(1)}</b> · ${esc(STATS.reviews)} reviews</span><span><b>${esc(soldOnline(STATS))}</b> sold online</span>${soldInPerson() ? `<span><b>${soldInPerson()}</b> in person</span>` : ""}${C.PROMISE[i.side] ? `<span>✓ ${esc(C.PROMISE[i.side])}</span>` : ""}</p>`);
    }
    $("#mActions").innerHTML = acts.join("");
    showShip(); syncBar();
    itemMeter(i, false);
    if (st.side === "all" || view === "map") theme(i.side);
    const m = $("#modal");
    m.hidden = false;
    $("#galTrack").scrollLeft = 0;   // only works once the popup is showing: a hidden gallery keeps the last piece's position
    m.querySelectorAll(".modal-back, .modal-card, .m-info > *").forEach(el => { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; });
    lockScroll(true);
    modalOpen = true;
    document.title = `${i.title} | dualcoded.supply`;
    if (fromCard && !REDUCE) flyIn(fromCard);
  }

  $("#galThumbs").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const t = $("#galTrack"); t.scrollTo({ left: t.clientWidth * +b.dataset.n, behavior: REDUCE ? "auto" : "smooth" });
  });
  $("#galTrack").addEventListener("scroll", () => {
    const t = $("#galTrack"), n = Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
    document.querySelectorAll("#galThumbs button").forEach((b, k) => b.classList.toggle("on", k === n));
  }, { passive: true });

  let closeInstant = false;   // keyboard closes skip the fly-back: keyboard actions never animate
  async function closeModal() {
    if (!modalOpen) return;
    modalOpen = false;
    const instant = closeInstant || REDUCE; closeInstant = false;
    lockScroll(false);
    document.title = "dualcoded.supply";
    theme(view === "store" ? st.side : "map");
    if (instant) {
      document.querySelectorAll(".flyer").forEach(f => f.remove());
      const c = flyFrom; flyFrom = null;
      const ci = c && (c.querySelector(".card-img") || c);
      if (ci) { ci.style.visibility = ""; ci.style.transition = ""; ci.style.transform = ""; }
    } else await flyOut();   // the photo shrinks back into its card (when it's on screen)
    $("#modal").hidden = true;
    $(".modal-card").style.animation = "";
  }
  function closeModalNav(instant) {
    closeInstant = !!instant;
    if (modalPushed) { modalPushed = false; history.back(); }
    else { history.replaceState(null, "", "#/" + st.side); closeModal(); }
  }
  $("#modal").addEventListener("click", e => { if (e.target.closest("[data-close]")) closeModalNav(); });
  addEventListener("keydown", e => { if (e.key === "Escape" && modalOpen) closeModalNav(true); });
  $("#mShare").addEventListener("click", async () => {
    const link = curItem ? location.origin + location.pathname + "?i=" + shortId(curItem.id) : location.href;
    try { await navigator.clipboard.writeText(link); $("#mShare").textContent = "Link copied"; }
    catch (e) { $("#mShare").textContent = link; }
    setTimeout(() => $("#mShare").textContent = "Copy link to this piece", 1800);
  });

  // ======================= ROUTER =======================
  // ---- "Buy with card": a one-off Square checkout for this piece (Supabase function square-checkout) ----
  function shippingFor(i) {
    const S = C.SHIPPING || {};
    if (Number(i.price) >= (S.free_over || Infinity)) return 0;
    const t = `${i.title || ""}`;
    if (/\b(jordan|dunks?|air force|af1|yeezy (?:boost|350|700|slide|foam)|sneakers?|shoes?|boots?|new balance|asics|slides?|clogs?)\b/i.test(t) || i.category === "Shoes") return S.shoes;
    if (/\b(jacket|bomber|windbreaker|coat|parka|puffer|varsity|anorak)\b/i.test(t) || (i.category === "Jackets" && !/\bvest\b/i.test(t))) return S.jacket;
    if (/\b(hoodie|hooded|zip[- ]?up|sweatshirt|crewneck|sweater|knit|long[- ]?sleeve|jeans?|pants|cargos?|joggers|vest|shorts|jersey|flannel)\b/i.test(t) ||
        ["Hoodies", "Bottoms"].includes(i.category)) return S.medium;
    return S.small;
  }
  // shipping for this piece on its own, next to its price
  function showShip() {
    const buyable = curItem?.status === "available", fee = buyable ? shippingFor(curItem) : 0;
    const text = !buyable ? "" : isCampus() ? "Free campus delivery" : fee ? `+ ${money2(fee)} shipping` : "Free shipping";
    $("#mShip").textContent = $("#bbShip").textContent = text;
  }
  // phones: the bottom bar presses the popup's own Buy now button and mirrors what it's doing
  function syncBar() {
    const main = $("#mActions [data-card]"), err = $("#mActions .m-cardmsg"), bar = $("#buyBar"), b = $("#bbBuy");
    bar.hidden = !main; $("#modal").classList.toggle("has-bar", !!main);
    if (!main) return;
    b.disabled = main.disabled; b.textContent = main.disabled ? "Opening checkout…" : "Buy now";
    $("#bbMsg").hidden = !err; $("#bbMsg").textContent = err ? err.textContent : "";
  }
  $("#bbBuy").addEventListener("click", () => $("#mActions [data-card]")?.click());
  new MutationObserver(syncBar).observe($("#mActions"), { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
  const DOWN = "Card checkout is down right now: DM us on Instagram to buy.";
  // ids -> {url} (409 carries "unavailable": the pieces that sold meanwhile)
  async function checkout(ids) {
    const r = await fetch(`${C.SUPABASE_URL}/functions/v1/square-checkout`, {
      method: "POST", body: JSON.stringify({ ids, delivery: isCampus() ? "campus" : "ship" }),
      headers: { "Content-Type": "application/json", apikey: C.SUPABASE_ANON_KEY, Authorization: `Bearer ${C.SUPABASE_ANON_KEY}` },
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok || !out.url) { const err = new Error(out.error || DOWN); err.unavailable = out.unavailable || []; throw err; }
    return out;
  }
  const failMsg = err => err instanceof TypeError ? DOWN : err.message;

  // ---- delivery: ship it, or free campus delivery to the buyer's dorm (config CAMPUS). Remembered in this browser. ----
  const DELIV_KEY = "dc_delivery";
  let curItem = null;
  let DELIVERY = "ship";
  try { DELIVERY = localStorage.getItem(DELIV_KEY) === "campus" ? "campus" : "ship"; } catch (e) {}
  const isCampus = () => !!C.CAMPUS?.on && DELIVERY === "campus";
  function delivHTML() {
    if (!C.CAMPUS?.on) return "";
    const c = isCampus(), only = C.CAMPUS.name ? `${esc(C.CAMPUS.name)} only · ` : "";
    return `<div class="deliv-wrap"><div class="deliv" role="radiogroup" aria-label="Delivery">
      <button type="button" role="radio" aria-checked="${!c}" data-deliv="ship">Ship it</button>
      <button type="button" role="radio" aria-checked="${c}" data-deliv="campus">Campus delivery <span>${only}Free</span></button></div></div>`;
  }
  function setDelivery(v) {
    DELIVERY = v === "campus" ? "campus" : "ship";
    try { localStorage.setItem(DELIV_KEY, DELIVERY); } catch (e) {}
    const w = $("#mActions .deliv-wrap");
    if (w) w.outerHTML = delivHTML();
    if (modalOpen && curItem) { itemMeter(curItem, false); showShip(); }
    if (cartOpen) renderCart();
  }
  $("#mActions").addEventListener("click", async e => {
    const add = e.target.closest("[data-add]");
    if (add) { const it = ITEMS.find(x => String(x.id) === add.dataset.add), n0 = CART.length; addToCart(add.dataset.add); add.outerHTML = cartBtnHTML(it); if (CART.length > n0) flyToCart(n0, CART.length); itemMeter(it, true); return; }
    if (e.target.closest("[data-opencart]")) { openCart(); return; }
    const dv = e.target.closest("[data-deliv]");
    if (dv) { setDelivery(dv.dataset.deliv); return; }
    const b = e.target.closest("[data-card]"); if (!b || b.disabled) return;
    const it = ITEMS.find(x => String(x.id) === b.dataset.card);
    if (it?.square_url) { location.href = it.square_url; return; }
    const old = b.parentElement.querySelector(".m-cardmsg"); if (old) old.outerHTML = "";
    b.disabled = true; b.innerHTML = `Opening secure checkout…<span class="btn-sub">Square</span>`;
    try { location.href = (await checkout([b.dataset.card])).url; }
    catch (err) {
      b.disabled = false;
      b.innerHTML = `Buy now<span class="btn-sub">Secure checkout by Square</span>`;
      b.insertAdjacentHTML("afterend", `<p class="m-cardmsg">${esc(failMsg(err))}</p>`);
    }
  });

  // ---- CART: kept in this browser (localStorage), checked out as one Square order ----
  const CART_KEY = "dc_cart", CART_MAX = 10;
  let CART = [];
  try { CART = JSON.parse(localStorage.getItem(CART_KEY) || "[]").map(String).slice(0, CART_MAX); } catch (e) { CART = []; }
  let cartNote = "";
  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(CART)); } catch (e) {}
    const n = CART.length, btn = $("#headCart");
    btn.hidden = !n;
    btn.querySelector("b").textContent = n;
    btn.setAttribute("aria-label", `Cart, ${n} piece${n === 1 ? "" : "s"}`);
    if (!$("#cart").hidden) renderCart();
  }
  const inCart = id => CART.includes(String(id));
  function addToCart(id) {
    if (inCart(id) || CART.length >= CART_MAX) return;
    CART.push(String(id)); saveCart();
    const btn = $("#headCart");
  }
  function removeFromCart(id) { CART = CART.filter(x => x !== String(id)); saveCart(); }
  function cartBtnHTML(i) {
    if (inCart(i.id)) return `<button class="btn" data-opencart>In your cart ✓<span class="btn-sub">View cart (${CART.length})</span></button>`;
    if (CART.length >= CART_MAX) return "";
    return `<button class="btn" data-add="${esc(i.id)}">Add to cart<span class="btn-sub">Buy a few pieces, ship them together</span></button>`;
  }
  // drop pieces that sold or went on hold since they were added
  function pruneCart() {
    const gone = CART.filter(id => ITEMS.find(x => String(x.id) === id)?.status !== "available");
    if (!gone.length) return;
    const names = gone.map(id => ITEMS.find(x => String(x.id) === id)?.title).filter(Boolean);
    CART = CART.filter(id => !gone.includes(id));
    cartNote = names.length ? `${names.join(", ")} sold and ${names.length === 1 ? "was" : "were"} taken out of your cart.` : "";
    saveCart();
  }
  // same rule as the checkout function: per side, biggest fee + $3 per extra piece; free at $150+
  function cartShipping(items) {
    const S = C.SHIPPING || {};
    const sides = [...new Set(items.map(i => i.side || "732"))];
    let total = 0;
    const per = sides.map(side => {
      const mine = items.filter(i => (i.side || "732") === side);
      const sub = mine.reduce((s, i) => s + Number(i.price), 0);
      const free = sub >= (S.free_over || Infinity);
      const fee = free ? 0 : Math.max(...mine.map(i => shippingFor({ ...i, price: 0 }))) + (S.extra || 0) * (mine.length - 1);
      total += fee;
      return { side, sub, free, fee, away: free ? 0 : (S.free_over || 0) - sub };
    });
    return { total, per };
  }
  function renderCart() {
    const items = CART.map(id => ITEMS.find(x => String(x.id) === id)).filter(Boolean);
    const body = $("#cartBody");
    if (!items.length) {
      body.innerHTML = `${cartNote ? `<p class="m-cardmsg">${esc(cartNote)}</p>` : ""}<p class="cart-empty">Your cart is empty.</p>`;
      cartNote = "";
      return;
    }
    const sub = items.reduce((s, i) => s + Number(i.price), 0);
    const campus = isCampus();
    // campus keeps the same rows as shipping (one meter + one line per side), all free, so the cart doesn't jump when you switch
    const ship = cartShipping(items);
    if (campus) { ship.total = 0; ship.per = ship.per.map(p => ({ ...p, free: true, fee: 0, campus: true })); }
    const two = ship.per.length > 1;
    const shipLines = ship.per.map(p => `<div class="cart-line"><span>${campus ? "Campus delivery" : "Shipping"}${two ? ` from ${esc(p.side)} (${esc(SIDES[p.side]?.owner || "")})` : ""}</span><span>${p.free ? "Free" : money2(p.fee)}</span></div>`).join("");
    body.innerHTML = `${cartNote ? `<p class="m-cardmsg">${esc(cartNote)}</p>` : ""}
      <ul class="cart-list">${items.map(i => `<li>
        <img src="${esc(pic(i.photos?.[0], "P4"))}" alt="" referrerpolicy="no-referrer">
        <div><a href="#/item/${encodeURIComponent(i.id)}" data-cartitem>${esc(i.title)}</a><span>${esc(i.size || "")}${i.size ? " · " : ""}${esc(i.side)}</span></div>
        <b>${money(i.price)}</b>
        <button class="cart-rm" data-rm="${esc(i.id)}" aria-label="Remove ${esc(i.title)}">Remove</button></li>`).join("")}</ul>
      ${delivHTML()}
      ${ship.per.map(p => meterHTML(p, two)).join("")}
      <div class="cart-sum">
        <div class="cart-line"><span>Subtotal</span><span>${money2(sub)}</span></div>
        ${shipLines}
        ${two ? `<p class="cart-note">${campus ? "Dropped off on campus: Harrison brings the 732 pieces and Bao brings the 508 ones." : "Ships in 2 packages: Harrison's (NJ) and Bao's (MA) pieces ship from their own spots."}</p>` : ""}
        <div class="cart-line cart-total"><span>Total</span><span>${money2(sub + ship.total)}</span></div>
      </div>
      <button class="btn primary" id="cartGo">Checkout<span class="btn-sub">Secure checkout by Square</span></button>
      <p class="cart-note">All sales final: flaws are always shown in the photos.</p>`;
    cartNote = "";
    runMeters(body);
  }
  const money2 = n => "$" + Number(n).toFixed(2);
  let cartOpen = false;
  function openCart() {
    pruneCart();
    renderCart();
    const c = $("#cart");
    c.hidden = false; c.style.pointerEvents = "";
    c.querySelectorAll(".cart-back, .cart-panel").forEach(el => el.getAnimations().forEach(x => x.cancel()));   // reopened mid-close
    c.querySelectorAll(".cart-back, .cart-panel").forEach(el => { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; });
    if (!modalOpen) lockScroll(true);
    cartOpen = true;
    $("#cartClose").focus();
  }
  function closeCart(instant) {
    if (!cartOpen) return;
    cartOpen = false;
    const c = $("#cart");
    if (instant || REDUCE) c.hidden = true;
    else {   // leaves the way it came in, a little quicker
      c.style.pointerEvents = "none";
      c.querySelector(".cart-back").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: "ease-out", fill: "forwards" });
      const out = c.querySelector(".cart-panel").animate([{ transform: "none" }, { transform: "translateX(100%)" }], { duration: 260, easing: "cubic-bezier(.5,0,.8,.4)", fill: "forwards" });
      out.finished.then(() => { if (!cartOpen) c.hidden = true; }).catch(() => {});
    }
    if (!modalOpen) lockScroll(false);
    $("#headCart").focus();
  }
  $("#headCart").addEventListener("click", openCart);
  $("#cart").addEventListener("click", async e => {
    if (e.target.closest("[data-cartclose]")) { closeCart(); return; }
    const dv = e.target.closest("[data-deliv]");
    if (dv) { setDelivery(dv.dataset.deliv); return; }
    const rm = e.target.closest("[data-rm]");
    if (rm) {   // the row slides off and the ones below close up
      const li = rm.closest("li"), id = rm.dataset.rm;
      if (REDUCE || !li) { removeFromCart(id); return; }
      if (li.dataset.going) return;
      li.dataset.going = "1"; li.style.overflow = "hidden";
      const h = li.offsetHeight;
      li.animate([{ height: h + "px", opacity: 1, transform: "none" }, { height: h + "px", opacity: 0, transform: "translateX(28px)", offset: .5 }, { height: "0px", marginBottom: "-14px", opacity: 0, transform: "translateX(28px)" }],
        { duration: 300, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }).finished.catch(() => {}).then(() => removeFromCart(id));
      return;
    }
    if (e.target.closest("[data-cartitem]")) { closeCart(); return; }   // the link opens the piece
    const go = e.target.closest("#cartGo");
    if (!go || go.disabled) return;
    pruneCart();
    if (!CART.length) { renderCart(); return; }
    go.disabled = true; go.innerHTML = `Opening secure checkout…<span class="btn-sub">Square</span>`;
    try { location.href = (await checkout(CART.slice())).url; }
    catch (err) {
      if (err.unavailable?.length) {
        err.unavailable.forEach(id => { const it = ITEMS.find(x => String(x.id) === String(id)); if (it) it.status = "sold"; });
        pruneCart(); renderCart(); return;
      }
      go.disabled = false; go.innerHTML = `Checkout<span class="btn-sub">Secure checkout by Square</span>`;
      go.insertAdjacentHTML("afterend", `<p class="m-cardmsg">${esc(failMsg(err))}</p>`);
    }
  });
  addEventListener("keydown", e => { if (e.key === "Escape" && cartOpen) { e.stopImmediatePropagation(); closeCart(true); } }, true);
  // ---- Add to cart: the photo flies into the Cart button; free-shipping meter per side ----
  // A square crop of the photo on screen lifts, arcs up into the Cart badge (X and Y on different curves = an arc),
  // shrinks and drops in; the badge bumps and its number rolls over. Above the popup's backdrop a lit copy of the
  // Cart button catches it, since the real one sits under the dark overlay.
  function flyToCart(n0, n1) {
    if (REDUCE) return;
    const track = $("#galTrack");
    const imgs = track.querySelectorAll("img");
    const img = imgs[Math.round(track.scrollLeft / Math.max(1, track.clientWidth))] || imgs[0];
    const btn = $("#headCart");
    if (!img || btn.hidden) return;
    const r = img.getBoundingClientRect();
    const top = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight);
    if (bottom - top < 40) return;   // photo scrolled away: skip the flight
    const s = Math.min(r.width, bottom - top) * 0.62;
    const sx = r.left + (r.width - s) / 2, sy = top + (bottom - top - s) / 2;

    // landing pad: lit copy of the Cart button, its badge exactly over the real badge
    const pad = document.createElement("div");
    pad.className = "fly-pad";
    pad.innerHTML = `Cart <b><span class="roll"><i>${n0}</i><i>${n1}</i></span></b>`;
    document.body.appendChild(pad);
    const real = btn.querySelector("b").getBoundingClientRect();
    const pb = pad.querySelector("b").getBoundingClientRect(), pr = pad.getBoundingClientRect();
    pad.style.left = (real.left + real.width / 2 - (pb.left - pr.left + pb.width / 2)) + "px";
    pad.style.top = (real.top + real.height / 2 - (pb.top - pr.top + pb.height / 2)) + "px";
    const cx = real.left + real.width / 2, cy = real.top + real.height / 2;

    // the flyer: outer moves X, middle moves Y, inner scales/tilts
    const fly = document.createElement("div");
    fly.className = "fly-photo";
    fly.style.cssText = `left:${sx}px;top:${sy}px;width:${s}px;height:${s}px`;
    fly.innerHTML = `<div class="y" style="width:100%;height:100%"><div class="p" style="background-image:url('${(img.currentSrc || img.src).replace(/'/g, "%27")}')"></div></div>`;
    document.body.appendChild(fly);
    const y = fly.firstChild, p = y.firstChild;
    const dx = cx - (sx + s / 2), dy = cy - (sy + s / 2);
    const k = 22 / s;
    const D = Math.round(Math.min(760, Math.max(560, Math.hypot(dx, dy) * 0.9)));

    pad.animate([{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "scale(1)" }], { duration: 160, easing: "ease-out", fill: "backwards" });
    fly.animate([{ transform: "translateX(0)" }, { transform: `translateX(${dx}px)` }], { duration: D, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" });
    y.animate([{ transform: "translateY(0)" }, { transform: `translateY(${dy}px)` }], { duration: D, easing: "cubic-bezier(.3,.75,.4,1)", fill: "forwards" });
    const shrink = p.animate([
      { transform: "scale(1) rotate(0deg)", borderRadius: "6px" },
      { transform: "scale(1.06) rotate(-3deg)", borderRadius: "8px", offset: .14 },
      { transform: `scale(${k * 1.15}) rotate(-10deg)`, borderRadius: "40%", offset: .88, opacity: 1 },
      { transform: `scale(${k * .55}) rotate(-12deg)`, borderRadius: "50%", opacity: 0 },
    ], { duration: D, easing: "cubic-bezier(.4,0,.3,1)", fill: "forwards" });

    // landing: bump + roll, then the lit copy fades back under the overlay
    shrink.finished.then(() => {
      fly.remove();
      pad.animate([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(1)" }], { duration: 340, easing: "cubic-bezier(.3,1.4,.5,1)" });
      pad.querySelector(".roll").animate([{ transform: "translateY(0)" }, { transform: "translateY(-20px)" }], { duration: 320, delay: 40, easing: "cubic-bezier(.3,1.3,.5,1)", fill: "forwards" });
      pad.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: 900, easing: "ease-in", fill: "forwards" }).finished.then(() => pad.remove());
    }).catch(() => { fly.remove(); pad.remove(); });
  }
  // per-side meter toward free shipping; fills animate from where they were last time
  const lastFill = {};
  // p = {side, sub, free}; preview = this piece's price when it isn't in the cart yet (shows where adding it lands)
  function meterHTML(p, two, preview) {
    const goal = (C.SHIPPING || {}).free_over || 150;
    const to = p.campus ? 1 : Math.min(1, p.sub / goal), from = lastFill[p.side] ?? 0;
    const after = preview ? Math.min(1, (p.sub + preview) / goal) : 0;
    let label;
    if (p.campus) label = `<b>Free with ${C.CAMPUS.name ? esc(C.CAMPUS.name) + " " : ""}campus delivery ✓</b>`;
    else if (p.free) label = `<b>Free shipping unlocked ✓</b>`;
    else if (preview && p.sub + preview >= goal) label = `<span><b>${money2(goal - p.sub)}</b> away · <b>adding this ships free</b></span>`;
    else if (preview) label = `<span><b>${money2(goal - p.sub)}</b> away from free shipping · this gets you to ${money2(goal - p.sub - preview)}</span>`;
    else label = `<span><b>${money2(goal - p.sub)}</b> away from free shipping</span>`;
    return `<div class="ship-meter${p.free ? " is-free" : ""}${p.free && !p.campus && from < 1 && !preview ? " just-unlocked" : ""}" data-side="${esc(p.side)}" data-to="${to}">
      <div class="sm-top">${label}${two ? `<span>${esc(p.side)} · ${esc(SIDES[p.side]?.owner || "")}</span>` : ""}</div>
      <div class="sm-track">${preview && !p.free ? `<i class="ghost" style="transform:scaleX(${after})"></i>` : ""}<i class="fill" style="transform:scaleX(${REDUCE ? to : from})"></i></div></div>`;
  }
  function runMeters(root) {
    root.querySelectorAll(".ship-meter").forEach(m => {
      const to = +m.dataset.to, bar = m.querySelector("i.fill");
      lastFill[m.dataset.side] = to;
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transform = `scaleX(${to})`; }));
    });
  }
  // in the popup, on every available piece once the cart has anything: this piece's side, with a preview of
  // where adding this piece would land if it isn't in the cart yet
  function itemMeter(i, animate) {
    const box = $("#mActions"); box.querySelectorAll(".m-meter").forEach(e => e.remove());
    if (!i || i.status !== "available" || !CART.length) return;
    const all = CART.map(id => ITEMS.find(x => String(x.id) === id)).filter(Boolean);
    const mine = all.filter(x => x.side === i.side);
    const goal = (C.SHIPPING || {}).free_over || 150;
    const sub = mine.reduce((s, x) => s + Number(x.price), 0);
    const campus = isCampus();   // campus: same meter, shown full and free, so the popup keeps its size
    const p = { side: i.side, sub, free: campus || sub >= goal, campus };
    const two = all.some(x => x.side !== i.side);
    if (!animate && !campus) lastFill[p.side] = Math.min(1, sub / goal);
    const wrap = document.createElement("div"); wrap.className = "m-meter";
    wrap.innerHTML = meterHTML(p, two, inCart(i.id) || campus ? 0 : Number(i.price));
    (box.querySelector("[data-opencart]") || box.querySelector("[data-add]") || box.querySelector("[data-card]"))?.after(wrap);
    runMeters(wrap);
  }
  // back from Square after paying: say thanks (the payment marks the piece sold on its own)
  function thanks() {
    const t = document.createElement("div");
    t.className = "paid-toast";
    t.innerHTML = `<b>Thank you, your order is in.</b> We'll ship it within 2 days and email you the tracking. Questions? <a href="${DM_URL}" target="_blank" rel="noopener">DM us</a>.`;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 12000);
  }

  function route() {
    const [a, b] = location.hash.replace(/^#\/?/, "").split("/");
    if ((a === "item" || a === "i") && b) { if (view !== "store") showStore(st.side || "all"); openItem(decodeURIComponent(b)); return; }
    closeModal(); modalPushed = false;
    if (a === "508" || a === "732" || a === "all") {
      if (view !== "store") DCFX.run(a === "all" ? "wipe" : a, () => showStore(a), fxLabel(a));
      else switchSide(a);
    } else if (view === "store") backToMap();
  }
  addEventListener("popstate", route);

  // ======================= BOOT =======================
  // one site-wide free-shipping line instead of a tag on every piece
  if ((C.SHIPPING || {}).free_over) $("#shipStrip").textContent = `Free shipping on orders $${C.SHIPPING.free_over}+`;
  map = buildMap(); warmHero();
  DC.list().then(items => { ITEMS = (items || []).map(i => ({ ...i, photos: (i.photos || []).filter(p => !(C.HIDE_PHOTOS || []).some(h => String(p).includes(h))) })); computeJustSold(); warmFeat(); }).catch(err => { console.error("Inventory failed to load", err); ITEMS = []; })
    .then(() => {
      // ?i=<code> share links (a query survives Instagram's redirect and skips a cached old page): turn into #/i/<code>
      const q = new URLSearchParams(location.search).get("i");
      if (q) history.replaceState(null, "", location.pathname + "#/i/" + encodeURIComponent(q));
      const [a, b] = location.hash.replace(/^#\/?/, "").split("/");
      if ((a === "item" || a === "i") && b) { const it = findItem(decodeURIComponent(b)); showStore(it?.side || "all"); openItem(decodeURIComponent(b)); }
      else if (a === "paid") {
        if (b === "cart") CART = []; else if (b) CART = CART.filter(x => x !== decodeURIComponent(b));
        history.replaceState(null, "", "#/all"); showStore("all"); thanks();
      }
      else if (SIDES[a] || a === "all") showStore(a);
      map.justIn(0);
      pruneCart(); saveCart();
    });
})();
