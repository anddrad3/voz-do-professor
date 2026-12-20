import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
{
  const $ = (s) => document.querySelector(s),
    html = document.documentElement;
  const motionPref = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = motionPref.matches;
  motionPref.addEventListener('change', () => {
    reduce = motionPref.matches;
    if (reduce) walkStop();
  });
  const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
    lerp = (a, b, t) => a + (b - a) * t,
    ss = (t) => t * t * (3 - 2 * t);
  const ramp = (t, a, b, e = 0.14) => ss(cl((t - a) / e)) * ss(cl((b - t) / e));
  const on = (t, a, b) => (t >= a && t < b ? 1 : 0);
  const store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch (e) {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
      } catch (e) {}
    },
  };

  /* ---------- SDF toolkit ---------- */
  const smin = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const sdE = (x, y, z, c, r) => {
    const X = (x - c[0]) / r[0],
      Y = (y - c[1]) / r[1],
      Z = (z - c[2]) / r[2],
      k0 = Math.sqrt(X * X + Y * Y + Z * Z),
      k1 = Math.sqrt((X / r[0]) ** 2 + (Y / r[1]) ** 2 + (Z / r[2]) ** 2);
    return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
  };
  function sdRC(px, py, pz, a, b, r1, r2) {
    const bx = b[0] - a[0],
      by = b[1] - a[1],
      bz = b[2] - a[2],
      l2 = bx * bx + by * by + bz * bz,
      rr = r1 - r2,
      a2 = l2 - rr * rr,
      il2 = 1 / l2;
    const ax = px - a[0],
      ay = py - a[1],
      az = pz - a[2],
      y = ax * bx + ay * by + az * bz,
      z = y - l2;
    const qx = ax * l2 - bx * y,
      qy = ay * l2 - by * y,
      qz = az * l2 - bz * y,
      x2 = qx * qx + qy * qy + qz * qz,
      y2 = y * y * l2,
      z2 = z * z * l2,
      k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
  }
  const sdRB = (x, y, z, b, r) => {
    const qx = Math.abs(x) - b[0] + r,
      qy = Math.abs(y) - b[1] + r,
      qz = Math.abs(z) - b[2] + r;
    return (
      Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) +
      Math.min(Math.max(qx, qy, qz), 0) -
      r
    );
  };
  // 2D distance fields traced from the reference drawing (head units)
  function gridU8(g) {
    const a = Uint8Array.from(atob(g.b), (c) => c.charCodeAt(0)),
      { u0, v0, st, nx, ny } = g,
      K = g.k || 100;
    return (x, y) => {
      const fx = cl((x - u0) / st, 0, nx - 1.001),
        fy = cl((y - v0) / st, 0, ny - 1.001),
        i = fx | 0,
        j = fy | 0,
        u = fx - i,
        w = fy - j,
        o = i + j * nx;
      return (
        ((a[o] * (1 - u) + a[o + 1] * u) * (1 - w) +
          (a[o + nx] * (1 - u) + a[o + nx + 1] * u) * w) /
        K
      );
    };
  }
  function grid2(g) {
    const a = new Int8Array(Uint8Array.from(atob(g.b), (c) => c.charCodeAt(0)).buffer),
      { u0, v0, st, q, nx, ny } = g;
    const at = (fx, fy) => {
      const i = Math.min(nx - 2, fx | 0),
        j = Math.min(ny - 2, fy | 0),
        u = fx - i,
        w = fy - j,
        o = i + j * nx;
      return (
        ((a[o] * (1 - u) + a[o + 1] * u) * (1 - w) +
          (a[o + nx] * (1 - u) + a[o + nx + 1] * u) * w) *
        q
      );
    };
    return (x, y) => {
      const fx = (x - u0) / st,
        fy = (y - v0) / st;
      if (fx >= 0 && fy >= 0 && fx <= nx - 1 && fy <= ny - 1) return at(fx, fy);
      const cx = cl(fx, 0, nx - 1),
        cy = cl(fy, 0, ny - 1);
      return Math.max(at(cx, cy), 0) + Math.hypot(fx - cx, fy - cy) * st;
    };
  }
  // inflated profile: height of a rounded pillow at interior distance t
  // rounded extrusion of a 2D distance d over a surface height h (centre hc, half thickness ht, edge radius R)
  const slab = (d, h, hc, ht, R) => {
    const wx = d + R,
      wy = Math.abs(h - hc) - ht + R;
    return Math.min(Math.max(wx, wy), 0) + Math.hypot(Math.max(wx, 0), Math.max(wy, 0)) - R;
  };
  function sdfMesh(sdf, c, S, n, mat, shade) {
    n = Math.max(40, Math.round(n * RQ));
    const mc = new MarchingCubes(n, mat, false, false, 160000);
    mc.isolation = 0;
    const f = mc.field;
    let q = 0;
    for (let k = 0; k < n; k++) {
      const z = c[2] + ((k * 2) / n - 1) * S;
      for (let j = 0; j < n; j++) {
        const y = c[1] + ((j * 2) / n - 1) * S;
        for (let i = 0; i < n; i++) f[q++] = -sdf(c[0] + ((i * 2) / n - 1) * S, y, z);
      }
    }
    mc.update();
    const cnt = mc.count,
      P = new Float32Array(cnt * 3),
      N = new Float32Array(cnt * 3),
      Cc = shade ? new Float32Array(cnt * 3) : null;
    for (let i = 0; i < cnt; i++) {
      const o = i * 3,
        x = c[0] + mc.positionArray[o] * S,
        y = c[1] + mc.positionArray[o + 1] * S,
        z = c[2] + mc.positionArray[o + 2] * S;
      P[o] = x;
      P[o + 1] = y;
      P[o + 2] = z;
      const nx = mc.normalArray[o],
        ny = mc.normalArray[o + 1],
        nz = mc.normalArray[o + 2],
        l = Math.hypot(nx, ny, nz) || 1;
      N[o] = nx / l;
      N[o + 1] = ny / l;
      N[o + 2] = nz / l;
      if (Cc) {
        const s = shade(x, y, z, N[o], N[o + 1], N[o + 2]);
        Cc[o] = Cc[o + 1] = Cc[o + 2] = s;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    if (Cc) g.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
    mc.geometry.dispose();
    return new THREE.Mesh(g, mat);
  }

  /* ---------- renderer: soft, even studio light ---------- */
  const LITE = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600,
    RQ = LITE ? 0.8 : 1;
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const canvas = $('#stage');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, LITE ? 2 : 2.5));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.25;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe2baa6, 0.5));
  const camera = new THREE.PerspectiveCamera(4, 1, 0.5, 400);
  const key = new THREE.DirectionalLight(0xfff6ef, 0.95);
  key.position.set(-0.4, 1.2, 6);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.08);
  fill.position.set(1, -1.5, 6);
  scene.add(fill);
  for (const s of [-1, 1]) {
    const l = new THREE.DirectionalLight(0xffc9a8, 0.85);
    l.position.set(s * 5, 3.5, -2.5);
    scene.add(l);
  }

  /* ---------- materials: matte clay / soft silicone ---------- */
  const velvet = (c, r, sh, shc, o = {}) =>
    new THREE.MeshPhysicalMaterial({
      color: c,
      roughness: r,
      sheen: sh,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(shc),
      ...o,
    });
  const skinM = velvet(0xffffff, 0.62, 0.08, 0xffd0b8, {
    vertexColors: true,
    specularIntensity: 0.35,
  });
  const noseM = velvet(0xf6b386, 0.62, 0.08, 0xffbf9e, {
    vertexColors: true,
    specularIntensity: 0.35,
  });
  const handM = velvet(0xf9c4a0, 0.62, 0.18, 0xffd2bd);
  const hairM = velvet(0x332219, 0.92, 0.25, 0x5e4036, {
    vertexColors: true,
    envMapIntensity: 0.6,
  });
  const lockM = velvet(0x2b1c15, 0.9, 0.3, 0x7a5446, { vertexColors: true, envMapIntensity: 0.6 });
  const darkM = velvet(0x31231d, 0.9, 0.25, 0x5e3a2e, {
    vertexColors: true,
    envMapIntensity: 0.75,
  });
  const SU = { uL: { value: 0 }, uR: { value: 0 }, uY: { value: 0 } };
  darkM.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SU);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uL;uniform float uR;uniform float uY;
float bendA(vec3 p){float w=smoothstep(.015,.26,abs(p.x));return (p.x<0.?-uL:uR)*.19*w;}
vec3 bendP(vec3 p){float a=bendA(p),s=p.x<0.?-1.:1.;vec2 pv=vec2(s*.03,-.3),d=p.xy-pv;float c=cos(a),n=sin(a);
  p.xy=pv+vec2(c*d.x-n*d.y,n*d.x+c*d.y);p.y=-.3+(p.y+.3)*(1.-.05*uY)+.02*(uL+uR)*.5+.035*uY;return p;}
