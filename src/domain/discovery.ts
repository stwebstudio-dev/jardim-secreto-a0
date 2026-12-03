import { RECIPES } from "./catalog";
import { getPlantStage } from "./plants";

import type {
  ArmedPair,
  GameState,
  Plant,
  RecipeId,
} from "./types";

function sortPlantIds(ids: readonly string[]): [string, string] {
  return [...ids].sort() as [string, string];
}

/**
 * Identidade estável de um par:
 * receita + IDs das plantas em ordem determinística.
 *
 * armedAt não faz parte da identidade.
 */
export function getArmedPairKey(
  pair: Pick<ArmedPair, "recipeId" | "plantIds">,
): string {
  const [firstId, secondId] = sortPlantIds(pair.plantIds);

  return `${pair.recipeId}:${firstId}:${secondId}`;
}

export function areOrthogonallyAdjacent(
  first: Plant,
  second: Plant,
): boolean {
  const rowDistance = Math.abs(
    first.position.row - second.position.row,
  );

  const columnDistance = Math.abs(
    first.position.column - second.position.column,
  );

  return rowDistance + columnDistance === 1;
}

function plantsMatchRecipe(
  first: Plant,
  second: Plant,
  recipeId: RecipeId,
): boolean {
  const recipe = RECIPES[recipeId];

  return (
    (first.cultivarId === recipe.ingredients[0] &&
      second.cultivarId === recipe.ingredients[1]) ||
    (first.cultivarId === recipe.ingredients[1] &&
      second.cultivarId === recipe.ingredients[0])
  );
}

/**
 * Remove pares cujas plantas não existem mais
 * ou deixaram de ser ortogonalmente adjacentes.
 *
 * A floração não desarma um par.
 */
export function reconcileArmedPairs(
  state: GameState,
): GameState {
  const validPairs = state.armedPairs.filter((pair) => {
    if (state.resolvedRecipeIds.includes(pair.recipeId)) {
      return false;
    }

    const first = state.plants.find(
      (plant) => plant.id === pair.plantIds[0],
    );

    const second = state.plants.find(
      (plant) => plant.id === pair.plantIds[1],
    );

    return (
      first !== undefined &&
      second !== undefined &&
      areOrthogonallyAdjacent(first, second)
    );
  });

  if (validPairs.length === state.armedPairs.length) {
    return state;
  }

  return {
    ...state,
    armedPairs: validPairs,
  };
}

/**
 * Detecta novos pares compatíveis.
 *
 * As duas plantas precisam estar em crescimento
 * e florescer depois do instante de armamento.
 */
export function detectNewArmings(
  state: GameState,
  now: number,
): GameState {
  const newPairs: ArmedPair[] = [];

  const recipes = Object.values(RECIPES);

  for (let firstIndex = 0; firstIndex < state.plants.length; firstIndex++) {
    for (
      let secondIndex = firstIndex + 1;
      secondIndex < state.plants.length;
      secondIndex++
    ) {
      const first = state.plants[firstIndex];
      const second = state.plants[secondIndex];

      if (!areOrthogonallyAdjacent(first, second)) {
        continue;
      }

      if (
        getPlantStage(first, now) === "blooming" ||
        getPlantStage(second, now) === "blooming"
      ) {
        continue;
      }

      for (const recipe of recipes) {
        if (state.resolvedRecipeIds.includes(recipe.id)) {
          continue;
        }

        if (!plantsMatchRecipe(first, second, recipe.id)) {
          continue;
        }

        if (first.bloomsAt <= now || second.bloomsAt <= now) {
          continue;
        }

        const candidate: ArmedPair = {
          recipeId: recipe.id,
          plantIds: sortPlantIds([first.id, second.id]),
          armedAt: now,
        };

        const candidateKey = getArmedPairKey(candidate);

        const alreadyExists = [...state.armedPairs, ...newPairs].some(
          (pair) => getArmedPairKey(pair) === candidateKey,
        );

        if (!alreadyExists) {
          newPairs.push(candidate);
        }
      }
    }
  }

  if (newPairs.length === 0) {
    return state;
  }

  return {
    ...state,
    armedPairs: [...state.armedPairs, ...newPairs],
  };
}

/**
 * Resolve pares elegíveis.
 *
 * Cada receita é resolvida uma única vez.
 * Mesmo que vários pares da mesma receita floresçam
 * no mesmo instante, só existe uma recompensa.
 */
export function resolveEligiblePairs(
  state: GameState,
  now: number,
): GameState {
  const sortedPairs = [...state.armedPairs].sort((a, b) => {
    const recipeOrder = a.recipeId.localeCompare(b.recipeId);

    if (recipeOrder !== 0) {
      return recipeOrder;
    }

    return getArmedPairKey(a).localeCompare(getArmedPairKey(b));
  });

  let nextState = state;

  for (const pair of sortedPairs) {
    if (nextState.resolvedRecipeIds.includes(pair.recipeId)) {
      continue;
    }

    const first = nextState.plants.find(
      (plant) => plant.id === pair.plantIds[0],
    );

    const second = nextState.plants.find(
      (plant) => plant.id === pair.plantIds[1],
    );

    if (!first || !second) {
      continue;
    }

    if (!areOrthogonallyAdjacent(first, second)) {
      continue;
    }

    if (first.bloomsAt <= pair.armedAt) {
      continue;
    }

    if (second.bloomsAt <= pair.armedAt) {
      continue;
    }

    const resolutionTime = Math.max(first.bloomsAt, second.bloomsAt);

    if (now < resolutionTime) {
      continue;
    }

    const resultCultivar = RECIPES[pair.recipeId].result;

    nextState = {
      ...nextState,

      inventory: {
        ...nextState.inventory,
        [resultCultivar]: nextState.inventory[resultCultivar] + 2,
      },

      discoveredCultivarIds: nextState.discoveredCultivarIds.includes(
        resultCultivar,
      )
        ? nextState.discoveredCultivarIds
        : [...nextState.discoveredCultivarIds, resultCultivar],

      resolvedRecipeIds: [
        ...nextState.resolvedRecipeIds,
        pair.recipeId,
      ],

      armedPairs: nextState.armedPairs.filter(
        (armedPair) => armedPair.recipeId !== pair.recipeId,
      ),
    };
  }

  return nextState;
}

/**
 * Executa o ciclo de descoberta na ordem definida:
 * 1. Reconcilia pares existentes.
 * 2. Detecta novos pares.
 * 3. Resolve pares elegíveis.
 */
export function updateDiscoveryState(
  state: GameState,
  now: number,
): GameState {
  const reconciled = reconcileArmedPairs(state);

  const armed = detectNewArmings(reconciled, now);

  return resolveEligiblePairs(armed, now);
}