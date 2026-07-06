import type { Scene, Vector3 } from '@babylonjs/core';
import {
  AdvancedDynamicTexture,
  Control,
  Ellipse,
  Rectangle,
  StackPanel,
  TextBlock,
} from '@babylonjs/gui';
import { CORRIDOR_HALF_WIDTH, PREDATOR_COUNT, VILLAGER_COUNT, ZONE3_END } from '../constants';
import { LossReason, WeaponType } from '../types';
import { formatTime } from '../utils/MathUtils';
import type { Predator } from '../entities/Predator';
import type { Villager } from '../entities/Villager';

const HEALTH_BAR_WIDTH_PX = 200;
const NOTIFICATION_DURATION_MS = 3000;
const NOTIFICATION_FADE_STEPS = 20;
const SESSION_TIMER_WARNING_SEC = 300; // Timer turns red below 5 minutes

// Circular minimap (top-right). The whole 450-unit corridor maps into the
// circle: start of the level at the bottom, temple arena at the top. The X
// axis is exaggerated ~2× true scale (any more and lateral positions read
// wrong; any less and the corridor is a hairline).
const MINIMAP_DIAMETER_PX = 170;
const MINIMAP_HALF_HEIGHT_PX = 72;
const MINIMAP_HALF_WIDTH_PX = 20;

const LOSS_MESSAGES: Record<LossReason, string> = {
  [LossReason.PLAYER_DEAD]: 'You have been eliminated.',
  [LossReason.VILLAGERS_DEAD]: 'All villagers have been killed.',
  [LossReason.TIME_EXPIRED]: 'Time has run out.',
};

/**
 * All in-game UI, rendered with @babylonjs/gui (no DOM). The HUD is purely
 * reactive: it never reads game state itself — systems push values in via
 * these update methods, driven by their Observables.
 */
export class HUD {
  private readonly ui: AdvancedDynamicTexture;

  private readonly healthFill: Rectangle;
  private readonly healthText: TextBlock;
  private readonly ammoText: TextBlock;
  private readonly weaponText: TextBlock;
  private readonly replenishText: TextBlock;
  private readonly villagerText: TextBlock;
  private readonly sessionText: TextBlock;
  private readonly scoreText: TextBlock;
  private readonly notificationText: TextBlock;
  private readonly crouchText: TextBlock;

  private readonly minimapPlayerDot: Rectangle;
  private readonly minimapVillagerDots: Ellipse[] = [];
  private readonly minimapEnemyDots: Ellipse[] = [];

  private notificationTimer: ReturnType<typeof setTimeout> | null = null;
  private notificationFade: ReturnType<typeof setInterval> | null = null;

  constructor(scene: Scene) {
    this.ui = AdvancedDynamicTexture.CreateFullscreenUI('HUD', true, scene);

    // ── Health bar (bottom-left) ────────────────────────────────────────────
    const healthBg = new Rectangle('healthBg');
    healthBg.width = `${HEALTH_BAR_WIDTH_PX}px`;
    healthBg.height = '20px';
    healthBg.background = '#333333';
    healthBg.thickness = 0;
    this.place(healthBg, 'left', 'bottom', '2%', '-5%');
    this.ui.addControl(healthBg);

    this.healthFill = new Rectangle('healthFill');
    this.healthFill.width = '100%';
    this.healthFill.height = '100%';
    this.healthFill.background = '#22cc44';
    this.healthFill.thickness = 0;
    this.healthFill.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
    healthBg.addControl(this.healthFill);

    this.healthText = this.makeText('healthText', '#ffffff', 'left', 'bottom', '2%', '-8%');
    this.ammoText = this.makeText('ammoText', '#ffffff', 'right', 'bottom', '-2%', '-8%');
    this.weaponText = this.makeText('weaponText', '#ffdd00', 'right', 'bottom', '-2%', '-12%');
    this.replenishText = this.makeText('replenishText', '#aaaaaa', 'right', 'bottom', '-2%', '-5%');
    this.villagerText = this.makeText('villagerText', '#ff4444', 'right', 'top', '-2%', '5%');
    this.sessionText = this.makeText('sessionText', '#ffffff', 'center', 'top', '0%', '3%');
    this.sessionText.fontSize = 24;
    this.scoreText = this.makeText('scoreText', '#ffffff', 'left', 'top', '2%', '3%');

    this.notificationText = this.makeText('notification', '#ffdd00', 'left', 'top', '2%', '15%');
    this.notificationText.alpha = 0;

    // ── Crosshair (center) ──────────────────────────────────────────────────
    const crosshair = new Ellipse('crosshair');
    crosshair.width = '8px';
    crosshair.height = '8px';
    crosshair.color = '#ffffff';
    crosshair.thickness = 2;
    this.ui.addControl(crosshair);

    // ── Crouch indicator (bottom-center) ────────────────────────────────────
    this.crouchText = this.makeText('crouchText', '#66ccff', 'center', 'bottom', '0%', '-5%');
    this.crouchText.text = 'CROUCHED';
    this.crouchText.isVisible = false;

    this.buildControlsPanel();
    this.minimapPlayerDot = this.buildMinimap();
  }

