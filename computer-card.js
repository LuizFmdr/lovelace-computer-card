// One card per computer: current CPU, GPU, RAM and temperatures on top, 24 hours of history below.
// The charts are Home Assistant's own history-graph cards, so axes, tooltips and themes come with them.

const METRICS = [
  { key: "cpu", label: "CPU", light: "#257de0", dark: "#338ced" },
  { key: "gpu", label: "GPU", light: "#f47230", dark: "#e76624" },
  { key: "ram", label: "RAM", light: "#00b894", dark: "#00a888" },
];

const STYLE = `
  ha-card { padding: 16px; display: flex; flex-direction: column; gap: 16px; }
  button { all: unset; box-sizing: border-box; cursor: pointer; border-radius: 8px; }
  button:focus-visible { outline: 2px solid var(--primary-color); }
  header { display: flex; align-items: center; gap: 12px; }
  header ha-icon { --mdc-icon-size: 28px; color: var(--secondary-text-color); }
  header > div { flex: 1; min-width: 0; }
  h2 { margin: 0; font-size: 1.25rem; font-weight: 500; line-height: 1.3; }
  .muted { color: var(--secondary-text-color); font-size: 0.8125rem; line-height: 1.4; }
  .status::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 6px;
    border-radius: 50%; background: var(--success-color, #43a047); }
  .offline .status::before { background: var(--disabled-text-color, #9e9e9e); }
  .offline .metrics { opacity: 0.5; }
  .metrics { container-type: inline-size; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .metrics button { padding: 10px 12px; background: var(--secondary-background-color); }
  .name { display: flex; align-items: center; gap: 6px; }
  .name i { width: 10px; height: 10px; border-radius: 3px; }
  /* Shrinks with the tile, so "100.0%" fits on a narrow phone. */
  .value { font-size: clamp(0.875rem, 9cqi - 8px, 1.5rem); line-height: 1.4; }
  .value, .value + .muted { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chart { --ha-card-background: transparent; --ha-card-border-width: 0; --ha-card-box-shadow: none; margin: 4px -16px 0; }
  .info { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px 16px; }
  .info button { min-width: 0; }
  .info .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;

const isOffline = (state) => !state || ["unavailable", "unknown"].includes(state.state);

const el = (tag, className, ...children) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
};

class ComputerCard extends HTMLElement {
  static getStubConfig() {
    return { title: "Computer", cpu: { usage: "sensor.cpu_usage" } };
  }

  setConfig(config) {
    if (!config.cpu?.usage) throw new Error("cpu.usage is required");
    this._config = config;
    this._dark = undefined;
    if (this._hass) this.hass = this._hass;
  }

  set hass(hass) {
    this._hass = hass;
    const dark = Boolean(hass.themes?.darkMode);
    if (dark !== this._dark) {
      this._dark = dark;
      this._build();
    }
    this._update();
  }

  getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  _build() {
    const { title, subtitle, icon = "mdi:desktop-classic", hours_to_show = 24, info = [] } = this._config;
    const metrics = METRICS.filter(({ key }) => this._config[key]?.usage).map((metric) => ({
      ...metric,
      ...this._config[metric.key],
      color: this._dark ? metric.dark : metric.light,
    }));

    this._bound = [];
    this._charts = [];

    const iconNode = el("ha-icon");
    iconNode.setAttribute("icon", icon);
    this._status = el("span", "muted status");
    const header = el("header", "", iconNode, el("div", "", el("h2", "", title), el("div", "muted", subtitle ?? "")), this._status);

    const tiles = metrics.map((metric) => {
      const mark = el("i");
      mark.style.background = metric.color;
      return this._button(
        metric.usage,
        metric.label,
        el("div", "name muted", mark, metric.label),
        this._bind("value", metric.usage),
        this._bind("muted", metric.temperature ?? metric.detail)
      );
    });

    const rows = info.map(({ entity, name }) =>
      this._button(entity, name, el("div", "muted", name), this._bind("text", entity))
    );

    const usage = el("section", "", el("div", "muted", `Usage, last ${hours_to_show} h`));
    const temperature = el("section", "", el("div", "muted", `Temperature, last ${hours_to_show} h`));
    this._card = el("ha-card", "", header, el("div", "metrics", ...tiles), usage);
    this._addChart(usage, metrics, "usage", { min_y_axis: 0, max_y_axis: 100 });
    if (metrics.some((metric) => metric.temperature)) {
      this._card.append(temperature);
      this._addChart(temperature, metrics, "temperature", {});
    }
    if (rows.length) this._card.append(el("div", "info", ...rows));

    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this.shadowRoot.replaceChildren(el("style", "", STYLE), this._card);
  }

  async _addChart(section, metrics, field, options) {
    // A theme change can rebuild the card while the helpers load.
    const charts = this._charts;
    const helpers = await window.loadCardHelpers();
    const chart = helpers.createCardElement({
      type: "history-graph",
      hours_to_show: this._config.hours_to_show ?? 24,
      entities: metrics
        .filter((metric) => metric[field])
        .map((metric) => ({ entity: metric[field], name: metric.label, color: metric.color })),
      ...options,
    });
    chart.hass = this._hass;
    charts.push(chart);
    section.append(el("div", "chart", chart));
  }

  _bind(className, entity) {
    const node = el("div", className);
    if (entity) this._bound.push({ node, entity });
    return node;
  }

  _button(entity, label, ...children) {
    const button = el("button", "", ...children);
    button.setAttribute("aria-label", `${label} details`);
    button.addEventListener("click", () =>
      this.dispatchEvent(
        new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: entity } })
      )
    );
    return button;
  }

  _update() {
    const { states } = this._hass;
    const online = !isOffline(states[this._config.cpu.usage]);
    this._card.classList.toggle("offline", !online);
    this._status.textContent = online ? "Online" : "Offline";
    for (const { node, entity } of this._bound) {
      const state = states[entity];
      node.textContent = !state ? "Not found" : isOffline(state) ? "–" : this._hass.formatEntityState(state);
    }
    for (const chart of this._charts) chart.hass = this._hass;
  }
}

customElements.define("computer-card", ComputerCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "computer-card",
  name: "Computer Card",
  description: "CPU, GPU, RAM and temperatures of one computer, with history",
});
