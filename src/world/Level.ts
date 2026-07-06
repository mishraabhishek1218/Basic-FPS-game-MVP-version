import {
  AbstractMesh,
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  ParticleSystem,
  PhysicsAggregate,
  PhysicsShapeType,
  PointLight,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import {
  AMBIENT_LIGHT_INTENSITY,
  CORRIDOR_HALF_WIDTH,
  FOG_COLOR,
  FOG_DENSITY,
  RAIN_EMITTER_HEIGHT,
  RAIN_EMIT_RATE,
  RAIN_PARTICLE_COUNT,
  SHADOW_MAP_SIZE,
  SUN_LIGHT_INTENSITY,
  TERRAIN_SIZE,
  TORCH_FLICKER_AMPLITUDE,
  TORCH_FLICKER_SPEED,
  TORCH_LIGHT_INTENSITY,
  TORCH_LIGHT_RANGE,
  WALL_HEIGHT,
  ZONE3_END,
} from '../constants';
import { DECOR_COLLISION_GROUP } from '../constants';
import type { IMeshMetadata } from '../types';
import type { AssetLoader } from '../utils/AssetLoader';

/** Placeholder ruin box: [x, z, width, height, depth]. Replaced by GLTF in Step 13. */
type RuinDef = [number, number, number, number, number];

/**
 * Owns everything about the environment: terrain, placeholder ruins, the
 * invisible corridor walls, stormy-night lighting, fog, rain, and torches.
 * Gameplay systems never touch scene dressing directly — they only rely on
 * mesh metadata (`isObstacle`) for collision and line-of-sight raycasts.
 */
export class Level {
  readonly shadowGenerator: ShadowGenerator;

  private readonly torches: PointLight[] = [];
  private readonly torchPhases: number[] = [];
  // Pre-allocated rain emitter position, mutated each frame (Rule 6).
  private readonly rainEmitterPosition = new Vector3(0, RAIN_EMITTER_HEIGHT, 0);

  constructor(
    private readonly scene: Scene,
    private readonly assets?: AssetLoader
  ) {
    this.shadowGenerator = this.createLighting();
    this.createFog();
    this.createTerrain();
    this.createRuins();
    this.createJungle();
    this.createRuinProps();
    this.createInvisibleWalls();
    this.createTorches();
    this.createRain();
    // Post-MVP: audio initialization goes here (ambient storm loop, thunder,
    // jungle wildlife). Intentionally left empty for the MVP.
  }

  /**
   * Per-frame environment tick: rain follows the player so the storm never
   * ends at the emitter box edge, and torches flicker on offset sine waves.
   */
  update(playerPosition: Vector3): void {
    this.rainEmitterPosition.copyFromFloats(
      playerPosition.x,
      RAIN_EMITTER_HEIGHT,
      playerPosition.z
    );
    const t = Date.now() * TORCH_FLICKER_SPEED;
    for (let i = 0; i < this.torches.length; i++) {
      this.torches[i].intensity =
        TORCH_LIGHT_INTENSITY + Math.sin(t + this.torchPhases[i]) * TORCH_FLICKER_AMPLITUDE;
    }
  }

  private createLighting(): ShadowGenerator {
    // Daytime setting: warm sunlight angled from above for readable shadows.
    const sunLight = new DirectionalLight('sun', new Vector3(-0.5, -1, -0.3), this.scene);
    sunLight.intensity = SUN_LIGHT_INTENSITY;
    sunLight.diffuse = new Color3(1.0, 0.96, 0.85); // Warm daylight white

    const ambientLight = new HemisphericLight('ambient', new Vector3(0, 1, 0), this.scene);
    ambientLight.intensity = AMBIENT_LIGHT_INTENSITY;
    ambientLight.diffuse = new Color3(0.7, 0.78, 0.85); // Blue sky fill
    ambientLight.groundColor = new Color3(0.35, 0.42, 0.3); // Green jungle bounce

    const shadowGenerator = new ShadowGenerator(SHADOW_MAP_SIZE, sunLight);
    shadowGenerator.usePercentageCloserFiltering = true; // Soft shadows
    return shadowGenerator;
  }

  private createFog(): void {
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(FOG_COLOR.r, FOG_COLOR.g, FOG_COLOR.b);
    this.scene.fogDensity = FOG_DENSITY;
    this.scene.clearColor = new Color4(FOG_COLOR.r, FOG_COLOR.g, FOG_COLOR.b, 1);
  }

  private createTerrain(): void {
    const ground = MeshBuilder.CreateGround(
      'terrain',
      { width: TERRAIN_SIZE, height: TERRAIN_SIZE, subdivisions: 50 },
      this.scene
    );
    // The corridor runs z 0→450, so shift the 500×500 plane to cover it.
    ground.position.z = ZONE3_END / 2;
    ground.checkCollisions = true;
    ground.receiveShadows = true;
    ground.metadata = { isObstacle: true } satisfies IMeshMetadata;
    this.addStaticPhysicsBody(ground);
    ground.freezeWorldMatrix(); // Static forever — skip per-frame recompute

    const groundMat = new StandardMaterial('terrainMat', this.scene);
    if (this.assets) {
      // PolyHaven leaf-litter forest floor (CC0), tiled across the terrain.
      const diffuse = new Texture('assets/textures/jungle_terrain/diff.jpg', this.scene);
      const normal = new Texture('assets/textures/jungle_terrain/nor_gl.jpg', this.scene);
      diffuse.uScale = diffuse.vScale = 60;
      normal.uScale = normal.vScale = 60;
      groundMat.diffuseTexture = diffuse;
      groundMat.bumpTexture = normal;
      groundMat.diffuseColor = new Color3(0.75, 0.9, 0.65); // Green jungle grade
    } else {
      // Fallback: procedural speckled grass tile.
      groundMat.diffuseTexture = this.createGrassTexture();
      groundMat.diffuseColor = new Color3(0.85, 1.0, 0.75);
    }
    groundMat.specularColor = new Color3(0.05, 0.05, 0.05);
    groundMat.maxSimultaneousLights = 8; // Sun + ambient + torches
    ground.material = groundMat;
  }

  /** Procedural mottled-grass tile so the ground isn't a flat color. */
  private createGrassTexture(): DynamicTexture {
    const size = 256;
    const texture = new DynamicTexture('grassTex', { width: size, height: size }, this.scene, false);
    const ctx = texture.getContext();
    ctx.fillStyle = '#55803a';
    ctx.fillRect(0, 0, size, size);
    const rand = Level.makeRng(7);
    const shades = ['#4a7332', '#618f42', '#3f6629', '#6d9a4b', '#527c36'];
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = shades[Math.floor(rand() * shades.length)];
      ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2.5, 1 + rand() * 2.5);
    }
    texture.update();
    texture.uScale = 80;
    texture.vScale = 80;
    return texture;
  }

  private createRuins(): void {
    const ruinsMat = new StandardMaterial('ruinsMat', this.scene);
    ruinsMat.diffuseColor = new Color3(0.6, 0.6, 0.55); // Sunlit gray stone
    ruinsMat.specularColor = new Color3(0.02, 0.02, 0.02);
    ruinsMat.maxSimultaneousLights = 8;
    if (this.assets) {
      // PolyHaven stone brick (CC0) — turns the collider boxes into masonry.
      const diffuse = new Texture('assets/textures/ruins_stone/diff.jpg', this.scene);
      const normal = new Texture('assets/textures/ruins_stone/nor_gl.jpg', this.scene);
      diffuse.uScale = diffuse.vScale = 2;
      normal.uScale = normal.vScale = 2;
      ruinsMat.diffuseTexture = diffuse;
      ruinsMat.bumpTexture = normal;
      // Overdriven diffuse + a touch of emissive keep the shadowed faces of
      // the stone readable instead of near-black.
      ruinsMat.diffuseColor = new Color3(1.2, 1.2, 1.1);
      ruinsMat.emissiveColor = new Color3(0.16, 0.16, 0.14);
    }

    const ruinDefs: RuinDef[] = [
      // Zone 1 — scattered overgrown statues and fallen stones
      [-8, 40, 2, 3, 2],
      [10, 60, 3, 2, 3],
      [-12, 100, 2, 4, 2],
      [6, 130, 4, 3, 2],
      // Zone 2 — collapsed outpost walls
      [-10, 180, 8, 4, 1.5],
      [12, 210, 6, 5, 2],
      [0, 250, 10, 3, 2],
      [-14, 280, 5, 6, 2],
      [8, 320, 7, 4, 1.5],
      // Zone 3 — temple arena: pillar rows flanking the courtyard
      [-8, 360, 2, 8, 2],
      [8, 360, 2, 8, 2],
      [-8, 380, 2, 8, 2],
      [8, 380, 2, 8, 2],
      [-8, 400, 2, 8, 2],
      [8, 400, 2, 8, 2],
      [-8, 420, 2, 8, 2],
      [8, 420, 2, 8, 2],
      [0, 448, 30, 10, 2], // Temple back wall closes off the arena
    ];

    ruinDefs.forEach(([x, z, width, height, depth], i) => {
      const ruin = MeshBuilder.CreateBox(`ruin_${i}`, { width, height, depth }, this.scene);
      ruin.position.set(x, height / 2, z);
      ruin.checkCollisions = true;
      ruin.receiveShadows = true;
      ruin.metadata = { isObstacle: true } satisfies IMeshMetadata;
      ruin.material = ruinsMat;
      this.addStaticPhysicsBody(ruin);
      // Ruins are the only static geometry large enough to matter as shadow
      // casters (Rule 4).
      this.shadowGenerator.addShadowCaster(ruin);
      ruin.freezeWorldMatrix();
    });
  }

  /**
   * Jungle vegetation. With assets loaded: Kenney Nature Kit GLBs (palms,
   * broadleaf trees, bushes, rocks, grass, flowers, mushrooms) instantiated
   * as shared-geometry instances. Without: the original procedural
   * primitives. Nothing here collides, casts shadows (Rule 4), or blocks AI
   * sightlines (no `isObstacle` tag).
   */
  private createJungle(): void {
    if (this.assets?.has('tree_palm')) {
      this.createJungleFromAssets();
    } else {
      this.createJungleProcedural();
    }
  }

  private createJungleFromAssets(): void {
    const rand = Level.makeRng(42);
    const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];

    const scatter = (
      assetNames: string[],
      count: number,
      position: (r: () => number) => [number, number],
      scaleBase: number,
      scaleSpread: number,
      collider: 'none' | 'trunk' | 'mesh' = 'none'
    ): void => {
      for (let i = 0; i < count; i++) {
        const asset = pick(assetNames);
        const entries = this.assets!.instantiate(asset, `${asset}_${i}`);
        if (!entries || entries.rootNodes.length === 0) continue;
        const root = entries.rootNodes[0] as TransformNode;
        const [x, z] = position(rand);
        const s = scaleBase + rand() * scaleSpread;
        root.rotationQuaternion = null;
        root.position.set(x, 0, z);
        root.scaling.setAll(s);
        root.rotation.y = rand() * Math.PI * 2;
        root.computeWorldMatrix(true);
        for (const mesh of root.getChildMeshes()) {
          mesh.isPickable = false;
          // Cheap frustum test — hundreds of static plants don't warrant
          // accurate per-mesh culling work.
          mesh.cullingStrategy = AbstractMesh.CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY;
          if (collider === 'mesh') {
            // Solid to the player only (AI ignores DECOR_COLLISION_GROUP).
            mesh.checkCollisions = true;
            mesh.collisionGroup = DECOR_COLLISION_GROUP;
          }
          mesh.freezeWorldMatrix();
        }
        root.freezeWorldMatrix();
        if (collider === 'trunk') this.addTrunkCollider(x, z, s);
      }
    };

    const side = (r: () => number): number => (r() < 0.5 ? -1 : 1);
    const backdrop = (r: () => number): [number, number] =>
      [side(r) * (CORRIDOR_HALF_WIDTH + 2 + r() * 40), -20 + r() * 500];
    const interior = (r: () => number): [number, number] =>
      [side(r) * (10 + r() * (CORRIDOR_HALF_WIDTH - 10)), 5 + r() * 440];
    const floor = (r: () => number): [number, number] =>
      [side(r) * (4 + r() * (CORRIDOR_HALF_WIDTH - 6)), r() * 450];

    const palms = ['tree_palm', 'tree_palm_bend', 'tree_palm_tall', 'tree_palm_detailed'];
    const broadleaf = ['tree_oak', 'tree_default', 'tree_detailed', 'tree_fat'];

    // Dense treeline beyond the walls + sparse interior framing the path.
    // Interior trees are solid at the trunk (player-only, per collision group).
    scatter(palms, 140, backdrop, 4.5, 2.5);
    scatter(broadleaf, 100, backdrop, 4, 2);
    scatter(palms, 26, interior, 3.5, 1.5, 'trunk');
    scatter(broadleaf, 10, interior, 3, 1.5, 'trunk');
    // Understory and ground clutter (rocks are solid; soft plants are not)
    scatter(['bush', 'bush_detailed', 'bush_large'], 90, interior, 2.5, 1.5);
    scatter(['rock_large_a', 'rock_large_c', 'rock_tall'], 24, interior, 2, 1.5, 'mesh');
    scatter(['rock_small'], 14, floor, 1.5, 1);
    scatter(['grass_large', 'plant_tall'], 100, floor, 2, 1.2);
    scatter(['flower_red', 'flower_yellow', 'mushroom'], 45, floor, 1.5, 0.8);
  }

  /**
   * Invisible box collider matching a tree trunk. In DECOR_COLLISION_GROUP,
   * so it stops the player but never the AI movers.
   */
  private addTrunkCollider(x: number, z: number, treeScale: number): void {
    const trunk = MeshBuilder.CreateBox(
      'tree_collider',
      { width: 0.55 * treeScale, height: 8, depth: 0.55 * treeScale },
      this.scene
    );
    trunk.position.set(x, 4, z);
    trunk.isVisible = false;
    trunk.isPickable = false;
    trunk.checkCollisions = true;
    trunk.collisionGroup = DECOR_COLLISION_GROUP;
    trunk.freezeWorldMatrix();
  }

  /**
   * Decorative KayKit ruin props (broken walls, columns, stairs) scattered
   * near the outpost and temple. Cosmetic only — the textured collider boxes
   * remain the physical structures.
   */
  private createRuinProps(): void {
    if (!this.assets?.has('ruin_pillar')) return;
    const rand = Level.makeRng(1337);
    const props: [string, number, number, number][] = [
      // [asset, x, z, scale]
      ['ruin_column', -6, 55, 2.5],
      ['ruin_wall_broken', 14, 120, 2.5],
      ['ruin_column', 10, 140, 2],
      ['ruin_wall_broken', -16, 170, 2.5],
      ['ruin_stairs', 6, 195, 2.5],
      ['ruin_wall_arched', 14, 225, 2.5],
      ['ruin_column', 16, 240, 2.5],
      ['ruin_wall_broken', -15, 300, 2.5],
      ['ruin_wall_arched', 12, 335, 2.5],
      ['ruin_stairs', 0, 355, 3],
      ['ruin_pillar_decorated', -14, 372, 2.5],
      ['ruin_pillar_decorated', 14, 372, 2.5],
      ['ruin_wall_broken', -12, 410, 2.5],
      ['ruin_pillar', -14, 445, 3],
      ['ruin_pillar', 14, 445, 3],
    ];
    props.forEach(([asset, x, z, scale], i) => {
      const entries = this.assets!.instantiate(asset, `prop_${asset}_${i}`);
      if (!entries || entries.rootNodes.length === 0) return;
      const root = entries.rootNodes[0] as TransformNode;
      root.rotationQuaternion = null;
      root.position.set(x, 0, z);
      root.scaling.setAll(scale);
      root.rotation.y = rand() * Math.PI * 2;
      root.computeWorldMatrix(true);
      for (const mesh of root.getChildMeshes()) {
        mesh.isPickable = false;
        // Solid to the player (AI passes through — DECOR_COLLISION_GROUP).
        mesh.checkCollisions = true;
        mesh.collisionGroup = DECOR_COLLISION_GROUP;
        mesh.freezeWorldMatrix();
      }
      root.freezeWorldMatrix();
    });
  }

  /** Original primitive vegetation — the fallback when assets are missing. */
  private createJungleProcedural(): void {
    const rand = Level.makeRng(42);

    // ── Tree template: trunk + canopy merged so instances are one mesh ──────
    const trunkMat = new StandardMaterial('trunkMat', this.scene);
    trunkMat.diffuseColor = new Color3(0.42, 0.28, 0.16);
    trunkMat.specularColor = Color3.Black();
    const canopyMat = new StandardMaterial('canopyMat', this.scene);
    canopyMat.diffuseColor = new Color3(0.16, 0.42, 0.14);
    canopyMat.specularColor = Color3.Black();

    const trunk = MeshBuilder.CreateCylinder(
      'tree_trunk',
      { height: 4, diameterTop: 0.28, diameterBottom: 0.5, tessellation: 6 },
      this.scene
    );
    trunk.position.y = 2;
    trunk.material = trunkMat;
    const canopy = MeshBuilder.CreateSphere('tree_canopy', { diameter: 3.6, segments: 4 }, this.scene);
    canopy.position.y = 4.8;
    canopy.scaling.y = 1.25;
    canopy.material = canopyMat;
    const treeTemplate = Mesh.MergeMeshes([trunk, canopy], true, true, undefined, false, true);
    if (!treeTemplate) return;
    treeTemplate.name = 'tree';
    treeTemplate.isPickable = false;

    let treeIndex = 0;
    const placeTree = (x: number, z: number): void => {
      const s = 0.8 + rand() * 0.7;
      const node = treeIndex === 0 ? treeTemplate : treeTemplate.createInstance(`tree_${treeIndex}`);
      treeIndex++;
      node.position.set(x, 0, z);
      node.scaling.set(s, s, s);
      node.rotation.y = rand() * Math.PI * 2;
      node.isPickable = false;
      node.freezeWorldMatrix();
    };

    // Dense backdrop beyond the corridor walls, both sides
    for (let i = 0; i < 130; i++) placeTree(22 + rand() * 45, -20 + rand() * 500);
    for (let i = 0; i < 130; i++) placeTree(-(22 + rand() * 45), -20 + rand() * 500);
    // Sparse interior trees framing the path (center strip kept clear)
    for (let i = 0; i < 36; i++) {
      const side = rand() < 0.5 ? -1 : 1;
      placeTree(side * (9 + rand() * 9), 5 + rand() * 440);
    }

    // ── Bushes ──────────────────────────────────────────────────────────────
    const bushMat = new StandardMaterial('bushMat', this.scene);
    bushMat.diffuseColor = new Color3(0.14, 0.36, 0.12);
    bushMat.specularColor = Color3.Black();
    const bushTemplate = MeshBuilder.CreateSphere('bush', { diameter: 1.5, segments: 3 }, this.scene);
    bushTemplate.material = bushMat;
    bushTemplate.isPickable = false;

    for (let i = 0; i < 90; i++) {
      const s = 0.5 + rand() * 0.9;
      const node = i === 0 ? bushTemplate : bushTemplate.createInstance(`bush_${i}`);
      const side = rand() < 0.5 ? -1 : 1;
      node.position.set(side * (6 + rand() * 13), 0.3 * s, rand() * 450);
      node.scaling.set(s, s * 0.6, s);
      node.rotation.y = rand() * Math.PI * 2;
      node.isPickable = false;
      node.freezeWorldMatrix();
    }

    // ── Rocks ───────────────────────────────────────────────────────────────
    const rockMat = new StandardMaterial('rockMat', this.scene);
    rockMat.diffuseColor = new Color3(0.5, 0.5, 0.48);
    rockMat.specularColor = Color3.Black();
    const rockTemplate = MeshBuilder.CreateSphere('rock', { diameter: 1.1, segments: 2 }, this.scene);
    rockTemplate.material = rockMat;
    rockTemplate.isPickable = false;

    for (let i = 0; i < 35; i++) {
      const s = 0.4 + rand() * 1.0;
      const node = i === 0 ? rockTemplate : rockTemplate.createInstance(`rock_${i}`);
      const side = rand() < 0.5 ? -1 : 1;
      node.position.set(side * (6 + rand() * 13), 0.18 * s, rand() * 450);
      node.scaling.set(s, s * 0.5, s);
      node.rotation.y = rand() * Math.PI * 2;
      node.isPickable = false;
      node.freezeWorldMatrix();
    }
  }

  /** Deterministic LCG so the jungle layout is identical every session. */
  private static makeRng(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
  }

  /**
   * The jungle "walls" of the corridor. Invisible and non-pickable so they
   * block movement but never intercept weapon or line-of-sight raycasts.
   */
  private createInvisibleWalls(): void {
    const corridorLength = ZONE3_END + 20;
    const walls: { name: string; pos: Vector3; size: { width: number; height: number; depth: number } }[] = [
      {
        name: 'wall_left',
        pos: new Vector3(-CORRIDOR_HALF_WIDTH - 0.5, WALL_HEIGHT / 2, ZONE3_END / 2),
        size: { width: 1, height: WALL_HEIGHT, depth: corridorLength },
      },
      {
        name: 'wall_right',
        pos: new Vector3(CORRIDOR_HALF_WIDTH + 0.5, WALL_HEIGHT / 2, ZONE3_END / 2),
        size: { width: 1, height: WALL_HEIGHT, depth: corridorLength },
      },
      {
        name: 'wall_start',
        pos: new Vector3(0, WALL_HEIGHT / 2, -10),
        size: { width: CORRIDOR_HALF_WIDTH * 2 + 2, height: WALL_HEIGHT, depth: 1 },
      },
      {
        name: 'wall_end',
        pos: new Vector3(0, WALL_HEIGHT / 2, ZONE3_END + 10),
        size: { width: CORRIDOR_HALF_WIDTH * 2 + 2, height: WALL_HEIGHT, depth: 1 },
      },
    ];

    for (const { name, pos, size } of walls) {
      const wall = MeshBuilder.CreateBox(name, size, this.scene);
      wall.position.copyFrom(pos);
      wall.isVisible = false;
      wall.checkCollisions = true;
      wall.isPickable = false;
      this.addStaticPhysicsBody(wall);
      wall.freezeWorldMatrix();
    }
  }

  /**
   * Camera collisions (checkCollisions) and Havok are separate systems: the
   * player walks via the former, but rigid bodies like the thrown axe only
   * collide with meshes that own a physics body. Every solid piece of level
   * geometry therefore gets a static (mass 0) aggregate. BOX shapes are exact
   * for our primitives; the flat ground becomes a thin box, which is fine
   * until heightmap terrain replaces it (then switch to MESH).
   */
  private addStaticPhysicsBody(mesh: Mesh): void {
    if (!this.scene.getPhysicsEngine()) return;
    new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 0 }, this.scene);
  }

  /** Flickering torches anchor the ruins in Zones 2 and 3. */
  private createTorches(): void {
    const torchPositions = [
      new Vector3(-10, 3, 182),
      new Vector3(12, 3, 212),
      new Vector3(8, 3, 322),
      new Vector3(-8, 4, 380),
      new Vector3(8, 4, 420),
    ];
    torchPositions.forEach((position, i) => {
      const torch = new PointLight(`torch_${i}`, position, this.scene);
      torch.diffuse = new Color3(1.0, 0.6, 0.2);
      torch.intensity = TORCH_LIGHT_INTENSITY;
      torch.range = TORCH_LIGHT_RANGE;
      this.torches.push(torch);
      // Offset phases so the torches never pulse in unison.
      this.torchPhases.push(i * 1.7);
    });
  }

  private createRain(): void {
    const rain = new ParticleSystem('rain', RAIN_PARTICLE_COUNT, this.scene);
    rain.particleTexture = this.createRainDropTexture();
    rain.emitter = this.rainEmitterPosition; // Mutated in update() to follow the player
    rain.minEmitBox = new Vector3(-30, 0, -30);
    rain.maxEmitBox = new Vector3(30, 0, 30);
    rain.color1 = new Color4(0.6, 0.7, 0.9, 0.4);
    rain.color2 = new Color4(0.6, 0.7, 0.9, 0.2);
    rain.minSize = 0.05;
    rain.maxSize = 0.1;
    rain.minLifeTime = 0.5;
    rain.maxLifeTime = 1.0;
    rain.emitRate = RAIN_EMIT_RATE;
    rain.gravity = new Vector3(0, -20, 0);
    rain.direction1 = new Vector3(-0.5, -1, -0.5);
    rain.direction2 = new Vector3(0.5, -1, 0.5);
    rain.start();
  }

  /**
   * Procedural raindrop streak so the MVP needs zero binary texture assets.
   * Swap for `assets/textures/raindrop.png` when real textures are added.
   */
  private createRainDropTexture(): DynamicTexture {
    const size = { width: 8, height: 32 };
    const texture = new DynamicTexture('raindropTex', size, this.scene, false);
    texture.hasAlpha = true;
    const ctx = texture.getContext();
    ctx.clearRect(0, 0, size.width, size.height);
    const gradient = ctx.createLinearGradient(0, 0, 0, size.height);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(size.width / 2 - 1, 0, 2, size.height);
    texture.update();
    return texture;
  }

  dispose(): void {
    // Scene disposal tears down all meshes/lights/particles; nothing extra yet.
    for (const torch of this.torches) torch.dispose();
  }
}
