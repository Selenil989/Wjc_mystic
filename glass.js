// 깨진 유리 배경. 조각은 커서를 따라 깊이별로 조금씩 밀리고, 빛은 커서 쪽 조각에 비친다.
// 읽는 글은 움직이지 않는다. 움직일 것이 없으면 그리기를 멈춘다.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)"), light = matchMedia("(prefers-color-scheme: light)");
  const W = 1600, H = 1000, CX = 850, CY = 190, TAU = Math.PI * 2;
  const COLORS = {
    dark: { back: [28, 31, 48], low: [30, 33, 51], high: [41, 45, 67], glow: [150, 176, 204], edge: [134, 201, 204], sky: ["#5f5a86", "#4f7f8c", "#8b93b4"], bar: "#1c1f30", shine: "190,224,234", shade: "8,10,20", bits: ["#c9ab78", "#74b0b4", "#8f80b8", "#a9afc8"] },
    light: { back: [233, 235, 241], low: [226, 229, 238], high: [239, 241, 246], glow: [255, 255, 255], edge: [92, 122, 140], sky: ["#cdc6e0", "#b5d6da", "#f6f4ec"], bar: "#aeb5c9", shine: "255,255,255", shade: "84,100,128", bits: ["#dcc08c", "#93c5ca", "#b3a6d3", "#c3c8d8"] } };
  // 무늬는 씨앗으로 정해져 늘 같다.
  let seed = 11;
  const rnd = (a = 0, b = 1) => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return a + ((t ^ t >>> 14) >>> 0) / 4294967296 * (b - a); };
  const panes = [], holes = [], bits = [];
  {
    const N = 19, rings = [0, 60, 130, 235, 390, 580, 800, 1080, 1500], turn = Array.from({ length: N }, (_, i) => (i + rnd(-.34, .34)) * TAU / N);
    const P = rings.map((r, j) => turn.map(a => { const d = r * rnd(.8, 1.22), b = a + rnd(-.05, .05) * (j > 1); return [CX + d * Math.cos(b) * 1.15, CY + d * Math.sin(b)]; }));
    const put = (q, j) => {
      const x = q.reduce((s, p) => s + p[0], 0) / q.length, y = q.reduce((s, p) => s + p[1], 0) / q.length;
      // 설명 글이 놓이는 왼쪽 아래는 뚫지 않는다.
      const open = j < 2 || y < 330 && (x > 700 || y < 170) && rnd() < [0, 0, .62, .16][j];
      if (open) return holes.push(q);
      panes.push({ q, x, y, deep: 1 / (1 + Math.hypot(x - CX, y - CY) / 260), tone: j < 6 ? rnd() ** 1.6 : rnd() * .3, face: rnd(0, TAU), kx: 0, ky: 0 });
    };
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) {
      const k = (i + 1) % N, a = P[j][i], b = P[j + 1][i], c = P[j + 1][k], d = P[j][k];
      if (!j) put([a, b, c], j); else if (rnd() < .45) { put([a, b, c], j); put([a, c, d], j); } else put([a, b, c, d], j);
    }
    for (let n = 0; n < 34; n++) {
      const a = rnd(0, TAU), d = rnd(170, 620), s = rnd(7, 22), t = rnd(0, TAU), x = CX + d * Math.cos(a) * 1.15, y = CY + d * Math.sin(a) * .8;
      // 글이 놓이는 왼쪽 아래와 맨 위 탭 줄은 비워 둔다.
      if (y < 115 || x < 900 && y > 400 || x < 640 && y > 150) continue;
      bits.push({ x, y, deep: rnd(.6, 1.5), color: n % 4, q: [0, 2, 4.1].map(o => [s * rnd(.7, 1.9) * Math.cos(t + o), s * rnd(.5, 1.2) * Math.sin(t + o)]) });
    }
  }
  const mix = (a, b, k) => `rgb(${a.map((v, i) => v + (b[i] - v) * k | 0)})`;
  const near = (x, y, r) => Math.exp(-(x * x + y * y) / (r * r));

  const views = [...document.querySelectorAll("canvas.glass")].map(el => ({ el, g: el.getContext("2d"), zoom: +el.dataset.zoom || 1, born: 0, cracks: [] }));
  const title = document.querySelector("h1"), cards = [...document.querySelectorAll(".tilt")];
  let px = null, py = 0, mx = 0, my = 0, lx = CX, ly = CY, running = 0, last = 0, sharp = Math.min(devicePixelRatio, 1.5), slow = 0;
  const colors = () => COLORS[document.documentElement.dataset.theme || (light.matches ? "light" : "dark")];

  function fit(v) {
    const w = v.el.clientWidth, h = v.el.clientHeight;
    if (!w || !h) return false;
    const W2 = Math.round(w * sharp), H2 = Math.round(h * sharp);
    if (v.el.width !== W2 || v.el.height !== H2) { v.el.width = W2; v.el.height = H2; }
    const zoom = v.zoom > 1 && w < 960 ? 1.9 : v.zoom;
    // 좁은 화면에서는 뚫린 곳을 위로 올려 글과 겹치지 않게 한다.
    const up = w < 960 ? 60 : 0;
    v.s = Math.max(w * zoom / W, h / (H - up)); v.y = -up * v.s;
    v.x = v.zoom > 1 ? 0 : (w - W * v.s) * (w < 960 ? .56 : .5);
    return true;
  }
  const shape = (g, q, x = 0, y = 0) => { g.beginPath(); for (const p of q) g.lineTo(p[0] + x, p[1] + y); g.closePath(); };
  // 누른 자리의 금. 곧게 뻗는 금에서 가지가 갈라지고, 둥근 금이 그 사이를 잇는다. 매번 모양이 다르다.
  const R = Math.random, GROW = 300, HOLD = 3200, HEAL = 1500, pad = document.createElement("canvas"), pg = pad.getContext("2d");
  function shatter(x, y, u) {
    const reach = (150 + R() * 70) * u, n = 9 + (R() * 4 | 0), bends = [.2, .45, .72, 1], first = R() * TAU;
    const spokes = Array.from({ length: n }, (_, i) => {
      let a = first + (i + (R() - .5) * .62) * TAU / n;
      const long = reach * (i % 3 ? .42 + R() * .3 : .8 + R() * .2), q = [[x, y]];
      for (const k of bends) {
        const d = reach * k * (.86 + R() * .28);
        a += (R() - .5) * .16;
        if (d >= long) { q.push([x + long * Math.cos(a), y + long * Math.sin(a)]); break; }
        q.push([x + d * Math.cos(a), y + d * Math.sin(a)]);
      }
      return { q, a };
    });
    const lines = new Path2D(), wide = p => u * (.3 + 1.5 * Math.max(0, 1 - Math.hypot(p[0] - x, p[1] - y) / reach) ** 1.3);
    // 바깥으로 갈수록 가늘어지는 금 하나
    const line = (q, thin = 1) => {
      const side = [], back = [];
      q.forEach((p, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = i === q.length - 1 && thin === 1 ? 0 : wide(p) * thin / 2, nx = (a[1] - b[1]) / l * w, ny = (b[0] - a[0]) / l * w; side.push([p[0] + nx, p[1] + ny]); back.unshift([p[0] - nx, p[1] - ny]); });
      [...side, ...back].forEach((p, i) => i ? lines.lineTo(...p) : lines.moveTo(...p)); lines.closePath();
    };
    // 금 q에서 가운데로부터 d만큼 떨어진 점, 그리고 두 거리 사이의 길
    const out = p => Math.hypot(p[0] - x, p[1] - y);
    const spot = (q, d) => { const i = Math.max(1, q.findIndex(p => out(p) >= d)), a = q[i - 1], b = q[i], f = (d - out(a)) / (out(b) - out(a) || 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
    const part = (q, d, e) => [spot(q, d), ...q.filter(p => out(p) > d && out(p) < e), spot(q, e)];
    const faces = [];
    spokes.forEach(({ q, a }, i) => {
      line(q);
      if (q.length > 3 && R() < .75) {
        const b = a + (R() < .5 ? -1 : 1) * (.3 + R() * .35), l = reach * (.14 + R() * .16), p = q[2 + (R() * (q.length - 3) | 0)], m = [p[0] + l * .5 * Math.cos(b), p[1] + l * .5 * Math.sin(b)], e = b + (R() - .5) * .35;
        line([p, m, [m[0] + l * .6 * Math.cos(e), m[1] + l * .6 * Math.sin(e)]]);
      }
      // 이웃한 두 금 사이를 서로 다른 높이에서 끊어 조각을 만든다.
      const r = spokes[(i + 1) % n].q, end = Math.min(out(q.at(-1)), out(r.at(-1))) * .97;
      let q0 = 0, r0 = 0;
      for (const [near, wide, odds] of [[.06, .07, .8], [.24, .2, .9], [.55, .22, .6]]) {
        const d = reach * (near + R() * wide), e = d * (.78 + R() * .5);
        if (R() > odds || d > end || e > end || d <= q0 || e <= r0) continue;
        line([spot(q, d), spot(r, e)], .75);
        const f = new Path2D(); [...part(q, q0, d), ...part(r, r0, e).reverse()].forEach((p, j) => j ? f.lineTo(...p) : f.moveTo(...p)); f.closePath();
        const turn = R() * TAU, push = u * (3 + R() * 5), m = spot(q, d), o = spot(r, e);
        faces.push({ f, turn, dx: Math.cos(turn) * push, dy: Math.sin(turn) * push, x: (m[0] + o[0] + x) / 3, y: (m[1] + o[1] + y) / 3 });
        q0 = d; r0 = e;
      }
    });
    const chips = Array.from({ length: 7 + R() * 4 | 0 }, () => { const a = R() * TAU, s = (2.5 + R() * 4.5) * u; return { a, far: (8 + R() * 20) * u, vx: Math.cos(a) * (18 + R() * 40) * u, vy: (Math.sin(a) * 32 - 34 - R() * 30) * u, spin: (R() - .5) * 7, turn: R() * TAU, q: [0, 2, 4.2].map(o => [s * (.6 + R() * .6) * Math.cos(o), s * (.6 + R() * .6) * Math.sin(o)]) }; });
    return { x, y, u, reach, lines, faces, chips, at: performance.now(), heal: HOLD };
  }
  function broken(v, b, now, c) {
    const { g } = v, age = now - b.at, { x, y, u } = b, h = Math.min(1, Math.max(0, (age - b.heal) / HEAL)), mend = h * h * (3 - 2 * h), a = 1 - mend;
    const far = b.reach * 1.35 * (1 - (1 - Math.min(1, age / GROW)) ** 3) * (1 - mend * .5);
    if (far < 1) return;
    // 조각마다 뒤의 그림을 조금 어긋나게 비춰 두께를 느끼게 한다.
    const k = v.s * sharp, w = Math.ceil(b.reach * 1.2 * k), sx = (x * v.s + v.x) * sharp, sy = (y * v.s + v.y) * sharp;
    // 느린 컴퓨터에서는 비치는 그림과 가장자리를 빼고 빛만 입힌다.
    const rich = sharp >= 1;
    if (rich && pad.width < w) pad.width = pad.height = w;
    if (rich) pg.clearRect(0, 0, w, w), pg.drawImage(v.el, sx - w / 2, sy - w / 2, w, w, 0, 0, w, w);
    g.save(); g.beginPath(); g.arc(x, y, far, 0, TAU); g.clip();
    const side = w / k / 2;
    for (const f of b.faces) {
      const lit = Math.cos(Math.atan2(ly - f.y, lx - f.x) - f.turn);
      const tint = `rgba(${lit > 0 ? c.shine : c.shade},${Math.abs(lit) * .17 * a})`;
      if (!rich) { g.fillStyle = tint; g.fill(f.f); continue; }
      g.save(); g.clip(f.f); g.drawImage(pad, 0, 0, w, w, x - side + f.dx * a, y - side + f.dy * a, side * 2, side * 2);
      g.fillStyle = tint; g.fillRect(x - side, y - side, side * 2, side * 2);
      // 안쪽 가장자리의 밝은 면과 어두운 면
      g.lineWidth = 2.6 * u; g.translate(u, u); g.strokeStyle = `rgba(${c.shine},${.24 * a})`; g.stroke(f.f); g.translate(-2 * u, -2 * u); g.strokeStyle = `rgba(${c.shade},${.28 * a})`; g.stroke(f.f); g.restore();
    }
    g.translate(u * .8, u); g.fillStyle = `rgba(${c.shade},${.5 * a})`; g.fill(b.lines);
    g.translate(-u * .8, -u); g.fillStyle = `rgba(${c.shine},${.62 * a})`; g.fill(b.lines);
    g.restore();
    const t = age / 1000;
    if (t < 1.1) for (const p of b.chips) {
      g.save(); g.globalAlpha = Math.min(1, t * 14) * Math.min(1, (1.1 - t) * 2.2); g.translate(x + Math.cos(p.a) * p.far + p.vx * t, y + Math.sin(p.a) * p.far + p.vy * t + 150 * u * t * t); g.rotate(p.turn + p.spin * t);
      shape(g, p.q, u * .8, u * .9); g.fillStyle = `rgba(${c.shade},.5)`; g.fill();
      shape(g, p.q); g.fillStyle = mix(c.high, c.glow, .55); g.fill(); g.lineWidth = .6 * u; g.strokeStyle = `rgba(${c.shine},.8)`; g.stroke(); g.restore();
    }
  }
  function draw(v, now) {
    const { g, s } = v, c = colors(), k = s * sharp;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = mix(c.back, c.back, 0); g.fillRect(0, 0, v.el.width, v.el.height);
    g.setTransform(k, 0, 0, k, v.x * sharp, v.y * sharp);
    // 유리 너머의 창살. 가장 멀어서 커서와 반대로 조금 움직인다.
    g.save(); g.beginPath();
    for (const q of holes) { q.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); }
    g.clip(); g.translate(mx * 9, my * 6);
    g.fillStyle = c.sky[0]; g.fillRect(200, -50, 1300, 800);
    g.fillStyle = c.sky[1]; shape(g, [[560, -50], [1010, -50], [1300, 760], [900, 760]]); g.fill();
    g.fillStyle = c.sky[2]; shape(g, [[700, -50], [900, -50], [1090, 760], [960, 760]]); g.fill();
    g.fillStyle = c.bar; for (let x = 378; x < 1400; x += 92) g.fillRect(x, -50, 26, 800); g.fillRect(200, 372, 1300, 24);
    g.restore();
    g.lineWidth = 1.2 / Math.max(s, .6); g.lineJoin = "round";
    for (const p of panes) {
      const x = -mx * 15 * p.deep + p.kx, y = -my * 11 * p.deep + p.ky, dx = lx - p.x, dy = ly - p.y, lit = near(dx, dy, 360);
      const shine = lit * (.25 + .75 * Math.max(0, Math.cos(Math.atan2(dy, dx) - p.face)));
      shape(g, p.q, x, y);
      g.fillStyle = mix(c.low.map((a, i) => a + (c.high[i] - a) * p.tone), c.glow, shine * .3); g.fill();
      g.strokeStyle = `rgba(${c.edge},${.13 + lit * .3})`; g.stroke();
    }
    const t = still.matches ? 1 : Math.min(1, (now - v.born) / 900), out = 1 - (1 - t) ** 4;
    for (const b of bits) {
      g.save(); g.translate(CX + (b.x - CX) * out - mx * 24 * b.deep, CY + (b.y - CY) * out - my * 18 * b.deep); g.rotate((1 - out) * -3 + mx * .18 * b.deep); g.scale(.2 + .8 * out, .2 + .8 * out);
      shape(g, b.q); g.fillStyle = c.bits[b.color]; g.fill(); g.restore();
    }
    for (const b of v.cracks) broken(v, b, now, c);
    return t < 1 || v.cracks.length > 0;
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000), ease = 1 - Math.exp(-dt * 7);
    // 느린 컴퓨터에서는 그림을 덜 촘촘하게 그린다.
    if (now - last < 200) { slow = now - last > 26 ? slow + 1 : Math.max(0, slow - 1); if (slow > 15 && sharp > .75) { sharp = Math.max(.75, sharp * .7); slow = 0; } }
    last = now;
    const v = views.find(v => v.el.clientWidth);
    let more = false;
    if (v && fit(v)) {
      const r = v.el.getBoundingClientRect(), seen = r.bottom > 0;
      const on = px !== null && !still.matches, tx = on ? px / innerWidth * 2 - 1 : 0, ty = on ? py / innerHeight * 2 - 1 : 0;
      const gx = on ? (px - r.left - v.x) / v.s : CX, gy = on ? (py - r.top - v.y) / v.s : CY;
      mx += (tx - mx) * ease; my += (ty - my) * ease; lx += (gx - lx) * ease; ly += (gy - ly) * ease;
      more = Math.abs(tx - mx) + Math.abs(ty - my) > .002 || Math.abs(gx - lx) + Math.abs(gy - ly) > 1;
      for (const p of panes) if (p.kx || p.ky) { p.kx *= 1 - ease * .6; p.ky *= 1 - ease * .6; if (Math.abs(p.kx) + Math.abs(p.ky) < .05) p.kx = p.ky = 0; else more = true; }
      v.cracks = v.cracks.filter(b => now - b.at < b.heal + HEAL);
      v.born ||= now;
      if (seen) more = draw(v, now) || more; else if (!more) v.cracks = [];
      title.style.setProperty("--mx", mx.toFixed(3)); title.style.setProperty("--my", my.toFixed(3));
    }
    running = more ? requestAnimationFrame(frame) : 0;
  }
  const wake = () => { if (!running && !document.hidden) { last = performance.now(); running = requestAnimationFrame(frame); } };

  // 카드는 판만 기울고 그 위의 글은 그대로 있다.
  let waiting = false;
  function tilt() {
    waiting = false;
    const all = cards.map(el => [el, el.getBoundingClientRect()]);
    for (const [el, r] of all) {
      if (!r.width) continue;
      const x = (px - r.left) / r.width, y = (py - r.top) / r.height, over = px !== null && x > -.15 && x < 1.15 && y > -.15 && y < 1.15;
      el.classList.toggle("lit", over);
      if (!over) continue;
      el.style.setProperty("--gx", x * 100 + "%"); el.style.setProperty("--gy", y * 100 + "%");
      el.style.setProperty("--ry", (x - .5) * 5 + "deg"); el.style.setProperty("--rx", (.5 - y) * 4 + "deg");
    }
  }
  const moved = () => { if (still.matches) return; wake(); if (!waiting) { waiting = true; requestAnimationFrame(tilt); } };
  addEventListener("pointermove", e => { if (e.pointerType === "mouse") { px = e.clientX; py = e.clientY; moved(); } }, { passive: true });
  document.documentElement.addEventListener("mouseleave", () => { px = null; moved(); });
  addEventListener("scroll", () => px !== null && moved(), { passive: true });

  // 유리를 누르면 금이 간다. 휴대폰에서는 이것으로 반응한다.
  addEventListener("click", e => {
    const box = e.target.closest?.(".hero, .head");
    if (!box || still.matches || e.target.closest("button, a, input, select, label, .window, #ranking")) return;
    const v = views.find(v => box.contains(v.el));
    if (!v || !fit(v)) return;
    const r = v.el.getBoundingClientRect(), x = (e.clientX - r.left - v.x) / v.s, y = (e.clientY - r.top - v.y) / v.s;
    // 가까운 금이나 네 번째로 오래된 금은 먼저 아물게 해서 겹쳐 지저분해지지 않게 한다.
    const now = performance.now(), b = shatter(x, y, 1 / v.s);
    v.cracks.forEach((o, i) => { if (i < v.cracks.length - 2 || Math.hypot(o.x - x, o.y - y) < b.reach * .7) o.heal = Math.min(o.heal, now - o.at); });
    v.cracks = [...v.cracks.slice(-3), b];
    for (const p of panes) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1, f = Math.max(0, 1 - d / 260) * 6; p.kx += dx / d * f; p.ky += dy / d * f; }
    wake();
  });

  const again = new ResizeObserver(wake);
  for (const v of views) again.observe(v.el);
  addEventListener("theme", wake); light.addEventListener("change", wake); still.addEventListener("change", wake); document.addEventListener("visibilitychange", wake);
})();
