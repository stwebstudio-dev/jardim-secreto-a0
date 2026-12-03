
import "./style.css";

import { CULTIVARS, RECIPES } from "./domain/catalog";
import {
  getPlantProgress,
  getPlantStage,
  getRemainingGrowthSeconds,
} from "./domain/plants";

import { GameEngine } from "./domain/game-engine";

import type { CultivarId, Plant } from "./domain/types";

const appElement = document.querySelector<HTMLDivElement>("#app");

if (!appElement) {
  throw new Error("Elemento principal #app não encontrado.");
}

const app: HTMLDivElement = appElement;

const initialization = GameEngine.initialize();

if (initialization.status !== "ready") {
  app.innerHTML = `
    <main class="fatal-screen">
      <div class="fatal-icon">🌱</div>
      <p class="eyebrow">JARDIM SECRETO</p>
      <h1>Não foi possível abrir seu jardim</h1>
      <p>${escapeHtml(initialization.reason)}</p>
      <p class="muted">
        Seu save não foi substituído. Verifique o armazenamento do navegador
        antes de tentar novamente.
      </p>
    </main>
  `;
  throw new Error(initialization.reason);
}

const engine = initialization.engine;

let selectedCultivar: CultivarId = "lunaria-prateada";
let selectedPlantId: string | null = null;
let feedback = initialization.isNewGame
  ? "Seu jardim está pronto. Escolha uma semente e comece a plantar!"
  : "Seu jardim foi recuperado com sucesso.";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[character];
  });
}

function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getStageLabel(plant: Plant, now: number): string {
  const stage = getPlantStage(plant, now);

  const labels = {
    seed: "Semente germinando",
    sprout: "Broto",
    developing: "Em desenvolvimento",
    blooming: "Florescendo",
  };

  return labels[stage];
}

function getStageIcon(plant: Plant, now: number): string {
  const stage = getPlantStage(plant, now);

  const icons = {
    seed: "🌱",
    sprout: "🌿",
    developing: "🪴",
    blooming: "🌸",
  };

  return icons[stage];
}

function getPlantDescription(plant: Plant, now: number): string {
  if (getPlantStage(plant, now) === "blooming") {
    return "Pronta para colher";
  }

  return `Floresce em ${formatTime(getRemainingGrowthSeconds(plant, now))}`;
}

function renderGardenCell(
  row: number,
  column: number,
  now: number,
): string {
  const plant = engine.getState().plants.find(
    (item) =>
      item.position.row === row &&
      item.position.column === column,
  );

  if (!plant) {
    return `
      <button
        class="garden-cell empty-cell"
        data-action="plant"
        data-row="${row}"
        data-column="${column}"
        aria-label="Plantar na linha ${row + 1}, coluna ${column + 1}"
      >
        <span class="empty-plus">+</span>
        <span class="empty-label">Plantar</span>
      </button>
    `;
  }

  const cultivar = CULTIVARS[plant.cultivarId];
  const isSelected = selectedPlantId === plant.id;
  const progress = getPlantProgress(plant, now) * 100;

  return `
    <button
      class="garden-cell planted-cell ${isSelected ? "selected-cell" : ""} trait-${cultivar.trait}"
      data-action="select-plant"
      data-plant-id="${escapeHtml(plant.id)}"
      aria-label="${escapeHtml(cultivar.name)}, ${getStageLabel(plant, now)}"
    >
      <span class="plant-icon">${getStageIcon(plant, now)}</span>
      <span class="plant-name">${escapeHtml(cultivar.name)}</span>
      <span class="plant-stage">${getStageLabel(plant, now)}</span>
      <span class="plant-progress">
        <span style="width: ${progress}%"></span>
      </span>
      <span class="plant-time">${getPlantDescription(plant, now)}</span>
    </button>
  `;
}

function renderSeedInventory(): string {
  const state = engine.getState();

  return Object.values(CULTIVARS)
    .filter((cultivar) =>
      state.discoveredCultivarIds.includes(cultivar.id),
    )
    .map((cultivar) => {
      const quantity = state.inventory[cultivar.id];
      const selected = selectedCultivar === cultivar.id;

      return `
        <button
          class="seed-card ${selected ? "seed-selected" : ""}"
          data-action="select-cultivar"
          data-cultivar="${cultivar.id}"
          ${quantity <= 0 ? "disabled" : ""}
        >
          <span class="seed-symbol">${cultivar.speciesId === "lunaria" ? "🌙" : "🔥"}</span>
          <span class="seed-info">
            <strong>${escapeHtml(cultivar.name)}</strong>
            <small>${escapeHtml(cultivar.trait)}</small>
          </span>
          <span class="seed-quantity">${quantity}</span>
        </button>
      `;
    })
    .join("");
}

