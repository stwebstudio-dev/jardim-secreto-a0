import type {
  CultivarDefinition,
  CultivarId,
  DiscoveryRecipe,
  RecipeId,
} from "./types";

export const GARDEN_SIZE = 4;

export const MAX_ACTIVE_PLANTS = 3;

export const GROWTH_DURATION_MS = 120_000;

export const SPROUT_AT_MS = 15_000;

export const DEVELOPING_AT_MS = 60_000;

export const WATERING_REDUCTION = 0.25;

export const INITIAL_INVENTORY: Record<CultivarId, number> = {
  "lunaria-prateada": 2,
  "lunaria-dourada": 0,
  "braseira-rubra": 2,
  "braseira-azul": 0,
  "braseira-dourada": 0,
};

export const CULTIVARS: Record<CultivarId, CultivarDefinition> = {
  "lunaria-prateada": {
    id: "lunaria-prateada",
    name: "Lunária Prateada",
    speciesId: "lunaria",
    trait: "luminescente",
    initiallyDiscovered: true,
  },

  "lunaria-dourada": {
    id: "lunaria-dourada",
    name: "Lunária Dourada",
    speciesId: "lunaria",
    trait: "listrado",
    initiallyDiscovered: false,
  },

  "braseira-rubra": {
    id: "braseira-rubra",
    name: "Braseira Rubra",
    speciesId: "braseira",
    trait: "pontilhado",
    initiallyDiscovered: true,
  },

  "braseira-azul": {
    id: "braseira-azul",
    name: "Braseira Azul",
    speciesId: "braseira",
    trait: "ondulado",
    initiallyDiscovered: false,
  },

  "braseira-dourada": {
    id: "braseira-dourada",
    name: "Braseira Dourada",
    speciesId: "braseira",
    trait: "iridescente",
    initiallyDiscovered: false,
  },
};

export const RECIPES: Record<RecipeId, DiscoveryRecipe> = {
  R1: {
    id: "R1",
    ingredients: ["lunaria-prateada", "braseira-rubra"],
    result: "lunaria-dourada",
    description: "Lunária Prateada + Braseira Rubra",
  },

  R2: {
    id: "R2",
    ingredients: ["lunaria-dourada", "braseira-rubra"],
    result: "braseira-azul",
    description: "Lunária Dourada + Braseira Rubra",
  },

  R3: {
    id: "R3",
    ingredients: ["braseira-azul", "lunaria-dourada"],
    result: "braseira-dourada",
    description: "Braseira Azul + Lunária Dourada",
  },
};

export const INITIAL_DISCOVERED_CULTIVARS: CultivarId[] = [
  "lunaria-prateada",
  "braseira-rubra",
];