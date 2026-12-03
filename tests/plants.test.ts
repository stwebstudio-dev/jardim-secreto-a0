import { describe, expect, it } from "vitest";

import {
  createInitialGameState,
  harvestPlant,
  getPlantProgress,
  getPlantStage,
  getRemainingGrowthSeconds,
  plantSeed,
  waterPlant,
} from "../src/domain/plants";

import type { GameState } from "../src/domain/types";

function createPlantedState(): GameState {
  return plantSeed(
    createInitialGameState(),
    "lunaria-prateada",
    { row: 0, column: 0 },
    0,
    "plant-1",
  );
}

describe("Plant System", () => {
  describe("plantSeed", () => {
    it("consome uma semente ao plantar", () => {
      const state = createPlantedState();

      expect(state.inventory["lunaria-prateada"]).toBe(1);
      expect(state.plants).toHaveLength(1);
    });

    it("não permite plantar sem sementes", () => {
      const state = {
        ...createInitialGameState(),
        inventory: {
          ...createInitialGameState().inventory,
          "lunaria-prateada": 0,
        },
      };

      expect(() =>
        plantSeed(
          state,
          "lunaria-prateada",
          { row: 0, column: 0 },
          0,
          "plant-1",
        ),
      ).toThrow("Você não possui sementes deste cultivar.");
    });

    it("não permite ultrapassar três plantas", () => {
      let state = createInitialGameState();

      state = plantSeed(
        state,
        "lunaria-prateada",
        { row: 0, column: 0 },
        0,
        "plant-1",
      );

      state = plantSeed(
        state,
        "braseira-rubra",
        { row: 0, column: 1 },
        0,
        "plant-2",
      );

      state = plantSeed(
        state,
        "lunaria-prateada",
        { row: 0, column: 2 },
        0,
        "plant-3",
      );

      expect(() =>
        plantSeed(
          state,
          "braseira-rubra",
          { row: 0, column: 3 },
          0,
          "plant-4",
        ),
      ).toThrow("O jardim atingiu o limite de plantas.");
    });

    it("não permite duas plantas na mesma posição", () => {
      const state = createPlantedState();

      expect(() =>
        plantSeed(
          state,
          "braseira-rubra",
          { row: 0, column: 0 },
          0,
          "plant-2",
        ),
      ).toThrow("Já existe uma planta nesta posição.");
    });
  });

  describe("growth", () => {
    it("identifica corretamente os estágios de crescimento", () => {
      const plant = createPlantedState().plants[0];

      expect(getPlantStage(plant, 0)).toBe("seed");
      expect(getPlantStage(plant, 15_000)).toBe("sprout");
      expect(getPlantStage(plant, 60_000)).toBe("developing");
      expect(getPlantStage(plant, 120_000)).toBe("blooming");
    });

    it("calcula o progresso corretamente", () => {
      const plant = createPlantedState().plants[0];

      expect(getPlantProgress(plant, 0)).toBe(0);
      expect(getPlantProgress(plant, 60_000)).toBe(0.5);
      expect(getPlantProgress(plant, 120_000)).toBe(1);
    });

    it("arredonda apenas os segundos exibidos para cima", () => {
      const plant = createPlantedState().plants[0];

      expect(getRemainingGrowthSeconds(plant, 0)).toBe(120);
      expect(getRemainingGrowthSeconds(plant, 1)).toBe(120);
      expect(getRemainingGrowthSeconds(plant, 1_001)).toBe(119);
    });
  });

  describe("watering", () => {
    it("reduz exatamente 25% do tempo restante", () => {
      const state = createPlantedState();

      const wateredState = waterPlant(state, "plant-1", 60_000);

      expect(wateredState.plants[0].bloomsAt).toBe(105_000);
      expect(wateredState.plants[0].wateredAt).toBe(60_000);
    });

    it("preserva precisão em milissegundos", () => {
      const state = createPlantedState();

      const wateredState = waterPlant(state, "plant-1", 10_001);

      expect(wateredState.plants[0].bloomsAt).toBe(92_500.25);
    });

    it("não permite regar a mesma planta duas vezes", () => {
      const state = createPlantedState();
      const wateredState = waterPlant(state, "plant-1", 60_000);

      expect(() =>
        waterPlant(wateredState, "plant-1", 70_000),
      ).toThrow("Esta planta já foi regada.");
    });
  });

  describe("harvesting", () => {
    it("não permite colher antes da floração", () => {
      const state = createPlantedState();

      expect(() =>
        harvestPlant(state, "plant-1", 119_999),
      ).toThrow("A planta ainda não floresceu.");
    });

    it("devolve duas sementes e remove a planta", () => {
      const state = createPlantedState();

      const harvestedState = harvestPlant(state, "plant-1", 120_000);

      expect(harvestedState.inventory["lunaria-prateada"]).toBe(3);
      expect(harvestedState.plants).toHaveLength(0);
    });

    it("remove os pares armados associados à planta colhida", () => {
      const state = createPlantedState();

      const stateWithPairs: GameState = {
        ...state,
        armedPairs: [
          {
            recipeId: "R1",
            plantIds: ["plant-1", "plant-2"],
            armedAt: 10,
          },
        ],
      };

      const harvestedState = harvestPlant(
        stateWithPairs,
        "plant-1",
        120_000,
      );

      expect(harvestedState.armedPairs).toHaveLength(0);
    });
  });
});