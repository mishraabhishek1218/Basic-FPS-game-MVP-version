import { Observable, Scene, Vector3 } from '@babylonjs/core';
import {
  PREDATOR_ATTACK_RANGE,
  VILLAGER_CHECK_INTERVAL_FRAMES,
  VILLAGER_FLEE_RADIUS,
} from '../constants';
import { AIState } from '../types';
import type { Predator } from '../entities/Predator';
import { Villager } from '../entities/Villager';
import type { AssetLoader } from '../utils/AssetLoader';

/** Villager model variety, assigned round-robin across the 50 spawns. */
const VILLAGER_MODELS = ['villager_knight', 'villager_mage', 'villager_rogue', 'villager_barbarian'];

/**
 * Owns all villagers and the predator-vs-villager kill rule. The proximity
 * check is deliberately throttled to every Nth frame (Rule 2): with 50
 * villagers and 11 predators an every-frame check would burn frame budget
 * for no observable gameplay difference.
 */
export class VillagerManager {
  aliveCount: number;
  readonly totalCount: number;
  readonly onVillagerKilled = new Observable<number>();

  private readonly villagers: Villager[] = [];
  /** Persistent live list — kept in sync on kills so per-frame reads don't allocate. */
  private readonly alive: Villager[] = [];

  constructor(scene: Scene, positions: Vector3[], assets?: AssetLoader) {
    positions.forEach((position, i) => {
      const villager = new Villager(scene, position, assets, VILLAGER_MODELS[i % VILLAGER_MODELS.length]);
      villager.onKilled.add((v) => this.handleKilled(v));
      this.villagers.push(villager);
      this.alive.push(villager);
    });
    this.totalCount = this.villagers.length;
    this.aliveCount = this.totalCount;
  }

  get aliveVillagers(): Villager[] {
    return this.alive;
  }

  /**
   * Per-frame flee driver: each villager runs from the nearest living
   * predator inside VILLAGER_FLEE_RADIUS. Distant (culled) villagers skip
   * work inside their own update.
   */
  update(deltaTime: number, predators: Predator[]): void {
    for (const villager of this.alive) {
      let threat: Vector3 | null = null;
      let nearest = VILLAGER_FLEE_RADIUS;
      for (const predator of predators) {
        if (!predator.isAlive()) continue;
        const dist = Vector3.Distance(predator.mesh.position, villager.position);
        if (dist < nearest) {
          nearest = dist;
          threat = predator.mesh.position;
        }
      }
      villager.update(deltaTime, threat);
    }
  }

  /**
   * A predator in ATTACK state within wrist-blade range kills one villager
   * per check cycle. Only runs every VILLAGER_CHECK_INTERVAL_FRAMES frames.
   */
  checkPredatorProximity(predators: Predator[], frameCount: number): void {
    if (frameCount % VILLAGER_CHECK_INTERVAL_FRAMES !== 0) return;

    for (const predator of predators) {
      if (!predator.isAlive() || predator.aiState !== AIState.ATTACK) continue;
      for (const villager of this.alive) {
        const dist = Vector3.Distance(predator.mesh.position, villager.position);
        if (dist < PREDATOR_ATTACK_RANGE) {
          // The strike cooldown paces the slaughter: one villager per melee
          // window, not one per check cycle — a cluster dies in seconds, not
          // a single frame, giving the player a chance to respond.
          if (predator.tryStrike()) villager.kill();
          break;
        }
      }
    }
  }

  dispose(): void {
    for (const villager of this.villagers) villager.dispose();
  }

  private handleKilled(villager: Villager): void {
    const index = this.alive.indexOf(villager);
    if (index === -1) return;
    this.alive.splice(index, 1);
    this.aliveCount = this.alive.length;
    this.onVillagerKilled.notifyObservers(this.aliveCount);
  }
}
