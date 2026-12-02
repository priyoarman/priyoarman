// Light-mode cursor effect: airliners cruising above the cloud deck, seen through a magnifying lens.
// Used by CosmicBackground.jsx: drawPlanes(ctx, s, dt).
// It reads `s.net` (the eased cursor state) and stores its own state on `s.planes`.
//
// The light-mode sky is a view from altitude: a sea of clouds below the horizon, open sky above.
// Planes cruise across the whole screen, each on its own heading (left, right or diagonal, never
// straight up or down), drawn side-on and turned to face where they're going, lit from above.
// Normally they're only faint specks. Around the cursor a round lens fisheye-magnifies the sky:
// planes inside it grow into detailed airliners trailing contrails, largest at the centre,
// blending back into specks at the rim.

const LENS_RADIUS = 150; // px
const LENS_ZOOM = 4; // magnification at the lens centre
const PLANE_LENGTH = 16; // px at 1x; times the zoom inside the lens
const MAX_TILT = (25 * Math.PI) / 180; // steepest heading off horizontal
const DIAGONAL_SHARE = 0.25; // the rest fly level
const LENGTH_SCALE = 0.82; // shortens planes nose-to-tail without making them thinner
// Outside the lens each plane is just a tiny dot.
const SPECK_COLOR = "40,52,78";
const SPECK_ALPHA = 0.55;
const speckRadius = (p) => 0.79 + 0.36 * p.size; // 2-2.5px across
// Generic liveries: every plane is white plus one colour, painted in one of a few classic layouts.
const LIVERY_COLORS = [
  "#1f3f7a", // navy
  "#c62a32", // red
  "#0f7f73", // teal
  "#e2761b", // orange
  "#5d3b93", // purple
  "#2b8ad0", // sky blue
  "#2e8b3e", // green
  "#7c1d3c", // maroon
];
// belly: white top, coloured underside. crown: coloured top, white underside.
// swoosh: white body with a colour sweep rising from mid-body into the tail.
const LIVERY_STYLES = ["belly", "crown", "swoosh"];

const rand = (min, max) => min + Math.random() * (max - min);

// ---------- the airliner sprite ----------

// Drawn once per livery, side view, nose to the right, at high resolution so it stays crisp
// when magnified. Units: the fuselage runs from x = -100 (tail) to x = 108 (nose).
const SPRITE_SCALE = 2.4;
const SPRITE_W = 240;
const SPRITE_H = 96;
const SPRITE_CX = 124; // where the plane's centre sits in the sprite
const SPRITE_CY = 56;
const SPRITE_LEN = 216; // nose-to-tail span in sprite units
const sprites = new Map();

function fuselagePath(g) {
  g.beginPath();
  g.moveTo(-102, -6);
  g.lineTo(84, -8);
  g.bezierCurveTo(98, -8, 108, -3, 108, 1);
  g.bezierCurveTo(108, 5, 98, 8, 84, 8);
  g.lineTo(-44, 8);
  g.bezierCurveTo(-66, 8, -88, 2, -104, -3);
  g.closePath();
}

// The livery's coloured areas on the fuselage (drawn clipped to it).
function paintLivery(g, color, style) {
  g.fillStyle = color;
  g.beginPath();
  if (style === "belly") {
    g.rect(-115, 0.6, 230, 12);
  } else if (style === "crown") {
    g.rect(-115, -14, 230, 14.6);
  } else {
    g.moveTo(96, 12);
    g.bezierCurveTo(40, 4, -40, 6, -106, -9);
    g.lineTo(-115, 12);
    g.closePath();
  }
  g.fill();
}

