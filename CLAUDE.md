# CLAUDE.md — Jungle FPS: Operation Predator Hunt
## Complete Claude Code Instruction Manual

---

## 1. Project Identity and Purpose

You are the primary AI developer for **Jungle FPS: Operation Predator Hunt**, a browser-based 3D First-Person Shooter. This file is your single source of truth. Read it completely before writing any code. Every architectural decision, naming convention, game mechanic, and performance constraint is defined here.

**What this game is:**
A single-level FPS where a modern spec-ops soldier must eliminate 11 Predator-style alien enemies in an Amazon jungle during a stormy night, while protecting 50 NPC villagers from being hunted. The game runs entirely in the browser with no installation required.

**What this game is NOT:**
It is not a multiplayer game, not a multi-level game, not a mobile game, and not a game with voice acting or cutscenes in the MVP. Do not implement these features unless explicitly instructed.

---

## 2. Technology Stack (Non-Negotiable)

| Layer | Technology | Version | Notes |
| :--- | :--- | :--- | :--- |
| 3D Engine | Babylon.js | 9.x (latest stable) | Full game engine, not just a renderer |
| Physics | Havok (via Babylon.js) | Built-in | Use `HavokPlugin` and `PhysicsAggregate` |
| Language | TypeScript | 5.x | Strict mode enabled. No `any` types. |
| Build Tool | Vite | 5.x | Fast HMR, ES module output |
| Asset Format | GLTF 2.0 / GLB | — | All 3D models must be in this format |
| UI / HUD | @babylonjs/gui | Same as engine | No HTML/CSS overlays for in-game UI |
| Package Manager | npm | — | Use `npm install`, not yarn or pnpm |

**Why Babylon.js over Three.js:** Babylon.js ships built-in physics (Havok), Pointer Lock FPS camera, particle systems, collision detection, and a GUI system. Three.js requires assembling these from separate libraries, which creates unnecessary complexity for a vibe-coded project. Do not suggest switching to Three.js.

---

## 3. Project Structure

Maintain this exact directory structure. Do not create files outside of it without a strong reason.

```text
jungle-fps/
├── public/
│   └── assets/
│       ├── models/
│       │   ├── soldier.glb          # FPS arms + gun + axe (first-person only)
│       │   ├── predator.glb         # Regular predator (all animations)
│       │   ├── predator_boss.glb    # Boss predator (same rig, larger scale)
│       │   ├── villager.glb         # NPC villager (idle + death animations)
│       │   ├── axe.glb              # Standalone axe mesh for throw physics
│       │   └── ruins/
│       │       ├── temple_wall.glb
│       │       ├── archway.glb
│       │       └── pillar.glb
│       ├── textures/
│       │   ├── jungle_terrain/      # albedo, normal, roughness, ao maps
│       │   ├── ruins_stone/         # albedo, normal, roughness, ao maps
│       │   └── predator_skin/       # albedo, normal, roughness, emissive maps
│       └── audio/                   # Post-MVP: ambient.mp3, rain.mp3, etc.
├── src/
│   ├── main.ts                      # Vite entry: creates canvas, instantiates Game
│   ├── Game.ts                      # Root: Engine + Scene + async init
│   ├── constants.ts                 # All game constants (HP, speeds, timers, etc.)
│   ├── types.ts                     # Shared TypeScript interfaces and enums
│   ├── systems/
│   │   ├── GameManager.ts           # State machine: LOADING/PLAYING/LOSS/VICTORY
│   │   ├── InputManager.ts          # Keyboard + mouse input abstraction
│   │   ├── HUD.ts                   # @babylonjs/gui overlay
│   │   └── ScoreManager.ts          # Score tracking and calculation
│   ├── entities/
│   │   ├── Player.ts                # Camera, health, weapon state
│   │   ├── Predator.ts              # Enemy base class with FSM
│   │   ├── BossPredator.ts          # Extends Predator, overrides stats
│   │   └── Villager.ts              # Static NPC, isAlive flag
│   ├── weapons/
│   │   ├── WeaponManager.ts         # Weapon switching logic
│   │   ├── Gun.ts                   # Raycast fire, ammo, replenish timer
│   │   └── Axe.ts                   # Melee swing + physics throw
│   ├── world/
│   │   ├── Level.ts                 # Terrain, ruins, lighting, fog, rain
│   │   ├── WaypointGraph.ts         # Enemy pathing waypoints
│   │   └── SpawnManager.ts          # Predator and villager placement
│   └── utils/
│       ├── MathUtils.ts             # Shared vector helpers
│       └── AssetLoader.ts           # Centralized async GLTF loading
├── index.html
├── tsconfig.json
├── vite.config.ts
└── package.json
```

---

## 4. Game Constants (`constants.ts`)

All magic numbers must live in `constants.ts`. Never hardcode values in game logic files.