function renderCollection(): string {
  const state = engine.getState();

  return Object.values(CULTIVARS)
    .map((cultivar) => {
      const discovered = state.discoveredCultivarIds.includes(cultivar.id);

      return `
        <div class="collection-item ${discovered ? "discovered" : "locked"}">
          <span class="collection-symbol">
            ${discovered ? "✿" : "?"}
          </span>
          <span>
            <strong>
              ${discovered ? escapeHtml(cultivar.name) : "Cultivar desconhecido"}
            </strong>
            <small>
              ${discovered ? `Traço: ${escapeHtml(cultivar.trait)}` : "Ainda não descoberto"}
            </small>
          </span>
          <span class="collection-status">
            ${discovered ? "✓" : "·"}
          </span>
        </div>
      `;
    })
    .join("");
}

function renderPlantDetails(now: number): string {
  const state = engine.getState();

  const plant = state.plants.find(
    (item) => item.id === selectedPlantId,
  );

  if (!plant) {
    return `
      <div class="empty-details">
        <span>🌼</span>
        <p>Selecione uma planta no jardim para ver seus cuidados.</p>
      </div>
    `;
  }

  const cultivar = CULTIVARS[plant.cultivarId];
  const blooming = getPlantStage(plant, now) === "blooming";
  const canWater = !blooming && plant.wateredAt === null;

  return `
    <div class="plant-detail">
      <div class="detail-heading">
        <span class="detail-icon">${getStageIcon(plant, now)}</span>
        <div>
          <h3>${escapeHtml(cultivar.name)}</h3>
          <p>${getStageLabel(plant, now)}</p>
        </div>
      </div>

      <div class="detail-facts">
        <div>
          <small>Tempo restante</small>
          <strong>${blooming ? "Concluído" : formatTime(getRemainingGrowthSeconds(plant, now))}</strong>
        </div>
        <div>
          <small>Rega</small>
          <strong>${plant.wateredAt === null ? "Disponível" : "Já utilizada"}</strong>
        </div>
      </div>

      <div class="detail-actions">
        <button
          class="action-button water-button"
          data-action="water"
          data-plant-id="${escapeHtml(plant.id)}"
          ${canWater ? "" : "disabled"}
        >
          💧 Regar
        </button>

        <button
          class="action-button harvest-button"
          data-action="harvest"
          data-plant-id="${escapeHtml(plant.id)}"
          ${blooming ? "" : "disabled"}
        >
          ✿ Colher
        </button>
      </div>
    </div>
  `;
}

