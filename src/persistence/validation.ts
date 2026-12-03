import { CULTIVARS, RECIPES } from "../domain/catalog";

import {
  areOrthogonallyAdjacent,
  getArmedPairKey,
} from "../domain/discovery";

import type {
  ArmedPair,
  CultivarId,
  GameState,
  RecipeId,
} from "../domain/types";

export type ValidationResult =
  | { valid: true }
  | { valid: false; reason: string };

const VALID_CULTIVAR_IDS = Object.keys(CULTIVARS) as CultivarId[];
const VALID_RECIPE_IDS = Object.keys(RECIPES) as RecipeId[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isNonNegativeInteger(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function isValidTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isValidCultivarId(value: unknown): value is CultivarId {
  return (
    typeof value === "string" &&
    VALID_CULTIVAR_IDS.some((id) => id === value)
  );
}

function isValidRecipeId(value: unknown): value is RecipeId {
  return (
    typeof value === "string" &&
    VALID_RECIPE_IDS.some((id) => id === value)
  );
}

function validateInventory(
  inventory: unknown,
): ValidationResult {
  if (!isRecord(inventory)) {
    return { valid: false, reason: "Inventário inválido." };
  }

  for (const cultivarId of VALID_CULTIVAR_IDS) {
    if (!isNonNegativeInteger(inventory[cultivarId])) {
      return {
        valid: false,
        reason: `Quantidade inválida no inventário: ${cultivarId}.`,
      };
    }
  }

  const extraKeys = Object.keys(inventory).filter(
    (key) => !isValidCultivarId(key),
  );

  if (extraKeys.length > 0) {
    return {
      valid: false,
      reason: "O inventário contém cultivares desconhecidos.",
    };
  }

  return { valid: true };
}

function validateDiscoveryConsistency(
  discovered: unknown,
  resolved: unknown,
  inventory: Record<string, unknown>,
): ValidationResult {
  if (!Array.isArray(discovered) || !Array.isArray(resolved)) {
    return {
      valid: false,
      reason: "Coleção ou receitas descobertas inválidas.",
    };
  }

  if (!discovered.every(isValidCultivarId)) {
    return {
      valid: false,
      reason: "A coleção contém cultivares desconhecidos.",
    };
  }

  if (!resolved.every(isValidRecipeId)) {
    return {
      valid: false,
      reason: "Existem receitas desconhecidas no save.",
    };
  }

  if (new Set(discovered).size !== discovered.length) {
    return {
      valid: false,
      reason: "A coleção contém cultivares duplicados.",
    };
  }

  if (new Set(resolved).size !== resolved.length) {
    return {
      valid: false,
      reason: "O save contém receitas duplicadas.",
    };
  }

    const discoveredIds = discovered as CultivarId[];

  for (const cultivarId of VALID_CULTIVAR_IDS) {
    const definition = CULTIVARS[cultivarId];
    const isDiscovered = discoveredIds.includes(cultivarId);

    if (definition.initiallyDiscovered && !isDiscovered) {
      return {
        valid: false,
        reason: `Cultivar inicial ausente da coleção: ${cultivarId}.`,
      };
    }

    if (!definition.initiallyDiscovered) {
      const recipe = Object.values(RECIPES).find(
        (item) => item.result === cultivarId,
      );

      const recipeResolved = recipe
        ? resolved.includes(recipe.id)
        : false;

      if (isDiscovered !== recipeResolved) {
        return {
          valid: false,
          reason: `Inconsistência entre coleção e receita: ${cultivarId}.`,
        };
      }
    }

    if (
      (inventory[cultivarId] as number) > 0 &&
      !isDiscovered
    ) {
      return {
        valid: false,
        reason: `Existem sementes de um cultivar não descoberto: ${cultivarId}.`,
      };
    }
  }

  return { valid: true };
}

function validatePlants(plants: unknown): ValidationResult {
  if (!Array.isArray(plants)) {
    return { valid: false, reason: "Lista de plantas inválida." };
  }

  if (plants.length > 3) {
    return {
      valid: false,
      reason: "O save ultrapassa o limite de plantas.",
    };
  }

  const plantIds = new Set<string>();
  const positions = new Set<string>();

  for (const plant of plants) {
    if (!isRecord(plant)) {
      return { valid: false, reason: "Dados de planta inválidos." };
    }

    if (
      typeof plant.id !== "string" ||
      plant.id.trim().length === 0 ||
      plantIds.has(plant.id)
    ) {
      return {
        valid: false,
        reason: "Identificador de planta inválido ou duplicado.",
      };
    }

    plantIds.add(plant.id);

    if (!isValidCultivarId(plant.cultivarId)) {
      return {
        valid: false,
        reason: "Uma planta possui cultivar desconhecido.",
      };
    }

    if (!isRecord(plant.position)) {
      return {
        valid: false,
        reason: "Posição de planta inválida.",
      };
    }

    const { row, column } = plant.position;

    if (
      !Number.isInteger(row) ||
      !Number.isInteger(column) ||
      (row as number) < 0 ||
      (row as number) > 3 ||
      (column as number) < 0 ||
      (column as number) > 3
    ) {
      return {
        valid: false,
        reason: "Uma planta está fora dos limites do jardim.",
      };
    }

    const positionKey = `${row}:${column}`;

    if (positions.has(positionKey)) {
      return {
        valid: false,
        reason: "Existem plantas na mesma posição.",
      };
    }

    positions.add(positionKey);

    if (
      !isValidTimestamp(plant.plantedAt) ||
      !isValidTimestamp(plant.bloomsAt) ||
      plant.bloomsAt < plant.plantedAt
    ) {
      return {
        valid: false,
        reason: "Datas de crescimento inválidas.",
      };
    }

    if (
      plant.wateredAt !== null &&
      (!isValidTimestamp(plant.wateredAt) ||
        plant.wateredAt < plant.plantedAt ||
        plant.wateredAt >= plant.bloomsAt)
    ) {
      return {
        valid: false,
        reason: "Registro de rega inválido.",
      };
    }
  }

  return { valid: true };
}

function validateArmedPairs(
  pairs: unknown,
  plants: GameState["plants"],
  resolved: RecipeId[],
): ValidationResult {
  if (!Array.isArray(pairs)) {
    return { valid: false, reason: "Pares armados inválidos." };
  }

  const pairKeys = new Set<string>();

  for (const pair of pairs) {
    if (!isRecord(pair)) {
      return { valid: false, reason: "Par armado inválido." };
    }

    if (!isValidRecipeId(pair.recipeId)) {
      return {
        valid: false,
        reason: "Um par armado possui receita desconhecida.",
      };
    }

    if (resolved.includes(pair.recipeId)) {
      return {
        valid: false,
        reason: "Uma receita já resolvida permanece armada.",
      };
    }

    if (
      !Array.isArray(pair.plantIds) ||
      pair.plantIds.length !== 2 ||
      pair.plantIds[0] === pair.plantIds[1] ||
      !pair.plantIds.every((id) => typeof id === "string")
    ) {
      return {
        valid: false,
        reason: "Identificadores do par armado inválidos.",
      };
    }

    if (!isValidTimestamp(pair.armedAt)) {
      return {
        valid: false,
        reason: "Horário de armamento inválido.",
      };
    }

        const plantIds = pair.plantIds as [string, string];

    const armedPair: ArmedPair = {
      recipeId: pair.recipeId,
      plantIds,
      armedAt: pair.armedAt,
    };

    const key = getArmedPairKey(armedPair);

    if (pairKeys.has(key)) {
      return {
        valid: false,
        reason: "Existem pares armados duplicados.",
      };
    }

    pairKeys.add(key);

        const first = plants.find(
      (plant) => plant.id === plantIds[0],
    );

    const second = plants.find(
      (plant) => plant.id === plantIds[1],
    );

    if (!first || !second) {
      return {
        valid: false,
        reason: "Um par armado referencia plantas inexistentes.",
      };
    }

    if (!areOrthogonallyAdjacent(first, second)) {
      return {
        valid: false,
        reason: "Um par armado não possui adjacência válida.",
      };
    }

    const recipe = RECIPES[pair.recipeId];

    const matchesRecipe =
      (first.cultivarId === recipe.ingredients[0] &&
        second.cultivarId === recipe.ingredients[1]) ||
      (first.cultivarId === recipe.ingredients[1] &&
        second.cultivarId === recipe.ingredients[0]);

    if (!matchesRecipe) {
      return {
        valid: false,
        reason: "As plantas não correspondem à receita armada.",
      };
    }

    if (
      first.bloomsAt <= pair.armedAt ||
      second.bloomsAt <= pair.armedAt
    ) {
      return {
        valid: false,
        reason: "Uma planta floresce antes ou no instante do armamento.",
      };
    }
  }

  return { valid: true };
}

export function validateGameState(
  value: unknown,
): ValidationResult {
  if (!isRecord(value)) {
    return { valid: false, reason: "Estrutura do save inválida." };
  }

  if (value.saveVersion !== 1) {
    return {
      valid: false,
      reason: "Versão do save incompatível.",
    };
  }

  const inventoryResult = validateInventory(value.inventory);

  if (!inventoryResult.valid) {
    return inventoryResult;
  }

  const inventory = value.inventory as Record<string, unknown>;

  const discoveryResult = validateDiscoveryConsistency(
    value.discoveredCultivarIds,
    value.resolvedRecipeIds,
    inventory,
  );

  if (!discoveryResult.valid) {
    return discoveryResult;
  }

  const plantsResult = validatePlants(value.plants);

  if (!plantsResult.valid) {
    return plantsResult;
  }

  const plants = value.plants as GameState["plants"];

  const resolved = value.resolvedRecipeIds as RecipeId[];

  const pairsResult = validateArmedPairs(
    value.armedPairs,
    plants,
    resolved,
  );

  if (!pairsResult.valid) {
    return pairsResult;
  }

  return { valid: true };
}