```typescript
// constants.ts — define and export all of these

// Player
export const PLAYER_MAX_HP = 100;
export const PLAYER_WALK_SPEED = 0.4;
export const PLAYER_SPRINT_SPEED = 0.8;
export const PLAYER_JUMP_FORCE = 8;
export const PLAYER_START_POSITION = new BABYLON.Vector3(0, 2, 0);

// Gun
export const GUN_MAX_AMMO = 30;
export const GUN_DAMAGE = 35;
export const GUN_FIRE_RATE_MS = 150;           // Milliseconds between shots
export const GUN_REPLENISH_INTERVAL_SEC = 300; // 5 minutes

// Axe
export const AXE_MELEE_DAMAGE = 60;
export const AXE_MELEE_RANGE = 2.5;            // Units
export const AXE_THROW_DAMAGE = 80;
export const AXE_THROW_FORCE = 25;

// Regular Predator
export const PREDATOR_HP = 100;
export const PREDATOR_WALK_SPEED = 0.25;
export const PREDATOR_RUN_SPEED = 0.5;
export const PREDATOR_ATTACK_DAMAGE = 25;
export const PREDATOR_ATTACK_RANGE = 2.0;      // Units
export const PREDATOR_DETECTION_RADIUS = 20;   // Units
export const PREDATOR_SCORE_VALUE = 100;
export const PREDATOR_COUNT = 10;

// Boss Predator
export const BOSS_HP = 500;
export const BOSS_WALK_SPEED = 0.29;           // 15% faster than regular
export const BOSS_RUN_SPEED = 0.575;
export const BOSS_ATTACK_DAMAGE = 40;
export const BOSS_DETECTION_RADIUS = 30;
export const BOSS_SCALE = 1.4;                 // Visually larger
export const BOSS_SCORE_VALUE = 500;

// Villagers
export const VILLAGER_COUNT = 50;
export const VILLAGER_SCORE_PER_SURVIVOR = 10;

// Session
export const SESSION_DURATION_SEC = 1200;      // 20 minutes
export const TIME_BONUS_MULTIPLIER = 5;        // Points per second remaining

// Scoring
export const DEATH_PENALTY = 50;

// Performance
export const AI_UPDATE_SKIP_DISTANCE = 60;     // Units: skip AI beyond this
export const VILLAGER_CHECK_INTERVAL_FRAMES = 10;
export const LOD_SWITCH_DISTANCE = 40;         // Units: switch to low-poly
export const CULL_DISTANCE = 80;               // Units: stop rendering

// Lighting
export const MOON_LIGHT_INTENSITY = 0.3;
export const AMBIENT_LIGHT_INTENSITY = 0.1;
export const TORCH_LIGHT_INTENSITY = 0.8;
export const TORCH_LIGHT_RANGE = 8;

// Fog
export const FOG_DENSITY = 0.025;
export const FOG_COLOR = { r: 0.05, g: 0.08, b: 0.05 };
```

---

## 5. TypeScript Interfaces and Enums (`types.ts`)

Define all shared types here. Import from this file across all modules.

```typescript
// types.ts

export enum GameState {
  LOADING = 'LOADING',
  PLAYING = 'PLAYING',
  LOSS = 'LOSS',
  VICTORY = 'VICTORY',
}

export enum LossReason {
  PLAYER_DEAD = 'PLAYER_DEAD',
  VILLAGERS_DEAD = 'VILLAGERS_DEAD',
  TIME_EXPIRED = 'TIME_EXPIRED',
}

export enum WeaponType {
  GUN = 'GUN',
  AXE = 'AXE',
}

export enum AIState {
  PATROL = 'PATROL',
  ALERT = 'ALERT',
  CHASE = 'CHASE',
  ATTACK = 'ATTACK',
  DEAD = 'DEAD',
}

export interface IEntity {
  mesh: BABYLON.AbstractMesh;
  dispose(): void;
}

export interface IDamageable {
  hp: number;
  maxHp: number;
  takeDamage(amount: number): void;
  isAlive(): boolean;
}

export interface IWeapon {
  weaponType: WeaponType;
  primaryAction(): void;   // Fire gun or swing axe
  secondaryAction(): void; // Throw axe (no-op for gun)
  equip(): void;
  unequip(): void;
}

export interface IWaypoint {
  position: BABYLON.Vector3;
  id: number;
}

export interface ISpawnConfig {
  predatorWaypoints: IWaypoint[][];  // Array of waypoint paths, one per predator
  villagerPositions: BABYLON.Vector3[];
  bossSpawnPosition: BABYLON.Vector3;
  playerStartPosition: BABYLON.Vector3;
}
```

---

## 6. System Implementation Contracts

This section defines the public interface (methods and properties) that each class must expose. Implement these contracts exactly. Other systems depend on them.

### 6.1 `GameManager.ts`

```typescript
class GameManager {
  // Properties
  state: GameState;
  sessionTimer: number;          // Seconds remaining (starts at 1200)
  frameCount: number;            // Increments every render loop tick

  // Methods
  constructor(scene: BABYLON.Scene, player: Player, villagerManager: VillagerManager, enemyManager: EnemyManager): void;
  update(deltaTime: number): void;  // Called every frame from render loop
  transitionTo(newState: GameState, reason?: LossReason): void;
  private checkWinLossConditions(): void;
}
```

The `update()` method must be called from inside `engine.runRenderLoop()`. It decrements `sessionTimer`, increments `frameCount`, and calls `checkWinLossConditions()` every frame. When a transition occurs, it freezes all AI and input, then shows the appropriate HUD screen.

### 6.2 `Player.ts`

