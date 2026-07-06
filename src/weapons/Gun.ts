import {
  Color3,
  MeshBuilder,
  Observable,
  Scene,
  StandardMaterial,
  TransformNode,
  UniversalCamera,
  Vector3,
} from '@babylonjs/core';
import {
  GUN_DAMAGE,
  GUN_FIRE_RATE_MS,
  GUN_MAX_AMMO,
  GUN_REPLENISH_INTERVAL_SEC,
} from '../constants';
import { WeaponType } from '../types';
import type { IDamageable, IHittable, IMeshMetadata, IWeapon } from '../types';

/**
 * The assault rifle: hitscan raycast fire with a finite magazine that refills
 * automatically every 5 minutes. There are no ammo pickups by design — the
 * replenish timer is the resource-management mechanic.
 */
export class Gun implements IWeapon {
  readonly weaponType: WeaponType.GUN = WeaponType.GUN;
  ammo: number = GUN_MAX_AMMO;
  readonly maxAmmo: number = GUN_MAX_AMMO;
  replenishTimer: number = GUN_REPLENISH_INTERVAL_SEC;

  readonly onAmmoChanged = new Observable<{ ammo: number; maxAmmo: number }>();
  readonly onReplenishTimerChanged = new Observable<number>();

  private lastFireTime = 0;
  // Tracks the last whole second broadcast so the HUD only re-renders the
  // timer once per second instead of every frame (Rule 3).
  private lastNotifiedSecond = GUN_REPLENISH_INTERVAL_SEC;

  // First-person viewmodel (placeholder primitives until soldier.glb arrives).
  private readonly viewModel: TransformNode;
  private readonly viewModelBasePosition = new Vector3(0.28, -0.24, 0.85);
  private recoil = 0;

  constructor(
    private readonly scene: Scene,
    private readonly camera: UniversalCamera
  ) {
    this.viewModel = this.buildViewModel();
    this.viewModel.setEnabled(false);
  }

  /** Semi-automatic: one shot per click, rate-limited by GUN_FIRE_RATE_MS. */
  primaryAction(): void {
    const now = performance.now();
    if (now - this.lastFireTime < GUN_FIRE_RATE_MS) return;
    this.lastFireTime = now;
    this.fire();
  }

  /** The gun has no secondary mode; the interface slot belongs to the axe throw. */
  secondaryAction(): void {}

  equip(): void {
    this.viewModel.setEnabled(true);
  }

  unequip(): void {
    this.viewModel.setEnabled(false);
  }

  /** Counts the replenish timer down in real time, refilling ammo at zero. */
  update(deltaTime: number): void {
    // Recoil recovery: the viewmodel kicks back on fire and eases home.
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - deltaTime * 0.6);
      this.viewModel.position.z = this.viewModelBasePosition.z - this.recoil;
      this.viewModel.rotation.x = -this.recoil * 1.5;
    }

    this.replenishTimer -= deltaTime;
    if (this.replenishTimer <= 0) {
      this.replenishAmmo();
      return;
    }
    const second = Math.ceil(this.replenishTimer);
    if (second !== this.lastNotifiedSecond) {
      this.lastNotifiedSecond = second;
      this.onReplenishTimerChanged.notifyObservers(second);
    }
  }

  private fire(): void {
    if (this.ammo <= 0) {
      // Notify anyway so the HUD can flash the empty magazine.
      this.onAmmoChanged.notifyObservers({ ammo: 0, maxAmmo: this.maxAmmo });
      return;
    }

    const ray = this.camera.getForwardRay(500);
    const hit = this.scene.pickWithRay(
      ray,
      (mesh) => (mesh.metadata as IMeshMetadata | null)?.isEnemy === true
    );

    if (hit?.hit && hit.pickedMesh) {
      const target = (hit.pickedMesh.metadata as IMeshMetadata).entityRef as
        | (IDamageable & Partial<IHittable>)
        | undefined;
      // Location-aware damage when the target supports it (headshots).
      if (target?.takeHit && hit.pickedPoint) {
        target.takeHit(GUN_DAMAGE, hit.pickedPoint);
      } else {
        target?.takeDamage(GUN_DAMAGE);
      }
    }

    this.ammo--;
    this.recoil = 0.08; // Viewmodel kick, recovered in update()
    this.onAmmoChanged.notifyObservers({ ammo: this.ammo, maxAmmo: this.maxAmmo });
  }

  /**
   * Blocky placeholder rifle parented to the camera (lower right, classic FPS
   * framing). Replaced by soldier.glb FPS arms in the asset step.
   */
  private buildViewModel(): TransformNode {
    const root = new TransformNode('gun_viewmodel', this.scene);
    root.parent = this.camera;
    root.position = this.viewModelBasePosition.clone();

    const bodyMat = new StandardMaterial('gunBodyMat', this.scene);
    bodyMat.diffuseColor = new Color3(0.12, 0.12, 0.14); // Gunmetal
    bodyMat.specularColor = new Color3(0.15, 0.15, 0.15);
    const gripMat = new StandardMaterial('gunGripMat', this.scene);
    gripMat.diffuseColor = new Color3(0.22, 0.18, 0.12); // Polymer brown
    gripMat.specularColor = Color3.Black();

    const parts: { name: string; size: [number, number, number]; pos: [number, number, number]; mat: StandardMaterial }[] = [
      { name: 'gun_body', size: [0.06, 0.09, 0.38], pos: [0, 0, 0], mat: bodyMat },
      { name: 'gun_barrel', size: [0.03, 0.03, 0.28], pos: [0, 0.02, 0.32], mat: bodyMat },
      { name: 'gun_sight', size: [0.02, 0.04, 0.06], pos: [0, 0.065, 0.05], mat: bodyMat },
      { name: 'gun_mag', size: [0.045, 0.14, 0.07], pos: [0, -0.1, 0.06], mat: gripMat },
      { name: 'gun_grip', size: [0.04, 0.12, 0.05], pos: [0, -0.1, -0.12], mat: gripMat },
      { name: 'gun_stock', size: [0.05, 0.07, 0.16], pos: [0, -0.01, -0.26], mat: gripMat },
    ];
    for (const { name, size, pos, mat } of parts) {
      const box = MeshBuilder.CreateBox(
        name,
        { width: size[0], height: size[1], depth: size[2] },
        this.scene
      );
      box.parent = root;
      box.position.set(pos[0], pos[1], pos[2]);
      box.material = mat;
      box.isPickable = false;
    }
    return root;
  }

  private replenishAmmo(): void {
    this.ammo = this.maxAmmo;
    this.replenishTimer = GUN_REPLENISH_INTERVAL_SEC;
    this.lastNotifiedSecond = GUN_REPLENISH_INTERVAL_SEC;
    this.onAmmoChanged.notifyObservers({ ammo: this.ammo, maxAmmo: this.maxAmmo });
    this.onReplenishTimerChanged.notifyObservers(this.replenishTimer);
  }
}
