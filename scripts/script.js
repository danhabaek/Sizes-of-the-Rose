/* =========================
   Le Roman de la Rose
   Size Archive Prototype
========================= */

const state = {
  allData: [],
  sortedData: [],
  selectedId: null,
  nearestId: null,
  isDragging: false,
  currentSort: "shelfmark",
  historyIds: new Set(),
};

/* =========================
   DOM
========================= */

const SHEET_CSV_URL = document
  .querySelector('meta[name="sheet-csv-url"]')
  ?.content?.trim();

const manuscriptList = document.querySelector("#manuscriptList");
const template = document.querySelector("#manuscriptEntryTemplate");
const scrollPanel = document.querySelector("#scrollPanel");

const sortButtons = document.querySelectorAll("[data-sort]");
const interactionStatus = document.querySelector("#interactionStatus");

const svg = document.querySelector("#sizeCanvas");

const gridLayer = d3.select("#gridLayer");
const axisLayer = d3.select("#axisLayer");
const historyLayer = d3.select("#historyLayer");
const pointsLayer = d3.select("#pointsLayer");

const snapRect = d3.select("#snapRect");
const originMarker = d3.select("#originMarker");
const measurementLabel = d3.select("#measurementLabel");
const currentSizeText = d3.select("#currentSizeText");

/* =========================
   Size Config
========================= */

function getMetaNumber(name, fallback) {
  const value = Number(document.querySelector(`meta[name="${name}"]`)?.content);
  return Number.isFinite(value) ? value : fallback;
}

const DATA_RANGE = {
  heightMin: getMetaNumber("height-min-mm", 178),
  heightMax: getMetaNumber("height-max-mm", 413),
  widthMin: getMetaNumber("width-min-mm", 125),
  widthMax: getMetaNumber("width-max-mm", 318),
};

const SIZE_DOMAIN = {
  widthMin: 0,
  widthMax: 450,
  heightMin: 0,
  heightMax: 450,
};

const SVG_BOX = {
  width: 900,
  height: 900,
};

const margin = {
  top: 64,
  right: 42,
  bottom: 58,
  left: 62,
};

const origin = {
  x: margin.left,
  y: SVG_BOX.height - margin.bottom,
};

const plot = {
  left: margin.left,
  right: SVG_BOX.width - margin.right,
  top: margin.top,
  bottom: SVG_BOX.height - margin.bottom,
};

const xScale = d3
  .scaleLinear()
  .domain([SIZE_DOMAIN.widthMin, SIZE_DOMAIN.widthMax])
  .range([plot.left, plot.right]);

const yScale = d3
  .scaleLinear()
  .domain([SIZE_DOMAIN.heightMin, SIZE_DOMAIN.heightMax])
  .range([plot.bottom, plot.top]);

/* =========================
   Init
========================= */

init();

async function init() {
  setupSvgBase();
  setupEvents();

  if (!SHEET_CSV_URL || SHEET_CSV_URL.includes("PASTE_YOUR")) {
    showMessage(
      "Google Sheets CSV URL이 아직 연결되지 않았어. index.html의 meta[name='sheet-csv-url'] content에 CSV 링크를 붙여줘.",
      "error",
    );
    return;
  }

  try {
    showMessage("Loading manuscript data...");

    const rows = await d3.csv(SHEET_CSV_URL, cleanRow);

    state.allData = rows.filter((row) => {
      return (
        row.id &&
        Number.isFinite(row.height_mm) &&
        Number.isFinite(row.width_mm)
      );
    });

    if (state.allData.length === 0) {
      showMessage(
        "불러온 데이터가 비어 있거나 height_mm / width_mm 값이 숫자가 아니야.",
        "error",
      );
      return;
    }

    state.sortedData = sortData(state.allData, state.currentSort);

    setActiveSortButton(state.currentSort);
    renderArchive();
    showMessage("");

    updateStatus(`${state.allData.length} manuscripts loaded.`);
  } catch (error) {
    console.error(error);
    showMessage(
      "Google Sheets 데이터를 불러오지 못했어. CSV 링크가 맞는지, 웹에 게시가 되어 있는지 확인해줘.",
      "error",
    );
  }
}

/* =========================
   Data
========================= */

function cleanRow(row) {
  return {
    id: String(row.id || "").trim(),
    title: String(row.title || "").trim(),
    author: String(row.author || "Guillaume de Lorris and Jean de Meun").trim(),
    extent: String(row.extent || "").trim(),
    date: String(row.date || "").trim(),
    shelfmark: String(row.shelfmark || "").trim(),
    institution: String(row.institution || "").trim(),
    locality: String(row.locality || "").trim(),
    country: String(row.country || "").trim(),
    height_mm: toNumber(row.height_mm),
    width_mm: toNumber(row.width_mm),
  };
}

