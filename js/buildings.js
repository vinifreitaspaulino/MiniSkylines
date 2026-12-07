/* ==========================================================================
   MiniSkylines — Gerador Procedural de Edifícios Low-Poly Realistas (R, C, I)
   - 3 variações arquitetônicas distintas por nível em cada zona (27 arquétipos!)
   - Paleta sóbria realista, texturas PBR via Canvas e janelas emissivas noturnas
   ========================================================================== */
(function () {
  window.MiniSkylines = window.MiniSkylines || {};

  const RES_WALL_COLORS = [0xd8d3c8, 0xc9c3b8, 0xb8afa3, 0xa89b8d, 0xc4b7a6, 0x9aa3a8, 0xc7bfb2, 0xb7a99a];
  const RES_ACCENT_COLORS = [0x6e5a49, 0x4b535c, 0x7c5848, 0x555e57, 0x3f464e, 0x62574d];
  const RES_ROOF_COLORS = [0x3b4046, 0x4b423c, 0x59423a, 0x353b42];

  const COM_WALL_COLORS = [0xcad0d6, 0xaab4be, 0x8d97a1, 0x59636e, 0xbab3a8, 0x737d87, 0x9fa6ad];
  const COM_ACCENT_COLORS = [0x2b3e52, 0x3c5266, 0x69463e, 0x394d48, 0x49535e, 0x5b4a42];

  const IND_WALL_COLORS = [0x8f9499, 0x7c8288, 0x9c968c, 0x6c737a, 0x857d75, 0x767d84];
  const IND_ACCENT_COLORS = [0x8a5a3c, 0x4c5f6e, 0x5d646b, 0x7a6548, 0x3e4b56, 0x6b4e3d];

  function createBuildingGenerator(THREE, renderer) {
    const { createRNG, clamp, lerp } = window.MiniSkylines.Noise;
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);

    /* ----------------------------------------------------------------------
       1. Texturas PBR Procedurais via Canvas (Concreto, Vidro, Emissivo, Metal)
       ---------------------------------------------------------------------- */
    function makeTex(w, h, drawFn) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      drawFn(ctx, w, h);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = maxAniso;
      tex.needsUpdate = true;
      return tex;
    }

    const wallTex = makeTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#e6e6e6';
      ctx.fillRect(0, 0, w, h);
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      let s = 424242;
      for (let i = 0; i < d.length; i += 4) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        const n = ((s >>> 24) / 255 - 0.5) * 14;
        const v = Math.min(255, Math.max(0, 232 + n));
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      for (let y = 0; y < h; y += 32) ctx.fillRect(0, y, w, 1);
    });

    const glassTex = makeTex(128, 128, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#3d5e78');
      grad.addColorStop(0.55, '#22384a');
      grad.addColorStop(1, '#1a2b38');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(18, 24, 30, 0.72)';
      ctx.fillRect(0, 0, w, 4);
      ctx.fillRect(0, h - 4, w, 4);
      ctx.fillRect(0, 0, 4, h);
      ctx.fillRect(w - 4, 0, 4, h);
      ctx.fillRect(w * 0.5 - 2, 0, 4, h);
      ctx.fillRect(0, h * 0.5 - 2, w, 4);

      ctx.fillStyle = 'rgba(210, 235, 255, 0.10)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.35);
      ctx.lineTo(w * 0.45, 0);
      ctx.lineTo(w * 0.75, 0);
      ctx.lineTo(0, h * 0.65);
      ctx.closePath();
      ctx.fill();
    });

    const metalTex = makeTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#d4d8dc';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 8) {
        ctx.fillStyle = 'rgba(0,0,0,0.11)';
        ctx.fillRect(x, 0, 3, h);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 3, 0, 2, h);
      }
    });

    const glassEmissiveTex = makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      const grid = 4;
      const cw = w / grid;
      const ch = h / grid;
      const warmPal = ['#ffe2a0', '#ffd07c', '#fff0c4', '#cfe4ff', '#f7c572'];
      let s = 77321;
      for (let gy = 0; gy < grid; gy++) {
        for (let gx = 0; gx < grid; gx++) {
          s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
          const roll = (s >>> 24) / 255;
          if (roll < 0.36) continue;
          const col = warmPal[Math.floor(((s >>> 16) & 255) % warmPal.length)];
          ctx.fillStyle = col;
          ctx.fillRect(gx * cw + 5, gy * ch + 5, cw - 10, ch - 10);
        }
      }
    });

    const materials = {
      wall: new THREE.MeshStandardMaterial({
        map: wallTex,
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.03,
        flatShading: true
      }),
      metal: new THREE.MeshStandardMaterial({
        map: metalTex,
        vertexColors: true,
        roughness: 0.50,
        metalness: 0.46,
        flatShading: true
      }),
      glass: new THREE.MeshStandardMaterial({
        map: glassTex,
        emissiveMap: glassEmissiveTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.0,
        color: 0xffffff,
        roughness: 0.08,
        metalness: 0.86,
        envMapIntensity: 1.45
      }),
      shopGlass: new THREE.MeshStandardMaterial({
        map: glassTex,
        emissiveMap: glassEmissiveTex,
        color: 0xcfe8f7,
        emissive: 0xffe0a3,
        emissiveIntensity: 0.32,
        roughness: 0.10,
        metalness: 0.78,
        envMapIntensity: 1.35
      })
    };

    function setNightFactor(nf) {
      const n = clamp(nf, 0, 1);
      materials.glass.emissiveIntensity = n * 1.55;
      materials.shopGlass.emissiveIntensity = 0.25 + n * 1.95;
    }

    /* ----------------------------------------------------------------------
       2. Primitivas Otimizadas com Oclusão por Vértice
       ---------------------------------------------------------------------- */
    function createCollector() {
      return { wall: [], metal: [], glass: [], shopGlass: [] };
    }

    function addColoredBox(bucket, sx, sy, sz, x, y, z, hexColor, aoMin = 0.78, aoMax = 1.05, rotX = 0, rotY = 0, rotZ = 0) {
      const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
      if (rotX) g.rotateX(rotX);
      if (rotY) g.rotateY(rotY);
      if (rotZ) g.rotateZ(rotZ);
      g.translate(x, y, z);
      g.computeVertexNormals();

      const pos = g.attributes.position;
      const col = new THREE.Color(hexColor);
      const tmp = new THREE.Color();
      const colors = new Float32Array(pos.count * 3);
      const minY = y - sy * 0.5;
      const maxY = y + sy * 0.5;

      for (let i = 0; i < pos.count; i++) {
        const t = clamp((pos.getY(i) - minY) / Math.max(maxY - minY, 0.01), 0, 1);
        tmp.copy(col).multiplyScalar(lerp(aoMin, aoMax, t));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      bucket.push(g);
    }

    function addColoredCylinder(bucket, rTop, rBot, h, segs, x, y, z, hexColor, rotX = 0, rotZ = 0) {
      const g = new THREE.CylinderGeometry(rTop, rBot, h, segs).toNonIndexed();
      if (rotX) g.rotateX(rotX);
      if (rotZ) g.rotateZ(rotZ);
      g.translate(x, y, z);
      g.computeVertexNormals();
      const pos = g.attributes.position;
      const col = new THREE.Color(hexColor);
      const tmp = new THREE.Color();
      const colors = new Float32Array(pos.count * 3);
      const minY = y - h * 0.5;
      for (let i = 0; i < pos.count; i++) {
        const t = clamp((pos.getY(i) - minY) / Math.max(h, 0.01), 0, 1);
        tmp.copy(col).multiplyScalar(lerp(0.76, 1.06, t));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      bucket.push(g);
    }

    function addGableRoof(bucket, width, height, depth, x, baseY, z, hexColor, rotY = 0) {
      const hw = width * 0.5;
      const hd = depth * 0.5;
      const verts = new Float32Array([
        -hw, 0, -hd,   -hw, 0, hd,   0, height, hd,
        -hw, 0, -hd,    0, height, hd, 0, height, -hd,
        hw, 0, hd,     hw, 0, -hd,   0, height, -hd,
        hw, 0, hd,      0, height, -hd, 0, height, hd,
        -hw, 0, hd,    hw, 0, hd,    0, height, hd,
        hw, 0, -hd,   -hw, 0, -hd,   0, height, -hd
      ]);
      const uvs = new Float32Array((verts.length / 3) * 2);
      for (let i = 0; i < verts.length / 3; i++) {
        uvs[i * 2] = (verts[i * 3] + hw) / Math.max(width, 0.1);
        uvs[i * 2 + 1] = (verts[i * 3 + 2] + hd) / Math.max(depth, 0.1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      if (rotY !== 0) g.rotateY(rotY);
      g.translate(x, baseY, z);
      g.computeVertexNormals();
      const col = new THREE.Color(hexColor);
      const colors = new Float32Array((verts.length / 3) * 3);
      for (let i = 0; i < verts.length / 3; i++) {
        const mul = verts[i * 3 + 1] > height * 0.5 ? 1.08 : 0.84;
        colors[i * 3] = col.r * mul;
        colors[i * 3 + 1] = col.g * mul;
        colors[i * 3 + 2] = col.b * mul;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      bucket.push(g);
    }

    // Telhado assimétrico dente-de-serra (shed) industrial realista
    function addSawtoothBay(bucket, width, height, depth, x, baseY, z, hexColor) {
      const hw = width * 0.5;
      const hd = depth * 0.5;
      const verts = new Float32Array([
        // Face inclinada longa (-X sobe até +X)
        -hw, 0, -hd,   -hw, 0, hd,   hw, height, hd,
        -hw, 0, -hd,    hw, height, hd, hw, height, -hd,
        // Face vertical (+X)
        hw, height, hd,  hw, 0, hd,  hw, 0, -hd,
        hw, height, hd,  hw, 0, -hd, hw, height, -hd,
        // Empena frontal (+Z)
        -hw, 0, hd,  hw, 0, hd,  hw, height, hd,
        // Empena traseira (-Z)
        hw, 0, -hd,  -hw, 0, -hd,  hw, height, -hd
      ]);
      const uvs = new Float32Array((verts.length / 3) * 2);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.translate(x, baseY, z);
      g.computeVertexNormals();
      const col = new THREE.Color(hexColor);
      const colors = new Float32Array((verts.length / 3) * 3);
      for (let i = 0; i < verts.length / 3; i++) {
        const mul = verts[i * 3 + 1] > height * 0.5 ? 1.06 : 0.85;
        colors[i * 3] = col.r * mul;
        colors[i * 3 + 1] = col.g * mul;
        colors[i * 3 + 2] = col.b * mul;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      bucket.push(g);
    }

    function addGlassPane(bucket, sx, sy, sz, x, y, z) {
      const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
      g.translate(x, y, z);
      g.computeVertexNormals();
      bucket.push(g);
    }

    function addRooftopHVAC(col, x, roofY, z, scale = 1.0) {
      addColoredBox(col.metal, 0.85 * scale, 0.48 * scale, 0.65 * scale, x, roofY + 0.24 * scale, z, 0x9aa2aa, 0.82, 1.06);
      addColoredBox(col.metal, 0.42 * scale, 0.08 * scale, 0.42 * scale, x - 0.14 * scale, roofY + 0.50 * scale, z, 0x3b4248, 0.9, 1.0);
    }

    function addWaterTank(col, x, roofY, z, scale = 1.0) {
      addColoredBox(col.wall, 0.96 * scale, 0.34 * scale, 0.96 * scale, x, roofY + 0.17 * scale, z, 0x868b90);
      addColoredCylinder(col.metal, 0.44 * scale, 0.46 * scale, 0.92 * scale, 8, x, roofY + 0.78 * scale, z, 0x627c91);
      addColoredCylinder(col.metal, 0.36 * scale, 0.46 * scale, 0.14 * scale, 8, x, roofY + 1.30 * scale, z, 0x52697a);
    }

    function addIndustrialChimney(col, x, baseY, z, height, radius = 0.32) {
      addColoredCylinder(col.metal, radius * 0.72, radius, height, 8, x, baseY + height * 0.5, z, 0x565c63);
      addColoredCylinder(col.metal, radius * 0.76, radius * 0.80, height * 0.14, 8, x, baseY + height * 0.84, z, 0x9c4d3a);
      addColoredCylinder(col.metal, radius * 0.75, radius * 0.72, 0.22, 8, x, baseY + height + 0.10, z, 0x2f3439);
    }

    function addWindowRows(col, bw, bd, centerX, centerZ, startY, floors, floorH, winW, winH, glassBucketName = 'glass', fixedColsX = null) {
      const target = col[glassBucketName];
      const colsX = fixedColsX !== null ? fixedColsX : Math.max(2, Math.floor((bw - 0.7) / (winW + 0.55)));
      const colsZ = Math.max(2, Math.floor((bd - 0.7) / (winW + 0.65)));

      for (let f = 0; f < floors; f++) {
        const wy = startY + f * floorH;
        for (let c = 0; c < colsX; c++) {
          const frac = colsX === 1 ? 0 : (c / (colsX - 1) - 0.5);
          const wx = centerX + frac * (bw - winW - 0.85);
          addGlassPane(target, winW, winH, 0.08, wx, wy, centerZ + bd * 0.5 + 0.03);
          addGlassPane(target, winW, winH, 0.08, wx, wy, centerZ - bd * 0.5 - 0.03);
        }
        for (let c = 0; c < colsZ; c++) {
          const frac = colsZ === 1 ? 0 : (c / (colsZ - 1) - 0.5);
          const wz = centerZ + frac * (bd - winW - 0.85);
          addGlassPane(target, 0.08, winH, winW, centerX + bw * 0.5 + 0.03, wy, wz);
          addGlassPane(target, 0.08, winH, winW, centerX - bw * 0.5 - 0.03, wy, wz);
        }
      }
    }

    function addLotFoundation(col, lotSize, yardColor, padColor, drivewayOffset = 0) {
      addColoredBox(col.wall, lotSize - 0.18, 2.55, lotSize - 0.18, 0, -1.25, 0, 0x4b4e52, 0.62, 0.90);
      addColoredBox(col.wall, lotSize - 0.16, 0.08, lotSize - 0.16, 0, 0.04, 0, yardColor, 0.94, 1.02);
      if (padColor !== null) {
        addColoredBox(col.wall, 1.75, 0.06, lotSize * 0.44, drivewayOffset, 0.07, lotSize * 0.27, padColor, 0.94, 1.02);
      }
    }

    /* ----------------------------------------------------------------------
       3. RESIDENCIAL (3 variações distintas por nível = 9 arquétipos)
       ---------------------------------------------------------------------- */
    function buildResidential(col, level, rng, lotSize) {
      const wallCol = RES_WALL_COLORS[Math.floor(rng() * RES_WALL_COLORS.length)];
      const accentCol = RES_ACCENT_COLORS[Math.floor(rng() * RES_ACCENT_COLORS.length)];
      const roofCol = RES_ROOF_COLORS[Math.floor(rng() * RES_ROOF_COLORS.length)];
      const variant = Math.floor(rng() * 3);

      if (level === 1) {
        addLotFoundation(col, lotSize, 0x4f613d, 0x8b9094, variant === 1 ? -1.5 : 1.65);

        if (variant === 0) {
          // V1: Casa Térrea Moderna com Garagem Integrada
          const bw = lerp(3.4, 4.2, rng());
          const bd = lerp(3.2, 4.0, rng());
          const bh = lerp(2.5, 3.0, rng());
          addColoredBox(col.wall, bw, bh, bd, -0.4, 0.08 + bh * 0.5, -0.35, wallCol);
          addColoredBox(col.wall, 1.85, bh * 0.76, bd * 0.78, bw * 0.5 + 0.3, 0.08 + bh * 0.38, -0.1, accentCol);
          addColoredBox(col.metal, 1.4, bh * 0.56, 0.08, bw * 0.5 + 0.3, 0.08 + bh * 0.30, -0.1 + bd * 0.39 + 0.02, 0xb8bec4);
          addGableRoof(col.metal, bw + 0.34, 1.3, bd + 0.34, -0.4, 0.08 + bh, -0.35, roofCol, 0);
          addGlassPane(col.glass, bw * 0.46, bh * 0.48, 0.08, -0.85, 0.08 + bh * 0.52, -0.35 + bd * 0.5 + 0.03);
          addGlassPane(col.glass, bw * 0.38, bh * 0.42, 0.08, -0.4, 0.08 + bh * 0.54, -0.35 - bd * 0.5 - 0.03);
        } else if (variant === 1) {
          // V2: Sobrado Contemporâneo de 2 Andares com Varanda de Madeira
          const bw = lerp(3.8, 4.5, rng());
          const bd = lerp(3.6, 4.2, rng());
          const bh = 4.6;
          addColoredBox(col.wall, bw, bh, bd, 0.25, 0.08 + bh * 0.5, -0.25, wallCol);
          addColoredBox(col.metal, bw + 0.42, 0.24, bd + 0.42, 0.25, 0.08 + bh + 0.12, -0.25, roofCol);
          // Varanda frontal no 2º pavimento com guarda-corpo de vidro
          const bz = -0.25 + bd * 0.5 + 0.46;
          addColoredBox(col.wall, bw * 0.65, 0.16, 0.92, 0.25, 0.08 + 2.35, bz, accentCol);
          addGlassPane(col.glass, bw * 0.60, 0.56, 0.06, 0.25, 0.08 + 2.72, bz + 0.42);
          addGlassPane(col.glass, bw * 0.52, 1.45, 0.08, 0.25, 0.08 + 3.45, -0.25 + bd * 0.5 + 0.03);
          addGlassPane(col.glass, bw * 0.42, 1.35, 0.08, 0.25, 0.08 + 1.25, -0.25 + bd * 0.5 + 0.03);
          addRooftopHVAC(col, -0.6, 0.08 + bh + 0.24, -0.6, 0.72);
        } else {
          // V3: Casa Nórdica de Telhado Íngreme com Chaminé de Pedra e Alpendre
          const bw = 4.4;
          const bd = 3.8;
          const bh = 2.9;
          addColoredBox(col.wall, bw, bh, bd, 0, 0.08 + bh * 0.5, -0.25, wallCol);
          addGableRoof(col.metal, bw + 0.4, 1.85, bd + 0.4, 0, 0.08 + bh, -0.25, roofCol, Math.PI * 0.5);
          addColoredBox(col.wall, 0.48, 1.8, 0.48, -1.35, 0.08 + bh + 0.9, -0.85, 0x5c5550);
          // Alpendre frontal
          addColoredBox(col.metal, 2.1, 0.14, 0.95, 0, 0.08 + 2.35, -0.25 + bd * 0.5 + 0.45, accentCol);
          addGlassPane(col.glass, 1.35, 1.25, 0.08, -1.15, 0.08 + 1.55, -0.25 + bd * 0.5 + 0.03);
          addGlassPane(col.glass, 1.35, 1.25, 0.08, 1.15, 0.08 + 1.55, -0.25 + bd * 0.5 + 0.03);
        }
        return;
      }

      if (level === 2) {
        addLotFoundation(col, lotSize, 0x566447, 0x8d9298, 0.0);

        if (variant === 0) {
          // V1: Condomínio de 3 Pavimentos com Sacadas Duplas
          const bw = lerp(4.8, 5.4, rng());
          const bd = lerp(4.4, 5.0, rng());
          const bh = 7.65;
          addColoredBox(col.wall, bw, bh, bd, 0, 0.08 + bh * 0.5, -0.15, wallCol);
          addColoredBox(col.wall, bw + 0.12, 2.2, bd + 0.12, 0, 0.08 + 1.1, -0.15, accentCol);
          addGlassPane(col.shopGlass, 1.65, 1.85, 0.1, 0, 0.08 + 0.95, -0.15 + bd * 0.5 + 0.08);
          addWindowRows(col, bw, bd, 0, -0.15, 0.08 + 3.65, 2, 2.55, 1.15, 1.25, 'glass', 2);
          for (let f = 1; f < 3; f++) {
            const by = 0.08 + f * 2.55 + 0.18;
            for (const sx of [-bw * 0.25, bw * 0.25]) {
              const bz = -0.15 + bd * 0.5 + 0.36;
              addColoredBox(col.wall, 1.65, 0.16, 0.72, sx, by, bz, 0xbec3c8);
              addColoredBox(col.metal, 1.65, 0.56, 0.07, sx, by + 0.34, bz + 0.32, 0x3b424a);
            }
          }
          addColoredBox(col.wall, bw + 0.18, 0.42, bd + 0.18, 0, 0.08 + bh + 0.21, -0.15, accentCol);
          addRooftopHVAC(col, -bw * 0.24, 0.08 + bh + 0.42, -0.45, 0.9);
          addWaterTank(col, bw * 0.24, 0.08 + bh + 0.42, -0.55, 0.85);
        } else if (variant === 1) {
          // V2: Prédio Residencial em Formato de "L" com Pátio Frontal
          const bh1 = 8.4;
          const bh2 = 6.2;
          // Ala principal traseira + ala lateral formando "L"
          addColoredBox(col.wall, 5.4, bh1, 2.6, 0, 0.08 + bh1 * 0.5, -1.45, wallCol);
          addColoredBox(col.wall, 2.4, bh2, 2.8, -1.5, 0.08 + bh2 * 0.5, 1.15, accentCol);
          addWindowRows(col, 5.4, 2.6, 0, -1.45, 0.08 + 2.2, 3, 2.4, 1.05, 1.15, 'glass', 3);
          addWindowRows(col, 2.4, 2.8, -1.5, 1.15, 0.08 + 2.1, 2, 2.4, 0.95, 1.15, 'glass', 1);
          // Terraço sobre a ala mais baixa + caixa d'água no topo alto
          addColoredBox(col.metal, 2.48, 0.45, 2.88, -1.5, 0.08 + bh2 + 0.22, 1.15, 0x3c444d);
          addColoredBox(col.wall, 5.5, 0.36, 2.7, 0, 0.08 + bh1 + 0.18, -1.45, accentCol);
          addWaterTank(col, 1.4, 0.08 + bh1 + 0.36, -1.45, 0.88);
        } else {
          // V3: Sobrados Geminados Europeus (2 unidades com telhados inclinados e cores alternadas)
          const bh = 6.4;
          addColoredBox(col.wall, 2.75, bh, 4.6, -1.42, 0.08 + bh * 0.5, -0.1, wallCol);
          addColoredBox(col.wall, 2.75, bh + 0.6, 4.4, 1.42, 0.08 + (bh + 0.6) * 0.5, -0.2, accentCol);
          addGableRoof(col.metal, 2.85, 1.4, 4.7, -1.42, 0.08 + bh, -0.1, roofCol, 0);
          addGableRoof(col.metal, 2.85, 1.4, 4.5, 1.42, 0.08 + bh + 0.6, -0.2, 0x3d434a, 0);
          addWindowRows(col, 2.75, 4.6, -1.42, -0.1, 0.08 + 1.8, 2, 2.5, 1.1, 1.25, 'glass', 1);
          addWindowRows(col, 2.75, 4.4, 1.42, -0.2, 0.08 + 2.0, 2, 2.5, 1.1, 1.25, 'glass', 1);
        }
        return;
      }

      // NÍVEL 3 (3 variações distintas)
      addLotFoundation(col, lotSize, 0x6f757a, 0x8c9196, 0.0);

      if (variant === 0) {
        // V1: Edifício Residencial Médio com Sacadas de Vidro e Pilastra Central
        const bw = lerp(5.2, 5.7, rng());
        const bd = lerp(4.8, 5.4, rng());
        const floors = rng() < 0.5 ? 5 : 6;
        const floorH = 2.65;
        const bh = floors * floorH;
        addColoredBox(col.wall, bw, bh, bd, 0, 0.08 + bh * 0.5, -0.05, wallCol);
        addColoredBox(col.wall, bw + 0.16, 2.75, bd + 0.16, 0, 0.08 + 1.375, -0.05, accentCol);
        addGlassPane(col.shopGlass, bw * 0.48, 2.15, 0.12, 0, 0.08 + 1.15, -0.05 + bd * 0.5 + 0.08);
        addColoredBox(col.wall, 0.38, bh - 2.6, bd + 0.12, 0, 0.08 + 2.6 + (bh - 2.6) * 0.5, -0.05, accentCol);
        addWindowRows(col, bw, bd, 0, -0.05, 0.08 + 3.95, floors - 1, floorH, 1.42, 1.38, 'glass', 2);

        for (let f = 1; f < floors; f++) {
          const by = 0.08 + f * floorH + 0.22;
          for (const sideX of [-1, 1]) {
            const sx = sideX * (bw * 0.28);
            const bz = -0.05 + bd * 0.5 + 0.38;
            addColoredBox(col.wall, 1.78, 0.16, 0.76, sx, by, bz, 0xcfd4d9);
            addGlassPane(col.glass, 1.72, 0.58, 0.06, sx, by + 0.36, bz + 0.34);
            addColoredBox(col.metal, 1.78, 0.06, 0.08, sx, by + 0.66, bz + 0.34, 0x3b424a);
          }
        }
        const roofY = 0.08 + bh;
        addColoredBox(col.wall, bw + 0.2, 0.48, bd + 0.2, 0, roofY + 0.24, -0.05, accentCol);
        addColoredBox(col.wall, bw * 0.42, 1.65, bd * 0.42, -bw * 0.14, roofY + 0.48 + 0.825, -0.35, wallCol);
        addWaterTank(col, bw * 0.24, roofY + 0.48, -0.45, 1.0);
        addRooftopHVAC(col, bw * 0.18, roofY + 0.48, 0.95, 0.95);
      } else if (variant === 1) {
        // V2: Prédio Residencial Médio em Formato de "L" (5–6 andares)
        const bh1 = 14.5;
        const bh2 = 10.6;
        addColoredBox(col.wall, 5.6, bh1, 2.75, 0, 0.08 + bh1 * 0.5, -1.4, wallCol);
        addColoredBox(col.wall, 2.55, bh2, 2.9, 1.52, 0.08 + bh2 * 0.5, 1.25, wallCol);
        addColoredBox(col.wall, 5.7, 2.5, 2.85, 0, 0.08 + 1.25, -1.4, accentCol);
        addWindowRows(col, 5.6, 2.75, 0, -1.4, 0.08 + 3.6, 4, 2.6, 1.15, 1.32, 'glass', 3);
        addWindowRows(col, 2.55, 2.9, 1.52, 1.25, 0.08 + 3.2, 3, 2.5, 1.1, 1.28, 'glass', 1);
        // Terraço verde na ala mais baixa!
        addColoredBox(col.wall, 2.65, 0.42, 3.0, 1.52, 0.08 + bh2 + 0.21, 1.25, accentCol);
        addColoredBox(col.wall, 2.15, 0.18, 2.45, 1.52, 0.08 + bh2 + 0.46, 1.25, 0x4b643b);
        addWaterTank(col, -1.5, 0.08 + bh1, -1.4, 0.95);
        addRooftopHVAC(col, 1.4, 0.08 + bh1, -1.4, 0.95);
      } else {
        // V3: Torre Residencial Moderna com Terraço Verde no Topo (Green Roof)
        const bw = 5.1;
        const bd = 4.9;
        const floors = 6;
        const floorH = 2.65;
        const bh = floors * floorH;
        addColoredBox(col.wall, bw, bh, bd, 0, 0.08 + bh * 0.5, 0, wallCol);
        addColoredBox(col.wall, bw + 0.18, 2.6, bd + 0.18, 0, 0.08 + 1.3, 0, accentCol);
        addGlassPane(col.shopGlass, 2.5, 2.1, 0.12, 0, 0.08 + 1.1, bd * 0.5 + 0.10);
        // Lajes horizontais salientes dando visual escandinavo moderno
        for (let f = 1; f <= floors; f++) {
          addColoredBox(col.wall, bw + 0.34, 0.22, bd + 0.34, 0, 0.08 + f * floorH, 0, 0xd4d8dc);
        }
        addWindowRows(col, bw, bd, 0, 0, 0.08 + 3.9, floors - 1, floorH, 1.38, 1.42, 'glass', 2);
        // Terraço Verde no topo com jardineiras, gramado e arbustos low-poly
        const roofY = 0.08 + bh + 0.11;
        addColoredBox(col.wall, bw - 0.3, 0.20, bd - 0.3, 0, roofY + 0.10, 0, 0x4b6639);
        addGlassPane(col.glass, bw + 0.15, 0.72, 0.06, 0, roofY + 0.36, bd * 0.5 + 0.04);
        addGlassPane(col.glass, bw + 0.15, 0.72, 0.06, 0, roofY + 0.36, -bd * 0.5 - 0.04);
        addColoredBox(col.wall, 1.9, 1.5, 1.8, -1.1, roofY + 0.85, -0.9, accentCol);
        addColoredBox(col.wall, 0.9, 0.95, 0.9, 1.3, roofY + 0.65, 1.1, 0x3f5730);
        addColoredBox(col.wall, 0.75, 0.82, 0.75, 1.3, roofY + 0.58, -1.1, 0x496336);
      }
    }

    /* ----------------------------------------------------------------------
       4. COMERCIAL (3 variações distintas por nível = 9 arquétipos)
       ---------------------------------------------------------------------- */
    function buildCommercial(col, level, rng, lotSize) {
      const wallCol = COM_WALL_COLORS[Math.floor(rng() * COM_WALL_COLORS.length)];
      const accentCol = COM_ACCENT_COLORS[Math.floor(rng() * COM_ACCENT_COLORS.length)];
      const variant = Math.floor(rng() * 3);

      if (level === 1) {
        addLotFoundation(col, lotSize, 0x82878c, 0x9aa0a6, 0.0);

        if (variant === 0) {
          // V1: Loja de Bairro com Vitrine Envidraçada e Letreiro Discreto
          const bw = lerp(4.8, 5.6, rng());
          const bd = lerp(4.1, 4.8, rng());
          const bh = lerp(3.9, 4.5, rng());
          addColoredBox(col.wall, bw, bh, bd, 0, 0.08 + bh * 0.5, -0.2, wallCol);
          addGlassPane(col.shopGlass, bw * 0.82, bh * 0.58, 0.12, 0, 0.08 + bh * 0.32, -0.2 + bd * 0.5 + 0.02);
          addColoredBox(col.metal, bw + 0.24, 0.18, 0.92, 0, 0.08 + bh * 0.66, -0.2 + bd * 0.5 + 0.44, accentCol);
          addColoredBox(col.wall, bw + 0.18, 0.55, bd + 0.18, 0, 0.08 + bh + 0.28, -0.2, accentCol);
          addColoredBox(col.metal, bw * 0.54, 0.42, 0.12, 0, 0.08 + bh * 0.84, -0.2 + bd * 0.5 + 0.08, 0xdce4ec);
          addRooftopHVAC(col, -bw * 0.22, 0.08 + bh + 0.55, -0.4, 0.9);
        } else if (variant === 1) {
          // V2: Galeria de Esquina com Toldos Inclinados
          const bw = 5.4;
          const bd = 4.6;
          const bh = 4.3;
          addColoredBox(col.wall, bw, bh, bd, 0, 0.08 + bh * 0.5, -0.1, wallCol);
          // Vitrines em L (frente + lateral direita)
          addGlassPane(col.shopGlass, bw * 0.84, 2.4, 0.12, 0, 0.08 + 1.3, -0.1 + bd * 0.5 + 0.02);
          addGlassPane(col.shopGlass, 0.12, 2.4, bd * 0.72, bw * 0.5 + 0.02, 0.08 + 1.3, -0.1);
          // Toldos inclinados sóbrios na frente e lateral
          const awningCol = rng() < 0.5 ? 0x3c586e : 0x734a3e;
          addColoredBox(col.wall, bw * 0.88, 0.12, 1.05, 0, 0.08 + 2.75, -0.1 + bd * 0.5 + 0.48, awningCol, 0.85, 1.06, 0.28, 0, 0);
          addColoredBox(col.wall, 1.05, 0.12, bd * 0.76, bw * 0.5 + 0.48, 0.08 + 2.75, -0.1, awningCol, 0.85, 1.06, 0, 0, -0.28);
          addColoredBox(col.wall, bw + 0.16, 0.45, bd + 0.16, 0, 0.08 + bh + 0.22, -0.1, accentCol);
          addRooftopHVAC(col, 0.8, 0.08 + bh + 0.45, -0.6, 0.92);
        } else {
          // V3: Café / Mercado Contemporâneo em Tijolo e Vidro com Cobertura Inclinada
          const bw = 5.2;
          const bd = 4.4;
          const bh = 3.8;
          addColoredBox(col.wall, bw, bh, bd, 0, 0.08 + bh * 0.5, -0.15, 0x8a6554);
          addGableRoof(col.metal, bw + 0.35, 1.1, bd + 0.35, 0, 0.08 + bh, -0.15, 0x3b4249, 0);
          addGlassPane(col.shopGlass, 3.8, 2.35, 0.12, 0, 0.08 + 1.25, -0.15 + bd * 0.5 + 0.02);
          addColoredBox(col.metal, 4.2, 0.16, 0.85, 0, 0.08 + 2.65, -0.15 + bd * 0.5 + 0.42, 0x2c3238);
          addColoredBox(col.metal, 2.2, 0.36, 0.10, 0, 0.08 + 3.15, -0.15 + bd * 0.5 + 0.08, 0xe8dfd0);
        }
        return;
      }

      if (level === 2) {
        addLotFoundation(col, lotSize, 0x7b8086, 0x949a9f, 0.0);

        if (variant === 0) {
          // V1: Galeria Comercial com Faixas Contínuas de Vidro
          const bw = 5.4;
          const bd = 5.1;
          const floors = 3;
          const bh = floors * 2.9;
          addColoredBox(col.wall, bw, bh, bd, 0, 0.08 + bh * 0.5, 0, wallCol);
          addGlassPane(col.shopGlass, bw * 0.86, 2.35, 0.12, 0, 0.08 + 1.25, bd * 0.5 + 0.03);
          addColoredBox(col.metal, bw + 0.24, 0.16, 0.82, 0, 0.08 + 2.65, bd * 0.5 + 0.36, accentCol);
          for (let f = 1; f < floors; f++) {
            const wy = 0.08 + f * 2.9 + 1.45;
            addGlassPane(col.glass, bw + 0.08, 1.55, bd * 0.84, 0, wy, 0);
            addGlassPane(col.glass, bw * 0.84, 1.55, bd + 0.08, 0, wy, 0);
          }
          addColoredBox(col.metal, bw + 0.2, 0.45, bd + 0.2, 0, 0.08 + bh + 0.22, 0, accentCol);
          addRooftopHVAC(col, -1.2, 0.08 + bh + 0.45, 0.6, 0.95);
          addRooftopHVAC(col, 1.2, 0.08 + bh + 0.45, -0.6, 0.95);
        } else if (variant === 1) {
          // V2: Prédio de Vidro Espelhado com Fachada Escalonada (4 andares)
          const h1 = 6.2;
          const h2 = 5.4;
          addColoredBox(col.wall, 5.6, h1, 5.2, 0, 0.08 + h1 * 0.5, 0, wallCol);
          addGlassPane(col.shopGlass, 4.8, 2.4, 5.28, 0, 0.08 + 1.3, 0);
          addGlassPane(col.glass, 5.68, 2.1, 4.6, 0, 0.08 + 4.3, 0);
          // Volume superior recuado
          addColoredBox(col.wall, 4.2, h2, 3.8, 0, 0.08 + h1 + h2 * 0.5, -0.4, accentCol);
          addGlassPane(col.glass, 4.28, h2 - 0.8, 3.4, 0, 0.08 + h1 + h2 * 0.5, -0.4);
          addGlassPane(col.glass, 3.8, h2 - 0.8, 3.88, 0, 0.08 + h1 + h2 * 0.5, -0.4);
          addRooftopHVAC(col, 0.8, 0.08 + h1 + h2, -0.5, 0.95);
        } else {
          // V3: Edifício Comercial de Esquina com Pilastras e Toldos
          const bw = 5.5;
          const bd = 5.0;
          const bh = 10.2;
          addColoredBox(col.wall, bw, bh, bd, 0, 0.08 + bh * 0.5, 0, wallCol);
          addGlassPane(col.shopGlass, 4.6, 2.4, 0.12, 0, 0.08 + 1.3, bd * 0.5 + 0.03);
          addColoredBox(col.wall, 4.9, 0.14, 0.95, 0, 0.08 + 2.75, bd * 0.5 + 0.42, accentCol, 0.85, 1.06, 0.25, 0, 0);
          addWindowRows(col, bw, bd, 0, 0, 0.08 + 4.3, 2, 2.85, 1.25, 1.55, 'glass', 3);
          addColoredBox(col.metal, bw + 0.25, 0.5, bd + 0.25, 0, 0.08 + bh + 0.25, 0, accentCol);
          addColoredBox(col.wall, 2.2, 1.2, 2.0, -0.8, 0.08 + bh + 1.1, -0.5, wallCol);
        }
        return;
      }

      // NÍVEL 3: Torres Corporativas Modernas (3 variações distintas)
      addLotFoundation(col, lotSize, 0x73787e, 0x8e949a, 0.0);

      if (variant === 0) {
        // V1: Torre de Pele de Vidro com Coroa Técnica e Antena
        const bw = 5.4;
        const bd = 5.2;
        const floors = 7;
        const floorH = 2.85;
        const bh = floors * floorH;
        addGlassPane(col.glass, bw - 0.14, bh - 0.4, bd - 0.14, 0, 0.08 + bh * 0.5, 0);
        addGlassPane(col.shopGlass, bw * 0.84, 3.2, bd + 0.06, 0, 0.08 + 1.68, 0);
        for (let f = 0; f <= floors; f++) {
          const slabH = f === floors ? 0.65 : 0.42;
          addColoredBox(col.metal, bw + 0.06, slabH, bd + 0.06, 0, 0.08 + f * floorH + slabH * 0.5, 0, f === floors ? accentCol : wallCol);
        }
        const roofY = 0.08 + bh + 0.65;
        addColoredBox(col.wall, bw * 0.62, 2.0, bd * 0.60, 0, roofY + 1.0, 0, accentCol);
        addRooftopHVAC(col, -0.9, roofY + 2.0, 0.2, 1.0);
        addColoredCylinder(col.metal, 0.04, 0.09, 4.2, 6, 0.4, roofY + 2.0 + 2.1, -0.2, 0xa8b0b8);
      } else if (variant === 1) {
        // V2: Torre Corporativa Escalonada (3 patamares envidraçados)
        const h1 = 9.5;
        const h2 = 8.2;
        const h3 = 6.2;
        addGlassPane(col.shopGlass, 5.5, 3.0, 5.3, 0, 0.08 + 1.55, 0);
        addGlassPane(col.glass, 5.4, h1 - 2.8, 5.2, 0, 0.08 + 2.8 + (h1 - 2.8) * 0.5, 0);
        addColoredBox(col.metal, 5.65, 0.55, 5.45, 0, 0.08 + h1, 0, accentCol);
        // 2º patamar recuado
        addGlassPane(col.glass, 4.3, h2, 4.1, -0.25, 0.08 + h1 + h2 * 0.5, -0.25);
        addColoredBox(col.metal, 4.5, 0.50, 4.3, -0.25, 0.08 + h1 + h2, -0.25, accentCol);
        // 3º patamar de coroamento + antenas gêmeas
        const topBase = 0.08 + h1 + h2;
        addGlassPane(col.glass, 3.1, h3, 3.0, -0.25, topBase + h3 * 0.5, -0.25);
        addColoredBox(col.metal, 3.3, 0.55, 3.2, -0.25, topBase + h3, -0.25, wallCol);
        addColoredCylinder(col.metal, 0.03, 0.07, 4.5, 6, -0.8, topBase + h3 + 2.4, -0.5, 0xb8c0c8);
        addColoredCylinder(col.metal, 0.03, 0.06, 3.2, 6, 0.3, topBase + h3 + 1.8, -0.5, 0xb8c0c8);
      } else {
        // V3: Torre Corporativa com Heliponto no Topo!
        const bw = 5.5;
        const bd = 5.4;
        const bh = 20.5;
        addColoredBox(col.wall, bw, bh, bd, 0, 0.08 + bh * 0.5, 0, accentCol);
        addGlassPane(col.glass, bw + 0.08, bh - 3.6, bd * 0.78, 0, 0.08 + 3.0 + (bh - 3.6) * 0.5, 0);
        addGlassPane(col.glass, bw * 0.78, bh - 3.6, bd + 0.08, 0, 0.08 + 3.0 + (bh - 3.6) * 0.5, 0);
        addGlassPane(col.shopGlass, bw * 0.86, 2.8, bd + 0.10, 0, 0.08 + 1.48, 0);
        // Plataforma circular do Heliponto + letra "H" amarela/branca no topo!
        const roofY = 0.08 + bh;
        addColoredBox(col.metal, bw + 0.25, 0.55, bd + 0.25, 0, roofY + 0.275, 0, wallCol);
        addColoredCylinder(col.wall, 2.35, 2.45, 0.26, 12, 0, roofY + 0.68, 0, 0x3b424a);
        // Símbolo "H" do heliponto
        const hy = roofY + 0.84;
        addColoredBox(col.wall, 0.26, 0.06, 1.75, -0.62, hy, 0, 0xeab308);
        addColoredBox(col.wall, 0.26, 0.06, 1.75, 0.62, hy, 0, 0xeab308);
        addColoredBox(col.wall, 1.35, 0.06, 0.26, 0, hy, 0, 0xeab308);
      }
    }

    /* ----------------------------------------------------------------------
       5. INDUSTRIAL (3 variações distintas por nível — Nível 3 100% SEM CLIPPING!)
       ---------------------------------------------------------------------- */
    function buildIndustrial(col, level, rng, lotSize) {
      const wallCol = IND_WALL_COLORS[Math.floor(rng() * IND_WALL_COLORS.length)];
      const accentCol = IND_ACCENT_COLORS[Math.floor(rng() * IND_ACCENT_COLORS.length)];
      const variant = Math.floor(rng() * 3);

      addLotFoundation(col, lotSize, 0x696d70, 0x7b7f82, 0.0);

      if (level === 1) {
        if (variant === 0) {
          // V1: Galpão Logístico com Docas de Carga
          const bw = 5.4;
          const bd = 4.6;
          const bh = 4.1;
          addColoredBox(col.metal, bw, bh, bd, 0, 0.08 + bh * 0.5, -0.25, wallCol);
          addGableRoof(col.metal, bw + 0.28, 1.15, bd + 0.28, 0, 0.08 + bh, -0.25, accentCol, 0);
          for (const dx of [-1.25, 1.25]) {
            addColoredBox(col.metal, 1.65, 2.35, 0.12, dx, 0.08 + 1.18, -0.25 + bd * 0.5 + 0.04, 0x434950);
          }
          addColoredBox(col.metal, bw * 0.88, 0.14, 0.72, 0, 0.08 + 2.65, -0.25 + bd * 0.5 + 0.35, accentCol);
          addGlassPane(col.glass, bw * 0.72, 0.58, 0.08, 0, 0.08 + bh - 0.60, -0.25 + bd * 0.5 + 0.04);
          addIndustrialChimney(col, 2.35, 0.08, -2.65, 6.2, 0.24);
        } else if (variant === 1) {
          // V2: Pátio de Silos Cilíndricos de Armazenamento + Guarita de Despacho
          for (const sx of [-1.85, 0.0, 1.85]) {
            addColoredCylinder(col.metal, 0.82, 0.85, 5.2, 10, sx, 0.08 + 2.6, -1.15, 0xb8bec4);
            addColoredCylinder(col.metal, 0.25, 0.88, 0.65, 10, sx, 0.08 + 5.52, -1.15, accentCol);
          }
          // Passarela metálica conectando os silos no topo (apoiada acima dos cones!)
          addColoredBox(col.metal, 4.4, 0.24, 0.52, 0, 0.08 + 5.95, -1.15, 0x454c54);
          // Escritório de despacho frontal
          addColoredBox(col.wall, 3.8, 2.6, 2.1, -0.5, 0.08 + 1.3, 1.55, wallCol);
          addGlassPane(col.glass, 2.6, 1.05, 0.1, -0.5, 0.08 + 1.55, 2.62);
        } else {
          // V3: Pequena Fábrica com Telhado Dente-de-Serra (Shed — 3 módulos)
          const bw = 5.4;
          const bd = 4.6;
          const bh = 3.6;
          addColoredBox(col.metal, bw, bh, bd, 0, 0.08 + bh * 0.5, -0.2, wallCol);
          for (const sx of [-1.8, 0, 1.8]) {
            addSawtoothBay(col.metal, 1.8, 1.35, bd, sx, 0.08 + bh, -0.2, accentCol);
          }
          addColoredBox(col.metal, 1.8, 2.4, 0.14, 0, 0.08 + 1.2, -0.2 + bd * 0.5 + 0.05, 0x3b4148);
          addGlassPane(col.glass, 1.2, 1.1, 0.1, -1.8, 0.08 + 2.1, -0.2 + bd * 0.5 + 0.04);
          addGlassPane(col.glass, 1.2, 1.1, 0.1, 1.8, 0.08 + 2.1, -0.2 + bd * 0.5 + 0.04);
        }
        return;
      }

      if (level === 2) {
        if (variant === 0) {
          // V1: Fábrica Média Dente-de-Serra + Anexo Administrativo + Chaminé
          const bw = 5.2;
          const bd = 4.4;
          const bh = 5.0;
          addColoredBox(col.metal, bw, bh, bd, -0.35, 0.08 + bh * 0.5, -0.55, wallCol);
          for (const sx of [-1.65, 0.95]) {
            addSawtoothBay(col.metal, 2.6, 1.45, bd, sx - 0.35, 0.08 + bh, -0.55, accentCol);
          }
          addColoredBox(col.wall, 2.8, 3.4, 1.75, -1.35, 0.08 + 1.7, 2.05, 0x9ea3a8);
          addGlassPane(col.glass, 2.25, 1.15, 0.1, -1.35, 0.08 + 2.35, 2.94);
          addColoredCylinder(col.metal, 0.68, 0.72, 5.2, 10, 2.45, 0.08 + 2.6, -0.8, 0xb2b8be);
          addIndustrialChimney(col, 2.45, 0.08, -2.35, 9.4, 0.32);
        } else if (variant === 1) {
          // V2: Centro Logístico com 3 Docas e Marquise Metálica
          const bw = 5.8;
          const bd = 4.8;
          const bh = 5.4;
          addColoredBox(col.metal, bw, bh, bd, 0, 0.08 + bh * 0.5, -0.35, wallCol);
          addColoredBox(col.metal, bw + 0.2, 0.32, bd + 0.2, 0, 0.08 + bh + 0.16, -0.35, accentCol);
          for (const dx of [-1.8, 0, 1.8]) {
            addColoredBox(col.metal, 1.35, 2.55, 0.14, dx, 0.08 + 1.28, -0.35 + bd * 0.5 + 0.05, 0x383e45);
          }
          addColoredBox(col.metal, bw * 0.96, 0.18, 0.95, 0, 0.08 + 2.85, -0.35 + bd * 0.5 + 0.48, accentCol);
          addGlassPane(col.glass, 4.6, 0.85, 0.1, 0, 0.08 + 4.35, -0.35 + bd * 0.5 + 0.04);
          addRooftopHVAC(col, -1.5, 0.08 + bh + 0.32, -0.5, 1.05);
          addRooftopHVAC(col, 1.5, 0.08 + bh + 0.32, -0.5, 1.05);
          addWaterTank(col, 0, 0.08 + bh + 0.32, -1.2, 0.95);
        } else {
          // V3: Planta de Processamento com Tubulações Externas
          const bw = 4.6;
          const bd = 4.6;
          const bh = 5.8;
          addColoredBox(col.metal, bw, bh, bd, -0.65, 0.08 + bh * 0.5, -0.25, wallCol);
          addColoredBox(col.metal, bw + 0.16, 0.28, bd + 0.16, -0.65, 0.08 + bh + 0.14, -0.25, accentCol);
          // Tubulações metálicas externas conectando o galpão aos tanques laterais (zero clipping!)
          addColoredCylinder(col.metal, 0.72, 0.74, 4.6, 10, 2.35, 0.08 + 2.3, -1.2, 0xc0c6cc);
          addColoredCylinder(col.metal, 0.72, 0.74, 3.8, 10, 2.35, 0.08 + 1.9, 1.0, 0x9aa2aa);
          addColoredCylinder(col.metal, 0.20, 0.20, 1.2, 8, 1.95, 0.08 + 3.4, -1.2, 0x8a5a3c, 0, Math.PI * 0.5);
          addColoredCylinder(col.metal, 0.20, 0.20, 2.2, 8, 2.35, 0.08 + 3.4, -0.1, 0x8a5a3c, Math.PI * 0.5, 0);
          addIndustrialChimney(col, -2.4, 0.08 + bh + 0.28, -1.8, 4.4, 0.28);
          addGlassPane(col.glass, 3.2, 1.15, 0.1, -0.65, 0.08 + 3.6, -0.25 + bd * 0.5 + 0.04);
        }
        return;
      }

      // NÍVEL 3: Complexos Industriais Pesados (3 variações — geometrias limpas e SEM CLIPPING!)
      if (variant === 0) {
        // V1: Complexo Industrial de Chaminés Gêmeas (versão corrigida sem vigas atravessando!)
        const bw = 5.4;
        const bd = 4.6;
        const bh = 6.8;
        const cz = 0.20; // galpão centralizado em z = +0.20 -> vai de z = -2.10 até z = +2.50
        addColoredBox(col.metal, bw, bh, bd, 0, 0.08 + bh * 0.5, cz, wallCol);

        // Colunas estruturais externas SOMENTE nos cantos (nunca atravessam janelas ou monitor!)
        for (const sx of [-bw * 0.5, bw * 0.5]) {
          for (const sz of [cz - bd * 0.5, cz + bd * 0.5]) {
            addColoredBox(col.metal, 0.30, bh, 0.30, sx, 0.08 + bh * 0.5, sz, accentCol);
          }
        }
        // Platibanda superior limpa apoiada em y = 0.08 + bh
        const roofY = 0.08 + bh;
        addColoredBox(col.metal, bw + 0.18, 0.30, bd + 0.18, 0, roofY + 0.15, cz, accentCol);

        // Monitor superior de ventilação apoiado perfeitamente SOBRE a platibanda (z = -0.35..+0.75)
        const monBase = roofY + 0.30;
        addColoredBox(col.metal, 3.8, 1.45, 1.65, 0, monBase + 0.725, cz - 0.55, accentCol);
        addGlassPane(col.glass, 3.4, 0.72, 1.70, 0, monBase + 0.75, cz - 0.55);

        // Equipamentos de cobertura posicionados na metade FRONTAL livre do telhado (z = +1.55, zero colisão!)
        addRooftopHVAC(col, 1.45, monBase, cz + 1.45, 1.05);
        addWaterTank(col, -1.45, monBase, cz + 1.40, 0.95);

        // Docas duplas e sala de controle envidraçada na fachada frontal (+Z = +2.50)
        addColoredBox(col.metal, 1.70, 2.75, 0.14, -1.35, 0.08 + 1.38, cz + bd * 0.5 + 0.05, 0x383e44);
        addColoredBox(col.metal, 1.70, 2.75, 0.14, 1.35, 0.08 + 1.38, cz + bd * 0.5 + 0.05, 0x383e44);
        addGlassPane(col.glass, 4.2, 1.25, 0.10, 0, 0.08 + 4.95, cz + bd * 0.5 + 0.05);

        // Chaminés gêmeas e silo apoiados FORA do galpão na faixa traseira livre (z = -2.65)
        addIndustrialChimney(col, -1.85, 0.08, -2.68, 12.2, 0.36);
        addIndustrialChimney(col, -0.75, 0.08, -2.68, 10.6, 0.32);
        addColoredCylinder(col.metal, 0.65, 0.68, 6.2, 10, 1.85, 0.08 + 3.1, -2.62, 0xc0c6cc);
      } else if (variant === 1) {
        // V2: Complexo Petroquímico / Processamento com Tubulações Externas e Silos Altos
        const bw = 4.2;
        const bd = 4.8;
        const bh = 7.4;
        addColoredBox(col.metal, bw, bh, bd, -0.85, 0.08 + bh * 0.5, 0, wallCol);
        addColoredBox(col.metal, bw + 0.16, 0.32, bd + 0.16, -0.85, 0.08 + bh + 0.16, 0, accentCol);
        addGlassPane(col.glass, 3.2, 1.35, 0.1, -0.85, 0.08 + 5.3, bd * 0.5 + 0.04);
        addColoredBox(col.metal, 2.1, 2.7, 0.14, -0.85, 0.08 + 1.35, bd * 0.5 + 0.05, 0x363c42);

        // Dois grandes silos verticais na lateral direita (x = +2.15) conectados por tubulações externas
        addColoredCylinder(col.metal, 0.78, 0.80, 8.6, 10, 2.15, 0.08 + 4.3, -1.25, 0xc4cad0);
        addColoredCylinder(col.metal, 0.78, 0.80, 7.2, 10, 2.15, 0.08 + 3.6, 1.25, 0xaab2ba);
        // Rack de tubulações horizontais limpas unindo o galpão aos silos
        addColoredCylinder(col.metal, 0.22, 0.22, 1.3, 8, 1.55, 0.08 + 5.6, -1.25, 0x8a5a3c, 0, Math.PI * 0.5);
        addColoredCylinder(col.metal, 0.22, 0.22, 1.3, 8, 1.55, 0.08 + 4.8, 1.25, 0x4c5f6e, 0, Math.PI * 0.5);
        addColoredCylinder(col.metal, 0.18, 0.18, 2.5, 8, 2.15, 0.08 + 5.6, 0, 0x8a5a3c, Math.PI * 0.5, 0);
        addIndustrialChimney(col, -2.15, 0.08 + bh + 0.32, -1.5, 5.2, 0.32);
        addRooftopHVAC(col, -0.2, 0.08 + bh + 0.32, 1.0, 1.05);
      } else {
        // V3: Mega Centro Logístico Automatizado em Dois Patamares
        const bw = 5.6;
        const bhLow = 5.4;
        const bhHigh = 9.4;
        // Bloco frontal de expedição (z = +0.55..+2.55)
        addColoredBox(col.metal, bw, bhLow, 2.2, 0, 0.08 + bhLow * 0.5, 1.45, wallCol);
        // Torre traseira de armazenagem automatizada (z = -2.65..+0.35, sem sobrepor o bloco frontal!)
        addColoredBox(col.metal, bw, bhHigh, 3.0, 0, 0.08 + bhHigh * 0.5, -1.15, accentCol);
        addColoredBox(col.metal, bw + 0.18, 0.32, 3.18, 0, 0.08 + bhHigh + 0.16, -1.15, wallCol);
        // 3 docas de carga + janela panorâmica de controle
        for (const dx of [-1.75, 0, 1.75]) {
          addColoredBox(col.metal, 1.3, 2.5, 0.14, dx, 0.08 + 1.25, 2.58, 0x353b42);
        }
        addGlassPane(col.glass, 4.6, 1.15, 0.10, 0, 0.08 + 4.1, 2.58);
        addGlassPane(col.glass, 4.4, 1.25, 0.10, 0, 0.08 + 7.6, 0.38);
        addRooftopHVAC(col, -1.5, 0.08 + bhHigh + 0.32, -1.15, 1.15);
        addWaterTank(col, 1.5, 0.08 + bhHigh + 0.32, -1.15, 1.05);
      }
    }

    function mergeBucket(geos, needsColor) {
      if (!geos.length) return null;
      let total = 0;
      for (const g of geos) total += g.attributes.position.count;

      const pos = new Float32Array(total * 3);
      const norm = new Float32Array(total * 3);
      const uv = new Float32Array(total * 2);
      const col = needsColor ? new Float32Array(total * 3) : null;

      let off = 0;
      for (const g of geos) {
        const c = g.attributes.position.count;
        pos.set(g.attributes.position.array, off * 3);
        norm.set(g.attributes.normal.array, off * 3);
        if (g.attributes.uv) uv.set(g.attributes.uv.array, off * 2);
        if (needsColor && g.attributes.color) col.set(g.attributes.color.array, off * 3);
        off += c;
        g.dispose();
      }

      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (needsColor) merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
      merged.computeBoundingSphere();
      return merged;
    }

    function buildBuildingMesh(zoneType, level, seed, lotSize = 7.0) {
      const rng = createRNG(seed + level * 9973);
      const col = createCollector();

      if (zoneType === 'res') buildResidential(col, level, rng, lotSize);
      else if (zoneType === 'com') buildCommercial(col, level, rng, lotSize);
      else buildIndustrial(col, level, rng, lotSize);

      const group = new THREE.Group();
      const specs = [
        ['wall', materials.wall, true, true],
        ['metal', materials.metal, true, true],
        ['glass', materials.glass, false, false],
        ['shopGlass', materials.shopGlass, false, false]
      ];

      for (const [key, mat, needsCol, castShadow] of specs) {
        const geo = mergeBucket(col[key], needsCol);
        if (!geo) continue;
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = castShadow;
        m.receiveShadow = true;
        m.userData = m.userData || {};
        m.userData.matKey = key;
        group.add(m);
      }

      return group;
    }

    function disposeBuildingMesh(group) {
      if (!group) return;
      group.traverse((obj) => {
        if (obj.isMesh && obj.geometry) obj.geometry.dispose();
      });
    }

    return {
      buildBuildingMesh,
      disposeBuildingMesh,
      setNightFactor,
      materials
    };
  }

  window.MiniSkylines.Buildings = {
    createBuildingGenerator
  };
})();
