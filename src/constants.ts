import { Vector3 } from '@babylonjs/core';

// ─── Player ──────────────────────────────────────────────────────────────────
export const PLAYER_MAX_HP = 100;
// Camera speed values. Babylon's effective velocity ≈
// speed * 0.0527 * 60 / (1 - inertia) units/sec, so with inertia 0.65 these
// give ~5 u/s walk and ~9 u/s sprint — standard FPS pacing for a 450-unit map.
export const PLAYER_WALK_SPEED = 0.55;
export const PLAYER_SPRINT_SPEED = 1.2;
export const PLAYER_JUMP_FORCE = 8;
export const PLAYER_START_POSITION = new Vector3(0, 2, 0);

// Crouch (C key): slower, lower to the ground, and harder for predators to
// spot — their detection radius against a crouched player shrinks.
export const CROUCH_SPEED_MULTIPLIER = 0.5;
export const CROUCH_DETECTION_MULTIPLIER = 0.45;
export const CROUCH_ELLIPSOID_Y = 0.55; // Standing ellipsoid.y is 1.0

// Camera physics tuning. The UniversalCamera applies scene.gravity to its
// cameraDirection every frame and decays it by inertia, so these values are
// calibrated as a set: equilibrium velocity ≈ value / (1 - inertia) per frame.
// NOTE: inertia also scales keyboard movement — very low values (e.g. 0.1)
// make the player crawl imperceptibly slowly. 0.65 is snappy but mobile.
export const CAMERA_INERTIA = 0.65;
export const CAMERA_GRAVITY_Y = -0.08;
export const CAMERA_ANGULAR_SENSIBILITY = 800;
// Far plane doubles as distance culling: geometry past this never enters the
// render pipeline, and the haze (FOG_DENSITY) hides the cutoff.
export const CAMERA_MAX_Z = 250;
export const JUMP_IMPULSE_SCALE = 1.4; // Maps PLAYER_JUMP_FORCE to cameraDirection units
// The camera rests at the TOP of its collision ellipsoid, so standing eye
// height is 2 × ellipsoid.y ≈ 2.01. The grounded ray must reach past that.
export const GROUND_CHECK_DISTANCE = 2.2;

// ─── Gun ─────────────────────────────────────────────────────────────────────
export const GUN_MAX_AMMO = 100;
export const GUN_DAMAGE = 35; // 3 body shots kill a 100 HP predator
// Hits above this fraction of a predator's capsule (from its center) count as
// headshots: instant kill on regulars, 3× damage on the boss.
export const HEADSHOT_HEIGHT_OFFSET = 0.45;
export const BOSS_HEADSHOT_MULTIPLIER = 3;
export const GUN_FIRE_RATE_MS = 150; // Milliseconds between shots
export const GUN_REPLENISH_INTERVAL_SEC = 300; // 5 minutes

// ─── Axe ─────────────────────────────────────────────────────────────────────
export const AXE_MELEE_DAMAGE = 60;
export const AXE_MELEE_RANGE = 2.5; // Units
export const AXE_THROW_DAMAGE = 80;
export const AXE_THROW_FORCE = 25;

// ─── Movement scale ──────────────────────────────────────────────────────────
// Speed constants are "units per frame at 60 FPS" (matching the player
// camera's speed semantics). Multiply by this and deltaTime to get per-second
// movement: distance = speed * FRAME_SPEED_SCALE * dt.
export const FRAME_SPEED_SCALE = 60;

// ─── Regular Predator ────────────────────────────────────────────────────────
export const PREDATOR_HP = 100;
export const PREDATOR_WALK_SPEED = 0.25;
export const PREDATOR_RUN_SPEED = 0.5;
export const PREDATOR_ATTACK_DAMAGE = 25;
export const PREDATOR_ATTACK_RANGE = 2.0; // Units
export const PREDATOR_DETECTION_RADIUS = 20; // Units
export const PREDATOR_SCORE_VALUE = 100;
export const PREDATOR_COUNT = 10;
export const PREDATOR_ATTACK_COOLDOWN_SEC = 1.2; // Seconds between melee hits
export const PREDATOR_CORPSE_DISPOSE_MS = 2500; // Death anim length before dispose
export const VILLAGER_CORPSE_DISPOSE_MS = 3000;

