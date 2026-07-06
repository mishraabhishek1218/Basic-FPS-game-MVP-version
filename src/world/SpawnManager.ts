import { Observable, Scene } from '@babylonjs/core';
import { PREDATOR_COUNT } from '../constants';
import { BossPredator } from '../entities/BossPredator';
import { Predator } from '../entities/Predator';
import type { Player } from '../entities/Player';
import type { Villager } from '../entities/Villager';
import type { AssetLoader } from '../utils/AssetLoader';
import type { ISpawnConfig } from '../types';

/** Regular predators + the boss. */
const TOTAL_ENEMY_COUNT = PREDATOR_COUNT + 1;

/** Predator model variety, assigned round-robin across the ten spawns. */
const PREDATOR_MODELS = ['predator_minion', 'predator_rogue', 'predator_mage', 'predator_warrior'];

/**
 * Spawns and tracks every enemy. Regular predators spawn immediately, one per
 * waypoint path; the boss spawns at the temple only after all ten regulars
 * are defeated (the level's climax trigger). Game/GameManager listen to the
 * observables — SpawnManager never talks to the HUD directly.
 */
export class SpawnManager {
  readonly predators: Predator[] = [];
  boss: BossPredator | null = null;

  /** Fires with the newly spawned boss so listeners can announce/decorate it. */
  readonly onBossSpawned = new Observable<BossPredator>();
  /** Fires after any enemy dies, with the number of enemies still to kill. */
  readonly onEnemyKilled = new Observable<number>();
  /** Fires with the dead enemy itself (for scoring: boss vs regular). */
  readonly onEnemyDeath = new Observable<Predator>();

  /** Live roster (regulars + boss once spawned); updated in place, never reallocated. */
  private readonly enemies: Predator[] = [];
  private defeatedRegulars = 0;
  private killedTotal = 0;

  constructor(
    private readonly scene: Scene,
    private readonly config: ISpawnConfig,
    private readonly assets?: AssetLoader
  ) {
    config.predatorWaypoints.forEach((path, i) => {
      const predator = new Predator(
        scene,
        path[0].position,
        path,
        assets,
        PREDATOR_MODELS[i % PREDATOR_MODELS.length]
      );
      predator.onDeath.add((p) => this.handleDeath(p));
      this.predators.push(predator);
      this.enemies.push(predator);
    });
  }

  /** All spawned enemies, dead ones included until their meshes dispose. */
  get allEnemies(): Predator[] {
    return this.enemies;
  }

  update(deltaTime: number, player: Player, villagers: Villager[]): void {
    for (const enemy of this.enemies) {
      enemy.update(deltaTime, player, villagers);
    }
  }

  /** Victory condition: all ten regulars AND the boss are dead. */
  allDefeated(): boolean {
    return this.killedTotal === TOTAL_ENEMY_COUNT;
  }

  dispose(): void {
    for (const enemy of this.enemies) enemy.dispose();
  }

  private handleDeath(predator: Predator): void {
    this.killedTotal++;
    if (!(predator instanceof BossPredator)) this.defeatedRegulars++;
    this.onEnemyDeath.notifyObservers(predator);
    this.onEnemyKilled.notifyObservers(TOTAL_ENEMY_COUNT - this.killedTotal);

    if (this.defeatedRegulars === PREDATOR_COUNT && !this.boss) this.spawnBoss();
  }

  private spawnBoss(): void {
    this.boss = new BossPredator(this.scene, this.config.bossSpawnPosition, this.assets);
    this.boss.onDeath.add((p) => this.handleDeath(p));
    this.enemies.push(this.boss);
    this.onBossSpawned.notifyObservers(this.boss);
  }
}
