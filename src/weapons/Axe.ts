import {
  Color3,
  Mesh,
  MeshBuilder,
  PhysicsAggregate,
  PhysicsMotionType,
  PhysicsShapeType,
  Scene,
  StandardMaterial,
  TransformNode,
  UniversalCamera,
  Vector3,
} from '@babylonjs/core';
import {
  AXE_MELEE_DAMAGE,
  AXE_MELEE_RANGE,
  AXE_THROW_DAMAGE,
  AXE_THROW_FORCE,
} from '../constants';
import { WeaponType } from '../types';
import type { IDamageable, IMeshMetadata, IWeapon } from '../types';
import type { AssetLoader } from '../utils/AssetLoader';

/** Impact radius for the thrown axe against enemy meshes, in units. */
const THROW_HIT_RADIUS = 1.5;
/** The player can pick a landed axe back up within this distance, in units. */
const RETRIEVE_RANGE = 2.5;
/** Safety net: an axe that somehow never registers a collision lands anyway. */
const MAX_FLIGHT_TIME_SEC = 10;
/** Melee swing animation length; doubles as the swing cooldown. */
const SWING_DURATION_SEC = 0.3;
/** Resting tilt of the first-person axe viewmodel (radians). */
const VIEWMODEL_BASE_TILT_X = 0.3;
/** KayKit's axe is sized for character hands; shrink it for FP framing. */
const GLB_VIEWMODEL_SCALE = 0.3;
const GLB_THROWN_SCALE = 0.6;

/**
 * The combat axe: high-damage melee swing (primary) and a physics-driven
 * throw (secondary). Only one axe exists — while it is in flight or on the
 * ground the player has no melee option until they walk over and retrieve it,
 * which is the tactical trade-off the PRD wants.
 */
export class Axe implements IWeapon {
  readonly weaponType: WeaponType.AXE = WeaponType.AXE;
  isThrown = false;
  thrownMesh: Mesh | null = null;

  private thrownAggregate: PhysicsAggregate | null = null;
  private flightTime = 0;
  private hasLanded = false;
  private hasHitEnemy = false;
  private readonly template: Mesh;

  // First-person viewmodel (KayKit GLB when loaded, primitives otherwise).
  private readonly viewModel: TransformNode;
  private thrownVisual: TransformNode | null = null;
  private equipped = false;
  private swingTime = 0;

  constructor(
    private readonly scene: Scene,
    private readonly camera: UniversalCamera,
    private readonly assets?: AssetLoader
  ) {
    // Throwable axe mesh: always the primitive (it is the physics body and
    // hit proxy). With a GLB available it stays invisible and carries the
    // visual model as a child; without, it IS the visual.
    this.template = this.buildAxeMesh('axe_model');
    this.template.isVisible = false;
    this.template.getChildMeshes().forEach((m) => (m.isVisible = false));
    this.template.isPickable = false;

    this.viewModel = this.buildViewModel();
    this.viewModel.setEnabled(false);
  }

  private get hasAxeModel(): boolean {
    return this.assets?.has('axe') === true;
  }

  /** Instantiates the GLB axe under a parent node; returns null if missing. */
  private attachAxeModel(name: string, parent: TransformNode, scale: number): TransformNode | null {
    if (!this.assets) return null;
    const entries = this.assets.instantiate('axe', name);
    if (!entries || entries.rootNodes.length === 0) return null;
    const root = entries.rootNodes[0] as TransformNode;
    root.parent = parent;
    root.rotationQuaternion = null;
    root.position.setAll(0);
    root.scaling.setAll(scale);
    root.getChildMeshes().forEach((m) => (m.isPickable = false));
    return root;
  }

  /** Melee swing — unavailable while the axe is in flight or on the ground. */
  primaryAction(): void {
    if (this.isThrown) return;
    if (this.swingTime > 0) return; // Swing animation doubles as the cooldown
    this.swingTime = 1e-6;
    this.meleeSwing();
  }

