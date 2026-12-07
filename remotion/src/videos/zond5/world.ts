// Tybee Island, Georgia, 1958: beach town + lighthouse, Wassaw Sound, a B-47
// with its Mark 15 hydrogen bomb, an F-86 collision, the jettison + splash,
// sinking into silt, search boats/divers/blimp, keys-in-pond analogy, callback.
// update(id, f, camera) poses everything for shot `id` at frame f (pure).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, house, prop, Kit, kitClone } from "./build";
import { beam, rep, ctex, planksHD, grassHD, cloudHD, facadeHD, roofHD, water } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, splashFx, sparkFx } from "./cast";
import {
  FPS, D0, SHOTS, POND_AT, SPLASH_AT, camAt, smooth, clamp01,
  FOREGROUND, ShotDef, LAUNCH, SPLASH, rocketYAt, clamp01 as clamp01b,
} from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_fat", "tree_cone", "tree-high-round", "plant_bushLarge",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
const SUN_SHOT: Record<number, { az?: number; el?: number }> = {
  1: { az: -60, el: 9 }, 2: { az: 150 }, 3: { az: 155 }, 4: { az: 150 },
  5: { az: 140 }, 6: { az: -30, el: 18 }, 7: { az: 145 }, 8: { az: 150 },
  9: { az: 140 }, 10: { az: -60, el: 9 },
};

