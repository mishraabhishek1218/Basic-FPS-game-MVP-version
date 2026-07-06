# Solution Architecture Document
## Jungle FPS: Operation Predator Hunt

**Version:** 1.0 (MVP)
**Date:** July 2026
**Author:** Manus AI
**Status:** Draft for Review

---

## 1. Introduction and Purpose

This document defines the technical solution architecture for *Jungle FPS: Operation Predator Hunt*, a browser-based 3D First-Person Shooter. It is intended to serve as the primary technical reference for development using Claude Code ("vibe coding"), providing a structured blueprint that an AI coding assistant can follow to generate modular, maintainable, and performant code.

The architecture is designed around three core principles. First, **modularity**: each game system (player, AI, weapons, NPCs, game state) is encapsulated in its own class or module, allowing Claude Code to generate and iterate on individual systems without breaking others. Second, **engine-native patterns**: the architecture leverages Babylon.js built-in capabilities wherever possible, avoiding unnecessary custom implementations of features the engine already provides. Third, **performance-first design**: with 50 NPC villagers, 11 enemy AI agents, a physics simulation, and a particle-heavy environment running simultaneously in a browser, every architectural decision must account for frame budget.

---

## 2. Technology Stack

### 2.1 Engine Selection Rationale

Babylon.js is selected as the primary engine over Three.js for this project. While Three.js has a significantly larger community and download volume, it is fundamentally a rendering library that requires the developer to assemble additional libraries for physics, audio, collision, and game loop management [1]. Babylon.js, by contrast, is a complete game engine that ships all of these capabilities natively, which is critical for a "vibe coding" workflow where the goal is to generate a functional game with minimal boilerplate assembly.

> **Key Decision:** Babylon.js's built-in Havok physics integration, native Pointer Lock FPS camera support, and particle system make it the correct choice for this specific use case. The larger bundle size (~1.4MB vs Three.js's ~168KB) is an acceptable trade-off for a desktop-targeted game where initial load time is less critical than runtime performance [1].

### 2.2 Full Stack Specification

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **3D Engine** | Babylon.js | 9.x | Scene graph, rendering, physics, camera, audio |
| **Physics** | Havok (via Babylon.js) | Built-in | Rigid body dynamics, collision detection |
| **Language** | TypeScript | 5.x | Type safety, better AI code generation |
| **Build Tool** | Vite | 5.x | Fast HMR, optimized production bundles |
| **Asset Format** | GLTF 2.0 / GLB | — | 3D models, skeletal animations |
| **Shader Language** | GLSL / WGSL | — | Custom PBR material effects |
| **Package Manager** | npm / pnpm | — | Dependency management |
| **Runtime** | Browser (WebGL 2.0) | — | Execution environment |

---

## 3. Project Structure

The following directory structure is recommended for the project. This structure is designed to be intuitive for Claude Code to navigate and extend.

```
jungle-fps/
├── public/
│   └── assets/
│       ├── models/          # GLTF/GLB files for all characters and props
│       │   ├── soldier.glb
│       │   ├── predator.glb
│       │   ├── predator_boss.glb
│       │   ├── villager.glb
│       │   ├── axe.glb
│       │   └── ruins/       # Static environment meshes
│       ├── textures/        # PBR texture maps (albedo, normal, roughness)
│       │   ├── jungle_terrain/
│       │   ├── ruins_stone/
│       │   └── predator_skin/
│       └── audio/           # (Post-MVP) Ambient sounds, weapon SFX
├── src/
│   ├── main.ts              # Entry point: Vite bootstraps, creates Game instance
│   ├── Game.ts              # Root class: Engine, Scene, Canvas setup
│   ├── systems/
│   │   ├── GameManager.ts   # State machine: LOADING, PLAYING, GAMEOVER, VICTORY
│   │   ├── InputManager.ts  # Keyboard/mouse input abstraction
│   │   ├── HUD.ts           # Babylon.js GUI overlay (health, timers, counters)
│   │   └── ScoreManager.ts  # Score tracking and calculation
│   ├── entities/
│   │   ├── Player.ts        # Player controller, camera, health, weapon state
│   │   ├── Predator.ts      # Enemy class with FSM (Patrol/Alert/Chase/Attack/Dead)
│   │   ├── BossPredator.ts  # Extends Predator with enhanced stats
│   │   └── Villager.ts      # NPC class: position, health, death handler
│   ├── weapons/
│   │   ├── WeaponManager.ts # Handles weapon switching, equip/unequip logic
│   │   ├── Gun.ts           # Raycast shooting, ammo tracking, replenish timer
│   │   └── Axe.ts           # Melee swing, throw physics, retrieval logic
│   ├── world/
│   │   ├── Level.ts         # Level loader: terrain, ruins, lighting, fog, rain
│   │   ├── NavMesh.ts       # Waypoint graph for enemy pathfinding
│   │   └── SpawnManager.ts  # Manages initial placement of enemies and villagers
│   └── utils/
│       ├── MathUtils.ts     # Vector helpers, angle calculations
│       └── AssetLoader.ts   # Centralized GLTF/GLB asset loading with progress
├── index.html               # Single HTML file with <canvas> element
├── tsconfig.json
├── vite.config.ts
└── package.json
```

