export type CultivarId =
  | "lunaria-prateada"
  | "lunaria-dourada"
  | "braseira-rubra"
  | "braseira-azul"
  | "braseira-dourada";

export type RecipeId = "R1" | "R2" | "R3";

export type SpeciesId = "lunaria" | "braseira";

export type VisualTrait =
  | "luminescente"
  | "listrado"
  | "pontilhado"
  | "ondulado"
  | "iridescente";

export type PlantStage =
  | "seed"
  | "sprout"
  | "developing"
  | "blooming";

export interface Position {
  row: number;
  column: number;
}

export interface CultivarDefinition {
  id: CultivarId;
  name: string;
  speciesId: SpeciesId;
  trait: VisualTrait;
  initiallyDiscovered: boolean;
}

export interface DiscoveryRecipe {
  id: RecipeId;
  ingredients: readonly [CultivarId, CultivarId];
  result: CultivarId;
  description: string;
}

export interface Plant {
  id: string;
  cultivarId: CultivarId;
  position: Position;
  plantedAt: number;
  bloomsAt: number;
  wateredAt: number | null;
}

export interface ArmedPair {
  recipeId: RecipeId;
  plantIds: readonly [string, string];
  armedAt: number;
}

export interface GameState {
  saveVersion: 1;
  inventory: Record<CultivarId, number>;
  discoveredCultivarIds: CultivarId[];
  resolvedRecipeIds: RecipeId[];
  plants: Plant[];
  armedPairs: ArmedPair[];
}