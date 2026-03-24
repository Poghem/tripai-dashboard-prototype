const source = window.AA_DASHBOARD_DATA || { flights: [] };

const STAGES = [
  { key: "taxiOutCo2", label: "Taxi Out" },
  { key: "takeoffCo2", label: "Takeoff" },
  { key: "climboutCo2", label: "Climb Out" },
  { key: "cruiseCo2", label: "Cruise" },
  { key: "approachCo2", label: "Approach" },
  { key: "taxiInCo2", label: "Taxi In" },
  { key: "totalCo2", label: "Total CO2" },
];

const STAGE_LOOKUP = new Map(STAGES.map((stage) => [stage.key, stage.label]));

const formatters = {
  tons: new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  whole: new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }),
  date: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }),
  shortDate: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }),
};

const elements = {
  reportingWindow: document.getElementById("reporting-window"),
  reportingWindowNote: document.getElementById("reporting-window-note"),
  sampleSize: document.getElementById("sample-size"),
  sampleSizeNote: document.getElementById("sample-size-note"),
  topRiskRoute: document.getElementById("top-risk-route"),
  topRiskRouteNote: document.getElementById("top-risk-route-note"),
  kpiTotal: document.getElementById("kpi-total"),
  kpiTotalNote: document.getElementById("kpi-total-note"),
  kpiStage: document.getElementById("kpi-stage"),
  kpiStageNote: document.getElementById("kpi-stage-note"),
  kpiDate: document.getElementById("kpi-date"),
  kpiDateNote: document.getElementById("kpi-date-note"),
  kpiAircraft: document.getElementById("kpi-aircraft"),
  kpiAircraftNote: document.getElementById("kpi-aircraft-note"),
  stageFilter: document.getElementById("stage-filter"),
  routeFilter: document.getElementById("route-filter"),
  flightFilter: document.getElementById("flight-filter"),
  dateFilter: document.getElementById("date-filter"),
  aircraftFilter: document.getElementById("aircraft-filter"),
  resetFilters: document.getElementById("reset-filters"),
  detailScope: document.getElementById("detail-scope"),
  routeNote: document.getElementById("route-note"),
  routeChart: document.getElementById("route-chart"),
  dateNote: document.getElementById("date-note"),
  dateChart: document.getElementById("date-chart"),
  stageNote: document.getElementById("stage-note"),
  stageProfile: document.getElementById("stage-profile"),
  stageSummary: document.getElementById("stage-summary"),
  aircraftNote: document.getElementById("aircraft-note"),
  aircraftChart: document.getElementById("aircraft-chart"),
  detailNote: document.getElementById("detail-note"),
  detailMetrics: document.getElementById("detail-metrics"),
  detailTable: document.getElementById("detail-table"),
};

const allFlights = (source.flights || [])
  .filter((flight) => flight.isOperating)
  .map((flight) => ({
    ...flight,
    dateObj: flight.scheduledDepartureDate ? new Date(`${flight.scheduledDepartureDate}T00:00:00`) : null,
  }));

const state = {
  stageKey: "totalCo2",
  route: "all",
  flightNumber: "all",
  scheduledDepartureDate: "all",
  aircraftType: "all",
};

function formatTons(value) {
  return `${formatters.tons.format(value || 0)} MT`;
}

function metricLabel(stageKey = state.stageKey) {
  return STAGE_LOOKUP.get(stageKey) || "Total CO2";
}

