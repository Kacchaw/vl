/**
 * Vértice 4.0 — relatórios interativos sem biblioteca externa.
 * SVG, filtros e detalhamento funcionam localmente e sem API.
 */
(() => {
  let rangeMonths = 6;
  let chartSeries = [];
  let selectedCategory = null;
  const visibleSeries = { income: true, expense: true };
  const colors = ["#167a55", "#e07866", "#d7a62f", "#4d7f9f", "#8a67a8", "#87978f"];

  function ensureMarkup() {
    const chart = document.querySelector("#evolutionChart");
    if (!chart) return;
    const card = chart.closest(".content-card");
    const titleRow = card?.querySelector(".section-title-row");
    const title = titleRow?.querySelector("h2");
    if (title) title.textContent = "Receitas e despesas";
    titleRow?.classList.add("stacked-mobile");
    if (titleRow && !document.querySelector("#reportRangeSelect")) {
      titleRow.insertAdjacentHTML("beforeend", '<div class="chart-controls"><label for="reportRangeSelect">Período</label><select class="compact-input" id="reportRangeSelect"><option value="6">6 meses</option><option value="12">12 meses</option></select></div>');
    }
    if (!document.querySelector("#reportSummaryGrid")) {
      titleRow?.insertAdjacentHTML("afterend", '<div class="report-summary-grid" id="reportSummaryGrid"></div>');
    }
    if (!chart.closest(".interactive-chart-shell")) {
      const shell = document.createElement("div");
      shell.className = "interactive-chart-shell";
      chart.parentNode.insertBefore(shell, chart);
      shell.appendChild(chart);
      shell.insertAdjacentHTML("beforeend", '<div class="chart-tooltip" hidden id="chartTooltip"></div>');
    }
    chart.className = "evolution-chart interactive";
    const legend = card?.querySelector(".chart-legend");
    if (legend && !legend.classList.contains("interactive-legend")) {
      legend.classList.add("interactive-legend");
      legend.innerHTML = '<button aria-pressed="true" data-report-series="income" type="button"><i class="legend-dot income"></i>Receitas</button><button aria-pressed="true" data-report-series="expense" type="button"><i class="legend-dot expense"></i>Despesas</button><span>Toque em um ponto para ver detalhes</span>';
    }
    document.querySelector("#reportCategoryBars")?.classList.add("interactive-category-chart");
  }

  function compactCurrency(value) {
    return new Intl.NumberFormat("pt-BR", {
      notation: "compact",
      compactDisplay: "short",
      maximumFractionDigits: 1,
    }).format(Number(value) || 0);
  }

  function linePath(points) {
    return points.map((point, index) => `${index ? "L" : "M"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  }

  function renderSummary(series) {
    const income = series.reduce((sum, month) => sum + month.income, 0);
    const expense = series.reduce((sum, month) => sum + month.expense, 0);
    const result = income - expense;
    const average = result / Math.max(1, series.length);
    const container = document.querySelector("#reportSummaryGrid");
    if (!container) return;
    container.innerHTML = [
      ["Receitas no período", income, "income"],
      ["Despesas no período", expense, "expense"],
      ["Resultado acumulado", result, result >= 0 ? "income" : "expense"],
      ["Média mensal", average, average >= 0 ? "income" : "expense"],
    ].map(([label, value, tone]) => `<article><span>${escapeHtml(label)}</span><strong class="${tone}">${escapeHtml(FinanceCore.fmtBRL(value))}</strong></article>`).join("");
  }

  renderEvolutionChart = function interactiveEvolutionChart() {
    ensureMarkup();
    const series = FinanceCore.monthlySeries(state, rangeMonths);
    chartSeries = series;
    renderSummary(series);
    const values = series.flatMap((month) => [
      visibleSeries.income ? month.income : 0,
      visibleSeries.expense ? month.expense : 0,
    ]);
    const max = Math.max(1, ...values);
    const width = 720;
    const height = 270;
    const left = 60;
    const right = 20;
    const top = 18;
    const bottom = 42;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const xAt = (index) => left + (index / Math.max(1, series.length - 1)) * plotWidth;
    const yAt = (value) => top + plotHeight - (Number(value || 0) / max) * plotHeight;
    const incomePoints = series.map((month, index) => ({ x: xAt(index), y: yAt(month.income) }));
    const expensePoints = series.map((month, index) => ({ x: xAt(index), y: yAt(month.expense) }));
    const grid = Array.from({ length: 5 }, (_, index) => {
      const ratio = index / 4;
      const y = top + ratio * plotHeight;
      return `<g class="chart-grid-line"><line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}"></line><text x="${left - 9}" y="${y + 4}" text-anchor="end">${escapeHtml(compactCurrency(max * (1 - ratio)))}</text></g>`;
    }).join("");
    const line = (kind, points) => visibleSeries[kind]
      ? `<path class="chart-area ${kind}" d="${linePath(points)} L ${points.at(-1).x} ${top + plotHeight} L ${points[0].x} ${top + plotHeight} Z"></path><path class="chart-line ${kind}" d="${linePath(points)}"></path>`
      : "";
    const points = series.map((month, index) => {
      const x = xAt(index);
      const label = `${month.fullLabel}. Receitas ${FinanceCore.fmtBRL(month.income)}. Despesas ${FinanceCore.fmtBRL(month.expense)}. Resultado ${FinanceCore.fmtBRL(month.income - month.expense)}.`;
      return `<g class="chart-hit" data-chart-index="${index}" data-chart-x="${x.toFixed(1)}" tabindex="0" role="button" aria-label="${escapeHtml(label)}"><rect x="${x - Math.max(18, plotWidth / series.length / 2)}" y="${top}" width="${Math.max(36, plotWidth / series.length)}" height="${plotHeight}" fill="transparent"></rect>${visibleSeries.income ? `<circle class="chart-point income" cx="${x}" cy="${yAt(month.income)}" r="4.5"></circle>` : ""}${visibleSeries.expense ? `<circle class="chart-point expense" cx="${x}" cy="${yAt(month.expense)}" r="4.5"></circle>` : ""}<text class="chart-month-label" x="${x}" y="${height - 15}" text-anchor="middle">${escapeHtml(month.label)}</text></g>`;
    }).join("");
    document.querySelector("#evolutionChart").innerHTML = `<svg aria-label="Gráfico interativo de receitas e despesas" role="img" viewBox="0 0 ${width} ${height}">${grid}${line("income", incomePoints)}${line("expense", expensePoints)}${points}</svg>`;
    document.querySelectorAll("[data-report-series]").forEach((button) => {
      button.setAttribute("aria-pressed", String(visibleSeries[button.dataset.reportSeries]));
      button.classList.toggle("muted", !visibleSeries[button.dataset.reportSeries]);
    });
  };

  function expensesByCategory() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(1);
    start.setMonth(start.getMonth() - rangeMonths + 1);
    const totals = new Map();
    FinanceCore.settledTransactions(state.transactions)
      .filter((transaction) => transaction.type === "expense" && new Date(transaction.date) >= start)
      .forEach((transaction) => totals.set(transaction.category, (totals.get(transaction.category) || 0) + Number(transaction.amount || 0)));
    return [...totals.entries()].sort((a, b) => b[1] - a[1]);
  }

  function renderCategoryChart() {
    const container = document.querySelector("#reportCategoryBars");
    if (!container) return;
    const source = expensesByCategory();
    if (!source.length) {
      container.innerHTML = '<div class="empty-state">Registre despesas para visualizar a composição interativa.</div>';
      return;
    }
    const items = source.slice(0, 5).map(([key, value]) => ({ key, label: FinanceCore.labelFor(key, state.customCategories), value }));
    const remainder = source.slice(5);
    if (remainder.length) items.push({ key: "__other__", label: "Outras", value: remainder.reduce((sum, [, value]) => sum + value, 0) });
    const total = items.reduce((sum, item) => sum + item.value, 0);
    if (!items.some((item) => item.key === selectedCategory)) selectedCategory = items[0].key;
    const selected = items.find((item) => item.key === selectedCategory) || items[0];
    let progress = 0;
    const segments = items.map((item, index) => {
      const start = progress;
      progress += (item.value / total) * 100;
      return `${colors[index]} ${start.toFixed(2)}% ${progress.toFixed(2)}%`;
    }).join(", ");
    const share = (selected.value / total) * 100;
    const legend = items.map((item, index) => {
      const itemShare = (item.value / total) * 100;
      return `<button class="${item.key === selected.key ? "active" : ""}" data-report-category="${escapeHtml(item.key)}" type="button"><i style="background:${colors[index]}"></i><span><strong>${escapeHtml(item.label)}</strong><small>${escapeHtml(FinanceCore.fmtBRL(item.value))} · ${escapeHtml(FinanceCore.fmtPct(itemShare))}</small></span></button>`;
    }).join("");
    container.innerHTML = `<div class="donut-chart" role="img" aria-label="Composição das despesas por categoria" style="--donut-segments:conic-gradient(${segments})"><div><span>Despesas</span><strong>${escapeHtml(FinanceCore.fmtBRL(total))}</strong><small>${rangeMonths} meses</small></div></div><div class="category-chart-copy"><div class="category-detail"><span>Categoria selecionada</span><strong>${escapeHtml(selected.label)}</strong><small>${escapeHtml(FinanceCore.fmtBRL(selected.value))} · ${escapeHtml(FinanceCore.fmtPct(share))} do total</small></div><div class="category-chart-legend">${legend}</div></div>`;
  }

  renderReports = function interactiveReports() {
    ensureMarkup();
    renderEvolutionChart();
    renderDre();
    const currentExpenses = FinanceCore.expensesByCategory(state, 0);
    renderCategoryChart();
    renderBudgets(currentExpenses);
    renderFilteredTransactions();
    globalThis.ProfileInterface?.apply();
  };

  function showTooltip(target, event) {
    const index = Number(target?.dataset.chartIndex);
    const month = chartSeries[index];
    const tooltip = document.querySelector("#chartTooltip");
    const shell = document.querySelector(".interactive-chart-shell");
    if (!month || !tooltip || !shell) return;
    tooltip.innerHTML = `<strong>${escapeHtml(month.fullLabel)}</strong><span class="income">Receitas: ${escapeHtml(FinanceCore.fmtBRL(month.income))}</span><span class="expense">Despesas: ${escapeHtml(FinanceCore.fmtBRL(month.expense))}</span><span>Resultado: ${escapeHtml(FinanceCore.fmtBRL(month.income - month.expense))}</span>`;
    tooltip.hidden = false;
    const rect = shell.getBoundingClientRect();
    const pointerX = Number.isFinite(event?.clientX) && event.clientX > 0
      ? event.clientX - rect.left
      : (Number(target.dataset.chartX) / 720) * rect.width;
    tooltip.style.left = `${Math.max(72, Math.min(rect.width - 72, pointerX))}px`;
  }

  document.addEventListener("change", (event) => {
    if (event.target.id !== "reportRangeSelect") return;
    rangeMonths = Number(event.target.value) === 12 ? 12 : 6;
    selectedCategory = null;
    renderReports();
  });

  document.addEventListener("click", (event) => {
    const seriesButton = event.target.closest("[data-report-series]");
    if (seriesButton) {
      const kind = seriesButton.dataset.reportSeries;
      const other = kind === "income" ? "expense" : "income";
      if (visibleSeries[kind] && !visibleSeries[other]) return;
      visibleSeries[kind] = !visibleSeries[kind];
      renderEvolutionChart();
      return;
    }
    const categoryButton = event.target.closest("[data-report-category]");
    if (categoryButton) {
      selectedCategory = categoryButton.dataset.reportCategory;
      renderCategoryChart();
      return;
    }
    const point = event.target.closest(".chart-hit");
    if (point) showTooltip(point, event);
  });

  document.addEventListener("pointerover", (event) => {
    const point = event.target.closest(".chart-hit");
    if (point) showTooltip(point, event);
  });
  document.addEventListener("pointermove", (event) => {
    const point = event.target.closest(".chart-hit");
    if (point) showTooltip(point, event);
  });
  document.addEventListener("pointerleave", (event) => {
    if (!event.target.closest?.("#evolutionChart")) return;
    const tooltip = document.querySelector("#chartTooltip");
    if (tooltip) tooltip.hidden = true;
  }, true);
  document.addEventListener("focusin", (event) => {
    const point = event.target.closest?.(".chart-hit");
    if (point) showTooltip(point);
  });
  document.addEventListener("keydown", (event) => {
    const point = event.target.closest?.(".chart-hit");
    if (point && ["Enter", " "].includes(event.key)) {
      event.preventDefault();
      showTooltip(point);
    }
  });

  document.addEventListener("DOMContentLoaded", ensureMarkup);
  window.addEventListener("fluxo-ready", () => {
    ensureMarkup();
    if (document.querySelector("#tab-reports")?.classList.contains("active")) renderReports();
  });

  globalThis.InteractiveReports = Object.freeze({
    ensureMarkup,
    render: () => renderReports(),
  });
})();
