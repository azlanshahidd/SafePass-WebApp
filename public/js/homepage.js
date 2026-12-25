// Hero visual: rotating icosahedron with glowing edges + security icon
// sprites anchored to its vertices — all in WebGL so they rotate with
// the geometry. Respects prefers-reduced-motion.
(function () {
  const mount = document.getElementById('hero-canvas-wrap');
  if (!mount || typeof THREE === 'undefined') return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function currentSize() {
    const rect = mount.getBoundingClientRect();
    return Math.max(rect.width, rect.height, 300);
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0, 5.5);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  let size = currentSize();
  renderer.setSize(size, size);
  mount.appendChild(renderer.domElement);

  // ─── Pivot group: everything rotates together ────────────────────────────
  const pivot = new THREE.Group();
  scene.add(pivot);

  // ─── Icosahedron faces ────────────────────────────────────────────────────
  const icoGeo = new THREE.IcosahedronGeometry(1.8, 1);

  const faceMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime:   { value: 0 },
      uColorA: { value: new THREE.Color(0x1a1040) },
      uColorB: { value: new THREE.Color(0x6c5ce7) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal  = normalize(normalMatrix * normal);
        vec4 mv  = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3  uColorA;
      uniform vec3  uColorB;
      varying vec3  vNormal;
      varying vec3  vViewDir;
      void main() {
        vec3 light = normalize(vec3(1.0, 1.2, 1.5));
        float diff = max(dot(normalize(vNormal), light), 0.0);
        float fres = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 3.0);
        vec3 color = mix(uColorA, uColorB, diff * 0.5 + fres * 0.4);
        float alpha = 0.08 + fres * 0.18 + diff * 0.06;
        gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const ico = new THREE.Mesh(icoGeo, faceMat);
  pivot.add(ico);

  // ─── Glowing edges ────────────────────────────────────────────────────────
  const edgeGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.8, 1));
  const posArr  = edgeGeo.attributes.position.array;
  const vCount  = posArr.length / 3;
  const progArr = new Float32Array(vCount);
  for (let i = 0; i < vCount; i += 2) { progArr[i] = 0; progArr[i + 1] = 1; }
  edgeGeo.setAttribute('aProgress', new THREE.BufferAttribute(progArr, 1));

  const edgeMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime:   { value: 0 },
      uColorA: { value: new THREE.Color(0x8477ec) },
      uColorB: { value: new THREE.Color(0x22d3ee) },
    },
    vertexShader: `
      attribute float aProgress;
      varying float vProgress;
      void main() {
        vProgress   = aProgress;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3  uColorA;
      uniform vec3  uColorB;
      varying float vProgress;
      void main() {
        float pulse = 0.55 + 0.45 * sin(uTime * 1.4 + vProgress * 6.28);
        vec3  color = mix(uColorA, uColorB, pulse);
        gl_FragColor = vec4(color, 0.55 + 0.45 * pulse);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  pivot.add(new THREE.LineSegments(edgeGeo, edgeMat));

  // ─── Glowing outer border ring ────────────────────────────────────────────
  const borderGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.82, 4));
  const borderMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      void main() {
        float pulse = 0.45 + 0.55 * sin(uTime * 1.1);
        vec3 color = mix(vec3(0.51, 0.47, 0.93), vec3(0.13, 0.83, 0.93), pulse);
        gl_FragColor = vec4(color, 0.18 + 0.12 * pulse);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  pivot.add(new THREE.LineSegments(borderGeo, borderMat));

  // ─── Outer circular glowing ring (always faces camera) ───────────────────
  const ringGeo = new THREE.RingGeometry(1.96, 2.02, 128);
  const ringMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float pulse = 0.5 + 0.5 * sin(uTime * 1.2);
        vec3 color = mix(vec3(0.51, 0.47, 0.93), vec3(0.13, 0.83, 0.93), pulse);
        float alpha = (0.55 + 0.45 * pulse);
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  scene.add(ring);

  // ─── Outer counter-rotating cage ─────────────────────────────────────────
  const outerGroup = new THREE.Group();
  scene.add(outerGroup);
  const outerEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.25, 1)),
    new THREE.LineBasicMaterial({ color: 0x4a3f9e, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  outerGroup.add(outerEdges);
  outerGroup.add(new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.25, 1),
    new THREE.MeshBasicMaterial({ color: 0x6c5ce7, transparent: true, opacity: 0.07, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })
  ));

  // ─── Security icon sprites at icosahedron vertices ────────────────────────
  // Draw each icon into a canvas and create a THREE.Sprite from the texture.
  // Sprites always face the camera but are positioned in 3D space so they
  // move with the pivot group rotation.

  function makeIconTexture(drawFn, color) {
    const S = 128;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const ctx = c.getContext('2d');

    // Icon strokes only — no badge background or border
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.scale(S / 24, S / 24); // map 24-unit icon coords to canvas
    ctx.translate(-12, -12);
    drawFn(ctx);
    ctx.restore();

    return new THREE.CanvasTexture(c);
  }

  // Icon draw functions — each draws in a 24×24 coordinate space
  const icons = [
    {
      // Padlock
      color: '#8477ec',
      draw(ctx) {
        ctx.beginPath();
        ctx.roundRect(5, 11, 14, 10, 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(8, 11); ctx.lineTo(8, 7);
        ctx.arc(12, 7, 4, Math.PI, 0);
        ctx.lineTo(16, 11);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(12, 16, 1.2, 0, Math.PI * 2);
        ctx.fillStyle = '#8477ec';
        ctx.fill();
      },
    },
    {
      // Shield with check
      color: '#22d3ee',
      draw(ctx) {
        ctx.beginPath();
        ctx.moveTo(12, 2); ctx.lineTo(4, 6);
        ctx.lineTo(4, 12);
        ctx.bezierCurveTo(4, 16.42, 7.37, 20.57, 12, 21.93);
        ctx.bezierCurveTo(16.63, 20.57, 20, 16.42, 20, 12);
        ctx.lineTo(20, 6); ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(9, 12); ctx.lineTo(11, 14); ctx.lineTo(15, 10);
        ctx.stroke();
      },
    },
    {
      // Key
      color: '#8477ec',
      draw(ctx) {
        ctx.beginPath();
        ctx.arc(8, 12, 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(12, 12); ctx.lineTo(20, 12);
        ctx.moveTo(17, 12); ctx.lineTo(17, 15);
        ctx.moveTo(19.5, 12); ctx.lineTo(19.5, 14);
        ctx.stroke();
      },
    },
    {
      // Fingerprint
      color: '#22d3ee',
      draw(ctx) {
        ctx.beginPath();
        ctx.arc(12, 12, 2, Math.PI * 0.9, Math.PI * 2.1);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(12, 12, 4.5, Math.PI * 0.75, Math.PI * 2.25);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(12, 12, 7, Math.PI * 0.65, Math.PI * 2.35);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(12, 12, 9.5, Math.PI * 0.6, Math.PI * 2.2);
        ctx.stroke();
      },
    },
    {
      // Eye
      color: '#8477ec',
      draw(ctx) {
        ctx.beginPath();
        ctx.moveTo(1, 12);
        ctx.bezierCurveTo(4, 6, 8, 4, 12, 4);
        ctx.bezierCurveTo(16, 4, 20, 6, 23, 12);
        ctx.bezierCurveTo(20, 18, 16, 20, 12, 20);
        ctx.bezierCurveTo(8, 20, 4, 18, 1, 12);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(12, 12, 3, 0, Math.PI * 2);
        ctx.stroke();
      },
    },
  ];

  // Get the unique vertices of the icosahedron
  const rawPos  = icoGeo.attributes.position;
  const uniqueV = [];
  const seen    = new Set();
  for (let i = 0; i < rawPos.count; i++) {
    const x = rawPos.getX(i), y = rawPos.getY(i), z = rawPos.getZ(i);
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    if (!seen.has(key)) { seen.add(key); uniqueV.push(new THREE.Vector3(x, y, z)); }
  }

  // Place one icon sprite at each of the first N unique vertices
  const spriteGroup = new THREE.Group();
  pivot.add(spriteGroup);

  uniqueV.forEach((v, i) => {
    const icon    = icons[i % icons.length];
    const tex     = makeIconTexture(icon.draw.bind(icon), icon.color);
    const mat     = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.NormalBlending });
    const sprite  = new THREE.Sprite(mat);
    sprite.scale.set(0.16, 0.16, 1);
    sprite.position.copy(v); // exactly on the vertex
    spriteGroup.add(sprite);
  });

  // Cyan vertex dots (behind the sprites)
  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute('position', new THREE.BufferAttribute(
    new Float32Array(uniqueV.flatMap(v => [v.x, v.y, v.z])), 3
  ));
  pivot.add(new THREE.Points(nodeGeo, new THREE.PointsMaterial({
    color: 0x22d3ee, size: 0.06, transparent: true, opacity: 0.7,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  })));

  // ─── Mouse parallax ───────────────────────────────────────────────────────
  const heroSection = mount.closest('.hero') || mount;
  let targetRotY = 0, targetRotX = 0;
  heroSection.addEventListener('pointermove', (e) => {
    const rect = heroSection.getBoundingClientRect();
    targetRotY = ((e.clientX - rect.left) / rect.width  - 0.5) * 0.5;
    targetRotX = ((e.clientY - rect.top)  / rect.height - 0.5) * 0.3;
  });

  // ─── Animation loop ───────────────────────────────────────────────────────
  let autoRotY = 0;
  function animate() {
    autoRotY += 0.003;
    const t = autoRotY * 2;
    faceMat.uniforms.uTime.value = t;
    edgeMat.uniforms.uTime.value = t;
    borderMat.uniforms.uTime.value = t;
    ringMat.uniforms.uTime.value = t;

    pivot.rotation.y = autoRotY + targetRotY;
    pivot.rotation.x = 0.15  + targetRotX * 0.6;

    outerGroup.rotation.y = -autoRotY * 0.4 + targetRotY * 0.5;
    outerGroup.rotation.x =  0.08;

    targetRotY += (0 - targetRotY) * 0.02;
    targetRotX += (0 - targetRotX) * 0.02;

    renderer.render(scene, camera);
    if (!prefersReducedMotion) requestAnimationFrame(animate);
  }

  animate();
  if (prefersReducedMotion) renderer.render(scene, camera);

  window.addEventListener('resize', () => {
    size = currentSize();
    renderer.setSize(size, size);
    camera.updateProjectionMatrix();
  });
})();
