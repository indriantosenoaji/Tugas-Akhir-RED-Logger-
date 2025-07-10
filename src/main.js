// --- IMPORTS ---
import './style.css';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import * as echarts from 'echarts';

// --- KONFIGURASI & VARIABEL GLOBAL ---
const MASTER_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbybL0ewK2EkJrO9_pZv9t_PlxkZ0ZIB0WPwc3xt9t082C80WxRqgsYWRThtLc_vv5w/exec";

let map;
let marker;
const charts = {};
let windArrow, windDirectionText;

// --- FUNGSI UTAMA ---
document.addEventListener("DOMContentLoaded", () => {
  initializeMap();
  initializeCharts();
  setupEventListeners();
  fetchAndUpdateDashboard();
  setInterval(fetchAndUpdateDashboard, 5000);
});

// --- INISIALISASI ---
function initializeMap() {
  windArrow = document.getElementById("windArrow");
  windDirectionText = document.getElementById("windDirectionText");
  map = L.map('map', { zoomControl: false }).setView([-5.3971, 105.2667], 30);
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: '&copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community',
    maxZoom: 20
  }).addTo(map);
  marker = L.marker([-5.3971, 105.2667]).addTo(map);
}

function initializeCharts() {
  const chartIds = ['iradiasiChart', 'suhuChart', 'kelembapanChart', 'anginChart', 'kecepatanAirChart', 'kedalamanAirChart'];
  chartIds.forEach(id => {
    const chartDom = document.getElementById(id);
    charts[id] = echarts.init(chartDom, 'dark');
    window.addEventListener('resize', () => {
        Object.values(charts).forEach(chart => chart.resize());
    });
  });
}

// --- PENGAMBILAN & PEMBARUAN DATA ---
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
  // ======================================================================
  // === PERBAIKAN UTAMA: Membaca struktur data baru dari backend ===
  // ======================================================================
  const { sessionInfo, timeSeriesData } = data;

  if (!timeSeriesData || timeSeriesData.length === 0) {
    console.log("Tidak ada data pengukuran untuk ditampilkan.");
    return;
  }

  const lastDataPoint = timeSeriesData[timeSeriesData.length - 1];

  // Update Nilai Terbaru
  updateValue('iradiasi', parseFloat(lastDataPoint.IradiasiWm2 || 0).toFixed(1));
  updateValue('suhu', parseFloat(lastDataPoint.SuhuC || 0).toFixed(1));
  updateValue('kelembapan', parseFloat(lastDataPoint.Kelembapan || 0).toFixed(1));
  updateValue('angin', parseFloat(lastDataPoint.Kecepatananginms || 0).toFixed(1));
  updateValue('kecepatanAir', parseFloat(lastDataPoint.KecepatanAirms || 0).toFixed(2));
  updateValue('kedalamanAir', parseFloat(lastDataPoint.KedalamanAircm || 0).toFixed(1));

  // Ekstrak data untuk grafik
  const labels = timeSeriesData.map(d => new Date(d.Waktu).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
  const iradiasiData = timeSeriesData.map(d => d.IradiasiWm2);
  const suhuData = timeSeriesData.map(d => d.SuhuC);
  const kelembapanData = timeSeriesData.map(d => d.Kelembapan);
  const anginData = timeSeriesData.map(d => d.Kecepatananginms);
  const kecepatanAirData = timeSeriesData.map(d => d.KecepatanAirms);
  const kedalamanAirData = timeSeriesData.map(d => d.KedalamanAircm);

  // Update ECharts
  const baseChartOption = {
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(36, 40, 59, 0.9)', borderColor: '#414868' },
    xAxis: { type: 'category', boundaryGap: false, data: labels },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#363b52' } } },
    grid: { left: '3%', right: '8%', bottom: '18%', top: '15%', containLabel: true },
  };
  const createGradient = (color) => new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: `${color}80` }, { offset: 1, color: `${color}00` }]);

  charts.iradiasiChart.setOption({ ...baseChartOption, series: [{ name: 'Iradiasi', type: 'line', data: iradiasiData, smooth: true, color: '#e0af68', areaStyle: { color: createGradient('#e0af68') } }] });
  charts.anginChart.setOption({ ...baseChartOption, series: [{ name: 'Angin', type: 'line', data: anginData, smooth: true, color: '#bb9af7', areaStyle: { color: createGradient('#bb9af7') } }] });
  charts.kecepatanAirChart.setOption({ ...baseChartOption, series: [{ name: 'Kecepatan Air', type: 'line', data: kecepatanAirData, smooth: true, color: '#7dcfff', areaStyle: { color: createGradient('#7dcfff') } }] });
  charts.kedalamanAirChart.setOption({ ...baseChartOption, series: [{ name: 'Kedalaman Air', type: 'line', data: kedalamanAirData, smooth: true, color: '#9ece6a', areaStyle: { color: createGradient('#9ece6a') } }] });
  charts.suhuChart.setOption({ ...baseChartOption, series: [{ name: 'Suhu', type: 'line', data: suhuData, smooth: true, color: '#f7768e', areaStyle: { color: createGradient('#f7768e') } }] });
  charts.kelembapanChart.setOption({ ...baseChartOption, series: [{ name: 'Kelembapan', type: 'line', data: kelembapanData, smooth: true, color: '#7aa2f7', areaStyle: { color: createGradient('#7aa2f7') } }] });
  
  if (lastDataPoint.Arahangin) {
    updateWindIndicator(lastDataPoint.Arahangin);
  }

  // Update Peta
  if (lastDataPoint.Lokasi && typeof lastDataPoint.Lokasi === 'string') {
    const [lat, lon] = lastDataPoint.Lokasi.split(",").map(Number);
    if (!isNaN(lat) && !isNaN(lon)) {
      const newLatLng = [lat, lon];
      map.setView(newLatLng, 15);

      // --- Menggunakan Lokasi_Teks dari sessionInfo untuk konten popup ---
      const markerText = sessionInfo && sessionInfo.Lokasi_Teks 
        ? `<b>${sessionInfo.Lokasi_Teks}</b><br>${lat.toFixed(4)}, ${lon.toFixed(4)}`
        : `<b>Lokasi Terkini</b><br>${lat.toFixed(4)}, ${lon.toFixed(4)}`;

      marker.setLatLng(newLatLng).bindPopup(markerText).openPopup();
    }
  }
}