  secondaryAction(): void {
    this.throwAxe();
  }

  equip(): void {
    this.equipped = true;
    this.refreshViewModel();
  }

  unequip(): void {
    this.equipped = false;
    this.refreshViewModel();
  }

  /** Handles the thrown axe's lifecycle: in-flight hits, landing, retrieval. */
  update(deltaTime: number): void {
    // Swing animation: a chopping arc driven by a half-sine, then reset.
    if (this.swingTime > 0) {
      this.swingTime += deltaTime;
      const progress = Math.min(this.swingTime / SWING_DURATION_SEC, 1);
      this.viewModel.rotation.x = VIEWMODEL_BASE_TILT_X + Math.sin(progress * Math.PI) * 1.2;
      if (progress >= 1) {
        this.swingTime = 0;
        this.viewModel.rotation.x = VIEWMODEL_BASE_TILT_X;
      }
    }

    if (!this.isThrown || !this.thrownMesh) return;
    this.flightTime += deltaTime;

    if (!this.hasHitEnemy) this.checkEnemyImpact();

    if (!this.hasLanded && this.flightTime > MAX_FLIGHT_TIME_SEC) this.land();

    if (this.hasLanded) {
      const dist = Vector3.Distance(this.camera.position, this.thrownMesh.position);
      if (dist < RETRIEVE_RANGE) this.retrieveAxe();
    }
  }

  private meleeSwing(): void {
    const ray = this.camera.getForwardRay(AXE_MELEE_RANGE);
    const hit = this.scene.pickWithRay(
      ray,
      (mesh) => (mesh.metadata as IMeshMetadata | null)?.isEnemy === true
    );
    if (hit?.hit && hit.pickedMesh) {
      const target = (hit.pickedMesh.metadata as IMeshMetadata).entityRef as
        | IDamageable
        | undefined;
      target?.takeDamage(AXE_MELEE_DAMAGE);
    }
  }

  private throwAxe(): void {
    if (this.isThrown) return; // Can't throw if already in flight
    if (!this.scene.getPhysicsEngine()) {
      console.warn('Axe throw unavailable: physics engine not initialized');
      return;
    }

    this.isThrown = true;
    this.flightTime = 0;
    this.hasLanded = false;
    this.hasHitEnemy = false;
    this.refreshViewModel(); // The axe leaves the player's hand

    const direction = this.camera.getForwardRay().direction;
    const axeMesh = this.template.clone('thrown_axe');
    // Spawn slightly ahead of the camera so the body never overlaps the player.
    axeMesh.position = this.camera.position.add(direction.scale(1));
    axeMesh.isPickable = false;
    axeMesh.metadata = { isAxe: true } satisfies IMeshMetadata;
    if (this.hasAxeModel) {
      // Primitive stays invisible as the physics proxy; GLB rides on it.
      this.thrownVisual = this.attachAxeModel('thrown_axe_visual', axeMesh, GLB_THROWN_SCALE);
    }
    if (!this.thrownVisual) {
      axeMesh.isVisible = true;
      axeMesh.getChildMeshes().forEach((m) => (m.isVisible = true));
    }
    this.thrownMesh = axeMesh;

    this.thrownAggregate = new PhysicsAggregate(
      axeMesh,
      PhysicsShapeType.SPHERE,
      { mass: 1, restitution: 0.2 },
      this.scene
    );
    this.thrownAggregate.body.applyImpulse(
      direction.scale(AXE_THROW_FORCE),
      axeMesh.getAbsolutePosition()
    );

    // An axe sticks where it hits instead of bouncing/rolling (the sphere
    // shape would otherwise roll far past where the player saw it "land").
    // First physics contact freezes the body in place.
    this.thrownAggregate.body.setCollisionCallbackEnabled(true);
    const collisionObserver = this.thrownAggregate.body.getCollisionObservable().add(() => {
      this.thrownAggregate?.body.getCollisionObservable().remove(collisionObserver);
      this.land();
    });
  }