  /** Toggles the bottom-center CROUCHED badge. */
  showCrouchIndicator(crouched: boolean): void {
    this.crouchText.isVisible = crouched;
  }

  /**
   * Repositions every minimap dot. Called on a frame throttle (not every
   * frame) — dots are pooled at construction, so this allocates nothing.
   */
  updateMinimap(
    playerPos: Vector3,
    playerYaw: number,
    villagers: readonly Villager[],
    enemies: readonly Predator[],
    boss: Predator | null
  ): void {
    this.placeMinimapDot(this.minimapPlayerDot, playerPos);
    // The marker is an arrow: rotate it with the camera so "up on the marker"
    // is always the direction the player faces (map itself stays north-up).
    this.minimapPlayerDot.rotation = playerYaw;

    for (let i = 0; i < this.minimapVillagerDots.length; i++) {
      const dot = this.minimapVillagerDots[i];
      if (i < villagers.length) {
        dot.isVisible = true;
        this.placeMinimapDot(dot, villagers[i].position);
      } else {
        dot.isVisible = false;
      }
    }

    let dotIndex = 0;
    for (const enemy of enemies) {
      if (!enemy.isAlive() || dotIndex >= this.minimapEnemyDots.length) continue;
      const dot = this.minimapEnemyDots[dotIndex++];
      dot.isVisible = true;
      const size = enemy === boss ? '9px' : '6px';
      dot.width = size;
      dot.height = size;
      this.placeMinimapDot(dot, enemy.mesh.position);
    }
    for (; dotIndex < this.minimapEnemyDots.length; dotIndex++) {
      this.minimapEnemyDots[dotIndex].isVisible = false;
    }
  }

  updateHealth(hp: number, maxHp: number): void {
    this.healthFill.width = `${Math.max(0, (hp / maxHp) * HEALTH_BAR_WIDTH_PX)}px`;
    this.healthText.text = `HP: ${Math.max(0, Math.round(hp))}`;
  }

  updateAmmo(ammo: number, maxAmmo: number): void {
    this.ammoText.text = `${ammo} / ${maxAmmo}`;
  }

  updateReplenishTimer(secondsRemaining: number): void {
    this.replenishText.text = `Reload in ${formatTime(secondsRemaining)}`;
  }

  updateVillagerCount(alive: number, total: number): void {
    this.villagerText.text = `Villagers: ${alive}/${total}`;
  }

  updateSessionTimer(secondsRemaining: number): void {
    this.sessionText.text = formatTime(secondsRemaining);
    this.sessionText.color = secondsRemaining < SESSION_TIMER_WARNING_SEC ? '#ff4444' : '#ffffff';
  }

  updateScore(score: number): void {
    this.scoreText.text = `Score: ${score}`;
  }

  showWeaponIndicator(weapon: WeaponType): void {
    this.weaponText.text = weapon;
  }