```typescript
class Player implements IDamageable {
  // Properties
  camera: BABYLON.UniversalCamera;
  hp: number;
  maxHp: number;
  weaponManager: WeaponManager;
  onHealthChanged: BABYLON.Observable<number>;  // Emits new HP value

  // Methods
  constructor(scene: BABYLON.Scene, canvas: HTMLCanvasElement): void;
  takeDamage(amount: number): void;
  isAlive(): boolean;
  update(deltaTime: number): void;
  dispose(): void;
}
```

The player camera must have `checkCollisions = true`, `applyGravity = true`, and an `ellipsoid` set to approximately `new BABYLON.Vector3(0.5, 1.0, 0.5)`. Pointer Lock is engaged on the first canvas click event.

### 6.3 `Predator.ts`

```typescript
class Predator implements IEntity, IDamageable {
  // Properties
  mesh: BABYLON.AbstractMesh;
  hp: number;
  maxHp: number;
  aiState: AIState;
  waypointPath: IWaypoint[];
  currentWaypointIndex: number;
  onDeath: BABYLON.Observable<Predator>;  // Emits self on death

  // Methods
  constructor(scene: BABYLON.Scene, spawnPosition: BABYLON.Vector3, waypointPath: IWaypoint[]): void;
  update(deltaTime: number, player: Player, villagers: Villager[]): void;
  takeDamage(amount: number): void;
  isAlive(): boolean;
  private patrol(deltaTime: number): void;
  private alert(target: BABYLON.Vector3): void;
  private chase(target: BABYLON.Vector3, deltaTime: number): void;
  private attack(target: Player | Villager): void;
  private die(): void;
  dispose(): void;
}
```

The `update()` method must check `BABYLON.Vector3.Distance(this.mesh.position, player.camera.position)` against `AI_UPDATE_SKIP_DISTANCE` before running any state logic. If the predator is too far, skip the update entirely that frame.

### 6.4 `BossPredator.ts`

```typescript
class BossPredator extends Predator {
  constructor(scene: BABYLON.Scene, spawnPosition: BABYLON.Vector3): void;
  // Overrides: sets HP = BOSS_HP, speed = BOSS_RUN_SPEED, damage = BOSS_ATTACK_DAMAGE
  // Sets mesh.scaling = new BABYLON.Vector3(BOSS_SCALE, BOSS_SCALE, BOSS_SCALE)
}
```

`BossPredator` does not override `update()`. It inherits the full FSM from `Predator`. The only differences are stats and scale.

### 6.5 `Villager.ts`

```typescript
class Villager implements IEntity {
  // Properties
  mesh: BABYLON.AbstractMesh;
  position: BABYLON.Vector3;
  isAlive: boolean;
  onKilled: BABYLON.Observable<Villager>;  // Emits self on death

  // Methods
  constructor(scene: BABYLON.Scene, position: BABYLON.Vector3): void;
  kill(): void;  // Sets isAlive = false, plays death animation, disposes after delay
  dispose(): void;
}
```

Villagers are static. They do not move. They do not have physics bodies. Their position is checked by `VillagerManager` using `BABYLON.Vector3.Distance`.

### 6.6 `VillagerManager.ts`

```typescript
class VillagerManager {
  // Properties
  aliveCount: number;
  totalCount: number;
  onVillagerKilled: BABYLON.Observable<number>;  // Emits new aliveCount

  // Methods
  constructor(scene: BABYLON.Scene, positions: BABYLON.Vector3[]): void;
  get aliveVillagers(): Villager[];
  checkPredatorProximity(predators: Predator[], frameCount: number): void;
  dispose(): void;
}
```

`checkPredatorProximity()` must only execute when `frameCount % VILLAGER_CHECK_INTERVAL_FRAMES === 0`. This throttle is critical for performance.

### 6.7 `WeaponManager.ts`

```typescript
class WeaponManager {
  // Properties
  activeWeapon: WeaponType;
  gun: Gun;
  axe: Axe;
  onWeaponSwitched: BABYLON.Observable<WeaponType>;

  // Methods
  constructor(scene: BABYLON.Scene, camera: BABYLON.UniversalCamera): void;
  switchWeapon(): void;  // Toggles between GUN and AXE
  primaryAction(): void; // Delegates to active weapon
  secondaryAction(): void; // Delegates to active weapon (throw for axe)
  update(deltaTime: number): void;
}
```

### 6.8 `Gun.ts`

```typescript
class Gun implements IWeapon {
  // Properties
  weaponType: WeaponType.GUN;
  ammo: number;
  maxAmmo: number;
  replenishTimer: number;  // Counts down from GUN_REPLENISH_INTERVAL_SEC
  onAmmoChanged: BABYLON.Observable<{ammo: number, maxAmmo: number}>;
  onReplenishTimerChanged: BABYLON.Observable<number>;

  // Methods
  constructor(scene: BABYLON.Scene, camera: BABYLON.UniversalCamera): void;
  primaryAction(): void;  // Fires a raycast shot
  secondaryAction(): void; // No-op for gun
  equip(): void;
  unequip(): void;
  update(deltaTime: number): void;  // Decrements replenishTimer
  private fire(): void;  // Performs scene.pickWithRay, applies damage
  private replenishAmmo(): void;
}
```

The `fire()` method must use `scene.pickWithRay(camera.getForwardRay(), (mesh) => mesh.metadata?.isEnemy === true)`. Tag all enemy meshes with `mesh.metadata = { isEnemy: true }` on spawn.

### 6.9 `Axe.ts`