function planeSprite(color, style) {
  const key = `${color}|${style}`;
  if (sprites.has(key)) return sprites.get(key);
  const c = document.createElement("canvas");
  c.width = SPRITE_W * SPRITE_SCALE;
  c.height = SPRITE_H * SPRITE_SCALE;
  const g = c.getContext("2d");
  g.scale(SPRITE_SCALE, SPRITE_SCALE);
  g.translate(SPRITE_CX, SPRITE_CY);
  g.lineJoin = "round";
  const outline = "rgba(40,50,70,0.35)";

  // far wing, peeking out above the fuselage and in its shade
  g.fillStyle = "#8f9bab";
  g.beginPath();
  g.moveTo(14, -4);
  g.lineTo(-22, -11);
  g.lineTo(-30, -11);
  g.lineTo(-8, -4);
  g.closePath();
  g.fill();

  // far tailplane
  g.beginPath();
  g.moveTo(-80, -3);
  g.lineTo(-100, -8);
  g.lineTo(-107, -8);
  g.lineTo(-96, -3);
  g.closePath();
  g.fill();

  // tail fin, with a soft sheen
  const finGrad = g.createLinearGradient(0, -44, 0, -4);
  finGrad.addColorStop(0, color);
  finGrad.addColorStop(1, shade(color, 0.75));
  g.fillStyle = finGrad;
  g.beginPath();
  g.moveTo(-64, -6);
  g.bezierCurveTo(-78, -14, -92, -30, -100, -44);
  g.lineTo(-112, -44);
  g.bezierCurveTo(-110, -30, -106, -14, -102, -4);
  g.closePath();
  g.fill();
  g.strokeStyle = outline;
  g.lineWidth = 0.6;
  g.stroke();

  // fuselage: white with the livery colour, then sunlit on top and shaded along the belly
  g.save();
  fuselagePath(g);
  g.clip();
  g.fillStyle = "#fbfcfd";
  g.fillRect(-115, -12, 230, 24);
  paintLivery(g, color, style);
  const light = g.createLinearGradient(0, -8, 0, 8);
  light.addColorStop(0, "rgba(255,255,255,0.35)");
  light.addColorStop(0.4, "rgba(255,255,255,0)");
  light.addColorStop(0.7, "rgba(20,30,50,0.06)");
  light.addColorStop(1, "rgba(20,30,50,0.38)");
  g.fillStyle = light;
  g.fillRect(-115, -12, 230, 24);
  g.restore();
  fuselagePath(g);
  g.strokeStyle = outline;
  g.lineWidth = 0.7;
  g.stroke();

  // cabin windows and cockpit
  // windows: dark on white paint, pale on the coloured crown
  g.fillStyle = style === "crown" ? "rgba(230,238,248,0.85)" : "rgba(35,48,70,0.75)";
  for (let x = -60; x <= 78; x += 4.2) {
    if (x > 6 && x < 14) continue; // over-wing exit
    g.beginPath();
    g.arc(x, -2, 0.9, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.moveTo(94, -4.8);
  g.lineTo(102, -3.6);
  g.lineTo(103.5, -1.6);
  g.lineTo(95, -2);
  g.closePath();
  g.fill();

  // near tailplane
  g.fillStyle = "#b9c3cf";
  g.beginPath();
  g.moveTo(-78, 0);
  g.lineTo(-106, 5);
  g.lineTo(-114, 5);
  g.lineTo(-98, -1);
  g.closePath();
  g.fill();
  g.strokeStyle = outline;
  g.lineWidth = 0.5;
  g.stroke();

  // near wing, swept back and down from the lower fuselage
  const wing = g.createLinearGradient(0, 4, 0, 22);
  wing.addColorStop(0, "#c8d0da");
  wing.addColorStop(1, "#8794a6");
  g.fillStyle = wing;
  g.beginPath();
  g.moveTo(22, 5);
  g.lineTo(-30, 22);
  g.lineTo(-42, 22);
  g.lineTo(-14, 6);
  g.closePath();
  g.fill();
  g.stroke();

  // engine under the wing
  const eng = g.createLinearGradient(0, 8, 0, 18);
  if (style === "crown") {
    eng.addColorStop(0, "#eef1f5");
    eng.addColorStop(1, "#8b97a8");
  } else {
    // engines carry the livery colour
    eng.addColorStop(0, shade(color, 1.1));
    eng.addColorStop(1, shade(color, 0.65));
  }
  g.fillStyle = eng;
  g.beginPath();
  g.roundRect(6, 9, 26, 9, 4.5);
  g.fill();
  g.stroke();
  g.fillStyle = "#3a4558"; // intake
  g.beginPath();
  g.ellipse(31, 13.5, 1.6, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#c2cad5"; // pylon
  g.fillRect(12, 6, 10, 3);

  sprites.set(key, c);
  return c;
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.min(255, Math.round(v * k));
  const r = ch((n >> 16) & 255);
  const gg = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `rgb(${r},${gg},${b})`;
}

// ---------- the fleet ----------

function spawnPlane(w, h, onScreen) {
  // left or right: most fly level, the rest on a clear diagonal up or down, never vertical
  const tilt =
    Math.random() < DIAGONAL_SHARE
      ? (Math.random() < 0.5 ? -1 : 1) * rand(MAX_TILT * 0.5, MAX_TILT)
      : 0;
  const heading = Math.random() < 0.5 ? tilt : Math.PI - tilt;
  const vx = Math.cos(heading);
  const vy = Math.sin(heading);
  const size = rand(0.6, 1.3); // distance: nearer planes are bigger and faster
  let x = Math.random() * w;
  let y = Math.random() * h;
  if (!onScreen) {
    // come in from just past the edge the plane is flying away from
    const m = 40;
    if (Math.abs(vx) > Math.abs(vy)) x = vx > 0 ? -m : w + m;
    else y = vy > 0 ? -m : h + m;
  }
  const p = {
    x,
    y,
    vx,
    vy,
    speed: (12 + 18 * Math.random()) * size, // px/s
    size,
    color: LIVERY_COLORS[(Math.random() * LIVERY_COLORS.length) | 0],
    style: LIVERY_STYLES[(Math.random() * LIVERY_STYLES.length) | 0],
  };
  return p;
}

function makePlanes(w, h) {
  // about three planes in the lens at a time
  const count = Math.round((w * h) / 24000);
  const planes = Array.from({ length: count }, () => spawnPlane(w, h, true));
  return planes.sort((a, b) => a.size - b.size); // far ones first, so near ones draw on top
}

// Fisheye (Sarkar–Brown): a point at distance d from the lens centre moves out to f(d); the
// mapping is continuous at the rim, so the lens blends into the sky around it.
function lensMap(L, x, y) {
  const dx = x - L.x;
  const dy = y - L.y;
  const d = Math.hypot(dx, dy);
  if (d >= L.r || L.k < 0.001) return { x, y, z: 1 };
  const u = d / L.r;
  const z = (L.k + 1) / (L.k * u + 1); // local magnification: k+1 at the centre, 1 at the rim
  return { x: L.x + dx * z, y: L.y + dy * z, z };
}

// A contrail streams from the engines, starting a little behind the plane, widening and fading.
function drawContrail(ctx, L, p) {
  const len = PLANE_LENGTH * p.size;
  const steps = 14;
  const stepLen = 4.5 * p.size;
  const ex = p.x - p.vx * len * LENGTH_SCALE * 0.55; // just behind the tail
  const ey = p.y - p.vy * len * LENGTH_SCALE * 0.55;
  let prev = null;
  for (let j = 0; j <= steps; j++) {
    const back = j * stepLen;
    const q = lensMap(L, ex - p.vx * back, ey - p.vy * back);
    if (prev) {
      const t = j / steps;
      const a = Math.min(1, j / 2) * (1 - t) * 0.8 * L.a; // forms just behind, then dissipates
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = (0.35 + 0.6 * t) * q.z * p.size;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
    prev = q;
  }
}

function drawLens(ctx, L) {
  const glow = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r);
  glow.addColorStop(0, `rgba(255,255,255,${0.1 * L.a})`);
  glow.addColorStop(0.85, `rgba(255,255,255,${0.05 * L.a})`);
  glow.addColorStop(1, `rgba(255,255,255,${0.16 * L.a})`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(L.x, L.y, L.r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawPlanes(ctx, s, dt) {
  const { w, h, net: C } = s;
  if (!s.planes) s.planes = makePlanes(w, h);
  const planes = s.planes;

  for (let i = 0; i < planes.length; i++) {
    const p = planes[i];
    p.x += p.vx * p.speed * dt;
    p.y += p.vy * p.speed * dt;
    if (p.x < -60 || p.x > w + 60 || p.y < -60 || p.y > h + 60) {
      const next = spawnPlane(w, h, false);
      next.speed = (next.speed / next.size) * p.size;
      next.size = p.size; // keep the far-to-near draw order
      planes[i] = next;
    }
  }

  const a = C.seen ? C.a : 0;
  const L = { x: C.x, y: C.y, r: LENS_RADIUS, k: (LENS_ZOOM - 1) * a, a };
  const lensOn = a > 0.01;

  // specks outside the lens; farther planes are hazier
  for (const p of planes) {
    if (lensOn && Math.hypot(p.x - L.x, p.y - L.y) < L.r) continue;
    ctx.fillStyle = `rgba(${SPECK_COLOR},${SPECK_ALPHA * (0.6 + 0.4 * p.size)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, speckRadius(p), 0, Math.PI * 2);
    ctx.fill();
  }
  if (!lensOn) return;

  ctx.save();
  drawLens(ctx, L);
  ctx.beginPath();
  ctx.arc(L.x, L.y, L.r, 0, Math.PI * 2);
  ctx.clip();
  ctx.lineCap = "butt"; // round caps would overlap into beads along the trail
  for (const p of planes) {
    // include planes just outside the rim so their contrails don't pop in
    if (Math.hypot(p.x - L.x, p.y - L.y) > L.r + 90) continue;
    drawContrail(ctx, L, p);
  }
  for (const p of planes) {
    if (Math.hypot(p.x - L.x, p.y - L.y) >= L.r) continue;
    const q = lensMap(L, p.x, p.y);
    // blend from a speck at the rim to a full airliner as the zoom grows
    const t = Math.min(1, Math.max(0, (q.z - 1) / 1.2));
    if (t < 1) {
      ctx.fillStyle = `rgba(${SPECK_COLOR},${SPECK_ALPHA * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(q.x, q.y, speckRadius(p) * q.z, 0, Math.PI * 2);
      ctx.fill();
    }
    if (t > 0) {
      const sprite = planeSprite(p.color, p.style);
      const k = (PLANE_LENGTH * p.size * q.z) / SPRITE_LEN; // sprite units -> px
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(Math.atan2(p.vy, p.vx)); // nose along the heading
      // planes heading leftwards are flipped top-to-bottom so they never fly upside down
      ctx.scale(k * LENGTH_SCALE, p.vx < 0 ? -k : k);
      ctx.globalAlpha = t * (0.75 + 0.25 * Math.min(1, p.size)); // a touch of haze on far planes
      ctx.drawImage(sprite, -SPRITE_CX, -SPRITE_CY, SPRITE_W, SPRITE_H);
      ctx.restore();
    }
  }
  ctx.restore();
}
