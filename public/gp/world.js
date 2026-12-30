// Sân khấu 3D của Đua Kart: ánh sáng, máy quay, xe, khói bụi tia lửa vệt lốp, và hậu kỳ theo tốc độ.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HALF, KERB, pointAt, trackById } from '/shared/gp/track.js';
import { makeCar } from './car3d.js';
import { createProps, rampLift } from './props.js';
import { THEMES, buildScenery, makeSky, sunDirection } from './scenery.js';

export const CAMERAS = ['chase', 'cockpit', 'tv'];
export const CAMERA_NAMES = { chase: 'Sau đuôi', cockpit: 'Buồng lái', tv: 'Truyền hình' };

/** Nhoè toả ra từ giữa theo tốc độ, viền tối và lệch màu nhẹ như ống kính. */
const LENS = {
  uniforms: { tDiffuse: { value: null }, speed: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float speed; varying vec2 vUv;
    void main() {
      vec2 d = vUv - vec2(0.5, 0.54);
      float edge = smoothstep(0.18, 0.7, length(d));
      vec3 col = vec3(0.0);
      float reach = speed * edge * 0.05;
      for (int i = 0; i < 7; i++) col += texture2D(tDiffuse, vUv - d * reach * (float(i) / 6.0)).rgb;
      col /= 7.0;
      vec2 split = d * edge * 0.0022;
      col.r = mix(col.r, texture2D(tDiffuse, vUv - split - d * reach * 0.5).r, 0.5);
      col.b = mix(col.b, texture2D(tDiffuse, vUv + split - d * reach * 0.5).b, 0.5);
      col *= 1.0 - 0.34 * smoothstep(0.34, 0.85, length(d));
      gl_FragColor = vec4(col, 1.0);
    }`,
};

/** Đám hạt mềm (khói, bụi) hay chấm sáng (tia lửa), tự quản tuổi thọ trên CPU. */
function particles(scene, max, { additive = false, gravity = 0, drag = 1, grow = 0 }) {
  const pos = new Float32Array(max * 3), color = new Float32Array(max * 3), size = new Float32Array(max), alpha = new Float32Array(max);
  const vel = new Float32Array(max * 3), life = new Float32Array(max), span = new Float32Array(max), start = new Float32Array(max), strength = new Float32Array(max);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { scale: { value: 500 } },
    vertexShader: `
      attribute float size, alpha; attribute vec3 color; uniform float scale; varying vec3 vColor; varying float vAlpha;
      void main() { vColor = color; vAlpha = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(512.0, size * scale / -mv.z); vAlpha *= smoothstep(2.5, 10.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlpha;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.2, 1.0, d)) * vAlpha; if (a < 0.01) discard; gl_FragColor = vec4(vColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);
  let next = 0, live = 0;
  const tmp = new THREE.Color();
  return {
    material: mat,
    emit(x, y, z, vx, vy, vz, tint, s, a, seconds) {
      const i = next;
      next = (next + 1) % max;
      pos.set([x, y, z], i * 3);
      vel.set([vx, vy, vz], i * 3);
      tmp.set(tint).toArray(color, i * 3);
      start[i] = size[i] = s; strength[i] = alpha[i] = a;
      life[i] = span[i] = seconds;
      live = max;
    },
    update(dt) {
      if (!live) return;
      let any = 0;
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) { alpha[i] = 0; continue; }
        any = 1;
        life[i] -= dt;
        const k = i * 3, slow = Math.exp(-drag * dt);
        vel[k] *= slow; vel[k + 1] = vel[k + 1] * slow - gravity * dt; vel[k + 2] *= slow;
        pos[k] += vel[k] * dt; pos[k + 1] = Math.max(.02, pos[k + 1] + vel[k + 1] * dt); pos[k + 2] += vel[k + 2] * dt;
        const left = Math.max(0, life[i] / span[i]);
        size[i] = start[i] * (1 + grow * (1 - left));
        alpha[i] = strength[i] * left;
      }
      live = any;
      for (const name of ['position', 'color', 'size', 'alpha']) geo.attributes[name].needsUpdate = true;
    },
    clear() { life.fill(0); alpha.fill(0); geo.attributes.alpha.needsUpdate = true; },
  };
}