```typescript
class Axe implements IWeapon {
  // Properties
  weaponType: WeaponType.AXE;
  isThrown: boolean;  // True while axe is in flight
  thrownMesh: BABYLON.Mesh | null;

  // Methods
  constructor(scene: BABYLON.Scene, camera: BABYLON.UniversalCamera): void;
  primaryAction(): void;   // Melee swing
  secondaryAction(): void; // Throw axe
  equip(): void;
  unequip(): void;
  update(deltaTime: number): void;
  private meleeSwing(): void;   // Raycast forward, short range
  private throwAxe(): void;     // Instantiate physics mesh, apply impulse
  private retrieveAxe(): void;  // Called when thrown axe lands
}
```

When throwing the axe, use `new BABYLON.PhysicsAggregate(axeMesh, BABYLON.PhysicsShapeType.SPHERE, { mass: 1 }, scene)`. Apply the impulse with `aggregate.body.applyImpulse(direction.scale(AXE_THROW_FORCE), axeMesh.getAbsolutePosition())`.

### 6.10 `HUD.ts`

```typescript
class HUD {
  // Methods
  constructor(scene: BABYLON.Scene): void;
  updateHealth(hp: number, maxHp: number): void;
  updateAmmo(ammo: number, maxAmmo: number): void;
  updateReplenishTimer(secondsRemaining: number): void;
  updateVillagerCount(alive: number, total: number): void;
  updateSessionTimer(secondsRemaining: number): void;
  updateScore(score: number): void;
  showNotification(message: string, durationMs?: number): void;
  showWeaponIndicator(weapon: WeaponType): void;
  showGameOver(reason: LossReason): void;
  showVictory(finalScore: number): void;
  dispose(): void;
}
```

All HUD elements are created using `BABYLON.GUI.AdvancedDynamicTexture.CreateFullscreenUI("HUD")`. Use `TextBlock` for text, `Rectangle` for bars, and `Ellipse` for the crosshair. Do not use HTML elements or CSS.

---

## 7. Level Design Specification

### Zone Layout

The level is a linear corridor divided into three zones. The player moves from Zone 1 (start) to Zone 3 (boss arena). All zones are connected by a single navigable path.

| Zone | Name | Length (approx.) | Predators | Villager Clusters | Key Feature |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Jungle Entrance | 150 units | 3 | 4 clusters × ~4 villagers | Dense canopy, narrow path |
| 2 | Ruined Outpost | 200 units | 4 | 4 clusters × ~5 villagers | Collapsed stone structures |
| 3 | Temple Arena | 100 units | 3 + Boss (on trigger) | 3 clusters × ~5 villagers | Open courtyard, final battle |

Total: 10 regular predators + 1 boss. Total villagers: approximately 50 (adjust cluster sizes to reach exactly 50).

### Invisible Walls

Use invisible `BABYLON.MeshBuilder.CreateBox` meshes with `mesh.isVisible = false` and `mesh.checkCollisions = true` to form the corridor walls. This prevents the player from leaving the path without requiring complex geometry.

### Waypoint Graph

Define a `WaypointGraph` as a simple ordered array of `IWaypoint` objects. Each predator is assigned a sub-path of waypoints within its zone. Predators do not share waypoints across zones in the MVP.

---

## 8. Atmosphere and Rendering Configuration

> **AMENDMENT (2026-07-04, per project owner):** The game uses a **daylight**
> setting, not the stormy night described below. The night values made the
> scene unplayably dark. Current values live in `constants.ts`
> (`SUN_LIGHT_INTENSITY = 1.1`, `AMBIENT_LIGHT_INTENSITY = 0.5`,
> `FOG_DENSITY = 0.004`, light-haze fog color). The moonlight config below is
> retained only as reference for a possible post-MVP night mode. Do not revert
> to night values.

> **AMENDMENT (2026-07-04, per project owner) — Controls & HUD:** Movement is
> bound to BOTH WASD and the arrow keys. Right mouse button switches weapons
> (gun ↔ axe); the axe throw is on the **F** key, NOT right-click. Q also
> switches; the scroll wheel must stay UNBOUND (multi-fire per gesture felt
> broken). Space jumps, left click fires/swings, Shift sprints, and **C
> toggles crouch** (half speed, predator detection radius ×0.45, CROUCHED
> badge on HUD). The HUD additionally shows an always-on controls panel
> (mid-left) and a circular full-level minimap (top-right: yellow = villagers,
> red = predators, white = player). Do not remove these or rebind right-click
> back to axe throw.

Apply this configuration in `Level.ts` during scene initialization.

### Lighting

```typescript
// Moonlight (primary shadow caster)
const moonLight = new BABYLON.DirectionalLight("moon", new BABYLON.Vector3(-0.5, -1, -0.3), scene);
moonLight.intensity = MOON_LIGHT_INTENSITY; // 0.3
moonLight.diffuse = new BABYLON.Color3(0.6, 0.7, 1.0); // Cool blue-white

// Ambient fill (very low)
const ambientLight = new BABYLON.HemisphericLight("ambient", new BABYLON.Vector3(0, 1, 0), scene);
ambientLight.intensity = AMBIENT_LIGHT_INTENSITY; // 0.1
ambientLight.diffuse = new BABYLON.Color3(0.2, 0.3, 0.2);
ambientLight.groundColor = new BABYLON.Color3(0.05, 0.1, 0.05);

// Shadow generator (moonlight only)
const shadowGenerator = new BABYLON.ShadowGenerator(1024, moonLight);
shadowGenerator.usePercentageCloserFiltering = true; // Soft shadows
```

