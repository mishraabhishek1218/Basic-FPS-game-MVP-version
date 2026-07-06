import { Vector3 } from '@babylonjs/core';
import { PLAYER_START_POSITION } from '../constants';
import type { ISpawnConfig, IWaypoint } from '../types';

/**
 * Static definition of every spawn location and patrol route in the level.
 * The level is a linear corridor along +Z (Zone 1: 0–150, Zone 2: 150–350,
 * Zone 3: 350–450), so a hand-authored waypoint list is cheaper and more
 * predictable than a runtime NavMesh. Predators never share waypoints across
 * zones (MVP rule), which keeps each patrol loop self-contained.
 */
export class WaypointGraph {
  /**
   * Builds the full spawn configuration consumed by SpawnManager. Positions
   * are freshly allocated on each call so callers can mutate them safely.
   */
  static getSpawnConfig(): ISpawnConfig {
    return {
      predatorWaypoints: WaypointGraph.createPredatorPaths(),
      villagerPositions: WaypointGraph.createVillagerPositions(),
      bossSpawnPosition: new Vector3(0, 1, 430),
      playerStartPosition: PLAYER_START_POSITION.clone(),
    };
  }

  /** One patrol loop per predator: 3 in Zone 1, 4 in Zone 2, 3 in Zone 3. */
  private static createPredatorPaths(): IWaypoint[][] {
    let nextId = 0;
    const path = (points: [number, number][]): IWaypoint[] =>
      points.map(([x, z]) => ({ id: nextId++, position: new Vector3(x, 1, z) }));

    return [
      // Zone 1 — The Jungle Entrance (z 20–140)
      path([[-10, 30], [8, 45], [10, 70], [-8, 55]]),
      path([[12, 80], [-6, 95], [-12, 115], [6, 100]]),
      path([[-4, 120], [10, 130], [4, 145], [-10, 138]]),
      // Zone 2 — The Ruined Outpost (z 160–340)
      path([[-12, 165], [8, 180], [12, 205], [-8, 190]]),
      path([[10, 220], [-10, 235], [-14, 260], [6, 245]]),
      path([[-6, 270], [12, 285], [8, 310], [-12, 295]]),
      path([[4, 315], [-10, 325], [-4, 340], [12, 332]]),
      // Zone 3 — The Temple Arena (z 355–440)
      path([[-12, 360], [10, 370], [12, 390], [-8, 380]]),
      path([[8, 395], [-12, 405], [-6, 425], [12, 415]]),
      path([[-4, 430], [8, 438], [0, 442], [-10, 436]]),
    ];
  }

  /**
   * 50 villagers in clusters of 3–5, matching the PRD distribution:
   * Zone 1: 4 clusters × ~4 (15), Zone 2: 4 × 5 (20), Zone 3: 3 × 5 (15).
   * Cluster members are placed on a small ring around the cluster center so
   * they read as a huddled group without overlapping.
   */
  private static createVillagerPositions(): Vector3[] {
    const positions: Vector3[] = [];
    const cluster = (cx: number, cz: number, count: number): void => {
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        positions.push(new Vector3(cx + Math.cos(angle) * 1.5, 0.9, cz + Math.sin(angle) * 1.5));
      }
    };

    // Zone 1 — 15 villagers (first cluster sits near spawn so the player
    // meets villagers within seconds of starting)
    cluster(-10, 22, 4);
    cluster(15, 65, 4);
    cluster(-15, 90, 4);
    cluster(14, 125, 3);
    // Zone 2 — 20 villagers
    cluster(-15, 175, 5);
    cluster(16, 215, 5);
    cluster(-16, 265, 5);
    cluster(15, 305, 5);
    // Zone 3 — 15 villagers
    cluster(-15, 365, 5);
    cluster(16, 385, 5);
    cluster(-14, 415, 5);

    return positions;
  }
}
