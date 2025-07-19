import "./style.css";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import * as echarts from "echarts";

// Redirect if not logged in
if (sessionStorage.getItem('isLoggedIn') !== 'true' && !window.location.pathname.includes('login.html')) {
    window.location.href = '/login.html';
}

const MASTER_WEB_APP_URL =
  "https://script.google.com/macros/s/AKfycbybL0ewK2EkJrO9_pZv9t_PlxkZ0ZIB0WPwc3xt9t082C80WxRqgsYWRThtLc_vv5w/exec";

let map;
let marker;
const charts = {};
let windArrow, windDirectionText;

document.addEventListener("DOMContentLoaded", () => {
    // Check if we are on the dashboard page
    const dashboardPage = document.getElementById('page-dashboard');
    if (dashboardPage) {
        initializeDashboard();
    }
    
    // These are safe to run globally as they are part of the main layout
    setupSidebarToggle();
    setupEventListeners();
});

function initializeDashboard() {
    initializeMap();
    initializeCharts();
    updateLiveTime();
    
    fetchAndUpdateDashboard();
    setInterval(fetchAndUpdateDashboard, 1000);
    setInterval(updateLiveTime, 1000);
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
    // Resize charts after transition
    setTimeout(() => {
      Object.values(charts).forEach(chart => chart && chart.resize());
    }, 350);
  });
  
  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024) {
        appLayout.classList.remove("sidebar-open");
    } else {
        appLayout.classList.remove("sidebar-collapsed");
    }
    Object.values(charts).forEach(chart => chart && chart.resize());
  });
}

function initializeMap() {
    windArrow = document.getElementById("windArrow");
    windDirectionText = document.getElementById("windDirectionText");
    map = L.map("map", { zoomControl: false, attributionControl: false }).setView([-5.3971, 105.2667], 15);
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 20 }).addTo(map);
    marker = L.marker([-5.3971, 105.2667]).addTo(map);
}

function updateLiveTime() {
    const timeDisplay = document.getElementById('time-display');
    if (!timeDisplay) return;
    const now = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
    timeDisplay.textContent = now.toLocaleString('id-ID', options).replace(/\./g, ':');
}

function initializeCharts() {
    const chartIds = ["iradiasiChart", "suhuChart", "kelembapanChart", "anginChart", "kecepatanAirChart", "kedalamanAirChart"];
    chartIds.forEach(id => {
        const chartDom = document.getElementById(id);
        if (chartDom) {
            charts[id] = echarts.init(chartDom, "dark");
        }
    });
    window.addEventListener("resize", () => {
        Object.values(charts).forEach(chart => chart.resize());
    });
}

