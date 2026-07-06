import { Observable, Ray, Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
import {
  CAMERA_ANGULAR_SENSIBILITY,
  CAMERA_INERTIA,
  CAMERA_MAX_Z,
  CROUCH_ELLIPSOID_Y,
  CROUCH_SPEED_MULTIPLIER,
  GROUND_CHECK_DISTANCE,
  JUMP_IMPULSE_SCALE,
  PLAYER_JUMP_FORCE,
  PLAYER_MAX_HP,
  PLAYER_SPRINT_SPEED,
  PLAYER_START_POSITION,
  PLAYER_WALK_SPEED,
} from '../constants';
import type { IDamageable, IMeshMetadata } from '../types';
import type { InputManager } from '../systems/InputManager';
import type { AssetLoader } from '../utils/AssetLoader';
import { WeaponManager } from '../weapons/WeaponManager';

/**
 * First-person player: owns the UniversalCamera (which doubles as the player's
 * body via its collision ellipsoid), health, and movement tuning. Weapons are
 * attached in a later build step via WeaponManager.
 */
export class Player implements IDamageable {
  readonly camera: UniversalCamera;
  readonly weaponManager: WeaponManager;
  hp: number = PLAYER_MAX_HP;
  readonly maxHp: number = PLAYER_MAX_HP;
  readonly onHealthChanged = new Observable<number>();
  readonly onCrouchChanged = new Observable<boolean>();

  // Pre-allocated ray for grounded checks (Rule 6: no `new` in hot paths).
  private readonly groundRay = new Ray(Vector3.Zero(), Vector3.Down(), GROUND_CHECK_DISTANCE);
  private readonly requestPointerLock: () => void;

  constructor(
    private readonly scene: Scene,
    private readonly canvas: HTMLCanvasElement,
    private readonly input: InputManager,
    assets?: AssetLoader
  ) {
    this.camera = new UniversalCamera('playerCamera', PLAYER_START_POSITION.clone(), scene);
    this.camera.setTarget(new Vector3(0, 2, 10)); // Face down the corridor (+Z)
    this.camera.attachControl(canvas, true);
    this.camera.keysUp = [87, 38]; // W, ArrowUp
    this.camera.keysDown = [83, 40]; // S, ArrowDown
    this.camera.keysLeft = [65, 37]; // A, ArrowLeft
    this.camera.keysRight = [68, 39]; // D, ArrowRight
    this.camera.speed = PLAYER_WALK_SPEED;
    this.camera.angularSensibility = CAMERA_ANGULAR_SENSIBILITY;
    this.camera.inertia = CAMERA_INERTIA;
    this.camera.minZ = 0.1;
    this.camera.maxZ = CAMERA_MAX_Z;

    // The camera IS the player's physical body: the ellipsoid gives it volume
    // so it cannot pass through terrain, ruins, or the invisible corridor walls.
    this.camera.checkCollisions = true;
    this.camera.applyGravity = true;
    this.camera.ellipsoid = new Vector3(0.5, 1.0, 0.5);

    // Pointer Lock engages on the first canvas click (releases with Escape).
    this.requestPointerLock = () => {
      if (document.pointerLockElement !== canvas) canvas.requestPointerLock();
    };
    canvas.addEventListener('click', this.requestPointerLock);

    this.weaponManager = new WeaponManager(scene, this.camera, assets);

    input.onJumpPressed.add(() => this.jump());
    input.onWeaponSwitch.add(() => this.weaponManager.switchWeapon());
    input.onPrimaryAction.add(() => this.weaponManager.primaryAction());
    input.onSecondaryAction.add(() => this.weaponManager.secondaryAction());
    input.onCrouchToggle.add(() => this.toggleCrouch());
  }

  private crouched = false;

  /** Crouched players are slower but harder for predators to detect. */
  get isCrouched(): boolean {
    return this.crouched;
  }

  /**
   * Crouch shrinks the collision ellipsoid; gravity then settles the camera
   * to the lower eye height on its own. Standing back up lifts the camera by
   * the ellipsoid growth so it never starts a frame intersecting the ground.
   */
  toggleCrouch(): void {
    this.crouched = !this.crouched;
    const heightDelta = (1.0 - CROUCH_ELLIPSOID_Y) * 2;
    if (this.crouched) {
      this.camera.ellipsoid.y = CROUCH_ELLIPSOID_Y;
      // Lower the eye immediately — camera gravity only kicks in on movement,
      // so a stationary crouch would otherwise leave the eye at full height.
      this.camera.position.y -= heightDelta;
    } else {
      this.camera.ellipsoid.y = 1.0;
      this.camera.position.y += heightDelta;
    }
    this.onCrouchChanged.notifyObservers(this.crouched);
  }

  /**
   * Per-frame update. Sprint is applied by swapping the camera speed rather
   * than scaling input, so Babylon's own dt-normalized movement keeps working.
   */
  update(deltaTime: number): void {
    // Crouching overrides sprint: you can't sneak at a dead run.
    if (this.crouched) {
      this.camera.speed = PLAYER_WALK_SPEED * CROUCH_SPEED_MULTIPLIER;
    } else {
      this.camera.speed = this.input.isSprinting ? PLAYER_SPRINT_SPEED : PLAYER_WALK_SPEED;
    }
    this.weaponManager.update(deltaTime);
  }

  takeDamage(amount: number): void {
    if (!this.isAlive()) return;
    this.hp = Math.max(0, this.hp - amount);
    this.onHealthChanged.notifyObservers(this.hp);
  }

  isAlive(): boolean {
    return this.hp > 0;
  }

  dispose(): void {
    this.canvas.removeEventListener('click', this.requestPointerLock);
    this.camera.dispose();
  }

  /**
   * Jump injects an upward impulse into cameraDirection; the camera's inertia
   * decay plus scene gravity turn that single impulse into a smooth arc.
   * Grounded is verified with a downward ray so mid-air re-jumps are impossible.
   */
  private jump(): void {
    if (!this.isGrounded()) return;
    this.camera.cameraDirection.y += PLAYER_JUMP_FORCE * JUMP_IMPULSE_SCALE * 0.1;
  }

  private isGrounded(): boolean {
    this.groundRay.origin.copyFrom(this.camera.position);
    const hit = this.scene.pickWithRay(this.groundRay, (mesh) => {
      const meta = mesh.metadata as IMeshMetadata | null;
      return mesh.checkCollisions && meta?.isObstacle === true;
    });
    return hit?.hit === true && hit.distance <= GROUND_CHECK_DISTANCE;
  }
}
