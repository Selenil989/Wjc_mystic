// 깨진 유리 배경. 조각은 커서를 따라 깊이별로 조금씩 밀리고, 빛은 커서 쪽 조각에 비친다.
// 읽는 글은 움직이지 않는다. 움직일 것이 없으면 그리기를 멈춘다.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)"), light = matchMedia("(prefers-color-scheme: light)");
  const W = 1600, H = 1000, CX = 850, CY = 190, TAU = Math.PI * 2;
  const COLORS = {
    dark: { back: [28, 31, 48], low: [30, 33, 51], high: [41, 45, 67], glow: [150, 176, 204], edge: [134, 201, 204], sky: ["#5f5a86", "#4f7f8c", "#8b93b4"], bar: "#1c1f30", bits: ["#c9ab78", "#74b0b4", "#8f80b8", "#a9afc8"] },
    light: { back: [233, 235, 241], low: [226, 229, 238], high: [239, 241, 246], glow: [255, 255, 255], edge: [92, 122, 140], sky: ["#cdc6e0", "#b5d6da", "#f6f4ec"], bar: "#aeb5c9", bits: ["#dcc08c", "#93c5ca", "#b3a6d3", "#c3c8d8"] } };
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
    for (const b of v.cracks) {
      const age = now - b.at, grow = Math.min(1, age / 240);
      g.strokeStyle = `rgba(${c.edge},${.75 * Math.min(1, (6000 - age) / 1500)})`;
      for (const q of b.lines) {
        const end = grow * (q.length - 1); g.beginPath(); g.moveTo(...q[0]);
        for (let i = 1; i < q.length && i - 1 < end; i++) { const f = Math.min(1, end - i + 1); g.lineTo(q[i - 1][0] + (q[i][0] - q[i - 1][0]) * f, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * f); }
        g.stroke();
      }
    }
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
      v.cracks = v.cracks.filter(b => now - b.at < 6000);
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
    const r = v.el.getBoundingClientRect(), x = (e.clientX - r.left - v.x) / v.s, y = (e.clientY - r.top - v.y) / v.s, reach = 190 / Math.max(v.s, .6);
    const n = 8, lines = Array.from({ length: n }, (_, i) => { let a = (i + Math.random() * .7) * TAU / n, d = 0; const q = [[x, y]]; for (let s = 0; s < 5; s++) { d += reach * (.08 + Math.random() * .2); a += (Math.random() - .5) * .3; q.push([x + d * Math.cos(a), y + d * Math.sin(a)]); } return q; });
    for (let i = 0; i < n; i++) if (Math.random() < .7) lines.push([lines[i][2], lines[(i + 1) % n][2]]);
    v.cracks = [...v.cracks.slice(-4), { at: performance.now(), lines }];
    for (const p of panes) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1, f = Math.max(0, 1 - d / 320) * 13; p.kx += dx / d * f; p.ky += dy / d * f; }
    wake();
  });

  const again = new ResizeObserver(wake);
  for (const v of views) again.observe(v.el);
  addEventListener("theme", wake); light.addEventListener("change", wake); still.addEventListener("change", wake); document.addEventListener("visibilitychange", wake);
})();
