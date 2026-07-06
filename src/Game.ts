import { Engine, HavokPlugin, Scene, Vector3 } from '@babylonjs/core';
import HavokPhysics from '@babylonjs/havok';
import { CAMERA_GRAVITY_Y, CULL_DISTANCE, SESSION_DURATION_SEC } from './constants';
import { Player } from './entities/Player';
import { GameManager } from './systems/GameManager';
import { HUD } from './systems/HUD';
import { InputManager } from './systems/InputManager';
import { ScoreManager } from './systems/ScoreManager';
import { VillagerManager } from './systems/VillagerManager';
import { GameState, LossReason } from './types';
import { ASSET_MANIFEST, AssetLoader } from './utils/AssetLoader';
import { Level } from './world/Level';
import { SpawnManager } from './world/SpawnManager';
import { WaypointGraph } from './world/WaypointGraph';

/**
 * Root of the application: owns the Babylon Engine, the single Scene, and the
 * render loop. Everything else (player, level, managers) hangs off of this
 * class so a page reload is a complete, leak-free restart.
 */
export class Game {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private input!: InputManager;
  private player!: Player;
  private level!: Level;
  private hud!: HUD;
  private villagerManager!: VillagerManager;
  private spawnManager!: SpawnManager;
  private gameManager!: GameManager;
  private scoreManager!: ScoreManager;
  private assets!: AssetLoader;
  private readonly handleResize = () => this.engine.resize();

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true);
    this.scene = new Scene(this.engine);
  }

  /**
   * Async initialization: physics WASM must load before any PhysicsAggregate
   * is created (thrown axe), so the whole boot sequence awaits it up front.
   */
  async init(): Promise<void> {
    // Camera collisions (walking, gravity) use Babylon's built-in collision
    // system; Havok is reserved for true rigid bodies like the thrown axe.
    this.scene.collisionsEnabled = true;
    this.scene.gravity = new Vector3(0, CAMERA_GRAVITY_Y, 0);
    // The game never uses hover/pointer-move picking; skipping it saves a
    // scene pick on every mouse movement (which in an FPS is every frame).
    this.scene.skipPointerMovePicking = true;

    try {
      const havok = await HavokPhysics();
      this.scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(true, havok));
    } catch (error) {
      // The game remains playable without physics until Step 6 (axe throw);
      // fail soft so a CDN/WASM hiccup doesn't kill the whole session.
      console.error('Havok physics failed to initialize:', error);
    }

    // All GLTF assets load before any entity spawns, so every constructor can
    // instantiate its model synchronously. Failures fall back to primitives.
    this.assets = new AssetLoader(this.scene);
    await this.assets.loadAll(ASSET_MANIFEST);

    this.input = new InputManager(this.canvas);
    this.level = new Level(this.scene, this.assets);
    this.player = new Player(this.scene, this.canvas, this.input, this.assets);

    const spawnConfig = WaypointGraph.getSpawnConfig();
    this.villagerManager = new VillagerManager(
      this.scene,
      spawnConfig.villagerPositions,
      this.assets
    );
    this.spawnManager = new SpawnManager(this.scene, spawnConfig, this.assets);
    // Predators are large/moving enough to matter as shadow casters (Rule 4);
    // villagers are not. Descendants included so GLB models cast too.
    for (const predator of this.spawnManager.predators) {
      this.level.shadowGenerator.addShadowCaster(predator.mesh, true);
    }

    this.scoreManager = new ScoreManager();
    this.gameManager = new GameManager(
      this.scene,
      this.player,
      this.villagerManager,
      this.spawnManager
    );

    this.hud = new HUD(this.scene);
    this.wireHud();
    this.wireGameFlow();

    this.engine.runRenderLoop(() => {
      const deltaTime = this.engine.getDeltaTime() / 1000;
      this.gameManager.update(deltaTime);
      // Gameplay systems freeze on the end screens; only ambience keeps running.
      if (this.gameManager.state === GameState.PLAYING) {
        this.player.update(deltaTime);
        this.spawnManager.update(deltaTime, this.player, this.villagerManager.aliveVillagers);
        this.villagerManager.update(deltaTime, this.spawnManager.allEnemies);
        this.villagerManager.checkPredatorProximity(
          this.spawnManager.allEnemies,
          this.gameManager.frameCount
        );
        // Minimap dots reposition on a throttle; every frame would be waste.
        if (this.gameManager.frameCount % 10 === 0) {
          this.hud.updateMinimap(
            this.player.camera.position,
            this.player.camera.rotation.y,
            this.villagerManager.aliveVillagers,
            this.spawnManager.allEnemies,
            this.spawnManager.boss
          );
        }
        // Rule 5 — distance culling: NPCs beyond CULL_DISTANCE aren't drawn
        // and their animation clocks pause (60 idle-animating characters add
        // up). At 80+ units a character is a couple of pixels, so no pop.
        if (this.gameManager.frameCount % 30 === 0) {
          const camPos = this.player.camera.position;
          for (const villager of this.villagerManager.aliveVillagers) {
            villager.setCulled(Vector3.Distance(villager.position, camPos) >= CULL_DISTANCE);
          }
          for (const enemy of this.spawnManager.allEnemies) {
            if (enemy.isAlive()) {
              enemy.setCulled(
                Vector3.Distance(enemy.mesh.position, camPos) >= CULL_DISTANCE
              );
            }
          }
        }
      }
      this.level.update(this.player.camera.position);
      this.scene.render();
    });

    window.addEventListener('resize', this.handleResize);
    this.gameManager.startPlaying();
    // The boss only spawns after all regulars die — tell the player up front
    // so the temple arena standing empty reads as intent, not a bug.
    this.hud.showNotification(
      'Objective: eliminate all 10 predators to draw out the Hunt Leader.',
      8000
    );
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.engine.stopRenderLoop();
    this.hud.dispose();
    this.spawnManager.dispose();
    this.villagerManager.dispose();
    this.player.dispose();
    this.level.dispose();
    this.input.dispose();
    this.assets.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }

  /**
   * Connects system Observables to HUD updates (the HUD never polls state)
   * and seeds the initial values so nothing renders blank on frame one.
   * GameManager will take over the session timer/score/villager events in a
   * later build step.
   */
  private wireHud(): void {
    const { gun } = this.player.weaponManager;
    this.player.onHealthChanged.add((hp) => this.hud.updateHealth(hp, this.player.maxHp));
    this.player.onCrouchChanged.add((crouched) => this.hud.showCrouchIndicator(crouched));
    gun.onAmmoChanged.add(({ ammo, maxAmmo }) => this.hud.updateAmmo(ammo, maxAmmo));
    gun.onReplenishTimerChanged.add((seconds) => this.hud.updateReplenishTimer(seconds));
    this.player.weaponManager.onWeaponSwitched.add((weapon) =>
      this.hud.showWeaponIndicator(weapon)
    );

    this.villagerManager.onVillagerKilled.add((alive) => {
      this.hud.updateVillagerCount(alive, this.villagerManager.totalCount);
      this.hud.showNotification(`Villager Lost — ${alive} remaining`);
    });
    this.spawnManager.onEnemyKilled.add((remaining) => {
      this.hud.showNotification(`Predator Eliminated — ${remaining} remaining`);
    });
    this.spawnManager.onBossSpawned.add((boss) => {
      this.hud.showNotification('The Hunt Leader has arrived.');
      this.level.shadowGenerator.addShadowCaster(boss.mesh, true);
    });

    this.gameManager.onSessionTimerChanged.add((seconds) =>
      this.hud.updateSessionTimer(seconds)
    );
    this.scoreManager.onScoreChanged.add((score) => this.hud.updateScore(score));

    this.hud.updateHealth(this.player.hp, this.player.maxHp);
    this.hud.updateAmmo(gun.ammo, gun.maxAmmo);
    this.hud.updateReplenishTimer(gun.replenishTimer);
    this.hud.showWeaponIndicator(this.player.weaponManager.activeWeapon);
    this.hud.updateVillagerCount(this.villagerManager.aliveCount, this.villagerManager.totalCount);
    this.hud.updateSessionTimer(SESSION_DURATION_SEC);
    this.hud.updateScore(0);
  }

  /**
   * Session-flow wiring: scoring on kills, end-screen side effects on state
   * transitions, and the R-to-restart binding (full page reload = guaranteed
   * leak-free session reset).
   */
  private wireGameFlow(): void {
    this.spawnManager.onEnemyDeath.add((predator) => {
      this.scoreManager.addKill(predator === this.spawnManager.boss);
    });

    this.gameManager.onStateChanged.add(({ state, reason }) => {
      if (state !== GameState.LOSS && state !== GameState.VICTORY) return;

      // Freeze the player: no more actions, no camera movement, cursor back.
      this.input.enabled = false;
      this.player.camera.detachControl();
      document.exitPointerLock();

      if (state === GameState.VICTORY) {
        const villagersAlive = this.villagerManager.aliveCount;
        const timeRemaining = Math.max(0, this.gameManager.sessionTimer);
        const finalScore = this.scoreManager.finalizeVictory(villagersAlive, timeRemaining);
        this.hud.showVictory(finalScore, { villagersAlive, timeRemaining });
      } else {
        this.hud.showGameOver(reason ?? LossReason.PLAYER_DEAD, this.scoreManager.score);
      }
    });

    this.input.onRestartPressed.add(() => {
      if (
        this.gameManager.state === GameState.LOSS ||
        this.gameManager.state === GameState.VICTORY
      ) {
        window.location.reload();
      }
    });
  }
}