### Fog

```typescript
scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
scene.fogColor = new BABYLON.Color3(FOG_COLOR.r, FOG_COLOR.g, FOG_COLOR.b);
scene.fogDensity = FOG_DENSITY; // 0.025
```

### Rain Particle System

```typescript
const rain = new BABYLON.ParticleSystem("rain", 2000, scene);
rain.particleTexture = new BABYLON.Texture("assets/textures/raindrop.png", scene);
rain.emitter = new BABYLON.Vector3(0, 20, 0); // Follows player in update loop
rain.minEmitBox = new BABYLON.Vector3(-30, 0, -30);
rain.maxEmitBox = new BABYLON.Vector3(30, 0, 30);
rain.color1 = new BABYLON.Color4(0.6, 0.7, 0.9, 0.4);
rain.color2 = new BABYLON.Color4(0.6, 0.7, 0.9, 0.2);
rain.minSize = 0.05;
rain.maxSize = 0.1;
rain.minLifeTime = 0.5;
rain.maxLifeTime = 1.0;
rain.emitRate = 1500;
rain.gravity = new BABYLON.Vector3(0, -20, 0);
rain.direction1 = new BABYLON.Vector3(-0.5, -1, -0.5);
rain.direction2 = new BABYLON.Vector3(0.5, -1, 0.5);
rain.start();

// In the render loop, update emitter to follow player:
// rain.emitter = new BABYLON.Vector3(player.camera.position.x, 20, player.camera.position.z);
```

### Torch Flicker (at ruins)

```typescript
// For each torch position in Zone 2 and Zone 3:
const torch = new BABYLON.PointLight("torch_N", torchPosition, scene);
torch.diffuse = new BABYLON.Color3(1.0, 0.6, 0.2);
torch.intensity = TORCH_LIGHT_INTENSITY; // 0.8
torch.range = TORCH_LIGHT_RANGE; // 8

// Flicker in render loop using scene.getEngine().getDeltaTime():
// torch.intensity = TORCH_LIGHT_INTENSITY + Math.sin(Date.now() * 0.01) * 0.15;
```

---

## 9. Enemy AI Implementation Details

### FSM Update Pattern

Each `Predator.update()` call must follow this exact pattern:

```typescript
update(deltaTime: number, player: Player, villagers: Villager[]): void {
  if (!this.isAlive()) return;

  // Performance gate: skip AI for distant predators
  const distToPlayer = BABYLON.Vector3.Distance(this.mesh.position, player.camera.position);
  if (distToPlayer > AI_UPDATE_SKIP_DISTANCE) return;

  switch (this.aiState) {
    case AIState.PATROL:
      this.patrol(deltaTime);
      this.checkForTargets(player, villagers);
      break;
    case AIState.ALERT:
      this.alert(this.currentTarget!.position);
      break;
    case AIState.CHASE:
      this.chase(this.currentTarget!.position, deltaTime);
      break;
    case AIState.ATTACK:
      this.attack(this.currentTarget!);
      break;
    case AIState.DEAD:
      break;
  }
}
```

### Detection Logic

Detection uses two sequential checks. First, a distance check using `BABYLON.Vector3.Distance`. If the target is within `PREDATOR_DETECTION_RADIUS`, proceed to a line-of-sight check using `scene.pickWithRay` from the predator's head position toward the target. If the ray is not blocked by terrain or ruins geometry (check `hit.pickedMesh?.metadata?.isObstacle`), transition to `CHASE`.

Tag all terrain and ruins meshes with `mesh.metadata = { isObstacle: true }` during level construction.

### Movement

Use `BABYLON.Vector3.Lerp` for smooth directional movement toward a target. Apply movement via direct position updates (`mesh.moveWithCollisions(direction.scale(speed * deltaTime))`) rather than physics forces, to maintain predictable AI behavior.

### Boss Spawn Trigger

In `SpawnManager.ts`, subscribe to the `onDeath` observable of each regular predator. Maintain a `defeatedCount` counter. When `defeatedCount === PREDATOR_COUNT`, call `spawnBoss()`. Show the HUD notification: `"The Hunt Leader has arrived."` via `hud.showNotification()`.

---

## 10. Weapon Implementation Details

### Gun — Raycast Firing

```typescript
private fire(): void {
  if (this.ammo <= 0) {
    this.onAmmoChanged.notifyObservers({ ammo: 0, maxAmmo: this.maxAmmo });
    return;
  }

  const ray = this.camera.getForwardRay(500); // 500 unit range
  const hit = this.scene.pickWithRay(ray, (mesh) => mesh.metadata?.isEnemy === true);

  if (hit.hit && hit.pickedMesh) {
    const predator = hit.pickedMesh.metadata?.entityRef as Predator | BossPredator;
    predator?.takeDamage(GUN_DAMAGE);
  }

  this.ammo--;
  this.onAmmoChanged.notifyObservers({ ammo: this.ammo, maxAmmo: this.maxAmmo });
}
```

Tag all predator meshes with `mesh.metadata = { isEnemy: true, entityRef: this }` in the `Predator` constructor.