// ─── Boss Predator ───────────────────────────────────────────────────────────
export const BOSS_HP = 500;
export const BOSS_WALK_SPEED = 0.29; // 15% faster than regular
export const BOSS_RUN_SPEED = 0.575;
export const BOSS_ATTACK_DAMAGE = 40;
export const BOSS_DETECTION_RADIUS = 30;
export const BOSS_SCALE = 1.4; // Visually larger
export const BOSS_SCORE_VALUE = 500;

// ─── Character models (Step 13 GLTF assets) ─────────────────────────────────
// KayKit characters are ~1.7 units tall at scale 1. Predators are scaled up
// to read as a threat; villagers stay human-sized.
export const PREDATOR_MODEL_SCALE = 1.25;
export const VILLAGER_MODEL_SCALE = 1.0;

// ─── Villagers ───────────────────────────────────────────────────────────────
export const VILLAGER_COUNT = 50;
export const VILLAGER_SCORE_PER_SURVIVOR = 10;
// Villagers flee predators (per project owner; the original spec had them
// static). Flee speed is slower than a predator's run, so they can be caught.
export const VILLAGER_FLEE_RADIUS = 12;
export const VILLAGER_FLEE_SPEED = 0.3; // Units/frame at 60fps (predator runs 0.5)

// ─── Session ─────────────────────────────────────────────────────────────────
export const SESSION_DURATION_SEC = 1200; // 20 minutes
export const TIME_BONUS_MULTIPLIER = 5; // Points per second remaining

// ─── Scoring ─────────────────────────────────────────────────────────────────
export const DEATH_PENALTY = 50;

// ─── Performance ─────────────────────────────────────────────────────────────
export const AI_UPDATE_SKIP_DISTANCE = 60; // Units: skip AI beyond this
export const VILLAGER_CHECK_INTERVAL_FRAMES = 10;
export const LOD_SWITCH_DISTANCE = 40; // Units: switch to low-poly
export const CULL_DISTANCE = 80; // Units: stop rendering

// ─── Lighting ────────────────────────────────────────────────────────────────
// Daylight setting (changed from the original stormy-night spec for
// visibility): bright warm sun + strong sky ambient.
export const SUN_LIGHT_INTENSITY = 1.1;
export const AMBIENT_LIGHT_INTENSITY = 0.5;
export const TORCH_LIGHT_INTENSITY = 0.8;
export const TORCH_LIGHT_RANGE = 8;
export const TORCH_FLICKER_AMPLITUDE = 0.15;
export const TORCH_FLICKER_SPEED = 0.01;
export const SHADOW_MAP_SIZE = 1024;

// ─── Fog ─────────────────────────────────────────────────────────────────────
// Light daytime haze — soft horizon that also masks the CAMERA_MAX_Z far
// plane cutoff. (The night version used density 0.025 with dark green.)
export const FOG_DENSITY = 0.006;
export const FOG_COLOR = { r: 0.72, g: 0.79, b: 0.82 };

// ─── Level layout ────────────────────────────────────────────────────────────
// The level is a linear corridor along +Z: Zone 1 (0–150), Zone 2 (150–350),
// Zone 3 (350–450). The corridor is bounded by invisible walls at ±HALF_WIDTH.
export const TERRAIN_SIZE = 500;
export const CORRIDOR_HALF_WIDTH = 28;
// Decoration colliders (tree trunks, rocks, ruin props) live in this
// collision group. The player's camera collides with everything; AI movers
// use collisionMask = 1 so they pass through decoration and never get stuck.
export const DECOR_COLLISION_GROUP = 2;
export const AI_COLLISION_MASK = 1;
export const ZONE1_START = 0;
export const ZONE1_END = 150;
export const ZONE2_END = 350;
export const ZONE3_END = 450;
export const WALL_HEIGHT = 12;

// ─── Rain ────────────────────────────────────────────────────────────────────
export const RAIN_PARTICLE_COUNT = 2000;
export const RAIN_EMIT_RATE = 1500;
export const RAIN_EMITTER_HEIGHT = 20;
