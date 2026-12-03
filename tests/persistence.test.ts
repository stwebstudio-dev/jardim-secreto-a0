import {
  loadGameState,
  saveGameState,
  SAVE_KEY,
  type StorageLike,
} from "../src/persistence/save";

import { describe, expect, it } from "vitest";

import { createInitialGameState } from "../src/domain/plants";
import { validateGameState } from "../src/persistence/validation";

import type { GameState } from "../src/domain/types";

function createState(): GameState {
  return JSON.parse(
    JSON.stringify(createInitialGameState()),
  ) as GameState;
}

function addPlant(
  state: GameState,
  id: string,
  cultivarId: "lunaria-prateada" | "braseira-rubra",
  row: number,
  column: number,
): void {
  state.plants.push({
    id,
    cultivarId,
    position: { row, column },
    plantedAt: 1_000,
    bloomsAt: 121_000,
    wateredAt: null,
  });
}

describe("Validação de persistência", () => {
  it("aceita o estado inicial do jogo", () => {
    const state = createState();

    expect(validateGameState(state)).toEqual({ valid: true });
  });

  it("rejeita uma versão incompatível do save", () => {
    const state = createState();
    state.saveVersion = 2;

    expect(validateGameState(state).valid).toBe(false);
  });

  it("rejeita quantidades negativas no inventário", () => {
    const state = createState();
    state.inventory["lunaria-prateada"] = -1;

    expect(validateGameState(state).valid).toBe(false);
  });

  it("rejeita quantidades fracionárias no inventário", () => {
    const state = createState();
    state.inventory["braseira-rubra"] = 1.5;

    expect(validateGameState(state).valid).toBe(false);
  });

  it("rejeita cultivares descobertos sem receita resolvida", () => {
    const state = createState();
    state.discoveredCultivarIds.push("lunaria-dourada");

    expect(validateGameState(state).valid).toBe(false);
  });

  it("rejeita plantas com identificadores duplicados", () => {
    const state = createState();

    addPlant(state, "plant-1", "lunaria-prateada", 0, 0);
    addPlant(state, "plant-1", "braseira-rubra", 0, 1);

    expect(validateGameState(state).valid).toBe(false);
  });

  it("rejeita duas plantas na mesma posição", () => {
    const state = createState();

    addPlant(state, "plant-1", "lunaria-prateada", 0, 0);
    addPlant(state, "plant-2", "braseira-rubra", 0, 0);

    expect(validateGameState(state).valid).toBe(false);
  });

  it("rejeita plantas fora dos limites do jardim", () => {
    const state = createState();

    addPlant(state, "plant-1", "lunaria-prateada", 4, 0);

    expect(validateGameState(state).valid).toBe(false);
  });

  it("rejeita mais de três plantas simultâneas", () => {
    const state = createState();

    addPlant(state, "plant-1", "lunaria-prateada", 0, 0);
    addPlant(state, "plant-2", "braseira-rubra", 0, 1);
    addPlant(state, "plant-3", "lunaria-prateada", 0, 2);
    addPlant(state, "plant-4", "braseira-rubra", 0, 3);

    expect(validateGameState(state).valid).toBe(false);
  });

  it("rejeita pares armados que referenciam plantas inexistentes", () => {
    const state = createState();

    state.armedPairs.push({
      recipeId: "R1",
      plantIds: ["plant-1", "plant-2"],
      armedAt: 1_000,
    });

    expect(validateGameState(state).valid).toBe(false);
  });

  it("não modifica o estado durante a validação", () => {
    const state = createState();
    addPlant(state, "plant-1", "lunaria-prateada", 0, 0);

    const before = JSON.stringify(state);

    validateGameState(state);

    const after = JSON.stringify(state);

    expect(after).toBe(before);
  });
});


describe("Leitura e gravação do save", () => {
  function createStorage(
    initialValue: string | null = null,
  ): StorageLike {
    let value = initialValue;

    return {
      getItem(key: string) {
        return key === SAVE_KEY ? value : null;
      },
      setItem(key: string, newValue: string) {
        if (key === SAVE_KEY) {
          value = newValue;
        }
      },
    };
  }

  it("retorna empty quando não existe save", () => {
    const result = loadGameState(createStorage());

    expect(result.status).toBe("empty");
  });

  it("grava e recupera um estado válido", () => {
    const storage = createStorage();
    const state = createState();

    expect(saveGameState(state, storage)).toEqual({
      success: true,
    });

    const result = loadGameState(storage);

    expect(result.status).toBe("loaded");

    if (result.status === "loaded") {
      expect(result.state).toEqual(state);
    }
  });

  it("rejeita JSON corrompido sem sobrescrever o conteúdo", () => {
    const storage = createStorage("{json inválido");

    const result = loadGameState(storage);

    expect(result.status).toBe("invalid");
    expect(storage.getItem(SAVE_KEY)).toBe("{json inválido");
  });

  it("rejeita estado inválido sem gravá-lo", () => {
    const storage = createStorage("save-anterior");
    const state = createState();

    state.inventory["lunaria-prateada"] = -1;

    const result = saveGameState(state, storage);

    expect(result.success).toBe(false);
    expect(storage.getItem(SAVE_KEY)).toBe("save-anterior");
  });

  it("informa indisponibilidade do armazenamento", () => {
    expect(loadGameState(null).status).toBe("unavailable");

    expect(saveGameState(createState(), null).success).toBe(false);
  });

  it("preserva o save anterior quando a gravação falha", () => {
    const previousSave = "save-anterior";

    const storage: StorageLike = {
      getItem() {
        return previousSave;
      },
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };

    const result = saveGameState(createState(), storage);

    expect(result.success).toBe(false);
    expect(storage.getItem(SAVE_KEY)).toBe(previousSave);
  });
});