  /** Shows a transient top-left message that fades out after `durationMs`. */
  showNotification(message: string, durationMs: number = NOTIFICATION_DURATION_MS): void {
    // A new notification replaces any in-flight fade so messages never overlap.
    if (this.notificationTimer) clearTimeout(this.notificationTimer);
    if (this.notificationFade) clearInterval(this.notificationFade);
    this.notificationText.text = message;
    this.notificationText.alpha = 1;

    this.notificationTimer = setTimeout(() => {
      let step = 0;
      this.notificationFade = setInterval(() => {
        step++;
        this.notificationText.alpha = Math.max(0, 1 - step / NOTIFICATION_FADE_STEPS);
        if (step >= NOTIFICATION_FADE_STEPS && this.notificationFade) {
          clearInterval(this.notificationFade);
          this.notificationFade = null;
        }
      }, 30);
    }, durationMs);
  }

  showGameOver(reason: LossReason, finalScore = 0): void {
    this.showEndScreen('#44000A', 'MISSION FAILED', [
      LOSS_MESSAGES[reason],
      `Final Score: ${finalScore}`,
      '',
      'Press R to Restart',
    ]);
  }

  showVictory(
    finalScore: number,
    stats?: { villagersAlive: number; timeRemaining: number }
  ): void {
    const lines = stats
      ? [
          `Villagers saved: ${stats.villagersAlive}/${VILLAGER_COUNT}`,
          `Predators eliminated: ${PREDATOR_COUNT + 1}/${PREDATOR_COUNT + 1}`,
          `Time remaining: ${formatTime(stats.timeRemaining)}`,
          `Final Score: ${finalScore}`,
        ]
      : [`Final Score: ${finalScore}`];
    this.showEndScreen('#003308', 'MISSION COMPLETE', [...lines, '', 'Press R to Restart']);
  }

  dispose(): void {
    if (this.notificationTimer) clearTimeout(this.notificationTimer);
    if (this.notificationFade) clearInterval(this.notificationFade);
    this.ui.dispose();
  }

  /** Full-screen overlay shared by the loss and victory screens. */
  private showEndScreen(background: string, title: string, lines: string[]): void {
    const overlay = new Rectangle('endScreen');
    overlay.width = '100%';
    overlay.height = '100%';
    overlay.background = background;
    overlay.alpha = 0.85;
    overlay.thickness = 0;
    this.ui.addControl(overlay);

    const panel = new StackPanel('endPanel');
    this.ui.addControl(panel);

    const titleText = new TextBlock('endTitle', title);
    titleText.color = '#ffffff';
    titleText.fontSize = 56;
    titleText.height = '90px';
    panel.addControl(titleText);

    for (const [i, line] of lines.entries()) {
      const text = new TextBlock(`endLine_${i}`, line);
      text.color = '#dddddd';
      text.fontSize = 22;
      text.height = '34px';
      panel.addControl(text);
    }
  }

  /** Always-visible control reference, mid-left (per project owner). */
  private buildControlsPanel(): void {
    const lines = [
      'CONTROLS',
      'Arrows / WASD — Move',
      'Shift — Sprint',
      'C — Crouch (stealth)',
      'Space — Jump',
      'Mouse — Look',
      'Left Click — Fire / Swing',
      'Right Click / Q — Switch Weapon',
      'F — Throw Axe',
    ];
    const panel = new StackPanel('controlsPanel');
    // Without adaptWidthToChildren a StackPanel spans the full screen width
    // and its children render centered — pin it to the actual left edge.
    panel.adaptWidthToChildren = true;
    panel.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
    panel.verticalAlignment = Control.VERTICAL_ALIGNMENT_CENTER;
    panel.left = '2%';
    panel.isHitTestVisible = false;
    this.ui.addControl(panel);

    for (const [i, line] of lines.entries()) {
      const text = new TextBlock(`controls_${i}`, line);
      text.color = i === 0 ? '#ffffff' : '#bbbbbb';
      text.fontSize = i === 0 ? 15 : 13;
      text.height = '20px';
      text.resizeToFit = true;
      text.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
      text.textHorizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
      text.outlineColor = '#000000';
      text.outlineWidth = 2;
      panel.addControl(text);
    }
  }

