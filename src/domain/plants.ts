import {
  CULTIVARS,
  DEVELOPING_AT_MS,
  GARDEN_SIZE,
  GROWTH_DURATION_MS,
  INITIAL_DISCOVERED_CULTIVARS,
  INITIAL_INVENTORY,
  MAX_ACTIVE_PLANTS,
  SPROUT_AT_MS,
  WATERING_REDUCTION,
} from "./catalog";

import type {
  CultivarId,
  GameState,
  Plant,
  PlantStage,
  Position,
} from "./types";

export function createInitialGameState(): GameState {
  return {
    saveVersion: 1,
    inventory: { ...INITIAL_INVENTORY },
    discoveredCultivarIds: [...INITIAL_DISCOVERED_CULTIVARS],
    resolvedRecipeIds: [],
    plants: [],
    armedPairs: [],
  };
}

export function plantSeed(
  state: GameState,
  cultivarId: CultivarId,
  position: Position,
  now: number,
  plantId: string,
): GameState {
  if (!CULTIVARS[cultivarId]) {
    throw new Error("Cultivar inválido.");
  }

  if (!plantId.trim()) {
    throw new Error("Identificador da planta inválido.");
  }

  if (state.plants.some((plant) => plant.id === plantId)) {
    throw new Error("Este identificador de planta já existe.");
  }

  if (
    !Number.isInteger(position.row) ||
    !Number.isInteger(position.column) ||
    position.row < 0 ||
    position.column < 0 ||
    position.row >= GARDEN_SIZE ||
    position.column >= GARDEN_SIZE
  ) {
    throw new Error("Posição fora dos limites do jardim.");
  }

  if (
    state.plants.some(
      (plant) =>
        plant.position.row === position.row &&
        plant.position.column === position.column,
    )
  ) {
    throw new Error("Já existe uma planta nesta posição.");
  }

  if (state.plants.length >= MAX_ACTIVE_PLANTS) {
    throw new Error("O jardim atingiu o limite de plantas.");
  }

  if (state.inventory[cultivarId] <= 0) {
    throw new Error("Você não possui sementes deste cultivar.");
  }

  if (!Number.isFinite(now) || now < 0) {
    throw new Error("Horário de plantio inválido.");
  }

  const newPlant: Plant = {
    id: plantId,
    cultivarId,
    position: { ...position },
    plantedAt: now,
    bloomsAt: now + GROWTH_DURATION_MS,
    wateredAt: null,
  };

  return {
    ...state,
    inventory: {
      ...state.inventory,
      [cultivarId]: state.inventory[cultivarId] - 1,
    },
    plants: [...state.plants, newPlant],
  };
}

export function getPlantStage(
  plant: Plant,
  now: number,
): PlantStage {
  if (now < plant.plantedAt) {
    return "seed";
  }

  const elapsed = now - plant.plantedAt;
  const effectiveDuration = plant.bloomsAt - plant.plantedAt;

  if (effectiveDuration <= 0 || now >= plant.bloomsAt) {
    return "blooming";
  }

  const progress = elapsed / effectiveDuration;

  if (progress >= DEVELOPING_AT_MS / GROWTH_DURATION_MS) {
    return "developing";
  }

  if (progress >= SPROUT_AT_MS / GROWTH_DURATION_MS) {
    return "sprout";
  }

  return "seed";
}

export function getPlantProgress(
  plant: Plant,
  now: number,
): number {
  const duration = plant.bloomsAt - plant.plantedAt;

  if (duration <= 0 || now >= plant.bloomsAt) {
    return 1;
  }

  if (now <= plant.plantedAt) {
    return 0;
  }

  return Math.min(1, (now - plant.plantedAt) / duration);
}

export function getRemainingGrowthMs(
  plant: Plant,
  now: number,
): number {
  return Math.max(0, plant.bloomsAt - now);
}

export function getRemainingGrowthSeconds(
  plant: Plant,
  now: number,
): number {
  return Math.ceil(getRemainingGrowthMs(plant, now) / 1000);
}

export function waterPlant(
  state: GameState,
  plantId: string,
  now: number,
): GameState {
  const plant = state.plants.find((item) => item.id === plantId);

  if (!plant) {
    throw new Error("Planta não encontrada.");
  }

  if (plant.wateredAt !== null) {
    throw new Error("Esta planta já foi regada.");
  }

  if (now < plant.plantedAt || now >= plant.bloomsAt) {
    throw new Error("Esta planta não pode ser regada neste momento.");
  }

  const remainingMs = plant.bloomsAt - now;
  const newBloomsAt =
    now + remainingMs * (1 - WATERING_REDUCTION);

  return {
    ...state,
    plants: state.plants.map((item) =>
      item.id === plantId
        ? {
            ...item,
            bloomsAt: newBloomsAt,
            wateredAt: now,
          }
        : item,
    ),
  };
}

export function harvestPlant(
  state: GameState,
  plantId: string,
  now: number,
): GameState {
  const plant = state.plants.find((item) => item.id === plantId);

  if (!plant) {
    throw new Error("Planta não encontrada.");
  }

  if (now < plant.bloomsAt) {
    throw new Error("A planta ainda não floresceu.");
  }

  return {
    ...state,
    inventory: {
      ...state.inventory,
      [plant.cultivarId]: state.inventory[plant.cultivarId] + 2,
    },
    plants: state.plants.filter((item) => item.id !== plantId),
    armedPairs: state.armedPairs.filter(
      (pair) => !pair.plantIds.includes(plantId),
    ),
  };
}