function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = D0 + dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private fighter = new THREE.Group();
  private boats: THREE.Group[] = [];
  private blimp = new THREE.Group();
  private sea: THREE.Mesh;
  private uwBack: THREE.Mesh;
  private siltBed: THREE.Group = new THREE.Group();
  private bomber = new THREE.Group();
  private bomb = new THREE.Group();
  private bayDoors: THREE.Mesh[] = [];
  private warnLight: THREE.Mesh;
  private moon=new THREE.Group(); private earth=new THREE.Group(); private capsule=new THREE.Group();
  private rocket=new THREE.Group(); private flame:THREE.Mesh|null=null; private torts:THREE.Group[]=[];
  private bowl=new THREE.Group(); private ball:THREE.Mesh|null=null; private chute=new THREE.Group();
  private stars=new THREE.Group(); private lettuce=new THREE.Group();
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    // ---- sky + light (same rig/look as the template) ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m); R.add(m);
    }

    // ---- materials ----
    const grass = lam("grassHD", () => ({ map: grassHD() }));
    const dirt = lam("dirtRoad", () => ({ color: "#b08a5e" }));
    const soil = lam("gardenSoil", () => ({ color: "#7a5638" }));
    const wood = lam("wood", () => ({ map: beam() }));
    const planks = lam("planksHD", () => ({ map: planksHD() }));
    const cream = lam("farmCream", () => ({ color: "#f2e3c2" }));
    const white = lam("paintWhite", () => ({ color: "#f7f2e4" }));
    const roofM = lam("farmRoof", () => ({ map: rep(roofHD("#a34a3a"), 3, 2) }));
    const facade = lam("farmFacade", () => ({ map: facadeHD("farm", 11, 4.6, { wall: "#f2e3c2", shutter: "#3e7d86", door: true }) }));
    const steel = twoTone(new THREE.MeshPhongMaterial({ color: "#aeb6bd", specular: "#d8dde2", shininess: 45 }), 0.15);
    const steelDark = twoTone(new THREE.MeshPhongMaterial({ color: "#6e767e", specular: "#a8b0b8", shininess: 40 }), 0.15);
    const olive = lam("bombOlive", () => ({ color: "#75824f" }));
    const yellow = lam("bombBand", () => ({ color: "#e8b93a" }));
    const glass = twoTone(new THREE.MeshPhongMaterial({ color: "#7fb6c9", specular: "#ffffff", shininess: 80 }), 0.1);
    const craterM = lam("craterSoil", () => ({ color: "#6e4e30" }));
    const craterIn = lam("craterInner", () => ({ color: "#4e3620" }));

    // ---- ground: sand beach, sea, town, lighthouse, pond lawn ----
    const sand = lam("beachSand", () => ({ color: "#ecd9a8" }));
    const sandWet = lam("wetSand", () => ({ color: "#d9bd85" }));
    const marsh = lam("marshGrass", () => ({ color: "#7d9b52" }));
    const b = new Batch();
    b.add(quadUp(-900, 900, -900, 900, 450, 450, -0.6), grass);
    b.add(quadUp(-220, 220, -60, 17, 60, 12, 0.0), sand);                    // beach
    b.add(quadUp(-220, 220, 13, 19, 60, 2, 0.02), sandWet);                  // wet band
    b.add(quadUp(-220, 220, -70, -14, 60, 10, 0.01), lam("townGrass", () => ({ color: "#86b45e" })));
    b.add(quadUp(-220, 220, 96, 140, 60, 8, -0.1), marsh);                    // far marsh shore
    b.add(quadUp(POND_AT[0] - 30, POND_AT[0] + 30, POND_AT[2] - 30, POND_AT[2] + 30, 15, 15, 0.01), lam("parkGrass", () => ({ color: "#86c25e" })));
    // boardwalk + beach houses row
    b.add(quadUp(-70, 70, -16.5, -13.5, 40, 1.2, 0.04), planks);
    const houseCols = [2, 5, 3, 1, 4, 6];
    [-52, -36, -20, 14, 30, 46].forEach((x, i) => house(b, x, -24 - (i % 2) * 4, Math.PI * (0.96 + (i % 3) * 0.04), 10, 8, 5.4, houseCols[i]));
    house(b, 62, -30, Math.PI * 1.05, 11, 8, 5.8, 5);
    house(b, -66, -32, Math.PI * 0.94, 11, 8, 5.8, 3);
    // palms / oaks behind beach + pond trees, hedges, flowers
    for (const [x, z, h] of [[-28, -12, 9], [24, -11, 10], [38, -14, 8], [-44, -13, 9], [6, -12, 7], [-12, -13, 8]] as const)
      prop(b, kit, "tree_oak", x, 0, z, h);
    for (let i = 0; i < 18; i++) prop(b, kit, "grass_large", -46 + i * 5.4, 0, 12.5 + ((i * 37) % 3), 1.1);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      prop(b, kit, i % 3 ? "tree_oak" : "tree_fat", POND_AT[0] + Math.cos(a) * 17, 0, POND_AT[2] + Math.sin(a) * 15, 7 + (i % 4));
    }
    for (const dx of [-8, -4.5, 5.5, 9]) prop(b, kit, "hedge", POND_AT[0] + dx, 0, POND_AT[2] + 11.5, 1.5);
    for (let i = 0; i < 16; i++)
      prop(b, kit, ["flower_redA", "flower_yellowA", "flower_purpleA"][i % 3], POND_AT[0] - 7 + (i % 8) * 2, 0, POND_AT[2] + 8.6 + Math.floor(i / 8) * 1.4, 0.55);
    b.build(R);
    // sea (Wassaw Sound): translucent so the sinking bomb reads in cutaway shots
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(440, 90),
      new THREE.MeshLambertMaterial({ map: rep(water(), 26, 6), transparent: true, opacity: 0.82 }));
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.set(0, -0.25, 60);
    this.sea.receiveShadow = true;
    R.add(this.sea);
    // silt bed under the sound + mud mounds (bomb sleeps here)
    {
      const S = this.siltBed;
      const bed = mesh(new THREE.PlaneGeometry(120, 60), lam("silt", () => ({ color: "#6e6248" })), 0, -10.5, 42);
      bed.rotation.x = -Math.PI / 2; S.add(bed);
      for (let i = 0; i < 26; i++) {
        const x = -40 + ((i * 67) % 800) / 10, z = 20 + ((i * 43) % 380) / 10;
        if (Math.hypot(x - SPLASH_AT[0], z - SPLASH_AT[2]) < 7) continue;
        const mound = mesh(new THREE.SphereGeometry(1.2 + ((i * 29) % 40) / 22, 10, 7), lam("siltDark", () => ({ color: "#6e5a3e" })), x, -10.6, z);
        mound.scale.y = 0.38; S.add(mound);
      }
      // seaweed tufts
      for (let i = 0; i < 20; i++) {
        const x = -34 + ((i * 53) % 720) / 10, z = 22 + ((i * 31) % 340) / 10;
        const weed = mesh(new THREE.ConeGeometry(0.28, 2.8, 6), lam("seaweed", () => ({ color: "#2e6b4a" })), x, -9.2, z);
        weed.rotation.z = ((i * 17) % 40) / 100 - 0.2; S.add(weed);
      }
      // underwater backdrop so cutaway shots read as below the surface, not sky
      const back = new THREE.Mesh(new THREE.PlaneGeometry(220, 30),
        new THREE.MeshBasicMaterial({ color: "#2e6b7a", fog: false }));
      back.position.set(0, 0, 58); this.uwBack = back; back.rotation.y = Math.PI;
      back.layers.set(NOINK);
      S.add(back);
      R.add(S);
    }
    // lighthouse (Tybee light: black/white bands)
    {
      const L = new THREE.Group(); L.position.set(-78, 0, -30);
      for (let i = 0; i < 5; i++) {
        const seg = mesh(new THREE.CylinderGeometry(2.5 - i * 0.22, 2.72 - i * 0.22, 3.6, 18),
          i % 2 ? lam("lhBlack", () => ({ color: "#2c2c34" })) : white, 0, 1.8 + i * 3.6, 0);
        L.add(seg);
      }
      L.add(mesh(new THREE.CylinderGeometry(1.7, 1.7, 1.9, 14), glass, 0, 19.4, 0));
      const cap = mesh(new THREE.ConeGeometry(2.1, 1.8, 14), lam("lhCap", () => ({ color: "#2c2c34" })), 0, 21.2, 0);
      L.add(cap);
      L.add(mesh(boxGeo(V(-2.6, 0, -2.2), V(2.6, 3.2, 2.2), 0), cream, 4.6, 0, 0));
      R.add(L);
    }
    // beach umbrellas + towels
    for (const [x, z, col] of [[-10, 4, "#e2453c"], [8, 2, "#3e7d86"], [16, 9, "#e8b93a"], [-18, 9, "#7b5ac9"]] as const) {
      const U = new THREE.Group(); U.position.set(x, 0, z); U.rotation.z = 0.14; U.visible=false;
      U.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), wood, 0, 1.3, 0));
      U.add(mesh(new THREE.ConeGeometry(1.9, 0.7, 12), lam("umb" + col, () => ({ color: col })), 0, 2.7, 0));
      R.add(U);
      const towel = mesh(boxGeo(V(-0.8, 0, -1.6), V(0.8, 0.05, 1.6), 0), lam("towel" + col, () => ({ color: col })), x + 1.8, 0.03, z + 0.6);
      towel.rotation.y = 0.4; towel.visible=false; R.add(towel);
    }
    // analogy pond: murky disc + muddy rim + reeds
    {
      const pondM = mesh(new THREE.CircleGeometry(3.9, 30), lam("pondWater", () => ({ color: "#7fb069" })), POND_AT[0], 0.3, POND_AT[2]);
      pondM.rotation.x = -Math.PI / 2; pondM.visible=false; R.add(pondM);
      const rim = mesh(new THREE.TorusGeometry(3.9, 0.45, 8, 32), lam("pondMud", () => ({ color: "#7a5c38" })), POND_AT[0], 0.22, POND_AT[2]);
      rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1, 0.5); rim.visible=false; R.add(rim);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const reed = mesh(new THREE.ConeGeometry(0.16, 1.5, 6), lam("reed", () => ({ color: "#5e8c46" })),
          POND_AT[0] + Math.cos(a) * 4.4, 0.75, POND_AT[2] + Math.sin(a) * 4.4);
        reed.rotation.z = Math.cos(a) * 0.16; reed.visible=false; R.add(reed);
      }
    }
    // search boats (two) with cabin + mast
    for (const [x, z, yaw] of [[-8, 30, 0.35], [20, 40, -0.3]] as const) {
      const Bt = new THREE.Group(); Bt.position.set(x, 0, z); Bt.rotation.y = yaw;
      const hull = mesh(boxGeo(V(-4.4, -0.7, -1.5), V(4.4, 0.8, 1.5), 0), lam("hullGrey", () => ({ color: "#7e8894" })));
      const bow = mesh(new THREE.ConeGeometry(1.5, 3, 4), lam("hullGrey", () => ({ color: "#7e8894" })), 5.6, 0.05, 0);
      bow.rotation.z = -Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.scale.set(1, 1, 0.55);
      const cabin = mesh(boxGeo(V(-2.6, 0.8, -1.15), V(0.4, 2.5, 1.15), 0), white);
      const win = mesh(boxGeo(V(-2.45, 1.7, -1.2), V(0.25, 2.3, 1.2), 0), glass);
      const mast = mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.6, 6), wood, 1.8, 3, 0);
      Bt.add(hull, bow, cabin, win, mast);
      Bt.visible = false;
      this.boats.push(Bt); R.add(Bt);
    }
    // search blimp
    {
      const Bl = this.blimp;
      const env = mesh(new THREE.CapsuleGeometry(2.6, 8, 8, 18), lam("blimpSilver", () => ({ color: "#c8ccd2" })));
      env.rotation.z = Math.PI / 2; Bl.add(env);
      const stripe = mesh(new THREE.CylinderGeometry(2.66, 2.66, 1.2, 18, 1, true), lam("usafBlue", () => ({ color: "#2c4a7c" })), -1.5, 0, 0);
      stripe.rotation.z = Math.PI / 2; Bl.add(stripe);
      for (let i = 0; i < 4; i++) {
        const fin = mesh(boxGeo(V(-1.4, 0, -0.08), V(0.8, 2.0, 0.08), 0), lam("blimpSilver", () => ({ color: "#c8ccd2" })), -6.4, 0.5, 0);
        fin.rotation.x = (i * Math.PI) / 2; Bl.add(fin);
      }
      Bl.add(mesh(boxGeo(V(-1.8, -3.6, -0.9), V(1.8, -2.5, 0.9), 0), steelDark));
      Bl.position.set(-14, 24, 44);
      Bl.visible = false;
      R.add(Bl);
    }
    // ---- B-47 Stratojet ----
    {
      const B = this.bomber;
      const fus = mesh(new THREE.CylinderGeometry(1.55, 1.25, 26, 20), steel);
      fus.rotation.z = Math.PI / 2; B.add(fus);
      const nose = mesh(new THREE.SphereGeometry(1.55, 20, 14), steel, 13, 0, 0); nose.scale.set(1.5, 1, 1); B.add(nose);
      const canopy = mesh(new THREE.SphereGeometry(1.05, 18, 12), glass, 11.4, 1.05, 0); canopy.scale.set(1.9, 0.8, 0.95); B.add(canopy);
      const tailCone = mesh(new THREE.CylinderGeometry(1.25, 0.35, 6, 16), steel, -15.5, 0.35, 0);
      tailCone.rotation.z = Math.PI / 2 - 0.12; B.add(tailCone);
      const wing = mesh(boxGeo(V(-3.4, -0.16, -11), V(3.4, 0.16, 11), 0), steel, 0.5, 1.15, 0);
      B.add(wing);
      for (const sgn of [-1, 1]) {
        const tip = mesh(boxGeo(V(-2.2, -0.13, 0), V(2.2, 0.13, 5), 0), steel, -2.6, 1.3, sgn * 12.5);
        tip.rotation.y = sgn * 0.5; B.add(tip);
        for (const [pz, px] of [[4, 2.6], [7.5, 0.6], [10.5, -1.6]] as const) {
          const pod = mesh(new THREE.CylinderGeometry(0.62, 0.55, 4.6, 14), steelDark, px, 0.1, sgn * pz);
          pod.rotation.z = Math.PI / 2; B.add(pod);
          const intake = mesh(new THREE.CircleGeometry(0.5, 14), lam("intake", () => ({ color: "#22262c" })), px + 2.32, 0.1, sgn * pz);
          intake.rotation.y = Math.PI / 2; B.add(intake);
        }
      }
      const fin = mesh(boxGeo(V(-3.2, 0, -0.16), V(1.6, 4.6, 0.16), 0), steel, -16.5, 1.2, 0);
      fin.rotation.z = 0.35; B.add(fin);
      const stab = mesh(boxGeo(V(-1.5, -0.12, -5.5), V(1.5, 0.12, 5.5), 0), steel, -17.5, 3.4, 0);
      B.add(stab);
      const stripe = mesh(new THREE.CylinderGeometry(1.58, 1.58, 1.1, 20, 1, true), lam("usafBlue", () => ({ color: "#2c4a7c" })), -8, 0, 0);
      stripe.rotation.z = Math.PI / 2; B.add(stripe);
      for (const sgn of [-1, 1]) {
        const door = mesh(boxGeo(V(-3.6, -0.08, 0), V(3.6, 0.08, 1.5), 0), steelDark, 1, -1.5, sgn * 0.75);
        B.add(door); this.bayDoors.push(door);
      }
      this.warnLight = mesh(new THREE.SphereGeometry(0.34, 12, 10),
        new THREE.MeshBasicMaterial({ color: "#ff3b30" }), 9.2, 1.9, -1.2);
      this.warnLight.visible = false;
      B.add(this.warnLight);
      B.position.set(-26, 30, 0);
      R.add(B);
    }
    // ---- F-86 Sabre fighter ----
    {
      const F = this.fighter;
      const fus = mesh(new THREE.CylinderGeometry(0.95, 0.7, 11, 16), steel);
      fus.rotation.z = Math.PI / 2; F.add(fus);
      const nose = mesh(new THREE.SphereGeometry(0.95, 16, 12), steel, 5.5, 0, 0); nose.scale.set(1.2, 1, 1); F.add(nose);
      const intake = mesh(new THREE.CircleGeometry(0.62, 16), lam("intake", () => ({ color: "#22262c" })), 6.55, 0, 0);
      intake.rotation.y = Math.PI / 2; F.add(intake);
      const canopy = mesh(new THREE.SphereGeometry(0.72, 16, 12), glass, 3.4, 0.75, 0); canopy.scale.set(1.8, 0.8, 0.9); F.add(canopy);
      const wing = mesh(boxGeo(V(-2.0, -0.12, -5.6), V(2.0, 0.12, 5.6), 0), steel, -0.4, -0.25, 0);
      F.add(wing);
      const fin = mesh(boxGeo(V(-2.0, 0, -0.12), V(0.9, 2.7, 0.12), 0), lam("sabreRed", () => ({ color: "#c0353a" })), -5.2, 0.6, 0);
      fin.rotation.z = 0.4; F.add(fin);
      const stab = mesh(boxGeo(V(-1.0, -0.1, -3.2), V(1.0, 0.1, 3.2), 0), steel, -5.6, 1.6, 0);
      F.add(stab);
      F.visible = false;
      R.add(F);
    }
    // ---- Mark 15 bomb ----
    {
      const M = this.bomb;
      const body = mesh(new THREE.CapsuleGeometry(1.05, 3.4, 8, 18), olive);
      body.rotation.z = Math.PI / 2; M.add(body);
      const band = mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.7, 18, 1, true), yellow, 1.4, 0, 0);
      band.rotation.z = Math.PI / 2; M.add(band);
      for (let i = 0; i < 4; i++) {
        const fin = mesh(boxGeo(V(-1.1, 0, -0.07), V(0.5, 1.5, 0.07), 0), olive, -2.9, 0.4, 0);
        fin.rotation.x = (i * Math.PI) / 2; M.add(fin);
      }
      R.add(M);
    }

    // ---- Zond 5 props ----
    {
      const moonM=new THREE.MeshBasicMaterial({color:"#e9e4d8"}); const craterM2=new THREE.MeshBasicMaterial({color:"#c9c2b2"});
      const mm=mesh(new THREE.SphereGeometry(11,28,20),moonM); this.moon.add(mm);
      for(const [x,y,r] of [[-4,3,2.2],[3,5,1.6],[5,-2,2.6],[-2,-5,1.8],[0,0,1.2]] as const){
        const c=mesh(new THREE.CircleGeometry(r,18),craterM2,x,y,10.4); this.moon.add(c);
      }
      R.add(this.moon);
      const em=mesh(new THREE.SphereGeometry(6,24,18),new THREE.MeshBasicMaterial({color:"#3e7fd2"})); this.earth.add(em);
      for(const [x,y,r] of [[-2,1.5,2],[2.5,-1,1.7],[0.5,3,1.3]] as const){
        const c=mesh(new THREE.CircleGeometry(r,16),new THREE.MeshBasicMaterial({color:"#5e9b4a"}),x,y,5.7); this.earth.add(c);
      }
      R.add(this.earth);
      // capsule: sphere + cone + antenna + window
      const capBody=mesh(new THREE.SphereGeometry(2.6,24,18),steel); this.capsule.add(capBody);
      const capTop=mesh(new THREE.CylinderGeometry(1.1,2.0,2.2,18),steelDark,0,2.8,0); this.capsule.add(capTop);
      const win2=mesh(new THREE.CircleGeometry(0.75,18),glass,0,0.7,2.55); this.capsule.add(win2);
      const ant=mesh(new THREE.CylinderGeometry(0.06,0.06,3.4,6),steelDark,1.8,3.6,0); ant.rotation.z=-0.5; this.capsule.add(ant);
      const dish=mesh(new THREE.ConeGeometry(1.1,0.7,16),white,2.7,5.1,0); dish.rotation.z=-0.9; this.capsule.add(dish);
      const band2=mesh(new THREE.CylinderGeometry(2.64,2.64,0.8,24,1,true),lam("sovRed",()=>({color:"#c0353a"})),0,-1.2,0); this.capsule.add(band2);
      R.add(this.capsule);
      // parachute
      const canopy2=mesh(new THREE.SphereGeometry(4.2,20,10,0,Math.PI*2,0,Math.PI/2),lam("chuteOrange",()=>({color:"#e8732c"})),0,5.5,0);
      canopy2.scale.y=0.55; this.chute.add(canopy2);
      for(const a of [0,1.57,3.14,4.71]){const line=mesh(new THREE.CylinderGeometry(0.04,0.04,5.6,4),steelDark,Math.cos(a)*2,2.8,Math.sin(a)*2);line.rotation.z=Math.cos(a)*0.65;line.rotation.x=-Math.sin(a)*0.65;this.chute.add(line);}
      this.chute.visible=false; R.add(this.chute);
      // Proton rocket
      const core=mesh(new THREE.CylinderGeometry(1.7,1.9,26,18),white,0,13,0); this.rocket.add(core);
      const nose2=mesh(new THREE.ConeGeometry(1.7,5,18),lam("sovRed",()=>({color:"#c0353a"})),0,28.5,0); this.rocket.add(nose2);
      for(let i=0;i<6;i++){const a=i/6*Math.PI*2;const bst=mesh(new THREE.CylinderGeometry(0.85,1.0,13,12),steel,Math.cos(a)*2.6,6.5,Math.sin(a)*2.6);this.rocket.add(bst);
        const tip=mesh(new THREE.ConeGeometry(0.85,2.4,12),steelDark,Math.cos(a)*2.6,14.2,Math.sin(a)*2.6);this.rocket.add(tip);}
      const stripe2=mesh(new THREE.CylinderGeometry(1.74,1.74,2.2,18,1,true),lam("sovRed",()=>({color:"#c0353a"})),0,20,0); this.rocket.add(stripe2);
      this.flame=mesh(new THREE.ConeGeometry(2.4,9,16),new THREE.MeshBasicMaterial({color:"#ffb03a"}),0,-4.5,0);
      this.flame.rotation.x=Math.PI; this.flame.visible=false; this.rocket.add(this.flame);
      // launch tower
      const tower=mesh(boxGeo(V(-0.4,0,-0.4),V(0.4,24,0.4),0),steelDark,5.5,12,0); this.rocket.add(tower);
      for(let i=0;i<5;i++){const arm=mesh(boxGeo(V(0,-0.18,-0.18),V(4.2,0.18,0.18),0),steelDark,1.2,4+i*5,0);this.rocket.add(arm);}
      R.add(this.rocket);
      // tortoises x2
      for(let k=0;k<2;k++){
        const T=new THREE.Group();
        const shell=mesh(new THREE.SphereGeometry(1.35,20,14),lam("shell"+k,()=>({color:k?"#7d8c46":"#8c9a52"})),0,0.75,0);
        shell.scale.set(1.25,0.62,1); T.add(shell);
        const rim2=mesh(new THREE.TorusGeometry(1.32,0.22,8,22),lam("shellRim",()=>({color:"#c9b078"})),0,0.55,0);
        rim2.rotation.x=Math.PI/2; rim2.scale.set(1.25,1,0.6); T.add(rim2);
        for(const [x,z,r] of [[-0.6,0,0.5],[0.5,0.4,0.42],[0.4,-0.5,0.42]] as const){
          const spot=mesh(new THREE.CircleGeometry(r,12),lam("shellSpot",()=>({color:"#5e6b34"})),x,1.52,z); spot.rotation.x=-Math.PI/2; T.add(spot);
        }
        const head=mesh(new THREE.SphereGeometry(0.48,14,10),lam("tortSkin",()=>({color:"#a8b878"})),1.85,0.65,0); T.add(head);
        for(const dz of [-0.22,0.22]){const eye=mesh(new THREE.SphereGeometry(0.09,8,8),lam("eyeBlk",()=>({color:"#1c1c22"})),2.22,0.85,dz);T.add(eye);}
        for(const [x,z] of [[-1.1,-0.95],[-1.1,0.95],[1.05,-0.95],[1.05,0.95]] as const){
          const leg=mesh(new THREE.CylinderGeometry(0.3,0.36,0.7,10),lam("tortSkin",()=>({color:"#a8b878"})),x,0.35,z); T.add(leg);
        }
        this.torts.push(T); R.add(T);
      }
      // lettuce pile
      for(let i=0;i<7;i++){const leaf=mesh(new THREE.SphereGeometry(0.55,10,8),lam("lettuce",()=>({color:"#7fc24e"})),((i*37)%10)/5-1,0.3,((i*53)%10)/5-1);leaf.scale.y=0.45;this.lettuce.add(leaf);}
      this.lettuce.visible=false; R.add(this.lettuce);
      // bowl analogy at PARK
      this.bowl.position.set(POND_AT[0],0,POND_AT[2]+7);
      const bowlM=mesh(new THREE.CylinderGeometry(3.6,1.6,1.7,26,1,true),lam("bowlBlue",()=>({color:"#3e7d86"})),0,1.15,0);
      (bowlM.material as THREE.Material).side=THREE.DoubleSide; this.bowl.add(bowlM);
      const bowlIn=mesh(new THREE.CircleGeometry(3.55,26),lam("bowlIn",()=>({color:"#bfe3f2"})),0,1.95,0); bowlIn.rotation.x=-Math.PI/2; this.bowl.add(bowlIn);
      const base=mesh(new THREE.CylinderGeometry(1.7,1.9,0.4,20),lam("bowlBlue",()=>({color:"#3e7d86"})),0,0.2,0); this.bowl.add(base);
      this.ball=mesh(new THREE.SphereGeometry(0.62,16,12),lam("ballRed",()=>({color:"#e2453c"})),0,2.4,0); this.bowl.add(this.ball);
      this.bowl.visible=false; R.add(this.bowl);
      // stars
      for(let i=0;i<90;i++){
        const a=(i*137.5)%360*Math.PI/180, y=18+((i*53)%70), d=260+((i*31)%120);
        const st=mesh(new THREE.SphereGeometry(0.7,6,6),new THREE.MeshBasicMaterial({color:"#ffffff"}),Math.cos(a)*d,y,Math.sin(a)*d);
        st.castShadow=false; this.stars.add(st);
      }
      R.add(this.stars);
    }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], tau = s.tau(t), L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;

    // ---- story state ----
    this.bomber.visible=false; this.fighter.visible=false; this.bomb.visible=false; this.blimp.visible=false;
    this.siltBed.visible=false; this.uwBack.visible=false;
    const bx=0;
    // moon / earth / stars
    this.stars.visible=[1,5,6,10].includes(id);
    this.moon.visible=[1,5,6,10].includes(id);
    if(id===1)this.moon.position.set(-17,23,-34);
    if(id===5)this.moon.position.set(0,18,-20);
    if(id===6)this.moon.position.set(17,22,-36);
    if(id===10)this.moon.position.set(-15,21,-32);
    this.earth.visible=(id===5||id===6);
    this.earth.position.set(id===5?26:-27,31,-52);
    // rocket
    this.rocket.visible=(id===2||id===4);
    if(id===2){this.rocket.position.set(-13,0,-22);this.rocket.scale.setScalar(0.62);}
    if(id===4){const ry=rocketYAt(tau);this.rocket.position.set(0,ry,-4);this.rocket.scale.setScalar(1);
      if(this.flame){this.flame.visible=tau>=LAUNCH;this.flame.scale.set(1,1+Math.sin(t*22)*0.18,1);}}
    // capsule
    this.capsule.visible=id!==3&&id!==7&&id!==4;
    this.chute.visible=false;
    if(id===1)this.capsule.position.set(1,14.5+Math.sin(t*0.8)*0.5,0);
    if(id===2)this.capsule.position.set(0,4.2,-6);
    if(id===4)this.capsule.position.set(0,34+rocketYAt(tau),-4);
    if(id===5){const u=clamp01b((tau-29.16)/5.1),a=Math.PI*(0.15+u*1.15);
      this.capsule.position.set(Math.cos(a)*13,18+Math.sin(a)*5.5,2);}
    if(id===6){const u=clamp01b((tau-34.28)/5.8);
      this.capsule.position.set(14-u*22,20-u*6+Math.sin(t*1.4)*0.4,0);
      this.capsule.rotation.z=Math.sin(t*2)*0.12*u;}
    if(id===8){const u=clamp01b((tau-46.05)/3.15);
      const y=20-u*u*17.5; this.capsule.position.set(-4+u*10,Math.max(1.6,y),30+u*4);
      this.chute.visible=u>0.08&&tau<SPLASH+0.3; this.chute.position.copy(this.capsule.position);}
    if(id===9)this.capsule.position.set(-2,3.4,31);
    if(id===10){const u=clamp01b((tau-57.96)/6.3),a=Math.PI*(0.2+u*1.1);
      this.capsule.position.set(-15+Math.cos(a)*15,21+Math.sin(a)*5,-14);}
    if(id!==6)this.capsule.rotation.z=Math.sin(t*0.7)*0.05;
    // tortoises
    const tortPos:Record<number,[number,number,number][]> = {
      1:[[-4.5,12,5],[5.5,12,5]],2:[[-2.2,0.4,-1],[2.6,0.4,0]],
      3:[[-3.4,0,0.5],[3.4,0,1.2]],9:[[-7.5,1.1,31.5],[3.2,1.1,35]],
      10:[[-3.2,0,8.5],[3.4,0,9.5]],
    };
    this.torts.forEach((T,i)=>{
      const pp=tortPos[id]; T.visible=!!pp;
      if(pp){const bob=id===1?Math.sin(t*1.1+i*2)*0.35:0;
        T.position.set(pp[i][0],pp[i][1]+bob,pp[i][2]);
        T.rotation.y=id===1?(i? -0.5:0.5):(i?-0.35:0.3);
        const sc=id===3?0.95:id===1?1.15:1; T.scale.setScalar(sc);}
    });
    this.lettuce.visible=(id===9&&tau>=52.5);
    if(this.lettuce.visible)this.lettuce.position.set(0,1.15,36.5);
    // bowl + ball rolling rim
    this.bowl.visible=(id===7);
    if(id===7&&this.ball){const u=clamp01b((tau-40.12)/5.9),a=u*Math.PI*2.6;
      this.ball.position.set(Math.cos(a)*2.75,2.35+Math.sin(u*Math.PI)*0.25,Math.sin(a)*2.75);}
    // boats for splash/recovery
    const showBoats=(id===8||id===9);
    this.boats.forEach((bt,i)=>{bt.visible=showBoats;
      bt.position.y=Math.sin(t*0.9+i*2.2)*0.2; bt.rotation.z=Math.sin(t*0.7+i)*0.03;});
    (this.sea.material as THREE.MeshLambertMaterial).opacity=0.82;

    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right }, bx);
    splashFx(tau, st); sparkFx(tau, st, bx);
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}