### Axe — Melee Swing

```typescript
private meleeSwing(): void {
  const ray = this.camera.getForwardRay(AXE_MELEE_RANGE);
  const hit = this.scene.pickWithRay(ray, (mesh) => mesh.metadata?.isEnemy === true);
  if (hit.hit && hit.pickedMesh) {
    const predator = hit.pickedMesh.metadata?.entityRef as Predator | BossPredator;
    predator?.takeDamage(AXE_MELEE_DAMAGE);
  }
}
```

### Axe — Physics Throw

```typescript
private throwAxe(): void {
  if (this.isThrown) return; // Can't throw if already in flight

  this.isThrown = true;
  const axeMesh = this.scene.getMeshByName("axe_model")!.clone("thrown_axe", null)!;
  axeMesh.position = this.camera.position.clone();
  axeMesh.isVisible = true;
  axeMesh.metadata = { isAxe: true };

  const aggregate = new BABYLON.PhysicsAggregate(
    axeMesh,
    BABYLON.PhysicsShapeType.SPHERE,
    { mass: 1, restitution: 0.2 },
    this.scene
  );

  const direction = this.camera.getForwardRay().direction;
  aggregate.body.applyImpulse(
    direction.scale(AXE_THROW_FORCE),
    axeMesh.getAbsolutePosition()
  );

  // Register intersection trigger with all enemy meshes
  axeMesh.actionManager = new BABYLON.ActionManager(this.scene);
  // ... add OnIntersectionEnterTrigger for each enemy mesh
}
```

---

## 11. HUD Layout Specification

Build the HUD using `@babylonjs/gui`. All positions are in percentage-based coordinates relative to the screen.

| Element | Type | Position | Size | Color | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Health Bar Background | Rectangle | Left: 2%, Bottom: 5% | 200px × 20px | `#333333` | Fixed |
| Health Bar Fill | Rectangle (child) | Aligned left | Dynamic width | `#22cc44` | Width = `(hp/maxHp) * 200px` |
| Health Text | TextBlock | Left: 2%, Bottom: 8% | Auto | `#ffffff` | e.g., "HP: 75" |
| Ammo Counter | TextBlock | Right: 2%, Bottom: 8% | Auto | `#ffffff` | e.g., "18 / 30" |
| Weapon Indicator | TextBlock | Right: 2%, Bottom: 12% | Auto | `#ffdd00` | "GUN" or "AXE" |
| Replenish Timer | TextBlock | Right: 2%, Bottom: 5% | Auto | `#aaaaaa` | "Reload in 3:42" |
| Villager Counter | TextBlock | Right: 2%, Top: 5% | Auto | `#ff4444` | "Villagers: 38/50" |
| Session Timer | TextBlock | Center, Top: 3% | Auto | `#ffffff` | "19:42", red < 5 min |
| Score | TextBlock | Left: 2%, Top: 3% | Auto | `#ffffff` | "Score: 1200" |
| Crosshair | Ellipse | Center | 8px × 8px | `#ffffff` | `thickness = 2` |
| Notification | TextBlock | Left: 2%, Top: 15% | Auto | `#ffdd00` | Fade out after 3s |

---

## 12. Game Over and Victory Screens

When `GameManager.transitionTo(GameState.LOSS, reason)` is called, display a full-screen overlay using `@babylonjs/gui`:

**Loss Screen:**
- Background: Semi-transparent dark red rectangle covering the full screen.
- Title: "MISSION FAILED" in large white text.
- Reason: Display the specific loss reason (e.g., "All villagers have been killed.", "You have been eliminated.", "Time has run out.").
- Score: "Final Score: XXXX"
- Instruction: "Press R to Restart"

**Victory Screen:**
- Background: Semi-transparent dark green rectangle.
- Title: "MISSION COMPLETE" in large white text.
- Stats: Villagers saved (X/50), Predators eliminated (11/11), Time remaining, Final score.
- Instruction: "Press R to Restart"

Bind the R key in `InputManager` to trigger a full page reload (`window.location.reload()`) when in LOSS or VICTORY state.

---

## 13. Performance Rules

These rules are mandatory and must be enforced throughout development.

**Rule 1 — AI Distance Gate:** Every `Predator.update()` must check distance to player. If `distToPlayer > AI_UPDATE_SKIP_DISTANCE (60 units)`, return immediately without executing any state logic.

**Rule 2 — Villager Check Throttle:** `VillagerManager.checkPredatorProximity()` must only run when `frameCount % VILLAGER_CHECK_INTERVAL_FRAMES === 0`. Never run it every frame.

**Rule 3 — HUD Update Throttle:** HUD text updates (session timer, replenish timer) must use `setInterval` at 1-second intervals, not the render loop. Only health and ammo updates (which are event-driven via Observables) should update immediately.

**Rule 4 — Shadow Casters:** Only add meshes to the `ShadowGenerator` that are large enough to cast meaningful shadows (ruins, predators, player). Do not add foliage, villagers, or small props.

**Rule 5 — Fog as Culling:** The fog density is set to naturally hide objects beyond ~40 meters. Do not render objects beyond `CULL_DISTANCE (80 units)` by setting `mesh.isVisible = false` for distant objects in the render loop.

