// Предметы. Добавить новый: форма, материал, чем его портят и слово для заголовка.
// S: половины прямых участков столешницы [вбок, вглубь], B: радиус угла, T: толщина. Размер стола = 2·(S + B).
// lod: размытость отражений [без плёнки, с плёнкой]; gain: сила отражений там же.
// do: чем портим. fine мелкая царапина, chip скол, wine вино, pen фломастер, water вода. first: что показать первым. own: свои подписи.
const ALL = ['fine', 'chip', 'wine', 'pen', 'water'];
export const OBJECTS = {
  marble: {
    tab: 'Мрамор', wa: 'мраморный стол', first: 'fine', do: ALL, own: { water: ['вытерлось насухо', 'водный камень остался'] },
    wide: { S: [.78, 0], B: .80 }, tall: { S: [0, .36], B: .80 }, T: .085, base: 'reeds', props: 'vase',
    lod: [.40, .10], gain: [1.15, 1.75], mark: [.13, .10, .09], raw: [.74, .68, .60], metal: 0, glow: .30,
  },
  wood: {
    tab: 'Шпон', wa: 'стол из шпона', first: 'wine', do: ALL, own: { water: ['вытерлось насухо', 'шпон вздулся'] },
    wide: { S: [1.30, .52], B: .16 }, tall: { S: [.62, .82], B: .16 }, T: .075, base: 'slabs', props: 'vase',
    lod: [.62, .42], gain: [.75, 1.0], mark: [.50, .34, .20], raw: [.52, .33, .17], metal: 0, glow: .10,
  },
  stone: {
    tab: 'Иск<i>усственный</i><s>.</s> камень', wa: 'поверхность из искусственного камня', first: 'chip', do: ALL,
    wide: { S: [1.38, .58], B: .05 }, tall: { S: [.70, .90], B: .05 }, T: .055, base: 'island', props: 'bowls',
    lod: [.36, .10], gain: [1.15, 1.7], mark: [.10, .10, .09], raw: [.60, .58, .54], metal: 0, glow: .16,
  },
  mdf: {
    tab: 'МДФ', wa: 'мебель из МДФ', first: 'pen', do: ALL,
    wide: { S: [1.18, .40], B: .30 }, tall: { S: [.50, .72], B: .30 }, T: .060, base: 'slabs', props: 'vase',
    lod: [.42, .10], gain: [1.0, 1.6], mark: [.62, .62, .56], raw: [.46, .33, .20], metal: 0, glow: .10,
  },
  steel: {
    tab: 'Сталь', wa: 'стальной стол', first: 'water', do: ALL, own: { chip: ['плёнка смягчила удар', 'вмятина осталась'] },
    wide: { S: [1.40, .54], B: .04 }, tall: { S: [.70, .88], B: .04 }, T: .050, base: 'legs', props: 'bowls',
    lod: [.60, .44], gain: [1.0, 1.0], mark: [.86, .88, .90], raw: [.7, .7, .7], metal: 1, glow: 0,
  },
};
export const ORDER = ['marble', 'wood', 'stone', 'mdf', 'steel'];
export const DAMAGE = { fine: 'Царапина', chip: 'Скол', wine: 'Вино', pen: 'Фломастер', water: 'Вода' };
// Что подписать, когда всё произошло: [с плёнкой, без плёнки].
export const RESULT = {
  fine: ['мелкой не видно', 'царапина осталась'], water: ['вытерлось насухо', 'развод остался'],
  chip: ['плёнка смягчила удар', 'скол остался'], wine: ['стёрлось начисто', 'пятно въелось'], pen: ['стёрлось начисто', 'след остался'],
};

// Рисунок материалов: программа для видеокарты, один раз пишет текстуру. p в единицах сцены.
export const SURFACE = {
  marble: null,                                             // лежит в scene.js
  wood: /* glsl */`
    void main(){
      vec2 p = (vUv - .5) * 3.2; float row = floor(p.y / .235), f = fract(p.y / .235), id = hash(vec2(row, 7.));
      float x = p.x + id * 13., y = (f - .5) * .235;
      float seg = floor(x / 2.6), k = hash(vec2(seg, row));
      vec2 q = vec2(x * .55, y * 5.5 + k * 40.);
      float bend = fbm(q * vec2(1.3, .5) + k * 9.) - .5, arch = y * 13. + 5. * bend + .55 * pow(x * .7 - seg * 1.8 - .9, 2.) * sign(k - .5);
      float ring = abs(fract(arch + k * 3.) - .5) * 2.;
      float fine = noise(vec2(x * 5., p.y * 260.)), pore = smoothstep(.70, .86, noise(vec2(x * 16., p.y * 420.)));
      vec3 c = mix(vec3(.150, .076, .034), vec3(.285, .160, .080), .30 + .70 * smoothstep(.0, .9, ring));
      c *= .74 + .50 * k; c *= .84 + .28 * fine; c = mix(c, c * .42, pore * (.35 + .5 * (1. - ring)));
      c *= .90 + .22 * fbm(p * 2.3 + 3.);
      float gap = min(f, 1. - f) * .235; c *= mix(.30, 1., smoothstep(.0, .0028, gap));
      gl_FragColor = vec4(sqrt(c), 1.); }`,
  stone: /* glsl */`
    void main(){                                            // кварцевый агломерат: ровная основа и зёрна разного размера
      vec2 p = vUv * 3.2; float cloud = fbm(p * 1.3 + 4.); vec3 c = mix(vec3(.300, .288, .262), vec3(.370, .356, .326), cloud);
      float a = noise(p * 46.), b = noise(p * 46. + 71.), d = noise(p * 120. + 13.), e = noise(p * 120. + 90.);
      c = mix(c, vec3(.090, .084, .076), .85 * smoothstep(.74, .80, a)); c = mix(c, vec3(.660, .640, .600), .90 * smoothstep(.75, .81, b));
      c = mix(c, vec3(.170, .150, .125), .65 * smoothstep(.72, .80, d)); c = mix(c, vec3(.560, .540, .500), .60 * smoothstep(.72, .80, e));
      c *= .93 + .14 * noise(p * 300.); gl_FragColor = vec4(sqrt(c), 1.); }`,
  mdf: /* glsl */`
    void main(){                                            // крашеный МДФ: ровная эмаль, рисунка почти нет
      vec2 p = vUv * 3.2; vec3 c = vec3(.150, .185, .150) * (.95 + .10 * fbm(p * 1.1)) * (.985 + .03 * noise(p * 210.));
      gl_FragColor = vec4(sqrt(c), 1.); }`,
  steel: /* glsl */`
    void main(){
      vec2 p = vUv * 3.2; float a = noise(vec2(p.x * 1.6, p.y * 420.)), b = noise(vec2(p.x * 5. + 9., p.y * 900.)), c = noise(vec2(p.x * .5, p.y * 120.));
      float v = .27 * (.80 + .20 * a + .13 * b + .09 * c) * (.94 + .12 * fbm(p * 1.2)); gl_FragColor = vec4(sqrt(vec3(v * .97, v * .995, v * 1.02)), 1.); }`,
};