---

## 4. Core Systems Architecture

### 4.1 Game State Machine (`GameManager.ts`)

The `GameManager` is the central orchestrator of the game. It maintains the current game state and drives transitions between states. All other systems register callbacks with the `GameManager` to respond to state changes.

```
┌─────────────────────────────────────────────────────────────────┐
│                        GAME STATE MACHINE                       │
│                                                                 │
│   ┌──────────┐    Assets     ┌─────────┐    All enemies dead   │
│   │ LOADING  │──────────────▶│ PLAYING │──────────────────────▶│
│   └──────────┘    loaded     └─────────┘                       │
│                                  │  │                           │
│                         Player   │  │  All villagers dead      │
│                         HP = 0   │  │  OR Timer = 0            │
│                                  ▼  ▼                           │
│                             ┌──────────┐                        │
│                             │   LOSS   │                        │
│                             └──────────┘                        │
│                                                                 │
│                             ┌──────────┐                        │
│                             │ VICTORY  │                        │
│                             └──────────┘                        │
└─────────────────────────────────────────────────────────────────┘
```

The `GameManager` evaluates win/loss conditions on every frame tick within the Babylon.js render loop:

```typescript
// Pseudocode for GameManager frame update
engine.runRenderLoop(() => {
    scene.render();
    if (gameState !== GameState.PLAYING) return;

    sessionTimer -= engine.getDeltaTime() / 1000;

    if (player.hp <= 0) return transitionTo(GameState.LOSS, 'player_dead');
    if (villagerManager.aliveCount <= 0) return transitionTo(GameState.LOSS, 'villagers_dead');
    if (sessionTimer <= 0) return transitionTo(GameState.LOSS, 'time_expired');
    if (enemyManager.allDefeated()) return transitionTo(GameState.VICTORY);
});
```

### 4.2 Render Loop and Frame Budget

The game targets 60 FPS on a modern macOS desktop browser. The render loop budget per frame at 60 FPS is approximately 16.67 milliseconds. The following table outlines the estimated per-frame cost of each system:

| System | Update Frequency | Estimated Cost |
| :--- | :--- | :--- |
| Scene Rendering (Babylon.js) | Every frame | ~8ms |
| Physics Simulation (Havok) | Every frame | ~2ms |
| Player Input & Camera | Every frame | ~0.5ms |
| Enemy AI (11 agents) | Every frame | ~2ms |
| Villager Proximity Check | Every 10 frames | ~0.5ms |
| HUD Update | Every 30 frames | ~0.2ms |
| Particle Systems (rain) | Every frame | ~1ms |
| **Total Estimated** | — | **~14.2ms** |

To stay within budget, the following optimizations are applied by design: enemy AI updates are skipped for predators beyond a certain distance from the player; villager proximity checks run every ten frames rather than every frame; and the rain particle system uses GPU-accelerated instancing.

---

### 4.3 Player Controller (`Player.ts` + `InputManager.ts`)

The player controller uses Babylon.js's `UniversalCamera` configured for FPS movement. The Pointer Lock API is engaged on the first user click, capturing mouse movement for camera rotation without the cursor escaping the canvas [2].

**Camera Configuration:**
```typescript
const camera = new BABYLON.UniversalCamera("playerCamera", startPosition, scene);
camera.setTarget(BABYLON.Vector3.Zero());
camera.attachControl(canvas, true);
camera.keysUp = [87];    // W
camera.keysDown = [83];  // S
camera.keysLeft = [65];  // A
camera.keysRight = [68]; // D
camera.speed = 0.5;
camera.angularSensibility = 800;

// Enable pointer lock
canvas.addEventListener("click", () => canvas.requestPointerLock());
```