/** Vệt cao su để lại khi phanh cháy lốp hay văng đuôi: vòng đệm, hết chỗ thì đè vệt cũ. */
function skidMarks(scene, max) {
  const pos = new Float32Array(max * 18), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#050506', transparent: true, opacity: .42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);
  let next = 0;
  return {
    add(a, b, width) {
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d < .05 || d > 8) return;
      const nx = -dz / d * width / 2, nz = dx / d * width / 2, y = .02;
      pos.set([a.x + nx, y, a.z + nz, a.x - nx, y, a.z - nz, b.x + nx, y, b.z + nz,
        a.x - nx, y, a.z - nz, b.x - nx, y, b.z - nz, b.x + nx, y, b.z + nz], next * 18);
      next = (next + 1) % max;
      geo.attributes.position.needsUpdate = true;
    },
    clear() { pos.fill(0); geo.attributes.position.needsUpdate = true; },
  };
}

/** Đường chạy đẹp trải trước mũi xe: xanh là cứ đạp, vàng là chỗ nên drift, đỏ là đang lao quá nhanh. */
function racingLine(scene) {
  const COUNT = 46, STEP = 3.2;
  const pos = new Float32Array(COUNT * 18), color = new Float32Array(COUNT * 24);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 4).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  scene.add(mesh);
  const green = new THREE.Color('#2dff7a'), yellow = new THREE.Color('#ffd23a'), red = new THREE.Color('#ff3040');
  return {
    update(track, s, u) {
      mesh.visible = s !== null;
      if (s === null) return;
      const first = Math.ceil((s + 4) / STEP);
      for (let i = 0; i < COUNT; i++) {
        const from = (first + i) * STEP;
        const corners = [from, from + STEP * .55].map((q) => {
          const at = pointAt(track, q), p = track.samples[at.i];
          return [[-.2, .2].map((w) => ({ x: at.x + p.nx * (p.line + w), z: at.y + p.ny * (p.line + w) })), p.speed];
        });
        const [[a, speed], [b]] = corners;
        pos.set([a[0], a[1], b[0], a[1], b[1], b[0]].flatMap((p) => [p.x, .03, p.z]), i * 18);
        const tint = u > speed * 1.05 ? red : speed < 60 ? yellow : green; // vàng là chỗ nên drift
        const fade = .6 * Math.min(1, i / 4) * Math.min(1, (COUNT - i) / 16);
        for (let v = 0; v < 6; v++) color.set([tint.r, tint.g, tint.b, fade], i * 24 + v * 4);
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
  };
}

const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createWorld(canvas, { low = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: low, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio || 1, low ? 1.5 : 1.75);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, .3, 2600);
  const sun = new THREE.DirectionalLight('#fff', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 260 });
  sun.shadow.bias = -.0003;
  sun.shadow.normalBias = .04;
  const hemi = new THREE.HemisphereLight('#fff', '#444', .7);
  scene.add(sun, sun.target, hemi);

  const smoke = particles(scene, low ? 220 : 700, { drag: 1.6, grow: 2.6 });
  const dust = particles(scene, low ? 160 : 500, { drag: 2.2, gravity: 1.5, grow: 2.2 });
  const sparks = particles(scene, low ? 120 : 400, { additive: true, drag: .6, gravity: 16 });
  const skids = skidMarks(scene, low ? 600 : 2400);
  const guide = racingLine(scene);
  const props = createProps(scene);

  let composer = null, lens = null, bloom = null;
  if (!low) {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .24, .45, 1.25);
    composer.addPass(bloom);
    lens = new ShaderPass(LENS);
    composer.addPass(lens);
    composer.addPass(new OutputPass());
  }

  let track = null, scenery = null, sky = null, env = null, sunDir = new THREE.Vector3(0, 1, 0);
  const cars = new Map();
  let time = 0, camYaw = null, slowFrames = 0, shake = 0, lastFocus = null;
  // máy quay: bay từ cảnh giới thiệu vào sau xe, kéo giãn theo ga/phanh, nghiêng theo cua
  let lastMode = null, swoop = 0, pull = 0, lean = 0;
  const swoopFrom = new THREE.Vector3(), swoopLook = new THREE.Vector3();
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), want = new THREE.Vector3(), aim = new THREE.Vector3();

  function load(id) {
    if (track?.id === id) return;
    scenery?.dispose();
    if (scenery) scene.remove(scenery.group);
    if (sky) { scene.remove(sky); sky.geometry.dispose(); sky.material.dispose(); }
    env?.dispose();
    track = trackById(id);
    const theme = THEMES[track.sky] ?? THEMES.noon;
    scenery = buildScenery(track, { low });
    scene.add(scenery.group);
    props.load(track);
    sky = makeSky(theme);
    scene.add(sky);
    // ảnh môi trường cho sơn và kính phản chiếu: chính bầu trời này cộng mặt đất
    const pmrem = new THREE.PMREMGenerator(renderer), world = new THREE.Scene();
    const dome = makeSky({ ...theme, cloud: theme.cloud });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: theme.floor }));
    floor.position.y = -12;
    world.add(dome, floor);
    env = pmrem.fromScene(world, 0, 1, 2000);
    scene.environment = env.texture;
    dome.geometry.dispose(); dome.material.dispose(); floor.geometry.dispose(); floor.material.dispose(); pmrem.dispose();

    sunDir = sunDirection(theme);
    sun.color.set(theme.sun); sun.intensity = theme.sunPower;
    hemi.color.set(theme.skyLight); hemi.groundColor.set(theme.groundLight); hemi.intensity = theme.ambient;
    scene.environmentIntensity = .75;
    scene.fog = new THREE.FogExp2(new THREE.Color(theme.horizon), .0011);
    renderer.toneMappingExposure = theme.exposure;
    reset();
  }

  function reset() {
    for (const e of cars.values()) { scene.remove(e.car.group); e.car.dispose(); }
    cars.clear();
    smoke.clear(); dust.clear(); sparks.clear(); skids.clear();
    camYaw = null; lastFocus = null; lastMode = null; swoop = pull = lean = 0;
  }

  let boxed = null; // cỡ cố định lúc diễn lại đoạn hay; null là theo màn hình
  function resize() {
    const [w, h] = boxed ?? [canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight], sharp = boxed ? 1 : ratio;
    renderer.setPixelRatio(sharp);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(sharp); composer.setSize(w, h); }
  }
  /** Vẽ vào khung nhỏ đúng cỡ này (để quay video), không tham số thì trở lại cả màn hình. */
  function stage(w, h) {
    boxed = w ? [w, h] : null;
    resize();
  }

  const local = (s, x, z, y = 0) => { // điểm trên xe (dọc x, ngang z) ra toạ độ sân
    const cos = Math.cos(s.h), sin = Math.sin(s.h);
    return { x: s.x + cos * x - sin * z, y, z: s.y + sin * x + cos * z };
  };

  function driveCar(entry, s, dt, ahead) {
    const car = entry.car, up = s.height;
    car.group.position.set(s.x, up, s.y);
    // lên dốc thì ngóc mũi, rơi xuống thì chúi
    const climb = dt > 0 && up > .02 ? Math.max(-.22, Math.min(.28, (up - entry.y) / dt * .045)) : 0;
    entry.y = up;
    entry.pitch += (climb - entry.pitch) * Math.min(1, dt * 10);
    // ăn đòn thì xe xoay tít; làm trò trên không thì xoay đúng một vòng; còn lại quay nốt về đúng hướng
    if (s.spin) entry.whirl += dt * 13;
    else if (s.trick && s.z > 0) entry.whirl = Math.min(Math.PI * 2, entry.whirl + dt * 9.5);
    else entry.whirl = angleTo(0, entry.whirl) * Math.exp(-dt * 9);
    car.group.rotation.set(0, -s.h + entry.whirl, entry.pitch);
    entry.gear.shield.visible = !!s.shield;
    entry.gear.flames.visible = !!s.boost;
    if (s.boost) entry.gear.flames.scale.set(1, .85 + Math.random() * .3, .85 + Math.random() * .3);
    if (s.boost) for (const flame of entry.gear.flames.children) flame.position.x = -2.08 + Math.random() * .06;
    const accel = dt > 0 ? Math.max(-60, Math.min(25, (s.u - entry.u) / dt)) : 0;
    entry.u = s.u;
    entry.accel += (accel - entry.accel) * Math.min(1, dt * 7);
    const fast = Math.min(1, Math.abs(s.u) / 45);
    // phanh thì chúi mũi, vào cua thì nghiêng ra ngoài
    car.body.rotation.z = Math.max(-.022, Math.min(.022, entry.accel * .00045));
    car.body.rotation.x += (-s.st * fast * .03 - car.body.rotation.x) * Math.min(1, dt * 8);
    const rough = s.off || s.kerb ? 1 : 0;
    car.body.position.y = rough ? Math.sin(time * 71 + s.x) * .016 * fast : Math.sin(time * 37 + s.y) * .0035 * fast - Math.max(0, fast - .7) * .02;
    entry.roll -= s.u * dt;
    for (const w of car.wheels) {
      w.spin.rotation.z = entry.roll / w.radius;
      if (w.front) w.steer.rotation.y = -s.st * .42 * (1 - fast * .45);
    }
    // người lái ngó theo hướng cua, hai tay xoay vô lăng
    car.head.rotation.y += (-s.st * .45 - car.head.rotation.y) * Math.min(1, dt * 8);
    car.turn.rotation.x = s.st * 1.1;
    car.flap.rotation.z += ((s.boost ? .5 : 0) - car.flap.rotation.z) * Math.min(1, dt * 12);
    car.lamp.emissiveIntensity = s.brake ? 5 : 0;
    const braking = s.brake && s.u > 30;
    entry.hot += ((braking ? 1 : 0) - entry.hot) * Math.min(1, dt * (braking ? 3 : 1.2));
    car.heat.emissiveIntensity = entry.hot * 3.2;

    if (ahead > 140) { entry.skid = null; return; } // xe ở xa thì khỏi tốn hạt
    // đang phê cà phê thì lấp lánh bảy màu
    if (s.star) for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) {
      const p = local(s, (Math.random() - .5) * 3, (Math.random() - .5) * 2, up + .3 + Math.random() * 1.2);
      sparks.emit(p.x, p.y, p.z, Math.cos(s.h) * s.u * .9, 1 + Math.random() * 2, Math.sin(s.h) * s.u * .9, ['#ff3d81', '#ffd21a', '#2dd6a0', '#3da5ff'][Math.floor(time * 14 + i * 2) % 4], .26, 1, .25 + Math.random() * .2);
    }
    if (up > .3) { entry.skid = null; return; } // đang bay: không vệt bánh, không bụi
    const skidding = !s.off && (s.slide || (s.brake && s.u > 30));
    const rear = [local(s, -1.38, .91), local(s, -1.38, -.91)];
    if (skidding && entry.skid) rear.forEach((p, i) => skids.add(entry.skid[i], p, .36));
    entry.skid = skidding ? rear : null;
    const vx = Math.cos(s.h) * s.u, vz = Math.sin(s.h) * s.u;
    for (const p of rear) {
      // tia lửa dưới bánh đổi màu theo cú bứt đã nạp: xanh, cam, rồi hồng
      if (s.level && Math.random() < dt * 60) sparks.emit(p.x, .15, p.z, vx * .7 + (Math.random() - .5) * 7, 1 + Math.random() * 3, vz * .7 + (Math.random() - .5) * 7, ['#45c0ff', '#ff8a1f', '#ff4df0'][s.level - 1], .16 + s.level * .02, 1, .2 + Math.random() * .25);
      // khói mỏng và tan nhanh, để trượt đuôi vẫn nhìn thấy khúc cua
      if (s.slide && !s.off && s.u > 14 && Math.random() < dt * 11) smoke.emit(p.x, .2, p.z, vx * .3 + (Math.random() - .5), .5 + Math.random() * .6, vz * .3 + (Math.random() - .5), '#d9d9dc', .5, .15, .45 + Math.random() * .35);
      if (s.off && s.u > 6 && Math.random() < dt * 45) dust.emit(p.x, .2, p.z, vx * .2 + (Math.random() - .5) * 4, 1 + Math.random() * 2.5, vz * .2 + (Math.random() - .5) * 4, s.sand ? '#c9ab78' : '#77703f', .8, .55, .7 + Math.random() * .7);
    }
  }

  /** Cú va: khói và tia lửa tại chỗ, xe mình thì rung máy. */
  function impact(x, y, mine, hard = 1) {
    for (let i = 0; i < 16 * hard; i++) sparks.emit(x, .5, y, (Math.random() - .5) * 14, Math.random() * 6, (Math.random() - .5) * 14, '#ffb03a', .13, 1, .3 + Math.random() * .4);
    for (let i = 0; i < 6; i++) smoke.emit(x, .4, y, (Math.random() - .5) * 4, 1 + Math.random() * 2, (Math.random() - .5) * 4, '#b9b9bd', 1.1, .4, 1);
    if (mine) shake = Math.max(shake, .55 * hard);
  }

  function aimCamera(dt, s, mode) {
    const tall = camera.aspect < .9, high = s.height;
    let fov = 58, near = .3, snap = false;
    const fwd = [Math.cos(s.h), Math.sin(s.h)];
    if (mode === 'cockpit') {
      const p = local(s, -.26, 0);
      want.set(p.x, 1.5 + high, p.z);
      aim.set(p.x + fwd[0] * 12, .72 + high, p.z + fwd[1] * 12);
      fov = (tall ? 84 : 64) + Math.min(1, Math.abs(s.u) / 55) * 9;
      near = .12; snap = true;
    } else if (mode === 'tv') {
      const gap = 150, index = Math.floor((((s.s + 55) % track.length) + track.length) % track.length / gap);
      const at = pointAt(track, index * gap + 30), p = track.samples[at.i];
      const side = p.k > 0 ? -1 : 1, d = side * Math.min(side > 0 ? p.wallR - 1 : p.wallL - 1, HALF + 6);
      want.set(p.x + p.nx * d, 4.2, p.y + p.ny * d);
      aim.set(s.x, .6 + high, s.y);
      const dist = want.distanceTo(aim);
      fov = Math.max(14, Math.min(58, 2 * Math.atan((tall ? 9 : 6) / dist) * 180 / Math.PI));
      snap = true;
    } else if (mode === 'orbit') {
      const a = time * .22 + s.h;
      want.set(s.x + Math.cos(a) * 9, 2.6, s.y + Math.sin(a) * 9);
      aim.set(s.x, .7 + high, s.y);
      fov = tall ? 68 : 46; snap = true;
    } else {
      camYaw = camYaw === null ? s.h : camYaw + angleTo(camYaw, s.h) * Math.min(1, dt * 6.5);
      // tăng tốc thì xe vọt ra xa, đạp phanh thì máy dí sát vào đuôi
      const accel = cars.get(s.id)?.accel ?? 0;
      pull += (Math.max(-.7, Math.min(.45, accel * .02)) - pull) * Math.min(1, dt * 4);
      const back = (tall ? 6.8 : 5.7) + pull, up = tall ? 2.6 : 1.9, dx = Math.cos(camYaw), dz = Math.sin(camYaw);
      // xe nhảy thì máy chỉ nhấc theo một phần, để thấy xe rời mặt đường
      want.set(s.x - dx * back, up + high * .65, s.y - dz * back);
      aim.set(s.x + dx * 7, (tall ? .55 : .8) + high * .85, s.y + dz * 7);
      fov = (tall ? 76 : 57) + Math.min(1, Math.abs(s.u) / 55) * 14 + (s.boost ? 10 : 0);
      snap = true;
    }
    if (lastMode === 'orbit' && (mode === 'chase' || mode === 'cockpit')) { swoop = 1; swoopFrom.copy(camPos); swoopLook.copy(camLook); }
    lastMode = mode;
    if (swoop > 0) {
      swoop = Math.max(0, swoop - dt / 1.1);
      const back = swoop * swoop * (3 - 2 * swoop);
      want.lerp(swoopFrom, back); aim.lerp(swoopLook, back);
    }
    if (snap || !camPos.lengthSq()) { camPos.copy(want); camLook.copy(aim); }
    camera.position.copy(camPos);
    const fast = Math.min(1, Math.abs(s.u) / 55);
    shake = Math.max(0, shake - dt * 1.8);
    const rumble = mode === 'tv' || mode === 'orbit' ? 0 : fast * fast * .018 + (s.off ? .06 : s.kerb ? .03 : 0) * Math.min(1, s.u / 30) + shake * .3;
    camera.position.x += (Math.random() - .5) * rumble;
    camera.position.y += (Math.random() - .5) * rumble;
    camera.position.z += (Math.random() - .5) * rumble;
    camera.lookAt(camLook);
    const tilt = mode === 'cockpit' ? .024 : mode === 'chase' ? .014 : 0;
    lean += (s.st * fast * tilt - lean) * Math.min(1, dt * 5);
    if (lean) camera.rotateZ(lean);
    if (Math.abs(camera.fov - fov) > .01 || camera.near !== near) {
      camera.fov = mode === 'tv' || camera.near !== near ? fov : camera.fov + (fov - camera.fov) * Math.min(1, dt * 6);
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  }

  const spot = new THREE.Vector3();
  /** Điểm trên sân rơi vào đâu trên màn (điểm ảnh CSS), để gắn tên lên nóc xe. */
  function project(x, y, height = 2.1) {
    spot.set(x, height, y);
    const far = spot.distanceTo(camera.position);
    spot.project(camera);
    return { x: (spot.x + 1) / 2 * canvas.clientWidth, y: (1 - spot.y) / 2 * canvas.clientHeight, far, seen: spot.z < 1 && Math.abs(spot.x) < 1.1 && Math.abs(spot.y) < 1.1 };
  }

  /**
   * Vẽ một khung hình. view: { cars: [{id, index, x, y, h, u, st, s, d, brake, boost, shield, spin, level, off, slide}], focus, cam, lights, guide, boxes, objects }.
   */
  function frame(dt, view) {
    if (!track) return;
    time += dt;
    scenery.update(time, camera.position);
    sky.material.uniforms.time.value = time;
    const focus = view.cars.find((c) => c.id === view.focus) ?? view.cars[0];
    const seen = new Set();
    for (const s of view.cars) {
      let entry = cars.get(s.id);
      if (!entry) {
        const car = makeCar(s.index, { low });
        scene.add(car.group);
        cars.set(s.id, entry = { car, u: s.u, accel: 0, roll: 0, hot: 0, skid: null, whirl: 0, y: 0, pitch: 0, gear: props.dress(car.group) });
      }
      seen.add(s.id);
      const p = track.samples[pointAt(track, s.s).i];
      s.kerb = p.kerb && Math.abs(s.d) > HALF - .4 && Math.abs(s.d) <= HALF + KERB;
      s.sand = s.d > 0 ? p.gravelR : p.gravelL;
      entry.car.group.visible = !s.hidden;
      // ngồi trong buồng lái thì giấu đầu mình đi
      entry.car.driver.visible = !(view.cam === 'cockpit' && s.id === view.focus);
      s.height = (s.z ?? 0) + rampLift(track, s.s, s.d, s.z > 0);
      driveCar(entry, s, dt, focus ? Math.hypot(s.x - focus.x, s.y - focus.y) : 0);
    }
    for (const [id, entry] of cars) if (!seen.has(id)) { scene.remove(entry.car.group); entry.car.dispose(); cars.delete(id); }

    scenery.lamps.forEach((m, i) => { m.emissiveIntensity = i < view.lights ? 6 : 0; });
    if (focus) {
      if (focus.id !== lastFocus) { camYaw = null; lastFocus = focus.id; }
      aimCamera(dt, focus, view.cam);
      // bóng đổ đi theo xe đang xem, nhích theo từng ô ảnh bóng cho khỏi rung
      const texel = 84 / sun.shadow.mapSize.x;
      sun.target.position.set(Math.round(focus.x / texel) * texel, 0, Math.round(focus.y / texel) * texel);
      sun.position.copy(sun.target.position).addScaledVector(sunDir, 120);
    }
    props.update(time, dt, view.boxes, view.coins, view.objects, (at, colors = ['#ff3d81', '#ffb020', '#2dd6a0', '#3da5ff'], count = 26) => {
      for (let i = 0; i < count; i++) sparks.emit(at.x, at.y, at.z, (Math.random() - .5) * 12, Math.random() * 8, (Math.random() - .5) * 12, colors[i % colors.length], .2, 1, .35 + Math.random() * .4);
    });
    guide.update(track, view.guide && focus ? focus.s : null, focus?.u ?? 0);
    sky.position.copy(camera.position);
    const scale = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    for (const p of [smoke, dust, sparks]) { p.material.uniforms.scale.value = scale; p.update(dt); }

    const speed = focus && view.cam !== 'tv' && view.cam !== 'orbit' ? Math.max(0, Math.min(1, (Math.abs(focus.u) - 30) / 30)) * (focus.boost ? 1.35 : 1) : 0;
    if (composer) { lens.uniforms.speed.value = speed; composer.render(dt); } else renderer.render(scene, camera);

    // máy yếu: hạ độ nét trước, rồi bỏ hậu kỳ
    if (boxed) return;
    slowFrames = dt > .028 && dt < .2 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
    if (slowFrames > 90) {
      slowFrames = 0;
      if (ratio > 1) { ratio = Math.max(1, ratio - .35); resize(); }
      else if (composer) { composer = null; }
      else if (ratio > .7) { ratio -= .15; resize(); }
    }
  }

  return {
    load, frame, resize, stage, reset, impact, project,
    get track() { return track; },
  };
}
