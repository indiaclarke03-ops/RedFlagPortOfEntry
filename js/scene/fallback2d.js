// RED FLAG — Canvas2D fallback port scene.
// Used when the Pixi scene cannot start (no WebGL: hardware acceleration off or GPU blocklisted,
// or pixi.js failed to load). Same API as scene.js so the game drives it identically; no dependencies.
import { PALETTE } from '../core/config.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const C = Object.fromEntries(Object.entries(PALETTE).map(([k, v]) => [k, hex(v)]));
const HULLS = [C.cyan, C.magenta, C.amber, C.green, '#9a7bff'];
const BOX = ['#7d2433', '#1f4d6b', '#7a5418', '#245c46', '#4f2f6e', '#6b2a5a', '#1a6670', '#8a3c1c'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reduced = () => { try { return document.documentElement.classList.contains('reduced-motion') || window.__reducedMotion === true || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
function rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hashStr(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export function createFallbackScene(rootEl) {
  rootEl = rootEl || document.getElementById('scene-root') || document.body;
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  rootEl.appendChild(cv);
  const ctx = cv.getContext('2d');
  let w = 0, h = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = rootEl.clientWidth || innerWidth; h = rootEl.clientHeight || innerHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  };
  resize(); addEventListener('resize', resize);

  // static skyline (in 0..1 x units so it survives resizes)
  const r = rng(1337);
  const towers = [];
  for (let x = -0.02; x < 1.02;) { const tw = 0.02 + r() * 0.05; towers.push({ x, w: tw, h: 0.25 + r() * 0.6, seed: r() }); x += tw + r() * 0.01; }
  const signs = [{ x: 0.06, t: 'CUSTOMS', c: C.magenta }, { x: 0.3, t: 'NEXUS//BANK', c: C.cyan }, { x: 0.62, t: 'HALOGEN', c: C.amber }, { x: 0.85, t: 'KAIJU COLA', c: C.magenta }];

  let mode = 'title', tension = 0.2, alarmT = 0, t = 0, nextAmbient = 0.5;
  const ships = new Map(); // id → ship
  const ambient = [];
  const drops = Array.from({ length: 220 }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7 }));

  // layout: during a shift only the top ~45% of the screen is open to the port
  const band = () => (mode === 'shift' ? h * 0.45 : h);
  const horizon = () => band() * (mode === 'shift' ? 0.5 : 0.56);
  const laneY = (k) => horizon() + (band() - horizon()) * k; // k: 0 at horizon → 1 at band bottom

  function makeShip(id, name, color, k) {
    const sr = rng(hashStr(id));
    return { id, name: name || '', color: color || HULLS[Math.floor(sr() * HULLS.length)], boxes: Array.from({ length: 10 }, () => BOX[Math.floor(sr() * BOX.length)]),
      x: -0.15, k, tx: -0.15, tk: k, dir: 1, alpha: 1, state: 'arriving', beacon: false, outcome: null };
  }
  function drawShip(s) {
    const y = laneY(s.k), sc = (0.35 + s.k * 0.9) * Math.min(w, band() * 2.2) / 900;
    const x = s.x * w;
    ctx.save(); ctx.globalAlpha = s.alpha; ctx.translate(x, y); ctx.scale(sc * s.dir, sc);
    // reflection glow
    ctx.fillStyle = s.color; ctx.globalAlpha = s.alpha * 0.12; ctx.fillRect(-110, 6, 220, 26); ctx.globalAlpha = s.alpha;
    // hull
    ctx.fillStyle = '#121a33'; ctx.beginPath(); ctx.moveTo(-120, -20); ctx.lineTo(130, -20); ctx.lineTo(108, 8); ctx.lineTo(-108, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = s.color; ctx.fillRect(-112, -6, 232, 3);
    // containers
    s.boxes.forEach((b, i) => { ctx.fillStyle = b; ctx.fillRect(-80 + (i % 5) * 34, -40 - Math.floor(i / 5) * 18, 32, 17); });
    // bridge
    ctx.fillStyle = '#1d2442'; ctx.fillRect(-112, -58, 26, 38); ctx.fillStyle = '#bff9ff'; ctx.fillRect(-108, -52, 18, 3);
    if (s.beacon && Math.sin(t * 8) > 0) { ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(-99, -64, 6, 0, 7); ctx.fill(); }
    if (s.outcome === 'approve') { ctx.fillStyle = C.green; ctx.fillRect(-112, -6, 232, 3); }
    ctx.restore();
  }

  function frame(dt) {
    t += dt; alarmT = Math.max(0, alarmT - dt);
    const calm = reduced() ? 0.25 : 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const B = band(), HZ = horizon();
    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, HZ);
    sky.addColorStop(0, C.night); sky.addColorStop(0.6, '#1a1238'); sky.addColorStop(1, '#3a1848');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, HZ + 1);
    // skyline
    towers.forEach((tw) => {
      const th = tw.h * HZ * 0.7, x = tw.x * w, ww = tw.w * w;
      ctx.fillStyle = '#0d1226'; ctx.fillRect(x, HZ - th, ww, th);
      const wr = rng(Math.floor(tw.seed * 1e9));
      for (let yy = HZ - th + 6; yy < HZ - 4; yy += 7) for (let xx = x + 3; xx < x + ww - 3; xx += 6) {
        if (wr() < 0.18) { ctx.fillStyle = wr() < 0.5 ? 'rgba(25,240,255,.45)' : 'rgba(255,176,32,.4)'; ctx.fillRect(xx, yy, 2, 3); }
      }
    });
    // neon signs
    ctx.font = `700 ${Math.max(10, Math.round(HZ * 0.06))}px Orbitron, sans-serif`; ctx.textBaseline = 'middle';
    signs.forEach((sg, i) => {
      const on = calm < 1 || Math.sin(t * 3 + i * 2) > -0.95;
      ctx.shadowColor = sg.c; ctx.shadowBlur = on ? 14 : 0; ctx.fillStyle = on ? sg.c : 'rgba(80,80,110,.5)';
      ctx.fillText(sg.t, sg.x * w, HZ * (0.55 + (i % 2) * 0.12));
    });
    ctx.shadowBlur = 0;
    // water
    const sea = ctx.createLinearGradient(0, HZ, 0, B);
    sea.addColorStop(0, '#1a1236'); sea.addColorStop(1, C.night);
    ctx.fillStyle = sea; ctx.fillRect(0, HZ, w, B - HZ);
    for (let i = 0; i < 26; i++) {
      const yy = HZ + ((i * 37) % 100) / 100 * (B - HZ), xx = ((i * 131 + t * 20 * calm) % (w + 200)) - 100;
      ctx.fillStyle = i % 3 ? 'rgba(25,240,255,.10)' : 'rgba(255,43,214,.10)'; ctx.fillRect(xx, yy, 40 + (i % 5) * 18, 2);
    }
    // berth + quay on the right
    ctx.fillStyle = '#0b1022'; ctx.fillRect(w * 0.6, laneY(0.82), w * 0.4, B - laneY(0.82));
    ctx.fillStyle = C.amber; for (let x = w * 0.6; x < w; x += 24) ctx.fillRect(x, laneY(0.82), 12, 2);

    // ambient traffic crossing at the top lane
    if ((nextAmbient -= dt) <= 0) { nextAmbient = 7 + Math.random() * 8; const a = makeShip('amb' + Math.random(), '', null, 0.08 + Math.random() * 0.12); a.alpha = 0.7; a.spd = 0.012 + Math.random() * 0.01; ambient.push(a); }
    for (let i = ambient.length - 1; i >= 0; i--) { const a = ambient[i]; a.x += a.spd * dt * calm; if (a.x > 1.2) ambient.splice(i, 1); }
    // game ships ease toward their targets
    const ease = 1 - Math.exp(-dt * 0.9 * (calm < 1 ? 2 : 1));
    for (const s of ships.values()) {
      s.x += (s.tx - s.x) * ease; s.k += (s.tk - s.k) * ease;
      if (s.state === 'leaving' && (s.x > 1.25 || s.x < -0.25)) { s.alpha -= dt; if (s.alpha <= 0) ships.delete(s.id); }
    }
    [...ambient, ...[...ships.values()].sort((a, b) => a.k - b.k)].forEach(drawShip);

    // rain
    const n = Math.round(drops.length * (0.3 + tension * 0.7));
    ctx.strokeStyle = 'rgba(208,236,255,.22)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const d = drops[i]; d.y += dt * (0.9 + d.z) * calm; d.x -= dt * 0.05 * calm; if (d.y > 1) { d.y -= 1; d.x = Math.random(); } if (d.x < 0) d.x += 1;
      const x = d.x * w, y = d.y * h; ctx.moveTo(x, y); ctx.lineTo(x - 2, y + 10 * d.z);
    }
    ctx.stroke();
    if (alarmT > 0) { ctx.fillStyle = `rgba(255,16,48,${0.18 * Math.abs(Math.sin(alarmT * 6))})`; ctx.fillRect(0, 0, w, h); }
    if (mode === 'debrief' || mode === 'briefing') { ctx.fillStyle = 'rgba(2,3,10,.35)'; ctx.fillRect(0, 0, w, h); }
  }

  let last = performance.now(), raf = 0;
  const loop = (now) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; try { frame(dt); } catch (e) { console.warn('[scene2d] frame', e); } raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);

  const restack = () => { let i = 0; for (const s of ships.values()) if (s.state === 'queued' || s.state === 'arriving') { s.tx = 0.42 - i * 0.12; s.tk = 0.4; i++; } };
  const api = {
    fallback: true,
    setMode(m) { mode = m || 'title'; },
    shipArrive(man) {
      if (!man?.id || ships.has(man.id)) return;
      const s = makeShip(man.id, man.shipName, man.shipColor != null ? hex(man.shipColor) : null, 0.25);
      ships.set(man.id, s); restack();
    },
    shipDock(id) { const s = ships.get(id); if (!s) return; s.state = 'docked'; s.tx = 0.74; s.tk = 0.72; restack(); },
    shipDepart(id, outcome) {
      const s = ships.get(id); if (!s) return;
      s.state = 'leaving'; s.outcome = outcome;
      if (outcome === 'detain') { s.beacon = true; s.state = 'detained'; s.tx = 0.12; s.tk = 0.85; for (const o of ships.values()) if (o !== s && o.state === 'detained') { o.state = 'leaving'; o.tx = -0.4; } }
      else if (outcome === 'reroute') { s.dir = -1; s.tx = -0.4; s.tk = 0.1; }
      else { s.tx = 1.4; }
      restack();
    },
    setTension(v) { tension = clamp(+v || 0, 0, 1); },
    alarm() { alarmT = 2.2; },
    lightning() {},
    destroy() { cancelAnimationFrame(raf); removeEventListener('resize', resize); cv.remove(); },
  };
  if (typeof window !== 'undefined') window.__scene = api;
  return api;
}

export default createFallbackScene;
