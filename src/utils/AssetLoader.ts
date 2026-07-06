import {
  AssetContainer,
  InstantiatedEntries,
  LoadAssetContainerAsync,
  Scene,
} from '@babylonjs/core';
// Side-effect import: registers the .gltf/.glb file loader plugin.
import '@babylonjs/loaders/glTF';

/**
 * Central async GLTF loading. Each asset is loaded ONCE into an
 * AssetContainer; entities then instantiate cheap copies (instances share
 * geometry, and every instantiation gets its own AnimationGroups so
 * characters animate independently). Every load is fail-soft: a missing or
 * corrupt file logs an error and the caller falls back to its placeholder
 * primitive, so the game always boots.
 */
export class AssetLoader {
  private readonly containers = new Map<string, AssetContainer>();

  constructor(private readonly scene: Scene) {}

  /** Loads one GLB/GLTF into a container. Returns null on failure. */
  async load(name: string, url: string): Promise<AssetContainer | null> {
    try {
      const container = await LoadAssetContainerAsync(url, this.scene);
      this.containers.set(name, container);
      return container;
    } catch (error) {
      console.error(`AssetLoader: failed to load "${name}" from ${url} — using placeholder`, error);
      return null;
    }
  }

  /** Loads many assets in parallel; failures are logged, not thrown. */
  async loadAll(manifest: Record<string, string>): Promise<void> {
    await Promise.all(Object.entries(manifest).map(([name, url]) => this.load(name, url)));
  }

  has(name: string): boolean {
    return this.containers.has(name);
  }

  /**
   * Creates a scene copy of a loaded asset. Meshes become instances where
   * possible (shared geometry/materials); AnimationGroups are duplicated so
   * this copy animates independently of its siblings.
   */
  instantiate(name: string, instanceName: string): InstantiatedEntries | null {
    const container = this.containers.get(name);
    if (!container) return null;
    return container.instantiateModelsToScene((sourceName) => `${instanceName}_${sourceName}`);
  }

  dispose(): void {
    for (const container of this.containers.values()) container.dispose();
    this.containers.clear();
  }
}

/** Every external asset the game uses. All CC0 (KayKit, Kenney, PolyHaven). */
export const ASSET_MANIFEST: Record<string, string> = {
  // Predators (KayKit Skeletons — animated)
  predator_warrior: 'assets/models/predators/Skeleton_Warrior.glb',
  predator_minion: 'assets/models/predators/Skeleton_Minion.glb',
  predator_rogue: 'assets/models/predators/Skeleton_Rogue.glb',
  predator_mage: 'assets/models/predators/Skeleton_Mage.glb',
  // Villagers (KayKit Adventurers — animated)
  villager_knight: 'assets/models/villagers/Knight.glb',
  villager_mage: 'assets/models/villagers/Mage.glb',
  villager_rogue: 'assets/models/villagers/Rogue.glb',
  villager_barbarian: 'assets/models/villagers/Barbarian.glb',
  // Weapon
  axe: 'assets/models/weapons/axe_1handed.gltf',
  // Decorative ruin props (KayKit Dungeon Remastered)
  ruin_pillar: 'assets/models/ruins/pillar.glb',
  ruin_pillar_decorated: 'assets/models/ruins/pillar_decorated.glb',
  ruin_column: 'assets/models/ruins/column.glb',
  ruin_wall: 'assets/models/ruins/wall.glb',
  ruin_wall_broken: 'assets/models/ruins/wall_broken.glb',
  ruin_wall_arched: 'assets/models/ruins/wall_arched.glb',
  ruin_stairs: 'assets/models/ruins/stairs.glb',
  // Vegetation (Kenney Nature Kit)
  tree_palm: 'assets/models/nature/tree_palm.glb',
  tree_palm_bend: 'assets/models/nature/tree_palmBend.glb',
  tree_palm_tall: 'assets/models/nature/tree_palmTall.glb',
  tree_palm_detailed: 'assets/models/nature/tree_palmDetailedTall.glb',
  tree_oak: 'assets/models/nature/tree_oak.glb',
  tree_default: 'assets/models/nature/tree_default.glb',
  tree_detailed: 'assets/models/nature/tree_detailed.glb',
  tree_fat: 'assets/models/nature/tree_fat.glb',
  bush: 'assets/models/nature/plant_bush.glb',
  bush_detailed: 'assets/models/nature/plant_bushDetailed.glb',
  bush_large: 'assets/models/nature/plant_bushLarge.glb',
  plant_tall: 'assets/models/nature/plant_flatTall.glb',
  grass_large: 'assets/models/nature/grass_large.glb',
  rock_large_a: 'assets/models/nature/rock_largeA.glb',
  rock_large_c: 'assets/models/nature/rock_largeC.glb',
  rock_small: 'assets/models/nature/rock_smallA.glb',
  rock_tall: 'assets/models/nature/rock_tallB.glb',
  flower_red: 'assets/models/nature/flower_redA.glb',
  flower_yellow: 'assets/models/nature/flower_yellowA.glb',
  mushroom: 'assets/models/nature/mushroom_red.glb',
};