function toNumber(value) {
  if (typeof value === "number") return value;

  return Number(
    String(value || "")
      .replace(/[^\d.-]/g, "")
      .trim(),
  );
}

/* =========================
   Render
========================= */

function renderArchive() {
  renderEntries(state.sortedData);
  renderPoints(state.sortedData);
  clearSelection();
}

function renderEntries(data) {
  manuscriptList.innerHTML = "";

  data.forEach((ms) => {
    const node = template.content.cloneNode(true);
    const article = node.querySelector(".manuscript-entry");

    article.id = `entry-${getSafeId(ms.id)}`;
    article.dataset.manuscriptId = ms.id;

    const SCALE_DOMAIN_MAX = 450;
    const SCALE_RENDER_MAX = 260;
    const scaleRatio = SCALE_RENDER_MAX / SCALE_DOMAIN_MAX;

    article.style.setProperty("--scale-width", `${ms.width_mm * scaleRatio}px`);
    article.style.setProperty(
      "--scale-height",
      `${ms.height_mm * scaleRatio}px`,
    );

    node.querySelector('[data-field="size"]').textContent =
      `${ms.height_mm}×${ms.width_mm}mm`;

    node.querySelector('[data-field="title"]').textContent =
      ms.title || "Le Roman de la Rose";

    node.querySelector('[data-field="author"]').textContent = ms.author;

    node.querySelector('[data-field="extent"]').textContent = ms.extent || "-";

    node.querySelector('[data-field="date"]').textContent = ms.date || "-";

    node.querySelector('[data-field="shelfmark"]').textContent = ms.shelfmark;

    node.querySelector('[data-field="institution"]').textContent = [
      ms.institution,
      ms.locality,
      ms.country,
    ]
      .filter(Boolean)
      .join(", ");

    node
      .querySelector('[data-field="locality"]')
      ?.closest(".meta-row")
      ?.remove();

    node
      .querySelector('[data-field="country"]')
      ?.closest(".meta-row")
      ?.remove();

    node.querySelector('[data-field="height"]').textContent = ms.height_mm;
    node.querySelector('[data-field="width"]').textContent = ms.width_mm;

    manuscriptList.appendChild(node);
  });
}

function renderPoints(data) {
  pointsLayer
    .selectAll("circle")
    .data(data, (d) => d.id)
    .join(
      (enter) =>
        enter
          .append("circle")
          .attr("cx", (d) => xScale(d.width_mm))
          .attr("cy", (d) => yScale(d.height_mm))
          .attr("r", 0)
          .attr("data-manuscript-id", (d) => d.id)
          .call((enterSelection) => {
            enterSelection.transition().duration(240).attr("r", 3.5);
          }),
      (update) =>
        update
          .transition()
          .duration(180)
          .attr("cx", (d) => xScale(d.width_mm))
          .attr("cy", (d) => yScale(d.height_mm)),
      (exit) => exit.transition().duration(160).attr("r", 0).remove(),
    );

  updatePointStates();
}

/* =========================
   Sorting
========================= */

function setSort(sortKey) {
  state.currentSort = sortKey;
  state.sortedData = sortData(state.allData, sortKey);
  state.selectedId = null;
  state.nearestId = null;

  setActiveSortButton(sortKey);
  resetActiveEntry();
  resetPreviewRect();

  renderEntries(state.sortedData);
  renderPoints(state.sortedData);

  scrollPanel.scrollTo({
    top: 0,
    behavior: "smooth",
  });

  updateStatus(`Sorted by ${sortKey}.`);
}

function sortData(data, sortKey) {
  const sorted = [...data];

  sorted.sort((a, b) => {
    if (sortKey === "shelfmark") {
      return compareText(a.id, b.id);
    }

    if (sortKey === "height-asc") {
      return compareNumber(a.height_mm, b.height_mm) || compareText(a.id, b.id);
    }

    if (sortKey === "height-desc") {
      return compareNumber(b.height_mm, a.height_mm) || compareText(a.id, b.id);
    }

    if (sortKey === "width-asc") {
      return compareNumber(a.width_mm, b.width_mm) || compareText(a.id, b.id);
    }

    if (sortKey === "width-desc") {
      return compareNumber(b.width_mm, a.width_mm) || compareText(a.id, b.id);
    }

    return 0;
  });

  return sorted;
}

function setActiveSortButton(sortKey) {
  sortButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.sort === sortKey);
  });
}

/* =========================
   SVG Base
========================= */

function setupSvgBase() {
  renderGrid();
  renderAxis();

  originMarker.attr("transform", `translate(${origin.x}, ${origin.y})`);
  d3.select("#originLabel").attr("x", 10).attr("y", -10);

  currentSizeText.attr("x", 0).attr("y", 0);

  resetPreviewRect();
}