function metricValue(flight, stageKey = state.stageKey) {
  return Number(flight[stageKey]) || 0;
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

function sortAlpha(values) {
  return [...values].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

function sumBy(items, stageKey = state.stageKey) {
  return items.reduce((total, item) => total + metricValue(item, stageKey), 0);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function classifyRisk(index, length) {
  if (length <= 1) {
    return "high";
  }
  const topBand = Math.max(1, Math.ceil(length * 0.34));
  const midBand = Math.max(1, Math.ceil(length * 0.33));
  if (index < topBand) {
    return "high";
  }
  if (index < topBand + midBand) {
    return "medium";
  }
  return "low";
}

function getRiskColor(risk) {
  if (risk === "high") {
    return "#bf2f24";
  }
  if (risk === "medium") {
    return "#d4a72c";
  }
  if (risk === "low") {
    return "#2f7a4b";
  }
  return "#7a8591";
}

function groupTotals(items, key, stageKey = state.stageKey) {
  const groups = new Map();
  items.forEach((item) => {
    const groupKey = item[key] || "Unknown";
    groups.set(groupKey, (groups.get(groupKey) || 0) + metricValue(item, stageKey));
  });
  return [...groups.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}

function getFilteredFlights(excludeKey = null) {
  return allFlights.filter((flight) => {
    if (excludeKey !== "route" && state.route !== "all" && flight.route !== state.route) {
      return false;
    }
    if (excludeKey !== "flightNumber" && state.flightNumber !== "all" && flight.flightNumber !== state.flightNumber) {
      return false;
    }
    if (
      excludeKey !== "scheduledDepartureDate"
      && state.scheduledDepartureDate !== "all"
      && flight.scheduledDepartureDate !== state.scheduledDepartureDate
    ) {
      return false;
    }
    if (excludeKey !== "aircraftType" && state.aircraftType !== "all" && flight.aircraftType !== state.aircraftType) {
      return false;
    }
    return true;
  });
}

function populateSelect(select, items, allLabel, currentValue, valueFormatter = (value) => value) {
  const available = sortAlpha(items);
  select.innerHTML = [
    `<option value="all">${escapeHtml(allLabel)}</option>`,
    ...available.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(valueFormatter(value))}</option>`),
  ].join("");

  if (currentValue !== "all" && available.includes(currentValue)) {
    select.value = currentValue;
  } else {
    select.value = "all";
  }
}

function syncFilters() {
  const stageOptions = STAGES.map((stage) => `<option value="${stage.key}">${escapeHtml(stage.label)}</option>`);
  elements.stageFilter.innerHTML = stageOptions.join("");
  elements.stageFilter.value = state.stageKey;

  populateSelect(
    elements.routeFilter,
    uniqueValues(getFilteredFlights("route").map((flight) => flight.route)),
    "All routes",
    state.route
  );
  state.route = elements.routeFilter.value;

  populateSelect(
    elements.flightFilter,
    uniqueValues(getFilteredFlights("flightNumber").map((flight) => flight.flightNumber)),
    "All flight numbers",
    state.flightNumber
  );
  state.flightNumber = elements.flightFilter.value;

  populateSelect(
    elements.dateFilter,
    uniqueValues(getFilteredFlights("scheduledDepartureDate").map((flight) => flight.scheduledDepartureDate)),
    "All dates",
    state.scheduledDepartureDate,
    (value) => formatters.date.format(new Date(`${value}T00:00:00`))
  );
  state.scheduledDepartureDate = elements.dateFilter.value;

  populateSelect(
    elements.aircraftFilter,
    uniqueValues(getFilteredFlights("aircraftType").map((flight) => flight.aircraftType)),
    "All aircraft types",
    state.aircraftType
  );
  state.aircraftType = elements.aircraftFilter.value;
}

function renderMeta(filteredFlights) {
  const dates = sortAlpha(uniqueValues(filteredFlights.map((flight) => flight.scheduledDepartureDate)));
  const routeTotals = groupTotals(filteredFlights, "route");
  const topRoute = routeTotals[0];

  if (!dates.length) {
    elements.reportingWindow.textContent = "-";
    elements.reportingWindowNote.textContent = "No reporting dates match the current detail filters.";
    elements.sampleSize.textContent = "0";
    elements.sampleSizeNote.textContent = "No flights are visible in the filtered slice.";
    elements.topRiskRoute.textContent = "-";
    elements.topRiskRouteNote.textContent = "No route total available.";
    return;
  }

  elements.reportingWindow.textContent = `${formatters.date.format(new Date(`${dates[0]}T00:00:00`))} to ${formatters.date.format(new Date(`${dates[dates.length - 1]}T00:00:00`))}`;
  elements.reportingWindowNote.textContent = `${formatters.whole.format(dates.length)} date buckets visible in the current slice`;
  elements.sampleSize.textContent = formatters.whole.format(filteredFlights.length);
  elements.sampleSizeNote.textContent = `${formatters.whole.format(source.rowCount || allFlights.length)} sampled records remain the prototype ceiling`;
  elements.topRiskRoute.textContent = topRoute ? topRoute.label : "-";
  elements.topRiskRouteNote.textContent = topRoute ? `${formatTons(topRoute.value)} for ${metricLabel()} in the current slice` : "No route total available.";
}

function renderKpis(filteredFlights) {
  const totalMetric = sumBy(filteredFlights);
  const stageTotals = STAGES
    .filter((stage) => stage.key !== "totalCo2")
    .map((stage) => ({
    key: stage.key,
    label: stage.label,
    value: filteredFlights.reduce((total, flight) => total + metricValue(flight, stage.key), 0),
    }));
  const highestStage = [...stageTotals].sort((a, b) => b.value - a.value)[0];
  const dateBuckets = getDateBuckets(filteredFlights);
  const peakDate = [...dateBuckets].sort((a, b) => b.value - a.value)[0];
  const aircraftTotals = groupTotals(filteredFlights, "aircraftType");
  const lowestAircraft = [...aircraftTotals].filter((item) => item.value > 0).sort((a, b) => a.value - b.value)[0];

  elements.kpiTotal.textContent = formatTons(totalMetric);
  elements.kpiTotalNote.textContent = `${metricLabel()} across the current filtered flight slice.`;
  elements.kpiStage.textContent = highestStage ? highestStage.label : "-";
  elements.kpiStageNote.textContent = highestStage ? `${formatTons(highestStage.value)} across all visible flights` : "No stage total available.";
  elements.kpiDate.textContent = peakDate ? peakDate.label : "-";
  elements.kpiDateNote.textContent = peakDate ? `${formatTons(peakDate.value)} in the highest visible date bucket` : "No date total available.";
  elements.kpiAircraft.textContent = lowestAircraft ? lowestAircraft.label : "-";
  elements.kpiAircraftNote.textContent = lowestAircraft ? `${formatTons(lowestAircraft.value)} at the lowest end of the aircraft comparison` : "No aircraft total available.";
}

function renderScope() {
  const scopeItems = [
    { label: "Stage", value: metricLabel() },
    { label: "Route", value: state.route === "all" ? "All routes" : state.route },
    { label: "Flight", value: state.flightNumber === "all" ? "All flight numbers" : state.flightNumber },
    {
      label: "Date",
      value: state.scheduledDepartureDate === "all"
        ? "All dates"
        : formatters.date.format(new Date(`${state.scheduledDepartureDate}T00:00:00`)),
    },
    { label: "Aircraft", value: state.aircraftType === "all" ? "All aircraft types" : state.aircraftType },
  ];

  elements.detailScope.innerHTML = scopeItems.map((item) => `
    <span class="scope-pill"><strong>${escapeHtml(item.label)}:</strong>${escapeHtml(item.value)}</span>
  `).join("");
}

function renderVerticalAxisChart(container, items, options = {}) {
  if (!items.length) {
    container.innerHTML = `<div class="stage-chip neutral"><strong>No data</strong><span>No chart values are available.</span></div>`;
    return;
  }

  const width = options.width || 720;
  const height = options.height || 360;
  const left = options.left || 72;
  const right = options.right || 18;
  const top = options.top || 24;
  const bottom = options.bottom || 86;
  const innerWidth = width - left - right;
  const innerHeight = height - top - bottom;
  const max = Math.max(...items.map((item) => item.value), 1);
  const band = innerWidth / Math.max(items.length, 1);
  const barWidth = Math.min(42, band * 0.58);

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const y = top + innerHeight - (ratio * innerHeight);
    const value = max * ratio;
    return `
      <line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="#d6dde6" stroke-width="1"></line>
      <text x="${left - 10}" y="${y + 4}" text-anchor="end" font-size="11" fill="#5b6470">${formatters.tons.format(value)}</text>
    `;
  }).join("");

  const bars = items.map((item, index) => {
    const risk = item.risk || classifyRisk(index, items.length);
    const barHeight = Math.max((item.value / max) * innerHeight, 8);
    const x = left + (band * index) + ((band - barWidth) / 2);
    const y = top + innerHeight - barHeight;
    const cx = x + (barWidth / 2);
    const label = item.label.length > 12 ? `${item.label.slice(0, 12)}...` : item.label;
    const selected = options.selectedValue && item.filterValue === options.selectedValue;
    const stroke = selected ? "#171b20" : "transparent";
    const strokeWidth = selected ? 3 : 0;
    const interactive = options.filterType ? "interactive" : "";
    const dataAttrs = options.filterType
      ? `data-filter-type="${escapeHtml(options.filterType)}" data-filter-value="${escapeHtml(item.filterValue || item.label)}"`
      : "";

    return `
      <g class="chart-item ${interactive}" ${dataAttrs}>
        <rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="7" fill="${getRiskColor(risk)}" stroke="${stroke}" stroke-width="${strokeWidth}"></rect>
        <text x="${cx}" y="${y - 8}" text-anchor="middle" font-size="11" fill="#171b20">${formatters.tons.format(item.value)}</text>
        <text x="${cx}" y="${height - bottom + 18}" text-anchor="end" transform="rotate(-38 ${cx} ${height - bottom + 18})" font-size="11" fill="#5b6470">${escapeHtml(label)}</text>
      </g>
    `;
  }).join("");

  container.innerHTML = `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(options.ariaLabel || "Chart")}">
      ${gridLines}
      <line x1="${left}" y1="${top}" x2="${left}" y2="${height - bottom}" stroke="#697380" stroke-width="2"></line>
      <line x1="${left}" y1="${height - bottom}" x2="${width - right}" y2="${height - bottom}" stroke="#697380" stroke-width="2"></line>
      <text x="18" y="${top + (innerHeight / 2)}" transform="rotate(-90 18 ${top + (innerHeight / 2)})" font-size="12" fill="#5b6470">${escapeHtml(options.yAxisLabel || "CO2 (MT)")}</text>
      <text x="${left + (innerWidth / 2)}" y="${height - 16}" text-anchor="middle" font-size="12" fill="#5b6470">${escapeHtml(options.xAxisLabel || "")}</text>
      ${bars}
    </svg>
  `;
}

function renderHorizontalAxisChart(container, items, options = {}) {
  if (!items.length) {
    container.innerHTML = `<div class="stage-chip neutral"><strong>No data</strong><span>No chart values are available.</span></div>`;
    return;
  }

  const width = options.width || 720;
  const height = options.height || 400;
  const left = options.left || 150;
  const right = options.right || 26;
  const top = options.top || 26;
  const bottom = options.bottom || 42;
  const innerWidth = width - left - right;
  const innerHeight = height - top - bottom;
  const max = Math.max(...items.map((item) => item.value), 1);
  const band = innerHeight / Math.max(items.length, 1);
  const barHeight = Math.min(22, band * 0.58);

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const x = left + (ratio * innerWidth);
    return `
      <line x1="${x}" y1="${top}" x2="${x}" y2="${height - bottom}" stroke="#d6dde6" stroke-width="1"></line>
      <text x="${x}" y="${height - 16}" text-anchor="middle" font-size="11" fill="#5b6470">${formatters.tons.format(max * ratio)}</text>
    `;
  }).join("");

  const bars = items.map((item, index) => {
    const risk = item.risk || classifyRisk(index, items.length);
    const widthValue = Math.max((item.value / max) * innerWidth, 8);
    const y = top + (band * index) + ((band - barHeight) / 2);
    const label = item.label.length > 24 ? `${item.label.slice(0, 24)}...` : item.label;
    const selected = options.selectedValue && item.filterValue === options.selectedValue;
    const stroke = selected ? "#171b20" : "transparent";
    const strokeWidth = selected ? 3 : 0;
    const interactive = options.filterType ? "interactive" : "";
    const dataAttrs = options.filterType
      ? `data-filter-type="${escapeHtml(options.filterType)}" data-filter-value="${escapeHtml(item.filterValue || item.label)}"`
      : "";

    return `
      <g class="chart-item ${interactive}" ${dataAttrs}>
        <text x="${left - 10}" y="${y + (barHeight / 2) + 4}" text-anchor="end" font-size="12" fill="#171b20">${escapeHtml(label)}</text>
        <rect x="${left}" y="${y}" width="${widthValue}" height="${barHeight}" rx="7" fill="${getRiskColor(risk)}" stroke="${stroke}" stroke-width="${strokeWidth}"></rect>
        <text x="${left + widthValue + 8}" y="${y + (barHeight / 2) + 4}" font-size="11" fill="#5b6470">${formatters.tons.format(item.value)}</text>
      </g>
    `;
  }).join("");

  container.innerHTML = `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(options.ariaLabel || "Chart")}">
      ${gridLines}
      <line x1="${left}" y1="${top}" x2="${left}" y2="${height - bottom}" stroke="#697380" stroke-width="2"></line>
      <line x1="${left}" y1="${height - bottom}" x2="${width - right}" y2="${height - bottom}" stroke="#697380" stroke-width="2"></line>
      <text x="${left + (innerWidth / 2)}" y="${height - 16}" text-anchor="middle" font-size="12" fill="#5b6470">${escapeHtml(options.xAxisLabel || "CO2 (MT)")}</text>
      ${bars}
    </svg>
  `;
}

function getDateBuckets(items) {
  const dates = sortAlpha(uniqueValues(items.map((flight) => flight.scheduledDepartureDate)));
  return dates.map((date) => ({
    rawDate: date,
    label: formatters.shortDate.format(new Date(`${date}T00:00:00`)),
    value: items
      .filter((flight) => flight.scheduledDepartureDate === date)
      .reduce((total, flight) => total + metricValue(flight), 0),
  })).sort((a, b) => b.value - a.value);
}

function renderRouteChart(filteredFlights) {
  const routes = groupTotals(filteredFlights, "route").slice(0, 6).map((item) => ({
    ...item,
    filterValue: item.label,
  }));
  renderVerticalAxisChart(elements.routeChart, routes, {
    ariaLabel: "Carbon emissions versus route",
    xAxisLabel: "Route",
    yAxisLabel: `${metricLabel()} (MT)`,
    filterType: "route",
    selectedValue: state.route === "all" ? "" : state.route,
  });
  elements.routeNote.textContent = `${metricLabel()} is on the y-axis and route is on the x-axis. Click a bar to focus the route filter.`;
}

function renderDateChart(filteredFlights) {
  const buckets = getDateBuckets(filteredFlights)
    .sort((a, b) => a.rawDate.localeCompare(b.rawDate))
    .slice(-8);

  if (!buckets.length) {
    elements.dateChart.innerHTML = `<div class="stage-chip neutral"><strong>No data</strong><span>No date totals are available.</span></div>`;
    return;
  }

  const ranked = [...buckets].sort((a, b) => b.value - a.value);
  const riskByDate = new Map(ranked.map((bucket, index) => [bucket.rawDate, classifyRisk(index, ranked.length)]));

  renderVerticalAxisChart(elements.dateChart, buckets.map((bucket) => ({
    ...bucket,
    risk: riskByDate.get(bucket.rawDate),
    filterValue: bucket.rawDate,
  })), {
    ariaLabel: "Carbon emissions versus date",
    xAxisLabel: "Date",
    yAxisLabel: `${metricLabel()} (MT)`,
    filterType: "scheduledDepartureDate",
    selectedValue: state.scheduledDepartureDate === "all" ? "" : state.scheduledDepartureDate,
  });
  elements.dateNote.textContent = `${metricLabel()} is shown by reporting date. Use the date selector or click a bar to isolate one date bucket.`;
}

function renderAircraftChart(filteredFlights) {
  const aircraft = groupTotals(filteredFlights, "aircraftType").slice(0, 7).map((item) => ({
    ...item,
    filterValue: item.label,
  }));

  if (!aircraft.length) {
    elements.aircraftChart.innerHTML = `<div class="stage-chip neutral"><strong>No data</strong><span>No aircraft totals are available.</span></div>`;
    return;
  }

  renderHorizontalAxisChart(elements.aircraftChart, aircraft, {
    ariaLabel: "Carbon emissions versus aircraft type",
    xAxisLabel: `${metricLabel()} (MT)`,
    filterType: "aircraftType",
    selectedValue: state.aircraftType === "all" ? "" : state.aircraftType,
  });
  elements.aircraftNote.textContent = `Aircraft type is on the y-axis from strongest to weakest contributor for ${metricLabel()}. Click a bar to focus the aircraft filter.`;
}

function renderStageProfile(filteredFlights) {
  const stageData = STAGES.map((stage) => ({
    ...stage,
    value: filteredFlights.reduce((total, flight) => total + metricValue(flight, stage.key), 0),
  }));

  if (!stageData.length) {
    elements.stageProfile.innerHTML = "";
    elements.stageSummary.innerHTML = "";
    return;
  }

  const max = Math.max(...stageData.map((stage) => stage.value), 1);
  const width = 720;
  const height = 280;
  const left = 54;
  const right = 36;
  const top = 26;
  const bottom = 54;
  const step = (width - left - right) / Math.max(stageData.length - 1, 1);
  const baseline = height - bottom;

  const points = stageData.map((stage, index) => {
    const x = left + (step * index);
    const y = baseline - ((stage.value / max) * (height - top - bottom));
    return { ...stage, x, y };
  });

  const ranked = [...stageData].sort((a, b) => b.value - a.value);
  const riskMap = new Map(ranked.map((stage, index) => [stage.key, classifyRisk(index, ranked.length)]));

  const segments = points.slice(0, -1).map((point, index) => {
    const next = points[index + 1];
    const risk = riskMap.get(point.key);
    const stroke = getRiskColor(risk);
    return `<line x1="${point.x}" y1="${point.y}" x2="${next.x}" y2="${next.y}" stroke="${stroke}" stroke-width="6" stroke-linecap="round"></line>`;
  }).join("");

  const markers = points.map((point) => {
    const risk = riskMap.get(point.key);
    const selected = state.stageKey === point.key;
    const stroke = selected ? "#171b20" : "#ffffff";
    const strokeWidth = selected ? 4 : 3;
    return `
      <g class="chart-item interactive" data-filter-type="stageKey" data-filter-value="${escapeHtml(point.key)}">
        <circle cx="${point.x}" cy="${point.y}" r="7" fill="${getRiskColor(risk)}" stroke="${stroke}" stroke-width="${strokeWidth}"></circle>
        <text x="${point.x}" y="${baseline + 24}" text-anchor="middle" font-size="12" fill="#5b6470">${escapeHtml(point.label)}</text>
        <text x="${point.x}" y="${point.y - 14}" text-anchor="middle" font-size="11" fill="#171b20">${formatters.tons.format(point.value)}</text>
      </g>
    `;
  }).join("");

  const gridLines = [0.25, 0.5, 0.75, 1].map((ratio) => {
    const y = baseline - (ratio * (height - top - bottom));
    const value = max * ratio;
    return `
      <line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="#d8dee6" stroke-width="1"></line>
      <text x="${left - 10}" y="${y + 4}" text-anchor="end" font-size="11" fill="#5b6470">${formatters.tons.format(value)}</text>
    `;
  }).join("");

  elements.stageProfile.innerHTML = `
    ${gridLines}
    <line x1="${left}" y1="${baseline}" x2="${width - right}" y2="${baseline}" stroke="#6b7480" stroke-width="2"></line>
    ${segments}
    ${markers}
  `;

  elements.stageSummary.innerHTML = stageData.map((stage) => {
    const risk = riskMap.get(stage.key) || "neutral";
    const interactiveClass = stage.key === state.stageKey ? "interactive selected" : "interactive";
    return `
      <article class="stage-chip ${risk} ${interactiveClass}" data-filter-type="stageKey" data-filter-value="${escapeHtml(stage.key)}">
        <strong>${escapeHtml(stage.label)}</strong>
        <span>${formatTons(stage.value)}</span>
      </article>
    `;
  }).join("");

  elements.stageNote.textContent = "The stage profile follows the flight path direction. Click a point or stage chip to switch the metric used across the dashboard.";
}

function renderDetail(filteredFlights) {
  const sorted = [...filteredFlights].sort((a, b) => metricValue(b) - metricValue(a));
  const topFlight = sorted[0];
  const totalMetric = sumBy(filteredFlights);
  const averageMetric = filteredFlights.length ? totalMetric / filteredFlights.length : 0;

  elements.detailNote.textContent = `This view stays inside the sampled prototype but narrows the flight slice using route, flight number, date, aircraft type, and the active stage metric of ${metricLabel()}.`;

  elements.detailMetrics.innerHTML = [
    {
      label: "Flights in focus",
      value: formatters.whole.format(filteredFlights.length),
      note: "Visible operating flights after the current filters.",
    },
    {
      label: metricLabel(),
      value: formatTons(totalMetric),
      note: "Total for the active metric in the focused slice.",
    },
    {
      label: "Average per flight",
      value: formatTons(averageMetric),
      note: `Average ${metricLabel().toLowerCase()} across the visible flights.`,
    },
    {
      label: "Highest visible flight",
      value: topFlight ? topFlight.flightNumber : "-",
      note: topFlight ? `${topFlight.route} at ${formatTons(metricValue(topFlight))}` : "No matching flight.",
    },
  ].map((card) => `
    <article class="detail-metric">
      <span>${escapeHtml(card.label)}</span>
      <strong>${escapeHtml(card.value)}</strong>
      <p>${escapeHtml(card.note)}</p>
    </article>
  `).join("");

  if (!filteredFlights.length) {
    elements.detailTable.innerHTML = `
      <div class="detail-empty">
        <div class="stage-chip neutral">
          <strong>No matching flights</strong>
          <span>Adjust the drill-down filters or reset the detail view.</span>
        </div>
      </div>
    `;
    return;
  }

  const rows = sorted.slice(0, 10).map((flight) => `
    <tr>
      <td>${escapeHtml(formatters.shortDate.format(new Date(`${flight.scheduledDepartureDate}T00:00:00`)))}</td>
      <td>${escapeHtml(flight.flightNumber || "-")}</td>
      <td>${escapeHtml(flight.route || "-")}</td>
      <td>${escapeHtml(flight.aircraftType || "-")}</td>
      <td>${formatTons(metricValue(flight))}</td>
      <td>${formatTons(Number(flight.totalCo2) || 0)}</td>
    </tr>
  `).join("");

  elements.detailTable.innerHTML = `
    <table class="detail-table">
      <thead>
        <tr>
          <th>Date</th>
          <th>Flight</th>
          <th>Route</th>
          <th>Aircraft</th>
          <th>${escapeHtml(metricLabel())}</th>
          <th>Total CO2</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function applyControlValues() {
  state.stageKey = elements.stageFilter.value;
  state.route = elements.routeFilter.value;
  state.flightNumber = elements.flightFilter.value;
  state.scheduledDepartureDate = elements.dateFilter.value;
  state.aircraftType = elements.aircraftFilter.value;
}

function render() {
  syncFilters();
  const filteredFlights = getFilteredFlights();
  renderMeta(filteredFlights);
  renderKpis(filteredFlights);
  renderScope();
  renderRouteChart(filteredFlights);
  renderDateChart(filteredFlights);
  renderStageProfile(filteredFlights);
  renderAircraftChart(filteredFlights);
  renderDetail(filteredFlights);
}

function handleFilterChange() {
  applyControlValues();
  render();
}

function handleInteractiveSelection(event) {
  const target = event.target.closest("[data-filter-type]");
  if (!target) {
    return;
  }

  const filterType = target.getAttribute("data-filter-type");
  const filterValue = target.getAttribute("data-filter-value");

  if (!filterType || !filterValue || !(filterType in state)) {
    return;
  }

  state[filterType] = filterValue;
  render();
}

elements.stageFilter.addEventListener("change", handleFilterChange);
elements.routeFilter.addEventListener("change", handleFilterChange);
elements.flightFilter.addEventListener("change", handleFilterChange);
elements.dateFilter.addEventListener("change", handleFilterChange);
elements.aircraftFilter.addEventListener("change", handleFilterChange);
elements.resetFilters.addEventListener("click", () => {
  state.stageKey = "totalCo2";
  state.route = "all";
  state.flightNumber = "all";
  state.scheduledDepartureDate = "all";
  state.aircraftType = "all";
  render();
});

elements.routeChart.addEventListener("click", handleInteractiveSelection);
elements.dateChart.addEventListener("click", handleInteractiveSelection);
elements.aircraftChart.addEventListener("click", handleInteractiveSelection);
elements.stageProfile.addEventListener("click", handleInteractiveSelection);
elements.stageSummary.addEventListener("click", handleInteractiveSelection);

render();
