import {
  Color3,
  Mesh,
  MeshBuilder,
  Observable,
  Ray,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import {
  AI_COLLISION_MASK,
  AI_UPDATE_SKIP_DISTANCE,
  CROUCH_DETECTION_MULTIPLIER,
  FRAME_SPEED_SCALE,
  HEADSHOT_HEIGHT_OFFSET,
  PREDATOR_ATTACK_COOLDOWN_SEC,
  PREDATOR_ATTACK_DAMAGE,
  PREDATOR_ATTACK_RANGE,
  PREDATOR_CORPSE_DISPOSE_MS,
  PREDATOR_DETECTION_RADIUS,
  PREDATOR_HP,
  PREDATOR_RUN_SPEED,
  PREDATOR_WALK_SPEED,
} from '../constants';
import { AIState } from '../types';
import type { IEntity, IHittable, IMeshMetadata, IWaypoint } from '../types';
import type { AssetLoader } from '../utils/AssetLoader';
import { CharacterModel } from '../utils/CharacterModel';
import { PREDATOR_MODEL_SCALE } from '../constants';
import { Player } from './Player';
import type { Villager } from './Villager';

/** Anything a predator can hunt. */
type Target = Player | Villager;

/** Waypoint is "reached" within this distance, in units. */
const WAYPOINT_REACH_DISTANCE = 1.5;
/** Chase gives up when the target gets this far beyond detection radius. */
const CHASE_GIVE_UP_FACTOR = 1.5;
/** Hysteresis so ATTACK doesn't flicker back to CHASE at the range boundary. */
const ATTACK_RANGE_SLACK = 1.25;
/** How long the hit flash lasts, in ms. */
const HIT_FLASH_MS = 100;

/**
 * A hunting predator driven by a five-state FSM (PATROL → ALERT → CHASE →
 * ATTACK, plus DEAD). It hunts whichever valid target — player or villager —
 * it detects first by distance + line of sight. Movement uses
 * moveWithCollisions (not physics forces) for predictable AI behavior.
 */
export class Predator implements IEntity, IHittable {
  readonly mesh: Mesh;
  hp: number = PREDATOR_HP;
  maxHp: number = PREDATOR_HP;
  aiState: AIState = AIState.PATROL;
  waypointPath: IWaypoint[];
  currentWaypointIndex = 0;
  readonly onDeath = new Observable<Predator>();

  // Stats are protected fields so BossPredator can override them without
  // touching any FSM logic (per the architecture contract).
  protected walkSpeed = PREDATOR_WALK_SPEED;
  protected runSpeed = PREDATOR_RUN_SPEED;
  protected attackDamage = PREDATOR_ATTACK_DAMAGE;
  protected detectionRadius = PREDATOR_DETECTION_RADIUS;
  /** Resting height of the capsule's center above the ground. */
  protected groundY = 1;

  protected currentTarget: Target | null = null;
  /** Resting emissive tint; the hit flash restores to this, not to black. */
  protected readonly baseEmissive = new Color3(0.45, 0.03, 0.03);
  /** GLB visual (null → the capsule placeholder stays visible). */
  protected model: CharacterModel | null = null;
  private attackCooldown = 0;
  private playerRef: Player | null = null;
  private disposeTimer: ReturnType<typeof setTimeout> | null = null;
  private culled = false;

  // Pre-allocated scratch objects (Rule 6: no `new` in the render loop).
  private readonly moveVector = Vector3.Zero();
  private readonly losRay = new Ray(Vector3.Zero(), Vector3.Zero(), 1);

  constructor(
    protected readonly scene: Scene,
    spawnPosition: Vector3,
    waypointPath: IWaypoint[],
    assets?: AssetLoader,
    modelAsset?: string
  ) {
    this.waypointPath = waypointPath;

    // The capsule is the entity's PHYSICAL body: hitbox for weapon raycasts,
    // collider for movement. When a GLB model loads it turns invisible and
    // the model rides on it; when assets are missing it stays the visible
    // placeholder.
    this.mesh = MeshBuilder.CreateCapsule('predator', { height: 2, radius: 0.5 }, scene);
    this.mesh.position.copyFrom(spawnPosition);
    this.mesh.position.y = this.groundY;
    this.mesh.checkCollisions = true;
    this.mesh.ellipsoid = new Vector3(0.5, 1, 0.5);
    // AI movers ignore decoration colliders (tree trunks, rocks, props) so
    // they can never wedge themselves on scenery; only the player collides.
    this.mesh.collisionMask = AI_COLLISION_MASK;

    // Dark hide + red glow placeholder look ("alien silhouette").
    const material = new StandardMaterial('predatorMat', scene);
    material.diffuseColor = new Color3(0.08, 0.08, 0.1);
    material.specularColor = new Color3(0.1, 0.1, 0.1);
    material.emissiveColor.copyFrom(this.baseEmissive);
    this.mesh.material = material;

    // Weapons find enemies through this tag; never through mesh names.
    this.mesh.metadata = { isEnemy: true, entityRef: this } satisfies IMeshMetadata;

    if (assets && modelAsset) {
      this.model = CharacterModel.tryCreate(
        assets,
        modelAsset,
        `${modelAsset}_${Predator.nextId++}`,
        this.mesh,
        PREDATOR_MODEL_SCALE,
        -this.groundY // Model origin is at the feet; capsule center is at groundY
      );
      if (this.model) {
        this.mesh.isVisible = false;
        this.model.play('walk');
      }
    }
  }

  private static nextId = 0;

  /**
   * Per-frame FSM tick. Skipped entirely for predators far from the player
   * (Rule 1) — distant predators effectively freeze, which is invisible to
   * the player and saves the frame budget for nearby threats.
   */
  update(deltaTime: number, player: Player, villagers: Villager[]): void {
    if (!this.isAlive()) return;
    this.playerRef = player;

    const distToPlayer = Vector3.Distance(this.mesh.position, player.camera.position);
    if (distToPlayer > AI_UPDATE_SKIP_DISTANCE) return;

    if (this.attackCooldown > 0) this.attackCooldown -= deltaTime;

    switch (this.aiState) {
      case AIState.PATROL:
        this.patrol(deltaTime);
        this.checkForTargets(player, villagers);
        break;
      case AIState.ALERT:
        this.alert(this.targetPosition(this.currentTarget!));
        break;
      case AIState.CHASE:
        this.chase(this.targetPosition(this.currentTarget!), deltaTime);
        break;
      case AIState.ATTACK:
        this.attack(this.currentTarget!);
        break;
      case AIState.DEAD:
        break;
    }

    this.syncAnimation();
  }

  /** Culling hook: hides the whole entity and pauses its animation clock. */
  setCulled(culled: boolean): void {
    if (this.culled === culled) return;
    this.culled = culled;
    this.mesh.setEnabled(!culled);
    this.model?.setPaused(culled);
  }

  /** Keeps the GLB animation in step with the FSM state. */
  private syncAnimation(): void {
    if (!this.model) return;
    switch (this.aiState) {
      case AIState.PATROL:
        this.model.play(this.waypointPath.length === 0 ? 'idle' : 'walk');
        break;
      case AIState.ALERT:
        this.model.play('idle');
        break;
      case AIState.CHASE:
        this.model.play(this.model.hasAnim('run') ? 'run' : 'walk');
        break;
      case AIState.ATTACK:
        this.model.play('attack');
        break;
      case AIState.DEAD:
        break;
    }
  }

  /**
   * Location-aware damage from hitscan weapons. Hits above the "neck line"
   * (HEADSHOT_HEIGHT_OFFSET × scale above the capsule center) are headshots:
   * instant kill on regulars, reduced multiplier on the boss (see override).
   */
  takeHit(amount: number, hitPoint: Vector3): void {
    const neckY = this.mesh.position.y + HEADSHOT_HEIGHT_OFFSET * this.mesh.scaling.y;
    this.takeDamage(hitPoint.y >= neckY ? this.headshotDamage(amount) : amount);
  }

  /** Regular predators die to any headshot. BossPredator overrides this. */
  protected headshotDamage(_baseDamage: number): number {
    return Math.max(this.hp, 9999);
  }

  takeDamage(amount: number): void {
    if (!this.isAlive()) return;
    this.hp -= amount;
    this.flashHit();

    if (this.hp <= 0) {
      this.die();
      return;
    }
    // Getting shot from outside the detection radius still provokes a hunt.
    if (
      this.playerRef &&
      (this.aiState === AIState.PATROL || this.aiState === AIState.ALERT)
    ) {
      this.currentTarget = this.playerRef;
      this.aiState = AIState.CHASE;
    }
  }

  isAlive(): boolean {
    return this.aiState !== AIState.DEAD && this.hp > 0;
  }

  /**
   * Consumes one melee strike if the cooldown allows it. Player hits and
   * villager kills share this window, so a predator kills at a readable pace
   * (one victim per cooldown) instead of wiping a cluster in a single check.
   */
  tryStrike(): boolean {
    if (this.attackCooldown > 0) return false;
    this.attackCooldown = PREDATOR_ATTACK_COOLDOWN_SEC;
    return true;
  }

  dispose(): void {
    if (this.disposeTimer) clearTimeout(this.disposeTimer);
    this.model?.dispose();
    this.mesh.dispose(false, true);
  }

  /** Walks the waypoint loop; an empty path (the boss) means idle-in-place. */
  private patrol(deltaTime: number): void {
    if (this.waypointPath.length === 0) return;
    const waypoint = this.waypointPath[this.currentWaypointIndex];
    if (
      Vector3.Distance(this.mesh.position, waypoint.position) < WAYPOINT_REACH_DISTANCE
    ) {
      this.currentWaypointIndex = (this.currentWaypointIndex + 1) % this.waypointPath.length;
      return;
    }
    this.moveTowards(waypoint.position, this.walkSpeed, deltaTime);
  }

  /** Faces the target and escalates to CHASE once line of sight is confirmed. */
  private alert(target: Vector3): void {
    if (!this.currentTarget || !this.isTargetAlive(this.currentTarget)) {
      return this.loseTarget();
    }
    this.faceTowards(target);
    const dist = Vector3.Distance(this.mesh.position, target);
    if (dist > this.detectionRadius * 1.2) return this.loseTarget();
    if (this.hasLineOfSight(target)) this.aiState = AIState.CHASE;
  }

  /** Runs the target down; drops back to PATROL if it escapes. */
  private chase(target: Vector3, deltaTime: number): void {
    if (!this.currentTarget || !this.isTargetAlive(this.currentTarget)) {
      return this.loseTarget();
    }
    const dist = Vector3.Distance(this.mesh.position, target);
    if (dist <= PREDATOR_ATTACK_RANGE) {
      this.aiState = AIState.ATTACK;
      return;
    }
    if (dist > this.detectionRadius * CHASE_GIVE_UP_FACTOR) return this.loseTarget();
    this.moveTowards(target, this.runSpeed, deltaTime);
  }

  /**
   * Melee: damages the player on a cooldown. Villager kills are NOT dealt
   * here — VillagerManager's throttled proximity check owns that (per the
   * architecture), so a predator in ATTACK next to a villager simply holds
   * its ground until the manager confirms the kill.
   */
  private attack(target: Target): void {
    if (!this.isTargetAlive(target)) return this.loseTarget();
    const targetPos = this.targetPosition(target);
    this.faceTowards(targetPos);

    const dist = Vector3.Distance(this.mesh.position, targetPos);
    if (dist > PREDATOR_ATTACK_RANGE * ATTACK_RANGE_SLACK) {
      this.aiState = AIState.CHASE;
      return;
    }
    if (target instanceof Player && this.tryStrike()) {
      target.takeDamage(this.attackDamage);
    }
  }

  /** Nearest living target (player or villager) inside the detection radius. */
  private checkForTargets(player: Player, villagers: Villager[]): void {
    let nearest: Target | null = null;
    let nearestDist = Infinity;

    if (player.isAlive()) {
      // Crouching camouflages the player: the effective detection radius
      // against them shrinks (villagers are always spotted at full range).
      const playerRadius =
        this.detectionRadius * (player.isCrouched ? CROUCH_DETECTION_MULTIPLIER : 1);
      const d = Vector3.Distance(this.mesh.position, player.camera.position);
      if (d <= playerRadius && d < nearestDist) {
        nearest = player;
        nearestDist = d;
      }
    }
    for (const villager of villagers) {
      const d = Vector3.Distance(this.mesh.position, villager.position);
      if (d <= this.detectionRadius && d < nearestDist) {
        nearest = villager;
        nearestDist = d;
      }
    }

    if (nearest) {
      this.currentTarget = nearest;
      this.aiState = AIState.ALERT;
    }
  }

  private die(): void {
    this.hp = 0;
    this.aiState = AIState.DEAD;
    this.currentTarget = null;
    // Corpses must not block bullets, movement, or future raycasts.
    this.mesh.checkCollisions = false;
    this.mesh.metadata = null;
    if (this.model && this.model.hasAnim('death')) {
      this.model.play('death', false);
    } else {
      // Placeholder death "animation": keel over.
      this.mesh.rotation.x = Math.PI / 2;
      this.mesh.position.y = 0.55;
    }
    this.onDeath.notifyObservers(this);
    this.disposeTimer = setTimeout(() => this.dispose(), PREDATOR_CORPSE_DISPOSE_MS);
  }

  private loseTarget(): void {
    this.currentTarget = null;
    this.aiState = AIState.PATROL;
  }

  /** XZ-plane movement via moveWithCollisions, keeping the capsule grounded. */
  private moveTowards(target: Vector3, speed: number, deltaTime: number): void {
    const dx = target.x - this.mesh.position.x;
    const dz = target.z - this.mesh.position.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return;
    const step = speed * FRAME_SPEED_SCALE * deltaTime;
    this.moveVector.copyFromFloats((dx / len) * step, 0, (dz / len) * step);
    this.mesh.moveWithCollisions(this.moveVector);
    this.mesh.position.y = this.groundY; // Flat terrain; heightmap comes later
    this.mesh.rotation.y = Math.atan2(dx, dz);
  }

  private faceTowards(target: Vector3): void {
    this.mesh.rotation.y = Math.atan2(
      target.x - this.mesh.position.x,
      target.z - this.mesh.position.z
    );
  }

  /** Raycast from head height; obstacles (terrain, ruins) block the view. */
  private hasLineOfSight(target: Vector3): boolean {
    this.losRay.origin.copyFrom(this.mesh.position);
    this.losRay.origin.y += 0.8;
    this.losRay.direction.copyFrom(target);
    this.losRay.direction.subtractInPlace(this.losRay.origin);
    const dist = this.losRay.direction.length();
    if (dist < 1e-4) return true;
    this.losRay.direction.scaleInPlace(1 / dist);
    this.losRay.length = dist;
    const hit = this.scene.pickWithRay(
      this.losRay,
      (mesh) => (mesh.metadata as IMeshMetadata | null)?.isObstacle === true
    );
    return hit?.hit !== true;
  }

  private targetPosition(target: Target): Vector3 {
    return target instanceof Player ? target.camera.position : target.position;
  }

  private isTargetAlive(target: Target): boolean {
    return target instanceof Player ? target.isAlive() : target.isAlive;
  }

  /** Brief red-white flash so hits read clearly. */
  private flashHit(): void {
    if (this.model) {
      this.model.setEmissive(0.7, 0.25, 0.2);
      setTimeout(() => this.model?.setEmissive(0, 0, 0), HIT_FLASH_MS);
      return;
    }
    const material = this.mesh.material as StandardMaterial | null;
    if (!material) return;
    material.emissiveColor.copyFromFloats(0.7, 0.7, 0.7);
    // Safe even if the material was disposed meanwhile — it's just a Color3.
    setTimeout(() => material.emissiveColor.copyFrom(this.baseEmissive), HIT_FLASH_MS);
  }
}
