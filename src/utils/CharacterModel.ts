import type {
  AbstractMesh,
  AnimationGroup,
  InstantiatedEntries,
  StandardMaterial,
  TransformNode,
} from '@babylonjs/core';
import { Color3, PBRMaterial } from '@babylonjs/core';
import type { AssetLoader } from './AssetLoader';

/** The five logical animations the game drives; mapped to clip names by regex. */
export type CharacterAnim = 'idle' | 'walk' | 'run' | 'attack' | 'death';

// Matched in order against the GLB's animation clip names (KayKit uses names
// like "Idle", "Walking_A", "Running_A", "1H_Melee_Attack_Chop", "Death_A").
const ANIM_PATTERNS: [CharacterAnim, RegExp][] = [
  ['idle', /idle/i],
  ['walk', /walk/i],
  ['run', /run|jog|sprint/i],
  ['attack', /attack|melee|chop|slice|stab|punch/i],
  ['death', /death|die/i],
];

/**
 * Wraps one instantiated GLB character: parents it to an (invisible) hitbox
 * mesh, maps its animation clips to the game's five logical animations, and
 * clones its materials so per-entity effects (hit flash, boss tint) never
 * bleed onto siblings that share the same source asset.
 */
export class CharacterModel {
  readonly root: TransformNode;
  /** This instance's private material copies (safe to tint/flash). */
  readonly materials: (PBRMaterial | StandardMaterial)[] = [];

  private readonly anims = new Map<CharacterAnim, AnimationGroup>();
  private readonly allGroups: AnimationGroup[];
  private current: CharacterAnim | null = null;
  private paused = false;

  /** Returns null if the asset never loaded — caller keeps its placeholder. */
  static tryCreate(
    assets: AssetLoader,
    assetName: string,
    instanceName: string,
    parent: AbstractMesh,
    scale: number,
    yOffset: number
  ): CharacterModel | null {
    const entries = assets.instantiate(assetName, instanceName);
    if (!entries || entries.rootNodes.length === 0) return null;
    return new CharacterModel(entries, parent, scale, yOffset);
  }

  private constructor(
    entries: InstantiatedEntries,
    parent: AbstractMesh,
    scale: number,
    yOffset: number
  ) {
    this.root = entries.rootNodes[0] as TransformNode;
    this.root.parent = parent;
    this.root.position.setAll(0);
    this.root.position.y = yOffset;
    this.root.scaling.setAll(scale);
    // GLTF roots import with a 180° flip in Babylon's left-handed scene;
    // undo it so the model faces the same +Z the AI steering faces.
    this.root.rotationQuaternion = null;
    this.root.rotation.set(0, Math.PI, 0);

    // KayKit characters ship ~80 clips each; the game drives five. Disposing
    // the rest matters at scale: 60 characters × 75 unused clips is thousands
    // of orphaned AnimationGroups otherwise.
    for (const group of entries.animationGroups) group.stop();
    for (const [anim, pattern] of ANIM_PATTERNS) {
      const match = entries.animationGroups.find((g) => pattern.test(g.name));
      if (match) this.anims.set(anim, match);
    }
    const kept = new Set(this.anims.values());
    for (const group of entries.animationGroups) {
      if (!kept.has(group)) group.dispose();
    }
    this.allGroups = [...kept];

    // Weapon raycasts must hit the parent hitbox (tagged isEnemy), never the
    // visual meshes; and each entity needs private materials for effects.
    for (const mesh of this.root.getChildMeshes()) {
      mesh.isPickable = false;
      const mat = mesh.material;
      if (mat && (mat instanceof PBRMaterial || 'emissiveColor' in mat)) {
        const clone = mat.clone(`${mesh.name}_mat`) as PBRMaterial | StandardMaterial;
        mesh.material = clone;
        this.materials.push(clone);
      }
    }
  }

  /** True if the GLB contained a usable clip for this logical animation. */
  hasAnim(anim: CharacterAnim): boolean {
    return this.anims.has(anim);
  }

  /** Starts a logical animation (no-op if already playing it). */
  play(anim: CharacterAnim, loop = true): void {
    if (this.current === anim) return;
    const group = this.anims.get(anim);
    if (!group) return;
    if (this.current) this.anims.get(this.current)?.stop();
    group.start(loop, 1.0);
    this.current = anim;
  }

  /** Pauses/resumes animation ticking (used when the entity is culled). */
  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    const group = this.current ? this.anims.get(this.current) : undefined;
    if (!group) return;
    if (paused) group.pause();
    else group.play(true);
  }

  /** Sets the emissive tint on every material (pass black to clear). */
  setEmissive(r: number, g: number, b: number): void {
    for (const material of this.materials) {
      (material.emissiveColor as Color3).copyFromFloats(r, g, b);
    }
  }

  dispose(): void {
    for (const group of this.allGroups) group.dispose();
    this.root.dispose(false, true);
  }
}
