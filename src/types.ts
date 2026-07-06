import type { AbstractMesh, Vector3 } from '@babylonjs/core';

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
  mesh: AbstractMesh;
  dispose(): void;
}

export interface IDamageable {
  hp: number;
  maxHp: number;
  takeDamage(amount: number): void;
  isAlive(): boolean;
}

/** Damageable with hit-location awareness (headshots). */
export interface IHittable extends IDamageable {
  takeHit(amount: number, hitPoint: Vector3): void;
}

export interface IWeapon {
  weaponType: WeaponType;
  primaryAction(): void; // Fire gun or swing axe
  secondaryAction(): void; // Throw axe (no-op for gun)
  equip(): void;
  unequip(): void;
}

export interface IWaypoint {
  position: Vector3;
  id: number;
}

export interface ISpawnConfig {
  predatorWaypoints: IWaypoint[][]; // Array of waypoint paths, one per predator
  villagerPositions: Vector3[];
  bossSpawnPosition: Vector3;
  playerStartPosition: Vector3;
}

/**
 * Shape of the `metadata` object attached to meshes so that raycasts and AI
 * checks can classify what they hit without instanceof chains.
 */
export interface IMeshMetadata {
  isEnemy?: boolean;
  isObstacle?: boolean;
  isAxe?: boolean;
  entityRef?: unknown;
}
