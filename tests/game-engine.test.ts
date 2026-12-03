
import { describe, expect, it } from "vitest";

import {
  GameEngine,
} from "../src/domain/game-engine";

import {
  SAVE_KEY,
  type StorageLike,
} from "../src/persistence/save";

function createMemoryStorage() {
  let value: string | null = null;
  let shouldFail = false;

  const storage: StorageLike = {
    getItem(key) {
      return key === SAVE_KEY ? value : null;
    },
    setItem(key, newValue) {
      if (shouldFail) {
        throw new Error("QuotaExceededError");
      }

      if (key === SAVE_KEY) {
        value = newValue;
      }
    },
  };

  return {
    storage,
    getValue: () => value,
    setFailure: (enabled: boolean) => {
      shouldFail = enabled;
    },
  };
}

describe("GameEngine", () => {
  it("inicializa um jogo novo e grava o estado inicial", () => {
    const memory = createMemoryStorage();

    const result = GameEngine.initialize({
      storage: memory.storage,
      now: () => 1_000,
    });

    expect(result.status).toBe("ready");

    if (result.status === "ready") {
      expect(result.isNewGame).toBe(true);
      expect(result.engine.getState().plants).toHaveLength(0);
      expect(memory.getValue()).not.toBeNull();
    }
  });

  it("recupera um save existente sem criar outro jogo", () => {
    const memory = createMemoryStorage();

    const first = GameEngine.initialize({
      storage: memory.storage,
    });

    expect(first.status).toBe("ready");

    const second = GameEngine.initialize({
      storage: memory.storage,
    });

    expect(second.status).toBe("ready");

    if (second.status === "ready") {
      expect(second.isNewGame).toBe(false);
    }
  });

  it("não substitui um save inválido durante a inicialização", () => {
    const memory = createMemoryStorage();

    memory.storage.setItem(SAVE_KEY, "{json inválido");

    const result = GameEngine.initialize({
      storage: memory.storage,
    });

    expect(result.status).toBe("invalid");
    expect(memory.getValue()).toBe("{json inválido");
  });

  it("planta uma semente e atualiza o inventário", () => {
    const memory = createMemoryStorage();
    let id = 0;

    const result = GameEngine.initialize({
      storage: memory.storage,
      now: () => 1_000,
      createPlantId: () => `plant-${++id}`,
    });

    expect(result.status).toBe("ready");

    if (result.status === "ready") {
      const engine = result.engine;

      const action = engine.plantSeed(
        "lunaria-prateada",
        { row: 0, column: 0 },
      );

      expect(action.success).toBe(true);
      expect(engine.getState().plants).toHaveLength(1);
      expect(
        engine.getState().inventory["lunaria-prateada"],
      ).toBe(1);
    }
  });

  it("não altera o estado quando uma operação inválida é solicitada", () => {
    const memory = createMemoryStorage();

    const result = GameEngine.initialize({
      storage: memory.storage,
      now: () => 1_000,
    });

    expect(result.status).toBe("ready");

    if (result.status === "ready") {
      const engine = result.engine;
      const before = engine.getState();

      const action = engine.waterPlant("planta-inexistente");

      expect(action.success).toBe(false);
      expect(engine.getState()).toEqual(before);
    }
  });

  it("preserva o estado anterior quando a gravação falha", () => {
    const memory = createMemoryStorage();

    const result = GameEngine.initialize({
      storage: memory.storage,
      now: () => 1_000,
      createPlantId: () => "plant-1",
    });

    expect(result.status).toBe("ready");

    if (result.status === "ready") {
      const engine = result.engine;
      const before = engine.getState();

      memory.setFailure(true);

      const action = engine.plantSeed(
        "lunaria-prateada",
        { row: 0, column: 0 },
      );

      expect(action.success).toBe(false);
      expect(engine.getState()).toEqual(before);
    }
  });

  it("resolve uma descoberta automaticamente durante refresh", () => {
    const memory = createMemoryStorage();
    let currentTime = 1_000;
    let id = 0;

    const result = GameEngine.initialize({
      storage: memory.storage,
      now: () => currentTime,
      createPlantId: () => `plant-${++id}`,
    });

    expect(result.status).toBe("ready");

    if (result.status === "ready") {
      const engine = result.engine;

      expect(
        engine.plantSeed(
          "lunaria-prateada",
          { row: 0, column: 0 },
        ).success,
      ).toBe(true);

      expect(
        engine.plantSeed(
          "braseira-rubra",
          { row: 0, column: 1 },
        ).success,
      ).toBe(true);

      expect(engine.getState().armedPairs).toHaveLength(1);

      currentTime = 121_000;

      expect(engine.refresh().success).toBe(true);

      const state = engine.getState();

      expect(state.resolvedRecipeIds).toContain("R1");
      expect(state.discoveredCultivarIds).toContain(
        "lunaria-dourada",
      );
      expect(state.inventory["lunaria-dourada"]).toBe(2);
      expect(state.armedPairs).toHaveLength(0);
    }
  });
});
