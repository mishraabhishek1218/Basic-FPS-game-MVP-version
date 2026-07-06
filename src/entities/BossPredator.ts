import type { Scene, Vector3 } from '@babylonjs/core';
import { Color3, StandardMaterial } from '@babylonjs/core';
import {
  BOSS_ATTACK_DAMAGE,
  BOSS_DETECTION_RADIUS,
  BOSS_HEADSHOT_MULTIPLIER,
  BOSS_HP,
  BOSS_RUN_SPEED,
  BOSS_SCALE,
  BOSS_WALK_SPEED,
} from '../constants';
import type { AssetLoader } from '../utils/AssetLoader';
import { Predator } from './Predator';

/**
 * The Hunt Leader: same FSM as a regular predator (no update() override, per
 * the architecture contract) — only bigger, tougher, faster, and visibly
 * corrupted (red-tinted warrior model at 1.4× scale). Spawns at the temple
 * after the tenth regular predator dies, with no patrol route: it holds the
 * arena until something enters its larger detection radius.
 */
export class BossPredator extends Predator {
  /** Headshots reward aim (3× damage) but never one-shot a 500 HP boss. */
  protected override headshotDamage(baseDamage: number): number {
    return baseDamage * BOSS_HEADSHOT_MULTIPLIER;
  }

  constructor(scene: Scene, spawnPosition: Vector3, assets?: AssetLoader) {
    super(scene, spawnPosition, [], assets, assets ? 'predator_warrior' : undefined);

    this.hp = BOSS_HP;
    this.maxHp = BOSS_HP;
    this.walkSpeed = BOSS_WALK_SPEED;
    this.runSpeed = BOSS_RUN_SPEED;
    this.attackDamage = BOSS_ATTACK_DAMAGE;
    this.detectionRadius = BOSS_DETECTION_RADIUS;

    this.mesh.name = 'boss_predator';
    this.mesh.scaling.setAll(BOSS_SCALE); // Scales the child model too
    this.groundY = BOSS_SCALE; // Scaled capsule center sits higher
    this.mesh.position.y = this.groundY;

    if (this.model) {
      // Materials are per-instance clones, so this tint is boss-only.
      for (const material of this.model.materials) {
        if ('albedoColor' in material) {
          material.albedoColor = new Color3(0.9, 0.35, 0.3);
        } else {
          material.diffuseColor = new Color3(0.9, 0.35, 0.3);
        }
      }
      this.model.play('idle');
    } else {
      const material = this.mesh.material as StandardMaterial;
      material.diffuseColor = new Color3(0.55, 0.08, 0.06);
      this.baseEmissive.copyFromFloats(0.6, 0.1, 0.02);
      material.emissiveColor.copyFrom(this.baseEmissive);
    }
  }
}