**Rule 6 — No `new` in Render Loop:** Never instantiate objects (`new BABYLON.Vector3`, `new Array`, etc.) inside the render loop. Pre-allocate and reuse. Use `BABYLON.Vector3.Zero()` and mutate with `.copyFromFloats()` instead.

**Rule 7 — Dispose Properly:** When a predator or villager dies, call `mesh.dispose()` after the death animation completes (use `setTimeout` with the animation duration). Do not leave dead meshes in the scene.

---

## 14. Asset Strategy for MVP Development

> **AMENDMENT (2026-07-05, per project owner) — Gameplay changes:**
> GUN_MAX_AMMO is **100** (not 30). **Headshots**: hits above the capsule
> "neck line" instantly kill regular predators; the boss takes 3× gun damage
> instead (never one-shot). **Villagers flee** predators within 12 units
> (the "static villagers" rule below is superseded). The corridor half-width
> is **28**. Interior trees/rocks/ruin props are solid to the PLAYER only via
> DECOR_COLLISION_GROUP — AI movers use collisionMask 1 and pass through
> decoration so they cannot get stuck. Do not revert these.

> **AMENDMENT (2026-07-05):** Step 13 is DONE with CC0 assets (see
> CREDITS.md): KayKit Adventurers = villagers, KayKit Skeletons = predators
> (boss = red-tinted scaled Warrior), KayKit Dungeon props = ruins décor,
> Kenney Nature Kit = vegetation, Poly Haven = terrain/stone PBR textures.
> Loading goes through `utils/AssetLoader.ts` (fail-soft: missing assets fall
> back to the placeholder primitives below). Character animation mapping
> lives in `utils/CharacterModel.ts`. The invisible capsules remain the
> hitboxes/colliders — never raycast against model meshes.

**Start with placeholder primitives.** Do not block game logic development on asset availability. Use the following substitutions:

| Character | Placeholder Mesh | Final Asset |
| :--- | :--- | :--- |
| Soldier (FPS arms) | None visible in MVP | `soldier.glb` (Mixamo) |
| Regular Predator | Green `BABYLON.MeshBuilder.CreateCapsule` (height 2, radius 0.5) | `predator.glb` |
| Boss Predator | Red capsule (scale 1.4×) | `predator_boss.glb` |
| Villager | Yellow capsule (height 1.8) | `villager.glb` |
| Axe (throwable) | `BABYLON.MeshBuilder.CreateBox` (0.1 × 0.5 × 0.05) | `axe.glb` |
| Ruins | Gray `BABYLON.MeshBuilder.CreateBox` (various sizes) | `ruins/*.glb` |
| Terrain | `BABYLON.MeshBuilder.CreateGround` (500 × 500, 50 subdivisions) | Heightmap terrain |

When GLTF assets are available, replace placeholders by updating `AssetLoader.ts` and the constructor of each entity class. The rest of the game logic should not need to change.

---

## 15. Incremental Build Sequence

Build the game in this exact order. Each step must be fully functional and tested before proceeding to the next. Do not skip steps.