function renderGrid() {
  gridLayer.selectAll("*").remove();

  const xTicks = d3.range(0, SIZE_DOMAIN.widthMax + 1, 5);
  const yTicks = d3.range(0, SIZE_DOMAIN.heightMax + 1, 5);

  gridLayer
    .selectAll(".grid-x")
    .data(xTicks)
    .join("line")
    .attr("class", (d) =>
      d % 50 === 0 ? "grid-x grid-line--major" : "grid-x grid-line--minor",
    )
    .attr("x1", (d) => xScale(d))
    .attr("x2", (d) => xScale(d))
    .attr("y1", plot.top)
    .attr("y2", plot.bottom);

  gridLayer
    .selectAll(".grid-y")
    .data(yTicks)
    .join("line")
    .attr("class", (d) =>
      d % 50 === 0 ? "grid-y grid-line--major" : "grid-y grid-line--minor",
    )
    .attr("x1", plot.left)
    .attr("x2", plot.right)
    .attr("y1", (d) => yScale(d))
    .attr("y2", (d) => yScale(d));
}

function renderAxis() {
  axisLayer.selectAll("*").remove();

  const xAxis = d3.axisBottom(xScale).tickValues([]);

  const yAxis = d3.axisLeft(yScale).tickValues([]);

  axisLayer
    .append("g")
    .attr("transform", `translate(0, ${plot.bottom})`)
    .call(xAxis);

  axisLayer
    .append("g")
    .attr("transform", `translate(${plot.left}, 0)`)
    .call(yAxis);

  axisLayer
    .append("text")
    .attr("x", plot.right)
    .attr("y", plot.bottom + 40)
    .attr("text-anchor", "end");

  axisLayer
    .append("text")
    .attr("x", plot.left - 42)
    .attr("y", plot.top)
    .attr("text-anchor", "start")
    .attr("transform", `rotate(-90, ${plot.left - 42}, ${plot.top})`);
}

/* =========================
   Events
========================= */

function setupEvents() {
  sortButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setSort(button.dataset.sort);
    });
  });

  svg.addEventListener("pointerdown", handlePointerDown);
  svg.addEventListener("pointermove", handlePointerMove);
  svg.addEventListener("pointerup", handlePointerUp);
  svg.addEventListener("pointercancel", handlePointerCancel);
  svg.addEventListener("pointerleave", handlePointerLeave);
}

/* =========================
   Drag
========================= */

function handlePointerDown(event) {
  if (state.sortedData.length === 0) return;

  state.isDragging = true;
  svg.setPointerCapture(event.pointerId);

  updatePreview(pointToSize(getSvgPoint(event)));
}

function handlePointerMove(event) {
  if (!state.isDragging) return;

  updatePreview(pointToSize(getSvgPoint(event)));
}

function handlePointerUp(event) {
  if (!state.isDragging) return;

  state.isDragging = false;

  if (svg.hasPointerCapture(event.pointerId)) {
    svg.releasePointerCapture(event.pointerId);
  }

  const nearest = findNearestManuscript(
    pointToSize(getSvgPoint(event)),
    state.sortedData,
  );

  if (nearest) {
    selectManuscript(nearest);
  }
}

function handlePointerCancel(event) {
  state.isDragging = false;

  if (svg.hasPointerCapture(event.pointerId)) {
    svg.releasePointerCapture(event.pointerId);
  }

  state.nearestId = null;
  resetPreviewRect();
  updatePointStates();
}

function handlePointerLeave() {
  if (state.isDragging) return;

  state.nearestId = null;
  updatePointStates();
}

function updatePreview(size) {
  const clampedSize = clampSize(size);
  const nearest = findNearestManuscript(clampedSize, state.sortedData);

  if (!nearest) return;

  state.nearestId = nearest.id;

  drawPreviewRect(nearest);
  showMeasurementLabel(nearest);
  updatePointStates();

  updateStatus(
    `Nearest manuscript is ${nearest.height_mm} by ${nearest.width_mm} millimeters.`,
  );
}

function getSvgPoint(event) {
  const point = svg.createSVGPoint();

  point.x = event.clientX;
  point.y = event.clientY;

  return point.matrixTransform(svg.getScreenCTM().inverse());
}

function pointToSize(point) {
  const x = clamp(point.x, plot.left, plot.right);
  const y = clamp(point.y, plot.top, plot.bottom);

  return {
    width: xScale.invert(x),
    height: yScale.invert(y),
  };
}

function clampSize(size) {
  return {
    width: clamp(size.width, SIZE_DOMAIN.widthMin, SIZE_DOMAIN.widthMax),
    height: clamp(size.height, SIZE_DOMAIN.heightMin, SIZE_DOMAIN.heightMax),
  };
}

