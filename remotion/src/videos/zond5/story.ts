// Tybee Island lost hydrogen bomb — 5 Feb 1958.
// Timed to voice/words.json (201 words, 59.424 s, 17 sentences, TTS speed 135).
// TOTAL 1783 f = 59.4 s at 30 fps. Cuts on sentence starts.
// Layout: beach town z<-14, sand z -12..16, sea (Wassaw Sound) z>16,
// splash point (6,34), lighthouse (-34,-6), analogy pond at PARK.
export const FPS = 30;
export const TOTAL = 1929;
export const D0 = 0.0;
export const PARK: V3 = [70, D0, -75];
export const POND_AT: V3 = [70, D0, -75];
export const SPLASH_AT: V3 = [6, D0, 34];
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

export const LAUNCH = 25.6;
export const MOONLOOP = 31.5;
export const LUCKILY = 34.28;
export const UNLUCKY = 37.3;
export const BOWL = 40.12;
export const SPLASH = 49.2;
export const HATCH = 52.5;
export const APOLLO = 57.96;

export const rocketYAt = (tau:number)=> tau<LAUNCH?0:Math.min(46,((tau-LAUNCH)**2)*7);
export const splashAt = (tau:number)=>{const u=(tau-SPLASH)/2.2;return u<0||u>=1?0:Math.sin(Math.min(1,u)*Math.PI)**0.7;};

export type Light = "day" | "golden";
export type Crowd = "beach" | "crew" | "none" | "search" | "tourists";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 168, light: "golden", crowd: "none", tau: (t) => t },
  { id: 2, a: 168, b: 466, light: "day", crowd: "crew", tau: (t) => t },
  { id: 3, a: 466, b: 750, light: "day", crowd: "crew", tau: (t) => t },
  { id: 4, a: 750, b: 875, light: "day", crowd: "none", tau: (t) => t },
  { id: 5, a: 875, b: 1028, light: "day", crowd: "none", tau: (t) => t },
  { id: 6, a: 1028, b: 1204, light: "day", crowd: "none", tau: (t) => t },
  { id: 7, a: 1204, b: 1381, light: "golden", crowd: "none", tau: (t) => t },
  { id: 8, a: 1381, b: 1520, light: "day", crowd: "search", tau: (t) => t },
  { id: 9, a: 1520, b: 1739, light: "day", crowd: "search", tau: (t) => t },
  { id: 10, a: 1739, b: TOTAL, light: "golden", crowd: "tourists", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 2: 8, 7: 8, 8: 8, 10: 8 };
export const FLASH_AT = 168;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera (bridge grammar: glides 18-40 f, creeping holds, rolls) ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });

const S1a=(f:number)=>dolly([20,22,54],[0,15,-4],pushK(f,0,0.0022),{fov:48});
const S1b=(f:number)=>dolly([11,17,36],[0,14,0],pushK(f,90,0.0018,0.004,28),{fov:44,roll:-0.04});
const S2a=(f:number)=>dolly([17,9,36],[0,5,-6],pushK(f,168,0.002),{fov:44});
const S2b=(f:number)=>dolly([-15,8,32],[0,5,-6],pushK(f,320,0.002),{fov:42,roll:0.035});
const S3a=(f:number)=>dolly([9,5,24],[0,1.6,0],pushK(f,466,0.002),{fov:42});
const S3b=(f:number)=>dolly([-9,4.6,23],[0.5,1.6,0],pushK(f,610,0.002),{fov:42,roll:-0.04});
const S4a=(f:number)=>dolly([-26,15,54],[0,17,0],pushK(f,750,0.002),{fov:46});
const S4b=(f:number)=>{const y=17+Math.min(22,Math.max(0,(T(f)-LAUNCH)*9));return dolly([-20,y,48],[0,y+2,0],pushK(f,800,0.0015),{fov:44,roll:0.04});};
const S5a=(f:number)=>dolly([27,25,58],[0,18,-6],pushK(f,875,0.002),{fov:46});
const S5b=(f:number)=>dolly([-24,23,52],[0,18,-6],pushK(f,950,0.002),{fov:44,roll:-0.035});
const S6a=(f:number)=>dolly([-22,23,54],[3,17,-4],pushK(f,1028,0.002),{fov:46});
const S6b=(f:number)=>dolly([18,20,48],[0,15,0],pushK(f,1120,0.002),{fov:44,roll:0.04});
const S7a=(f:number)=>dolly([POND_AT[0]-9,D0+6.5,POND_AT[2]-11],[POND_AT[0],D0+1.2,POND_AT[2]+7],pushK(f,1204,0.0014),{fov:42});
const S7b=(f:number)=>dolly([POND_AT[0]+9,D0+6,POND_AT[2]-10],[POND_AT[0],D0+1.2,POND_AT[2]+7],pushK(f,1290,0.0015),{fov:42,roll:0.035});
const S8a=(f:number)=>dolly([25,13,76],[4,5,34],pushK(f,1381,0.002),{fov:46});
const S8b=(f:number)=>dolly([-18,10,68],[4,4,34],pushK(f,1460,0.002),{fov:44,roll:-0.035});
const S9a=(f:number)=>dolly([16,8,54],[0,3.5,32],pushK(f,1520,0.002),{fov:44});
const S9b=(f:number)=>dolly([-13,7,50],[0,3.5,32],pushK(f,1630,0.002),{fov:42,roll:0.035});
const S10a=(f:number)=>zoom([22,18,54],[-2,12,-4],46,pushK(f,1739,0.0016));
const S10b=(f:number)=>dolly([11,8,38],[0,5,4],pushK(f,1836,0.002),{fov:42,roll:-0.035});

const CAMS: Record<number, Key[]> = {
 1:[{f:0,s:S1a},{f:90,dur:28,s:S1b}],2:[{f:168,s:S2a},{f:320,dur:28,s:S2b}],
 3:[{f:466,s:S3a},{f:610,dur:28,s:S3b}],4:[{f:750,s:S4a},{f:800,dur:24,s:S4b}],
 5:[{f:875,s:S5a},{f:950,dur:28,s:S5b}],6:[{f:1028,s:S6a},{f:1120,dur:28,s:S6b}],
 7:[{f:1204,s:S7a},{f:1290,dur:28,s:S7b}],8:[{f:1381,s:S8a},{f:1460,dur:26,s:S8b}],
 9:[{f:1520,s:S9a},{f:1630,dur:28,s:S9b}],10:[{f:1739,s:S10a},{f:1836,dur:26,s:S10b}],
};

const KICKS: [number, number][] = [[LAUNCH, 1.0], [SPLASH, 0.7]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(SHOTS[id - 1].tau(T(f)));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
 {f:0,cInf:0},{f:90,dur:28,cInf:10,focus:()=>[0,14,0]},{f:168,cInf:8,focus:()=>[0,5,-6]},
 {f:466,cInf:12,focus:()=>[0,1.6,0]},{f:750,cInf:0},{f:875,cInf:6,focus:()=>[0,18,-6]},
 {f:1204,cInf:7,focus:()=>[POND_AT[0],1.2,POND_AT[2]+7]},{f:1381,cInf:0},
 {f:1520,cInf:10,focus:()=>[1,3.5,32]},{f:1739,cInf:0},{f:1836,dur:26,cInf:10,focus:()=>[0,3,8]},
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};

export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [{a:1739,b:TOTAL,kit:"tree_oak",pos:[24,D0,-10],s:8}];
