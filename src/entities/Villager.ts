import {
  Color3,
  Mesh,
  MeshBuilder,
  Observable,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import {
  AI_COLLISION_MASK,
  CORRIDOR_HALF_WIDTH,
  FRAME_SPEED_SCALE,
  VILLAGER_CORPSE_DISPOSE_MS,
  VILLAGER_FLEE_SPEED,
  VILLAGER_MODEL_SCALE,
  ZONE3_END,
} from '../constants';
import type { IEntity } from '../types';
import type { AssetLoader } from '../utils/AssetLoader';
import { CharacterModel } from '../utils/CharacterModel';

/**
 * A villager: a static NPC whose only mechanical role is being huntable.
 * No physics body, no movement, no AI (per spec) — just a position, an
 * isAlive flag, and a death notification that VillagerManager aggregates.
 * Visually an idle-animated KayKit adventurer (or the yellow capsule
 * placeholder when assets are unavailable).
 */
export class Villager implements IEntity {
  readonly mesh: Mesh;
  readonly position: Vector3;
  isAlive = true;
  readonly onKilled = new Observable<Villager>();

  private model: CharacterModel | null = null;
  private disposeTimer: ReturnType<typeof setTimeout> | null = null;
  private culled = false;
  private fleeing = false;
  // Pre-allocated movement vector (Rule 6).
  private readonly moveVector = Vector3.Zero();
  private static nextId = 0;

  constructor(scene: Scene, position: Vector3, assets?: AssetLoader, modelAsset?: string) {
    // Capsule anchor: invisible under a GLB model, visible placeholder without.
    this.mesh = MeshBuilder.CreateCapsule('villager', { height: 1.8, radius: 0.35 }, scene);
    this.mesh.position.copyFrom(position);
    this.mesh.position.y = 0.9;
    this.mesh.isPickable = false;
    this.mesh.checkCollisions = true;
    this.mesh.ellipsoid = new Vector3(0.35, 0.9, 0.35);
    // Fleeing villagers collide with walls/ruins but pass through decoration
    // (tree trunks etc.) so panicked pathing can't wedge them on scenery.
    this.mesh.collisionMask = AI_COLLISION_MASK;
    this.position = this.mesh.position;

    // Bright glowing yellow so placeholder villagers read against the jungle.
    const material = new StandardMaterial('villagerMat', scene);
    material.diffuseColor = new Color3(0.95, 0.82, 0.2);
    material.specularColor = new Color3(0.05, 0.05, 0.05);
    material.emissiveColor = new Color3(0.3, 0.24, 0.03);
    this.mesh.material = material;

    if (assets && modelAsset) {
      this.model = CharacterModel.tryCreate(
        assets,
        modelAsset,
        `villager_${Villager.nextId++}`,
        this.mesh,
        VILLAGER_MODEL_SCALE,
        -0.9 // Model feet at ground level (capsule center is at y = 0.9)
      );
      if (this.model) {
        this.mesh.isVisible = false;
        // Random facing + offset idle phase so clusters don't move in unison.
        this.mesh.rotation.y = Math.random() * Math.PI * 2;
        this.model.play('idle');
      }
    }
  }

  /**
   * Flee behavior (per project owner; original spec had static villagers).
   * Runs directly away from the nearest threat, clamped to the corridor.
   */
  update(deltaTime: number, threat: Vector3 | null): void {
    if (!this.isAlive || this.culled) return;

    if (!threat) {
      if (this.fleeing) {
        this.fleeing = false;
        this.model?.play('idle');
      }
      return;
    }

    this.fleeing = true;
    const dx = this.position.x - threat.x;
    const dz = this.position.z - threat.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return;
    const step = VILLAGER_FLEE_SPEED * FRAME_SPEED_SCALE * deltaTime;
    this.moveVector.copyFromFloats((dx / len) * step, 0, (dz / len) * step);
    this.mesh.moveWithCollisions(this.moveVector);
    // Stay inside the playable corridor and on the ground.
    this.position.x = Math.max(-CORRIDOR_HALF_WIDTH + 1, Math.min(CORRIDOR_HALF_WIDTH - 1, this.position.x));
    this.position.z = Math.max(1, Math.min(ZONE3_END - 2, this.position.z));
    this.position.y = 0.9;
    this.mesh.rotation.y = Math.atan2(dx, dz); // Face away from the threat
    if (this.model) this.model.play(this.model.hasAnim('run') ? 'run' : 'walk');
  }

  /** Instant death (predator wrist blades don't leave survivors, per PRD). */
  kill(): void {
    if (!this.isAlive) return;
    this.isAlive = false;
    if (this.model && this.model.hasAnim('death')) {
      this.model.play('death', false);
    } else {
      // Placeholder death: keel over and darken.
      this.mesh.rotation.x = Math.PI / 2;
      this.mesh.position.y = 0.35;
      (this.mesh.material as StandardMaterial).diffuseColor = new Color3(0.35, 0.3, 0.15);
    }
    this.onKilled.notifyObservers(this);
    // Rule 7 — no dead meshes lingering in the scene.
    this.disposeTimer = setTimeout(() => this.dispose(), VILLAGER_CORPSE_DISPOSE_MS);
  }

  /** Culling hook: hides the villager and pauses its idle animation clock. */
  setCulled(culled: boolean): void {
    if (this.culled === culled || !this.isAlive) return;
    this.culled = culled;
    this.mesh.setEnabled(!culled);
    this.model?.setPaused(culled);
  }

  dispose(): void {
    if (this.disposeTimer) clearTimeout(this.disposeTimer);
    this.model?.dispose();
    this.mesh.dispose(false, true);
  }
}