/* =========================
   Selection
========================= */

function findNearestManuscript(size, data) {
  let nearest = null;
  let nearestDistance = Infinity;

  data.forEach((ms) => {
    const distance = Math.hypot(
      size.height - ms.height_mm,
      size.width - ms.width_mm,
    );

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = ms;
    }
  });

  return nearest;
}

function selectManuscript(ms) {
  state.selectedId = ms.id;
  state.nearestId = null;

  addHistoryRect(ms);
  resetPreviewRect();
  showMeasurementLabel(ms);

  updatePointStates();
  setActiveEntry(ms.id);
  scrollToEntry(ms.id);

  updateStatus(
    `Selected manuscript ${ms.height_mm} by ${ms.width_mm} millimeters.`,
  );
}

function setActiveEntry(id) {
  document.querySelectorAll(".manuscript-entry").forEach((entry) => {
    entry.classList.toggle("is-active", entry.dataset.manuscriptId === id);
  });
}

function resetActiveEntry() {
  document.querySelectorAll(".manuscript-entry").forEach((entry) => {
    entry.classList.remove("is-active");
  });
}

function scrollToEntry(id) {
  const entry = document.querySelector(`#entry-${getSafeId(id)}`);

  if (!entry) return;

  if (window.gsap && window.ScrollToPlugin) {
    gsap.registerPlugin(ScrollToPlugin);

    gsap.to(scrollPanel, {
      duration: 0.85,
      ease: "power3.inOut",
      scrollTo: {
        y: entry,
        offsetY: 0,
      },
    });

    return;
  }

  entry.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}

function updatePointStates() {
  pointsLayer
    .selectAll("circle")
    .classed("is-nearest", (d) => d.id === state.nearestId)
    .classed("is-selected", (d) => d.id === state.selectedId)
    .attr("r", (d) => {
      if (d.id === state.selectedId) return 6;
      if (d.id === state.nearestId) return 5;
      return 3.5;
    });
}

function clearSelection() {
  state.selectedId = null;
  state.nearestId = null;

  resetActiveEntry();
  updatePointStates();
}

/* =========================
   Rects & Label
========================= */

function drawPreviewRect(ms) {
  snapRect
    .attr("x", origin.x)
    .attr("y", yScale(ms.height_mm))
    .attr("width", Math.max(0, xScale(ms.width_mm) - origin.x))
    .attr("height", Math.max(0, origin.y - yScale(ms.height_mm)));
}

function resetPreviewRect() {
  snapRect
    .attr("x", origin.x)
    .attr("y", origin.y)
    .attr("width", 0)
    .attr("height", 0);

  hideMeasurementLabel();
}

function addHistoryRect(ms) {
  if (!ms?.id || state.historyIds.has(ms.id)) return;

  state.historyIds.add(ms.id);

  historyLayer
    .append("rect")
    .attr("class", "history-rect")
    .attr("data-manuscript-id", ms.id)
    .attr("x", origin.x)
    .attr("y", yScale(ms.height_mm))
    .attr("width", Math.max(0, xScale(ms.width_mm) - origin.x))
    .attr("height", Math.max(0, origin.y - yScale(ms.height_mm)));
}

function showMeasurementLabel(ms) {
  const pointX = xScale(ms.width_mm);
  const pointY = yScale(ms.height_mm);

  let labelX = pointX + 12;
  let labelY = pointY - 10;
  let textAnchor = "start";

  if (labelX > plot.right - 140) {
    labelX = pointX - 12;
    textAnchor = "end";
  }

  if (labelY < plot.top + 24) {
    labelY = pointY + 24;
  }

  measurementLabel
    .attr("transform", `translate(${labelX}, ${labelY})`)
    .attr("opacity", 1);

  currentSizeText
    .attr("x", 0)
    .attr("y", 0)
    .attr("text-anchor", textAnchor)
    .text(`${ms.height_mm} × ${ms.width_mm} mm`);
}

function hideMeasurementLabel() {
  measurementLabel.attr("opacity", 0);
  currentSizeText.text("");
}

/* =========================
   Messages
========================= */

function showMessage(message, type = "normal") {
  document.querySelector(".archive-message")?.remove();

  if (!message) return;

  const el = document.createElement("div");
  el.className = "archive-message";

  if (type === "error") {
    el.classList.add("archive-message--error");
  }

  el.textContent = message;
  manuscriptList.prepend(el);
}

function updateStatus(message) {
  if (interactionStatus) {
    interactionStatus.textContent = message;
  }
}

/* =========================
   Utils
========================= */

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function compareNumber(a, b) {
  return Number(a) - Number(b);
}

function compareText(a, b) {
  return String(a || "").localeCompare(String(b || ""), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function getSafeId(id) {
  return String(id)
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9_-]/g, "");
}
