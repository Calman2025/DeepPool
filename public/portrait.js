import * as T from './assets/three.js';
import { avatar } from './characters.js';
import { surfaces } from './materials.js';
import { LEVELS } from './levels.js';

// Use the same rig, shaders and palette in the changing room as in the pool.
export class Portrait {
  constructor(el) {
    this.el = el;
    this.render = new T.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(-1.5, 1.5, 1, -1, 0.01, 18);
    this.shader = surfaces(LEVELS[0], new T.TextureLoader().load('./assets/matter.jpg'), null, null);
    this.shader.uniforms.farLimit.value = 500;
    this.angle = 0;
    this.drag = null;
    const pointer = (e) => (document.body.classList.contains('sideways') ? e.clientY : e.clientX);
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      this.drag = { origin: pointer(e), angle: this.angle, id: e.pointerId };
    };
    el.onpointermove = (e) => {
      if (this.drag?.id !== e.pointerId) return;
      this.angle = this.drag.angle + (pointer(e) - this.drag.origin) * 0.022;
    };
    el.onpointercancel = () => (this.drag = null);
    el.onpointerup = (e) => {
      if (this.drag?.id !== e.pointerId) return;
      if (Math.abs(pointer(e) - this.drag.origin) < 6) this.wave = performance.now() / 1000;
      this.drag = null;
    };
    this.paint = (now) => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      const scale = Math.min(devicePixelRatio || 1, 2);
      if (el.width !== Math.floor(w * scale) || el.height !== Math.floor(h * scale)) {
        this.render.setSize(Math.floor(w * scale), Math.floor(h * scale), false);
      }
      const cam = this.camera,
        tall = this.tall;
      const height = Math.max(tall ? 2.24 : 1.84, ((tall ? 1.55 : 2.28) * h) / w);
      cam.left = (-height * w) / h / 2;
      cam.right = -cam.left;
      cam.top = height / 2;
      cam.bottom = -cam.top;
      const center = (tall ? 0.94 : 0.65) - height * 0.035;
      cam.position.set(0, center + 0.35, 5);
      cam.lookAt(0, center, 0);
      cam.updateProjectionMatrix();
      const t = now / 1000;
      this.model.rotation.y = this.angle + 0.12 * Math.sin(1.55 * t);
      this.model.animate(t, { wave: this.wave, pace: tall ? 1.3 : 0 });
      this.shader.uniforms.clock.value = t;
      this.render.render(this.scene, cam);
      this.raf = requestAnimationFrame(this.paint);
    };
  }
  show(look) {
    this.stop();
    this.tall = look.avatar === 'diver';
    const mesh = (this.model = avatar(this.shader.solid, look));
    this.scene.add(mesh);
    this.wave = performance.now() / 1000;
    this.raf = requestAnimationFrame(this.paint);
  }
  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.drag = null;
    if (!this.model) return;
    this.scene.remove(this.model);
    this.model.traverse((o) => o.geometry?.dispose());
    this.model = null;
  }
}