  /**
   * Circular full-level minimap, top-right (below the villager counter).
   * Returns the player dot; villager/enemy dot pools are stored on fields.
   */
  private buildMinimap(): Rectangle {
    const map = new Ellipse('minimap');
    map.width = `${MINIMAP_DIAMETER_PX}px`;
    map.height = `${MINIMAP_DIAMETER_PX}px`;
    map.background = '#0a140aaa';
    map.color = '#ffffff88';
    map.thickness = 2;
    map.isHitTestVisible = false;
    this.place(map, 'right', 'top', '-2%', '9%');
    this.ui.addControl(map);

    const makeDot = (name: string, sizePx: number, color: string): Ellipse => {
      const dot = new Ellipse(name);
      dot.width = `${sizePx}px`;
      dot.height = `${sizePx}px`;
      dot.background = color;
      dot.thickness = 0;
      dot.isVisible = false;
      map.addControl(dot);
      return dot;
    };

    for (let i = 0; i < VILLAGER_COUNT; i++) {
      this.minimapVillagerDots.push(makeDot(`mmv_${i}`, 4, '#f2d030'));
    }
    for (let i = 0; i < PREDATOR_COUNT + 1; i++) {
      this.minimapEnemyDots.push(makeDot(`mme_${i}`, 6, '#ff3020'));
    }
    // Player marker: a narrow rectangle works as a heading arrow (rotated to
    // the camera yaw every update).
    const playerMarker = new Rectangle('mmPlayer');
    playerMarker.width = '5px';
    playerMarker.height = '12px';
    playerMarker.background = '#ffffff';
    playerMarker.thickness = 0;
    map.addControl(playerMarker);
    return playerMarker;
  }

  /** World → minimap: level start at the bottom, temple at the top. */
  private placeMinimapDot(dot: Control, worldPos: Vector3): void {
    const nx = Math.max(-1.15, Math.min(1.15, worldPos.x / CORRIDOR_HALF_WIDTH));
    const nz = Math.max(0, Math.min(1, worldPos.z / ZONE3_END));
    dot.left = `${Math.round(nx * MINIMAP_HALF_WIDTH_PX)}px`;
    dot.top = `${Math.round(MINIMAP_HALF_HEIGHT_PX - nz * MINIMAP_HALF_HEIGHT_PX * 2)}px`;
  }

  private makeText(
    name: string,
    color: string,
    hAlign: 'left' | 'right' | 'center',
    vAlign: 'top' | 'bottom',
    left: string,
    top: string
  ): TextBlock {
    const text = new TextBlock(name, '');
    text.color = color;
    text.fontSize = 18;
    text.resizeToFit = true;
    text.outlineColor = '#000000';
    text.outlineWidth = 3;
    this.place(text, hAlign, vAlign, left, top);
    this.ui.addControl(text);
    return text;
  }

  /**
   * Positions a control using edge-relative offsets, mirroring the layout
   * table in the spec ("Left: 2%, Bottom: 5%" etc.). Offsets away from the
   * right/bottom edges must be negative in Babylon GUI, hence callers pass
   * "-2%" style values for those edges.
   */
  private place(
    control: Control,
    hAlign: 'left' | 'right' | 'center',
    vAlign: 'top' | 'bottom',
    left: string,
    top: string
  ): void {
    control.horizontalAlignment =
      hAlign === 'left'
        ? Control.HORIZONTAL_ALIGNMENT_LEFT
        : hAlign === 'right'
          ? Control.HORIZONTAL_ALIGNMENT_RIGHT
          : Control.HORIZONTAL_ALIGNMENT_CENTER;
    control.verticalAlignment =
      vAlign === 'top' ? Control.VERTICAL_ALIGNMENT_TOP : Control.VERTICAL_ALIGNMENT_BOTTOM;
    control.left = left;
    control.top = top;
  }
}