async function fetchAndUpdateDashboard() {
    try {
        const response = await fetch(`${MASTER_WEB_APP_URL}?action=get_last_session_data`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        const data = await response.json();
        if (data.status === "error") throw new Error(data.message);
        updateUI(data);
    } catch (error) {
        console.error("Gagal mengambil data sesi terakhir:", error);
    }
}

function updateUI(data) {
    // This function remains the same
    const { sessionInfo, timeSeriesData } = data;
  const projectType = sessionInfo?.ProjectType || '';

  // Penjaga ini tetap penting sebagai lapisan keamanan kedua.
  const sessionProjectNameEl = document.getElementById('sessionProjectName');
  if (sessionProjectNameEl && sessionInfo) {
    sessionProjectNameEl.textContent = sessionInfo.Nama_Proyek || 'Tidak Ada Sesi';
    document.getElementById('sessionUserName').textContent = sessionInfo.Nama_User || '-';
    document.getElementById('sessionLocation').textContent = sessionInfo.Lokasi_Teks || '-';
    
    document.getElementById('indicator-surya').classList.toggle('active', projectType.includes('surya') || projectType === 'semua');
    document.getElementById('indicator-angin').classList.toggle('active', projectType.includes('angin') || projectType === 'semua');
    document.getElementById('indicator-air').classList.toggle('active', projectType.includes('air') || projectType === 'semua');
    
    const panjangSungaiCard = document.getElementById('card-panjang-sungai');
    if (projectType.includes('air') || projectType === 'semua') {
      panjangSungaiCard.style.display = 'flex';
      document.querySelector('[data-value-id="panjangSungai"]').textContent = sessionInfo.Panjang_Sungai || '0';
    } else {
      panjangSungaiCard.style.display = 'none';
    }
  }

  const isActive = (type) => {
    if (projectType === 'semua') return true;
    const types = projectType.split('-');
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

  if (isActive('surya')) {
    updateValue("iradiasi", parseFloat(lastDataPoint.IradiasiWm2 || 0).toFixed(1));
    updateValue("suhu", parseFloat(lastDataPoint.SuhuC || 0).toFixed(1));
    updateValue("kelembapan", parseFloat(lastDataPoint.Kelembapan || 0).toFixed(1));
  } else {
    updateValue("iradiasi", "N/A");
    updateValue("suhu", "N/A");
    updateValue("kelembapan", "N/A");
  }
  
  if (isActive('angin')) {
    updateValue("angin", parseFloat(lastDataPoint.Kecepatananginms || 0).toFixed(1));
    updateWindIndicator(lastDataPoint.Arahangin || "");
  } else {
    updateValue("angin", "N/A");
    updateWindIndicator("");
  }

  if (isActive('air')) {
    updateValue("kecepatanAir", parseFloat(lastDataPoint.KecepatanAirms || 0).toFixed(2));
    updateValue("kedalamanAir", parseFloat(lastDataPoint.KedalamanAircm || 0).toFixed(1));
  } else {
    updateValue("kecepatanAir", "N/A");
    updateValue("kedalamanAir", "N/A");
  }

  const labels = timeSeriesData.map((d) =>
    new Date(d.Waktu).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
  );

  const iradiasiData = isActive('surya') ? timeSeriesData.map((d) => d.IradiasiWm2) : [];
  const suhuData = isActive('surya') ? timeSeriesData.map((d) => d.SuhuC) : [];
  const kelembapanData = isActive('surya') ? timeSeriesData.map((d) => d.Kelembapan) : [];
  const anginData = isActive('angin') ? timeSeriesData.map((d) => d.Kecepatananginms) : [];
  const kecepatanAirData = isActive('air') ? timeSeriesData.map((d) => d.KecepatanAirms) : [];
  const kedalamanAirData = isActive('air') ? timeSeriesData.map((d) => d.KedalamanAircm) : [];

  const baseChartOption = {
    tooltip: { trigger: "axis", backgroundColor: "rgba(36, 40, 59, 0.9)", borderColor: "#414868" },
    xAxis: { type: "category", boundaryGap: false, data: labels },
    yAxis: { type: "value", splitLine: { lineStyle: { color: "#363b52" } } },
    grid: { left: "3%", right: "8%", bottom: "18%", top: "15%", containLabel: true },
  };
  
  const createGradient = (color) => new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: `${color}80` }, { offset: 1, color: `${color}00` }]);
  
  if (charts.iradiasiChart) charts.iradiasiChart.setOption({ ...baseChartOption, series: [{ name: "Iradiasi", type: "line", data: iradiasiData, smooth: true, color: "#e0af68", areaStyle: { color: createGradient("#e0af68") } }] });
  if (charts.anginChart) charts.anginChart.setOption({ ...baseChartOption, series: [{ name: "Angin", type: "line", data: anginData, smooth: true, color: "#bb9af7", areaStyle: { color: createGradient("#bb9af7") } }] });
  if (charts.suhuChart) charts.suhuChart.setOption({ ...baseChartOption, series: [{ name: "Suhu", type: "line", data: suhuData, smooth: true, color: "#9ece6a", areaStyle: { color: createGradient("#9ece6a") } }] });
  if (charts.kelembapanChart) charts.kelembapanChart.setOption({ ...baseChartOption, series: [{ name: "Kelembapan", type: "line", data: kelembapanData, smooth: true, color: "#c5e4a5", areaStyle: { color: createGradient("#c5e4a5") } }] });
  if (charts.kecepatanAirChart) charts.kecepatanAirChart.setOption({ ...baseChartOption, series: [{ name: "Kecepatan Air", type: "line", data: kecepatanAirData, smooth: true, color: "#7aa2f7", areaStyle: { color: createGradient("#7aa2f7") } }] });
  if (charts.kedalamanAirChart) charts.kedalamanAirChart.setOption({ ...baseChartOption, series: [{ name: "Kedalaman Air", type: "line", data: kedalamanAirData, smooth: true, color: "#7dcfff", areaStyle: { color: createGradient("#7dcfff") } }] });

  if (map && lastDataPoint && lastDataPoint.Lokasi && typeof lastDataPoint.Lokasi === "string") {
    const [lat, lon] = lastDataPoint.Lokasi.split(",").map(Number);
    if (!isNaN(lat) && !isNaN(lon)) {
      const newLatLng = [lat, lon];
      map.setView(newLatLng, 15); 
      const markerText = sessionInfo && sessionInfo.Lokasi_Teks 
        ? `<b>${sessionInfo.Lokasi_Teks}</b><br>${lat.toFixed(4)}, ${lon.toFixed(4)}` 
        : `<b>Lokasi Terkini</b><br>${lat.toFixed(4)}, ${lon.toFixed(4)}`;
      marker.setLatLng(newLatLng).bindPopup(markerText).openPopup();
      marker.off('click'); 
      marker.on('click', function() {
        const googleMapsUrl = `https://www.google.com/maps?q=${lat},${lon}`;
        window.open(googleMapsUrl, '_blank');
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

function updateWindIndicator(directionText) {
    // This function remains the same
    let rotation = 0;
  if (directionText) {
    switch (directionText) {
    case "Utara": rotation = 0; break;
    case "Timur Laut": rotation = 45; break;
    case "Timur": rotation = 90; break;
    case "Tenggara": rotation = 135; break;
    case "Selatan": rotation = 180; break;
    case "Barat Daya": rotation = 225; break;
    case "Barat": rotation = 270; break;
    case "Barat Laut": rotation = 315; break;
    }
    if (windArrow) windArrow.style.transform = `rotate(${rotation}deg)`;
  } else {
    if (windArrow) windArrow.style.transform = `rotate(0deg)`;
  }
  if (windDirectionText) windDirectionText.innerText = directionText || "--";
}

function setupEventListeners() {
    // This function now only handles dashboard controls
    const logoutButton = document.getElementById("logoutButton");
    if (logoutButton) {
        logoutButton.addEventListener('click', () => {
            sessionStorage.removeItem('isLoggedIn');
            window.location.href = '/login.html';
        });
    }

    document.getElementById("finishButton")?.addEventListener("click", () => handleControlClick("finish_session"));
    
    const sidebarDummyButton = document.getElementById("sidebarDummyButton");
    if (sidebarDummyButton) {
        sidebarDummyButton.addEventListener("click", (e) => {
            e.preventDefault();
            handleControlClick("send_dummy_data");
        });
    }
}

async function handleControlClick(action) {
    // This function remains the same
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