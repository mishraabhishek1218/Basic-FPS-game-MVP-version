import { Observable, Scene } from '@babylonjs/core';
import { SESSION_DURATION_SEC } from '../constants';
import { GameState, LossReason } from '../types';
import type { Player } from '../entities/Player';
import type { SpawnManager } from '../world/SpawnManager';
import type { VillagerManager } from './VillagerManager';

/** Payload for state transitions; `reason` is set only for LOSS. */
export interface IStateChange {
  state: GameState;
  reason?: LossReason;
}

/**
 * The game's central state machine: LOADING → PLAYING → LOSS | VICTORY.
 * Owns the 20-minute session timer and evaluates every win/loss condition
 * each frame. It only *decides* — side effects (freezing input, showing end
 * screens, finalizing score) belong to onStateChanged subscribers, keeping
 * this class free of HUD/input dependencies.
 */
export class GameManager {
  state: GameState = GameState.LOADING;
  /** Seconds remaining in the session (counts down from 1200). */
  sessionTimer: number = SESSION_DURATION_SEC;
  /** Increments every render tick; used for frame-throttled systems. */
  frameCount = 0;

  readonly onStateChanged = new Observable<IStateChange>();
  /** Fires once per whole second so the HUD isn't re-rendered every frame (Rule 3). */
  readonly onSessionTimerChanged = new Observable<number>();

  private lastNotifiedSecond = SESSION_DURATION_SEC;

  constructor(
    _scene: Scene,
    private readonly player: Player,
    private readonly villagerManager: VillagerManager,
    private readonly enemyManager: SpawnManager
  ) {}

  /** Called by Game once all systems are constructed and the loop is live. */
  startPlaying(): void {
    this.transitionTo(GameState.PLAYING);
  }

  /** Must be called every frame from the render loop. */
  update(deltaTime: number): void {
    this.frameCount++;
    if (this.state !== GameState.PLAYING) return;

    this.sessionTimer -= deltaTime;
    const second = Math.max(0, Math.ceil(this.sessionTimer));
    if (second !== this.lastNotifiedSecond) {
      this.lastNotifiedSecond = second;
      this.onSessionTimerChanged.notifyObservers(second);
    }

    this.checkWinLossConditions();
  }

  transitionTo(newState: GameState, reason?: LossReason): void {
    if (this.state === newState) return;
    // LOSS and VICTORY are terminal — nothing transitions out except a reload.
    if (this.state === GameState.LOSS || this.state === GameState.VICTORY) return;
    this.state = newState;
    this.onStateChanged.notifyObservers({ state: newState, reason });
  }

  /**
   * Evaluation order matters: death and extinction outrank the timer, and the
   * timer outranks victory — killing the last predator on an expired clock is
   * still a loss (per PRD).
   */
  private checkWinLossConditions(): void {
    if (!this.player.isAlive()) {
      return this.transitionTo(GameState.LOSS, LossReason.PLAYER_DEAD);
    }
    if (this.villagerManager.aliveCount <= 0) {
      return this.transitionTo(GameState.LOSS, LossReason.VILLAGERS_DEAD);
    }
    if (this.sessionTimer <= 0) {
      return this.transitionTo(GameState.LOSS, LossReason.TIME_EXPIRED);
    }
    if (this.enemyManager.allDefeated()) {
      return this.transitionTo(GameState.VICTORY);
    }
  }
}
