import * as THREE from './vendor/three.module.min.js';

// Coordinates in metres. The three chapter stops lie on the same camera path.
export const chapters = [0.025, 0.71, 0.93];

export function createFlight(host) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9d8f2);
  scene.fog = new THREE.Fog(0xe4eff4, 25, 82);
  const camera = new THREE.PerspectiveCamera(54, 1, .06, 110);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  let seed = 173;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function surfaceTexture(kind, repeats = 1) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d');
    const pixels = context.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      const grain = random() - .5;
      for (let x = 0; x < 256; x++) {
        const noise = random() - .5;
        const cloud = Math.sin(x * .11 + y * .025) * Math.sin(y * .071 - x * .027);
        const shade = kind === 'brushed' ? 188 + grain * 29 + noise * 21
          : 179 + cloud * (kind === 'concrete' ? 12 : 30) + noise * (kind === 'concrete' ? 25 : 62);
        const index = (y * 256 + x) * 4;
        pixels.data.set([shade, shade, shade, 255], index);
      }
    }
    context.putImageData(pixels, 0, 0);
    if (kind === 'brushed') {
      context.strokeStyle = '#ffffff38';
      for (let i = 0; i < 80; i++) {
        const x = random() * 256;
        const y = random() * 256;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + 4 + random() * 44, y);
        context.stroke();
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeats, repeats);
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  const reflectionRoom = new THREE.Scene();
  reflectionRoom.background = new THREE.Color(0x687b82);
  for (const [x, y, z, w, h, d, intensity] of [
    [0, 6, 0, 8, .10, 4, 3.2], [-5, 1, 0, .10, 4, 7, 2.5],
    [5, 2, 0, .10, 2, 7, 1.55], [0, 1.5, 6, 6, 2, .10, 1.45]
  ]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe4f6ff).multiplyScalar(intensity) }));
    panel.position.set(x, y, z);
    reflectionRoom.add(panel);
  }
  const reflections = new THREE.PMREMGenerator(renderer);
  scene.environment = reflections.fromScene(reflectionRoom, .045).texture;
  scene.environmentIntensity = .72;
  reflections.dispose();
  reflectionRoom.traverse(item => {
    item.geometry?.dispose();
    item.material?.dispose();
  });

  const material = (color, metalness = 0, roughness = .62) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const shell = material(0xd0dce1);
  const floor = material(0x9ca9aa, .08, .68);
  floor.map = floor.roughnessMap = surfaceTexture('concrete', 12);
  const beam = material(0x415c6b, .28);
  const steel = material(0xafbabe, .72, .29);
  steel.roughnessMap = surfaceTexture('brushed');
  steel.bumpMap = steel.roughnessMap;
  steel.bumpScale = .017;
  const grating = steel.clone();
  grating.side = THREE.DoubleSide;
  const white = material(0xf3f7f5);
  const blue = material(0x396775, .24, .45);
  blue.roughnessMap = surfaceTexture('cast', 2);
  blue.bumpMap = blue.roughnessMap;
  blue.bumpScale = .029;
  const amber = material(0xc98938, .20);
  const dark = material(0x29414a);
  const light = new THREE.MeshBasicMaterial({ color: 0xf2fbff });
  const glass = new THREE.MeshStandardMaterial({ color: 0xa2d5e7, roughness: .23, transparent: true, opacity: .30, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(88, 30, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 skyDirection;
      void main() {
        skyDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 skyDirection;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
          mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      void main() {
        vec3 direction = normalize(skyDirection);
        float horizon = smoothstep(0.0, .56, direction.y);
        vec3 color = mix(vec3(.77,.86,.92), vec3(.33,.57,.79), horizon);
        vec2 p = direction.xz / max(.14, direction.y) * 2.4 + vec2(4.0, 3.0);
        float clouds = noise(p)*.57 + noise(p*2.15)*.27 + noise(p*4.75)*.11 + noise(p*9.5)*.05;
        float wisps = smoothstep(.49, .71, clouds) * smoothstep(.05,.21,direction.y);
        gl_FragColor = vec4(mix(color, vec3(.94,.97,.99), wisps*.84), 1.0);
        #include <colorspace_fragment>
      }
    `
  }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  function mesh(geometry, surface, x, y, z, parent = scene) {
    const item = new THREE.Mesh(geometry, surface);
    item.position.set(x, y, z);
    parent.add(item);
    return item;
  }

  function box(x, y, z, w, h, d, surface, parent = scene) {
    return mesh(new THREE.BoxGeometry(w, h, d), surface, x, y, z, parent);
  }

  function pipe(start, end, radius, surface) {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const axis = b.clone().sub(a);
    const mid = a.addScaledVector(axis, .5);
    const body = mesh(new THREE.CylinderGeometry(radius, radius, axis.length(), 20), surface, ...mid);
    body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
    return body;
  }

  function wallOpening(z, clearWidth, clearHeight, glazed) {
    const side = (16 - clearWidth) / 2;
    for (const sign of [-1, 1]) {
      const x = sign * (clearWidth + side) / 2;
      box(x, .48, z, side, .96, .24, beam);
      box(x, (clearHeight + .96) / 2, z, side, clearHeight - .96, .14, glazed ? glass : shell);
      box(sign * clearWidth / 2, clearHeight / 2, z, .24, clearHeight, .44, steel);
    }
    box(0, clearHeight + .16, z, 16, .32, .44, beam);
  }

  scene.add(new THREE.HemisphereLight(0xe4f6ff, 0x616d70, 1.65));
  const sun = new THREE.DirectionalLight(0xfff1de, 2.45);
  sun.position.set(-20, 32, 63);
  sun.target.position.set(6, 0, 37);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 24, bottom: -24, near: .5, far: 90 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .038;
  sun.shadow.bias = -.00012;
  scene.add(sun, sun.target);
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 96;
  const shadowContext = shadowCanvas.getContext('2d');
  const fade = shadowContext.createRadialGradient(48, 48, 9, 48, 48, 47);
  fade.addColorStop(0, '#24343bc2');
  fade.addColorStop(.58, '#24343b68');
  fade.addColorStop(1, '#24343b00');
  shadowContext.fillStyle = fade;
  shadowContext.fillRect(0, 0, 96, 96);
  const shadow = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  function contact(x, y, z, width, length) {
    mesh(new THREE.PlaneGeometry(width, length), shadow, x, y, z).rotation.x = -Math.PI / 2;
  }
  for (const z of [4, -11, -27, -39]) {
    const fill = new THREE.PointLight(0xe9f8ff, 64, 21, 2);
    fill.position.set(1, 6.5, z);
    scene.add(fill);
  }

  box(0, -.22, -13, 16, .42, 70, floor);
  box(0, 8.15, -13, 16, .2, 70, shell);
  box(0, 4, -47, 16, 8, .35, shell);
  for (const side of [-1, 1]) {
    box(side * 8, 1.16, -13, .3, 2.3, 70, shell);
    box(side * 7.98, 5.2, -13, .24, 5.7, 70, glass);
    box(side * 2.6, .003, -12, .09, .014, 67, white);
    box(side * 6.6, .005, -12, .07, .014, 67, amber);
    for (let z = 18; z >= -45; z -= 4.5) {
      box(side * 7.75, 4, z, .42, 8, .40, beam);
      box(side * 7.45, .26, z, .75, .52, .75, steel);
      box(side * 7.72, 4.1, z, .22, .10, 4.5, beam);
      box(side * 3.8, 7.98, z - 1.7, 2.35, .06, 2.7, light);
    }
  }
  for (let z = 18; z >= -45; z -= 4.5) {
    box(0, 7.61, z, 16, .34, .35, beam);
    box(0, -.004, z, 15, .012, .025, dark);
  }
  wallOpening(-8, 6.4, 4.8, true);
  wallOpening(-21, 6.4, 4.8, true);

  // The outdoor plant and the hall share the same ground and entrance.
  const yardStart = scene.children.length;
  const yard = box(2, -.25, 43, 76, .46, 44, floor);
  const asphalt = material(0x758080, .03, .86);
  asphalt.map = surfaceTexture('concrete', 14);
  const grass = material(0x62775b, 0, .94);
  grass.map = surfaceTexture('concrete', 18);
  const cladding = material(0xa6b8bf, .23, .63);
  const windowFrame = material(0x42545d, .25);
  const windowPane = material(0x7296a5, .48, .29);
  box(0, -.45, 37, 143, .46, 111, grass);
  box(31, -.056, 43, 9.2, .08, 34, asphalt);
  box(26.0, .053, 43, .22, .13, 34, shell);
  box(36.0, .053, 43, .22, .13, 34, shell);
  for (let z = 29; z <= 57; z += 4) {
    box(31, -.009, z, .10, .016, 1.65, white);
  }
  for (let z = 24; z <= 57; z += 4.5) {
    box(16, -.013, z, 22, .012, .023, beam);
  }

  function serviceBuilding(x, z, w, depth, height) {
    box(x, height / 2, z, w, height, depth, cladding);
    box(x, height + .14, z, w + .42, .28, depth + .4, beam);
    const front = z + depth / 2;
    box(x, .35, front + .036, w, .71, .10, beam);
    box(x, height - 1.45, front + .059, w - .6, 1.18, .12, windowFrame);
    const bays = Math.floor(w / 2.2);
    for (let i = 0; i < bays; i++) {
      const position = x - w / 2 + (i + .5) * w / bays;
      box(position, height - 1.45, front + .127, w / bays - .22, .93, .052, windowPane);
      box(position + .27, height - 2.9, front + .063, 1.05, .58, .08, steel);
    }
    for (const offset of [-.29, .28]) {
      box(x + w * offset, 1.15, front + .115, 2.35, 2.30, .16, beam);
      box(x + w * offset, 2.43, front + .51, 2.65, .12, .95, steel);
    }
  }
  serviceBuilding(25, 12, 19, 9, 6.15);
  serviceBuilding(43, 13, 13, 9, 4.8);
  serviceBuilding(-17, 15, 13, 8, 5.2);

  const treePalette = [0x526d57, 0x607a63, 0x435f53, 0x718365].map(color => new THREE.Color(color));
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), material(0xffffff), 63);
  const crown = new THREE.Object3D();
  for (let i = 0; i < trees.count; i++) {
    const cluster = Math.floor(i / 21);
    const count = i % 21;
    const x = [-34, 16, 43][cluster] + count * [1.06, 1.42, 1.19][cluster];
    const z = [4, -1, 9][cluster] + random() * 4;
    const width = .77 + random() * .70;
    const height = 1.1 + random() * .96;
    crown.position.set(x, height * .8, z);
    crown.scale.set(width, height, width * .9);
    crown.rotation.y = random() * Math.PI;
    crown.updateMatrix();
    trees.setMatrixAt(i, crown.matrix);
    trees.setColorAt(i, treePalette[i % treePalette.length]);
  }
  scene.add(trees);
  box(0, .009, 38, .11, .018, 33, white);
  wallOpening(21.3, 5.7, 5.3, false);
  box(0, 6.68, 21.3, 16, 2.45, .35, shell);
  box(0, 5.32, 22.05, 6.65, .20, 1.65, beam);
  for (const x of [-3.02, 3.02]) box(x, 2.53, 21.86, .28, 5.06, .43, beam);
  for (const x of [-7.3, -6.1, -4.9, 4.9, 6.1, 7.3]) {
    box(x, 6.57, 21.51, 1.04, 1.28, .12, glass);
  }

  function outdoorTower(x, z, radius, height, levels) {
    box(x, .18, z, radius * 2.35, .36, radius * 2.35, shell);
    contact(x, .006, z, radius * 3.3, radius * 3.3);
    mesh(new THREE.CylinderGeometry(radius, radius, height, 64), steel, x, height / 2 + .35, z);
    mesh(new THREE.CylinderGeometry(radius * .63, radius, .67, 64), steel, x, height + .67, z);
    for (let y = .8; y < height; y += 1.2) {
      mesh(new THREE.CylinderGeometry(radius + .026, radius + .026, .035, 64), beam, x, y, z);
    }
    for (const y of levels) {
      const step = mesh(new THREE.RingGeometry(radius - .05, radius + .83, 64), grating, x, y, z);
      step.rotation.x = -Math.PI / 2;
      for (const railY of [y + .48, y + .98]) {
        mesh(new THREE.TorusGeometry(radius + .80, .031, 8, 72), amber, x, railY, z).rotation.x = Math.PI / 2;
      }
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        const a = x + Math.cos(angle) * (radius + .80);
        const b = z + Math.sin(angle) * (radius + .80);
        pipe([a, y, b], [a, y + .98, b], .032, amber);
      }
    }
    for (const y of [2.4, 5.1, height - 1.5]) {
      const hatchRadius = radius * .18;
      const hatchZ = z + radius + .055;
      const hatchBase = mesh(new THREE.CylinderGeometry(hatchRadius * 1.17, hatchRadius * 1.17, .14, 36), beam, x, y, hatchZ);
      hatchBase.rotation.x = Math.PI / 2;
      const hatch = mesh(new THREE.CylinderGeometry(hatchRadius, hatchRadius, .13, 36), steel, x, y, hatchZ + .108);
      hatch.rotation.x = Math.PI / 2;
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5;
        const bolt = mesh(new THREE.CylinderGeometry(.036, .038, .046, 6), dark,
          x + Math.cos(angle) * hatchRadius * .85, y + Math.sin(angle) * hatchRadius * .85, hatchZ + .19);
        bolt.rotation.x = Math.PI / 2;
      }
    }
    const ladderX = x + radius * .67;
    const ladderZ = z + radius * .78;
    for (const offset of [-.22, .22]) {
      pipe([ladderX + offset, .38, ladderZ], [ladderX + offset, height + .6, ladderZ], .038, amber);
    }
    for (let y = .53; y < height + .6; y += .33) {
      pipe([ladderX - .22, y, ladderZ], [ladderX + .22, y, ladderZ], .025, amber);
    }
  }

  outdoorTower(10.3, 35, 2.65, 12.4, [3.7, 8.3, 12]);
  outdoorTower(16.1, 24, 1.55, 7.5, [3.2, 6.8]);
  outdoorTower(-9.8, 39, 1.65, 6, [4.1]);
  const overheadDuct = [
    [-14, 4.9, 39], [-4, 4.9, 39], [1.4, 4.9, 39], [3.4, 5.5, 39],
    [4.5, 8, 38.6], [4.5, 11.6, 37.7], [5.1, 13.65, 36.3], [7, 14.2, 35.1],
    [9.4, 14.2, 35], [10.3, 13.3, 35]
  ].map(point => new THREE.Vector3(...point));
  const ductRoute = new THREE.CatmullRomCurve3(overheadDuct, false, 'centripetal');
  mesh(new THREE.TubeGeometry(ductRoute, 120, .79, 32, false), steel, 0, 0, 0);
  for (let i = 1; i < 21; i++) {
    const progress = i / 21;
    const point = ductRoute.getPointAt(progress);
    const seam = mesh(new THREE.TorusGeometry(.793, .022, 8, 34), steel, ...point);
    seam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ductRoute.getTangentAt(progress));
  }
  const ductFlanges = new THREE.Group();
  for (const progress of [.19, .40, .64, .89]) {
    const point = ductRoute.getPointAt(progress);
    const tangent = ductRoute.getTangentAt(progress);
    const flange = new THREE.Group();
    flange.position.copy(point);
    flange.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    mesh(new THREE.CylinderGeometry(.955, .955, .15, 48), steel, 0, 0, 0, flange);
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const x = .887 * Math.cos(angle);
      const z = .887 * Math.sin(angle);
      mesh(new THREE.CylinderGeometry(.04, .04, .22, 6), dark, x, 0, z, flange);
    }
    ductFlanges.add(flange);
  }
  scene.add(ductFlanges);
  ductFlanges.traverse(object => {
    if (object.isMesh) object.castShadow = object.receiveShadow = true;
  });
  for (const [y, z, radius] of [[4.05, 26.0, .26], [3.65, 26.38, .165], [4.06, 27.1, .225]]) {
    pipe([13, y, z], [39, y, z], radius, steel);
  }
  for (const x of [18, 22.8, 27.6, 32.4, 37.2]) {
    for (const z of [25.65, 27.54]) {
      box(x, 1.91, z, .18, 3.78, .18, beam);
      box(x, .095, z, .46, .19, .45, shell);
    }
    box(x, 3.42, 26.58, .22, .17, 2.12, beam);
    pipe([x, .38, 25.69], [x, 3.48, 27.48], .047, beam);
  }
  for (const x of [-12, -8, -4, 0]) {
    for (const z of [38.02, 39.98]) {
      box(x, 2.3, z, .24, 4.6, .24, beam);
      box(x, .12, z, .76, .24, .76, shell);
      box(x, .258, z, .48, .036, .48, steel);
      for (const offset of [-.17, .17]) {
        mesh(new THREE.CylinderGeometry(.033, .035, .055, 6), dark, x + offset, .3, z + offset);
      }
    }
    box(x, 4.12, 39, .25, .24, 2.30, beam);
    pipe([x, .43, 38.04], [x, 3.95, 39.9], .071, steel);
  }
  for (const z of [24, 27, 30]) {
    for (const x of [-4, 4]) pipe([x, .04, z], [x, 1.01, z], .037, amber);
  }
  for (const x of [-4, 4]) pipe([x, 1.01, 24], [x, 1.01, 30], .039, amber);
  for (const item of scene.children.slice(yardStart)) {
    if (!item.isMesh) continue;
    item.receiveShadow = item.material !== shadow;
    item.castShadow = item !== yard && !item.material.transparent;
  }

  // Process equipment and guardrails give the entrance a readable foreground.
  for (const side of [-1, 1]) {
    const x = side * 5.1;
    for (const z of [10, 4, -2]) {
      mesh(new THREE.CylinderGeometry(1.13, 1.13, 4.2, 40), steel, x, 2.15, z);
      mesh(new THREE.SphereGeometry(1.13, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), steel, x, 4.25, z);
      for (const y of [.7, 2.45, 3.9]) {
        mesh(new THREE.CylinderGeometry(1.16, 1.16, .11, 40), beam, x, y, z);
      }
      box(x, .12, z, 2.9, .25, 2.9, shell);
      contact(x, .004, z, 4.5, 4.1);
      pipe([x, 2.15, z], [x + side * 1.62, 2.15, z], .16, steel);
      pipe([x + side * 1.45, 2.15, z], [x + side * 1.45, 5, z], .13, steel);
    }
    pipe([x, 5.0, 14], [x, 5.0, -6], .21, blue);
    pipe([side * 3.4, .94, 13], [side * 3.4, .94, -4], .045, amber);
    for (let z = 13; z > -5; z -= 2) {
      pipe([side * 3.4, .06, z], [side * 3.4, .94, z], .034, amber);
    }
  }

  for (const x of [-5.1, 5.0]) {
    for (const z of [-11, -16.3, -19.2]) {
      box(x, .85, z, 2.3, .13, 1.12, steel);
      box(x, .41, z, 2.1, .8, .98, white);
      box(x - .32, 1.16, z, .60, .52, .48, white);
      box(x - .32, 1.2, z + .251, .37, .22, .02, blue);
    }
  }
  const sampleX = 1.25;
  const sampleZ = -15;
  mesh(new THREE.CylinderGeometry(.76, .9, .95, 48), blue, sampleX, .48, sampleZ);
  mesh(new THREE.CylinderGeometry(.88, .88, .13, 48), steel, sampleX, 1.0, sampleZ);
  const labGlass = new THREE.MeshPhysicalMaterial({
    color: 0xcbe5ee, roughness: .12, metalness: .04,
    transparent: true, opacity: .43, side: THREE.DoubleSide, depthWrite: false,
    clearcoat: 1, clearcoatRoughness: .1
  });
  const greenSample = material(0x298f84, .04, .20);
  const goldSample = material(0xc58a44, .03, .22);
  function labVessel(x, z, scale, silhouette, fill, liquid) {
    const profile = points => points.map(([radius, elevation]) =>
      new THREE.Vector2(radius * scale, elevation * scale));
    mesh(new THREE.LatheGeometry(profile(silhouette), 42), labGlass, x, 1.07, z);
    mesh(new THREE.LatheGeometry(profile(fill), 42), liquid, x, 1.09, z);
    const [rim, top] = silhouette[silhouette.length - 1];
    mesh(new THREE.TorusGeometry(rim * scale, .014 * scale, 10, 40), steel, x, 1.07 + top * scale, z).rotation.x = -Math.PI / 2;
  }
  labVessel(sampleX + .16, sampleZ - .07, 1.16,
    [[0,0],[.32,.015],[.34,.08],[.16,.47],[.10,.60],[.10,.86],[.126,.90]],
    [[0,0],[.30,0],[.31,.07],[.23,.27],[0,.27]], greenSample);
  labVessel(sampleX - .34, sampleZ + .21, .71,
    [[0,0],[.28,.01],[.35,.17],[.36,.55],[.38,.57]],
    [[0,0],[.26,0],[.32,.18],[.32,.28],[0,.28]], goldSample);
  box(sampleX + .07, 1.105, sampleZ + .47, .47, .07, .19, steel);
  box(sampleX + .07, 1.38, sampleZ + .47, .47, .05, .19, steel);
  for (const x of [sampleX - .13, sampleX + .27]) {
    pipe([x, 1.11, sampleZ + .47], [x, 1.40, sampleZ + .47], .018, steel);
  }
  for (const x of [sampleX - .045, sampleX + .07, sampleX + .185]) {
    const tube = mesh(new THREE.CylinderGeometry(.036, .036, .38, 20, 1, true), labGlass, x, 1.35, sampleZ + .47);
    tube.renderOrder = 2;
    mesh(new THREE.CylinderGeometry(.029, .029, .12, 16), greenSample, x, 1.24, sampleZ + .47);
  }
  contact(sampleX, 1.069, sampleZ, 1.48, 1.22);
  contact(sampleX, .006, sampleZ, 2.9, 2.65);

  // The cutaway is a static engineering study. Camera travel reveals the impeller.
  const pump = new THREE.Group();
  pump.position.set(2.55, 2.20, -32);
  pump.rotation.y = -.30;
  scene.add(pump);
  box(0, -2.05, -.68, 5.9, .34, 3.85, beam, pump);
  // Mount the feet to the rear casing so the cutaway stays clear at oblique angles.
  for (const x of [-1.23, 1.23]) {
    box(x, -1.40, -.81, .52, 1.0, .90, blue, pump);
    box(x, -1.82, -.81, .74, .14, 1.08, blue, pump);
  }
  const cylinderAlongZ = (r, length, z, surface) => {
    const item = mesh(new THREE.CylinderGeometry(r, r, length, 64), surface, 0, 0, z, pump);
    item.rotation.x = Math.PI / 2;
  };
  cylinderAlongZ(1.74, .57, -.46, blue);
  cylinderAlongZ(1.49, .15, -.08, dark);
  cylinderAlongZ(.55, 1.65, -1.37, beam);
  cylinderAlongZ(.33, .53, .24, steel);
  const flange = new THREE.Shape();
  flange.absarc(0, 0, 1.78, 0, Math.PI * 2, false);
  const opening = new THREE.Path();
  opening.absarc(0, 0, 1.42, 0, Math.PI * 2, true);
  flange.holes.push(opening);
  mesh(new THREE.ExtrudeGeometry(flange, { depth: .39, curveSegments: 64, bevelEnabled: true, bevelSize: .034, bevelThickness: .034, bevelSegments: 2 }), blue, 0, 0, -.16, pump);
  mesh(new THREE.ExtrudeGeometry(flange, { depth: .085, curveSegments: 64, bevelEnabled: false }), steel, 0, 0, .23, pump);
  mesh(new THREE.TorusGeometry(1.43, .037, 12, 96), dark, 0, 0, .318, pump);
  const outletX = 1.12;
  const outletZ = -.78;
  mesh(new THREE.CylinderGeometry(.48, .54, 1.16, 44), blue, outletX, 1.56, outletZ, pump);
  mesh(new THREE.CylinderGeometry(.63, .63, .15, 44), steel, outletX, 2.14, outletZ, pump);
  for (let item = 0; item < 6; item++) {
    const shape = new THREE.Shape();
    shape.moveTo(.32, -.08);
    shape.bezierCurveTo(.75, -.27, 1.24, -.1, 1.38, .30);
    shape.lineTo(1.33, .42);
    shape.bezierCurveTo(1.03, .17, .61, .28, .29, .12);
    shape.closePath();
    const blade = mesh(new THREE.ExtrudeGeometry(shape, { depth: .23, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 2, curveSegments: 16 }), steel, 0, 0, .04, pump);
    blade.rotation.z = item * Math.PI / 3;
  }
  for (let item = 0; item < 16; item++) {
    const angle = item * Math.PI / 8;
    const x = Math.cos(angle) * 1.62;
    const y = Math.sin(angle) * 1.62;
    const washer = mesh(new THREE.CylinderGeometry(.105, .105, .043, 20), dark, x, y, .333, pump);
    washer.rotation.x = Math.PI / 2;
    const bolt = mesh(new THREE.CylinderGeometry(.077, .081, .085, 6), steel, x, y, .389, pump);
    bolt.rotation.x = Math.PI / 2;
  }
  contact(2.55, .007, -32, 7.3, 5.7);
  const discharge = pump.localToWorld(new THREE.Vector3(outletX, 2.19, outletZ));
  const dischargeRun = [
    discharge,
    discharge.clone().add(new THREE.Vector3(0, .35, 0)),
    discharge.clone().add(new THREE.Vector3(0, .82, -.21)),
    discharge.clone().add(new THREE.Vector3(0, 1.02, -.81)),
    discharge.clone().add(new THREE.Vector3(0, 1.02, -2.0)),
    discharge.clone().add(new THREE.Vector3(0, 1.02, -10.0))
  ];
  const elbow = new THREE.CatmullRomCurve3(dischargeRun, false, 'centripetal');
  mesh(new THREE.TubeGeometry(elbow, 84, .43, 36, false), steel, 0, 0, 0);
  for (const z of [-35, -39, -42]) {
    const clamp = mesh(new THREE.TorusGeometry(.45, .05, 12, 36), blue, discharge.x, discharge.y + 1.02, z);
    clamp.rotation.z = Math.PI / 2;
    pipe([discharge.x, discharge.y + 1.49, z], [discharge.x, 7.98, z], .047, beam);
  }
  for (const z of [-25.5, -37, -42]) {
    box(-4.6, .90, z, 3.1, 1.8, 2.15, blue);
    box(-4.6, 1.34, z + 1.08, 2.48, .17, .06, steel);
  }

  const curve = points => new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  const path = curve([[0, 2.65, 16], [-.65, 2.26, 8], [.20, 2.14, -.8], [-.54, 2.12, -9.1], [-.85, 1.82, -13.1], [-.80, 1.91, -17.7], [-.24, 2.2, -23.9], [-1.10, 2.30, -27.1], [.25, 2.53, -29.25], [2.28, 2.65, -28.15]]);
  const gaze = curve([[.2, 2.1, -3], [.2, 1.9, -6], [0, 1.8, -11], [.65, 1.55, -14.2], [1.25, 1.40, -15], [2.05, 2.0, -23], [2.55, 2.16, -32], [2.55, 2.16, -32], [2.55, 2.16, -32], [2.46, 2.16, -32]]);
  const exteriorPath = curve([[13, 3.9, 55], [11.4, 3.65, 50], [8.4, 3.30, 45], [5.55, 3.00, 41.8], [2.75, 2.83, 37], [1.10, 2.75, 28.5], [.35, 2.69, 22], [0, 2.65, 16]]);
  const exteriorGaze = curve([[8.7, 7.3, 35], [8.0, 6.8, 34], [6.8, 5.65, 32], [3.2, 4.20, 27], [.3, 3.28, 21.3], [.1, 2.60, 16], [.15, 2.25, 7], [.2, 2.10, -3]]);
  const entrance = .40;
  let progress = 0;
  function render(value = progress) {
    progress = value;
    if (value <= entrance) {
      const outside = value / entrance;
      camera.position.copy(exteriorPath.getPointAt(outside));
      camera.lookAt(exteriorGaze.getPoint(outside));
    } else {
      const inside = (value - entrance) / (1 - entrance);
      camera.position.copy(path.getPointAt(inside));
      camera.lookAt(gaze.getPoint(inside));
    }
    sky.position.copy(camera.position);
    renderer.render(scene, camera);
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.fov = width / height < 1 ? 67 : 54;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    render();
  }

  host.replaceChildren(renderer.domElement);
  resize();
  new ResizeObserver(resize).observe(host);
  return render;
}