// --- FUNGSI HELPER ---
function updateValue(id, value) {
  const element = document.querySelector(`[data-value-id="${id}"]`);
  if (element && element.innerText !== value) {
    element.innerText = value;
    const parent = element.closest('.latest-value');
    parent.classList.add('updated');
    setTimeout(() => { parent.classList.remove('updated'); }, 500);
  }
}

function updateWindIndicator(directionText) {
  let rotation = 0;
  switch (directionText) {
    case "Utara": rotation = 0; break; case "Timur Laut": rotation = 45; break;
    case "Timur": rotation = 90; break; case "Tenggara": rotation = 135; break;
    case "Selatan": rotation = 180; break; case "Barat Daya": rotation = 225; break;
    case "Barat": rotation = 270; break; case "Barat Laut": rotation = 315; break;
  }
  if (windArrow) {
    windArrow.style.transform = `rotate(${rotation}deg)`;
  }
  if (windDirectionText) {
    windDirectionText.innerText = directionText;
  }
}

// --- EVENT LISTENERS & KONTROL SESI (Tidak ada perubahan) ---
function setupEventListeners() {
  const modal = document.getElementById("projectModal");
  const startButton = document.getElementById("startButton");
  const closeModalButton = document.getElementById("closeModalButton");
  const projectForm = document.getElementById("projectForm");
  startButton.addEventListener("click", () => { modal.style.display = "block"; });
  closeModalButton.addEventListener("click", () => { modal.style.display = "none"; });
  window.addEventListener("click", (event) => { if (event.target == modal) { modal.style.display = "none"; } });
  projectForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const projectName = document.getElementById("projectName").value;
    const userName = document.getElementById("userName").value;
    const location = document.getElementById("location").value;
    handleControlClick("start_session", { projectName, userName, location });
    modal.style.display = "none";
    projectForm.reset();
  });
  document.getElementById("finishButton").addEventListener("click", () => handleControlClick("finish_session"));
  document.getElementById("dummyButton").addEventListener("click", () => handleControlClick('send_dummy_data'));
}

async function handleControlClick(action, data = {}) {
  const url = `${MASTER_WEB_APP_URL}`;
  const body = new URLSearchParams({ action });
  if (action === 'start_session') {
    Object.keys(data).forEach(key => body.append(key, data[key]));
  }
  try {
    const response = await fetch(url, { method: "POST", body });
    const result = await response.json();
    alert(result.message);
    if(result.status === 'success') fetchAndUpdateDashboard();
  } catch (error) {
    alert("Terjadi kesalahan saat mengirim perintah.");
    console.error(`Gagal melakukan aksi '${action}':`, error);
  }
}