| Step | What to Build | File(s) to Create/Modify | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| 1 | Vite + Babylon.js + TypeScript scaffold | `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `main.ts`, `Game.ts` | `npm run dev` opens a browser with a Babylon.js scene rendering a gray ground plane. |
| 2 | FPS player controller | `Player.ts`, `InputManager.ts`, `constants.ts`, `types.ts` | Player can walk with WASD, look with mouse (Pointer Lock), sprint with Shift, and jump with Space. Camera collides with ground. |
| 3 | Stormy night atmosphere | `Level.ts` (lighting + fog + rain) | Scene is dark with blue-white moonlight, dense green fog, and falling rain particles. |
| 4 | Level geometry | `Level.ts` (terrain + ruins), `WaypointGraph.ts` | Navigable terrain with placeholder box ruins across three zones. Invisible walls prevent straying off path. |
| 5 | Gun weapon | `Gun.ts`, `WeaponManager.ts`, `HUD.ts` (ammo + timer) | Left-click fires a raycast. Ammo decrements. HUD shows ammo count and 5-minute replenish timer. |
| 6 | Axe weapon | `Axe.ts`, `WeaponManager.ts` update | Q switches between gun and axe. Left-click swings axe (melee). Right-click throws axe with physics. HUD shows active weapon. |
| 7 | Single predator AI | `Predator.ts`, `SpawnManager.ts` | One green capsule patrols waypoints. Detects player, transitions to Chase, reaches player, deals damage. Dies when shot. |
| 8 | Full predator complement | `SpawnManager.ts` update, `Predator.ts` | 10 predators spawned across 3 zones. Each patrols its zone. All AI runs without frame drops. |
| 9 | Villager system | `Villager.ts`, `VillagerManager.ts`, `HUD.ts` update | 50 yellow capsules spawned. Predators kill nearby villagers. HUD counter decrements. Loss triggers when count hits 0. |
| 10 | Boss predator | `BossPredator.ts`, `SpawnManager.ts` update | Boss spawns after 10th predator death. HUD notification appears. Boss has 500 HP and is visually distinct (red, larger). |
| 11 | Complete game loop | `GameManager.ts`, `ScoreManager.ts`, `HUD.ts` update | All win/loss conditions trigger correctly. 20-minute timer counts down. Game Over and Victory screens display. R key restarts. |
| 12 | Score system | `ScoreManager.ts`, `HUD.ts` update | Score increments on kills. Survivor bonus and time bonus calculated on victory. Final score shown on end screens. |
| 13 | GLTF asset integration | `AssetLoader.ts`, all entity constructors | Replace placeholder meshes with GLTF models. Animations play correctly (idle, walk, attack, death). |
| 14 | Performance optimization | All systems | Stable 60 FPS on macOS Chrome with all 11 enemies and 50 villagers active. |

---

## 16. Coding Conventions

**Naming:** Use `PascalCase` for classes and interfaces, `camelCase` for variables and methods, `SCREAMING_SNAKE_CASE` for constants, and `kebab-case` for file names of assets.

**Observables:** Use `BABYLON.Observable<T>` for all event communication between systems. Never use direct method calls between unrelated classes (e.g., `GameManager` should not call `HUD.update()` directly; instead, `HUD` subscribes to `GameManager.onStateChanged`).

**No Global State:** Do not use global variables or `window.*` for game state. All state lives in class instances passed by reference.

**Error Handling:** All `async` asset loading calls must be wrapped in `try/catch`. If an asset fails to load, log the error and fall back to the placeholder primitive mesh.

**Comments:** Add a JSDoc comment block to every class and every public method. Explain the *why*, not the *what*.

---

## 17. Key Babylon.js API Quick Reference

| Need | API | Example |
| :--- | :--- | :--- |
| FPS Camera | `UniversalCamera` | `new BABYLON.UniversalCamera("cam", pos, scene)` |
| Pointer Lock | Browser API | `canvas.requestPointerLock()` on click |
| Forward Raycast | `camera.getForwardRay()` | `scene.pickWithRay(camera.getForwardRay(500), predicate)` |
| Physics Body | `PhysicsAggregate` | `new BABYLON.PhysicsAggregate(mesh, BABYLON.PhysicsShapeType.CAPSULE, { mass: 0 }, scene)` |
| Load GLTF | `SceneLoader.ImportMeshAsync` | `await BABYLON.SceneLoader.ImportMeshAsync("", "assets/models/", "predator.glb", scene)` |
| Particle System | `ParticleSystem` | `new BABYLON.ParticleSystem("rain", 2000, scene)` |
| Fog | `scene.fogMode` | `scene.fogMode = BABYLON.Scene.FOGMODE_EXP2` |
| Shadows | `ShadowGenerator` | `new BABYLON.ShadowGenerator(1024, dirLight)` |
| GUI Overlay | `AdvancedDynamicTexture` | `BABYLON.GUI.AdvancedDynamicTexture.CreateFullscreenUI("HUD")` |
| Text UI | `TextBlock` | `new BABYLON.GUI.TextBlock("label", "text")` |
| Health Bar | `Rectangle` | Two nested `Rectangle` controls |
| Distance | `Vector3.Distance` | `BABYLON.Vector3.Distance(a, b)` |
| Observable | `Observable<T>` | `new BABYLON.Observable<number>()` |
| Animation | `AnimationGroup` | `animGroup.start(true)` (loop), `.stop()` |
| Mesh Collision | `mesh.checkCollisions` | `mesh.checkCollisions = true` |
| Mesh Metadata | `mesh.metadata` | `mesh.metadata = { isEnemy: true, entityRef: this }` |

---

## 18. What NOT to Do

These are common mistakes to avoid:

**Do not** use `Three.js`, `React`, or any framework other than Babylon.js and TypeScript.

**Do not** put game logic in `index.html` or inline `<script>` tags.

**Do not** use `document.getElementById` or DOM manipulation for in-game UI. Use `@babylonjs/gui` exclusively.

**Do not** create physics bodies for villagers. They are static visual objects only.

**Do not** implement predator cloaking, shoulder cannons, or coordinated flanking. These are post-MVP features.

**Do not** add audio in the MVP. Leave the `audio/` folder empty and add a comment in `Level.ts` marking where audio initialization will go.

**Do not** implement mobile touch controls. This game targets desktop browsers only.

**Do not** call `new BABYLON.Vector3()` inside the render loop. Pre-allocate vectors and reuse them.

**Do not** add server-side code, databases, or leaderboards. All state is session-local in the MVP.

---

## 19. Testing Checklist

Before marking any step in the build sequence as complete, verify these conditions:

**Step 2 (Player Controller):** Player cannot walk through the ground. Sprint speed is visibly faster. Pointer Lock engages on click and releases on Escape.

**Step 5 (Gun):** Ammo counter decrements on each shot. Ammo cannot go below 0. Replenish timer resets and ammo refills after exactly 5 minutes.

**Step 7 (Single Predator):** Predator patrols without getting stuck. Transitions to Chase when player is within 20 units with line of sight. Deals damage to player on contact. Disappears on death.

**Step 9 (Villagers):** Predators kill villagers when in Attack state and within range. Loss screen appears when count reaches 0. Villager counter on HUD is always accurate.

**Step 11 (Game Loop):** All three loss conditions trigger correctly and independently. Victory triggers only after all 11 enemies are dead. R key restarts the game cleanly (no memory leaks from previous session).

**Step 14 (Performance):** Open Chrome DevTools Performance tab. Record 30 seconds of active gameplay. Confirm average frame time is below 16.67ms. Confirm no garbage collection pauses longer than 5ms.