**Physics Collision:** The camera is assigned an ellipsoid collider to prevent the player from walking through geometry. Babylon.js handles this natively via `camera.checkCollisions = true` and `camera.applyGravity = true`, which interfaces with the Havok physics engine for terrain and obstacle collision [3].

---

### 4.4 Weapon System

The `WeaponManager` maintains the active weapon state and delegates all weapon-specific logic to the `Gun` and `Axe` classes. Weapon switching is handled by listening to the Q key or mouse scroll events from the `InputManager`.

**Gun — Raycast Shooting:**
The gun fires using Babylon.js's scene picking system, which casts a ray from the camera's position along its forward vector. This is more performant than physics-based projectiles for a standard firearm.

```
Player Camera
     │
     │ Forward Ray (scene.pick)
     ▼
┌────────────────────────────────────────────────┐
│  Did ray hit an enemy mesh?                    │
│  YES → Apply damage to Predator.takeDamage()   │
│  NO  → No effect                               │
└────────────────────────────────────────────────┘
```

**Axe — Physics Throw:**
The thrown axe is a different interaction model. When thrown, a GLB axe mesh is instantiated at the player's hand position and given a `PhysicsAggregate` (Havok rigid body) with a forward impulse applied. The axe rotates realistically in flight. An `ActionManager` on the axe mesh detects intersection with enemy meshes and triggers damage.

```
Throw Event
     │
     ├─ Instantiate axe mesh at camera position
     ├─ Attach PhysicsAggregate (sphere impostor)
     ├─ Apply impulse: camera.getForwardRay().direction × throwForce
     └─ Register OnIntersectionEnterTrigger with all enemy meshes
              │
              └─ On hit → Predator.takeDamage(axeDamage)
                          axe.dispose() or land at hit point
```

**Ammo Replenishment Timer:**
The `Gun` class maintains an internal `replenishTimer` that counts down from 300 seconds (5 minutes). When it reaches zero, ammo is restored to maximum and the timer resets. The HUD is notified via an event emitter.

---

### 4.5 Enemy AI System (`Predator.ts`)

Each predator is an independent entity with its own FSM. The FSM is updated within the main render loop. Given the linear corridor design, pathfinding is implemented as a simple waypoint graph rather than a full NavMesh, which is significantly cheaper to compute in a browser environment.

**Predator FSM Diagram:**

```
                  ┌─────────────────────────────────────────────────┐
                  │                  PREDATOR FSM                   │
                  └─────────────────────────────────────────────────┘

    Spawn
      │
      ▼
 ┌─────────┐   Target in detection radius   ┌─────────┐
 │ PATROL  │──────────────────────────────▶│  ALERT  │
 │         │◀──────────────────────────────│         │
 └─────────┘   Target leaves radius        └─────────┘
                                                 │
                                                 │ Line of sight confirmed
                                                 ▼
                                           ┌─────────┐
                                           │  CHASE  │
                                           │         │
                                           └─────────┘
                                                 │
                                                 │ Within attack range
                                                 ▼
                                           ┌─────────┐
                                           │ ATTACK  │
                                           │         │
                                           └─────────┘
                                                 │
                                                 │ HP <= 0
                                                 ▼
                                           ┌─────────┐
                                           │  DEAD   │
                                           └─────────┘
```

**Detection Logic:**
Detection uses two checks in sequence. First, a distance check: if the player or any villager is within the predator's detection radius (a sphere), the predator transitions to Alert. Second, a line-of-sight check: a raycast is fired from the predator's head toward the target. If the ray is not blocked by terrain or ruins geometry, the predator transitions to Chase.

**Pathfinding:**
The linear corridor is divided into a series of waypoints. In Patrol state, the predator moves sequentially through its assigned waypoints. In Chase state, the predator moves directly toward the target's current position, using Babylon.js's `moveWithCollisions` to avoid clipping through geometry.

**Boss Predator (`BossPredator.ts`):**
`BossPredator` extends `Predator` and overrides the constructor to set enhanced stats (HP: 500, speed: 1.15×, damage: 40). No additional AI logic is required for the MVP, keeping the implementation clean and the boss encounter a test of sustained DPS rather than pattern recognition.