function render(): void {
  const state = engine.getState();
  const now = Date.now();

  const occupiedCells = state.plants.length;
  const discoveredCount = state.discoveredCultivarIds.length;
  const resolvedCount = state.resolvedRecipeIds.length;

  if (
    !state.discoveredCultivarIds.includes(selectedCultivar) ||
    state.inventory[selectedCultivar] <= 0
  ) {
    const available = state.discoveredCultivarIds.find(
      (id) => state.inventory[id] > 0,
    );

    if (available) {
      selectedCultivar = available;
    }
  }

  app.innerHTML = `
    <header class="topbar">
      <a class="brand" href="#" aria-label="Jardim Secreto">
        <span class="brand-mark">✿</span>
        <span>
          <strong>Jardim Secreto</strong>
          <small>Um mundo em crescimento</small>
        </span>
      </a>

      <div class="topbar-stats">
        <div class="top-stat">
          <span>🌱</span>
          <strong>${occupiedCells}/3</strong>
          <small>Plantas</small>
        </div>
        <div class="top-stat">
          <span>📖</span>
          <strong>${discoveredCount}/5</strong>
          <small>Descobertas</small>
        </div>
      </div>
    </header>

    <main class="main-layout">
      <section class="welcome-section">
        <div>
          <p class="eyebrow">SEU PEQUENO REFÚGIO</p>
          <h1>Onde a magia <em>floresce.</em></h1>
          <p class="welcome-description">
            Cuide das suas plantas, descubra novos cultivares
            e veja seu jardim ganhar vida.
          </p>
        </div>
        <div class="welcome-decoration">✿</div>
      </section>

      <section class="game-layout">
        <div class="garden-panel panel">
          <div class="panel-heading">
            <div>
              <p class="eyebrow">ÁREA DE CULTIVO</p>
              <h2>Meu jardim</h2>
            </div>
            <span class="garden-counter">${occupiedCells} de 3 plantas</span>
          </div>

          <div class="garden-grid">
            ${Array.from({ length: 4 }, (_, row) =>
              Array.from({ length: 4 }, (_, column) =>
                renderGardenCell(row, column, now),
              ).join(""),
            ).join("")}
          </div>

          <div class="garden-legend">
            <span><i class="legend-dot seed-dot"></i> Germinando</span>
            <span><i class="legend-dot growing-dot"></i> Crescendo</span>
            <span><i class="legend-dot bloom-dot"></i> Florescendo</span>
          </div>

          <div class="feedback ${feedback.includes("não") || feedback.includes("inválid") ? "feedback-error" : ""}">
            <span>✧</span>
            <p>${escapeHtml(feedback)}</p>
          </div>
        </div>

        <aside class="side-column">
          <section class="panel inventory-panel">
            <div class="panel-heading">
              <div>
                <p class="eyebrow">SUAS SEMENTES</p>
                <h2>Inventário</h2>
              </div>
              <span class="panel-icon">🌰</span>
            </div>

            <p class="panel-description">
              Escolha uma semente para plantar em um espaço vazio.
            </p>

            <div class="seed-list">
              ${renderSeedInventory()}
            </div>
          </section>

          <section class="panel details-panel">
            <div class="panel-heading">
              <div>
                <p class="eyebrow">CUIDADOS</p>
                <h2>Minha planta</h2>
              </div>
              <span class="panel-icon">🌿</span>
            </div>

            ${renderPlantDetails(now)}
          </section>
        </aside>
      </section>

      <section class="panel collection-panel">
        <div class="panel-heading">
          <div>
            <p class="eyebrow">HERBÁRIO</p>
            <h2>Minha coleção</h2>
          </div>
          <span class="collection-counter">${discoveredCount} de 5 descobertos</span>
        </div>

        <p class="panel-description">
          Cada combinação revela um novo cultivar. Descubra todos!
        </p>

        <div class="collection-grid">
          ${renderCollection()}
        </div>
      </section>

      <section class="discovery-summary">
        <div>
          <span class="summary-icon">✨</span>
          <div>
            <strong>Descobertas realizadas</strong>
            <small>Receitas especiais encontradas no jardim</small>
          </div>
        </div>
        <strong class="summary-number">${resolvedCount}/${Object.keys(RECIPES).length}</strong>
      </section>
    </main>

    <footer class="footer">
      <span>Jardim Secreto</span>
      <span>Feito para florescer com o tempo ✿</span>
    </footer>
  `;
}

app.addEventListener("click", (event) => {
  const target = event.target;

  if (!(target instanceof Element)) {
    return;
  }

  const button = target.closest<HTMLButtonElement>("[data-action]");

  if (!button || button.disabled) {
    return;
  }

  const action = button.dataset.action;

  if (action === "select-cultivar") {
    const cultivarId = button.dataset.cultivar as CultivarId;

    if (CULTIVARS[cultivarId]) {
      selectedCultivar = cultivarId;
      selectedPlantId = null;
    }

    render();
    return;
  }

  if (action === "select-plant") {
    selectedPlantId = button.dataset.plantId ?? null;
    render();
    return;
  }

  if (action === "plant") {
    const row = Number(button.dataset.row);
    const column = Number(button.dataset.column);

    const result = engine.plantSeed(selectedCultivar, {
      row,
      column,
    });

    feedback = result.success
      ? `${CULTIVARS[selectedCultivar].name} foi plantada com sucesso!`
      : result.reason;

    selectedPlantId = null;
    render();
    return;
  }

  if (action === "water") {
    const plantId = button.dataset.plantId;

    if (plantId) {
      const result = engine.waterPlant(plantId);

      feedback = result.success
        ? "Sua planta recebeu água e terá seu crescimento acelerado!"
        : result.reason;
    }

    render();
    return;
  }

  if (action === "harvest") {
    const plantId = button.dataset.plantId;

    if (plantId) {
      const result = engine.harvestPlant(plantId);

      feedback = result.success
        ? "Colheita concluída! Você recebeu 2 novas sementes."
        : result.reason;

      selectedPlantId = null;
    }

    render();
  }
});

const initialRefresh = engine.refresh();

if (!initialRefresh.success) {
  feedback = initialRefresh.reason;
}

render();

window.setInterval(() => {
  const result = engine.refresh();

  if (!result.success) {
    feedback = result.reason;
  }

  render();
}, 1000);
