import { Atmosphere } from './atmosphere.js';
import * as T from './assets/three.js';
import { DECK, pose, LEVELS, clamp } from './levels.js';
import { gradient, room, raft, V } from './geometry.js';
import { doorOpen, DOOR } from './exit.js';
import { horizon, waterGeometry, mist } from './scenery.js';
import { confine } from './channel.js';
import { sedan, drawProcession } from './wedding.js';
import { hunter } from './hunter.js';
import { avatar, companion } from './characters.js';
import { surfaces, waterNormals } from './materials.js';

function release(object, keep) {
  const assets = new Set();
  object.traverse((m) => {
    if (m.material) assets.add(m.material);
    if (m.geometry) assets.add(m.geometry);
    if (m.material?.map) assets.add(m.material.map);
    if (m.isInstancedMesh) m.dispose();
  });
  for (const a of assets) if (!keep.has(a)) a.dispose();
}
export class PoolView {
  constructor(el, { mobile = false } = {}) {
    this.el = el;
    this.mobile = !!mobile;
    this.render = new T.WebGLRenderer({
      canvas: el,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.camera = new T.PerspectiveCamera(71, 1, 0.042, 132);
    this.camera.rotation.order = 'YXZ';
    this.mirror = this.camera.clone();
    this.target = null;
    this.loader = new T.TextureLoader();
    this.atlas = this.loader.load('./assets/matter.jpg');
    this.atlas.anisotropy = Math.min(4, this.render.capabilities.getMaxAnisotropy());
    this.faces = null;
    this.realm = null;
    this.night = null;
    this.wedding = null;
    this.noise = waterNormals();
    this.glow = gradient('halo');
    this.shade = gradient('shade');
    this.shared = new Set([this.atlas, this.noise, this.glow, this.shade]);
    this.pose = new T.Object3D();
    this._v1 = new T.Vector3();
    this._v2 = new T.Vector3();
    this.players = new Map();
    this.clock = 0;
    this.quality = localStorage.poolQuality || 'auto';
    this.step = 0;
    this.frame = 0;
    this.strain = 0;
    this.splashAt = -100;
    this.strikeAt = -100;
    this.lastLand = -100;
    // Start mobile devices directly in fast mode under auto quality to avoid a long initial stutter.
    this.low = this.mobile;
    this.resize();
    this.onresize = () => this.resize();
    window.addEventListener('resize', this.onresize);
  }
  ensureTexture(prop, path, anisotropy = false) {
    if (!this[prop]) {
      const tex = this.loader.load(path);
      if (anisotropy) tex.anisotropy = this.atlas.anisotropy;
      this[prop] = tex;
      this.shared.add(tex);
    }
    return this[prop];
  }
  ensureTarget() {
    if (!this.target) this.target = new T.WebGLRenderTarget(256, 144);
    const aspect = this.width && this.height ? this.width / this.height : 16 / 9;
    const w = this.fast ? 288 : 640;
    const h = Math.max(1, Math.round(w / aspect));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    return this.target;
  }
  resize() {
    this.fast = this.quality === 'low' || (this.quality === 'auto' && (this.low || this.mobile));
    const budget = this.fast
      ? this.mobile
        ? 720000
        : 640000
      : this.quality === 'high'
        ? 3250000
        : 1580000;
    const rotated = document.body.classList.contains('sideways');
    this.width = rotated ? innerHeight : innerWidth;
    this.height = rotated ? innerWidth : innerHeight;
    const ratio = Math.min(devicePixelRatio, Math.sqrt(budget / (this.width * this.height)));
    this.render.setPixelRatio(ratio);
    this.render.setSize(this.width, this.height, false);
    const aspect = this.width / this.height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 82 : 70;
    this.camera.updateProjectionMatrix();
    if (!this.fast || this.target) this.ensureTarget();
  }
  build(n) {
    if (this.scene) release(this.scene, this.shared);
    this.players.clear();
    this.critters = new Map();
    const root = (this.scene = new T.Scene());
    const l = (this.level = LEVELS[n - 1]);
    root.background = new T.Color(l.fog);
    root.fog = new T.Fog(root.background, 0.18 * l.range, l.range);
    const bamboo = l.hunterKind === 'bride';
    const needsRealm = !l.original || l.id === 'glass' || !!l.channel;
    const needsFaces = !l.original && !bamboo;
    const realmTex = needsRealm ? this.ensureTexture('realm', './assets/realm.jpg') : this.atlas;
    const facesTex = needsFaces ? this.ensureTexture('faces', './assets/faces.jpg') : this.atlas;
    const weddingTex = bamboo ? this.ensureTexture('wedding', './assets/wedding.jpg', true) : null;
    const reflectionTex = !this.fast ? this.ensureTarget().texture : this.atlas;
    const { solid, water, uniforms } = surfaces(
      l,
      this.atlas,
      this.noise,
      reflectionTex,
      realmTex,
      facesTex,
      weddingTex,
    );
    this.uniforms = uniforms;
    this.solid = solid;
    if (l.sky != null) horizon(root, l, this.ensureTexture('night', './assets/night.jpg'));
    const { dust, doors, signals } = room(root, l, solid, this.glow);
    this.signals = signals;
    if (l.sky != null) this.air = mist(root, l, this.noise);
    else this.air = null;
    this.dust = dust;
    this.doors = doors;
    this.open = 0;
    this.water = new T.Mesh(waterGeometry(l), water);
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.z = -l.end / 2;
    root.add(this.water);
    this.rafts = l.boards.map((b) => {
      const mesh = new T.Mesh(raft(b, l), solid);
      root.add(mesh);
      return mesh;
    });
    this.ao = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: 0x000202,
        transparent: true,
        map: this.shade,
        opacity: 0.91,
        depthWrite: false,
      }),
      this.rafts.length,
    );
    this.ao.frustumCulled = false;
    root.add(this.ao);
    this.beast = hunter(solid, l.hunterKind);
    root.add(this.beast);
    this.chair = bamboo ? sedan(solid) : null;
    if (this.chair) root.add(this.chair);
    this.facing = undefined;
    this.depth = 0;
    this.strikeAt = -100;
    this.drop = new T.BufferGeometry();
    this.drop.setAttribute('position', new T.BufferAttribute(new Float32Array(105 * 3), 3));
    this.droplets = new T.Points(
      this.drop,
      new T.PointsMaterial({
        color: 0xcdffff,
        size: 0.093,
        map: this.glow,
        transparent: true,
        opacity: 0.91,
        depthWrite: false,
      }),
    );
    this.droplets.frustumCulled = false;
    root.add(this.droplets);
  }
  hit(type) {
    if (type === 'splash' || type === 'wash') {
      this.splashAt = this.clock;
      this.splashPos =
        this.third && this.lastMe
          ? V(this.lastMe.x, 0, -this.lastMe.z)
          : this.camera.position.clone();
    }
    if (type === 'caught') this.strikeAt = this.clock;
    if (type === 'land') this.lastLand = this.clock;
  }
  marker(width) {
    const shadow = new T.Mesh(
      new T.PlaneGeometry(width, width * 0.7).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        transparent: true,
        map: this.shade,
        opacity: 0.83,
        color: 0x090607,
        depthWrite: false,
      }),
    );
    this.scene.add(shadow);
    return shadow;
  }
  people(frame, me, dt, t, yaw) {
    const present = new Set(),
      lerp = 1 - Math.exp(-dt * 21);
    for (const entry of frame.roster) {
      const own = entry.id === me.id;
      if (entry.n !== me.n || (own && !this.third)) continue;
      const q = own ? me : entry;
      present.add(q.id);
      let model = this.players.get(q.id);
      const key = q.avatar + '-' + q.color;
      if (model && model.look !== key) {
        this.removePlayer(model);
        model = null;
      }
      const at = V(
        q.x,
        q.y + (q.avatar === 'diver' ? (q.down ? 1.36 : 0) : q.down ? 0.32 : q.wet ? 0.29 : 0),
        -q.z,
      );
      if (!model) {
        model = avatar(this.solid, q);
        model.look = key;
        model.shadow = this.marker(q.avatar === 'peach' ? 1.32 : 0.97);
        this.players.set(q.id, model);
        this.scene.add(model);
        model.position.copy(at);
      }
      model.visible = own || Math.hypot(me.x - q.x, me.z - q.z) < this.level.range;
      model.position.lerp(at, own ? 1 : lerp);
      model.shadow.visible = model.visible && q.floor !== null && !q.exit && !q.done;
      model.shadow.position.set(model.position.x, DECK + 0.016, model.position.z);
      if (!model.visible) continue;
      model.rotation.order = 'YXZ';
      model.rotation.y = Math.PI - (own ? yaw : q.yaw);
      model.animate(t, q);
    }
    for (const [id, obj] of this.players)
      if (!present.has(id)) {
        this.removePlayer(obj);
        this.players.delete(id);
      }
    for (const a of frame.critters || []) {
      let m = this.critters.get(a.id);
      const board = this.rafts[a.board];
      const dry = a.state === 'push' || a.state === 'idle' || a.state === 'crawl';
      const at = V(a.x, dry ? board.position.y : a.y, -a.z);
      if (!m) {
        m = companion(this.solid, a.kind);
        m.position.copy(at);
        m.rotation.y = a.yaw;
        m.shadow = this.marker(a.kind === 'doubao' ? 0.7 : 0.59);
        m.ring = new T.Mesh(
          new T.RingGeometry(0.95, 1, 32).rotateX(-Math.PI / 2),
          new T.MeshBasicMaterial({
            color: 0xb2ffff,
            opacity: 0.45,
            transparent: true,
            depthWrite: false,
            side: T.DoubleSide,
          }),
        );
        this.critters.set(a.id, m);
        this.scene.add(m, m.ring);
      }
      const range = this.fast ? 12 : 22;
      m.visible = Math.hypot(me.x - a.x, me.z - a.z) < Math.min(this.level.range, range);
      m.shadow.visible = m.visible && dry;
      m.ring.visible = m.visible && (a.state === 'splash' || a.state === 'swim');
      if (!m.visible) continue;
      m.position.lerp(at, lerp);
      const delta = a.yaw - m.rotation.y;
      m.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * lerp;
      const focus = clamp((4.25 - Math.hypot(me.x - a.x, me.z - a.z)) * 0.57, 0, 1);
      const acting = this.greeting?.id === a.id ? this.greeting : undefined;
      m.animate(t + 0.04 * a.id, {
        ...a,
        since: a.since + 0.04 * a.id,
        interest: focus,
        ...acting,
      });
      if (m.shadow.visible) m.shadow.position.set(m.position.x, at.y + 0.006, m.position.z);
      if (m.ring.visible) {
        const f = ((t - a.since) * 1.6) % 1;
        m.ring.position.set(m.position.x, 0.036, m.position.z);
        m.ring.scale.setScalar(0.15 + f * 0.51);
        m.ring.material.opacity = 0.54 * (1 - f);
      }
    }
  }
  removePlayer(model) {
    this.scene.remove(model, model.shadow);
    const shared = new Set([...this.shared, this.solid]);
    release(model, shared);
    release(model.shadow, shared);
  }

  project(x, y, z) {
    const p = this._v2.set(x, y, -z).project(this.camera);
    if (p.z > 1 || p.z < 0 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.1) return null;
    return [this.width * (p.x + 1) * 0.5, this.height * (1 - p.y) * 0.5];
  }
  draw(frame, me, dt, t, yaw, pitch) {
    if (!this.scene || LEVELS[me.n - 1] !== this.level) this.build(me.n);
    this.clock = t;
    this.lastMe = me;
    this.frame++;
    if (this.quality === 'auto' && !this.low && !this.mobile && this.frame > 8) {
      this.strain = clamp(this.strain + (dt > 0.036 ? 2.5 : -0.5), 0, 26);
      if (this.strain >= 24) {
        this.low = true;
        this.resize();
      }
    }
    const cam = this.camera,
      l = this.level,
      u = this.uniforms;
    u.clock.value = t;
    if (this.air) this.air.value = t;
    u.simple.value = this.fast ? 1 : 0;
    const snap = this.rev !== frame.revision;
    if (snap) this.rev = frame.revision;
    const ease = snap ? 1 : 1 - Math.exp(-dt * 26);
    let opening = 0;
    for (const p of frame.roster) {
      if (p.n === me.n && p.exit) opening = Math.max(opening, doorOpen(t - p.exit.start));
    }
    this.open = Math.max(opening, this.open - dt * 0.9);
    this.doors.forEach((leaf, i) => {
      leaf.position.x = (i * 2 - 1) * (0.87 + this.open * 1.76);
    });
    this.signals.forEach((sign, i) => (sign.position.y = 1.88 + 0.12 * Math.sin(2.8 * t + i)));
    const grounded = me.floor !== null;
    this.step += dt * (grounded ? me.pace * 1.73 : 1);
    const stride = grounded ? clamp(me.pace / 5, 0, 1) * Math.sin(this.step) : 0;
    const shake = Math.max(0, 1 - (t - this.strikeAt) * 2);
    const dip = Math.max(0, 1 - (t - this.lastLand) * 4);
    const eye =
      me.y +
      (me.down ? 1.54 : 1.58) +
      stride * 0.044 -
      dip * 0.14 +
      (me.wet ? Math.sin(t * 3.45) * 0.044 : 0);
    cam.position.lerp(this._v1.set(me.x, me.exit || me.done ? eye : Math.max(0.31, eye), -me.z), ease);
    cam.rotation.set(
      pitch + shake * 0.15 * Math.sin(t * 39),
      -yaw,
      -stride * 0.009 + shake * 0.1 * Math.sin(t * 35),
      'YXZ',
    );
    if (this.third) {
      // Orbit a point above the shoulder. Keep the camera inside the room.
      const stairs = me.exit ? clamp((t - me.exit.start) / 1.2, 0, 1) : me.done ? 1 : 0;
      const boom = 3.04 - stairs * 0.65;
      const tilt = clamp(pitch - 0.19 + stairs * 0.12, -1.28, -0.03),
        back = Math.cos(tilt) * boom;

      const through = (me.exit && t - me.exit.start > 0.9) || me.done;
      const z = clamp(-me.z + Math.cos(yaw) * back, -l.end - DOOR + (through ? -10 : 0.62), 5.35);
      const x = confine(l, me.x - Math.sin(yaw) * back, -z, 0.43);
      const base = me.y + (me.wet ? 1.54 : 1.33);
      cam.position.set(
        x,
        Math.max(0.89 - stairs * 3, base - Math.sin(tilt) * boom) - dip * 0.08,
        z,
      );
      cam.rotation.set(
        tilt + shake * 0.06 * Math.sin(t * 39),
        -yaw,
        shake * 0.08 * Math.sin(t * 35),
        'YXZ',
      );
    }
    if (l.channel) cam.position.x = confine(l, cam.position.x, -cam.position.z, 0.27);
    const cracks = new Map(frame.cracks);
    let active = 0;
    for (const b of l.boards) {
      const mesh = this.rafts[b.id],
        q = pose(b, t);
      const elapsed = t - (cracks.get(b.id) ?? t);
      const near = Math.abs(me.z - q.z) < l.range + 4;
      mesh.visible = near && (elapsed < 1.14 || elapsed > 6.1);
      if (!mesh.visible) continue;
      const falling = clamp((elapsed - 0.84) * 4.8, 0, 1);
      mesh.position.set(q.x, DECK + Math.sin(b.phase + t * 1.5) * 0.012 - falling * 1.26, -q.z);
      mesh.rotation.set(
        0,
        q.a,
        elapsed > 0 ? Math.sin(elapsed * 51) * 0.036 + falling * 0.69 : 0,
        'YXZ',
      );
      const o = this.pose;
      o.position.set(q.x, 0.041, -q.z);
      o.rotation.y = q.a;
      o.scale.set(b.w + 0.98, 1, b.d + 0.98);
      o.updateMatrix();
      this.ao.setMatrixAt(active++, o.matrix);
    }
    this.ao.count = active;
    this.ao.instanceMatrix.needsUpdate = true;
    const h = frame.hunter;
    if (this.chair) {
      const target = h.target === me.id ? me : frame.roster.find((q) => q.id === h.target);
      drawProcession(this.chair, this.beast, h, target, t, dt, u.beast.value);
    } else this.drawHunter(h, me, t, dt, snap, shake);
    u.swimmer.value.set(me.x, -me.z);
    const delta = t - this.splashAt;
    u.ripple.value = clamp(1 - delta * 0.68, 0, 1) + (me.wet ? 0.42 : 0);
    this.droplets.visible = delta >= 0 && delta < 0.76;
    if (this.droplets.visible) {
      const buf = this.drop.attributes.position,
        p = this.splashPos;
      for (let i = 0; i < buf.count; i++) {
        const r = 0.32 + (i % 11) * 0.1 + delta * 1.1;
        buf.setXYZ(
          i,
          p.x + r * Math.sin(i * 2.4),
          delta * (1.5 + (3.6 * (i % 17)) / 17) - 7 * delta * delta,
          p.z + r * Math.cos(i * 2.4),
        );
      }
      buf.needsUpdate = true;
    }
    this.dust.position.set(0.21 * Math.cos(t * 0.44), 0.3 * Math.sin(t * 0.5), 0);
    this.people(frame, me, dt, t, yaw);
    const renderer = this.render;
    if (!this.fast) {
      const target = this.ensureTarget();
      if (u.reflection.value !== target.texture) u.reflection.value = target.texture;
      const mirror = this.mirror;
      mirror.copy(cam);
      mirror.position.y = -cam.position.y;
      mirror.rotation.x = -cam.rotation.x;
      mirror.rotation.z = -cam.rotation.z;
      this.water.visible = false;
      this.ao.visible = false;
      renderer.setRenderTarget(target);
      renderer.render(this.scene, mirror);
      this.water.visible = this.ao.visible = true;
      renderer.setRenderTarget(null);
    }
    if (this.fast) renderer.render(this.scene, cam);
    else (this.atmosphere ??= new Atmosphere()).draw(renderer, this.scene, cam);
  }
  drawHunter(h, me, t, dt, snap, shake) {
    const b = this.beast,
      l = this.level;
    const dist = Math.hypot(h.x - me.x, h.z - me.z);
    let emerge =
      h.mode === 'dive'
        ? clamp(1 - (t - h.since - 0.48) / 1.77, 0, 1)
        : h.mode === 'deep'
          ? 0
          : h.mode === 'chase' && h.submerged
            ? clamp(0.2 + (t - h.since) * 1.7, 0, 1)
            : 1;
    const chase = h.mode === 'chase';
    let dx = me.x - h.x,
      dz = me.z - h.z;
    if (dist > 0.12 || this.facing === undefined) this.facing = Math.atan2(dx, -dz);
    const a = this.facing;
    if (h.mode === 'idle' && dist < 2.7) emerge *= clamp((dist - 1.25) / 1.45, 0, 1);
    // Keep moving through the final lunge instead of parking 3.15 m away.
    const reach = l.original ? 1.56 : 0.76;
    const lunge = chase ? clamp(1 - (h.arrival - t) / 0.16, 0, 1) : 0;
    const gap = chase ? reach * clamp(1 - dist / 5, 0, 1) * (1 - 0.23 * lunge * lunge) : 0;
    const mx = h.x - Math.sin(a) * gap,
      mz = h.z + Math.cos(a) * gap;
    const hold = h.mode === 'dive' && !snap;
    if (chase)
      this.depth =
        (l.original ? 0.74 : 0.31) + (l.original ? 0.47 : 0.27) * clamp((8 - dist) / 5, 0, 1);
    else if (!hold) this.depth = 0;
    const swim = this.depth || 0;
    const bob = (emerge - 1) * 3.86 + 0.059 * Math.sin(t * 2.2) - swim;
    b.position.lerp(
      V(hold ? b.position.x : mx, bob, hold ? b.position.z : -mz),
      snap ? 1 : 1 - Math.exp(-(chase ? 32 : 18) * dt),
    );
    b.visible = emerge > 0.045 && dist < l.range * 1.08;
    if (!hold) b.rotation.y = a;
    b.rotation.z = 0.026 * Math.sin(t * 1.6);
    if (b.visible) b.animate(t, chase, dist, shake);
    this.uniforms.beast.value.set(b.position.x, b.position.z, emerge);
  }
}
