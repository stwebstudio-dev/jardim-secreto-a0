
import {
  createInitialGameState,
  plantSeed as plantSeedDomain,
  waterPlant as waterPlantDomain,
  harvestPlant as harvestPlantDomain,
} from "./plants";

import { updateDiscoveryState } from "./discovery";

import {
  loadGameState,
  saveGameState,
  type StorageLike,
} from "../persistence/save";

import type {
  CultivarId,
  GameState,
  Position,
} from "./types";

export interface GameEngineOptions {
  storage?: StorageLike;
  now?: () => number;
  createPlantId?: () => string;
}

export type EngineActionResult =
  | { success: true }
  | { success: false; reason: string };

export type EngineInitializationResult =
  | {
      status: "ready";
      engine: GameEngine;
      isNewGame: boolean;
    }
  | {
      status: "invalid" | "unavailable";
      reason: string;
    };

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Ocorreu um erro inesperado.";
}

export class GameEngine {
  private currentState: GameState;
  private readonly storage?: StorageLike;
  private readonly now: () => number;
  private readonly createPlantId: () => string;

  constructor(state: GameState, options: GameEngineOptions = {}) {
    this.currentState = cloneState(state);
    this.storage = options.storage;
    this.now = options.now ?? (() => Date.now());
    this.createPlantId =
      options.createPlantId ?? (() => globalThis.crypto.randomUUID());
  }

  static initialize(
    options: GameEngineOptions = {},
  ): EngineInitializationResult {
    const loaded = loadGameState(options.storage);

    if (loaded.status === "invalid" || loaded.status === "unavailable") {
      return {
        status: loaded.status,
        reason: loaded.reason,
      };
    }

    if (loaded.status === "loaded") {
      return {
        status: "ready",
        engine: new GameEngine(loaded.state, options),
        isNewGame: false,
      };
    }

    const initialState = createInitialGameState();
    const saved = saveGameState(initialState, options.storage);

    if (!saved.success) {
      return {
        status: "unavailable",
        reason: saved.reason,
      };
    }

    return {
      status: "ready",
      engine: new GameEngine(initialState, options),
      isNewGame: true,
    };
  }

  getState(): GameState {
    return cloneState(this.currentState);
  }

  private commit(nextState: GameState): EngineActionResult {
    const saved = saveGameState(nextState, this.storage);

    if (!saved.success) {
      return {
        success: false,
        reason: saved.reason,
      };
    }

    this.currentState = cloneState(nextState);

    return { success: true };
  }

  private execute(
    action: (state: GameState, now: number) => GameState,
  ): EngineActionResult {
    const now = this.now();

    if (!Number.isFinite(now) || now < 0) {
      return {
        success: false,
        reason: "O relógio do jogo retornou um horário inválido.",
      };
    }

    const preparedState = updateDiscoveryState(
      this.currentState,
      now,
    );

    let nextState: GameState;

    try {
      nextState = action(preparedState, now);
      nextState = updateDiscoveryState(nextState, now);
    } catch (error) {
      if (preparedState !== this.currentState) {
        const discoverySave = this.commit(preparedState);

        if (!discoverySave.success) {
          return discoverySave;
        }
      }

      return {
        success: false,
        reason: getErrorMessage(error),
      };
    }

    return this.commit(nextState);
  }

  refresh(): EngineActionResult {
    const now = this.now();

    if (!Number.isFinite(now) || now < 0) {
      return {
        success: false,
        reason: "O relógio do jogo retornou um horário inválido.",
      };
    }

    const nextState = updateDiscoveryState(
      this.currentState,
      now,
    );

    if (nextState === this.currentState) {
      return { success: true };
    }

    return this.commit(nextState);
  }

  plantSeed(
    cultivarId: CultivarId,
    position: Position,
  ): EngineActionResult {
    return this.execute((state, now) =>
      plantSeedDomain(
        state,
        cultivarId,
        position,
        now,
        this.createPlantId(),
      ),
    );
  }

  waterPlant(plantId: string): EngineActionResult {
    return this.execute((state, now) =>
      waterPlantDomain(state, plantId, now),
    );
  }

  harvestPlant(plantId: string): EngineActionResult {
    return this.execute((state, now) =>
      harvestPlantDomain(state, plantId, now),
    );
  }
}
