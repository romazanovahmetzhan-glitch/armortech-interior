// «Проведите сами»: край плёнки под пальцем, повреждения по кнопке, предметы меняются. Предметы и подписи: objects.js
import * as THREE from './three.module.min.js';
import { OBJECTS, ORDER, DAMAGE, RESULT, SURFACE } from './objects.js';

const $ = s => document.querySelector(s), root = document.documentElement, stage = $('.stage');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch { root.classList.add('no-gl', 'ready'); }
if (renderer) start();

function start() {
  const FLOOR = -1.0, FLAP = .56;             // толщина столешницы, пол, поднятый край плёнки
  const DW = 1.5, DH = .375;                             // участок с царапиной
  const tall = () => innerWidth <= 600 || stage.clientWidth / stage.clientHeight < 1.15;   // телефон: всегда вытянутый стол, даже на низком экране
  let isTall = tall(), id = OBJECTS[new URLSearchParams(location.search).get('m')] ? new URLSearchParams(location.search).get('m') : 'marble', O = OBJECTS[id], T = O.T;
  const lite = Math.min(innerWidth, innerHeight) < 700;
  const VIEW = {                                         // камера: место, куда смотрит, сдвиг кадра вправо
    wide: { pos: [.95, 2.25, 4.75], at: [.0, -.16, 0], shift: .15, fov: 31, near: [.42, 1.22, 1.72], edge: [.34, .74, 1.12] },
    tall: { pos: [.50, 2.55, 3.35], at: [0, -.13, .02], shift: 0, fov: 32, near: [.18, 1.15, 1.25], edge: [.20, .78, 1.02] },
  };
  const view = () => isTall ? VIEW.tall : VIEW.wide;

  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .80;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(.006, .0065, .005);
  const camera = new THREE.PerspectiveCamera(31, 1, .1, 40), mirror = new THREE.PerspectiveCamera();

  // ── камень: рисуем один раз в текстуру ──
  const NOISE = /* glsl */`
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec2 hash2(vec2 p){ return vec2(hash(p), hash(p + 37.7)); }
    float noise(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*f*(f*(f*6.-15.)+10.);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a*noise(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.1; a *= .5; } return s; }`;
  function bake(w, h, frag) {
    const rt = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
    rt.texture.anisotropy = 8;
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; varying vec2 vUv; ${NOISE} ${frag}`, depthTest: false, toneMapped: false }));
    const s = new THREE.Scene(); q.frustumCulled = false; s.add(q);
    renderer.setRenderTarget(rt); renderer.render(s, camera); renderer.setRenderTarget(null);
    q.material.dispose(); return rt.texture;
  }
  const TW = 3.2;                                        // сторона квадрата камня в единицах сцены
  const size = lite ? 2048 : 3072;
  const skin = {}; const skinOf = k => skin[k] ??= bake(size, size, SURFACE[k] ?? MARBLE);
  const MARBLE = /* glsl */`
    // Калакатта Виола: сливочные обломки, между ними винные и сливовые жилы
    vec3 cells(vec2 p){ vec2 n = floor(p), f = fract(p), mr, mg; float md = 8., id = 0.;
      for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 g = vec2(i,j), r = g + hash2(n+g) - f; float d = dot(r,r); if (d<md){ md=d; mr=r; mg=g; id=hash(n+g+5.); } }
      md = 8.; for (int j=-2;j<=2;j++) for (int i=-2;i<=2;i++){ vec2 g = mg + vec2(i,j), r = g + hash2(n+g) - f; if (dot(mr-r,mr-r)>1e-5) md = min(md, dot(.5*(mr+r), normalize(r-mr))); }
      return vec3(md, id, 0.); }
    void main(){
      vec2 p = vUv * ${TW.toFixed(1)} + 4.3;
      p = mat2(.80,.60,-.60,.80) * p;                    // жилы идут наискось
      vec2 w = vec2(fbm(p*1.1), fbm(p*1.1+19.)) - .5, w2 = vec2(fbm(p*4.+7.), fbm(p*4.+31.)) - .5;
      vec2 q = p + 1.15*w + .16*w2;
      vec3 A = cells(q*vec2(.62,1.75)), B = cells(q*vec2(1.7,4.1)+9.);
      float th = noise(q*1.3+60.), cloud = fbm(q*vec2(1.2,2.4)+3.);
      vec3 c = mix(vec3(.40,.36,.33), vec3(.70,.66,.60), smoothstep(.30,.62,cloud));
      c = mix(c, vec3(.33,.31,.30), .55*smoothstep(.10,.0,abs(fbm(q*vec2(1.6,4.2)+77.)-.5))*smoothstep(.45,.6,fbm(p*1.4+21.)));
      c = mix(c, vec3(.60,.42,.37), .5*smoothstep(.55,.80,fbm(q*2.3+40.)+.12*A.y));
      float wide = mix(.015,.19,th*th);
      float halo = smoothstep(wide*2.4, 0., A.x);
      c = mix(c, vec3(.31,.165,.17), .78*halo*(.45+.9*fbm(q*vec2(6.,18.))));
      float body = smoothstep(wide, wide*.25, A.x + .035*(fbm(q*14.)-.5));
      vec3 vein = mix(vec3(.060,.012,.020), vec3(.17,.052,.062), smoothstep(.32,.62,fbm(q*vec2(3.,16.)+11.)));
      c = mix(c, vein, .94*body);
      float mask = smoothstep(.42,.62,fbm(p*1.7+70.));
      c = mix(c, vec3(.27,.12,.12), .75*mask*smoothstep(.030,.0,B.x));
      float hair = abs(noise(q*vec2(2.2,7.)+90.)-.5);
      c = mix(c, vec3(.42,.27,.21), .45*smoothstep(.014,.0,hair)*smoothstep(.4,.6,cloud));
      c = mix(c, vec3(.80,.74,.66), .55*body*smoothstep(.012,.0,abs(noise(q*vec2(4.,13.)+140.)-.5)));   // светлые прожилки внутри
      c = mix(c, vec3(.24,.14,.13), .5*smoothstep(.010,.0,abs(noise(q*vec2(9.,24.)+200.)-.5))*smoothstep(.45,.65,fbm(p*3.+55.)));
      c *= .90 + .20*fbm(p*48.);
      gl_FragColor = vec4(sqrt(c), 1.);
    }`;
  const walnut = bake(1024, 1024, /* glsl */`
    void main(){ vec2 p = vUv*vec2(9.,1.6); float g = fbm(p*vec2(3.,.8)+vec2(2.*fbm(p*.7),0.)), f = noise(vec2(vUv.x*420.,vUv.y*7.));
      vec3 c = mix(vec3(.045,.019,.009), vec3(.20,.095,.045), smoothstep(.25,.72,g)); gl_FragColor = vec4(c*(.75+.4*f), 1.); }`);
  walnut.wrapS = walnut.wrapT = THREE.RepeatWrapping;

  // ── комната ──
  const room = new THREE.Group(); scene.add(room);
  const plaster = new THREE.MeshStandardMaterial({ color: new THREE.Color(.075, .082, .062), roughness: .92 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), plaster); wall.position.set(0, FLOOR + 3, -2.9); wall.receiveShadow = true; room.add(wall);
  for (const x of [-5.1, -2.55, 0, 2.55, 5.1]) {         // лепные рамки
    const w = 2.05, h = 3.1, y = FLOOR + 2.25;
    for (const [a, b, cx, cy] of [[w, .045, 0, h / 2], [w, .045, 0, -h / 2], [.045, h, w / 2, 0], [.045, h, -w / 2, 0]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(a + .045, b, .05), plaster); m.position.set(x + cx, y + cy, -2.88); m.receiveShadow = true; room.add(m);
    }
  }
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(16, .28, .07), plaster); skirt.position.set(0, FLOOR + .14, -2.86); skirt.receiveShadow = true; room.add(skirt);
  const floorMat = new THREE.MeshStandardMaterial({ map: walnut, color: new THREE.Color(.19, .17, .15), roughness: .62, envMapIntensity: .12 });
  floorMat.onBeforeCompile = s => {                      // к зрителю пол уходит в темноту
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vF;').replace('#include <opaque_fragment>', 'outgoingLight *= mix(1., .05, smoothstep(.15, .85, vF.z));\n#include <opaque_fragment>');
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.set(0, FLOOR, 2); floor.receiveShadow = true;
  { const uv = floor.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 3); }
  scene.add(floor);

  // окно: видно только в отражениях
  const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
  const windowPane = new THREE.Group();
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.60, .66), glow(5.2, 4.5, 3.6)); m.position.set(-.33 + i * .66, -.72 + j * .72, 0); windowPane.add(m);
  }
  scene.add(windowPane);

  // свет из этого же окна, с тенью переплёта и листвы
  const gob = document.createElement('canvas'); gob.width = gob.height = 512; {
    const g = gob.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#fff';
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) g.fillRect(92 + i * 170, 26 + j * 158, 156, 144);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 46; k++) { g.save(); g.translate(300 + r() * 190, r() * 330); g.rotate(r() * 6.3); g.fillStyle = `rgba(0,0,0,${.5 + r() * .4})`; g.beginPath(); g.ellipse(0, 0, 12 + r() * 20, 5 + r() * 7, 0, 0, 7); g.fill(); g.restore(); }
  }
  const gobS = document.createElement('canvas'); gobS.width = gobS.height = 72; { const g = gobS.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(gob, 0, 0, 72, 72); }
  const sun = new THREE.SpotLight(new THREE.Color(1, .87, .70), 185, 0, .30, .35, 2);
  sun.map = new THREE.CanvasTexture(gobS); sun.map.colorSpace = THREE.NoColorSpace;
  sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 1024 : 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .012; sun.shadow.radius = 5;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 14; scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(new THREE.Color(.62, .72, .78), new THREE.Color(.30, .22, .16), .62));
  const lamp = new THREE.PointLight(new THREE.Color(1, .72, .46), 7, 0, 2); lamp.position.set(3.2, 1.7, 2.4); scene.add(lamp);
  const back = new THREE.PointLight(new THREE.Color(1, .70, .44), 3.4, 0, 2); back.position.set(2.7, .9, -2.0); scene.add(back);

  // отражения для вазы, чашки, ножки
  { const s = new THREE.Scene(); s.background = new THREE.Color(.035, .037, .032);
    const p = (w, h, c, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(...c)); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    p(2.2, 3, [7, 6, 4.8], -3, 2.4, -3.2); p(1.2, 1.2, [3, 1.9, 1.1], 4, 1.8, 2); p(5, 1.4, [.25, .27, .3], 0, 4, 3);
    const g = new THREE.PMREMGenerator(renderer); scene.environment = g.fromScene(s, .03).texture; g.dispose(); }

  // ── общие настройки стола и плёнки ──
  const refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const dc = document.createElement('canvas'); dc.width = 2048; dc.height = 512;
  const dx = dc.getContext('2d'), decal = new THREE.CanvasTexture(dc); decal.flipY = false; decal.anisotropy = 8;
  const ic = document.createElement('canvas'); ic.width = 2048; ic.height = 512; const ix = ic.getContext('2d');   // фломастер
  const ink = new THREE.CanvasTexture(ic); ink.flipY = false; ink.anisotropy = 4; ink.colorSpace = THREE.NoColorSpace; ink.premultiplyAlpha = true;
  const U = {
    uLod: { value: new THREE.Vector2() }, uGain: { value: new THREE.Vector2() }, uMark: { value: new THREE.Color() }, uRaw: { value: new THREE.Color() },
    uMetal: { value: 0 }, uGlow: { value: 0 }, uTurn: { value: 0 }, uFib: { value: 0 },
    uWet: { value: 0 }, uSoak: { value: 0 }, uPen: { value: 0 }, uWipe: { value: -9 }, uGapX: { value: 0 }, uAqua: { value: 0 }, uSwell: { value: 0 },   // вино или вода: разлив, пятно; фломастер; где прошла салфетка; uAqua: 1 вода, 2 вода на мраморе (известковый налёт), 3 вода на шпоне (вздулся); uSwell: насколько проявилось
    uStone: { value: null }, uInk: { value: ink }, uRefl: { value: refl.texture }, uReflM: { value: new THREE.Matrix4() }, uDecal: { value: decal },
    uP: { value: -.5 }, uS: { value: new THREE.Vector2() }, uB: { value: .75 }, uAt: { value: new THREE.Vector4(0, 0, DW, DH) },
    uRev: { value: 0 }, uHeal: { value: 0 }, uDeep: { value: 0 }, uCut: { value: 0 }, uLift: { value: 1 }, uFlap: { value: FLAP }, uTime: { value: 0 }, uMax: { value: 8 },
    uChip: { value: new THREE.Vector4() }, uDent: { value: new THREE.Vector3() },   // скол: x, z, размер, форма; вмятина на плёнке: x, z, глубина
  };
  const SDF = 'float sdf(vec2 p){ return length(p - clamp(p, -uS, uS)) - uB; }';

  const stone = new THREE.MeshStandardMaterial({ roughness: .5, envMapIntensity: .35 });
  stone.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vO; varying vec2 vSl; uniform float uSwell;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; bool up = position.y > 1e-5; vO = up ? vec3(0., 1., 0.) : normal; vSl = up ? -normal.xz / max(normal.y, .2) * uSwell : vec2(0.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vW; varying vec3 vO;
      uniform sampler2D uStone, uRefl, uDecal; uniform mat4 uReflM; uniform float uP, uB, uRev, uHeal, uDeep, uCut, uLift, uMax; uniform vec2 uS; uniform vec4 uAt, uChip; uniform vec3 uDent, uMark, uRaw; uniform sampler2D uInk; uniform vec2 uLod, uGain; uniform float uMetal, uGlow, uTurn, uFib, uWet, uSoak, uPen, uWipe, uGapX, uAqua, uSwell; varying vec2 vSl;
      vec2 suv(vec3 p){ vec2 q = uTurn > .5 ? vec2(p.z, p.x) : p.xz; q += p.y * .8 * (uTurn > .5 ? vec2(1., 0.) : vec2(0., 1.)); return q / ${TW.toFixed(1)} + .5; }
      vec2 spill(vec2 p){ vec2 u = (p - uAt.xy) / uAt.zw + .5; if (min(u.x,u.y) < 0. || max(u.x,u.y) > 1.) return vec2(0.); return vec2(texture2D(uDecal, u).b, 1.); }
      ${SDF}
      float h3(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y), mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      // объём, который выбило из камня: отрицательно внутри
      float carve(vec3 p){ vec3 q = p - vec3(uChip.x, .012, uChip.y); if (uMetal > .5) q.y *= 1.5;
        return length(q * mix(vec3(.80, 1.60, 1.), vec3(.42, 2.3, 1.1), uFib)) - uChip.z * (uMetal > .5 ? .80 : .70 + .46 * n3(p * 21. + uChip.w) + .16 * n3(p * 58. + uChip.w)); }
      float gChip, gWet; vec3 gCN;
      vec2 marks(vec2 p){ vec2 u = (p - uAt.xy) / uAt.zw + .5; if (min(u.x,u.y) < 0. || max(u.x,u.y) > 1.) return vec2(0.);
        return texture2D(uDecal, u).rg * smoothstep(uRev + .004, uRev - .004, u.x); }
      float gTop, gFilm, gFine, gDeep, gGone; vec2 gN;`)
      .replace('#include <map_fragment>', /* glsl */`
        gTop = smoothstep(.97, .999, vO.y);
        float d0 = sdf(vW.xz);
        gFilm = gTop * smoothstep(uP + .0015, uP - .0015, vW.x) * smoothstep(-.030, -.033, d0);
        // царапина осталась там, где её провели: в плёнке или на камне
        float inFilm = smoothstep(uCut + .001, uCut - .001, vW.x);
        vec2 e = vec2(uAt.z / 2048., 0.), m = marks(vW.xz) * gTop;
        vec2 mx = marks(vW.xz + e) - marks(vW.xz - e), mz = marks(vW.xz + e.yx) - marks(vW.xz - e.yx);
        float keep = inFilm > .5 ? gFilm * (1. - smoothstep(m.r, m.r + .25, uHeal * 1.25)) : 1.;
        if (uHeal >= 1. && inFilm > .5) keep = 0.;
        gFine = m.r * keep; gDeep = m.g; gN = vec2(mx.r, mz.r) * keep * .9 + vec2(mx.g, mz.g) * 1.8;
        vec3 rock = texture2D(uStone, suv(vW)).rgb; rock *= rock;
        rock = mix(rock, rock * vec3(.985, .97, .95) * .97, gFilm);
        gWet = 0.;
        rock = mix(rock, mix(uMark, mix(rock * .42, rock + .16, step(rock.r, .12)), gFilm), clamp(gFine * mix(1.15, .85, gFilm), 0., 1.));
        rock = mix(rock, mix(mix(uRaw, rock * 1.5, .4), rock * .06, smoothstep(.45, .9, gDeep)), smoothstep(.05, .4, gDeep) * mix(1., .8, gFilm));
        float over = vW.x - uP;                           // мягкая тень под поднятым краем
        rock *= 1. - gTop * uLift * .42 * smoothstep(-.012, .02, over) * exp(-over * over / .028) * step(d0, -.03);
        gChip = 0.;
        if (uChip.z > .001 && distance(vW, vec3(uChip.x, 0., uChip.y)) < uChip.z * 2.) {
          float c0 = carve(vW);
          rock = mix(rock, uRaw, .75 * smoothstep(.004, 0., c0) * step(0., c0));       // белёсый край излома
          if (c0 < 0.) {                                   // смотрим сквозь выбитый объём до дна
            vec3 dir = normalize(vW - cameraPosition), q = vW; float t = 0.;
            for (int i = 0; i < 30; i++) { float d = carve(q); if (d > -.0005) break; t += max(-d * .6, .001); q = vW + dir * t; }
            if (sdf(q.xz) > .006 || q.y > .006) discard;
            vec2 k = vec2(.0016, 0.); float c1 = carve(q);
            gCN = -normalize(vec3(carve(q + k.xyy) - c1, carve(q + k.yxy) - c1, carve(q + k.yyx) - c1) + 1e-6);
            if (uMetal < .5) gCN = normalize(gCN + .9 * (floor(vec3(n3(q * 42.), n3(q * 42. + 9.), n3(q * 42. + 17.)) * 4.) / 4. - .4) + .35 * (vec3(n3(q * 260.), n3(q * 260. + 9.), n3(q * 260. + 17.)) - .5));
            vec3 raw = texture2D(uStone, suv(q)).rgb; raw *= raw;
            float fib = n3(q * (uTurn > .5 ? vec3(210., 120., 9.) : vec3(9., 120., 210.)));   // волокна дерева
            rock = mix(raw, uRaw, .72) * mix(.74 + .50 * n3(q * 190.), .45 + .95 * fib, uFib) * mix(1.12, .62, clamp(-q.y / .05, 0., 1.));
            if (uMetal > .5) rock = raw * mix(1.05, .55, clamp(-q.y / .03, 0., 1.));
            gChip = 1.; gTop = 0.; gFilm = 0.; gN = vec2(0.); gFine = 0.; gDeep = 0.;
          }
        }
        vec2 dv = vW.xz - uDent.xy; float dg = exp(-dot(dv, dv) / .00062) * uDent.z * gFilm;            // вмятина в плёнке
        gN += dv * dg * 34.; rock *= 1. - .22 * dg;
        // вино и фломастер: на плёнке лежат сверху, в голую поверхность впитываются
        if (gTop > .5 && gChip < .5 && uWet + uSoak + uPen > 0.) {
          float side = step(uCut, vW.x), lx = vW.x - (uAt.x + (side * 2. - 1.) * uGapX), dirt = smoothstep(uWipe - .006, uWipe + .006, lx);   // 1: салфетка ещё не дошла
          float keepS = side + (1. - side) * gFilm, h = spill(vW.xz).x, thr = mix(1.02, .34, uWet);
          float wet = smoothstep(thr, thr + .06, h) * dirt * step(.001, uWet) * keepS;
          float soak = smoothstep(.34, .40, h) * uSoak * side, rimS = smoothstep(.34, .37, h) * smoothstep(.56, .38, h);
          vec3 dry = rock, ring = dot(rock, vec3(.33)) > .30 ? rock * .50 : rock * 1.15 + .13;               // след воды: тёмное пятно с каймой
          if (uAqua > 2.5) {                               // шпон: размок, пошёл волной и треснул вдоль волокна
            vec2 g = uTurn > .5 ? vW.zx : vW.xz; float area = smoothstep(.34, .46, h) * side * uSwell, crack = smoothstep(.77, .81, n3(vec3(g.x * 4., 3., g.y * 96.))) * smoothstep(.46, .62, h);
            rock = mix(rock, rock * .80, soak * .6);
            rock *= (1. - .66 * area * crack) * (1. - .18 * rimS * side * uSwell); gN += vSl * .45; gFine = max(gFine, area * .8);
          } else if (uAqua > 1.5) {                        // мрамор: белый известковый налёт с кольцами высыхания
            vec3 q = vec3(vW.xz, 0.); float crust = .6 * n3(q * 42.) + .4 * n3(q * 140. + 5.), wob = h + .05 * (n3(q * 30. + 9.) - .5);
            float rings = smoothstep(.34, .37, wob) * smoothstep(.50, .39, wob) + .75 * smoothstep(.57, .60, wob) * smoothstep(.70, .61, wob), lime = side * uSwell * clamp(rings * (.55 + .6 * crust) + .85 * smoothstep(.46, .66, crust) * smoothstep(.36, .42, h), 0., 1.);
            rock = mix(rock, rock * .74, soak * .55); rock = mix(rock, vec3(.88, .87, .83), lime * .88);
            vec2 e3 = vec2(.0035, 0.); gN += lime * .55 * vec2(n3((q + e3.xyy) * 90.) - n3((q - e3.xyy) * 90.), n3((q + e3.yxy) * 90.) - n3((q - e3.yxy) * 90.)); gFine = max(gFine, lime);
          } else rock = uAqua > .5 ? mix(mix(rock, rock * .72, soak * .75), ring, uSoak * side * rimS * .85) : mix(rock, rock * vec3(.46, .17, .19) + vec3(.035, .002, .008), soak * (.58 + .42 * rimS));
          vec2 e2 = vec2(.006, 0.); vec2 gh = vec2(spill(vW.xz + e2).x - spill(vW.xz - e2).x, spill(vW.xz + e2.yx).x - spill(vW.xz - e2.yx).x);
          rock = mix(rock, uAqua > .5 ? dry * mix(.80, .62, smoothstep(thr, thr + .5, h)) : mix(rock * vec3(.34, .05, .07), vec3(.050, .002, .008), smoothstep(thr, thr + .5, h) * .7 + .25), wet);
          gN += -gh * 2.6 * wet * smoothstep(thr + .34, thr, h); gWet = wet;
          vec2 iu = (vW.xz - uAt.xy) / uAt.zw + .5; vec4 pen = min(iu.x, iu.y) < 0. || max(iu.x, iu.y) > 1. ? vec4(0.) : texture2D(uInk, iu);
          float pa = pen.a * uPen * keepS * mix(side * .80, 1., dirt); rock = mix(rock, rock * .18 + pow(pen.rgb / max(pen.a, .01), vec3(1.7)) * 1.05, pa * .95);
        }
        diffuseColor.rgb = rock;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gChip > .5 ? (uMetal > .5 ? .34 : .9) : mix(mix(.42, .30, gFilm), .16, gWet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uMetal * (1. - gWet) * .55;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal - (viewMatrix * vec4(gN.x, 0., gN.y, 0.)).xyz * .8);\nif (gChip > .5) normal = normalize((viewMatrix * vec4(gCN, 0.)).xyz);')
      .replace('#include <opaque_fragment>', /* glsl */`
        vec3 V = normalize(cameraPosition - vW), N = normalize(vec3(-gN.x, 1., -gN.y));
        float F0 = mix(.042, .30, uMetal), F = F0 + (1. - F0) * pow(1. - clamp(dot(N, V), 0., 1.), 5.);
        vec4 rc = uReflM * vec4(vW, 1.); vec2 ruv = rc.xy / rc.w;
        float grain = (texture2D(uStone, vW.xz * 1.9).r - .5);
        ruv += gN * .10 + grain * mix(.0035, .0, gFilm) * (1. - gWet);
        float broken = clamp(gFine * mix(1., .5, gFilm) + gDeep, 0., 1.);
        float lod = uMax * mix(mix(uLod.x, uLod.y, gFilm), .06, gWet) + broken * 3.;
        vec2 bl = exp2(lod) * .55 / vec2(textureSize(uRefl, 0));
        vec3 rf = .25 * (textureLod(uRefl, ruv + bl, lod).rgb + textureLod(uRefl, ruv - bl, lod).rgb + textureLod(uRefl, ruv + bl*vec2(1.,-1.), lod).rgb + textureLod(uRefl, ruv + bl*vec2(-1.,1.), lod).rgb);
        outgoingLight += gTop * rf * F * mix(mix(uGain.x, uGain.y, gFilm), 1.8, gWet) * (1. - .7 * broken);
        outgoingLight += gChip * uGlow * diffuseColor.rgb;          // излом слегка просвечивает
        float inside = gTop * step(d0, -.030);
        float line = exp(-pow((vW.x - uP) / max(.0022, fwidth(vW.x) * .7), 2.)) * inside;
        float rim = exp(-pow((d0 + .0315) / max(.0016, fwidth(d0) * .6), 2.)) * gTop * step(vW.x, uP);
        outgoingLight += (line * .30 + rim * .20) * vec3(1., .96, .88) * (.35 + dot(outgoingLight, vec3(.33)));
        #include <opaque_fragment>`);
  };
  const wood = new THREE.MeshStandardMaterial({ map: walnut, roughness: .46, envMapIntensity: .8 });

  // ── столешница и ножка ──
  let table = null, base = null, S = [0, 0], B = .75, box = null;
  function ring(n, sx, sz) {                             // контур: четыре угла, между ними прямые
    const out = []; for (let q = 0; q < 4; q++) for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      out.push({ cx: sx * (q === 0 || q === 3 ? 1 : -1), cz: sz * (q < 2 ? 1 : -1), c, s }); }
    out.push({ ...out[0] }); return out;
  }
  function loft(outline, prof, r, cap) {
    const P = [], N = [], I = [], m = prof.length;
    for (const o of outline) for (const q of prof) { P.push(o.cx + (r - q.o) * o.c, q.y, o.cz + (r - q.o) * o.s); N.push(o.c * q.n, q.u, o.s * q.n); }
    const v = i => new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    const tri = (a, b, c) => { const n = v(b).sub(v(a)).cross(v(c).sub(v(a))); if (n.lengthSq() < 1e-14) return; const k = n.dot(new THREE.Vector3(N[a * 3] + N[b * 3] + N[c * 3], N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1], N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2])); k > 0 ? I.push(a, b, c) : I.push(a, c, b); };
    for (let i = 0; i < outline.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; tri(a, b, a + 1); tri(b, b + 1, a + 1); }
    if (cap) { const z = P.length / 3; P.push(0, 0, 0); N.push(0, 1, 0); for (let i = 0; i < outline.length - 1; i++) tri(z, i * m, (i + 1) * m); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
  }
  const baseMats = {
    dark: new THREE.MeshStandardMaterial({ color: new THREE.Color(.020, .022, .020), roughness: .5, envMapIntensity: .6 }),
    steel: new THREE.MeshStandardMaterial({ color: new THREE.Color(.42, .43, .45), metalness: 1, roughness: .34, envMapIntensity: .8 }),
  };
  function build() {
    if (table) { scene.remove(table, base); table.geometry.dispose(); base.traverse(m => m.geometry?.dispose()); }
    const form = isTall ? O.tall : O.wide; T = O.T; B = form.B; S = form.S;
    const rr = Math.min(.026, T * .45), prof = [{ o: B, y: 0, n: 0, u: 1 }, { o: rr + .004, y: 0, n: 0, u: 1 }];
    for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI / 2; prof.push({ o: rr - rr * Math.sin(a), y: -rr + rr * Math.cos(a), n: Math.sin(a), u: Math.cos(a) }); }
    for (let k = 0; k <= 6; k++) { const a = Math.PI / 2 + k / 6 * Math.PI / 2; prof.push({ o: rr - rr * Math.sin(a), y: -T + rr + rr * Math.cos(a), n: Math.sin(a), u: Math.cos(a) }); }
    prof.push({ o: B * .8, y: -T, n: 0, u: -1 });
    table = new THREE.Mesh(loft(ring(B > .5 ? 40 : 14, ...S), prof, B, true), stone); table.castShadow = table.receiveShadow = true; scene.add(table);
    base = new THREE.Group(); scene.add(base); O.base === 'reeds' ? reeds() : frame3(O.base);
    U.uS.value.set(...S); U.uB.value = B; U.uStone.value = skinOf(id); U.uLod.value.set(...O.lod); U.uGain.value.set(...O.gain); U.uMark.value.setRGB(...O.mark, THREE.LinearSRGBColorSpace); U.uRaw.value.setRGB(...O.raw, THREE.LinearSRGBColorSpace);
    U.uMetal.value = O.metal; U.uGlow.value = O.glow; U.uTurn.value = isTall && (id === 'wood' || id === 'steel') ? 1 : 0; U.uFib.value = id === 'wood' ? 1 : 0;
    vase.visible = !isTall && O.props === 'vase'; bowls.visible = !isTall && O.props === 'bowls';
    windowPane.position.set(isTall ? -.42 : -.55, isTall ? 1.75 : 1.32, -2.7); windowPane.scale.setScalar(isTall ? 1.05 : .92);
    sun.position.set(-3.6, 4.4, -4.0); sun.target.position.set(isTall ? .05 : .15, 0, .1);
    box = { min: -.62, max: S[0] + B - .02 };
  }
  function frame3(kind) {                                 // простые ноги из брусков
    const X = S[0] + B, Z = S[1] + B, h = -FLOOR - T, put = (w, hh, d, x, y, z, m) => { const g = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); g.position.set(x, y, z); g.castShadow = g.receiveShadow = true; base.add(g); };
    if (kind === 'slabs') { for (const k of [-1, 1]) isTall ? put(X * 1.5, h, .13, 0, FLOOR + h / 2, k * Z * .62, wood) : put(.13, h, Z * 1.5, k * X * .72, FLOOR + h / 2, 0, wood); isTall ? put(.10, .12, Z * 1.24, 0, FLOOR + h * .55, 0, wood) : put(X * 1.44, .12, .10, 0, FLOOR + h * .55, 0, wood); }
    if (kind === 'island') { const n = isTall ? 3 : 5, w = (X * 2 - .10) / n; for (let i = 0; i < n; i++) put(w - .014, h - .12, Z * 2 - .12, -X + .05 + w * (i + .5), FLOOR + .10 + (h - .12) / 2, 0, wood); put(X * 2 - .2, .10, Z * 2 - .24, 0, FLOOR + .05, 0, baseMats.dark); put(X * 2 - .14, h - .1, Z * 2 - .16, 0, FLOOR + .10 + (h - .12) / 2, 0, baseMats.dark); }
    if (kind === 'legs') { for (const a of [-1, 1]) for (const b of [-1, 1]) put(.07, h, .07, a * (X - .09), FLOOR + h / 2, b * (Z - .09), baseMats.steel); put(X * 2 - .16, .035, Z * 2 - .16, 0, FLOOR + .28, 0, baseMats.dark); }
  }
  function reeds() {
    // ножка из ореховых полукруглых реек
    const bs = [S[0] * .55, S[1] * .55], br = B * .46, C0 = ring(24, ...bs), pts = []; let len = 0; const cum = [0];
    for (let i = 1; i < C0.length; i++) { len += Math.hypot(C0[i].cx + br * C0[i].c - C0[i - 1].cx - br * C0[i - 1].c, C0[i].cz + br * C0[i].s - C0[i - 1].cz - br * C0[i - 1].s); cum.push(len); }
    const nr = Math.round(len / .085), M = nr * 12;
    for (let k = 0; k <= M; k++) { const l = k / M * len; let i = 1; while (i < cum.length - 1 && cum[i] < l) i++; const f = clamp((l - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1])), a = C0[i - 1], b = C0[i];
      const c = mix(a.c, b.c, f), s = mix(a.s, b.s, f), bump = .034 * Math.sqrt(Math.abs(Math.sin(k / 12 * Math.PI))); pts.push([mix(a.cx, b.cx, f) + (br + bump) * c, mix(a.cz, b.cz, f) + (br + bump) * s, l]); }
    const P = [], UV = [], I = [], hs = [-T, FLOOR];
    for (const [x, z, l] of pts) hs.forEach((y, j) => { P.push(x, y, z); UV.push(l * .55 + Math.floor(l / len * nr) * .37, j * .6); });
    for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; I.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
    const nn = g.attributes.normal, k0 = 12; if (nn.getX(k0) * pts[6][0] + nn.getZ(k0) * pts[6][1] < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.setIndex(I); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, wood); m.castShadow = m.receiveShadow = true; base.add(m);
  }

  // ── ваза с веткой и чашка ──
  const vase = new THREE.Group(), bowls = new THREE.Group(); room.add(vase, bowls); {
    let props = vase;
    const lathe = (pts, mat, x, z, seg = 72) => { const c = new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))); const m = new THREE.Mesh(new THREE.LatheGeometry(c.getPoints(70), seg), mat); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; props.add(m); return m; };
    const clay = new THREE.MeshStandardMaterial({ color: new THREE.Color(.085, .075, .062), roughness: .62, side: THREE.DoubleSide });
    const china = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(.62, .58, .51), roughness: .32, clearcoat: .7, clearcoatRoughness: .12, side: THREE.DoubleSide });
    lathe([[.001, .004], [.10, .004], [.125, .02], [.19, .16], [.175, .29], [.085, .39], [.055, .45], [.068, .50], [.058, .495], [.045, .45], [.07, .38]], clay, -1.12, -.22);
    lathe([[.001, .012], [.06, .012], [.13, .022], [.150, .034], [.146, .038], [.12, .028], [.05, .02], [.001, .02]], china, -.80, .36);
    lathe([[.001, .024], [.042, .024], [.050, .032], [.074, .075], [.082, .125], [.078, .126], [.069, .078], [.045, .036], [.001, .034]], china, -.80, .36);
    const hnd = new THREE.Mesh(new THREE.TorusGeometry(.032, .008, 12, 32, 4.2), china); hnd.position.set(-.80 + .092 * Math.cos(.5), .082, .36 + .092 * Math.sin(.5)); hnd.rotation.set(0, -.5, -2.1); hnd.castShadow = true; props.add(hnd);
    const cof = new THREE.Mesh(new THREE.CircleGeometry(.074, 40), new THREE.MeshStandardMaterial({ color: new THREE.Color(.018, .007, .003), roughness: .12 })); cof.rotation.x = -Math.PI / 2; cof.position.set(-.80, .098, .36); props.add(cof);
    const twig = new THREE.MeshStandardMaterial({ color: new THREE.Color(.05, .032, .02), roughness: .9 });
    const lf = new THREE.Shape(); lf.moveTo(0, 0); lf.quadraticCurveTo(.022, .05, 0, .125); lf.quadraticCurveTo(-.022, .05, 0, 0);
    const lg = new THREE.ShapeGeometry(lf, 8); { const p = lg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -1.6 * p.getY(i) ** 2 + 4 * p.getX(i) ** 2); lg.computeVertexNormals(); }
    const leaf = new THREE.MeshStandardMaterial({ color: new THREE.Color(.085, .115, .062), roughness: .6, side: THREE.DoubleSide });
    let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, spots = [];
    for (const [ex, ey, ez] of [[-.42, 1.32, -.12], [.36, 1.40, -.22], [-.05, 1.55, .05], [.62, 1.08, .06], [-.66, .98, .08]]) {
      const c = new THREE.CatmullRomCurve3([[0, .36, 0], [ex * .18, .62, ez * .3], [ex * .52, mix(.62, ey, .55), ez * .7], [ex, ey, ez]].map(v => new THREE.Vector3(...v)));
      const m = new THREE.Mesh(new THREE.TubeGeometry(c, 30, .0055, 6), twig); m.position.set(-1.12, 0, -.22); m.castShadow = true; props.add(m);
      for (let k = 0; k < 17; k++) { const t = .32 + .68 * k / 16; spots.push([c.getPoint(t), c.getTangent(t), k % 2 ? 1 : -1]); }
    }
    const inst = new THREE.InstancedMesh(lg, leaf, spots.length), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();
    spots.forEach(([p, t, side], i) => { const d = t.clone().multiplyScalar(.75).add(new THREE.Vector3(side * (.5 + r() * .4), r() * .3, (r() - .5) * 1.1)).normalize(); q.setFromUnitVectors(up, d).multiply(new THREE.Quaternion().setFromAxisAngle(up, r() * 6.3)); M.compose(p.clone().add(new THREE.Vector3(-1.12, 0, -.22)), q, new THREE.Vector3().setScalar(.8 + r() * .6)); inst.setMatrixAt(i, M); });
    inst.castShadow = true; inst.frustumCulled = false; props.add(inst);
    props = bowls;
    for (let k = 0; k < 4; k++) lathe([[.001, .010], [.07, .010], [.082, .020], [.17, .070], [.222, .135], [.216, .137], [.160, .078], [.07, .030], [.001, .028]], china, -1.02, -.20).position.y = k * .034;
    lathe([[.001, .004], [.075, .004], [.092, .03], [.098, .20], [.088, .30], [.094, .335], [.086, .333], [.080, .30], [.088, .19], [.08, .04], [.001, .03]], clay, -.70, -.38);
  }

  // ── поднятый край плёнки ──
  const film = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 72, 160), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      uniform float uP, uLift, uTime, uB, uFlap; uniform vec2 uS; varying vec3 vW, vN; varying vec2 vF; varying float vS;
      void main(){
        float s = (position.x + .5) * uFlap, z = position.y * 2. * (uS.y + uB);
        float r = mix(1.6, .30, uLift) * mix(.62, 1., smoothstep(.16, .5, uFlap)) * (1. + .10 * sin(z * 2.1 + uTime * .7) + .05 * sin(z * 5. - uTime)), a = s / r;
        vec3 p = vec3(uP + r * sin(a), .002 + r * (1. - cos(a)), z);
        vW = p; vN = vec3(-sin(a), cos(a), .04 * cos(z * 2.1 + uTime * .7) * a); vF = vec2(uP + s, z); vS = s;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform float uP, uB, uLift, uFlap; uniform vec2 uS; varying vec3 vW, vN; varying vec2 vF; varying float vS; ${SDF}
      float pane(vec2 p, vec2 c, vec2 h, float s){ vec2 d = smoothstep(h + s, h - s, abs(p - c)); return d.x * d.y; }
      vec3 roomLight(vec3 d){
        vec3 c = mix(vec3(.02,.019,.016), vec3(.075,.08,.08), smoothstep(-.3,.9,d.y));
        if (d.z < -.02) { vec2 p = d.xy / -d.z; c += vec3(.72,.64,.53) * (pane(p, vec2(-.62,.75), vec2(.16,.62), .05) + pane(p, vec2(-.24,.75), vec2(.16,.62), .05)); }
        if (d.z > .02) { vec2 p = d.xy / d.z; c += vec3(1.5,1.0,.6) * pane(p, vec2(.9,.6), vec2(.28,.5), .22) + .35 * pane(p, vec2(-.7,.5), vec2(.14,1.2), .12); }
        c += vec3(.20,.18,.15) * smoothstep(.86,.99, dot(d, normalize(vec3(-.75,.62,-.25))));
        return c;
      }
      void main(){
        float d = sdf(vF); if (d > -.032 || vF.x > uS.x + uB) discard;
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N,V) < 0.) N = -N;
        float c = clamp(dot(N,V), 0., 1.), F = .05 + .95 * pow(1. - c, 4.2), up = smoothstep(.0, .10, vS);
        vec3 col = roomLight(reflect(-V, N)) * F * 1.9;
        float w = max(.0035, fwidth(vS) * .9), we = max(.0035, fwidth(d) * .9);
        float edge = smoothstep(uFlap - 2. * w, uFlap - w * .4, vS) + smoothstep(-.032 - 2. * we, -.032 - we * .4, d);
        col += clamp(edge, 0., 1.) * vec3(1.,.95,.84) * .62;
        float al = clamp(.035 + .30 * F + .35 * clamp(edge, 0., 1.), 0., .7) * up;
        gl_FragColor = vec4(col * up, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * up, al);
      }`,
  }));
  film.frustumCulled = false; film.renderOrder = 5; scene.add(film);

  // ── удар: два стальных шара и осколки ──
  const RB = .052, G = 7.2, DROP = .95, FALL = Math.sqrt(2 * (DROP - RB) / G);
  const steel = new THREE.MeshStandardMaterial({ color: new THREE.Color(.58, .59, .60), metalness: 1, roughness: .16, envMapIntensity: 1.25 });
  const balls = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(RB, 48, 32), steel); m.castShadow = true; m.visible = false; scene.add(m); return m; });
  const NC = 26, crumbs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .85, flatShading: true }), NC);
  crumbs.castShadow = crumbs.receiveShadow = true; crumbs.frustumCulled = false; crumbs.visible = false; scene.add(crumbs);
  const inside = (x, z) => Math.hypot(x - clamp(x, -S[0], S[0]), z - clamp(z, -S[1], S[1])) - B;
  const hitAt = x => ({ x, z: Math.abs(x) <= S[0] ? S[1] + B - .040 : S[1] + Math.sqrt(Math.max(0, (B - .040) ** 2 - (Math.abs(x) - S[0]) ** 2)) });
  let bits = [];
  function aimHit() {
    crumbs.material.color.setRGB(...O.raw.map(v => v * .7), THREE.LinearSRGBColorSpace); const d = .15, f = hitAt(goal - d), b = hitAt(goal + d); act.hit = [f, b];
    bits = Array.from({ length: NC }, (_, i) => { const a = Math.random() * 6.28, v = .25 + Math.random() * .75, big = i < 4;
      return { x: b.x, z: b.z + .01, vx: Math.cos(a) * v * .6, vz: Math.sin(a) * v * .55 + .22, vy: .7 + Math.random() * 1.1, r: (big ? .011 : .0035) + Math.random() * (big ? .007 : .004), s: Math.random() * 6, w: 6 + Math.random() * 14, f: .55 + Math.random() * .45 }; });
  }
  const mm = new THREE.Matrix4(), mq = new THREE.Quaternion(), me = new THREE.Euler(), mp = new THREE.Vector3(), ms = new THREE.Vector3();
  function impact(t) {                                    // t: секунды от начала падения
    const u = t - FALL, near = u < 2.2;
    balls.forEach((m, i) => { const h = act.hit[i], vy = i ? 1.55 : .95, vz = i ? .62 : .50;
      const y = u < 0 ? DROP - G * t * t / 2 : RB + vy * u - G * u * u / 2; m.position.set(h.x + (u > 0 ? (i ? .16 : -.10) * u : 0), y, h.z + Math.max(0, u) * vz); m.rotation.x = Math.max(0, u) * 9;
      m.visible = t > 0 && y > FLOOR - RB; });
    if (u >= 0) { U.uChip.value.set(act.hit[1].x, act.hit[1].z, id === 'wood' ? .050 : .056, act.seed); U.uDent.value.set(act.hit[0].x, act.hit[0].z, 1 - .45 * smooth(.1, 1.6, u)); }
    crumbs.visible = u > 0 && !O.metal;
    if (u > 0) { bits.forEach((c, i) => { const T0 = (c.vy + Math.sqrt(c.vy ** 2)) / G, ex = c.x + c.vx * T0, ez = c.z + c.vz * T0, lands = inside(ex, ez) < -.01 && Math.hypot(ex - act.hit[1].x, ez - act.hit[1].z) > .05, k = lands ? Math.min(u, T0) : u;
        const y = Math.max(lands ? c.r * .6 : -9, c.vy * k - G * k * k / 2 + c.r * .6); me.set(c.s + c.w * k, c.s * 2, c.w * k * .7); mq.setFromEuler(me);
        mm.compose(mp.set(c.x + c.vx * k, y, c.z + c.vz * k), mq, ms.set(c.r, c.r * c.f, c.r * .8)); crumbs.setMatrixAt(i, mm); }); crumbs.instanceMatrix.needsUpdate = true; }
    if (near) renderer.shadowMap.needsUpdate = true;
    return u > 0 ? Math.exp(-u * 9) * Math.sin(u * 60) * .006 : 0;
  }
  function clearHit() { U.uChip.value.z = 0; U.uDent.value.z = 0; crumbs.visible = false; balls.forEach(b => b.visible = false); renderer.shadowMap.needsUpdate = true; }

  // ── царапины ──
  const at = { x: 0, z: .3 };
  function draw(kind) {
    dx.globalCompositeOperation = 'source-over'; dx.fillStyle = '#000'; dx.fillRect(0, 0, 2048, 512); dx.globalCompositeOperation = 'lighter'; dx.lineCap = 'round';
    const R = Math.random, ph = R() * 6, curve = (x, o) => 256 + o + 46 * Math.sin(x / 2048 * 3.1 + ph) + 10 * Math.sin(x / 190 + ph);
    const line = (x0, x1, o, w, rgb, a, tilt = 0) => { for (let x = x0; x < x1; x += 12) { const k = (x - x0) / (x1 - x0), t = Math.min(1, Math.min(k, 1 - k) * 9);
      dx.strokeStyle = `rgba(${rgb},${(a * t * (.75 + .25 * R())).toFixed(3)})`; dx.lineWidth = w * (.35 + .65 * t); dx.beginPath(); dx.moveTo(x, curve(x, o + tilt * k)); dx.lineTo(x + 13, curve(x + 13, o + tilt * (k + 13 / (x1 - x0)))); dx.stroke(); } };
    if (kind === 'wine' || kind === 'water') {             // лужа: высота в синем канале, от края к середине
      const px = 2048 / U.uAt.value.z; for (const k of [-1, 1]) { const cx = 1024 + k * U.uGapX.value * px, f = [R() * 6, R() * 6, R() * 6];
        const blob = (x, y, r0, wob, n) => { dx.fillStyle = `rgba(0,0,${Math.ceil(255 / n)},1)`; for (let i = 0; i < n; i++) { const q = r0 * (1 - i / n); dx.beginPath(); for (let j = 0; j <= 60; j++) { const a = j / 60 * 6.2832, w = 1 + wob * (Math.sin(a * 2 + f[0]) + .6 * Math.sin(a * 3 + f[1]) + .3 * Math.sin(a * 5 + f[2])); dx.lineTo(x + Math.cos(a) * q * w, y + Math.sin(a) * q * w * .86); } dx.fill(); } };
        blob(cx, 256, isTall ? 200 : 232, .085, 48); for (let i = 0; i < 6; i++) { const a = R() * 6.28, d = 205 + R() * 50; blob(cx + Math.cos(a) * d * 1.05, 256 + Math.sin(a) * d * .82, 9 + R() * 20, .05, 12); } }
      return;
    }
    if (kind === 'deep') { line(150, 1900, 0, 13, '0,90,0', .8); line(150, 1900, 0, 6.5, '0,255,0', 1); return; }
    line(140, 1910, 0, 5.4, '255,0,0', 1); line(142, 1908, 5, 3, '255,0,0', .7); line(230, 1830, 11, 3.4, '255,0,0', .9, 12); line(180, 1700, -13, 2.0, '255,0,0', .7, -8); line(420, 1950, 27, 1.8, '255,0,0', .6, -20);
    for (let i = 0; i < 26; i++) { const x = 200 + R() * 1500; line(x, x + 90 + R() * 300, -60 + R() * 120, 1 + R(), '255,0,0', .18 + R() * .3, -20 + R() * 40); }
  }

  // ── вздувшийся шпон: бугор по форме лужи, гребни вдоль волокна ──
  const NB = 110, bulgeG = new THREE.PlaneGeometry(1, 1, NB, NB).rotateX(-Math.PI / 2), bulge = new THREE.Mesh(bulgeG, stone); bulge.visible = false; bulge.receiveShadow = true; bulge.frustumCulled = false; scene.add(bulge);
  function raise() {
    const { x: ax, y: az, z: aw, w: ah } = U.uAt.value, cx = ax + U.uGapX.value, w = aw * .46, px = dx.getImageData(0, 0, 2048, 512).data, P = bulgeG.attributes.position, ph = Math.random() * 6, turn = U.uTurn.value > .5;
    const wet = (x, z) => { const i = Math.round(((x - ax) / aw + .5) * 2047), j = Math.round(((z - az) / ah + .5) * 511); return i < 0 || j < 0 || i > 2047 || j > 511 ? 0 : px[(j * 2048 + i) * 4 + 2] / 255; };
    const M = NB + 1; let H = new Float32Array(M * M);
    for (let j = 0, n = 0; j < M; j++) for (let i = 0; i < M; i++, n++) H[n] = smooth(.34, .60, wet(cx + (i / NB - .5) * w, az + (j / NB - .5) * ah));
    const rx = Math.round(.016 / w * NB), rz = Math.round(.016 / ah * NB);   // края пологие: шпон отходит от основы пузырём, а не ступенькой
    const blur = (r, step) => { const o = new Float32Array(M * M); for (let n = 0; n < M * M; n++) { const at = step === 1 ? n % M : n / M | 0; let v = 0; for (let k = -r; k <= r; k++) if (at + k >= 0 && at + k < M) v += H[n + k * step]; o[n] = v / (2 * r + 1); } H = o; };
    for (let k = 0; k < 2; k++) { blur(rx, 1); blur(rz, M); }
    for (let j = 0, n = 0; j < M; j++) for (let i = 0; i < M; i++, n++) { const x = cx + (i / NB - .5) * w, z = az + (j / NB - .5) * ah, s = smooth(.12, .95, H[n]), g = turn ? z : x, c = turn ? x : z;
      P.setXYZ(n, x, s * (.019 + .0046 * Math.sin(c * 66 + ph + 1.1 * Math.sin(g * 8 + ph)) + .0013 * Math.sin(c * 150 + 1.8 * Math.sin(g * 11))), z); }
    P.needsUpdate = true; bulgeG.computeVertexNormals();
  }
  const swell = v => { U.uSwell.value = v; bulge.visible = v > .001 && U.uAqua.value === 3; bulge.scale.y = Math.max(v, .001); bulge.position.y = .0004; };

  // ── салфетки, струи вина, фломастеры ──
  const duo = make => [0, 1].map(() => { const m = make(); m.visible = false; m.traverse(o => { o.castShadow = o.receiveShadow = true; }); scene.add(m); return m; });
  const linen = new THREE.MeshStandardMaterial({ color: new THREE.Color(.52, .49, .43), roughness: .95, envMapIntensity: .3 });
  const clothG = new THREE.BoxGeometry(.20, .030, .27, 26, 3, 34); { const q = clothG.attributes.position;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), e = Math.min(1, (.10 - Math.abs(x)) * 30, (.135 - Math.abs(z)) * 30); q.setXYZ(i, x * (1 + .05 * Math.sin(z * 31)), y * (.45 + .55 * Math.max(0, e)) + (y > 0 ? .007 * Math.sin(x * 47 + z * 13) + .006 * Math.sin(z * 38 - x * 21) : 0), z * (1 + .04 * Math.sin(x * 40))); } clothG.computeVertexNormals(); }
  const cloths = duo(() => new THREE.Mesh(clothG, linen));
  const wineM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(.085, .002, .010), roughness: .08, clearcoat: 1, envMapIntensity: 1.4 });
  const waterM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(.62, .68, .70), roughness: .04, clearcoat: 1, envMapIntensity: 2.2, transparent: true, opacity: .5 });
  const jets = duo(() => new THREE.Mesh(new THREE.CylinderGeometry(.0125, .0065, 1, 20, 1).translate(0, .5, 0), wineM));
  const INKS = ['#e8502e', '#2456d6', '#1f9a4e'], inkC = INKS.map(c => new THREE.Color(c));
  const pens = duo(() => { const g = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: new THREE.Color(.72, .71, .68), roughness: .38 }), col = new THREE.MeshStandardMaterial({ roughness: .35 }); g.userData.col = col;
    const add = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; g.add(o); };
    add(new THREE.ConeGeometry(.0055, .016, 16).rotateX(Math.PI), col, .008); add(new THREE.CylinderGeometry(.013, .0055, .024, 24), col, .028); add(new THREE.CylinderGeometry(.0165, .0165, .19, 32), white, .135); add(new THREE.CylinderGeometry(.0168, .0168, .035, 32), col, .245);
    g.rotation.set(.42, 0, -.55); return g; });
  // детский рисунок: солнце, дом, трава. Точки в долях половины рисунка
  const strokes = []; {
    const arc = (cx, cy, rr, n = 40) => Array.from({ length: n + 3 }, (_, i) => [cx + rr * Math.cos(i / n * 6.283) * (1 + .05 * Math.sin(i * .7)), cy + rr * Math.sin(i / n * 6.283)]);
    strokes.push([0, arc(-.55, -.42, .20)]); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + .2; strokes.push([0, [[-.55 + .28 * Math.cos(a), -.42 + .28 * Math.sin(a)], [-.55 + .43 * Math.cos(a), -.42 + .43 * Math.sin(a)]]]); }
    strokes.push([1, [[-.02, -.12], [.0, .52], [.66, .50], [.64, -.13], [-.03, -.11]]], [1, [[-.14, -.09], [.31, -.62], [.79, -.12]]], [1, [[.22, .50], [.23, .16], [.42, .15], [.43, .50]]]);
    strokes.push([2, Array.from({ length: 34 }, (_, i) => [-.92 + i / 33 * 1.84, .66 + (i % 2 ? -.13 : .06) + .02 * Math.sin(i * 2.1)])]);
  }
  const path = []; for (const [c, pts] of strokes) pts.forEach(([x, y], i) => { const o = path.at(-1); if (!i) return path.push([x, y, c, 0]); const [ax, ay] = o, n = Math.max(1, Math.ceil(Math.hypot(x - ax, y - ay) / .035)); for (let k = 1; k <= n; k++) path.push([mix(ax, x, k / n), mix(ay, y, k / n), c, 1]); });
  let inkAt = 0;
  function doodle(k) {                                     // k: доля готового рисунка
    const px = 2048 / U.uAt.value.z, R0 = isTall ? .125 : .165, to = Math.floor(clamp(k) * (path.length - 1)); if (!inkAt) ix.clearRect(0, 0, 2048, 512);
    ix.lineWidth = isTall ? 17 : 12; ix.lineCap = ix.lineJoin = 'round';
    const X = (s, v) => 1024 + (s * U.uGapX.value + v * R0) * px, Y = v => 256 + v * R0 * px;
    const from = inkAt; for (; inkAt < to; inkAt++) { const a = path[inkAt], b = path[inkAt + 1]; if (!b[3]) continue; ix.strokeStyle = INKS[b[2]]; for (const s of [-1, 1]) { ix.beginPath(); ix.moveTo(X(s, a[0]), Y(a[1])); ix.lineTo(X(s, b[0]), Y(b[1])); ix.stroke(); } }
    if (from !== inkAt) ink.needsUpdate = true;
    const c = path[to]; pens.forEach((m, i) => { m.position.set(at.x + (i * 2 - 1) * U.uGapX.value + c[0] * R0, .001, at.z + c[1] * R0); m.userData.col.color.copy(inkC[c[2]]); });
  }
  const show = (set, v) => { for (const m of set) { if (m.visible !== v) renderer.shadowMap.needsUpdate = true; m.visible = v; } };
  function wipe(k) {                                       // салфетки проходят слева направо
    const on = k > 0 && k < 1, g = U.uGapX.value, w = isTall ? .20 : .235, x = mix(-w - .06, w + .02, smooth(.12, .88, k));
    U.uWipe.value = k <= 0 ? -9 : k >= 1 ? 9 : x; show(cloths, on); if (!on) return;
    cloths.forEach((m, i) => { m.position.set(at.x + (i * 2 - 1) * g + x, .014 + .30 * (1 - smooth(0, .14, k)) + .30 * smooth(.88, 1, k), at.z + .012 * Math.sin(k * 26)); m.rotation.set(0, .10 * Math.sin(k * 9), 0); m.scale.setScalar(isTall ? .86 : 1); }); renderer.shadowMap.needsUpdate = true;
  }
  function wine(a) {
    const u = a - 1.2; show(jets, u > 0 && u < 1.05);
    if (u > 0 && u < 1.05) { const top = u < .85 ? .95 : .95 * (1 - (u - .85) / .2), low = .95 * (1 - clamp(u / .16)); jets.forEach((m, i) => { m.position.set(at.x + (i * 2 - 1) * U.uGapX.value + .004 * Math.sin(u * 40), low, at.z); m.scale.set(1 + .08 * Math.sin(u * 50), Math.max(.001, top - low), 1); }); renderer.shadowMap.needsUpdate = true; }
    U.uWet.value = u < .16 ? 0 : 1 - Math.pow(1 - clamp((u - .16) / 1.35), 2.4); U.uSoak.value = smooth(.8, 2.3, u); wipe((a - 3.5) / 1.35); swell(U.uAqua.value > 1.5 ? smooth(4.1, 5.9, a) : 0);
  }
  function pen(a) { const k = (a - 1.25) / 2.3; U.uPen.value = 1; if (k < 1.1) doodle(k); show(pens, k > 0 && k < 1); if (k > 0 && k < 1) renderer.shadowMap.needsUpdate = true; wipe((a - 4.0) / 1.35); }
  function clean() { clearHit(); U.uRev.value = U.uWet.value = U.uSoak.value = U.uPen.value = 0; swell(0); U.uWipe.value = -9; inkAt = 0; show(cloths, false); show(jets, false); show(pens, false); }

  // ── состояние ──
  const t0 = performance.now(), now = () => (performance.now() - t0) / 1000;
  const END = { fine: 6.4, chip: 5.2, wine: 6.4, pen: 7.0, water: 8.2 };        // сколько секунд показываем вблизи
  let p = -.62, goal = -.62, act = null, zoom = 0, touched = false, intro = null, last = 0, wob = 0, shake = 0, btn = [];
  const tags = [...document.querySelectorAll('.tag')], grip = $('.grip'), tabs = $('.tabs'), tries = $('.try'), go = $('.btn');
  const say = (a = '', b = '') => { tags[0].lastElementChild.textContent = a; tags[1].lastElementChild.textContent = b; };
  const mid = () => isTall ? .0 : .34;
  const light = () => btn.forEach(b => b.setAttribute('aria-pressed', b.dataset.do === act?.kind));
  function scratch(kind, mine) {
    if (mine) { touched = true; intro = null; }
    const m = mid(); if (goal < m - .35 || goal > m + .30) goal = m;       // по обе стороны границы должно быть место
    clean(); say(); act = { kind, t: now(), drawn: false, z0: zoom, seed: Math.random() * 40 }; at.x = goal;
    if (kind === 'chip') { aimHit(); at.z = act.hit[1].z - .04; } else at.z = (isTall ? .28 : .22) + (Math.random() - .5) * .08;
    light();
    if (calm) { p = goal; finish(); frame(now()); }
  }
  function begin() {
    act.drawn = true; U.uCut.value = goal; U.uHeal.value = 0; if (act.kind === 'chip') return;
    U.uAqua.value = act.kind === 'water' ? { marble: 2, wood: 3 }[id] ?? 1 : 0; for (const j of jets) j.material = act.kind === 'water' ? waterM : wineM;
    U.uAt.value.set(at.x, at.z, isTall ? 1.15 : DW, isTall ? .2875 : DH); U.uGapX.value = isTall ? .235 : .37;
    draw(act.kind); decal.needsUpdate = true; if (U.uAqua.value === 3) raise();
  }
  function tell(a) {
    const done = { fine: 5.0, chip: 1.75 + FALL, wine: 4.8, pen: 5.3, water: U.uAqua.value > 1.5 ? 5.5 : 4.8 }[act.kind];
    if (a > done) say(...(O.own?.[act.kind] ?? RESULT[act.kind])); else if (act.kind === 'fine' && a > 2.5) say('затягивается', 'царапина осталась');
  }
  function play(a) {                                       // состояние повреждения на секунде a
    const k = act.kind; if (k === 'chip') shake = impact(a - 1.25); else if (k === 'wine' || k === 'water') wine(a); else if (k === 'pen') pen(a);
    else { U.uRev.value = smooth(1.2, 2.1, a) * 1.02; if (k === 'fine') U.uHeal.value = clamp((a - 2.8) / 2.1); }
    tell(a);
  }
  function finish() { if (!act) return; if (!act.drawn) begin(); if (act.kind === 'pen') doodle(1); play(99); shake = 0; act = null; light(); }

  // ── смена предмета: старый кадр тает, под ним уже новый ──
  const ghost = document.createElement('canvas'); ghost.className = 'ghost'; renderer.domElement.after(ghost);
  function setObject(next, mine) {
    if (mine) touched = true;
    if (table && next !== id) { frame(now()); ghost.width = renderer.domElement.width; ghost.height = renderer.domElement.height; ghost.getContext('2d').drawImage(renderer.domElement, 0, 0);
      ghost.style.transition = 'none'; ghost.style.opacity = 1; ghost.offsetWidth; ghost.style.transition = ''; ghost.style.opacity = 0; }
    id = next; O = OBJECTS[id]; act = null; zoom = 0; clean(); say(); build(); renderer.shadowMap.needsUpdate = true; look.set(0, 0);
    p = goal = calm ? mid() : box.min; intro = calm ? null : { t: now(), k: 0 };
    go.href = 'https://wa.me/77756604096?text=' + encodeURIComponent(`Здравствуйте! Хочу узнать цену плёнки. Что защитить: ${O.wa}.`);
    [...tabs.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id));
    tries.replaceChildren(...O.do.map(k => { const b = document.createElement('button'); b.type = 'button'; b.dataset.do = k; b.textContent = DAMAGE[k]; b.onclick = () => scratch(k, true); return b; })); btn = [...tries.children]; light();
    if (calm) frame(now());
  }
  tabs.append(...ORDER.map(k => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = k; b.innerHTML = OBJECTS[k].tab; b.onclick = () => setObject(k, true); return b; }));

  function step(t) {
    const dt = clamp(t - last, 0, .05); last = t; U.uTime.value = calm ? 0 : t;
    if (intro) {                                           // показать самим: плёнка легла, потом первое повреждение
      const u = t - intro.t; if (intro.k === 0 && u > .55) { goal = mid(); intro.k = 1; }
      if (intro.k === 1 && u > 2.0) { intro.k = 2; scratch(O.first); }
    }
    const v = p; p = calm ? goal : p + (goal - p) * (1 - Math.exp(-dt * (drag ? 22 : 3.4)));
    wob = mix(wob, clamp(Math.abs(p - v) / Math.max(dt, .001) * .25), .1);
    U.uP.value = p; U.uLift.value = clamp((box.max + .02 - p) / .3) * (1 - .25 * wob);
    let z = 0, next = null; shake = 0;
    if (act) {
      const a = t - act.t, end = END[act.kind]; if (a > 1.1 && !act.drawn) begin(); if (act.drawn) play(a);
      z = mix(act.z0, 1, smooth(.1, 1.3, a)) * (1 - smooth(end, end + 1.6, a));
      if (!touched && a > end - .3) next = ORDER[(ORDER.indexOf(id) + 1) % ORDER.length];     // никто не трогает: следующий предмет
      if (a > end + 1.7) { act = null; light(); }
    }
    zoom = act ? z : zoom * Math.exp(-dt * 4); U.uFlap.value = mix(FLAP, .17, zoom);
    return next;
  }

  // ── управление: палец вбок двигает плёнку, вверх и вниз листает страницу ──
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2(), look = new THREE.Vector2(), aim = new THREE.Vector2();
  let drag = null;
  const worldX = e => { const r = stage.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (dragY - r.top) / r.height * 2); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hit) ? hit.x : 0; };
  let dragY = 0;
  const set = x => { goal = clamp(x, box.min, box.max); };
  stage.addEventListener('pointerdown', e => {
    if (e.button) return; const r = stage.getBoundingClientRect(); dragY = r.top + r.height * .6; touched = true; intro = null;
    drag = { id: e.pointerId, x: worldX(e), p: goal, sx: e.clientX, on: false };
  });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') aim.set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5);
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on && Math.abs(e.clientX - drag.sx) > 5) { drag.on = true; stage.classList.add('drag'); if (act) { finish(); } }
    if (drag.on) set(drag.p + worldX(e) - drag.x);
  }, { passive: true });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { drag = null; stage.classList.remove('drag'); });
  grip.addEventListener('keydown', e => { const d = { ArrowLeft: -.1, ArrowDown: -.1, ArrowRight: .1, ArrowUp: .1 }[e.key]; if (d) { e.preventDefault(); touched = true; intro = null; if (act) finish(); set(goal + d); if (calm) frame(now()); } });

  // ── кадр ──
  let vw = 1, vh = 1, running = false, visible = true;
  let closeEdge = false, switching = false; const focP = new THREE.Vector3(), focA = new THREE.Vector3();
  const A = new THREE.Vector3(), C = new THREE.Vector3(), v3 = new THREE.Vector3(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  const project = (x, y, z) => { v3.set(x, y, z).project(camera); return [(v3.x + 1) / 2 * vw, (1 - v3.y) / 2 * vh]; };
  function frame(t) {
    const next = step(t); look.lerp(aim, .05); const V = view(), sway = calm ? 0 : Math.sin(t * .25) * .05;
    C.set(...V.pos); C.x += look.x * .5 + sway; C.y -= look.y * .25; A.set(...V.at);
    const off = act?.kind === 'chip' || closeEdge ? V.edge : V.near; if (act) closeEdge = act.kind === 'chip';
    v3.set(at.x + off[0], off[1], at.z + off[2]); if (zoom < .02) { focP.copy(v3); focA.set(at.x, 0, at.z); } else { focP.lerp(v3, .09); focA.lerp(v3.set(at.x, 0, at.z), .09); }
    const k = zoom * (isTall ? closeEdge || act?.kind === 'fine' ? .62 : .5 : 1);          // телефон: наезжаем вполовину, чтобы край стола оставался в кадре
    if (zoom > .001) { C.lerp(focP, k); A.lerp(focA, k); C.y += shake; A.y += shake; }
    camera.position.copy(C); camera.up.set(0, 1, 0); camera.lookAt(A); camera.updateMatrixWorld();
    // отражение комнаты в столешнице
    mirror.position.set(C.x, -C.y, C.z); mirror.up.set(0, -1, 0); mirror.lookAt(A.x, -A.y, A.z); mirror.updateMatrixWorld(); mirror.projectionMatrix.copy(camera.projectionMatrix); mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    U.uReflM.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
    table.visible = base.visible = film.visible = floor.visible = bulge.visible = false; windowPane.visible = true;
    const seen = balls.map(b => b.visible); balls.forEach(b => { if (b.position.y < 0) b.visible = false; });
    renderer.setRenderTarget(refl); renderer.render(scene, mirror); renderer.setRenderTarget(null);
    table.visible = base.visible = film.visible = floor.visible = true; swell(U.uSwell.value); windowPane.visible = false; balls.forEach((b, i) => b.visible = seen[i]);
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, camera);
    // подписи и ручка
    const front = S[1] + Math.sqrt(Math.max(0, B * B - Math.max(0, Math.abs(p) - S[0]) ** 2));
    const [gx, gy] = project(p, -.02, front); grip.style.transform = `translate(${clamp(gx, 34, vw - 34).toFixed(1)}px,${Math.min(gy, vh - 40).toFixed(1)}px)`; grip.classList.toggle('off', zoom > .25); stage.style.setProperty('--near', zoom.toFixed(3)); stage.classList.toggle('close', zoom > .3);
    grip.setAttribute('aria-valuenow', Math.round((p - box.min) / (box.max - box.min) * 100));
    // подписи: по бокам ручки, при наезде рядом с царапиной
    const near = zoom > .3, tz = at.z + (closeEdge ? .20 : isTall ? .44 : .26), gap = isTall ? .10 : .07;
    const [ax, ay] = near ? project(p - gap, 0, tz) : [gx - 38, gy - 18], [bx, by] = near ? project(p + gap, 0, tz) : [gx + 38, gy - 18];
    const hs = i => near ? 0 : (tags[i].offsetHeight - 36) / 2;
    tags[0].style.transform = `translate(${Math.max(10, ax - tags[0].offsetWidth).toFixed(1)}px,${(ay - hs(0)).toFixed(1)}px)`; tags[0].style.textAlign = 'right';
    tags[1].style.transform = `translate(${Math.min(vw - tags[1].offsetWidth - 10, bx).toFixed(1)}px,${(by - hs(1)).toFixed(1)}px)`;
    tags[0].classList.toggle('off', !near && ax - tags[0].offsetWidth < (isTall ? 4 : vw * .36)); tags[1].classList.toggle('off', !near && bx + tags[1].offsetWidth > vw - 4 || p > box.max - .05);
    if (next && !switching) { switching = true; setObject(next); switching = false; }
  }
  function resize() {
    vw = stage.clientWidth; vh = stage.clientHeight; if (!vw || !vh) return;
    if (tall() !== isTall || !table) { isTall = tall(); build(); renderer.shadowMap.needsUpdate = true; p = clamp(p, box.min, box.max); }
    const pr = Math.min(devicePixelRatio, lite ? 2 : 1.75); renderer.setPixelRatio(pr); renderer.setSize(vw, vh, false);
    const rh = lite ? 448 : 800; refl.setSize(Math.round(rh * vw / vh), rh); U.uMax.value = Math.log2(rh);
    const V = view(), fit = isTall ? Math.max(1, .84 / (vw / vh)) : 1;   // узкий кадр: отъезжаем, чтобы стол помещался целиком
    camera.fov = 2 * Math.atan(Math.tan(V.fov * Math.PI / 360) * fit) * 180 / Math.PI; camera.aspect = vw / vh; camera.setViewOffset(vw, vh, -V.shift * vw, isTall ? -.075 * vh : 0, vw, vh); camera.updateProjectionMatrix();
    if (!running) frame(now());
  }
  function loop() { if (!running) return; frame(now()); requestAnimationFrame(loop); }
  function sync() { const on = visible && !document.hidden && !calm; if (on && !running) { running = true; requestAnimationFrame(loop); } else if (!on) running = false; }
  new IntersectionObserver(e => { visible = e[0].isIntersecting; sync(); }).observe(stage);
  document.addEventListener('visibilitychange', sync);
  isTall = tall(); setObject(id); resize(); new ResizeObserver(resize).observe(stage); frame(now()); sync(); root.classList.add('ready');
  if (!calm) ORDER.filter(k => k !== id).forEach((k, i) => setTimeout(() => skinOf(k), 250 + i * 260));   // остальные материалы готовим заранее
  window.demo = { frame: () => frame(now()), obj: k => setObject(k, true), set: x => { touched = true; goal = x; }, scratch: k => scratch(k, true), info: () => ({ id, p, goal, zoom, isTall, box, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }) };
}