vec3 bendN(vec3 p,vec3 nn){float a=bendA(p),c=cos(a),n=sin(a);return normalize(vec3(c*nn.x-n*nn.y,n*nn.x+c*nn.y,nn.z));}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal=bendN(position,vec3(normal));\n#ifdef USE_TANGENT\nvec3 objectTangent=vec3(tangent.xyz);\n#endif',
      )
      .replace('#include <begin_vertex>', 'vec3 transformed=bendP(position);');
  };
  const browM = velvet(0x221510, 0.9, 0.2, 0x4e3026, { vertexColors: true, envMapIntensity: 0.6 });
  const heartM = velvet(0xe5485e, 0.6, 0.3, 0xffb3bd);
  const starM = velvet(0xf3c24a, 0.55, 0.3, 0xfff0b0);
  const tearM = new THREE.MeshPhysicalMaterial({
    color: 0x9fd6ff,
    roughness: 0.08,
    clearcoat: 1,
    transparent: true,
    opacity: 0.85,
  });
  const eyeM = new THREE.MeshStandardMaterial({
    color: 0x100c0b,
    roughness: 0.66,
    envMapIntensity: 0.25,
  });
  const metalM = new THREE.MeshStandardMaterial({
    color: 0xa9c3dc,
    metalness: 0.9,
    roughness: 0.26,
  });
  const lensM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader:
      'varying vec3 vN;varying vec3 vV;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
    fragmentShader:
      'varying vec3 vN;varying vec3 vV;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));float a=.04+.9*smoothstep(.12,.75,f);vec3 c=mix(vec3(1.),vec3(.78,.8,.83),smoothstep(.35,.9,f)*.7);gl_FragColor=vec4(c,a);}',
  });
  const rimGlassM = new THREE.MeshPhysicalMaterial({
    color: 0xeef1f4,
    transparent: true,
    opacity: 0.4,
    roughness: 0.18,
    clearcoat: 0.5,
    depthWrite: false,
  });
  const add = (geo, mat, par, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p);
    m.rotation.set(...r);
    m.scale.set(...s);
    par.add(m);
    return m;
  };

  /* ---------- head frame (units from the reference: face half-width = .9) ---------- */
  const HA = 0.9,
    DZ = 0.911,
    hb = (y) => (y < 0 ? 0.925 : 0.95);
  const wAt = (y) => HA * Math.sqrt(Math.max(0, 1 - (y / hb(y)) ** 2));
  const faceZ = (x, y) => {
    const w = wAt(y);
    return DZ * Math.sqrt(Math.max(0, w * w - x * x));
  };
  const headSDF = (x, y, z) => sdE(x, y, z, [0, 0, 0], [HA, hb(y), HA * DZ]);
  const EYE = { x: 0.413, y: 0.0968, rx: 0.0763, ry: 0.1075 },
    LENS = { x: 0.4677, y: 0.0968, w: 0.721, h: 0.36, r: 0.043, z: 0.8 };
  const SKIN = new THREE.Color(0xf7c4a0),
    BLUSH = new THREE.Color(0xff9a8a);

  const char = new THREE.Group();
  scene.add(char);
  const sqG = new THREE.Group();
  sqG.position.y = 0.06;
  char.add(sqG);
  const pivot = new THREE.Group();
  pivot.position.y = 0.3;
  sqG.add(pivot);
  const head = new THREE.Group();
  head.position.y = 0.62;
  pivot.add(head);
  const HEADY = 0.06 + 0.3 + 0.62;

  /* ---------- build (after the grids arrive) ---------- */
  let eyes = [],
    arcs = [],
    blushPaint,
    TG,
    FG,
    hitMesh,
    browG = [],
    starG,
    tear;
  async function build(GR) {
    const det = gridU8(GR.hairDet),
      dH = grid2(GR.hair),
      dO = grid2(GR.obj),
      dL = grid2(GR.lock),
      dB = grid2(GR.brow),
      dS = grid2(GR.stache);
    // hair: soft volume, trimmed to the reference silhouette in front, full at the back
    const hairVol = (x, y, z) => {
      let d = sdE(x, y, z, [0, 0.5, -0.08], [1.01, 0.9, 0.94]); // rounded shell, widest at the temples
      d = smin(d, sdE(x, y, z, [0.1, 1.17, 0.06], [0.26, 0.25, 0.4]), 0.12); // volume on top, towards the front
      d = smin(d, sdE(x, y, z, [-0.45, 1.09, 0.04], [0.32, 0.25, 0.42]), 0.12);
      d = smin(d, sdE(x, y, z, [0, 0.86, -0.42], [0.6, 0.38, 0.42]), 0.18); // soft crown
      d = smin(d, headSDF(x, y, z) - 0.065, 0.16); // close-cropped layer over the whole skull
      d = smin(d, sdE(x, y, z, [0.05, 0.82, 0.34], [0.84, 0.33, 0.48]), 0.12); // fringe
      for (const s of [-1, 1])
        d = smin(
          d,
          sdRC(x, y, z, [s * 0.86, 0.42, -0.12], [s * 0.9, 0.06, 0.02], 0.13, 0.06),
          0.14,
        ); // sideburns
      return d;
    };
    const phi = (x, z) => Math.atan2(Math.abs(x), z);
    const relax = (x, z) => Math.max(0, phi(x, z) - 1.12) * 5,
      relaxO = (z) => Math.max(0, -z - 0.35) * 2;
    // haircut line: sideburns at the temples, above the ears, tapering down to the nape
    const cutY = (x, z) => {
      const p = phi(x, z);
      if (p < 1.12) return -2;
      if (p < 1.46) return lerp(0.5, 0.0, ss((p - 1.12) / 0.34)); // temple down to the sideburn
      if (p < 1.85) return lerp(0, 0.07, ss((p - 1.46) / 0.39)); // above the ear
      return lerp(0.07, -0.3, ss(cl((p - 1.85) / 0.8)));
    }; // tapering to a tidy, rounded nape
    const hairSDF = (x, y, z) =>
      smax(
        smax(hairVol(x, y, z), Math.max(dO(x, y) - relaxO(z), dH(x, y) - relax(x, z)), 0.045),
        cutY(x, z) - y,
        0.06,
      );
    // hair front height table for the lock
    const gx0 = -0.9,
      gx1 = 0.6,
      gy0 = 0.7,
      gy1 = 1.3,
      nx = 76,
      ny = 31,
      gz = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = gx0 + ((gx1 - gx0) * i) / (nx - 1),
          y = gy0 + ((gy1 - gy0) * j) / (ny - 1);
        let z = 1.6;
        for (let k = 0; k < 80; k++) {
          const d = hairSDF(x, y, z);
          if (d < 0.002) break;
          z -= Math.max(d, 0.004);
        }
        gz[i + j * nx] = z;
      }
    const hz = (x, y) => {
      const fx = cl((x - gx0) / (gx1 - gx0)) * (nx - 1),
        fy = cl((y - gy0) / (gy1 - gy0)) * (ny - 1),
        i = Math.min(nx - 2, fx | 0),
        j = Math.min(ny - 2, fy | 0),
        u = fx - i,
        w = fy - j;
      return lerp(
        lerp(gz[i + j * nx], gz[i + 1 + j * nx], u),
        lerp(gz[i + (j + 1) * nx], gz[i + 1 + (j + 1) * nx], u),
        w,
      );
    };
    const lockSDF = (x, y, z) => slab(dL(x, y), z - hz(x, y), 0.02, 0.1, 0.1);
    const browSDF = (x, y, z) => slab(dB(-Math.abs(x), y), z - faceZ(x, y), 0.005, 0.038, 0.038);
    const stacheSDF = (x, y, z) => {
      const f = faceZ(x, y),
        k = cl(f / 0.5, 0.35, 1);
      const h = z - f;
      return smax(
        smax(slab(dS(x, y), h, 0.012 * k, 0.095 * k, 0.095 * k), -h - 0.035, 0.02),
        Math.abs(x) - wAt(y) + 0.05,
        0.035,
      );
    };
    const NA = [0, 0.025, faceZ(0, 0.025) - 0.012, 0.034],
      NB = [0, -0.108, faceZ(0, -0.108) + 0.058, 0.094];
    const noseSDF = (x, y, z) => sdRC(x, y, z, NA, NB, NA[3], NB[3]);
    // soft contact shading (baked ambient occlusion)
    const occ = (d, r) => 1 - (1 - cl(d / r)) ** 2;
    const refShade = (x, y, nz) =>
      lerp(0.8, cl(det(x, y), 0.3, 3) ** 1.35, ss(cl((nz - 0.42) / 0.4)));
    const hairShade = (x, y, z, nx, ny, nz) => refShade(x, y, nz);
    const lockShade = (x, y, z, nx, ny, nz) => refShade(x, y, nz);
    const stShade = (x, y, z) => {
      const h = z - faceZ(x, y);
      return (
        (0.82 + 0.18 * cl(h / 0.16)) *
        (1 - 0.18 * Math.exp(-((x / 0.05) ** 2)) * cl((y + 0.2) / 0.1 + 1))
      );
    };
    const browShade = (x, y, z) => 0.85 + 0.15 * cl((z - faceZ(x, y)) / 0.045);
    const noseShade = (x, y, z, nx, ny, nz) =>
      (0.5 + 0.5 * cl((y + 0.19) / 0.09)) * (0.86 + 0.14 * cl(nz * 1.4));

    await tick();
    head.add(sdfMesh(hairSDF, [0, 0.66, -0.05], 1.17, 124, hairM, hairShade));
    await tick();
    head.add(sdfMesh(lockSDF, [-0.15, 1.0, 0.76], 0.58, 88, lockM, lockShade));
    browG = [-1, 1].map((s) => {
      const px = s * 0.42,
        py = 0.465,
        pz = faceZ(px, py),
        g = new THREE.Group();
      g.position.set(px, py, pz);
      g.userData.p = [px, py, pz];
      head.add(g);
      const m = sdfMesh(browSDF, [s * 0.425, 0.41, 0.68], 0.3, 64, browM, browShade);
      m.position.set(-px, -py, -pz);
      g.add(m);
      return g;
    });
    await tick();
    {
      const m = sdfMesh(stacheSDF, [0, -0.38, 0.56], 0.78, 104, darkM, stShade);
      m.geometry.computeBoundingSphere();
      m.geometry.boundingSphere.radius += 0.15;
      head.add(m);
    }
    await tick();
    head.add(
      sdfMesh(
        (x, y, z) => smin(noseSDF(x, y, z), headSDF(x, y, z) + 0.004, 0.05),
        [0, -0.02, NB[2] - 0.04],
        0.2,
        60,
        noseM,
        noseShade,
      ),
    );

    // skin: exact reference outline, blush and contact shading painted per vertex
    await tick();
    const hg = new THREE.SphereGeometry(1, LITE ? 192 : 256, LITE ? 144 : 192),
      hp = hg.attributes.position,
      base = new Float32Array(hp.count),
      cheek = new Float32Array(hp.count);
    for (let i = 0; i < hp.count; i++) {
      const ux = hp.getX(i),
        uy = hp.getY(i),
        uz = hp.getZ(i),
        y = hb(uy) * uy,
        x = HA * ux,
        z = HA * DZ * uz;
      hp.setXYZ(i, x, y, z);
      let a = occ(hairSDF(x, y, z), 0.16) * 0.3 + 0.7;
      if (z > 0.2) {
        a *= 1 - 0.12 * (1 - occ(stacheSDF(x, y, z), 0.07));
        if (y < -0.1 && Math.abs(x) < 0.2)
          a *= 1 - 0.6 * (1 - occ(noseSDF(x, y, z), 0.09)) * cl((-0.13 - y) / 0.05 + 1);
      }
      base[i] = a;
      cheek[i] =
        z > 0
          ? Math.exp(
              -(
                (Math.abs(x) - 0.64) ** 2 / (2 * 0.11 * 0.11) +
                (y + 0.15) ** 2 / (2 * 0.09 * 0.09)
              ),
            )
          : 0;
    }
    hg.computeVertexNormals();
    const col = new Float32Array(hp.count * 3);
    hg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const RED = new THREE.Color(0xf07a68);
    let last = -1,
      lastR = -1;
    blushPaint = (b, rd = 0) => {
      if (Math.abs(b - last) < 0.01 && Math.abs(rd - lastR) < 0.01) return;
      last = b;
      lastR = rd;
      const k = rd * 0.42;
      for (let i = 0; i < hp.count; i++) {
        const t = cheek[i] * b,
          a = base[i],
          o = i * 3;
        col[o] = lerp(lerp(SKIN.r, BLUSH.r, t), RED.r, k) * a;
        col[o + 1] = lerp(lerp(SKIN.g, BLUSH.g, t), RED.g, k) * a;
        col[o + 2] = lerp(lerp(SKIN.b, BLUSH.b, t), RED.b, k) * a;
      }
      hg.attributes.color.needsUpdate = true;
    };
    blushPaint(0.9);
    add(hg, skinM, head);
    hitMesh = add(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshBasicMaterial({ visible: false }),
      head,
      [0, 0.25, 0],
      [0, 0, 0],
      [1.05, 1.2, 0.95],
    );

    // eyes: matte black ovals (plus spiral and heart variants for expressions)
    const spPts = [];
    for (let i = 0; i <= 140; i++) {
      const a = (i / 140) * Math.PI * 5.2,
        rr = 0.006 + (0.07 * i) / 140;
      spPts.push(new THREE.Vector3(Math.cos(a) * rr, Math.sin(a) * rr, 0));
    }
    const spGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spPts), 240, 0.011, 8, false);
    const hs = new THREE.Shape();
    hs.moveTo(0, -0.07);
    hs.bezierCurveTo(-0.03, -0.045, -0.095, -0.01, -0.095, 0.03);
    hs.bezierCurveTo(-0.095, 0.07, -0.055, 0.092, -0.028, 0.088);
    hs.bezierCurveTo(-0.012, 0.085, 0, 0.072, 0, 0.056);
    hs.bezierCurveTo(0, 0.072, 0.012, 0.085, 0.028, 0.088);
    hs.bezierCurveTo(0.055, 0.092, 0.095, 0.07, 0.095, 0.03);
    hs.bezierCurveTo(0.095, -0.01, 0.03, -0.045, 0, -0.07);
    const heartGeo = new THREE.ExtrudeGeometry(hs, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.012,
      bevelSegments: 5,
      curveSegments: 28,
    });
    heartGeo.center();
    const st = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5,
        rr = i % 2 ? 0.034 : 0.08;
      i
        ? st.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
        : st.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    st.closePath();
    st.userData = 1;
    const starGeo = new THREE.ExtrudeGeometry(st, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.012,
      bevelSegments: 4,
    });
    starGeo.center();
    for (const s of [-1, 1]) {
      const x = s * EYE.x,
        y = EYE.y,
        g = new THREE.Group();
      g.position.set(x, y, faceZ(x, y) - 0.012);
      g.rotation.y = Math.asin(x / wAt(y)) * 0.8;
      head.add(g);
      const e = add(
        new THREE.SphereGeometry(1, 40, 28),
        eyeM,
        g,
        [0, 0, 0],
        [0, 0, 0],
        [EYE.rx, EYE.ry, 0.042],
      );
      const a = add(
        new THREE.TorusGeometry(0.072, 0.024, 14, 36, Math.PI),
        eyeM,
        g,
        [0, -0.04, 0.03],
      );
      a.scale.setScalar(0.001);
      const sp = add(spGeo, eyeM, g, [0, 0, 0.03]);
      sp.scale.setScalar(0.001);
      const ht = add(heartGeo, heartM, g, [0, 0, 0.035]);
      ht.scale.setScalar(0.001);
      eyes.push({ g, e, sp, ht, base: g.position.clone() });
      arcs.push(a);
    }
    // dizzy stars and a tear
    starG = new THREE.Group();
    starG.position.set(0, 1.52, -0.05);
    starG.rotation.set(0.32, 0, 0.08);
    head.add(starG);
    const spinG = new THREE.Group();
    starG.add(spinG);
    starG.userData.spin = spinG;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2,
        m = add(starGeo, starM, spinG, [Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56]);
      m.userData.a = a;
    }
    starG.scale.setScalar(0.001);
    starG.visible = false;
    tear = add(
      new THREE.SphereGeometry(1, 24, 16),
      tearM,
      head,
      [0, 0, 0],
      [0, 0, 0],
      [0.03, 0.042, 0.024],
    );
    tear.visible = false;

    // glasses: rounded slab lenses with thick rims, chunky blue-silver bridge and arms
    const gl = new THREE.Group();
    head.add(gl);
    const hl = document.createElement('canvas');
    hl.width = 512;
    hl.height = 256;
    {
      const x = hl.getContext('2d');
      const band = (cx, w, a) => {
        x.save();
        x.translate(cx, 128);
        x.rotate(0.55);
        const g = x.createLinearGradient(-w, 0, w, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, `rgba(255,255,255,${a})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g;
        x.fillRect(-w, -300, w * 2, 600);
        x.restore();
      };
      band(118, 30, 0.38);
      band(176, 9, 0.3);
      const fade = x.createLinearGradient(0, 0, 512, 0);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(0.42, 'rgba(0,0,0,0)');
      fade.addColorStop(0.5, 'rgba(0,0,0,1)');
      x.globalCompositeOperation = 'destination-out';
      x.fillStyle = fade;
      x.fillRect(0, 0, 512, 256);
    }
    const hlM = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(hl),
      transparent: true,
      depthWrite: false,
    });
    const rr = (w, h, r) => {
      const s = new THREE.Shape(),
        a = w / 2,
        b = h / 2;
      s.moveTo(-a + r, -b);
      s.lineTo(a - r, -b);
      s.absarc(a - r, -b + r, r, -Math.PI / 2, 0);
      s.lineTo(a, b - r);
      s.absarc(a - r, b - r, r, 0, Math.PI / 2);
      s.lineTo(-a + r, b);
      s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
      s.lineTo(-a, -b + r);
      s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
      return s;
    };
    const ring = (w, h, r, t) => {
      const s = rr(w, h, r),
        i = rr(w - 2 * t, h - 2 * t, Math.max(0.004, r - t));
      s.holes.push(new THREE.Path(i.getPoints(48).reverse()));
      return new THREE.ShapeGeometry(s, 12);
    };
    for (const s of [-1, 1]) {
      const L = new THREE.Group();
      L.position.set(s * LENS.x, LENS.y, LENS.z);
      L.rotation.y = s * 0.1;
      gl.add(L);
      const lg = new THREE.ExtrudeGeometry(rr(LENS.w - 0.036, LENS.h - 0.036, LENS.r - 0.018), {
        depth: 0.008,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.018,
        bevelSegments: 8,
        curveSegments: 16,
      });
      lg.translate(0, 0, -0.004);
      lg.computeVertexNormals();
      add(lg, lensM, L);
      {
        const pts = rr(LENS.w - 0.026, LENS.h - 0.026, LENS.r - 0.013)
          .getPoints(24)
          .slice(0, -1)
          .map((p) => new THREE.Vector3(p.x, p.y, 0.004));
        add(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 220, 0.013, 14, true),
          rimGlassM,
          L,
        );
      }
      const hg2 = new THREE.ShapeGeometry(rr(LENS.w - 0.03, LENS.h - 0.03, LENS.r), 12),
        uv = hg2.attributes.uv,
        pp = hg2.attributes.position;
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, pp.getX(i) / (LENS.w - 0.03) + 0.5, pp.getY(i) / (LENS.h - 0.03) + 0.5);
      add(hg2, hlM, L, [0, 0, 0.017]);
      const lz = (x) => LENS.z + (LENS.x - Math.abs(x)) * Math.sin(0.1) + 0.03;
      add(new THREE.SphereGeometry(0.048, 32, 24), metalM, gl, [s * 0.774, 0.1634, lz(0.774)]);
      add(new THREE.SphereGeometry(0.047, 32, 24), metalM, gl, [s * 0.164, 0.1204, lz(0.164)]);
    }
    add(
      new THREE.TubeGeometry(
        new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(-0.164, 0.1204, 0.875),
          new THREE.Vector3(0, 0.2716, 0.95),
          new THREE.Vector3(0.164, 0.1204, 0.875),
        ),
        48,
        0.033,
        20,
      ),
      metalM,
      gl,
    );

    // hands, only for joinha and toca aqui
    const thumbSDF = (x, y, z) => {
      let d = sdRB(x, y, z, [0.16, 0.15, 0.13], 0.085);
      for (const fy of [0.09, 0.03, -0.03, -0.09])
        d = smin(d, sdRC(x, y, z, [-0.12, fy, 0.105], [0.11, fy, 0.105], 0.05, 0.05), 0.025);
      d = smin(d, sdRC(x, y, z, [-0.11, 0.1, 0.03], [-0.1, 0.3, 0.035], 0.078, 0.068), 0.05);
      return smin(d, sdRC(x, y, z, [0.01, -0.14, -0.01], [0.02, -0.3, -0.02], 0.115, 0.1), 0.06);
    };
    const fiveSDF = (x, y, z) => {
      let d = sdRB(x, y, z, [0.14, 0.14, 0.055], 0.05);
      [
        [-0.098, 0.18, -0.035],
        [-0.033, 0.22, -0.01],
        [0.033, 0.21, 0.012],
        [0.097, 0.165, 0.04],
      ].forEach(
        ([fx, l, sp]) =>
          (d = smin(d, sdRC(x, y, z, [fx, 0.1, 0], [fx + sp, 0.1 + l, 0], 0.044, 0.04), 0.03)),
      );
      d = smin(d, sdRC(x, y, z, [-0.12, -0.03, 0.02], [-0.25, 0.08, 0.035], 0.058, 0.045), 0.04);
      return smin(d, sdRC(x, y, z, [0, -0.12, -0.01], [0.01, -0.28, -0.02], 0.1, 0.088), 0.05);
    };
    TG = new THREE.Group();
    FG = new THREE.Group();
    char.add(TG, FG);
    TG.scale.setScalar(0.001);
    FG.scale.setScalar(0.001);
    TG.visible = FG.visible = false;
    await tick();
    TG.add(sdfMesh(thumbSDF, [0, 0, 0], 0.44, 60, handM));
    FG.add(sdfMesh(fiveSDF, [0, 0.03, 0], 0.44, 60, handM));
  }

  // floating shadow
  const sc = document.createElement('canvas');
  sc.width = 512;
  sc.height = 128;
  {
    const x = sc.getContext('2d');
    x.filter = 'blur(10px)';
    const g = x.createRadialGradient(256, 64, 0, 256, 64, 220);
    g.addColorStop(0, 'rgba(96,82,76,.95)');
    g.addColorStop(0.55, 'rgba(96,82,76,.55)');
    g.addColorStop(1, 'rgba(120,108,102,0)');
    x.setTransform(1, 0, 0, 0.2, 0, 51.2);
    x.fillStyle = g;
    x.beginPath();
    x.arc(256, 64, 230, 0, 7);
    x.fill();
  }
  const shadowM = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(sc),
    transparent: true,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.34), shadowM);
  shadow.position.set(0, -0.04, -0.8);
  shadow.renderOrder = -1;
  scene.add(shadow);

  /* ---------- springs ---------- */
  const SP = {
    x: [16, 1],
    y: [22, 0.88],
    face: [9, 1],
    sq: [22, 0.38],
    hx: [8, 0.9],
    hy: [8, 0.9],
    hz: [8, 0.8],
    ex: [14, 1],
    ey: [14, 1],
    happy: [15, 0.9],
    wink: [17, 1],
    sL: [13, 0.45],
    sR: [13, 0.45],
    sY: [12, 0.6],
    eW: [15, 0.55],
    eH: [15, 0.6],
    brow: [12, 0.7],
    bL: [12, 0.65],
    bR: [12, 0.65],
    bA: [11, 0.6],
    blush: [5, 1],
    red: [4, 1],
    spiral: [10, 0.7],
    heart: [12, 0.5],
    star: [10, 0.7],
    clk: [13, 0.52],
    ts: [12, 0.5],
    tx: [11, 0.85],
    ty: [11, 0.85],
    tz: [11, 0.85],
    tr: [10, 0.8],
    fs: [12, 0.5],
    fx: [13, 0.8],
    fy: [13, 0.8],
    fz: [13, 0.8],
    fr: [11, 0.8],
    fp: [11, 0.8],
  };
  const REST = {
    x: 0,
    y: 0,
    face: 0,
    sq: 0,
    hx: 0,
    hy: 0,
    hz: 0,
    ex: 0,
    ey: 0,
    happy: 0,
    wink: 0,
    sL: 0,
    sR: 0,
    sY: 0,
    eW: 1,
    eH: 1,
    brow: 0,
    bL: 0,
    bR: 0,
    bA: 0,
    blush: 0.9,
    red: 0,
    spiral: 0,
    heart: 0,
    star: 0,
    clk: 0,
    ts: 0,
    tx: 0.95,
    ty: HEADY - 0.1,
    tz: -0.25,
    tr: 0,
    fs: 0,
    fx: 0.95,
    fy: HEADY,
    fz: -0.25,
    fr: 0,
    fp: 0,
  };
  const S = {},
    T = {};
  for (const k in REST) S[k] = { p: REST[k], v: 0 };
  S.y.p = 2.2;
  const kick = (k, v) => {
    if (!reduce) S[k].v += v;
  };
  function springs(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)),
      h = dt / n;
    for (let i = 0; i < n; i++)
      for (const k in T) {
        const [w, z] = SP[k],
          s = S[k];
        s.v += (w * w * (T[k] - s.p) - 2 * z * w * s.v) * h;
        s.p += s.v * h;
      }
  }
  const v = (k) => S[k].p;

  /* ---------- actions ---------- */
  let act = null,
    shake = 0,
    gestured = false,
    hold = false,
    halfW = 3,
    ready = false;
  const once = (k, t, fn) => {
    if (act.t >= t && !act.fired.has(k)) {
      act.fired.add(k);
      fn();
    }
  };
  const ACT = {
    smile: {
      D: 1.75,
      label: 'Sorrindo',
      run(t) {
        T.sq = on(t, 0, 0.13) * 0.13 + on(t, 0.13, 0.5) * -0.07;
        T.y = t > 0.13 && t < 0.52 ? 0.42 * Math.sin((Math.PI * (t - 0.13)) / 0.39) : 0;
        once('k', 0.52, () => {
          kick('sq', 2.2);
          kick('sL', -3);
          kick('sR', -3);
        });
        const w = ramp(t, 0.1, 1.45);
        T.happy = on(t, 0.1, 1.4);
        T.sL = T.sR = on(t, 0.1, 1.4);
        T.blush = 0.9 + 0.3 * w;
        T.brow = 0.5 * w;
        T.hz = 0.04 * w * Math.sin(t * 5.5);
        once('s', 0, () => {
          sfx.pop();
          buzz(12);
        });
      },
    },
    watch: {
      D: 3.1,
      label: '',
      run(t) {
        T.clk = on(t, 0.18, 2.55);
        setBub('time');
        const w = ramp(t, 0.22, 2.6, 0.25);
        T.hx = -0.18 * w;
        T.ey = 0.03 * w;
        T.eW = 1 + 0.12 * w;
        const o = ramp(t, 1.15, 2.45, 0.16);
        T.brow = o;
        T.sY = -o;
        T.sL = T.sR = -0.3 * o;
        T.eW += 0.1 * o;
        once('o', 1.15, () => {
          kick('sL', 4);
          kick('sR', -4);
        });
        if (t > 1.25 && t < 1.9) T.hz = 0.04 * Math.sin((t - 1.25) * 16) * (1 - (t - 1.25) / 0.65);
        once('p', 0.18, () => {
          sfx.pop2();
          live.textContent = 'São ' + fmt(new Date());
        });
        once('a', 0.6, sfx.tick);
        once('b', 0.95, sfx.tick);
        once('c', 1.3, sfx.tick);
      },
    },
    thumbs: {
      D: 2.2,
      label: 'Joinha',
      run(t) {
        T.ts = on(t, 0.05, 1.8);
        const w = ramp(t, 0.05, 1.85, 0.2);
        T.tx = lerp(REST.tx, Math.min(1.34, halfW - 0.3), w);
        T.ty =
          HEADY - 0.2 + (t > 0.5 && t < 0.95 ? 0.07 * Math.sin((Math.PI * (t - 0.5)) / 0.45) : 0);
        T.tz = lerp(REST.tz, 0.4, w);
        T.tr = -0.12 * w;
        T.wink = on(t, 0.35, 1.7);
        T.sR = on(t, 0.3, 1.7);
        T.sL = 0.35 * on(t, 0.3, 1.7);
        T.brow = 0.35 * w;
        T.blush = 0.9 + 0.2 * w;
        T.hz = -0.07 * w;
        T.hy = 0.1 * w;
        once('k', 0.4, () => kick('sq', -1.2));
        once('p', 0.05, sfx.pop2);
        once('a', 0.42, () => {
          sfx.ding();
          buzz(14);
        });
      },
    },
    five: {
      D: 2.5,
      label: 'Toca aqui',
      run(t) {
        T.fs = on(t, 0.03, 1.85);
        const hx = Math.min(1.45, halfW - 0.3);
        let p;
        if (t < 0.45) p = [hx, HEADY + 0.05, 0.15, 0, 0];
        else if (t < 0.62) p = [hx + 0.1, HEADY + 0.22, -0.3, -0.25, -0.35];
        else if (t < 1.15) p = [0.95, HEADY + 0.12, 3.3, 0, 0.1];
        else p = [1.3, HEADY, 0.2, 0, 0];
        if (t > 1.75) p = [0.95, HEADY, -0.25, 0, 0];
        [T.fx, T.fy, T.fz, T.fr, T.fp] = p;
        T.hx = t < 0.62 ? -0.05 * ramp(t, 0.4, 0.62, 0.1) : 0.07 * ramp(t, 0.62, 1.2, 0.12);
        T.hy = 0.1 * ramp(t, 0.1, 1.6);
        if (t > 0.35 && t < 0.62) {
          T.eW = 0.82;
          T.sL = T.sR = -0.25;
        }
        if (v('fz') > 2.8 && !act.fired.has('i')) {
          act.fired.add('i');
          shake = reduce ? 0 : 0.04;
          burstAt(FG);
          sfx.clap();
          buzz([16, 30, 16]);
          kick('sq', -1.6);
          kick('sL', -4);
          kick('sR', -4);
        }
        const af = act.fired.has('i') ? ramp(t, 0, 2.2, 0.15) : 0;
        T.happy = af > 0.5 ? 1 : 0;
        if (af > 0.5) T.sL = T.sR = 1;
        T.blush = 0.9 + 0.3 * af;
        once('w', 0.45, sfx.whoosh);
      },
    },
    walk: {
      label: 'Passeando',
      build() {
        const R = Math.max(0.7, Math.min(4.5, halfW - 1.25)),
          segs = [];
        let t = 0,
          x = 0,
          f = 0;
        const go = (to) => {
          const x0 = x,
            n = Math.max(1, Math.ceil(Math.abs(to - x0) / 0.8)),
            nf = Math.sign(to - x0) * 0.95;
          segs.push({ k: 'turn', t0: t, t1: t + 0.32, x: x0, f: nf });
          t += 0.32;
          f = nf;
          for (let i = 0; i < n; i++) {
            segs.push({
              k: 'hop',
              t0: t,
              t1: t + 0.5,
              xa: x0 + ((to - x0) * i) / n,
              xb: x0 + ((to - x0) * (i + 1)) / n,
              f,
            });
            t += 0.5;
          }
          x = to;
        };
        go(-R);
        go(R);
        go(0);
        segs.push({ k: 'turn', t0: t, t1: t + 0.5, x: 0, f: 0 });
        t += 0.5;
        return { segs, D: t + 0.2 };
      },
      run(t) {
        const Sg = act.data.segs,
          i = Sg.findIndex((s) => t < s.t1),
          s = Sg[i < 0 ? Sg.length - 1 : i],
          p = cl((t - s.t0) / (s.t1 - s.t0));
        T.sL = T.sR = 0.4;
        T.face = s.f;
        if (s.k === 'turn') {
          T.x = s.x;
          return;
        }
        if (p < 0.2) {
          T.x = s.xa;
          T.sq = 0.12;
        } else if (p < 0.85) {
          const q = (p - 0.2) / 0.65;
          T.x = lerp(s.xa, s.xb, ss(q));
          T.y = Math.sin(Math.PI * q) * 0.55;
          T.sq = -0.07;
          T.hx = -0.05;
        } else T.x = s.xb;
        once('h' + i, s.t0 + 0.1, sfx.hop);
        once('d' + i, s.t0 + 0.5 * 0.85, () => {
          kick('sq', 1.8);
          kick(i % 2 ? 'sL' : 'sR', -3.5);
          sfx.land();
        });
      },
    },
    angry: {
      D: 3.2,
      label: 'Bravo',
      run(t) {
        const w = ramp(t, 0.15, 2.85, 0.2);
        T.bA = w;
        T.eH = 1 - 0.3 * w;
        T.sL = T.sR = -0.6 * w;
        T.red = w;
        T.blush = 0.9 + 0.35 * w;
        T.hx = 0.1 * w;
        T.ey = -0.012 * w;
        if (t < 0.15) T.sq = 0.08;
        if (t > 0.35 && t < 2.45) {
          T.hz = Math.sin(t * 52) * 0.012;
          T.sY = 0.18 * Math.sin(t * 28);
        }
        T.clk = on(t, 0.45, 2.55);
        setBub('angry');
        for (const [k, t0] of [
          ['a', 0.55],
          ['b', 1.05],
          ['c', 1.55],
        ]) {
          if (t > t0 && t < t0 + 0.28) {
            T.y = 0.13 * Math.sin((Math.PI * (t - t0)) / 0.28);
            T.sq = -0.05;
          }
          once(k, t0 + 0.28, () => {
            kick('sq', 2.4);
            shake = reduce ? 0 : 0.025;
            sfx.stomp();
            buzz(18);
          });
        }
        if (t > 2.6) T.sY = -0.35 * ramp(t, 2.6, 3.2, 0.1);
        once('g', 0.3, sfx.growl);
        once('x', 2.65, sfx.puff);
      },
    },
    sad: {
      D: 3.7,
      label: 'Triste',
      run(t) {
        const w = ramp(t, 0.2, 3.3, 0.35);
        T.bA = -w;
        T.brow = 0.25 * w;
        T.ey = -0.03 * w;
        T.eH = 1 - 0.12 * w;
        T.eW = 1 - 0.04 * w;
        T.sL = T.sR = -0.85 * w;
        T.sY = -0.55 * w;
        T.hx = 0.14 * w;
        T.hz = 0.05 * w;
        T.blush = 0.9 - 0.4 * w;
        T.sq = 0.03 * w;
        tearP = t > 0.8 && t < 3.1 ? (t - 0.8) / 2.3 : -1;
        once('s', 0.25, sfx.sad);
      },
    },
    sleep: {
      D: 4.5,
      label: 'Com sono',
      run(t) {
        const w = ramp(t, 0.1, 4.1, 0.35),
          nod = t < 2.3 ? ss(cl((t - 0.2) / 2)) : 0.8 * ss(cl((t - 2.7) / 1.4)),
          jolt = ramp(t, 2.3, 2.75, 0.06);
        T.eH = lerp(1, 0.14, w * nod * (1 - jolt)) + 0.12 * jolt;
        T.eW = 1 + 0.12 * jolt;
        T.brow = 0.8 * jolt - 0.15 * w;
        T.hx = 0.26 * nod * (1 - jolt) * w - 0.05 * jolt;
        T.hz = 0.05 * nod * w * (1 - jolt);
        T.sY = -0.25 * w + 0.12 * Math.sin(t * 2.6) * w * (1 - jolt);
        T.sL = T.sR = -0.2 * w;
        T.clk = on(t, 0.6, 2.3) || on(t, 3.1, 4);
        setBub('zzz');
        once('j', 2.3, () => {
          kick('sq', -1.8);
          kick('sL', 4);
          kick('sR', 4);
          sfx.pop2();
        });
        once('z1', 0.8, sfx.snore);
        once('z2', 1.8, sfx.snore);
        once('z3', 3.3, sfx.snore);
      },
    },
    think: {
      D: 3.4,
      label: 'Pensando',
      run(t) {
        const w = ramp(t, 0.15, 2.05, 0.2),
          a = ramp(t, 2.0, 3.05, 0.12);
        T.ex = 0.032 * w;
        T.ey = 0.035 * w;
        T.bR = 0.95 * w;
        T.bL = -0.15 * w;
        T.hz = -0.08 * w;
        T.hy = 0.08 * w;
        T.sL = 0.35 * w + (w > 0.5 ? 0.12 * Math.sin(t * 9) : 0);
        T.sR = -0.25 * w;
        T.clk = on(t, 0.35, 2.95);
        setBub(t < 2 ? 'dots' : 'bang');
        if (a > 0) {
          T.brow = a;
          T.eW = 1 + 0.14 * a;
          T.sL = T.sR = a;
          T.bR = T.bL = 0;
        }
        once('a', 2.0, () => {
          kick('clk', -4);
          kick('sq', -1.6);
          sfx.ding();
        });
      },
    },
    love: {
      D: 3.2,
      label: 'Apaixonado',
      run(t) {
        const w = ramp(t, 0.1, 2.85, 0.2);
        T.heart = on(t, 0.1, 2.8);
        T.blush = 0.9 + 0.6 * w;
        T.sL = T.sR = w;
        T.brow = 0.4 * w;
        T.hz = 0.06 * w * Math.sin(t * 3.2);
        T.y += 0.08 * w;
        T.clk = on(t, 0.3, 2.6);
        setBub('love');
        once('a', 0.12, () => {
          sfx.ding();
          kick('sq', -1.4);
        });
        once('b', 1.3, () => tone(988, 988, 0.25, 'sine', 0.035));
      },
    },
    e404: {
      D: 4.6,
      label: 'Página não encontrada',
      run(t) {
        const w = ramp(t, 0.1, 4.2, 0.25);
        T.ex =
          t < 0.7
            ? -0.034 * ramp(t, 0.15, 0.7, 0.12)
            : t < 1.3
              ? 0.034 * ramp(t, 0.7, 1.3, 0.12)
              : 0;
        T.hy =
          t < 0.7 ? -0.1 * ramp(t, 0.15, 0.7, 0.12) : t < 1.3 ? 0.1 * ramp(t, 0.7, 1.3, 0.12) : 0;
        T.bL = 0.9 * w;
        T.bR = -0.1 * w;
        T.hz = 0.09 * w;
        if (t < 1.55) {
          T.sL = 0.14 * Math.sin(t * 10);
          T.sR = -0.14 * Math.sin(t * 10);
        }
        T.clk = on(t, 0.2, 4.15);
        setBub(t < 1.55 ? 'q' : '404');
        if (t > 1.55) {
          const q = ramp(t, 1.55, 4.15, 0.2);
          T.brow = 0.5 * q;
          T.eW = 1 - 0.08 * q;
          T.sL = T.sR = -0.35 * q;
          if (t < 1.9) {
            T.sq = -0.06;
            T.y = 0.1 * Math.sin((Math.PI * (t - 1.55)) / 0.35);
          }
        }
        once('q', 0.2, sfx.pop2);
        once('f', 1.55, () => {
          kick('clk', -5);
          sfx.uhoh();
          buzz([10, 40, 10]);
        });
        once('l', 1.9, () => kick('sq', 1.6));
      },
    },
    dizzy: {
      D: 3.8,
      label: 'Tonto',
      run(t) {
        const w = ramp(t, 0, 2.95, 0.15),
          dec = 1 - cl((t - 1.8) / 1.1) * 0.6;
        T.spiral = on(t, 0, 2.85);
        T.star = on(t, 0.05, 2.9);
        T.hx = 0.11 * Math.sin(t * 5.2) * w * dec;
        T.hz = 0.13 * Math.cos(t * 5.2) * w * dec;
        T.x = 0.07 * Math.sin(t * 2.6) * w;
        T.sL = -0.4 * w + 0.25 * Math.sin(t * 6) * w;
        T.sR = -0.4 * w - 0.25 * Math.sin(t * 6) * w;
        T.sY = -0.3 * w;
        if (t > 2.85 && t < 3.5) {
          const q = (t - 2.85) / 0.65;
          T.hy = 0.22 * Math.sin(q * Math.PI * 4) * (1 - q);
        }
        once('w', 0, sfx.dizzy);
        once('s', 2.85, () => {
          sfx.shake();
          kick('sq', -1.5);
        });
        once('b', 3.5, () => {
          kick('sL', -4);
          kick('sR', -4);
        });
      },
    },
  };

  /* ---------- ui ---------- */
  const nav = $('#menu'),
    hov = nav.querySelector('.hov'),
    actI = nav.querySelector('.act'),
    btns = [...nav.querySelectorAll('button')],
    live = $('#live'),
    hint = $('#hint'),
    clockEl = $('#clock'),
    clockT = $('#clockT');
  const fmt = (d) =>
    String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const BUB = {
    time: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 1.8"/></svg><span id="clockT"></span>',
    404: '<div class="b404"><b>404</b><small>Página não encontrada</small></div>',
    q: '<b class="big">?</b>',
    bang: '<b class="big">!</b>',
    angry: '<b class="grawl">#@!%</b>',
    zzz: '<span class="zzz"><i>Z</i><i>z</i><i>z</i></span>',
    dots: '<span class="dots"><i></i><i></i><i></i></span>',
    love: '<svg class="heart" viewBox="0 0 24 24"><path d="M12 20.5s-8-4.9-8-11a4.5 4.5 0 0 1 8-2.9 4.5 4.5 0 0 1 8 2.9c0 6.1-8 11-8 11z"/></svg>',
  };
  let bubKind = '';
  function setBub(k) {
    if (k !== bubKind) {
      bubKind = k;
      clockEl.innerHTML = BUB[k];
    }
  }
  // embed options (see the notes at the top of the file)
  const QP = new URLSearchParams(location.search),
    UI = QP.get('ui') !== '0',
    MUTE = QP.get('som') === '0';
  {
    const b = QP.get('bg'),
      c = b === 'transparent' ? 'transparent' : /^[0-9a-f]{3,8}$/i.test(b || '') ? '#' + b : null;
    if (c) {
      html.style.setProperty('--bg', c);
      html.style.background = c;
    }
    const n = QP.get('nome');
    if (n) $('header').textContent = n.slice(0, 60);
    if (!UI) {
      html.classList.add('noui');
      $('#front').hidden = true;
    }
  }
  const loopId =
      location.hash === '#404'
        ? 'e404'
        : Object.hasOwn(ACT, QP.get('loop'))
          ? QP.get('loop')
          : null,
    startId = Object.hasOwn(ACT, QP.get('anim')) ? QP.get('anim') : null;
  const tell = (m) => {
    try {
      if (parent !== window) parent.postMessage(m, location.origin);
    } catch (e) {}
  };
  function place(el, b) {
    if (!b) {
      el.style.opacity = 0;
      return;
    }
    const r = b.getBoundingClientRect(),
      n = nav.getBoundingClientRect(),
      first = getComputedStyle(el).opacity === '0';
    if (first) el.style.transition = 'none';
    el.style.width = r.width + 'px';
    el.style.height = r.height + 'px';
    el.style.translate = `${r.left - n.left + nav.scrollLeft}px ${r.top - n.top}px`;
    if (first) {
      el.offsetWidth;
      el.style.transition = '';
    }
    el.style.opacity = 1;
  }
  function setActive(name) {
    btns.forEach((b) => {
      const o = b.dataset.a === name;
      b.classList.toggle('on', o);
      b.setAttribute('aria-pressed', o);
    });
    place(
      actI,
      btns.find((b) => b.dataset.a === name),
    );
  }
  function play(name) {
    if (!ready) return;
    const A = ACT[name];
    act = { name, t: 0, fired: new Set(), D: A.D };
    if (A.build) {
      act.data = A.build();
      act.D = act.data.D;
    }
    setActive(name);
    if (A.label) live.textContent = A.label;
  }
  function stop() {
    act = null;
    setActive(null);
    if (loopId)
      setTimeout(() => {
        if (!act) play(loopId);
      }, 1400);
  }
  let hinted = store.get('bigode-hint3') === '1';
  if (hinted) hint.classList.add('gone');
  function hideHint() {
    if (!hinted) {
      hinted = true;
      hint.classList.add('gone');
      store.set('bigode-hint3', '1');
    }
  }
  const press = (el) => {
    el.addEventListener('pointerdown', () => {
      el.classList.add('pressed');
      gesture();
    });
    for (const e of ['pointerup', 'pointerleave', 'pointercancel'])
      el.addEventListener(e, () => el.classList.remove('pressed'));
  };
  btns.forEach((b) => {
    press(b);
    b.addEventListener('click', () => {
      play(b.dataset.a);
      hideHint();
      buzz(6);
      if (dock.classList.contains('ovf'))
        b.scrollIntoView({
          behavior: reduce ? 'auto' : 'smooth',
          inline: 'center',
          block: 'nearest',
        });
    });
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') place(hov, b);
    });
  });
  nav.addEventListener('pointerleave', () => place(hov, null));
  // arrows to page through the animations when they don't all fit
  const dock = $('#dock'),
    prevB = $('#prev'),
    nextB = $('#next');
  function edges() {
    const m = nav.scrollWidth - nav.clientWidth,
      x = nav.scrollLeft;
    prevB.disabled = x < 4;
    nextB.disabled = x > m - 4;
    nav.classList.toggle('fl', x > 4);
    nav.classList.toggle('fr', x < m - 4);
  }
  nav.addEventListener('scroll', edges, { passive: true });
  for (const [b, d] of [
    [prevB, -1],
    [nextB, 1],
  ]) {
    press(b);
    b.addEventListener('click', () => {
      if (b.disabled) return;
      nav.scrollBy({
        left: d * Math.max(140, nav.clientWidth * 0.7),
        behavior: reduce ? 'auto' : 'smooth',
      });
      buzz(5);
    });
  }
  btns.forEach((b) =>
    b.addEventListener('focus', () => {
      if (dock.classList.contains('ovf'))
        b.scrollIntoView({
          behavior: reduce ? 'auto' : 'smooth',
          inline: 'nearest',
          block: 'nearest',
        });
    }),
  );
  addEventListener('keydown', (e) => {
    if (/^[0-9]$/.test(e.key)) {
      const b = btns[(+e.key + 9) % 10];
      if (b) {
        b.focus();
        play(b.dataset.a);
        hideHint();
        gesture();
      }
      return;
    }
    if (e.key === 'Escape') {
      stop();
      return;
    }
    if (e.key === 'Home' || e.key === 'f' || e.key === 'F') {
      faceFront();
      return;
    }
    const i = btns.indexOf(document.activeElement);
    const N = btns.length;
    if (['ArrowDown', 'ArrowRight'].includes(e.key)) {
      btns[(i + 1) % N].focus();
      e.preventDefault();
    }
    if (['ArrowUp', 'ArrowLeft'].includes(e.key)) {
      btns[(i + N - 1) % N].focus();
      e.preventDefault();
    }
  });
  addEventListener('pointermove', (e) => html.classList.toggle('m', e.pointerType === 'mouse'), {
    passive: true,
  });

  // sound (soft, short, low)
  let ac = null;
  function gesture() {
    gestured = true;
    if (MUTE) return;
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) {}
    }
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  }
  function tone(f0, f1, dur, type = 'sine', vol = 0.08, delay = 0) {
    if (!ac) return;
    const t = ac.currentTime + delay,
      o = ac.createOscillator(),
      g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  function noise(dur, vol, f) {
    if (!ac) return;
    const n = (ac.sampleRate * dur) | 0,
      b = ac.createBuffer(1, n, ac.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const s = ac.createBufferSource(),
      bp = ac.createBiquadFilter(),
      g = ac.createGain();
    s.buffer = b;
    bp.type = 'bandpass';
    bp.frequency.value = f;
    bp.Q.value = 0.9;
    g.gain.value = vol;
    s.connect(bp).connect(g).connect(ac.destination);
    s.start();
  }
  const sfx = {
    pop: () => {
      tone(300, 620, 0.12, 'sine', 0.07);
      tone(600, 900, 0.1, 'triangle', 0.025, 0.05);
    },
    pop2: () => tone(380, 760, 0.1, 'sine', 0.05),
    tick: () => tone(2000, 1800, 0.02, 'sine', 0.02),
    ding: () => {
      tone(784, 784, 0.28, 'sine', 0.045);
      tone(1175, 1175, 0.32, 'sine', 0.025, 0.05);
    },
    clap: () => {
      noise(0.12, 0.35, 1500);
      tone(160, 80, 0.12, 'sine', 0.09);
    },
    whoosh: () => noise(0.22, 0.07, 650),
    hop: () => tone(230, 460, 0.12, 'sine', 0.04),
    land: () => tone(140, 70, 0.08, 'sine', 0.06),
    thud: () => tone(120, 45, 0.24, 'sine', 0.1),
    stomp: () => tone(95, 45, 0.18, 'sine', 0.11),
    growl: () => {
      tone(120, 85, 0.55, 'sawtooth', 0.016);
      noise(0.5, 0.03, 260);
    },
    puff: () => noise(0.35, 0.06, 520),
    sad: () => {
      tone(392, 330, 0.32, 'sine', 0.045);
      tone(330, 262, 0.5, 'sine', 0.045, 0.3);
    },
    snore: () => {
      noise(0.6, 0.035, 320);
      tone(92, 80, 0.6, 'sine', 0.02);
    },
    uhoh: () => {
      tone(520, 520, 0.14, 'sine', 0.05);
      tone(392, 370, 0.24, 'sine', 0.05, 0.17);
    },
    shake: () => noise(0.28, 0.06, 900),
    dizzy: () => {
      for (let i = 0; i < 5; i++)
        tone(i % 2 ? 820 : 560, i % 2 ? 560 : 820, 0.2, 'sine', 0.028, i * 0.18);
    },
  };
  const buzz = (p) => {
    if (gestured && navigator.vibrate)
      try {
        navigator.vibrate(p);
      } catch (e) {}
  };

  /* ---------- layout & camera: centred, frontal ---------- */
  let W = 0,
    H = 0,
    dist = 0,
    distT = 0,
    CY = 0;
  const tan = Math.tan(THREE.MathUtils.degToRad(2));
  let camLock = false;
  function layout() {
    if (camLock) return;
    W = innerWidth;
    H = innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const m = $('#dock').getBoundingClientRect(),
      T0 = UI
        ? $('header').getBoundingClientRect().bottom + 8
        : Math.min(92, H * (H <= 280 ? 0.11 : 0.2)),
      B = UI && m.height ? H - m.top + 10 : 6;
    const fh = H - T0 - B,
      fw = W;
    distT = Math.max((3.2 * (H / fh)) / (2 * tan), ((W < 600 ? 2.75 : 3.4) * H) / (2 * tan * fw));
    if (!dist) dist = distT;
    {
      const d = $('#dock');
      d.classList.toggle('ovf', nav.scrollWidth > innerWidth - 12);
      requestAnimationFrame(() => edges());
    }
    halfW = (fw * distT * tan) / H;
    CY = HEADY + 0.2;
    camera.setViewOffset(W, H, 0, -(T0 - B) / 2, W, H);
    camera.updateProjectionMatrix();
    if (act) setActive(act.name);
  }
  addEventListener('resize', layout);
  new ResizeObserver(layout).observe($('#dock'));
  layout();

  /* ---------- stage interaction ---------- */
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2();
  let spinIdle = 0,
    down = null,
    dragging = false,
    spin = 0,
    spinV = 0,
    spinW = 0,
    viewLock = null,
    facing = false,
    frontShown = false;
  const hit = (e) => {
    if (!hitMesh) return false;
    ndc.set((e.clientX / W) * 2 - 1, -(e.clientY / H) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(hitMesh, false).length > 0;
  };
  const frontB = $('#front');
  function faceFront() {
    if (viewLock !== null) return;
    facing = true;
    spinV = 0;
    buzz(8);
  }
  frontB.addEventListener('click', faceFront);
  // rotation: the head follows the finger 1:1, and keeps the speed the finger had when it let go
  const RPX = 0.012;
  let hist = [];
  const flick = () => {
    const t = performance.now(),
      a = hist[0],
      b = hist[hist.length - 1];
    if (!a || t - b[0] > 80 || b[0] - a[0] < 8) return 0;
    return cl(((b[1] - a[1]) / (b[0] - a[0])) * 1000 * RPX, -24, 24);
  };
  canvas.addEventListener('pointerdown', (e) => {
    gesture();
    const g = ready && hit(e);
    if (!g) {
      facing = false;
      spinW = 0;
      spinV = 0;
    }
    down = { x: e.clientX, y: e.clientY, lx: e.clientX, grab: g, t0: performance.now() };
    dragging = false;
    hist = [[performance.now(), e.clientX]];
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_) {}
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!down) {
      if (e.pointerType === 'mouse' && ready) canvas.style.cursor = hit(e) ? 'grab' : 'ew-resize';
      return;
    }
    // on the head: a quick sideways swipe spins him; holding, or dragging up/down, picks him up
    if (down.grab && PH.mode !== 'held') {
      const dx = e.clientX - down.x,
        dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 4) {
        if (Math.abs(dx) > Math.abs(dy) * 1.2 && performance.now() - down.t0 < 200) {
          down.grab = false;
          facing = false;
          spinW = 0;
          spinV = 0;
        } else grabStart(down.x, down.y);
      }
    }
    if (down.grab) {
      if (PH.mode === 'held') grabMove(e.clientX, e.clientY);
      return;
    }
    if (!dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 3) {
      dragging = true;
      canvas.style.cursor = 'grabbing';
      hideHint();
    }
    if (dragging) {
      spin += (e.clientX - down.lx) * RPX;
      down.lx = e.clientX;
      const t = performance.now();
      hist.push([t, e.clientX]);
      while (hist.length > 2 && t - hist[0][0] > 100) hist.shift();
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (down && down.grab) {
      if (PH.mode === 'held') release();
      else if (ready && hit(e)) {
        play('smile');
        hideHint();
      }
      canvas.style.cursor = 'grab';
      down = null;
      return;
    }
    if (dragging) {
      spinV = flick();
      canvas.style.cursor = 'ew-resize';
    }
    down = null;
    dragging = false;
  });
  canvas.addEventListener('pointercancel', () => {
    if (PH.mode === 'held') release();
    if (dragging) spinV = flick();
    down = null;
    dragging = false;
  });
  const tv = new THREE.Vector3();
  function toScreen(o) {
    o.getWorldPosition(tv);
    tv.project(camera);
    return [((tv.x + 1) / 2) * W, ((1 - tv.y) / 2) * H];
  }
  function burstAt(o) {
    const [x, y] = toScreen(o);
    const d = document.createElement('div');
    d.className = 'burst';
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    document.body.append(d);
    setTimeout(() => d.remove(), 700);
  }

  /* ---------- grab, throw, bounce (Pou style) ---------- */
  // While held he follows the pointer on a stiff spring, so he lags, swings and stretches with the motion.
  // Let go and he flies with that speed, bounces off the walls, ceiling and floor like a jelly ball,
  // and stays wherever he finally lands.
  const PH = {
    mode: null,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    gx: 0,
    gy: 0,
    ox: 0,
    oy: 0,
    jx: 0,
    jvx: 0,
    jy: 0,
    jvy: 0,
    tilt: 0,
    bounces: 0,
    energy: 0,
    squeak: 0,
  };
  let homeX = 0;
  const plane0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),
    wp = new THREE.Vector3();
  function toWorld(cx, cy) {
    ndc.set((cx / W) * 2 - 1, -(cy / H) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane0, wp) ? { x: wp.x, y: wp.y } : null;
  }
  function box() {
    const t = toWorld(W / 2, 0),
      wl = Math.max(0.2, halfW - 1.02);
    return { L: -wl, R: wl, T: Math.max(0.8, (t ? t.y : 6) - 2.45), F: 0 };
  }
  function grabStart(cx, cy) {
    const w = toWorld(cx, cy);
    if (!w) return;
    act = null;
    hold = false;
    if (!PH.mode) {
      PH.x = S.x.p;
      PH.y = S.y.p;
      PH.vx = PH.vy = 0;
    }
    PH.mode = 'held';
    PH.ox = w.x - PH.x;
    PH.oy = w.y - PH.y;
    PH.gx = PH.x;
    PH.gy = PH.y;
    PH.bounces = 0;
    PH.energy = 0;
    PH.jvy -= 2.5;
    canvas.style.cursor = 'grabbing';
    hideHint();
    buzz(12);
    tone(420, 760, 0.16, 'sine', 0.05);
    tone(760, 620, 0.14, 'triangle', 0.03, 0.14);
  }
  function grabMove(cx, cy) {
    const w = toWorld(cx, cy);
    if (!w) return;
    PH.gx = w.x - PH.ox;
    PH.gy = w.y - PH.oy;
  }
  function release() {
    const sp = Math.hypot(PH.vx, PH.vy),
      k = sp > 30 ? 30 / sp : 1;
    PH.vx *= k;
    PH.vy *= k;
    PH.mode = 'fly';
    tone(700, 380, 0.18, 'sine', 0.04);
  }
  function impact(n, v) {
    PH.bounces++;
    PH.energy += v;
    const a = Math.min(5.5, v * 0.3);
    if (n === 'y') PH.jvy += a;
    else PH.jvx += a;
    if (v > 3) {
      sfx.thud();
      buzz(Math.min(30, 8 + v * 1.2));
      shake = reduce ? 0 : Math.min(0.035, v * 0.0016);
    } else sfx.land();
  }
  function physStep(dt) {
    const B = box(),
      n = Math.max(1, Math.ceil(dt * 240)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      if (PH.mode === 'held') {
        const gx = cl(PH.gx, B.L - 0.15, B.R + 0.15),
          gy = cl(PH.gy, -0.2, B.T - 0.05),
          k = 230,
          c = 2 * 0.62 * Math.sqrt(k);
        PH.vx += (k * (gx - PH.x) - c * PH.vx) * h;
        PH.vy += (k * (gy - PH.y) - c * PH.vy - 9) * h;
        PH.x += PH.vx * h;
        PH.y += PH.vy * h;
      } else if (PH.mode === 'fly') {
        PH.vy -= 34 * h;
        PH.vx *= 1 - 0.12 * h;
        PH.x += PH.vx * h;
        PH.y += PH.vy * h;
        if (PH.x < B.L) {
          PH.x = B.L;
          if (PH.vx < 0) {
            impact('x', -PH.vx);
            PH.vx = -PH.vx * 0.78;
          }
        }
        if (PH.x > B.R) {
          PH.x = B.R;
          if (PH.vx > 0) {
            impact('x', PH.vx);
            PH.vx = -PH.vx * 0.78;
          }
        }
        if (PH.y > B.T) {
          PH.y = B.T;
          if (PH.vy > 0) {
            impact('y', PH.vy * 0.6);
            PH.vy = -PH.vy * 0.6;
          }
        }
        if (PH.y < B.F) {
          PH.y = B.F;
          if (PH.vy < 0) {
            const v = -PH.vy;
            impact('y', v);
            if (v < 2.4) {
              PH.vy = 0;
              if (Math.abs(PH.vx) < 0.6) land();
              else PH.vx *= Math.exp(-h * 9);
            } else {
              PH.vy = v * 0.64;
              PH.vx *= 0.82;
            }
          } else if (PH.vy === 0) {
            PH.vx *= Math.exp(-h * 9);
            if (Math.abs(PH.vx) < 0.6) land();
          }
        }
      } else break;
    }
  }
  function land() {
    const e = PH.energy,
      b = PH.bounces;
    PH.mode = null;
    homeX = PH.x;
    S.x.p = PH.x;
    S.x.v = 0;
    S.y.p = 0;
    S.y.v = 0;
    kick('sq', 1.2);
    setTimeout(() => {
      if (act || PH.mode) return;
      play(e > 55 || b > 6 ? 'dizzy' : e > 22 ? 'angry' : 'smile');
    }, 220);
  }

  /* ---------- loop ---------- */
  let last = performance.now(),
    Tm = 0,
    blinkIn = 2.4,
    blinkT = -1,
    twIn = 8,
    landed = false,
    glance = 0,
    glanceT = 0,
    tearP = -1,
    dizzyE = 0,
    lastSpin = 0;
  const clockAnchor = new THREE.Object3D();
  char.add(clockAnchor);
  // he keeps looking at the pointer: head turns, eyes lead a little ahead of it
  let LP = { x: 0, y: 0, on: false, t: 0, touch: false },
    lookW = 0,
    lookX = 0,
    lookY = 0;
  addEventListener(
    'pointermove',
    (e) => {
      LP.x = e.clientX;
      LP.y = e.clientY;
      LP.on = true;
      LP.t = performance.now();
      LP.touch = e.pointerType !== 'mouse';
    },
    { passive: true },
  );
  addEventListener(
    'pointerdown',
    (e) => {
      LP.x = e.clientX;
      LP.y = e.clientY;
      LP.on = true;
      LP.t = performance.now();
      LP.touch = e.pointerType !== 'mouse';
    },
    { passive: true },
  );
  document.documentElement.addEventListener('mouseleave', () => {
    LP.on = false;
  });
  addEventListener('blur', () => {
    LP.on = false;
  });
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) {
      last = now;
      return;
    }
    if (!UI && now - last < (act || PH.mode || walking || facing || spinV || turning ? 14 : 39))
      return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    Tm += dt;
    Object.assign(T, REST);
    if (!reduce) {
      T.y = 0.028 * Math.sin(Tm * 1.5);
      T.sq = 0.006 * Math.sin(Tm * 1.5 + 1.4);
    }
    if (!act && glanceT > 0 && lookW < 0.3) {
      T.ex = 0.03 * glance * ramp(1.1 - glanceT, 0, 1.1, 0.2);
    }
    tearP = -1;
    if (act) {
      ACT[act.name].run(act.t);
      if (!hold) act.t += dt;
      if (act.t >= act.D) {
        const n = act.name;
        stop();
        tell({ mascote: 'ended', anim: n });
      }
    }
    if (walking) {
      // One half-second beat, with the same compression and sound cues as walk.
      const p = (walking.elapsed += dt) / 0.5;
      const foot = Math.floor(p);
      const phase = p - foot;
      T.face = walking.dir * 0.95;
      T.sL = T.sR = 0.4;
      T.x = 0;
      if (phase < 0.2) T.sq = 0.12;
      else if (phase < 0.85) {
        if (walking.hop !== foot) {
          walking.hop = foot;
          sfx.hop();
        }
        T.y = Math.sin((Math.PI * (phase - 0.2)) / 0.65) * 0.55;
        T.sq = -0.07;
        T.hx = -0.05;
      } else if (walking.land !== foot) {
        walking.land = foot;
        kick('sq', 1.8);
        kick(foot % 2 ? 'sL' : 'sR', -3.5);
        sfx.land();
      }
    }
    if (act) T.x = cl(T.x + homeX, -(halfW - 1.02), halfW - 1.02);
    else T.x = homeX;
    if (PH.mode === 'held') {
      const f = Math.sin(Tm * 34);
      T.eW = 1.24;
      T.eH = 1.32;
      T.brow = 0.9;
      T.bA = -0.6;
      T.sL = -0.45 + 0.55 * f;
      T.sR = -0.45 - 0.55 * f;
      T.sY = 0.3;
      T.blush = 1.35;
      T.hz += 0.07 * Math.sin(Tm * 19);
      T.hx += 0.05 * Math.sin(Tm * 13);
      T.ey = 0.015;
      T.clk = 1;
      setBub('bang');
      PH.squeak -= dt;
      if (PH.squeak < 0) {
        PH.squeak = 0.55 + Math.random() * 0.4;
        tone(880 + Math.random() * 240, 640, 0.09, 'sine', 0.022);
      }
    } else if (PH.mode === 'fly') {
      T.eW = 1.16;
      T.eH = 1.26;
      T.brow = 0.7;
      T.bA = -0.35;
      T.sL = T.sR = -0.35;
      T.sY = -0.25;
    }
    if (!reduce && ready && !PH.mode && !walking) {
      const on = LP.on && (!LP.touch || performance.now() - LP.t < 1800);
      lookW += ((on ? 1 : 0) - lookW) * (1 - Math.exp(-dt * (on ? 6 : 2.5)));
      tv.set(S.x.p, S.y.p + HEADY, 0).project(camera);
      const hx0 = ((tv.x + 1) / 2) * W,
        hy0 = ((1 - tv.y) / 2) * H;
      const tx = Math.tanh((LP.x - hx0) / Math.max(200, innerWidth * 0.32)),
        ty = Math.tanh((LP.y - hy0) / Math.max(200, innerHeight * 0.3));
      if (Number.isFinite(tx) && Number.isFinite(ty)) {
        lookX += (tx - lookX) * (1 - Math.exp(-dt * 12));
        lookY += (ty - lookY) * (1 - Math.exp(-dt * 12));
      }
      const k =
        lookW *
        Math.max(0, Math.cos(spin)) *
        (!act ? 1 : ['dizzy', 'walk', 'sleep', 'e404'].includes(act.name) ? 0.2 : 0.55);
      T.hy += lookX * 0.42 * k;
      T.hx += lookY * 0.2 * k;
      T.hz -= lookX * 0.05 * k;
      T.ex += lookX * 0.034 * k;
      T.ey -= lookY * 0.026 * k;
    }
    springs(dt);
    if (!landed && S.y.p < 0.06) {
      landed = true;
      kick('sq', 2.4);
      sfx.thud();
    }
    if (down && down.grab && !PH.mode && performance.now() - down.t0 > 200)
      grabStart(down.x, down.y);
    if (PH.mode && !externalMotion) physStep(dt);
    {
      const jk = 420,
        jc = 11;
      PH.jvx += (-jk * PH.jx - jc * PH.jvx) * dt;
      PH.jx += PH.jvx * dt;
      PH.jvy += (-jk * PH.jy - jc * PH.jvy) * dt;
      PH.jy += PH.jvy * dt;
      if (Math.abs(PH.jx) > 0.45) PH.jx = Math.sign(PH.jx) * 0.45;
      if (Math.abs(PH.jy) > 0.45) PH.jy = Math.sign(PH.jy) * 0.45;
    }
    const tiltT = PH.mode
      ? cl(-PH.vx * 0.045, -0.55, 0.55) + (PH.mode === 'held' ? 0.04 * Math.sin(Tm * 9) : 0)
      : 0;
    PH.tilt += (tiltT - PH.tilt) * (1 - Math.exp(-dt * 10));
    char.position.set(PH.mode ? PH.x : v('x'), PH.mode ? PH.y : v('y'), 0);
    char.rotation.z = PH.tilt;
    if (viewLock !== null) spin = viewLock;
    else if (!down && !turning) {
      if (facing) {
        const tg = Math.round(spin / (Math.PI * 2)) * Math.PI * 2;
        spinV = 0;
        spinW += ((tg - spin) * 60 - spinW * 14) * dt;
        spin += spinW * dt;
        if (Math.abs(tg - spin) < 0.002 && Math.abs(spinW) < 0.02) {
          spin = tg;
          spinW = 0;
          facing = false;
        }
      } else {
        spin += spinV * dt;
        spinV *= Math.exp(-dt * 2.2);
        if (Math.abs(spinV) < 0.03) spinV = 0;
      }
    }
    {
      const off = Math.abs(spin - Math.round(spin / (Math.PI * 2)) * Math.PI * 2) > 0.12 && !facing;
      // left turned away: after ~3.5 s at rest he turns back to face you on his own
      if (off && !down && !turning && !spinV && viewLock === null && PH.mode !== 'held') {
        spinIdle += dt;
        if (spinIdle > 3.5) {
          spinIdle = 0;
          facing = true;
          spinW = 0;
        }
      } else spinIdle = 0;
      if (UI && off !== frontShown) {
        frontShown = off;
        frontB.classList.toggle('show', off);
        frontB.tabIndex = off ? 0 : -1;
        frontB.setAttribute('aria-hidden', !off);
      }
    }
    char.rotation.y = v('face') + spin;
    // spinning him a lot makes him dizzy
    dizzyE = dizzyE * Math.exp(-dt * 0.3) + (viewLock === null ? Math.abs(spin - lastSpin) : 0);
    lastSpin = spin;
    if (dizzyE > 12 && ready && !(act && act.name === 'dizzy')) {
      dizzyE = 0;
      play('dizzy');
      hideHint();
    }
    const sq = v('sq');
    let SX = 1 - PH.jx + PH.jy * 0.55,
      SY = 1 - PH.jy + PH.jx * 0.55;
    if (PH.mode) {
      const sp = Math.hypot(PH.vx, PH.vy) + 1e-6,
        st = Math.min(0.26, sp * 0.011);
      SY *= 1 + (st * Math.abs(PH.vy)) / sp - (st * 0.5 * Math.abs(PH.vx)) / sp;
      SX *= 1 + (st * Math.abs(PH.vx)) / sp - (st * 0.5 * Math.abs(PH.vy)) / sp;
      if (PH.mode === 'held') {
        SY *= 1.07;
        SX *= 0.965;
      }
    }
    sqG.scale.set((1 + sq * 0.5) * SX, (1 - sq) * SY, (1 + sq * 0.5) * SX);
    pivot.rotation.set(v('hx'), v('hy'), v('hz'));
    blinkIn -= dt;
    if (blinkIn < 0 && blinkT < 0) {
      blinkT = 0;
      blinkIn = 2.4 + Math.random() * 3.5;
    }
    let bl = 0;
    if (blinkT >= 0) {
      blinkT += dt;
      bl = Math.sin(Math.PI * cl(blinkT / 0.17));
      if (blinkT > 0.17) blinkT = -1;
    }
    const hp_ = cl(v('happy')),
      wk = cl(v('wink'));
    const spv = cl(v('spiral')),
      htv = cl(v('heart'), 0, 1.3),
      alt = 1 - Math.min(1, Math.max(spv, htv)),
      beat = 1 + 0.12 * Math.max(0, Math.sin(Tm * 7.5)) ** 3;
    eyes.forEach((o, i) => {
      const c = Math.max(hp_, i === 0 ? wk : 0),
        ew = v('eW'),
        eh = Math.max(0.05, v('eH'));
      o.e.scale.set(
        EYE.rx * ew * alt + 0.001,
        EYE.ry * ew * eh * alt * Math.max(0.03, (1 - bl) * (1 - c)) + 0.001,
        0.042,
      );
      arcs[i].scale.setScalar(Math.max(0.001, c * alt));
      o.sp.scale.setScalar(Math.max(0.001, spv));
      o.sp.rotation.z = -Tm * 7;
      o.ht.scale.setScalar(Math.max(0.001, htv * beat));
      o.g.position.set(o.base.x + v('ex') * alt, o.base.y + v('ey') * alt, o.base.z);
    });
    const sv = Math.max(0, v('star'));
    starG.visible = sv > 0.01;
    starG.scale.setScalar(Math.max(0.001, sv * 1.25));
    starG.userData.spin.rotation.y = Tm * 3.4;
    starG.userData.spin.children.forEach((m) => {
      m.rotation.y = -Tm * 3.4 - m.userData.a;
      m.rotation.z = Tm * 2;
    });
    tear.visible = tearP >= 0;
    if (tearP >= 0) {
      const q = tearP,
        x = -0.45 - 0.17 * ss(q),
        y = -0.02 - 0.36 * ss(q),
        sc = ss(cl(q / 0.15)) * ss(cl((1 - q) / 0.15));
      tear.position.set(x, y, faceZ(x, y) + 0.018);
      tear.scale.set(0.042 * sc, 0.058 * sc, 0.03 * sc);
    }
    if (!walking && !act && !reduce) {
      twIn -= dt;
      if (twIn < 0) {
        twIn = 6 + Math.random() * 6;
        const r = Math.random();
        if (r < 0.5) {
          kick('sL', -5);
          setTimeout(() => kick('sR', -5), 110);
        } else {
          T.ex = 0;
          glance = Math.random() < 0.5 ? -1 : 1;
          glanceT = 1.1;
        }
      }
    }
    if (glanceT > 0) {
      glanceT -= dt;
    }
    const sl = v('sL'),
      sr = v('sR'),
      sy = v('sY');
    SU.uL.value = sl;
    SU.uR.value = sr;
    SU.uY.value = sy;
    const bA = v('bA'),
      bb = v('brow');
    browG.forEach((g, i) => {
      const s = i ? 1 : -1,
        p = g.userData.p,
        lift = bb + (i ? v('bR') : v('bL'));
      g.position.set(p[0], p[1] + 0.04 * lift - 0.016 * Math.max(0, bA), p[2]);
      g.rotation.z = s * bA * 0.32;
    });
    blushPaint(cl(v('blush'), 0, 1.6), cl(v('red')));
    const ts = Math.max(0.001, v('ts'));
    TG.scale.setScalar(ts);
    TG.visible = ts > 0.01;
    TG.position.set(v('tx'), v('ty'), v('tz'));
    TG.rotation.set(0, -0.2, v('tr'));
    const fs = Math.max(0.001, v('fs'));
    FG.scale.setScalar(fs);
    FG.visible = fs > 0.01;
    FG.position.set(v('fx'), v('fy'), v('fz'));
    FG.rotation.set(v('fp'), -0.15, v('fr'));
    const ck = v('clk');
    if (ck > 0.01) {
      clockAnchor.position.set(0, HEADY + 1.55 + 0.03 * Math.sin(Tm * 2.4), 0);
      const [x, y] = toScreen(clockAnchor);
      if (bubKind === 'time') {
        const ct = document.getElementById('clockT');
        if (ct) ct.textContent = fmt(new Date());
      }
      clockEl.style.visibility = 'visible';
      clockEl.style.opacity = cl(ck * 1.6);
      clockEl.style.transform = `translate(${cl(x, 90, W - 90)}px,${Math.max(y, clockEl.offsetHeight + 16) + 18 * (1 - cl(ck))}px) translate(-50%,-100%) scale(${Math.max(0.01, ck)})`;
    } else clockEl.style.visibility = 'hidden';
    const hgt = Math.max(0, PH.mode ? PH.y : v('y')),
      k = 1 / (1 + hgt * 0.8);
    shadow.position.x = PH.mode ? PH.x : v('x');
    shadow.scale.set(k * (1 + sq * 0.4), k, 1);
    shadowM.opacity = k;
    dist += (distT - dist) * (1 - Math.exp(-dt * 3));
    shake *= Math.exp(-dt * 9);
    camera.position.set((Math.random() - 0.5) * shake, CY + (Math.random() - 0.5) * shake, dist);
    camera.lookAt(0, CY, 0);
    renderer.render(scene, camera);
  }
  window.__bigode = {
    play,
    get act() {
      return walking ? 'walkStart' : act && act.name;
    },
    seek(n, t) {
      landed = true;
      if (n) {
        play(n);
        act.t = t;
        hold = true;
      } else {
        act = null;
        hold = false;
      }
      for (let i = 0; i < 180; i++) {
        Object.assign(T, REST);
        if (act) ACT[act.name].run(act.t);
        springs(1 / 60);
      }
    },
    view(a) {
      spin = a;
      spinV = 0;
      spinW = 0;
      viewLock = a;
    },
    refCam() {
      camLock = true;
      const s = 1254;
      renderer.setSize(s, s, false);
      camera.aspect = 1;
      camera.clearViewOffset();
      const pxu = 418.5 / 0.9;
      dist = distT = s / (2 * tan * pxu);
      CY = HEADY + (701 - 627) / pxu;
      nav.style.display = hint.style.display = $('header').style.display = 'none';
      shadow.visible = true;
    },
  };
  let walking = null,
    turning = false,
    externalMotion = false;
  function walkStart(dir) {
    if (reduce || (dir !== 1 && dir !== -1)) return;
    if (walking) {
      walking.dir = dir;
      return;
    }
    stop();
    turning = false;
    PH.mode = null;
    homeX = 0;
    spin = spinV = spinW = lastSpin = 0;
    walking = { dir, elapsed: 0, hop: -1, land: -1 };
  }
  function walkStop() {
    if (!walking) return;
    if (!reduce && walking.hop !== walking.land) {
      kick('sq', 1.8);
      sfx.land();
    }
    walking = null;
    faceFront();
  }
  const inl = document.getElementById('grids');
  (inl
    ? Promise.resolve(JSON.parse(inl.textContent))
    : fetch('grids.json').then((r) => r.json())
  ).then((GR) => {
    requestAnimationFrame(async () => {
      const t0 = performance.now();
      await build(GR);
      window.__bigode.buildMs = performance.now() - t0;
      $('#load').classList.add('gone');
      ready = true;
      canvas.classList.add('ready');
      last = performance.now();
      requestAnimationFrame(frame);
      readyRes();
      tell({ mascote: 'ready', anims: ANIMS });
      const first = pending || loopId || startId;
      pending = null;
      if (first) setTimeout(() => play(first), 900);
    });
  });
  // public API: same page -> window.Mascote ; other pages/iframes -> postMessage
  const ANIMS = Object.keys(ACT);
  let pending = null,
    readyRes;
  window.Mascote = {
    anims: ANIMS,
    ready: new Promise((r) => (readyRes = r)),
    play: (id) => {
      if (!ANIMS.includes(id)) return false;
      walkStop();
      if (ready) play(id);
      else pending = id;
      return true;
    },
    stop: () => stop(),
    front: () => faceFront(),
  };
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== parent || parent === window) return;
    const d = e.data;
    if (!d || typeof d !== 'object') return;
    switch (d.mascote) {
      case 'play':
        window.Mascote.play(d.anim);
        break;
      case 'stop':
        walkStop();
        stop();
        break;
      case 'front':
        turning = false;
        faceFront();
        break;
      case 'walkStart':
        walkStart(d.dir);
        break;
      case 'walkStop':
        walkStop();
        break;
      case 'gesture':
        gesture();
        break;
      case 'look':
        if (Number.isFinite(d.x) && Number.isFinite(d.y))
          Object.assign(LP, {
            x: d.x + W / 2,
            y: d.y + H / 2,
            on: true,
            t: performance.now(),
            touch: false,
          });
        else LP.on = false;
        break;
      case 'turn':
        if (!Number.isFinite(d.dx)) return;
        turning = true;
        facing = false;
        spinIdle = spinV = spinW = 0;
        spin += cl(d.dx, -500, 500) * RPX;
        break;
      case 'release':
        turning = false;
        spinV = Number.isFinite(d.speed) ? cl(d.speed, -24, 24) : 0;
        break;
      case 'motion':
        externalMotion = true;
        if (d.phase === 'fly' && PH.mode === 'held') tone(700, 380, 0.18, 'sine', 0.04);
        PH.mode = ['held', 'fly'].includes(d.phase) ? d.phase : null;
        PH.x = PH.y = 0;
        PH.vx = Number.isFinite(d.vx) ? cl(d.vx, -32, 32) : 0;
        PH.vy = Number.isFinite(d.vy) ? cl(d.vy, -32, 32) : 0;
        break;
      case 'impact':
        if (Number.isFinite(d.speed)) impact(d.axis === 'x' ? 'x' : 'y', cl(d.speed, 0, 32));
        break;
    }
  });
}
