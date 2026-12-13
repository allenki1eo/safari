import { FootShadows, frameRun } from './cinematic.js';
import { signatures, placeSpark } from './signature.js';
import { training } from '../data/career.js';
import { CHARGE, advanceSkill, checkShortcut, dailyTrailKey, hasTrailEvents, eventAt, trailEvent, useSkill } from './trail.js';
import { portraitFrame } from './showcase.js';
import { comboBonus, comboWindow, pullSeeds } from './combo.js';
import * as THREE from 'three';
import { curve, bend, bakeRigid, finishProp, time as timeU, runnerShadowTexture } from './materials.js';
import { makeChannel, makeRiverSpan } from './river.js';
import { Look, detectQuality } from './look.js';
import { makeAcacia, makeKopje, Animals, makeEagle, makeHornbill, makeTruck, makeRamp, makeTotem, makeTreasure, makePrizeBox, makeLetterToken, makeBoostGem } from './models.js';
import { makeRunner } from './people.js';
import { makeKidRunner, preloadKids } from './kids.js';
import { preloadWildlife } from './wildlife.js';
import { GhostRecorder, GhostTrack } from './ghostTrack.js';
import {
  RegionAnimals, makeLogStyled, makeGateStyled, makeBoulderStyled, makeMoundStyled, makeCart, makeRockfall, makeBeachedCanoe, makeScooter,
} from './regionModels.js';
import { World, Particles, LANE_W } from './world.js';
import { audio } from './audio.js';
import { t } from '../i18n.js';
import { makeChunk, tutorialChunk, TUTORIAL_GAP, TUTORIAL_START, KINDS, TRUCK_LEN, JUMP_V, GRAVITY } from './patterns.js';
import { RUNNERS, ALLIES, ALLY_IDS, TUTORIAL, SHOUTS, outfitId, HUNT_WORDS, HUNT_PER_LETTER, HUNT_COOLDOWN, BOOSTS, BOOST_IDS, EARNED_HEARTS } from '../data/content.js';
import { REGIONS, regionIndexAt, regionAt } from '../data/regions.js';
import { RACE_M } from '../data/community.js';
import { save, persist, multiplier, earnHeart, earnedRoom } from '../data/save.js';
import {
  chunkPlan, cruiseSpeed, dailyRun, darDay, newRoute, ghostDistance, huntWord, lionClip, nearMissSpec, rngAt, waterClear, wildebeestFill,
} from '../data/daily.js';

