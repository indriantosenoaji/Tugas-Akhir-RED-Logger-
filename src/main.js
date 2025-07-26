import "./style.css";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import * as echarts from "echarts";
import iconUrl from "leaflet/dist/images/marker-icon.png";
import iconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import shadowUrl from "leaflet/dist/images/marker-shadow.png";
delete L.Icon.Default.prototype._getIconUrl;

L.Icon.Default.mergeOptions({
  iconUrl: iconUrl,
  iconRetinaUrl: iconRetinaUrl,
  shadowUrl: shadowUrl,
});

if (
  sessionStorage.getItem("isLoggedIn") !== "true" &&
  !window.location.pathname.includes("login.html")
) {
  window.location.href = "/login.html";
}

const MASTER_WEB_APP_URL =
  "https://script.google.com/macros/s/AKfycbybL0ewK2EkJrO9_pZv9t_PlxkZ0ZIB0WPwc3xt9t082C80WxRqgsYWRThtLc_vv5w/exec";

let map;
let marker;
const charts = {};
let windArrow, windDirectionText;
let limitModal, modalArchiveButton, modalResetButton;
let isLimitReached = false;

document.addEventListener("DOMContentLoaded", () => {
  const dashboardPage = document.getElementById("page-dashboard");
  if (dashboardPage) {
    initializeDashboard();
  }

  setupSidebarToggle();
  setupEventListeners();
});

function initializeDashboard() {
  initializeMap();
  initializeCharts();
  updateLiveTime();

  limitModal = document.getElementById("limitReachedModal");
  modalArchiveButton = document.getElementById("modalArchiveButton");
  modalResetButton = document.getElementById("modalResetButton");

  fetchAndUpdateDashboard();
  setInterval(() => {
    if (!isLimitReached) {
      fetchAndUpdateDashboard();
    }
  }, 1000);
  setInterval(updateLiveTime, 500);
}

function setupSidebarToggle() {
  const appLayout = document.getElementById("appLayout");
  const toggleButton = document.getElementById("sidebarToggle");

  if (!toggleButton) return;

  if (window.innerWidth > 1024) {
    appLayout.classList.add("sidebar-collapsed");
  }

  toggleButton.addEventListener("click", () => {
    if (window.innerWidth <= 1024) {
      appLayout.classList.toggle("sidebar-open");
    } else {
      appLayout.classList.toggle("sidebar-collapsed");
    }
    setTimeout(() => {
      Object.values(charts).forEach((chart) => chart && chart.resize());
    }, 350);
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024) {
      appLayout.classList.remove("sidebar-open");
    } else {
      appLayout.classList.remove("sidebar-collapsed");
    }
    Object.values(charts).forEach((chart) => chart && chart.resize());
  });
}

function initializeMap() {
  windArrow = document.getElementById("windArrow");
  windDirectionText = document.getElementById("windDirectionText");
  map = L.map("map", { zoomControl: false, attributionControl: false }).setView(
    [-5.3971, 105.2667],
    15
  );
  L.control.zoom({ position: "bottomright" }).addTo(map);
  L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { maxZoom: 20 }
  ).addTo(map);
  marker = L.marker([-5.3971, 105.2667]).addTo(map);
}

function updateLiveTime() {
  const timeDisplay = document.getElementById("time-display");
  if (!timeDisplay) return;
  const now = new Date();
  const options = {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  };
  timeDisplay.textContent = now
    .toLocaleString("id-ID", options)
    .replace(/\./g, ":");
}

function initializeCharts() {
  const chartIds = [
    "iradiasiChart",
    "suhuChart",
    "kelembapanChart",
    "anginChart",
    "kecepatanAirChart",
    "kedalamanAirChart",
    "arahAnginChart",
  ];
  chartIds.forEach((id) => {
    const chartDom = document.getElementById(id);
    if (chartDom) {
      charts[id] = echarts.init(chartDom, "dark");
    }
  });
  window.addEventListener("resize", () => {
    Object.values(charts).forEach((chart) => chart.resize());
  });
}

async function fetchAndUpdateDashboard() {
  try {
    const response = await fetch(
      `${MASTER_WEB_APP_URL}?action=get_last_session_data`
    );
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    const data = await response.json();
    if (data.status === "error") throw new Error(data.message);
    updateUI(data);
  } catch (error) {
    console.error("Gagal mengambil data sesi terakhir:", error);
  }
}

