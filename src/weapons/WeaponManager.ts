import { Observable, Scene, UniversalCamera } from '@babylonjs/core';
import { WeaponType } from '../types';
import type { IWeapon } from '../types';
import type { AssetLoader } from '../utils/AssetLoader';
import { Axe } from './Axe';
import { Gun } from './Gun';

/**
 * Owns both weapons and routes player actions to whichever is active. The gun
 * keeps replenishing even while holstered (its update always runs), matching
 * the PRD's real-time ammo timer.
 */
export class WeaponManager {
  activeWeapon: WeaponType = WeaponType.GUN;
  readonly gun: Gun;
  readonly axe: Axe;
  readonly onWeaponSwitched = new Observable<WeaponType>();

  constructor(scene: Scene, camera: UniversalCamera, assets?: AssetLoader) {
    this.gun = new Gun(scene, camera);
    this.axe = new Axe(scene, camera, assets);
    this.gun.equip();
  }

  /** Toggles GUN ↔ AXE (bound to Q and the scroll wheel). */
  switchWeapon(): void {
    const current = this.active;
    current.unequip();
    this.activeWeapon = this.activeWeapon === WeaponType.GUN ? WeaponType.AXE : WeaponType.GUN;
    this.active.equip();
    this.onWeaponSwitched.notifyObservers(this.activeWeapon);
  }

  primaryAction(): void {
    this.active.primaryAction();
  }

  secondaryAction(): void {
    this.active.secondaryAction();
  }

  /** Both weapons tick every frame: gun for its timer, axe for its flight. */
  update(deltaTime: number): void {
    this.gun.update(deltaTime);
    this.axe.update(deltaTime);
  }

  private get active(): IWeapon {
    return this.activeWeapon === WeaponType.GUN ? this.gun : this.axe;
  }
}