---

### 4.6 NPC Villager System (`Villager.ts` + `VillagerManager.ts`)

The `VillagerManager` maintains an array of active `Villager` instances. Each `Villager` is a static mesh positioned at a fixed world coordinate. The villager has a single property: `isAlive`.

**Predator-Villager Interaction:**
Rather than running a full physics collision check between every predator and every villager every frame, the system uses a spatial proximity check. Every ten frames, each active predator checks the distance to all living villagers. If a villager is within the predator's attack range and the predator is in Attack state, `villager.kill()` is called.

```typescript
// VillagerManager proximity check (runs every 10 frames)
checkPredatorProximity(predators: Predator[]) {
    for (const predator of predators) {
        if (predator.state !== AIState.ATTACK) continue;
        for (const villager of this.aliveVillagers) {
            const dist = BABYLON.Vector3.Distance(predator.position, villager.position);
            if (dist < ATTACK_RANGE) {
                villager.kill();
                this.aliveCount--;
                this.onVillagerKilled.emit(this.aliveCount);
                break; // One kill per predator per check cycle
            }
        }
    }
}
```

---

### 4.7 World and Environment (`Level.ts`)

The level is loaded as a combination of a static heightmap terrain and modular GLTF ruins meshes. The `Level` class handles all environment setup.

**Lighting Setup:**
```
┌──────────────────────────────────────────────────────────────────┐
│                        LIGHTING MODEL                            │
│                                                                  │
│  DirectionalLight (Moon)                                         │
│  ├─ Intensity: 0.3 (dim, stormy night)                          │
│  ├─ Direction: slightly downward, from above-right              │
│  └─ Casts dynamic shadows (ShadowGenerator, PCF soft shadows)   │
│                                                                  │
│  HemisphericLight (Ambient Sky)                                  │
│  ├─ Intensity: 0.1 (very low ambient fill)                      │
│  └─ Ground color: dark blue-green (jungle floor bounce)         │
│                                                                  │
│  PointLights (Torch Flames at Ruins)                             │
│  ├─ Intensity: 0.8, Range: 8 units                              │
│  └─ Animated flicker via sine wave on intensity                 │
└──────────────────────────────────────────────────────────────────┘
```

**Fog Configuration:**
```typescript
scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
scene.fogColor = new BABYLON.Color3(0.05, 0.08, 0.05); // Dark green-black
scene.fogDensity = 0.025;
```

**Rain Particle System:**
A Babylon.js `ParticleSystem` is configured to emit rain particles from a large emitter box positioned above the player's camera. The emitter box follows the player's X/Z position so rain always falls around the player regardless of their location in the level.

---

### 4.8 HUD and UI (`HUD.ts`)

The HUD is built using Babylon.js's native `GUI` module (`@babylonjs/gui`), which renders UI elements as a 2D overlay on top of the 3D scene without requiring a separate HTML/CSS layer. This keeps all game code within the Babylon.js context.

| HUD Element | Babylon.js GUI Component | Update Trigger |
| :--- | :--- | :--- |
| Health Bar | `Rectangle` + `Rectangle` (fill) | `player.onHealthChanged` event |
| Ammo Counter | `TextBlock` | `gun.onAmmoChanged` event |
| Replenish Timer | `TextBlock` | Every second via `setInterval` |
| Villager Counter | `TextBlock` | `villagerManager.onVillagerKilled` event |
| Session Timer | `TextBlock` | Every second via `setInterval` |
| Crosshair | `Ellipse` (center dot) | Static |
| Notifications | `TextBlock` (fade out) | Event-driven, animated alpha |

---

## 5. Asset Strategy

### 5.1 Character Models

All character models must be in GLTF 2.0 / GLB format with embedded textures and skeletal animations. The following table defines the minimum animation set required for each character:

| Character | Required Animations | Polygon Budget |
| :--- | :--- | :--- |
| Soldier (FPS arms only) | Idle, Fire, Reload, Swing Axe, Throw Axe | ~5,000 triangles |
| Regular Predator | Idle, Walk, Run, Attack, Death | ~8,000 triangles |
| Boss Predator | Same as Regular Predator | ~10,000 triangles |
| Villager | Idle, Death | ~3,000 triangles |
| Axe (throwable) | None (physics-driven) | ~500 triangles |