function updateUI(data) {
  const { sessionInfo, timeSeriesData, dataCount, isFull } = data;
  const projectType = sessionInfo?.ProjectType || "";
  const sessionProjectNameEl = document.getElementById("sessionProjectName");

  if (isFull) {
    isLimitReached = true;
    limitModal.style.display = "block";
  } else {
    isLimitReached = false;
    limitModal.style.display = "none";
  }

  if (sessionProjectNameEl && sessionInfo) {
    sessionProjectNameEl.textContent = sessionInfo.Nama_Proyek;
    document.getElementById("sessionUserName").textContent =
      sessionInfo.Nama_User;
    document.getElementById("sessionLocation").textContent =
      sessionInfo.Lokasi_Teks;

    document
      .getElementById("indicator-surya")
      .classList.toggle(
        "active",
        projectType.includes("surya") || projectType === "semua"
      );
    document
      .getElementById("indicator-angin")
      .classList.toggle(
        "active",
        projectType.includes("angin") || projectType === "semua"
      );
    document
      .getElementById("indicator-air")
      .classList.toggle(
        "active",
        projectType.includes("air") || projectType === "semua"
      );

    const lebarSungaiCard = document.getElementById("card-lebar-sungai");
    if (projectType.includes("air") || projectType === "semua") {
      lebarSungaiCard.style.display = "flex";
      document.querySelector(
        '[data-value-id="lebarSungaiSegment"]'
      ).textContent = sessionInfo.LebarSungaiSegment || "0";
    } else {
      lebarSungaiCard.style.display = "none";
    }
  }

  const isActive = (type) => {
    if (projectType === "semua") return true;
    const types = projectType.split("-");
    return types.includes(type);
  };

  if (!timeSeriesData || timeSeriesData.length === 0) {
    updateValue("iradiasi", "0.0");
    updateValue("suhu", "0.0");
    updateValue("kelembapan", "0.0");
    updateValue("angin", "0.0");
    updateValue("kecepatanAir", "0.00");
    updateValue("kedalamanAir", "0.0");
    return;
  }

  const lastDataPoint = timeSeriesData[timeSeriesData.length - 1];

  if (isActive("surya")) {
    updateValue(
      "iradiasi",
      parseFloat(lastDataPoint.IradiasiWm2 || 0).toFixed(1)
    );
    updateValue("suhu", parseFloat(lastDataPoint.SuhuC || 0).toFixed(1));
    updateValue(
      "kelembapan",
      parseFloat(lastDataPoint.Kelembapan || 0).toFixed(1)
    );
  } else {
    updateValue("iradiasi", "N/A");
    updateValue("suhu", "N/A");
    updateValue("kelembapan", "N/A");
  }

  if (isActive("angin")) {
    updateValue(
      "angin",
      parseFloat(lastDataPoint.Kecepatananginms || 0).toFixed(1)
    );
    updateValue("arahAnginTeks", lastDataPoint.Arahangin || "--");
  } else {
    updateValue("angin", "N/A");
    updateValue("arahAnginTeks", "--");
  }

  if (isActive("air")) {
    updateValue(
      "kecepatanAir",
      parseFloat(lastDataPoint.KecepatanAirms || 0).toFixed(2)
    );
    updateValue(
      "kedalamanAir",
      parseFloat(lastDataPoint.KedalamanAircm || 0).toFixed(1)
    );
  } else {
    updateValue("kecepatanAir", "N/A");
    updateValue("kedalamanAir", "N/A");
  }

  const labels = timeSeriesData.map((d) =>
    new Date(d.Waktu).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    })
  );

  const iradiasiData = isActive("surya")
    ? timeSeriesData.map((d) => d.IradiasiWm2)
    : [];
  const suhuData = isActive("surya") ? timeSeriesData.map((d) => d.SuhuC) : [];
  const kelembapanData = isActive("surya")
    ? timeSeriesData.map((d) => d.Kelembapan)
    : [];
  const anginData = isActive("angin")
    ? timeSeriesData.map((d) => d.Kecepatananginms)
    : [];
  const kecepatanAirData = isActive("air")
    ? timeSeriesData.map((d) => d.KecepatanAirms)
    : [];
  const kedalamanAirData = isActive("air")
    ? timeSeriesData.map((d) => d.KedalamanAircm)
    : [];

  const arahMapping = {
    Utara: 0,
    "Timur Laut": 45,
    Timur: 90,
    Tenggara: 135,
    Selatan: 180,
    "Barat Daya": 225,
    Barat: 270,
    "Barat Laut": 315,
  };
  const arahAnginData = isActive("angin")
    ? timeSeriesData.map((d) => arahMapping[d.Arahangin] ?? null)
    : [];

  const baseChartOption = {
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(31, 41, 55, 0.9)",
      borderColor: "#374151",
    },
    xAxis: { type: "category", boundaryGap: false, data: labels },
    yAxis: { type: "value", splitLine: { lineStyle: { color: "#4b5563" } } },
    grid: {
      left: "3%",
      right: "4%",
      bottom: "5%",
      top: "15%",
      containLabel: true,
    },
  };

  const createGradient = (color) =>
    new echarts.graphic.LinearGradient(0, 0, 0, 1, [
      { offset: 0, color: `${color}80` },
      { offset: 1, color: `${color}00` },
    ]);

  if (charts.iradiasiChart)
    charts.iradiasiChart.setOption({
      ...baseChartOption,
      series: [
        {
          name: "Iradiasi",
          type: "line",
          data: iradiasiData,
          smooth: true,
          color: "#e0af68",
          areaStyle: { color: createGradient("#e0af68") },
        },
      ],
    });
  if (charts.anginChart)
    charts.anginChart.setOption({
      ...baseChartOption,
      series: [
        {
          name: "Angin",
          type: "line",
          data: anginData,
          smooth: true,
          color: "#bb9af7",
          areaStyle: { color: createGradient("#bb9af7") },
        },
      ],
    });
  if (charts.suhuChart)
    charts.suhuChart.setOption({
      ...baseChartOption,
      series: [
        {
          name: "Suhu",
          type: "line",
          data: suhuData,
          smooth: true,
          color: "#9ece6a",
          areaStyle: { color: createGradient("#9ece6a") },
        },
      ],
    });
  if (charts.kelembapanChart)
    charts.kelembapanChart.setOption({
      ...baseChartOption,
      series: [
        {
          name: "Kelembapan",
          type: "line",
          data: kelembapanData,
          smooth: true,
          color: "#c5e4a5",
          areaStyle: { color: createGradient("#c5e4a5") },
        },
      ],
    });
  if (charts.kecepatanAirChart)
    charts.kecepatanAirChart.setOption({
      ...baseChartOption,
      series: [
        {
          name: "Kecepatan Air",
          type: "line",
          data: kecepatanAirData,
          smooth: true,
          color: "#7aa2f7",
          areaStyle: { color: createGradient("#7aa2f7") },
        },
      ],
    });
  if (charts.kedalamanAirChart)
    charts.kedalamanAirChart.setOption({
      ...baseChartOption,
      series: [
        {
          name: "Kedalaman Air",
          type: "line",
          data: kedalamanAirData,
          smooth: true,
          color: "#7dcfff",
          areaStyle: { color: createGradient("#7dcfff") },
        },
      ],
    });
  if (charts.iradiasiChart)
    charts.iradiasiChart.setOption({
      ...baseChartOption,
      series: [
        {
          name: "Iradiasi",
          type: "line",
          data: iradiasiData,
          smooth: true,
          color: "#e0af68",
          areaStyle: { color: createGradient("#e0af68") },
        },
      ],
    });
  if (charts.anginChart)
    charts.anginChart.setOption({
      ...baseChartOption,
      series: [
        {
          name: "Angin",
          type: "line",
          data: anginData,
          smooth: true,
          color: "#bb9af7",
          areaStyle: { color: createGradient("#bb9af7") },
        },
      ],
    });

  if (charts.arahAnginChart) {
    charts.arahAnginChart.setOption({
      ...baseChartOption,
      yAxis: {
        type: "value",
        min: 0,
        max: 315,
        splitLine: { lineStyle: { color: "#363b52" } },
        axisLabel: {
          formatter: "{value}°",
        },
        interval: 45,
      },
      series: [
        {
          name: "Arah Angin",
          type: "line",
          data: arahAnginData,
          smooth: false,
          color: "#f7768e",
          areaStyle: { color: createGradient("#f7768e") },
        },
      ],
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(36, 40, 59, 0.9)",
        borderColor: "#414868",
        formatter: function (params) {
          const point = params[0];
          const time = point.axisValue;
          const degree = point.value;
          const directionText =
            Object.keys(arahMapping).find(
              (key) => arahMapping[key] === degree
            ) || "Tidak Diketahui";
          return `<b>${time}</b><br/>${point.marker} Arah Angin: ${directionText} (${degree}°)`;
        },
      },
    });
  }

  if (
    map &&
    lastDataPoint &&
    lastDataPoint.Lokasi &&
    typeof lastDataPoint.Lokasi === "string"
  ) {
    const [lat, lon] = lastDataPoint.Lokasi.split(",").map(Number);
    if (!isNaN(lat) && !isNaN(lon)) {
      const newLatLng = [lat, lon];
      map.setView(newLatLng, 15);
      const markerText =
        sessionInfo && sessionInfo.Lokasi_Teks
          ? `<b>${sessionInfo.Lokasi_Teks}</b><br>${lat.toFixed(
              4
            )}, ${lon.toFixed(4)}`
          : `<b>Lokasi Terkini</b><br>${lat.toFixed(4)}, ${lon.toFixed(4)}`;
      marker.setLatLng(newLatLng).bindPopup(markerText).openPopup();
      marker.off("click");
      marker.on("click", function () {
        const googleMapsUrl = `https://www.google.com/maps?q=${lat},${lon}`;
        window.open(googleMapsUrl, "_blank");
      });
    }
  }
}

