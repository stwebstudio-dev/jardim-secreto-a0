
import type { GameState } from "../domain/types";
import { validateGameState } from "./validation";

export const SAVE_KEY = "jardim-secreto-save-v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type LoadResult =
  | { status: "empty" }
  | { status: "loaded"; state: GameState }
  | { status: "invalid"; reason: string }
  | { status: "unavailable"; reason: string };

export type SaveResult =
  | { success: true }
  | { success: false; reason: string };

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined") {
      return null;
    }

    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadGameState(
  storage: StorageLike | null = getBrowserStorage(),
): LoadResult {
  if (!storage) {
    return {
      status: "unavailable",
      reason: "O armazenamento local não está disponível.",
    };
  }

  let raw: string | null;

  try {
    raw = storage.getItem(SAVE_KEY);
  } catch {
    return {
      status: "unavailable",
      reason: "Não foi possível acessar o save local.",
    };
  }

  if (raw === null) {
    return { status: "empty" };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      status: "invalid",
      reason: "O arquivo de save está corrompido.",
    };
  }

  const validation = validateGameState(parsed);

  if (!validation.valid) {
    return {
      status: "invalid",
      reason: validation.reason,
    };
  }

  return {
    status: "loaded",
    state: parsed as GameState,
  };
}

export function saveGameState(
  state: GameState,
  storage: StorageLike | null = getBrowserStorage(),
): SaveResult {
  if (!storage) {
    return {
      success: false,
      reason: "O armazenamento local não está disponível.",
    };
  }

  const validation = validateGameState(state);

  if (!validation.valid) {
    return {
      success: false,
      reason: `Save inválido: ${validation.reason}`,
    };
  }

  let serialized: string;

  try {
    const result = JSON.stringify(state);

    if (typeof result !== "string") {
      return {
        success: false,
        reason: "Não foi possível serializar o estado do jogo.",
      };
    }

    serialized = result;
  } catch {
    return {
      success: false,
      reason: "Ocorreu um erro ao preparar o save.",
    };
  }

  try {
    storage.setItem(SAVE_KEY, serialized);

    return { success: true };
  } catch {
    return {
      success: false,
      reason: "Não foi possível gravar o save. O estado anterior foi preservado.",
    };
  }
}
