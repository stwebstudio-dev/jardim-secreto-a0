import { describe, expect, it } from "vitest";

import {
  createInitialGameState,
  plantSeed,
} from "../src/domain/plants";

import {
  areOrthogonallyAdjacent,
  detectNewArmings,
  getArmedPairKey,
  reconcileArmedPairs,
  resolveEligiblePairs,
  updateDiscoveryState,
} from "../src/domain/discovery";

import type { GameState } from "../src/domain/types";

function createCompatiblePair(): GameState {
  let state = createInitialGameState();

  state = plantSeed(
    state,
    "lunaria-prateada",
    { row: 0, column: 0 },
    0,
    "lunaria-1",
  );

  state = plantSeed(
    state,
    "braseira-rubra",
    { row: 0, column: 1 },
    0,
    "braseira-1",
  );

  return state;
}

function createArmedPair(): GameState {
  return detectNewArmings(createCompatiblePair(), 0);
}

describe("Discovery System", () => {
  describe("adjacency", () => {
    it("reconhece vizinhos ortogonais", () => {
      const state = createCompatiblePair();

      expect(
        areOrthogonallyAdjacent(state.plants[0], state.plants[1]),
      ).toBe(true);
    });

    it("não considera diagonais como adjacentes", () => {
      const state = createCompatiblePair();

      const diagonalState = {
        ...state,
        plants: state.plants.map((plant) => ({
          ...plant,
          position:
            plant.id === "braseira-1"
              ? { row: 1, column: 1 }
              : plant.position,
        })),
      };

      expect(
        areOrthogonallyAdjacent(
          diagonalState.plants[0],
          diagonalState.plants[1],
        ),
      ).toBe(false);
    });
  });

  describe("arming", () => {
    it("arma um par compatível e adjacente durante o crescimento", () => {
      const state = createCompatiblePair();

      const result = detectNewArmings(state, 0);

      expect(result.armedPairs).toHaveLength(1);
      expect(result.armedPairs[0].recipeId).toBe("R1");
      expect(result.armedPairs[0].armedAt).toBe(0);
    });

    it("não arma um par quando uma das plantas já floresceu", () => {
      const state = createCompatiblePair();

      const modifiedState: GameState = {
        ...state,
        plants: state.plants.map((plant) =>
          plant.id === "lunaria-1"
            ? { ...plant, bloomsAt: 50_000 }
            : plant,
        ),
      };

      const result = detectNewArmings(modifiedState, 50_000);

      expect(result.armedPairs).toHaveLength(0);
    });

    it("não duplica o mesmo par em chamadas repetidas", () => {
      const firstResult = detectNewArmings(createCompatiblePair(), 0);
      const secondResult = detectNewArmings(firstResult, 1_000);

      expect(secondResult.armedPairs).toHaveLength(1);
      expect(
        getArmedPairKey(secondResult.armedPairs[0]),
      ).toBe("R1:braseira-1:lunaria-1");
    });

    it("usa IDs ordenados para identificar o par", () => {
      const firstKey = getArmedPairKey({
        recipeId: "R1",
        plantIds: ["lunaria-1", "braseira-1"],
        armedAt: 0,
      });

      const secondKey = getArmedPairKey({
        recipeId: "R1",
        plantIds: ["braseira-1", "lunaria-1"],
        armedAt: 100,
      });

      expect(firstKey).toBe(secondKey);
    });
  });

  describe("reconciliation", () => {
    it("mantém o par armado quando uma planta floresce", () => {
      const state = createArmedPair();

      const floweringState: GameState = {
        ...state,
        plants: state.plants.map((plant) =>
          plant.id === "lunaria-1"
            ? { ...plant, bloomsAt: 60_000 }
            : plant,
        ),
      };

      const result = reconcileArmedPairs(floweringState);

      expect(result.armedPairs).toHaveLength(1);
    });

    it("desarma o par quando as plantas deixam de ser adjacentes", () => {
      const state = createArmedPair();

      const separatedState: GameState = {
        ...state,
        plants: state.plants.map((plant) =>
          plant.id === "braseira-1"
            ? { ...plant, position: { row: 2, column: 2 } }
            : plant,
        ),
      };

      const result = reconcileArmedPairs(separatedState);

      expect(result.armedPairs).toHaveLength(0);
    });
  });

  describe("resolution", () => {
    it("não descobre o cultivar antes das duas florações", () => {
      const state = createArmedPair();

      const result = resolveEligiblePairs(state, 119_999);

      expect(result.resolvedRecipeIds).toHaveLength(0);
      expect(result.inventory["lunaria-dourada"]).toBe(0);
    });

    it("descobre o cultivar quando as duas plantas florescem", () => {
      const state = createArmedPair();

      const result = resolveEligiblePairs(state, 120_000);

      expect(result.resolvedRecipeIds).toContain("R1");
      expect(result.discoveredCultivarIds).toContain("lunaria-dourada");
      expect(result.inventory["lunaria-dourada"]).toBe(2);
      expect(result.armedPairs).toHaveLength(0);
    });

    it("preserva o par quando a primeira planta floresce antes da segunda", () => {
      const state = createArmedPair();

      const staggeredState: GameState = {
        ...state,
        plants: state.plants.map((plant) =>
          plant.id === "lunaria-1"
            ? { ...plant, bloomsAt: 60_000 }
            : plant,
        ),
      };

      const firstFlower = resolveEligiblePairs(
        reconcileArmedPairs(staggeredState),
        60_000,
      );

      expect(firstFlower.armedPairs).toHaveLength(1);
      expect(firstFlower.resolvedRecipeIds).toHaveLength(0);

      const secondFlower = resolveEligiblePairs(firstFlower, 120_000);

      expect(secondFlower.resolvedRecipeIds).toContain("R1");
      expect(secondFlower.inventory["lunaria-dourada"]).toBe(2);
    });

    it("não concede recompensa duplicada para a mesma receita", () => {
      const state = createArmedPair();

      const firstResolution = resolveEligiblePairs(state, 120_000);
      const secondResolution = resolveEligiblePairs(
        firstResolution,
        130_000,
      );

      expect(secondResolution.inventory["lunaria-dourada"]).toBe(2);
      expect(secondResolution.resolvedRecipeIds).toEqual(["R1"]);
    });

    it("concede apenas uma recompensa quando dois pares da mesma receita florescem juntos", () => {
      let state = createInitialGameState();

      state = plantSeed(
        state,
        "lunaria-prateada",
        { row: 0, column: 0 },
        0,
        "lunaria-1",
      );

      state = plantSeed(
        state,
        "braseira-rubra",
        { row: 0, column: 1 },
        0,
        "braseira-1",
      );

      state = plantSeed(
        state,
        "lunaria-prateada",
        { row: 0, column: 2 },
        0,
        "lunaria-2",
      );

      const armedState = detectNewArmings(state, 0);

      expect(armedState.armedPairs).toHaveLength(2);

      const result = updateDiscoveryState(armedState, 120_000);

      expect(result.resolvedRecipeIds).toEqual(["R1"]);
      expect(result.inventory["lunaria-dourada"]).toBe(2);
      expect(result.discoveredCultivarIds).toContain("lunaria-dourada");
    });
  });
});