function updateValue(id, value) {
  const element = document.querySelector(`[data-value-id="${id}"]`);
  if (element && element.innerText !== value) {
    element.innerText = value;
    const parent = element.closest(".latest-value");
    if (parent) {
      parent.classList.add("updated");
      setTimeout(() => parent.classList.remove("updated"), 500);
    }
  }
}

function setupEventListeners() {
  const logoutButton = document.getElementById("logoutButton");
  if (logoutButton) {
    logoutButton.addEventListener("click", () => {
      sessionStorage.removeItem("isLoggedIn");
      window.location.href = "/login.html";
    });
  }

  const finishButton = document.getElementById("finishButton");
  if (finishButton) {
    finishButton.addEventListener("click", async () => {
      // Tambahkan loading state
      const originalContent = finishButton.innerHTML;

      // Wrap content untuk loading animation
      finishButton.innerHTML = `
        <div class="btn-content">${originalContent}</div>
        <div class="loading-spinner"></div>
      `;

      finishButton.classList.add("btn-loading");
      finishButton.disabled = true;

      try {
        await handleControlClick("finish_session");
      } finally {
        // Restore original state
        finishButton.classList.remove("btn-loading");
        finishButton.disabled = false;
        finishButton.innerHTML = originalContent;
      }
    });
  }

  if (modalArchiveButton) {
    modalArchiveButton.addEventListener("click", async () => {
      // Tambahkan loading state
      const originalContent = modalArchiveButton.innerHTML;

      // Wrap content untuk loading animation
      modalArchiveButton.innerHTML = `
        <div class="btn-content">${originalContent}</div>
        <div class="loading-spinner"></div>
      `;

      modalArchiveButton.classList.add("btn-loading");
      modalArchiveButton.disabled = true;

      try {
        await handleControlClick("finish_session");
        isLimitReached = false;
        limitModal.style.display = "none";
      } finally {
        // Restore original state
        modalArchiveButton.classList.remove("btn-loading");
        modalArchiveButton.disabled = false;
        modalArchiveButton.innerHTML = originalContent;
      }
    });
  }

  if (modalResetButton) {
    modalResetButton.addEventListener("click", () => {
      handleControlClick("reset_log");
      isLimitReached = false;
      limitModal.style.display = "none";
    });
  }
}

async function handleControlClick(action) {
  const url = `${MASTER_WEB_APP_URL}`;
  const body = new URLSearchParams({ action });
  if (action === "start_session") {
    Object.keys(data).forEach((key) => body.append(key, data[key]));
  }

  try {
    const response = await fetch(url, { method: "POST", body });
    const result = await response.json();
    alert(result.message);
    if (result.status === "success" && action !== "finish_session") {
      fetchAndUpdateDashboard();
    }
  } catch (error) {
    alert("Terjadi kesalahan saat mengirim perintah.");
    console.error(`Gagal melakukan aksi '${action}':`, error);
  }
}