### 5.2 Asset Sources for MVP

Given that custom 3D assets for a Predator-inspired character are not commercially available, the MVP development should follow this asset strategy:

**Option A (Recommended for Vibe Coding):** Use free, open-licensed humanoid and creature models from [Mixamo](https://www.mixamo.com) (for soldier and villager) and [Sketchfab](https://sketchfab.com) (for alien/creature models). Apply custom PBR materials in Babylon.js to achieve the desired visual style.

**Option B (Placeholder-First):** Begin development with primitive Babylon.js meshes (capsules for characters, boxes for ruins) to validate all game logic and mechanics. Replace with GLTF assets in a subsequent iteration once the logic is confirmed working.

**Option C (AI-Generated Assets):** Use AI tools (e.g., Meshy, Tripo3D) to generate custom 3D models of the predator character, then rig and animate them using Blender before exporting to GLB.

For a vibe coding workflow, **Option B** is strongly recommended as the starting point, as it allows Claude Code to generate and test all game systems without being blocked by asset availability.

---

## 6. Performance Architecture

### 6.1 Level of Detail (LOD) Strategy

To maintain performance with a dense jungle environment, the following LOD strategy is applied:

**Enemy LOD:** Predators beyond 40 meters from the player render at 50% polygon count (a simplified LOD mesh). Predators beyond 80 meters are culled entirely (not rendered). AI updates are also suspended for predators beyond 60 meters.

**Villager LOD:** Villagers are static meshes. Those beyond 50 meters from the player are replaced with impostor sprites (billboarded quads). Those beyond 80 meters are culled.

**Environment LOD:** The jungle foliage uses Babylon.js's `SolidParticleSystem` for instanced tree and bush rendering, dramatically reducing draw calls compared to individual mesh instances.

### 6.2 Object Pooling

Projectile and particle objects use object pooling to avoid garbage collection pauses. Rather than creating and destroying objects on each gun shot, a pool of projectile objects is pre-allocated at scene initialization and recycled.

### 6.3 Shadow Optimization

Dynamic shadows are expensive. To manage this, only the directional moonlight casts shadows, and the shadow map is limited to a `ShadowGenerator` with a 1024×1024 resolution map. Torch point lights use pre-baked shadow maps (static) rather than dynamic shadows.

---

## 7. Vibe Coding Implementation Sequence

This section provides the recommended prompt sequence for using Claude Code to build the game incrementally. Each step produces a runnable, testable artifact before the next step begins.

| Step | Prompt Focus | Deliverable | Validates |
| :--- | :--- | :--- | :--- |
| 1 | Vite + Babylon.js project setup with TypeScript | Running blank canvas with Babylon.js scene | Build pipeline works |
| 2 | FPS camera with Pointer Lock, WASD movement, gravity | Moveable first-person camera in empty scene | Player controller |
| 3 | Stormy night atmosphere: dark lighting, fog, rain particles | Atmospheric environment | Visual baseline |
| 4 | Static terrain heightmap + ruins placeholder boxes | Navigable level geometry | Collision system |
| 5 | Gun weapon: raycast firing, ammo counter HUD, replenish timer | Shooting mechanic | Core weapon loop |
| 6 | Axe weapon: melee swing + throw physics, weapon switching | Both weapons functional | Weapon system |
| 7 | Single Predator entity with FSM (Patrol → Chase → Attack) | One working enemy | AI foundation |
| 8 | Scale to 10 predators + waypoint pathing across level | Full enemy complement | AI at scale |
| 9 | 50 Villager NPCs + predator-villager kill logic + counter HUD | Villager system | Secondary mechanic |
| 10 | Boss Predator spawn trigger + enhanced stats | Boss encounter | Win condition |
| 11 | GameManager: all win/loss conditions + session timer | Complete game loop | Full session |
| 12 | Score system + notification text + game over/victory screens | Polished game states | UX completeness |
| 13 | GLTF asset replacement (soldier arms, predator model) | Visual upgrade | Asset pipeline |
| 14 | Performance pass: LOD, instancing, shadow optimization | Stable 30+ FPS | Performance target |

---

## 8. Key Babylon.js APIs Reference

The following Babylon.js APIs are central to this implementation. This table serves as a quick reference for Claude Code prompts.

| Feature | Babylon.js API | Notes |
| :--- | :--- | :--- |
| FPS Camera | `UniversalCamera` | Set `checkCollisions`, `applyGravity`, `ellipsoid` |
| Pointer Lock | `canvas.requestPointerLock()` | Triggered on first click |
| Raycast (shooting) | `scene.pick(x, y, predicate)` | Use `scene.pickWithRay` for forward ray |
| Physics | `HavokPlugin`, `PhysicsAggregate` | Babylon.js 9.x uses Havok by default |
| GLTF Loading | `SceneLoader.ImportMeshAsync` | Returns `meshes`, `animationGroups` |
| Particle System | `ParticleSystem` | GPU particles for rain |
| Fog | `scene.fogMode`, `scene.fogDensity` | `FOGMODE_EXP2` for exponential |
| Shadows | `ShadowGenerator` | Attach to `DirectionalLight` |
| GUI / HUD | `@babylonjs/gui` | `AdvancedDynamicTexture.CreateFullscreenUI` |
| Animation | `AnimationGroup.start()` | Loop, blend, weight control |
| Collision | `mesh.checkCollisions = true` | Per-mesh collision toggle |
| Distance Check | `Vector3.Distance(a, b)` | For proximity-based AI detection |

---

## 9. Deployment Architecture

The game is a fully static web application. No server-side component is required for the MVP. The deployment architecture is therefore minimal:

```
┌──────────────────────────────────────────────────────────────────┐
│                     DEPLOYMENT ARCHITECTURE                      │
│                                                                  │
│  Developer Machine                                               │
│  ├─ Source Code (TypeScript)                                     │
│  ├─ vite build → /dist (static HTML + JS + assets)              │
│  └─ Deploy to static host                                        │
│                                                                  │
│  Static Hosting Options (all suitable for MVP)                   │
│  ├─ GitHub Pages (free, simple)                                  │
│  ├─ Netlify (free tier, drag-and-drop deploy)                    │
│  ├─ Vercel (free tier, Git-integrated)                           │
│  └─ AWS S3 + CloudFront (production-grade)                       │
│                                                                  │
│  User's macOS Browser                                            │
│  └─ Loads index.html → Babylon.js initializes → Game runs       │
└──────────────────────────────────────────────────────────────────┘
```

The `/dist` output from `vite build` contains all compiled JavaScript, HTML, and assets. This folder can be dropped into any static hosting service with zero configuration.

---

## 10. Future Architecture Considerations (Post-MVP)

The following architectural extensions are designed to be addable without requiring a rewrite of the MVP codebase.

**Spatial Audio:** Babylon.js has a native `Sound` class that supports 3D spatial audio. Adding footstep sounds for predators, ambient jungle audio, and weapon SFX requires only adding `Sound` instances to existing entity classes.

**Advanced Predator AI (Cloaking):** The cloaking effect can be implemented by animating the predator mesh's material `alpha` value and applying a custom shader that renders a heat-shimmer distortion effect. This is addable to the `Predator` class as a new FSM state.

**Leaderboard / Score Persistence:** Adding a leaderboard requires a minimal backend (e.g., a Cloudflare Worker + KV store) to receive POST requests with the player's score and return a ranked list. The frontend changes are limited to the `ScoreManager` and a new `Leaderboard` UI component.

**Multi-Level Support:** The `Level` class is designed to accept a level configuration object. Adding new levels requires creating new configuration files and asset sets, not modifying the core game loop.

---

## References

[1] Utsubo, "Three.js vs Babylon.js vs PlayCanvas: Which 3D Library Should You Choose in 2026?", https://www.utsubo.com/blog/threejs-vs-babylonjs-vs-playcanvas-comparison

[2] Babylon.js Forum, "Locking camera to mouse (like in an FPS)", https://forum.babylonjs.com/t/locking-camera-to-mouse-like-in-an-fps/42370

[3] Babylon.js Documentation, "Physics V2 core concepts — Rigid Bodies", https://doc.babylonjs.com/features/featuresDeepDive/physics/rigidBodies

[4] Babylon.js Documentation, ".glTF File Loader Plugin", https://doc.babylonjs.com/features/featuresDeepDive/importers/glTF

[5] Babylon.js Blog, "Welcome to Babylon.js 9.0", https://babylonjs.medium.com/welcome-to-babylon-js-9-0-c3edc9ee6428
