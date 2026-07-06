import { Observable } from '@babylonjs/core';
import {
  BOSS_SCORE_VALUE,
  PREDATOR_SCORE_VALUE,
  TIME_BONUS_MULTIPLIER,
  VILLAGER_SCORE_PER_SURVIVOR,
} from '../constants';

/**
 * Score bookkeeping: kills accumulate during play; survivor and time bonuses
 * are added exactly once, at victory. The PRD's death penalty applies to
 * respawns, which don't exist in the MVP, so it is intentionally unused.
 */
export class ScoreManager {
  score = 0;
  readonly onScoreChanged = new Observable<number>();

  addKill(isBoss: boolean): void {
    this.score += isBoss ? BOSS_SCORE_VALUE : PREDATOR_SCORE_VALUE;
    this.onScoreChanged.notifyObservers(this.score);
  }

  /** Adds the end-of-mission bonuses and returns the final score. */
  finalizeVictory(villagersAlive: number, secondsRemaining: number): number {
    this.score +=
      villagersAlive * VILLAGER_SCORE_PER_SURVIVOR +
      Math.max(0, Math.ceil(secondsRemaining)) * TIME_BONUS_MULTIPLIER;
    this.onScoreChanged.notifyObservers(this.score);
    return this.score;
  }
}