  /** Freezes the thrown axe at its current spot, making it retrievable. */
  private land(): void {
    if (this.hasLanded) return;
    this.hasLanded = true;
    this.thrownAggregate?.body.setMotionType(PhysicsMotionType.STATIC);
  }

  /**
   * Proximity-based impact instead of physics triggers: enemies are capsule
   * meshes tagged `isEnemy`, so a radius check per frame is cheaper and more
   * reliable than intersection events on a fast-moving body. One hit per throw.
   */
  private checkEnemyImpact(): void {
    if (!this.thrownMesh) return;
    for (const mesh of this.scene.meshes) {
      const meta = mesh.metadata as IMeshMetadata | null;
      if (meta?.isEnemy !== true) continue;
      if (Vector3.Distance(mesh.position, this.thrownMesh.position) < THROW_HIT_RADIUS) {
        (meta.entityRef as IDamageable | undefined)?.takeDamage(AXE_THROW_DAMAGE);
        this.hasHitEnemy = true;
        return;
      }
    }
  }

  /** Picks the landed axe back up, restoring melee/throw availability. */
  private retrieveAxe(): void {
    this.thrownAggregate?.dispose();
    this.thrownAggregate = null;
    this.thrownVisual?.dispose(false, true);
    this.thrownVisual = null;
    this.thrownMesh?.dispose();
    this.thrownMesh = null;
    this.isThrown = false;
    this.refreshViewModel(); // Back in hand (if the axe is the active weapon)
  }

  /** The viewmodel is visible only while equipped AND physically in hand. */
  private refreshViewModel(): void {
    this.viewModel.setEnabled(this.equipped && !this.isThrown);
  }

  /**
   * Hatchet built from primitives: brown handle, steel head with a lighter
   * edge. Used both for the throwable world mesh and the viewmodel.
   */
  private buildAxeMesh(name: string): Mesh {
    const handleMat = new StandardMaterial(`${name}_handleMat`, this.scene);
    handleMat.diffuseColor = new Color3(0.4, 0.26, 0.13); // Wood
    handleMat.specularColor = Color3.Black();
    const headMat = new StandardMaterial(`${name}_headMat`, this.scene);
    headMat.diffuseColor = new Color3(0.55, 0.57, 0.6); // Steel
    headMat.specularColor = new Color3(0.4, 0.4, 0.4);

    const handle = MeshBuilder.CreateBox(
      name,
      { width: 0.045, height: 0.6, depth: 0.045 },
      this.scene
    );
    handle.material = handleMat;

    const head = MeshBuilder.CreateBox(
      `${name}_head`,
      { width: 0.22, height: 0.14, depth: 0.04 },
      this.scene
    );
    head.parent = handle;
    head.position.set(0.07, 0.24, 0);
    head.material = headMat;

    const edge = MeshBuilder.CreateBox(
      `${name}_edge`,
      { width: 0.04, height: 0.16, depth: 0.035 },
      this.scene
    );
    edge.parent = handle;
    edge.position.set(0.19, 0.24, 0);
    edge.material = headMat;

    return handle;
  }

  /** First-person axe held lower-right, tilted ready to chop. */
  private buildViewModel(): TransformNode {
    const root = new TransformNode('axe_viewmodel', this.scene);
    root.parent = this.camera;
    root.position = new Vector3(0.38, -0.38, 0.85);
    root.rotation.x = VIEWMODEL_BASE_TILT_X;
    root.rotation.z = -0.15;

    const glb = this.attachAxeModel('axe_viewmodel_glb', root, GLB_VIEWMODEL_SCALE);
    if (glb) {
      glb.rotation.y = Math.PI / 2; // Blade forward, not facing the camera
      return root;
    }

    const axe = this.buildAxeMesh('axe_viewmodel_mesh');
    axe.parent = root;
    axe.isPickable = false;
    axe.getChildMeshes().forEach((m) => (m.isPickable = false));
    return root;
  }
}