const LANES = [-LANE_W, 0, LANE_W];
/** Settings → Player size, 0.8–1.8 (1 = the original framing). */
export const VIEW_MIN = 0.8;
export const VIEW_MAX = 1.8;
const viewScale = () => THREE.MathUtils.clamp(Number(save.view) || 1, VIEW_MIN, VIEW_MAX);
const castShadows = (root) => root.traverse((o) => o.isMesh && !o.material.transparent && (o.castShadow = true));
const SLIDE_T = 0.62;
const SHIELD_T = 30;
// what a Zawadi box can hold (weights)
const PRIZES = [
  { w: 30, id: 'seeds', n: 50 },
  { w: 17, id: 'seeds', n: 120 },
  { w: 7, id: 'seeds', n: 300 },
  { w: 2.5, id: 'seeds', n: 1000 },
  { w: 11, id: 'charm' },
  { w: 13, id: 'ally' },
  { w: 12, id: 'double' },
  { w: 8, id: 'score', n: 2500 },
  { w: 10, id: 'boost' },
  { w: 3, id: 'heart' }, // only while the player has room for another won heart
];
const PRIZE_WEIGHT = PRIZES.reduce((s, p) => s + p.w, 0);
const JUMP_BUFFER = 0.16; // a jump pressed this long before landing still happens
const COYOTE = 0.1; // and one pressed this long after running off a roof
const WARN_ICONS = { rhino: '🦏', buffalo: '🐃', wildebeest: '🦬', rockfall: '🪨', coconut: '🥥', crossing: '🐘', truck: '🚚', scooter: '🛵', lion: '🦁' };
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (n) => (Math.random() * n) | 0;
const pick = (a) => a[randi(a.length)];
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const shuffle = (a) => a.sort(() => Math.random() - 0.5);

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.listeners = {};
    this.state = 'menu';
    this.time = 0;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // stencil: rivers cut a real gap in the ground (river.js)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: dpr < 2, powerPreference: 'high-performance', stencil: true });
    this.renderer.setPixelRatio(dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.pixelRatio = dpr;
    // Some phone GPUs can't build the High-quality shaders (shadows and the post pipeline add a
    // lot): rather than leave the ground missing or black, drop to Low and carry on.
    this.renderer.debug.onShaderError = (gl, program, vs, fs) => {
      console.error('[kimbia] shader failed to build', gl.getProgramInfoLog(program), gl.getShaderInfoLog(fs), gl.getShaderInfoLog(vs));
      if (this.look?.quality === 'high' && !this.shaderFallback) {
        this.shaderFallback = true;
        setTimeout(() => {
          this.look.set('low');
          this.emit('quality');
        }, 0);
      }
    };

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2000);
    this.camera.position.set(3, 2, 4);

    this.world = new World(this.scene);
    this.footShadows = new FootShadows(this.scene);
    this.motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.shadowInverse = new THREE.Quaternion();
    this.fx = new Particles(this.scene);
    this.fx.camera = this.camera;
    this.look = new Look(this.renderer, this.scene, this.camera, this.world, detectQuality(save.quality));

    this.obstacles = [];
    this.coins = [];
    this.totems = [];
    this.boosts = {};
    preloadKids(save.runner);
    preloadWildlife();
    this.buildCoins();
    this.buildAllies();
    this.buildChasers();
    this.buildShield();
    // A single instanced draw for the orbiting skill sparks on every runner.
    this.sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
      new THREE.MeshBasicMaterial(), 32);
    this.sparks.frustumCulled = false;
    this.sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkTint = new THREE.Color();
    this.sparkPose = new THREE.Object3D();
    this.scene.add(this.sparks);
    this.timeScale = 1;
    this.slowmo = 0;
    this.startJ = this.startFor(save.startRegion);
    this.setRunner(save.runner);
    this.resetRun();
    this.state = 'menu';

    this.camMode = 'menu';
    this.camPos = new THREE.Vector3(3, 2, 4);
    this.camLook = new THREE.Vector3(0, 1.5, -8);
    this.shake = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.clock = new THREE.Clock();
    this.fpsAcc = 0;
    this.fpsFrames = 0;
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /* ------------------------------------------------------------ events */
  on(name, fn) {
    (this.listeners[name] ??= []).push(fn);
  }
  emit(name, data) {
    this.listeners[name]?.forEach((fn) => fn(data));
  }
  haptic(ms) {
    if (save.haptics && navigator.vibrate) navigator.vibrate(ms);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Keep the three lanes framed on tall phone screens by widening vertical FOV.
    const hfov = THREE.MathUtils.degToRad(64);
    const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / this.camera.aspect));
    this.baseFov = THREE.MathUtils.clamp(vfov, 55, 84);
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.look?.resize();
  }

  setQuality(pref) {
    save.quality = pref;
    persist();
    this.look.set(detectQuality(pref));
  }

  /* -------------------------------------------------------- characters */
  setRunner(id, previewOutfit = save.outfit) {
    const def = RUNNERS.find((r) => r.id === id) ?? RUNNERS[0];
    const outfit = outfitId(previewOutfit);
    if (this.runner) this.scene.remove(this.runner.root);
    this.runner = makeKidRunner(def, makeRunner(def, outfit), outfit);
    castShadows(this.runner.root);
    this.scene.add(this.runner.root);
    this.runnerId = def.id;
    this.previewTime = 0;
    this.skillBurst = 0;
    this.sparks.visible = false;
    this.outfitId = outfit;
  }

  buildAllies() {
    this.allyModels = {
      tembo: Animals.elephant({ saddle: true }),
      tai: makeEagle(),
      duma: Animals.cheetah(),
      twiga: Animals.giraffe(),
      hondo: makeHornbill(),
      simba: Animals.lion({ king: true }),
    };
    this.allyModels.tembo.root.scale.setScalar(0.62);
    this.allyModels.tai.root.scale.setScalar(0.9);
    this.allyModels.twiga.root.scale.setScalar(0.9);
    for (const a of Object.values(this.allyModels)) {
      a.root.visible = false;
      castShadows(a.root);
      this.scene.add(a.root);
    }
  }

  buildChasers() {
    this.chasers = [Animals.hyena(true), Animals.hyena(), Animals.hyena()];
    this.chasers.forEach((c, i) => {
      c.root.position.set((i - 1) * 1.6, 0, 14);
      c.offset = [0, -1.5, 1.5][i];
      c.lag = [0, 0.5, 0.8][i];
      if (i) c.root.scale.setScalar(0.82);
      castShadows(c.root);
      this.scene.add(c.root);
    });
  }

  buildShield() {
    const m = bend(new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 2), m);
    this.shieldMesh.scale.set(0.85, 1.15, 0.85);
    this.shieldMesh.visible = false;
    this.scene.add(this.shieldMesh);
    // Kinga's golden glow, a little wider than the Ngao shield
    const k = bend(new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.kingaMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 2), k);
    this.kingaMesh.scale.set(0.9, 1.2, 0.9);
    this.kingaMesh.visible = false;
    this.scene.add(this.kingaMesh);
  }

  /** Journey distance a run starts from. A shared link may start a locked region. */
  startFor(i, allowLocked = false) {
    const cap = allowLocked ? REGIONS.length - 1 : (save.regionMax ?? 0);
    const idx = Math.max(0, Math.min(i ?? 0, cap, REGIONS.length - 1));
    this.startIndex = idx;
    return REGIONS[idx].at;
  }
  get J() {
    return this.D + this.startJ;
  }

  buildCoins() {
    const geo = new THREE.CylinderGeometry(0.36, 0.36, 0.09, 14);
    geo.rotateX(Math.PI / 2);
    // Bevel, inset rim and a sprouting seed stamped onto both faces, still one draw.
    const m = bend(new THREE.MeshLambertMaterial({ color: 0xffbb28, emissive: 0x9f5200 }), {
      key: 'seed',
      vertexHead: 'varying vec2 vStamp;\n',
      vertexBegin: 'vStamp = position.xy / 0.36;',
      fragmentHead: 'varying vec2 vStamp;\n',
      fragmentLight: `
        float radius = length(vStamp);
        float rim = smoothstep(0.72,0.77,radius) - smoothstep(0.86,0.93,radius);
        float lip = smoothstep(0.92,0.99,radius);
        vec2 leaf = vec2(abs(vStamp.x),vStamp.y) - vec2(0.21,0.17);
        float bud = length(vec2(leaf.x+leaf.y, (leaf.x-leaf.y)*2.3));
        float stalk = max(abs(vStamp.x)*5.0,abs(vStamp.y+0.22)*1.5);
        float stamp = 1.0-smoothstep(0.32,0.41,min(bud,stalk));
        outgoingLight = mix(outgoingLight, vec3(0.39,0.12,0.008), max(stamp,lip));
        outgoingLight += vec3(1.0,0.74,0.26)*rim;
      `,
    });
    this.coinMesh = new THREE.InstancedMesh(geo, m, 400);
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.count = 0;
    this.scene.add(this.coinMesh);
    this.dummy = new THREE.Object3D();
  }

  /* --------------------------------------------------------------- run */
  resetRun() {
    for (const o of this.obstacles) this.scene.remove(o.mesh);
    for (const t of this.totems) this.scene.remove(t.mesh);
    for (const b of this.boxes ?? []) this.scene.remove(b.mesh);
    this.letterOut = false;
    this.obstacles = [];
    this.totems = [];
    this.boxes = [];
    this.seedBoost = 0;
    this.endBoosts();
    this.jumpBuffer = 0;
    this.coyote = 0;
    this.coins = [];
    this.D = 0;
    this.speed = 15;
    this.score = 0;
    this.seeds = 0;
    this.combo = 0;
    this.comboT = 0;
    this.charge = 0;
    this.chargeLimit = CHARGE;
    this.skillUses = 0;
    this.secondSkillAt = Infinity;
    this.sparks.visible = false;
    this.skillBurst = 0;
    this.thunderPlayed = false;
    this.skillExtra = 0;
    this.rush = 0;
    this.trail = null;
    this.pendingTrails = [];
    this.eventIndex = 0;
    this.trailCue = '';
    this.packShot = false;
    this.stats = { seeds: 0, distance: 0, jumps: 0, slides: 0, allies: 0, score: 0, roofs: 0, smash: 0, nearMiss: 0, regions: 0, bestCombo: 0, boxes: 0, words: 0, boosts: 0 };
    this.shield = 0;
    this.lap = 0;
    this.runTime = 0;
    this.timeScale = 1;
    this.slowmo = 0;
    if (this.shieldMesh) this.shieldMesh.visible = false;
    this.p = { lane: 1, prevLane: 1, x: 0, y: 0, vy: 0, grounded: true, slide: 0, invuln: 0, laneT: 9, onTruck: null, ground: 0 };
    this.powers = {};
    this.chaseT = 0;
    this.chaseDist = 14;
    this.stumbleT = 0;
    this.nextChunk = TUTORIAL_START;
    this.chapter = -1;
    this.region = -1;
    // every run deals a fresh layout of obstacles, prizes and herds; a challenge replays the
    // challenger's own route so both race the same trail
    this.today = darDay();
    this.day = this.linkedRoute ?? newRoute();
    this.recorder = new GhostRecorder();
    this.dailyRun = false;
    this.live = false;
    this.finishAt = 0;
    this.finished = false;
    this.finishWarned = false;
    this.sinking = false;
    this.tutorialIdx = 0;
    // first runs open with the scripted lesson; the day's route picks up right after it
    // (a friend's challenge keeps its exact route, so it skips the lesson)
    this.tutorialRun = !save.tutorialDone && this.linkedRoute == null;
    this.tutorialChunkIdx = 0;
    this.cardMoment = null;
    this.freeze = 0;
    this.ghostPassed = false;
    this.nextTotemAt = 260 + rngAt(this.day, 3, 0)() * 140;
    this.nextBoxAt = 160 + rngAt(this.day, 6, 0)() * 120;
    this.nextLetterAt = 200 + Math.random() * 160;
    if (save.hunt?.day !== this.today) save.hunt = { day: this.today, done: 0, got: 0 };
    save.hunt.done ??= 0;
    this.huntHidden = !this.huntReady();
    this.revives = 0;
    this.deathT = 0;
    // the runner's perk (content.js RUNNERS): one small edge each, bought with the runner
    this.perk = RUNNERS.find((r) => r.id === save.runner)?.perk?.id ?? null;
    this.seedFrac = 0;
    this.freeRevive = this.perk === 'revive';
    for (const a of Object.values(this.allyModels)) a.root.visible = false;
    if (this.ghost) this.ghost.root.visible = false;
  }

  start(opts = {}) {
    if (this.runnerId !== save.runner || this.outfitId !== save.outfit) this.setRunner(save.runner);
    this.resetRun();
    this.live = !!opts.live;
    if (this.live) {
      this.finishAt = RACE_M;
      this.perk = null;
      this.tutorialRun = false;
    }
    if (opts.daily) {
      const sprint = dailyRun();
      this.dailyRun = true;
      this.finishAt = sprint.length;
      this.today = darDay();
      this.day = dailyTrailKey(sprint.route);
      this.startJ = sprint.startAt;
      this.tutorialRun = false;
    } else {
      const linked = this.linkedStart;
      this.startJ = linked == null ? this.startFor(save.startRegion) : this.startFor(linked, true);
    }
    this.world.setDay(this.day);
    this.world.reset(this.J);
    const trained = training(save.career, this.runnerId, this.dailyRun || this.linkedRoute != null);
    this.chargeLimit -= trained.discount;
    this.skillExtra = trained.extra;
    this.runId = (this.runId ?? 0) + 1;
    this.state = 'running';
    this.camMode = 'run';
    this.runner.root.rotation.y = 0;
    this.chaseT = 3.2; // Fisi's pack gives chase as the run begins
    this.introChase = true; // fanned out to the sides, so the runner stays in view
    audio.setIntensity(1);
    audio.muffle(false);
    setTimeout(() => this.state === 'running' && audio.cackle(), 400);
    // Neema's lucky beads: a free shield to start (no charm spent)
    if (this.perk === 'shield') {
      this.shield = SHIELD_T;
      this.shieldMesh.visible = true;
      this.emit('shield', { on: true, dur: SHIELD_T, perk: true });
    }
    // Chebet's flying start: the run opens with Duma's dash (a perk, not an ally found)
    if (this.perk === 'dash') {
      this.activate('duma');
      this.stats.allies--;
    }
    this.emit('start');
  }

  pause() {
    if (this.state !== 'running') return;
    this.state = 'paused';
    audio.muffle(true);
    this.emit('pause');
  }
  resume() {
    if (this.state !== 'paused') return;
    this.state = 'running';
    audio.muffle(false);
    this.clock.getDelta();
  }

  toMenu(mode = 'menu') {
    this.resetRun();
    this.startJ = this.startFor(save.startRegion);
    this.world.setDay(this.day);
    this.world.reset(this.J);
    this.state = 'menu';
    // the outfit preview cuts straight to its framing, so a slow phone never shows a half-way shot
    if (mode === 'select' && this.camMode !== 'select') this.camSnap = true;
    this.previewAngle = 0;
    this.previewSprint = false;
    this.previewClose = false;
    this.previewTime = 0;
    if (this.camMode === 'select' && mode !== 'select') {
      this.camera.clearViewOffset();
      this.camSnap = true;
    }
    if (mode === 'select' && !this.backdrop) {
      // Facing back up the trail looks past the generated route. Frame the
      // runner with two reusable props outside the playable world.
      this.backdrop = new THREE.Group();
      this.backdrop.add(finishProp(bakeRigid(makeAcacia(), true)), finishProp(bakeRigid(makeKopje(), true)));
      this.scene.add(this.backdrop);
    }
    if (this.backdrop) this.backdrop.visible = mode === 'select';
    this.camMode = mode;
    audio.setIntensity(0);
    audio.muffle(false);
  }

  revive() {
    this.revives++;
    if (this.trail && this.trail.z < this.D + 50) this.trail.cancelled = true;
    // clear the way ahead
    for (const o of this.obstacles) if (o.wz < this.D + 50 || o.moving) o.dead = true;
    this.p.invuln = 3;
    this.p.y = Math.max(this.p.y, 0);
    this.p.vy = 0;
    this.sinking = false;
    this.state = 'running';
    this.chaseT = 0;
    audio.muffle(false);
    audio.powerup();
  }

  /** Raises Ngao, the shield charm: it absorbs one crash. */
  useShield() {
    if (this.live) return false;
    if (this.state !== 'running' || this.shield > 0 || (save.charms ?? 0) <= 0) return false;
    save.charms--;
    persist();
    this.shield = SHIELD_T;
    this.shieldMesh.visible = true;
    audio.powerup();
    this.haptic(30);
    this.emit('shield', { on: true, dur: SHIELD_T });
    return true;
  }

  breakShield() {
    this.shield = 0;
    this.shieldMesh.visible = false;
    this.p.invuln = Math.max(this.p.invuln, 1.4);
    this.fx.sparkle(this.p.x, 1.2, 0, 0x7fe0ff, 24);
    audio.smash();
    this.emit('shield', { on: false, broke: true });
    this.emit('shout', { text: t('Ngao saved you!'), sub: t('Shield broken') });
  }

  /* ------------------------------------------------------------- input */
  input(action) {
    if (this.state !== 'running') return;
    if (action === 'skill') {
      if (this.live) return;
      if (useSkill(this)) {
        this.skillBurst = 1.2;
        this.haptic(25);
        audio.powerup();
        this.fx.sparkle(this.p.x, this.p.y + 1, 0, 0xffd564, 16);
      } else if (this.charge === this.chargeLimit && this.freeze <= 0) {
        this.emit('shout', { text: t('Boost already active'), sub: t('Skill saved for later') });
      }
      return;
    }
    this.emit('move', action); // the tutorial coach waits for the move it is teaching
    const p = this.p;
    const flying = !!this.powers.tai;
    switch (action) {
      case 'left':
      case 'right': {
        const nl = Math.max(0, Math.min(2, p.lane + (action === 'left' ? -1 : 1)));
        if (nl !== p.lane) {
          p.prevLane = p.lane;
          p.lane = nl;
          p.laneT = 0;
          if (!flying) audio.tone('sine', 520, 380, 0.06, 0.06);
        } else if (!flying) {
          // bumping the edge of the trail
          this.stumble(true);
        }
        break;
      }
      case 'up':
        if (flying || this.powers.tembo) return;
        if (p.grounded || this.coyote > 0) this.jump();
        else this.jumpBuffer = JUMP_BUFFER;
        break;
      case 'down':
        if (flying || this.powers.tembo) return;
        if (!p.grounded) p.vy = Math.min(p.vy, -30);
        if (p.slide <= 0) {
          this.stats.slides++;
          audio.slide();
        }
        p.slide = SLIDE_T;
        break;
    }
  }

  jump() {
    const p = this.p;
    p.vy = JUMP_V * (this.powers.twiga ? 1.6 : this.boosts.leap ? 1.3 : 1) * (this.perk === 'jump' ? 1.15 : 1);
    p.grounded = false;
    p.slide = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.stats.jumps++;
    audio.jump();
    this.fx.dust(p.x, 0, this.world.dustColor(), 4);
  }

  /* -------------------------------------------------------------- loop */
  frame() {
    const realDt = Math.min(this.clock.getDelta(), 0.05);
    this.adaptQuality(realDt);
    // A near-miss holds for a short beat. Other close calls only ease into slow motion.
    if (this.state === 'paused') {
      /* leave the clock where the pause caught it */
    } else if (this.freeze > 0) {
      this.freeze -= realDt;
      this.timeScale = damp(this.timeScale, 0.06, 28, realDt);
    } else {
      if (this.slowmo > 0) this.slowmo -= realDt;
      this.timeScale = damp(this.timeScale, this.slowmo > 0 ? 0.35 : 1, this.slowmo > 0 ? 30 : 6, realDt);
    }
    const dt = realDt * this.timeScale;
    this.time += dt;
    timeU.value = this.time;

    if (this.state === 'running') this.updateRun(dt);
    else if (this.state === 'dying') this.updateDying(dt);
    else if (this.state === 'finishing') this.updateFinishing(dt);
    else if (this.state === 'menu') this.updateMenu(dt);

    if (this.state !== 'paused') {
      if (this.state !== 'running' && this.state !== 'menu') this.footShadows.mesh.visible = false;
      this.world.update(dt, this.J, this.camera, this.time, this.state === 'running');
      this.world.setTime(this.J, dt, this.state === 'menu' ? 0 : this.D);
      if (this.world.lastRain < 0.2) this.thunderPlayed = false;
      if (this.state === 'running' && this.world.lastRain >= 0.99 && !this.thunderPlayed) {
        this.thunderPlayed = true;
        audio.thunder();
      }
      if (this.state !== 'running' && this.camMode !== 'select') this.sparks.visible = false;
      this.fx.update(dt, this.state === 'running' ? this.speed * dt : 0);
      this.updateCoinsMesh();
      for (const t of this.totems) t.mesh.userData.spin(this.time);
    }
    // gentle sway of the curved horizon, like the real thing
    curve.value.x = Math.sin(this.time * 0.08) * 0.00035;
    // the camera keeps easing while paused, so Player size can be tried out from the pause menu
    this.updateCamera(this.state === 'paused' ? realDt : dt);
    this.look.update(dt, this.p.x, this.world.palette.night, this.camMode === 'select');
    this.look.render();
  }

  adaptQuality(dt) {
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc > 1) {
      const fps = this.fpsFrames / this.fpsAcc;
      if (this.look?.watch(fps, (save.quality ?? 'auto') === 'auto')) this.emit('quality', 'low');
      if (fps < 42 && this.pixelRatio > 1 && this.look?.quality === 'low') {
        this.pixelRatio = Math.max(1, this.pixelRatio - 0.35);
        this.renderer.setPixelRatio(this.pixelRatio);
        this.resize();
      }
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }
  }

  frameRunner(stage) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const frame = portraitFrame(stage, w, h, this.baseFov);
    this.previewDistance = frame.distance;
    const [tree, rocks] = this.backdrop.children;
    const halfWidth = (frame.distance + 9) * Math.tan(this.baseFov * Math.PI / 360) * stage.width / h;
    tree.position.set(halfWidth * 0.9, 0, 9);
    rocks.position.set(-halfWidth * 0.94, 0, 10);
    this.camera.setViewOffset(w, h, frame.x, frame.y, w, h);
    this.camSnap = true;
  }

  updateMenu(dt) {
    const r = this.runner;
    r.root.position.set(0, 0, 0);
    const preview = this.camMode === 'select';
    const demo = preview && this.previewTime > 0;
    const sprint = preview && (this.previewSprint || demo);
    let pose = sprint ? 'run' : 'idle';
    if (demo) {
      const elapsed = 4 - this.previewTime;
      this.previewTime = Math.max(0, this.previewTime - dt);
      if (elapsed >= 0.6 && elapsed < 1.38) {
        pose = 'jump';
        const u = (elapsed - 0.6) / 0.78;
        r.root.position.y = 0.26 * 4 * u * (1 - u);
      } else if (elapsed >= 1.8 && elapsed < 2.42) pose = 'slide';
      if (elapsed < 2.7 && 4 - this.previewTime >= 2.7) this.skillBurst = 1.2;
      this.updateSkillSparks(dt, 0, 0);
    } else this.sparks.visible = false;
    const angle = preview ? this.previewAngle : Math.PI + 0.12;
    r.root.rotation.set(0, preview ? damp(r.root.rotation.y, angle, 8, dt) : angle, 0);
    r.root.visible = true;
    r.update(dt, sprint ? 18 : 0, pose);
    this.placeRunnerShadow(r, pose);
    for (const c of this.chasers) c.root.visible = false;
    // drift the world gently so the herds and clouds feel alive
    this.D += dt * 1.2;
    if (this.region !== regionIndexAt(this.J).index) {
      this.region = regionIndexAt(this.J).index;
      audio.setRegion(REGIONS[this.region].music);
    }
  }

  updateRun(dt) {
    const p = this.p;
    const pw = this.powers;
    const prevD = this.D;

    // ---- speed & distance
    const base = cruiseSpeed(this.D);
    this.rush = Math.max(0, this.rush - dt);
    const raceBoost = this.live ? 1 + Math.min(0.25, this.seeds / 400) : 1;
    const target = base * raceBoost * (pw.duma ? 1.75 : this.rush ? 1.5 : 1) * (pw.tai ? 1.25 : 1) * (this.boosts.slow ? 0.7 : 1);
    this.speed = damp(this.speed, target, 3, dt);
    const step = this.speed * dt;
    this.D += step;
    this.runTime += dt;
    advanceSkill(this);
    this.stats.distance = Math.floor(this.D);
    if (!this.live && prevD < EARNED_HEARTS.dailyM && this.D >= EARNED_HEARTS.dailyM) this.dailyHeart();
    const mult = multiplier() * (pw.simba ? 2 : 1) * (this.boosts.score ? 2 : 1);
    this.score += step * mult;
    this.stats.score = Math.floor(this.score);
    if (this.finishAt > 0) {
      const left = this.finishAt - this.D;
      if (!this.finishWarned && left <= 80) {
        this.finishWarned = true;
        this.emit('shout', { text: t('Finish!'), sub: t('{n} m to go', { n: Math.max(1, Math.round(left)) }) });
      }
      if (this.D >= this.finishAt) {
        this.crossFinish();
        return;
      }
    }

    // ---- timers
    for (const k of Object.keys(pw)) {
      pw[k] -= dt;
      if (pw[k] <= 0) this.endPower(k);
    }
    if (p.invuln > 0) p.invuln -= dt;
    if (this.seedBoost > 0) this.seedBoost -= dt;
    for (const k of Object.keys(this.boosts)) {
      if ((this.boosts[k] -= dt) <= 0) {
        delete this.boosts[k];
        this.emit('boost', { id: k, on: false });
      }
    }
    if (this.chaseT > 0) this.chaseT -= dt;
    if (this.combo && (this.comboT -= dt) <= 0) {
      this.combo = 0;
      this.emit('combo', 0);
    }
    if (this.shield > 0) {
      this.shield -= dt;
      if (this.shield <= 0) {
        this.shield = 0;
        this.shieldMesh.visible = false;
        this.emit('shield', { on: false });
      }
    }
    audio.setLevel(Object.keys(pw).length ? 3 : this.speed > 25 ? 2 : 1, this.speed);
    p.laneT += dt;

    // ---- lateral
    p.x = damp(p.x, LANES[p.lane], 18, dt);

    // ---- vertical
    if (pw.tai) {
      p.y = damp(p.y, 7.5, 3, dt);
      p.vy = 0;
      p.grounded = false;
    } else {
      const ground = this.groundAt(p.x, p.y);
      p.ground = ground;
      if (p.grounded) {
        if (ground < p.y - 0.05) {
          p.grounded = false;
          this.coyote = COYOTE;
        } else p.y = ground;
      }
      if (this.coyote > 0) this.coyote -= dt;
      if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
      if (!p.grounded) {
        p.vy -= GRAVITY * (p.vy < 0 ? 1.15 : 1) * dt;
        p.y += p.vy * dt;
        if (p.y <= ground) {
          p.y = ground;
          p.vy = 0;
          p.grounded = true;
          audio.land();
          this.fx.dust(p.x, 0, this.world.dustColor(), 5);
          if (this.jumpBuffer > 0 && p.slide <= 0) this.jump();
        }
      }
    }
    if (p.slide > 0) p.slide -= dt;

    this.spawn();
    this.updateObstacles(dt, prevD);
    if (this.state === 'running') this.updateTrail(prevD);
    this.updateGhost(dt);
    this.updatePickups(dt);
    this.updateRunnerVisual(dt);
    this.updateAllies(dt);
    this.updateChasers(dt);
    this.checkStory();

    if (p.grounded && !pw.tembo && Math.random() < dt * 14) this.fx.dust(p.x, 0.3, this.world.dustColor(), 1);
    if (this.shield > 0) {
      this.shieldMesh.position.set(p.x, p.y + 1 + (pw.tembo ? 1.95 : 0), 0);
      this.shieldMesh.rotation.y += dt * 1.5;
      this.shieldMesh.material.opacity = this.shield < 3 && Math.floor(this.time * 8) % 2 ? 0.06 : 0.22;
    }
    const kinga = Math.max(this.rush, this.boosts.kinga ?? 0);
    this.kingaMesh.visible = kinga > 0;
    if (kinga > 0) {
      this.kingaMesh.position.set(p.x, p.y + 1 + (pw.tembo ? 1.95 : 0), 0);
      this.kingaMesh.rotation.y -= dt * 2;
      this.kingaMesh.material.opacity = kinga < 2 && Math.floor(this.time * 8) % 2 ? 0.05 : 0.2 + Math.sin(this.time * 9) * 0.05;
      if (Math.random() < dt * 18) this.fx.sparkle(p.x + rand(-0.6, 0.6), p.y + rand(0.4, 1.8), 0.4, 0xffd34d, 1);
    }
    this.emit('hud', this);
  }

  /* --------------------------------------------------- ground & trucks */
  groundAt(x, y) {
    let g = 0;
    for (const o of this.obstacles) {
      if (o.dead || (!o.top && !o.ramp)) continue;
      if (Math.abs(x - o.x) > 1.0) continue;
      const near = o.wz - o.len / 2;
      const far = o.wz + o.len / 2;
      if (this.D < near - 0.3 || this.D > far + 0.3) continue;
      if (o.top) {
        if (y >= o.top - 0.6) g = Math.max(g, o.top);
      } else {
        const f = THREE.MathUtils.clamp((this.D - near) / o.len, 0, 1);
        const h = f * o.ramp;
        if (y >= h - 0.9) g = Math.max(g, h);
      }
    }
    return g;
  }

  /* --------------------------------------------------------- obstacles */
  /**
   * A river crossing: one deep channel across the whole trail and off into the bush, built by
   * the middle lane's piece; the outer lanes only carry their share of the collision.
   */
  makeRiver(lane) {
    return lane === 1 ? makeChannel(KINDS.water.len, 11) : new THREE.Group();
  }

  addObstacle(kind, lane, wz, opts = {}) {
    const k = KINDS[kind];
    const style = regionAt(this.startJ + wz).style;
    let m;
    let anim = null;
    let top = k.top;
    switch (kind) {
      case 'log': m = makeLogStyled(style.log); break;
      case 'gate': m = makeGateStyled(style.gate); break;
      case 'boulder': m = makeBoulderStyled(style.rock); break;
      case 'mound': m = makeMoundStyled(); break;
      case 'cart': m = makeCart(); break;
      case 'canoe': m = makeBeachedCanoe(); break;
      case 'rockfall': m = makeRockfall(style.rock); break;
      case 'coconut': m = makeRockfall('coconut'); break;
      case 'scooter': m = makeScooter(); break;
      case 'ramp': m = makeRamp(k.len, k.ramp); break;
      case 'truck': {
        const t = makeTruck(TRUCK_LEN, !!opts.moving);
        m = t.group;
        top = t.height;
        break;
      }
      case 'rhino': anim = Animals.rhino(); break;
      case 'wildebeest': anim = Animals.wildebeest(); break;
      case 'lion': anim = Animals.lion(); break;
      case 'buffalo': anim = RegionAnimals.buffalo(); break;
      case 'croc': anim = RegionAnimals.croc(); break;
      case 'gorilla': anim = RegionAnimals.gorilla(true); break;
      case 'crossing': anim = Animals.elephant(); break;
      case 'water': m = opts.hidden ? new THREE.Group() : this.makeRiver(lane); break;
      case 'span': m = makeRiverSpan(opts.len, opts.rafts ?? [], LANES); break;
      case 'hippo': anim = Animals.hippo(); break;
    }
    if (anim) m = anim.root;
    else if (!k.fall && kind !== 'water' && kind !== 'span') finishProp(bakeRigid(m, true));
    castShadows(m);
    // animals in the lane face the runner (the models face down the track, -z), so chargers
    // run head first rather than backwards
    if (anim && kind !== 'crossing') m.rotation.y = Math.PI;
    if (kind === 'crossing') {
      m.scale.setScalar(0.72);
      m.rotation.y = opts.cross.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
    const x = kind === 'crossing' ? -opts.cross.dir * 7 : LANES[lane];
    m.position.x = x;
    this.scene.add(m);
    const o = {
      kind, lane, x, wz, len: opts.len ?? k.len, y0: k.y0, y1: k.y1, top, ramp: k.ramp, mesh: m, anim,
      herdAt: opts.herdAt, moving: opts.moving ?? 0, cross: opts.cross, hidden: !!opts.hidden, dead: false, passed: false, zPrev: false,
      warned: false, rockY: kind === 'coconut' ? 6.5 : k.fall ? 18 : 0,
    };
    if (k.fall) m.userData.rock.position.y = o.rockY;
    // oncoming vehicles face the runner
    if (kind === 'scooter') m.rotation.y = Math.PI;
    this.obstacles.push(o);
    return o;
  }

  /** Lane-crossing and falling hazards, plus early warnings for anything fast. */
  updateHazard(o, dt) {
    const dz = o.wz - this.D;
    const closing = this.speed + (o.moving || 0);
    if (!o.herdAt && !o.warned && (o.moving || KINDS[o.kind].fall || o.kind === 'crossing') && dz > 0 && dz / closing < 2.3) {
      o.warned = true;
      const lane = o.kind === 'crossing' ? (o.cross.dir > 0 ? 0 : 2) : o.lane;
      this.emit('warn', { lane, icon: WARN_ICONS[o.kind] ?? '⚠️' });
    }
    if (o.moving && dz > -4 && dz < 90 && Math.random() < dt * 22) {
      this.fx.emit(o.x + rand(-0.8, 0.8), 0.2, this.D - o.wz - o.len / 2, { vx: rand(-1, 1), vy: rand(0.6, 1.6), vz: rand(-1, 1), life: rand(0.6, 1.1), size: rand(0.25, 0.5), color: this.world.dustColor(), grow: 1.2 });
    }
    if (KINDS[o.kind].fall) {
      const rock = o.mesh.userData.rock;
      const ring = o.mesh.userData.warn;
      if (dz < this.speed * 1.05 && o.rockY > 0) {
        o.rockVy = (o.rockVy ?? 0) - 60 * dt;
        o.rockY = Math.max(0, o.rockY + o.rockVy * dt);
        if (o.rockY === 0) {
          this.shake = Math.max(this.shake, 0.35);
          this.fx.debris(o.x, 0.3, this.D - o.wz, o.kind === 'coconut' ? [0x6b4a2a, 0x9bbf5a] : [0xf4f7fb, 0x8c8e96], 10);
          audio.land();
        }
      }
      rock.position.y = o.rockY;
      rock.rotation.x += dt * (o.rockY > 0 ? 6 : 0);
      o.rockY0 ??= o.rockY > 0 ? o.rockY : 1;
      const near = 1 - o.rockY / o.rockY0;
      o.mesh.userData.shadow?.scale.setScalar(0.35 + 0.65 * near);
      ring.visible = o.rockY > 0;
      ring.scale.setScalar(1 + Math.sin(this.time * 14) * 0.12);
    }
    if (o.kind === 'crossing' && dz < 70) {
      o.x += o.cross.dir * o.cross.v * dt;
      o.mesh.position.x = o.x;
    }
  }

  updateObstacles(dt, prevD) {
    const p = this.p;
    const pw = this.powers;
    const invincible = this.rush || pw.tembo || pw.duma || pw.tai || p.invuln > 0 || !!this.boosts.kinga;
    const pH = p.slide > 0 ? 0.85 : 1.75;
    const changing = Math.abs(p.x - LANES[p.lane]) > 0.15;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.herdAt && !o.flying) o.wz = o.herdAt + (o.herdAt - this.D) * 0.32;
      else if (o.moving) o.wz -= o.moving * dt;
      if (o.anim) o.anim.update(dt, o.moving ? 1.4 : o.kind === 'crossing' ? 0.6 : 1, o.moving ? 'run' : o.kind === 'crossing' ? 'walk' : 'idle');
      this.updateHazard(o, dt);

      if (o.flying) {
        o.vy -= 30 * dt;
        o.mesh.position.y += o.vy * dt;
        o.mesh.position.x += o.vx * dt;
        o.wz += o.vz * dt;
        o.mesh.rotation.x += o.spin * dt;
        o.mesh.rotation.z += o.spin * 0.6 * dt;
        if (o.mesh.position.y < -10) o.dead = true;
      }
      o.mesh.position.z = this.D - o.wz;

      const far = o.wz + o.len / 2;
      if (o.dead || far < this.D - 25) {
        this.scene.remove(o.mesh);
        this.obstacles.splice(i, 1);
        continue;
      }
      if (o.flying || (o.kind === 'ramp' && pw.tai)) continue;
      if (KINDS[o.kind].decor) {
        // the Great Ruaha announces itself as you reach its bank
        if (o.kind === 'span' && !o.announced && this.D > o.wz - o.len / 2 - 40) {
          o.announced = true;
          this.emit('shout', { text: t('The Great Ruaha!'), sub: t('Hop the logs and stones') });
        }
        continue;
      }
      if (KINDS[o.kind].fall && o.rockY > 2) {
        o.zPrev = false;
        continue;
      }

      const ox = o.x;
      const zOver = Math.abs(this.D - o.wz) < o.len / 2 + 0.35;
      const xOver = Math.abs(p.x - ox) < 1.05 + 0.32;

      // near-miss: a big blocker whizzes past in the lane we just left
      if (!o.passed && this.D > o.wz + o.len / 2) {
        o.passed = true;
        if (!o.specialMiss && Math.abs(p.x - ox) < 2.8 && Math.abs(p.x - ox) > 1.5 && p.laneT < 0.45 && KINDS[o.kind].pass === 'hard') {
          this.recordCloseCall();
          this.emit('shout', { text: t('Close call!'), sub: pick(SHOUTS) });
          this.score += 50 * multiplier();
          this.slowmo = 0.22;
          audio.whoosh();
        }
      }

      if (zOver && xOver) {
        let hit = false;
        if (o.top) {
          if (p.y >= o.top - 0.6) {
            if (!o.roofCounted && p.grounded && Math.abs(p.x - ox) < 0.9) {
              o.roofCounted = true;
              this.stats.roofs++;
            }
          } else hit = true;
        } else if (o.ramp) {
          const f = THREE.MathUtils.clamp((this.D - (o.wz - o.len / 2)) / o.len, 0, 1);
          if (f * o.ramp - p.y > 0.9) hit = true;
        } else {
          hit = p.y < o.y1 && p.y + pH > o.y0;
        }

        if (hit) {
          const side = o.zPrev && changing;
          if (invincible) this.smash(o);
          else if (this.shield > 0) {
            this.smash(o);
            this.breakShield();
          } else if (side) this.stumble(false);
          else return this.crash(o);
        }
      }

      if (this.state === 'running') {
        if (!o.clipChecked && o.kind === 'lion' && this.D > o.wz) {
          o.clipChecked = true;
          if (lionClip({ kind: 'lion', dx: Math.abs(p.x - o.x) })) this.noteNearMiss('lion', o);
        }
        if (!o.herdAt && !o.filled && o.kind === 'wildebeest') {
          const dz = o.wz - this.D;
          if (wildebeestFill({ kind: 'wildebeest', dz, dx: Math.abs(p.x - o.x) })) {
            o.filled = true;
            this.noteNearMiss('wildebeest', o);
          }
        }
        if (o.kind === 'water' && !o.hidden && !o.cleared && Math.abs(p.x - o.x) < 1.3) {
          const bank = o.wz + o.len / 2;
          const over = this.D + 0.3 > o.wz - o.len / 2 && this.D < bank + 0.4;
          if (over && p.y > o.y1 + 0.05) o.jumped = true;
          if (o.jumped && p.grounded && this.D >= bank) {
            o.cleared = true;
            const margin = this.D - bank;
            if (waterClear({ jumped: true, grounded: true, margin, wasOver: prevD < bank })) this.noteNearMiss('water', o);
          }
        }
      }
      if (o.pump) {
        o.mesh.scale.setScalar(this.freeze > 0 ? o.pump : 1);
        if (this.freeze <= 0) o.pump = 0;
      }
      o.zPrev = zOver;
    }
  }

  smash(o) {
    if (o.flying) return;
    o.flying = true;
    o.vy = rand(9, 14);
    o.vx = (Math.sign(o.x) || (Math.random() < 0.5 ? -1 : 1)) * rand(5, 9);
    o.vz = rand(15, 30);
    o.spin = rand(-8, 8);
    o.moving = 0;
    o.cross = null;
    if (o.kind === 'crossing') o.kind = 'boulder';
    this.stats.smash += this.powers.tembo ? 1 : 0;
    this.score += 25 * multiplier();
    this.shake = 0.5;
    audio.smash();
    this.haptic(25);
    const cols = o.kind === 'truck' ? [0x4f6b3a, 0x2a2522, 0x8a4a22] : o.kind === 'log' || o.kind === 'gate' ? [0x6b4526, 0xd9b07a, 0x6f8c33] : o.kind === 'cart' ? [0xe4572e, 0xf6d04d, 0x8a5a32] : [0xa08a78, 0x93806e, 0xd9b07a];
    this.fx.debris(o.x, 0.5, -1, cols, 16);
  }

  stumble(edge) {
    const p = this.p;
    if (!edge) {
      p.lane = p.prevLane;
      p.laneT = 9;
    }
    this.shake = 0.35;
    this.runner.hit?.();
    audio.bump();
    this.haptic(40);
    if (this.chaseT > 0 && this.stumbleT > 0 && !edge) {
      // stumbled twice while the pack was on our heels — caught!
      return this.crash(null, true);
    }
    if (!edge) {
      this.stumbleT = 7;
      this.chaseT = 7;
      this.introChase = false;
      setTimeout(() => this.state === 'running' && audio.cackle(), 150);
      this.emit('shout', { text: t('Stumbled!'), sub: t('Fisi is right behind you!'), warn: true });
    }
  }

  /** Holds the trail for a beat and keeps that moment for the share card. */
  recordCloseCall() {
    this.stats.nearMiss++;
    if (this.perk === 'current') pullSeeds(this, 3);
  }

  noteNearMiss(kind, obstacle) {
    if (this.state !== 'running' || this.freeze > 0) return;
    const spec = nearMissSpec(kind);
    if (!spec) return;
    if (obstacle) obstacle.specialMiss = true;
    this.freeze = 0.62;
    this.cardMoment = spec;
    this.recordCloseCall();
    this.score += 50 * multiplier();
    if (kind === 'wildebeest' && obstacle?.mesh) obstacle.pump = 2.15;
    if (kind === 'lion') this.shake = Math.max(this.shake, 0.28);
    this.emit('shout', { text: spec.shout, sub: spec.line });
    audio.whoosh();
    this.haptic(20);
  }

  /**
   * The shadow runner: only there when a friend's challenge is being raced. With a recording
   * (`track`) it replays their run move for move; an older link without one just keeps their
   * pace down the left lane. A missing ghost is never replaced with a made-up one.
   */
  setGhost(run) {
    const name = String(run?.name || '').trim().slice(0, 16);
    const track = run?.track ? new GhostTrack(run.track) : null;
    const distance = Math.floor(Number(run?.distance) || 0);
    const duration = Math.floor(Number(run?.duration) || 0);
    if (!name || !(track?.n || (distance > 0 && duration > 0))) {
      this.ghostRun = null;
      if (this.ghost) this.ghost.root.visible = false;
      return;
    }
    const runner = RUNNERS.some((r) => r.id === run.runner) ? run.runner : 'zuri';
    this.ghostRun = { name, distance, duration, runner, track: track?.n ? track : null };
    this.ghostPassed = false;
    this.ghostState = {};
    this.ensureGhost(runner);
  }

  ensureGhost(runnerId) {
    const outfit = outfitId(save.outfit);
    if (this.ghost && this.ghostRunnerId === runnerId && this.ghostOutfit === outfit) return;
    if (this.ghost) this.scene.remove(this.ghost.root);
    const def = RUNNERS.find((r) => r.id === runnerId) ?? RUNNERS[0];
    const ghost = makeRunner(def, outfit);
    ghost.root.traverse((node) => {
      if (!node.isMesh) return;
      const material = node.material.clone();
      material.transparent = true;
      material.opacity = 0.32;
      material.depthWrite = false;
      node.material = material;
      node.castShadow = false;
    });
    ghost.shadow.visible = false;
    ghost.root.visible = false;
    this.scene.add(ghost.root);
    this.ghost = ghost;
    this.ghostRunnerId = def.id;
    this.ghostOutfit = outfit;
  }

  updateGhost(dt) {
    const run = this.ghostRun;
    if (!run || !this.ghost) return;
    const g = this.ghost;
    let x = LANES[0];
    let y = 0;
    let pose = 'run';
    let dist;
    if (run.track) {
      const s = run.track.at(this.runTime, this.ghostState);
      dist = s.distance;
      x = s.x;
      y = s.y;
      pose = s.done ? 'dead' : s.pose;
    } else {
      dist = ghostDistance(run, this.runTime);
      if (dist == null) {
        g.root.visible = false;
        return;
      }
    }
    const ahead = dist - this.D;
    g.root.visible = ahead > -40 && ahead < 90;
    g.root.position.set(x, y, -ahead);
    const vx = dt > 0 ? (x - (g.root.userData.lastX ?? x)) / dt : 0;
    g.root.rotation.z = Math.max(-0.25, Math.min(0.25, vx * -0.012)); // lean into its lane changes
    g.root.userData.lastX = x;
    g.update(dt, pose === 'dead' ? 0 : this.speed, pose);
    if (!this.ghostPassed && ahead < -0.4) {
      this.ghostPassed = true;
      this.emit('shout', { text: t('Passed!'), sub: run.name });
    }
  }

  crash(o, caught = false) {
    this.state = 'dying';
    // missed the far bank: down into the river with a splash
    this.sinking = o?.kind === 'water';
    if (this.sinking) this.fx.debris(this.p.x, 0.2, -0.5, [0xffffff, 0xcfeef0, 0x7fc4c9], 18);
    this.freeze = 0;
    this.deathT = 0;
    this.caught = caught;
    this.chaseT = 99;
    this.shake = 0.9;
    this.powers = {};
    for (const a of Object.values(this.allyModels)) a.root.visible = false;
    audio.crash();
    audio.muffle(true);
    this.haptic([60, 40, 120]);
    this.fx.debris(this.p.x, 1, -0.5, [0xd9b07a, 0xffffff, 0xc28c55], 14);
    if (o?.moving) o.moving = 0;
    if (o?.cross) o.cross = null;
    setTimeout(() => audio.cackle(), 500);
  }

  updateDying(dt) {
    this.deathT += dt;
    const p = this.p;
    const ground = this.sinking ? -1.6 : this.groundAt(p.x, p.y);
    if (p.y > ground) {
      p.vy -= (this.sinking ? 14 : GRAVITY) * dt;
      p.y = Math.max(ground, p.y + p.vy * dt);
    }
    this.runner.update(dt, 0, 'dead');
    this.runner.root.position.set(p.x, p.y, 0);
    this.placeRunnerShadow(this.runner, 'dead', ground);
    this.runner.shadow.visible = !this.sinking;
    this.runner.root.visible = true;
    this.speed = damp(this.speed, 0, 5, dt);
    this.updateChasers(dt);
    for (const o of this.obstacles) {
      o.mesh.position.z = this.D - o.wz;
      if (o.anim) o.anim.update(dt, 0, 'idle');
    }
    if (this.deathT > 1.3 && this.state === 'dying') {
      this.state = 'over';
      this.emit('over', this.summary());
    }
  }

  /** The short daily run reaches its finish line: a cheer, not a crash. */
  crossFinish() {
    if (this.state !== 'running') return;
    this.D = this.finishAt;
    this.stats.distance = Math.floor(this.D);
    this.finished = true;
    this.caught = false;
    this.p.invuln = 9;
    this.freeze = 0;
    this.deathT = 0;
    this.state = 'finishing';
    if (this.live) this.emit('raceFinish');
    audio.buy();
    this.haptic([40, 30, 80]);
    this.emit('shout', { text: t('🏁 Finish!') });
  }

  updateFinishing(dt) {
    this.deathT += dt;
    const p = this.p;
    this.runner.update(dt, this.speed, 'run');
    this.runner.root.position.set(p.x, p.y, 0);
    this.speed = damp(this.speed, 8, 4, dt);
    this.D += this.speed * dt;
    this.updateChasers(dt);
    for (const o of this.obstacles) {
      o.mesh.position.z = this.D - o.wz;
      if (o.anim) o.anim.update(dt, 0, 'idle');
    }
    if (this.deathT > 1.1) {
      this.D = this.finishAt;
      this.stats.distance = Math.floor(this.finishAt);
      this.state = 'over';
      this.emit('over', this.summary());
    }
  }

  summary() {
    return {
      score: Math.floor(this.score),
      seeds: this.seeds,
      distance: Math.floor(this.D),
      stats: { ...this.stats },
      caught: this.caught,
      finished: !!this.finished,
      daily: !!this.dailyRun,
      chapter: this.region,
      region: REGIONS[this.region]?.id ?? 'serengeti',
      lap: this.lap,
      duration: Math.max(0, Math.round(this.runTime)),
      mult: multiplier(), // the server's fair-play checks size the score ceiling by it
      revives: this.revives,
      day: this.today,
      route: this.day,
      track: this.recorder?.encode() ?? '',
      startRegion: this.startIndex ?? 0,
      runner: this.runnerId,
      nearMiss: this.cardMoment
        ? { kind: this.cardMoment.kind, line: this.cardMoment.line, shout: this.cardMoment.shout }
        : null,
    };
  }

  /* ------------------------------------------------------------ spawning */
  spawn() {
    // the rest is over: the next word's letters can turn up again
    if (this.huntHidden && this.huntReady()) {
      this.huntHidden = false;
      this.emit('hunt', { word: this.huntWord().word, got: save.hunt.got, delay: 0 });
    }
    while (this.nextChunk < this.D + 170) {
      if (this.tutorialRun) {
        const lesson = tutorialChunk(this.tutorialChunkIdx, this.nextChunk);
        if (lesson) {
          this.applyChunk(lesson.ops);
          this.nextChunk += lesson.len + TUTORIAL_GAP;
          this.tutorialChunkIdx++;
          continue;
        }
        this.tutorialRun = false;
      }
      const plan = chunkPlan(this.day, this.nextChunk);
      if (hasTrailEvents(this.day) && plan.z >= eventAt(this.eventIndex)) {
        const special = trailEvent(this.day, this.eventIndex++, plan, regionAt(this.startJ + plan.z));
        // Long, high-speed events can overlap the next chunk's lookahead.
        if (!this.trail || this.D > this.trail.end) this.trail = special.event;
        else this.pendingTrails.push(special.event);
        this.applyChunk(special.ops);
        this.nextChunk += special.len + plan.gap;
        continue;
      }
      const chunk = makeChunk({
        z: plan.z,
        D: plan.D,
        speed: plan.speed,
        rng: plan.rng,
        region: regionAt(this.startJ + plan.z),
        wantTotem: !this.live && plan.z + 150 > this.nextTotemAt,
        // a slot for the next prize box, or for the next hunt letter when one is due
        wantBox: !this.live && (plan.z > this.nextBoxAt || (plan.z > this.nextLetterAt && !this.letterOut && this.huntReady() && save.hunt.got < this.huntWord().word.length)),
      });
      this.applyChunk(chunk.ops);
      this.nextChunk += chunk.len + plan.gap;
    }
  }

  updateTrail(prevD) {
    while (this.pendingTrails.length && this.D > this.trail.end) this.trail = this.pendingTrails.shift();
    const e = this.trail;
    this.trailCue = '';
    this.packShot = false;
    if (this.powers.tai || this.powers.tembo || this.powers.duma) return;
    if (!e || e.cancelled || this.D < e.start || this.D > e.end || e.z - this.D > this.speed * 2.8) return;
    const p = this.p;
    const lane = Math.abs(p.x - LANES[e.side]) < 1 ? e.side : -1;
    const afterFirst = this.D > e.z + 2;
    if (e.herd) {
      if (!e.started) {
        e.started = true;
        audio.hooves();
        if (e.river) audio.cackle();
      }
      if (e.river) {
        this.packShot = this.stumbleT <= 0;
        if (this.D > e.second + 2 && this.D < e.river) this.trailCue = 'river';
        if (prevD < e.river + 3 && this.D >= e.river + 3 && !this.stumbleT) {
          this.rush = 2.5;
          p.invuln = Math.max(p.invuln, 3.2);
          this.emit('shout', { text: t('Fisi lost your trail'), sub: t('River escape!') });
          audio.whoosh();
        }
      }
      if (e.turn && this.D >= e.second + 2 && this.D < e.turn) this.trailCue = e.exit ? 'right' : 'left';
      if (this.D < e.second + 2) this.trailCue = afterFirst ? 'centre' : e.river ? (e.side ? 'bossRight' : 'bossLeft') : e.side ? 'right' : 'left';
      return;
    }
    this.packShot = this.stumbleT <= 0;
    if (this.packShot && !e.started) {
      e.started = true;
      audio.cackle();
    }
    if (checkShortcut(e, prevD, this.D, lane, p)) {
      this.rush = 2.5;
      p.invuln = Math.max(p.invuln, 3.2);
      if (e.cache) {
        const chest = this.treasure ??= makeTreasure();
        chest.position.set(0, 0, this.D - e.cache);
        this.scene.add(chest);
        this.boxes.push({ lane: 1, wz: e.cache, y: 0, mesh: chest, treasure: e.reward });
        this.coinLine(1, e.second + 6, e.cache - 3, 2.5);
      } else this.emit('shout', { text: t('Shortcut!'), sub: t('Fisi lost your trail') });
      audio.whoosh();
      this.haptic(25);
    }
    if (e.unlocked && this.D < e.cache) this.trailCue = Math.abs(p.x) < 1 ? 'holdCentre' : 'treasure';
    else if (!afterFirst) {
      if (e.reverse) this.trailCue = e.side ? 'reverseRight' : 'reverseLeft';
      else if (e.cache) this.trailCue = e.side ? 'goldRight' : 'goldLeft';
      else this.trailCue = e.side ? 'forkRight' : 'forkLeft';
    } else if (e.firstMove && this.D < e.second) this.trailCue = e.reverse ? 'jump' : 'slide';
  }

  applyChunk(ops) {
    for (const op of ops) {
      switch (op[0]) {
        case 'obs': this.addObstacle(op[1], op[2], op[3], op[4]); break;
        case 'line': this.coinLine(op[1], op[2], op[3], op[4], op[5], op[6]); break;
        case 'arc': this.coinArc(op[1], op[2]); break;
        case 'totem': this.addTotem(op[1], op[2], op[3]); break;
        case 'box': this.addBox(op[1], op[2], op[3]); break;
      }
    }
  }

  coinLine(lane, from, to, step = 2, y = 0, rampUp = false) {
    for (let z = from; z <= to; z += step) {
      let yy = y;
      if (rampUp) yy = ((z - from) / Math.max(1, to - from)) * KINDS.ramp.ramp;
      this.coins.push({ x: LANES[lane], y: yy + 0.9, wz: z, taken: false });
    }
  }

  coinArc(lane, center) {
    const v = JUMP_V;
    const t = (2 * v) / GRAVITY;
    const span = this.speed * t;
    for (let i = 0; i <= 6; i++) {
      const f = i / 6;
      const tt = f * t;
      const h = v * tt - 0.5 * GRAVITY * tt * tt;
      this.coins.push({ x: LANES[lane], y: h + 0.9, wz: center - span / 2 + f * span, taken: false });
    }
  }

  addTotem(id, lane, wz) {
    id ??= ALLY_IDS[Math.floor(rngAt(this.day, 4, wz)() * ALLY_IDS.length)];
    const a = ALLIES[id];
    const m = makeTotem(a.emoji, a.ring);
    m.position.x = LANES[lane];
    this.scene.add(m);
    this.totems.push({ id, lane, wz, mesh: m });
    this.nextTotemAt = wz + 420 + rngAt(this.day, 3, wz)() * 280;
  }

  addBox(lane, wz, y = 0) {
    // some of the open-ground slots carry the next letter of the day's word instead
    const { word } = this.huntWord();
    if (y === 0 && wz > this.nextLetterAt && this.huntReady() && save.hunt.got < word.length && !this.letterOut) {
      const char = word[save.hunt.got];
      const m = makeLetterToken(char);
      m.position.set(LANES[lane], 0, 0);
      this.scene.add(m);
      this.boxes.push({ lane, wz, y, mesh: m, letter: char });
      this.letterOut = true;
      this.nextLetterAt = wz + 200 + Math.random() * 180;
      return;
    }
    if (wz <= this.nextBoxAt) return; // the slot was asked for a letter that can't sit here
    // two slots in five carry a powerup gem instead of a box
    if (Math.random() < 0.4) {
      const id = BOOST_IDS[Math.floor(Math.random() * BOOST_IDS.length)];
      const g = makeBoostGem(BOOSTS[id].emoji, BOOSTS[id].color);
      g.position.set(LANES[lane], y, 0);
      this.scene.add(g);
      this.boxes.push({ lane, wz, y, mesh: g, boost: id });
      this.nextBoxAt = wz + (220 + rngAt(this.day, 6, wz)() * 180) * this.boxGap();
      return;
    }
    const m = makePrizeBox();
    m.position.set(LANES[lane], y, 0);
    this.scene.add(m);
    this.boxes.push({ lane, wz, y, mesh: m });
    // roughly every 250-450 m, a little more often the further you get
    this.nextBoxAt = wz + (250 + rngAt(this.day, 6, wz)() * 200 - Math.min(80, this.D / 100)) * this.boxGap();
  }

  /** The day's first run past EARNED_HEARTS.dailyM metres wins a heart (while there's room). */
  dailyHeart() {
    if (save.heartDay === this.today || !earnedRoom()) return;
    save.heartDay = this.today;
    earnHeart();
    audio.powerup();
    this.haptic(30);
    this.emit('heart', { from: 'daily' });
    this.emit('prize', { emoji: '❤️', title: t('{m} m — a heart!', { m: EARNED_HEARTS.dailyM.toLocaleString() }), sub: t('Your heart for today: it revives you after a crash'), big: true });
  }

  /** Spacing between prize slots: Nakato's twin luck finds them a third more often. */
  boxGap() {
    // a friend's challenge keeps their exact route, so the luck stays home
    return this.perk === 'box' && this.linkedRoute == null ? 0.75 : 1;
  }

  /** Opens a Zawadi box: seeds, a shield charm, a surprise ally, double seeds, bonus points or a heart. */
  openBox(b) {
    this.stats.boxes++;
    const m = multiplier();
    const roll = Math.random() * PRIZE_WEIGHT;
    let acc = 0;
    let prize = PRIZES.find((p) => (acc += p.w) >= roll) ?? PRIZES[0];
    if (prize.id === 'heart' && !earnedRoom()) prize = PRIZES[1];
    let out;
    switch (prize.id) {
      case 'heart':
        earnHeart();
        this.emit('heart', { from: 'box' });
        out = { emoji: '❤️', title: t('A heart!'), sub: t('It revives you after a crash'), big: true };
        break;
      case 'seeds':
        this.seeds += prize.n;
        this.stats.seeds = this.seeds;
        this.emit('seed', this.seeds);
        out = prize.n >= 1000
          ? { emoji: '💰', title: t('JACKPOT!'), sub: t('+{n} seeds', { n: prize.n.toLocaleString() }), big: true }
          : { emoji: '🌾', title: t('+{n} seeds', { n: prize.n }), sub: 'Zawadi!' };
        break;
      case 'charm':
        save.charms = (save.charms ?? 0) + 1;
        persist();
        this.emit('shield', { on: this.shield > 0 });
        out = { emoji: '🛡️', title: t('Ngao charm!'), sub: t('One more shield for the road') };
        break;
      case 'ally': {
        const id = ALLY_IDS[Math.floor(Math.random() * ALLY_IDS.length)];
        out = { emoji: ALLIES[id].emoji, title: t('{name} joins you!', { name: ALLIES[id].name }), sub: ALLIES[id].power };
        this.activate(id);
        break;
      }
      case 'boost': {
        const id = BOOST_IDS[Math.floor(Math.random() * BOOST_IDS.length)];
        this.collectBoost(id, b);
        return;
      }
      case 'double':
        this.seedBoost = 15;
        out = { emoji: '✨', title: t('Double seeds!'), sub: t('Every seed counts twice for 15s') };
        break;
      default:
        this.score += prize.n * m;
        out = { emoji: '⭐', title: t('+{n} points', { n: (prize.n * m).toLocaleString() }), sub: 'Zawadi!' };
    }
    audio.powerup();
    audio.chime();
    this.haptic(30);
    const z = this.D - b.wz;
    this.fx.sparkle(LANES[b.lane], b.y + 1.2, z, 0xffd34d, 18);
    this.fx.debris(LANES[b.lane], b.y + 1.1, z, [0xc0392b, 0xf4d35e, 0x1b998b], 14);
    this.emit('prize', out);
  }

  /** Picks up a powerup: a timed boost, or the Kimbunga whirlwind that clears the trail. */
  collectBoost(id, b) {
    const def = BOOSTS[id];
    this.stats.boosts++;
    audio.powerup();
    this.haptic(30);
    const z = this.D - b.wz;
    this.fx.sparkle(LANES[b.lane], b.y + 1.2, z, new THREE.Color(def.color).getHex(), 22);
    if (id === 'wind') this.kimbunga();
    else {
      this.boostLengths[id] = this.boosts[id] = this.boostDur(id);
      if (id === 'magnet') this.magnetDuration = this.boosts[id];
      this.emit('boost', { id, on: true });
    }
    this.emit('prize', { emoji: def.emoji, title: def.name, sub: def.line });
    // the first time a player finds each one, say what it does
    save.boostsSeen ??= [];
    if (!save.boostsSeen.includes(id)) {
      save.boostsSeen.push(id);
      persist();
      this.emit('boostIntro', { id });
    }
  }

  /** How long a powerup gem lasts: Ilunga's sapeur style stretches it by 30%. */
  boostDur(id) {
    return BOOSTS[id].dur * (this.perk === 'boosts' ? 1.3 : 1);
  }

  /** Kimbunga: a whirlwind runs ahead and flings everything in the next stretch aside. */
  kimbunga() {
    let n = 0;
    for (const o of this.obstacles) {
      const dz = o.wz - this.D;
      if (o.flying || o.dead || dz < -1 || dz > 75 || o.kind === 'ramp' || o.kind === 'water' || o.kind === 'span') continue;
      this.smash(o);
      n++;
    }
    audio.whoosh();
    this.shake = Math.max(this.shake, 0.6);
    for (let i = 0; i < 40; i++) {
      this.fx.emit(rand(-5, 5), rand(0.3, 3.5), rand(-60, -4), { vx: rand(-6, 6), vy: rand(2, 6), vz: rand(10, 30), life: rand(0.5, 1.1), size: rand(0.2, 0.5), color: this.world.dustColor(), grow: 1.4 });
    }
    return n;
  }

  endBoosts() {
    for (const k of Object.keys(this.boosts ?? {})) this.emit('boost', { id: k, on: false });
    this.boosts = {};
    this.boostLengths = {};
    if (this.kingaMesh) this.kingaMesh.visible = false;
  }

  /** False while the hunt rests after a finished word (its letters stop turning up). */
  huntReady() {
    return (save.hunt.nextAt ?? 0) <= Date.now();
  }

  /** The word being hunted: today's chain, after the words already spelled. */
  huntWord() {
    return huntWord(HUNT_WORDS, save.hunt.day || this.today, save.hunt.done);
  }

  collectLetter(b) {
    this.letterOut = false;
    const { word, line } = this.huntWord();
    save.hunt.got++;
    persist();
    const z = this.D - b.wz;
    this.fx.sparkle(LANES[b.lane], 1.3, z, 0xffe58a, 16);
    audio.chime();
    this.haptic(20);
    const done = save.hunt.got >= word.length;
    this.emit('letter', { got: save.hunt.got, word, done });
    if (!done) {
      this.emit('shout', { text: b.letter, sub: t('{w}… word hunt', { w: word.slice(0, save.hunt.got) }) });
      return;
    }
    const prize = word.length * HUNT_PER_LETTER;
    this.seeds += prize;
    this.stats.seeds = this.seeds;
    this.stats.words++;
    save.charms = (save.charms ?? 0) + 1;
    // on to the next word in today's chain, after a rest
    save.hunt.done++;
    save.hunt.got = 0;
    save.hunt.nextAt = Date.now() + HUNT_COOLDOWN;
    this.huntHidden = true;
    persist();
    this.emit('seed', this.seeds);
    this.emit('shield', { on: this.shield > 0 });
    audio.powerup();
    this.emit('prize', { emoji: '🏆', title: `${word}!`, sub: t('{line} · +{n} seeds & a shield', { line, n: prize }), big: true });
    this.emit('hunt', { word: null, got: 0, delay: 3000 });
  }

  /* ------------------------------------------------------------- pickups */
  updatePickups(dt) {
    const p = this.p;
    const magnet = !!this.powers.hondo || !!this.boosts.magnet;
    const py = p.y + (p.slide > 0 ? 0.5 : 0.9);

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      const dz = c.wz - this.D;
      if (dz < -6) {
        this.coins.splice(i, 1);
        continue;
      }
      if (magnet && dz < 22 && dz > -2) c.mag = true;
      // Baraka's nose: seeds just ahead in the next lane drift over too
      else if (this.perk === 'magnet' && dz < 9 && dz > -2 && Math.abs(c.x - p.x) < 2.8) c.mag = true;
      if (c.mag) {
        const k = 1 - Math.exp(-12 * dt);
        c.x += (p.x - c.x) * k;
        c.y += (py - c.y) * k;
        c.wz += (this.D - c.wz) * k;
      }
      if (Math.abs(c.wz - this.D) < 0.9 && Math.abs(c.x - p.x) < 1.0 && Math.abs(c.y - py) < 1.25) {
        this.coins.splice(i, 1);
        this.collectSeed(c);
      }
    }

    for (let i = this.totems.length - 1; i >= 0; i--) {
      const t = this.totems[i];
      t.mesh.position.z = this.D - t.wz;
      const dz = t.wz - this.D;
      if (dz < -8) {
        this.scene.remove(t.mesh);
        this.totems.splice(i, 1);
        continue;
      }
      if (Math.abs(dz) < 1.2 && Math.abs(LANES[t.lane] - p.x) < 1.1 && p.y < 3.2) {
        this.scene.remove(t.mesh);
        this.totems.splice(i, 1);
        this.activate(t.id);
      }
    }

    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const b = this.boxes[i];
      b.mesh.position.z = this.D - b.wz;
      b.mesh.userData.spin(this.time);
      const dz = b.wz - this.D;
      if (dz < -8) {
        this.scene.remove(b.mesh);
        this.boxes.splice(i, 1);
        if (b.letter) this.letterOut = false;
        continue;
      }
      // Hondo's magnet pulls boxes in too
      const reach = magnet && !b.treasure ? 2.6 : 1.15;
      if (Math.abs(dz) < 1.3 && Math.abs(LANES[b.lane] - p.x) < reach && Math.abs(p.y + 0.8 - (b.y + 1.05)) < 1.6) {
        this.scene.remove(b.mesh);
        this.boxes.splice(i, 1);
        if (b.treasure) {
          this.seeds += b.treasure;
          this.stats.seeds = this.seeds;
          this.emit('seed', this.seeds);
          this.emit('prize', { emoji: '💎', title: t('+{n} seeds', { n: b.treasure }),
            sub: b.treasure > 35 ? t('Rare treasure!') : t('Hidden treasure!'), big: b.treasure > 35 });
          audio.powerup();
          this.haptic(30);
        } else if (b.letter) this.collectLetter(b);
        else if (b.boost) this.collectBoost(b.boost, b);
        else this.openBox(b);
      }
    }
  }

  collectSeed(c) {
    const gain = (this.seedBoost > 0 ? 2 : 1) * (this.boosts.gold ? 3 : 1);
    this.seeds += gain;
    if (this.perk === 'seeds') {
      // Amani's night harvest: a quarter more, banked as it adds up to whole seeds
      this.seedFrac += gain * 0.25;
      const extra = Math.floor(this.seedFrac);
      this.seeds += extra;
      this.seedFrac -= extra;
    }
    this.stats.seeds = this.seeds;
    advanceSkill(this, true);
    this.combo++;
    this.comboT = comboWindow(this.perk);
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
    this.score += 5 * multiplier() * (this.powers.simba ? 2 : 1) * (this.boosts.score ? 2 : 1);
    const bonus = comboBonus(this.combo) * multiplier();
    if (bonus) {
      this.score += bonus;
      pullSeeds(this, 1.5);
      this.emit('shout', { text: t('Combo ×{n}!', { n: this.combo }), sub: `+${bonus.toLocaleString()} · 🧲 Sumaku` });
      audio.chime();
    }
    this.emit('combo', this.combo);
    audio.coin(this.combo);
    this.fx.sparkle(c.x, c.y, this.D - c.wz, 0xffd34d, 4);
    this.emit('seed', this.seeds);
  }

  updateCoinsMesh() {
    const d = this.dummy;
    let n = 0;
    const spin = this.time * 4;
    for (const c of this.coins) {
      const z = this.D - c.wz;
      if (z < -175 || z > 10 || n >= 400) continue;
      d.position.set(c.x, c.y + Math.sin(this.time * 4 + c.wz) * 0.08, z);
      d.rotation.set(0, spin + c.wz * 0.3, 0);
      d.updateMatrix();
      this.coinMesh.setMatrixAt(n++, d.matrix);
    }
    this.coinMesh.count = n;
    this.coinMesh.instanceMatrix.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- allies */
  duration(id) {
    const a = ALLIES[id];
    return (a.base + a.perLevel * (save.upgrades[id] ?? 0)) * (this.perk === 'allies' ? 1.25 : 1);
  }

  activate(id) {
    const pw = this.powers;
    // mounts are exclusive
    if (id === 'tembo' && pw.tai) this.endPower('tai');
    if (id === 'tai' && pw.tembo) this.endPower('tembo');
    pw[id] = this.duration(id);
    this.stats.allies++;
    audio.powerup();
    this.haptic(30);
    if (id === 'simba') {
      audio.roar();
      this.shake = 0.7;
    }
    if (id === 'tembo') audio.trumpet();
    if (id === 'tai') {
      audio.whoosh();
      this.skyTrail();
    }
    const m = this.allyModels[id];
    m.root.visible = true;
    if (id === 'twiga' || id === 'duma' || id === 'simba') m.root.position.z = 6;
    this.fx.sparkle(this.p.x, 1.4, 0, 0xffffff, 18);
    this.emit('power', { id, on: true, dur: pw[id], line: pick(ALLIES[id].lines) });
  }

  endPower(id) {
    delete this.powers[id];
    this.allyModels[id].root.visible = false;
    if (id === 'tai' || id === 'tembo') {
      this.p.invuln = Math.max(this.p.invuln, 1.2);
      if (id === 'tai') {
        this.p.grounded = false;
        this.p.vy = 0;
      }
      if (id === 'tembo') this.fx.debris(this.p.x, 0.5, 0, [0x8e8a87, 0xc0392b, 0xf4d35e], 10);
    }
    this.emit('power', { id, on: false });
  }

  skyTrail() {
    // a river of seeds across the sky
    const from = this.D + 20;
    const len = this.speed * 1.25 * this.duration('tai');
    let l = 1;
    for (let z = from; z < from + len - 20; z += 2.2) {
      if (Math.random() < 0.06) l = Math.max(0, Math.min(2, l + pick([-1, 1])));
      this.coins.push({ x: LANES[l], y: 8.4, wz: z, taken: false });
    }
  }

  updateSkillSparks(dt, x, y) {
    this.skillBurst = Math.max(0, this.skillBurst - dt);
    const burst = this.skillBurst / 1.2;
    const style = signatures[this.runnerId];
    const sparks = this.sparks;
    sparks.visible = !this.live && (burst > 0 || this.charge >= this.chargeLimit);
    if (!sparks.visible) return;
    const count = this.look.quality === 'high' ? 16 : 8;
    sparks.count = burst ? count * 2 : count;
    const pose = this.sparkPose;
    for (let i = 0; i < sparks.count; i++) {
      // A smaller delayed glint follows each point of the runner's signature.
      const echo = i >= count;
      const u = (i % count) / count;
      placeSpark(pose, style.shape, u, this.time - (echo ? 0.08 : 0), burst);
      if (echo) {
        pose.position.z += 0.26;
        pose.position.y += 0.09;
        pose.scale.multiplyScalar(0.58 * burst);
      }
      sparks.setColorAt(i, this.sparkTint.setHex(echo ? 0xffefbc : burst ? style.color : 0xffdb65));
      pose.position.x += x;
      pose.position.y += y;
      pose.updateMatrix();
      sparks.setMatrixAt(i, pose.matrix);
    }
    sparks.instanceColor.needsUpdate = true;
    sparks.instanceMatrix.needsUpdate = true;
  }

  updateRunnerVisual(dt) {
    const p = this.p;
    const pw = this.powers;
    const r = this.runner;
    let pose = 'run';
    let yOff = 0;
    if (pw.tai) pose = 'fly';
    else if (pw.tembo) {
      pose = 'ride';
      yOff = 1.95;
    } else if (p.slide > 0 && p.grounded) pose = 'slide';
    else if (!p.grounded) pose = 'jump';
    r.update(dt, this.speed, pose);
    r.root.position.set(p.x, p.y + yOff, 0);
    this.updateSkillSparks(dt, p.x, p.y + yOff);
    const lean = pose === 'run' && (this.rush || this.skillBurst) ? -0.16 : 0;
    r.root.rotation.x = damp(r.root.rotation.x, lean, 10, dt);
    if (this.state === 'running') this.recorder.sample(this.runTime, this.D, p.x, p.y + yOff, pose);
    // lean into lane changes
    const turn = THREE.MathUtils.clamp((LANES[p.lane] - p.x) / LANE_W, -1, 1);
    r.root.rotation.z = damp(r.root.rotation.z, -turn * 0.32, 18, dt);
    r.root.rotation.y = damp(r.root.rotation.y, -turn * 0.24, 16, dt);
    const blink = !this.rush && p.invuln > 0 && !pw.tai && !pw.tembo && Math.floor(this.time * 14) % 2 === 0;
    r.root.visible = !blink;
    this.placeRunnerShadow(r, pose);
  }

  /**
   * The runner's shadow stays on the ground under them: it shrinks, softens and slides away
   * from the sun as they jump, stretches out behind them in a slide, and grows into Tembo's
   * shadow on a ride. When Tai carries them it's a faint smudge far below.
   */
  placeRunnerShadow(r, pose, ground = this.p.ground || 0) {
    const s = r.shadow;
    if (!s.userData.own) {
      s.material = s.material.clone(); // its own opacity and a darker blob, apart from the others
      s.material.map = runnerShadowTexture();
      s.userData.own = true;
    }
    const h = Math.max(0, r.root.position.y - ground - (pose === 'ride' ? 1.95 : 0)) + (pose === 'fly' ? 6 : 0);
    const lift = Math.min(h, 6);
    const shrink = 1 / (1 + lift * 0.28);
    const slide = pose === 'slide';
    const ride = pose === 'ride';
    const w = (ride ? 2.4 : slide ? 1.1 : 0.9) * shrink;
    const d = (ride ? 3.6 : slide ? 2.0 : 0.9) * shrink;
    s.scale.set(w, d, 1);
    // cast away from the sun, further the higher they are
    const sun = this.world.sunDir; // towards the sun
    const k = Math.min(0.6, 0.25 / Math.max(0.2, sun.y)); // low sun, longer reach (kept modest)
    const ox = Math.max(-1.2, Math.min(1.2, -sun.x * lift * k));
    const oz = Math.max(-1.6, Math.min(1.6, -sun.z * lift * k));
    // Cancel the parent's lean so the plane never tips through the trail.
    const inv = this.shadowInverse.copy(r.root.quaternion).invert();
    s.quaternion.copy(inv);
    s.rotateX(-Math.PI / 2);
    s.position.set(ox, 0.046 + ground - r.root.position.y, (slide ? 0.55 : 0) + oz).applyQuaternion(inv);
    this.footShadows.update(r, ground, pose);
    const base = (this.look?.quality === 'high' ? 0.48 : 0.82) * (1 - 0.28 * (this.world.lastRain ?? 0));
    s.material.opacity = base * (pose === 'fly' ? 0.25 : 1 - Math.min(0.7, lift * 0.15));
    s.visible = true;
  }

  updateAllies(dt) {
    const p = this.p;
    const pw = this.powers;
    const M = this.allyModels;
    if (pw.tembo) {
      const e = M.tembo;
      e.root.position.set(p.x, p.y, -0.2);
      e.root.rotation.z = (LANES[p.lane] - p.x) * -0.08;
      e.update(dt, this.speed / 18);
    }
    if (pw.tai) {
      const e = M.tai;
      e.root.position.set(p.x, p.y + 2.55, -0.1);
      e.root.rotation.z = (LANES[p.lane] - p.x) * -0.15;
      e.update(dt);
    }
    if (pw.duma) {
      const e = M.duma;
      const side = p.lane === 2 ? -1 : 1;
      e.root.position.x = damp(e.root.position.x, p.x + side * 1.25, 6, dt);
      e.root.position.y = p.y > 2 ? p.y : 0;
      e.root.position.z = damp(e.root.position.z, -1.2, 3, dt);
      e.update(dt, this.speed / 14);
      if (Math.random() < dt * 30) this.fx.emit(rand(-6, 6), rand(0.5, 4), rand(-30, -5), { vx: 0, vy: 0, vz: 60, life: 0.4, size: 0.05, color: 0xfff3c0, grow: 0 });
    }
    if (pw.twiga) {
      const e = M.twiga;
      const side = p.x > 0 ? -1 : 1;
      e.root.position.x = damp(e.root.position.x, side * 5.6, 4, dt);
      e.root.position.z = damp(e.root.position.z, -3, 3, dt);
      e.update(dt, this.speed / 14);
    }
    if (pw.hondo) {
      const e = M.hondo;
      const a = this.time * 3;
      e.root.position.set(p.x + Math.cos(a) * 1.4, p.y + 2.6 + Math.sin(a * 2) * 0.2, Math.sin(a) * 1.4 - 0.5);
      e.root.rotation.y = -a;
      e.update(dt);
    }
    if (pw.simba) {
      const e = M.simba;
      const side = p.lane === 0 ? 1 : -1;
      const dumaSide = pw.duma ? (p.lane === 2 ? -1 : 1) : 0;
      const s = dumaSide === side ? -side : side;
      e.root.position.x = damp(e.root.position.x, p.x + s * 1.3, 6, dt);
      e.root.position.y = p.y > 2 ? p.y : 0;
      e.root.position.z = damp(e.root.position.z, 0.8, 3, dt);
      e.update(dt, this.speed / 14);
    }
  }

  updateChasers(dt) {
    const p = this.p;
    const dying = this.state === 'dying';
    if (this.chaseT <= 0) this.introChase = false;
    // the opening chase fans the pack out wide and a little back, clear of the camera's view of
    // the runner; after a stumble they close right in behind, which is meant to feel like a threat
    const intro = (this.introChase || (this.packShot && !this.rush)) && !dying;
    const target = dying ? 1.3 : intro ? 2.6 : this.chaseT > 0 ? 1.15 : 18;
    this.chaseDist = damp(this.chaseDist, target, dying ? 2.5 : this.chaseT > 0 ? 2.5 : 0.8, dt);
    // Fisi tracks the target lane as the pack closes on the river bank.
    const pursuit = this.packShot && this.trail?.river && !this.rush && !dying;
    const lead = pursuit ? (LANES[p.lane] - p.x) * 0.4 : 0;
    const side = p.x > 0.5 ? -1 : 1; // the open side of the trail
    const fan = [side * 2.0, -side * 1.85, side * 1.3];
    this.chasers.forEach((c, i) => {
      const lagX = dying
        ? p.x + c.offset * 0.9
        : intro
          ? p.x + fan[i] + (i === 0 ? lead : 0)
          : p.x + c.offset * (this.chaseT > 0 ? 0.55 : 1);
      c.root.position.x = damp(c.root.position.x, lagX, 4 - c.lag * 1.5, dt);
      c.root.position.z = this.chaseDist + c.lag + (intro && i === 2 ? 1.6 : 0);
      c.root.position.y = Math.max(0, p.y > 2.2 && !dying ? 0 : 0);
      c.root.visible = c.root.position.z < 16;
      if (c.root.visible) c.update(dt, dying && this.deathT > 0.8 ? 0.15 : this.speed / 16, dying && this.deathT > 1 ? 'idle' : 'run');
    });
    if (this.stumbleT > 0) this.stumbleT -= dt;
  }

  /* --------------------------------------------------------------- story */
  checkStory() {
    const { index, lap } = regionIndexAt(this.J);
    if (index !== this.region || lap !== this.lap) {
      const first = this.region === -1;
      if (lap > this.lap) {
        this.emit('lap', { lap });
        this.score += 5000 * multiplier();
      }
      this.region = index;
      this.lap = lap;
      if (!first) this.stats.regions++;
      const r = REGIONS[index];
      const isNew = index > (save.regionMax ?? 0);
      if (isNew) {
        save.regionMax = index;
        persist();
      }
      this.chapter = index;
      this.emit('chapter', { index, ...r, lap, unlocked: isNew });
      audio.setRegion(r.music);
      if (!first) audio.chime();
    }
    if (!this.live && this.tutorialIdx < TUTORIAL.length && !save.tutorialDone) {
      const t = TUTORIAL[this.tutorialIdx];
      if (this.D >= t.at) {
        this.tutorialIdx++;
        this.emit('tutorial', t);
        if (this.tutorialIdx >= TUTORIAL.length) {
          save.tutorialDone = true;
          persist();
        }
      }
    }
  }

  /* --------------------------------------------------------------- camera */
  updateCamera(dt) {
    const p = this.p;
    const cam = this.camera;
    const tp = new THREE.Vector3();
    const tl = new THREE.Vector3();
    let k = 6;
    if (this.camMode === 'menu') {
      const s = Math.sin(this.time * 0.15);
      tp.set(0.58 + s * 0.18, 1.48, 4.05);
      // on a tall phone the menu cards fill the lower half: tilt down so the runner stands above them
      tl.set(-1.2, cam.aspect < 0.8 ? -1.75 : 1.75, -8);
      k = 2;
    } else if (this.camMode === 'select') {
      const distance = (this.previewDistance ?? 3) * (this.previewClose ? 0.38 : this.previewTime > 0 ? 1.12 : 1);
      const target = this.previewClose ? (this.runner.height ?? 1.67) - 0.24 : 0.98;
      tp.set(0, target, -distance);
      tl.set(0, target, 0);
      k = 4;
    } else {
      const fly = this.powers.tai ? Math.min(1, p.y / 7.5) : 0;
      const ride = this.powers.tembo ? 0.8 : 0;
      // Settings → Player size: a closer camera makes the runner bigger; it also follows
      // them across the lanes more so the side lanes stay on screen
      const view = viewScale();
      const near = 1 / view;
      const follow = THREE.MathUtils.clamp(0.72 + (view - 1) * 0.6, 0.6, 0.95);
      tp.set(p.x * follow, lerp(1.3 + 3.0 * near + p.y * 0.55, p.y + 3.4, fly) + ride, 7.4 * near + fly * 0.4);
      tl.set(p.x * 0.85, lerp(1.25 + p.y * 0.6, p.y - 1.2, fly), -9);
      if (this.state === 'running' || this.state === 'paused') frameRun(tp, tl, p, this.runTime, LANES[p.lane], this.motionPreference.matches);
      if (this.state === 'running' && this.packShot && !this.rush) {
        // Widen the chase without swinging the controls around.
        tp.z += 0.65;
        tp.y += 0.32;
      }
      k = 8;
      if (this.state === 'dying' || this.state === 'over') {
        // swing round in front of the runner to show the pack closing in
        tp.set(p.x * 0.5 + 1.6, 5.2 + p.y, -4.8);
        tl.set(p.x, 0.5 + p.y, 1.6);
        k = 2.4;
      }
    }
    if (this.camSnap) {
      this.camSnap = false;
      this.camPos.copy(tp);
      this.camLook.copy(tl);
    }
    this.camPos.x = damp(this.camPos.x, tp.x, k * 1.2, dt);
    this.camPos.y = damp(this.camPos.y, tp.y, k * 0.6, dt);
    this.camPos.z = damp(this.camPos.z, tp.z, k * 0.6, dt);
    this.camLook.lerp(tl, 1 - Math.exp(-k * dt));
    cam.position.copy(this.camPos);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      const s = this.motionPreference.matches ? 0 : this.shake * this.shake * 0.4;
      cam.position.x += rand(-s, s);
      cam.position.y += rand(-s, s);
    }
    cam.lookAt(this.camLook);
    const fovTarget = this.baseFov + (this.camMode === 'run' && this.state === 'running' ? Math.min(8, (this.speed - 15) * 0.3) + (this.powers.duma || this.rush ? 8 : this.packShot ? 4 : 0) : 0);
    if (Math.abs(cam.fov - fovTarget) > 0.05) {
      cam.fov = damp(cam.fov, fovTarget, 3, dt);
      cam.updateProjectionMatrix();
    }
  }
}

