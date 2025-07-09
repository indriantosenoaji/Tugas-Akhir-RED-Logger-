import './style.css';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import Chart from 'chart.js/auto';

window.Chart = Chart;
window.L = L;

const MASTER_WEB_APP_URL =
  "https://script.google.com/macros/s/AKfycbybL0ewK2EkJrO9_pZv9t_PlxkZ0ZIB0WPwc3xt9t082C80WxRqgsYWRThtLc_vv5w/exec"; // <-- PASTIKAN INI URL YANG BENAR

const ESP_ENDPOINT_SURYA_ANGIN =
  "https://script.google.com/macros/s/AKfycbybL0ewK2EkJrO9_pZv9t_PlxkZ0ZIB0WPwc3xt9t082C80WxRqgsYWRThtLc_vv5w/exec";
const ESP_ENDPOINT_AIR =
  "https://script.google.com/macros/s/AKfycbwO9haZ5sLrVsUYqX6epgD1IulfbmDOqH9e_hzIRrUnVokNY16OJFPq3VgZSirZjJJv/exec";

// Variabel global untuk elemen UI
let map;
let marker;
let charts = {};
let windArrow, windDirectionText;

// Konfigurasi untuk semua grafik di dashboard
const CHART_CONFIGS = {
  iradiasiChart: {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: 'Iradiasi (W/m²)',
        data: [],
        borderColor: '#f39c12',
        tension: 0.2
      }, ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, layout: { padding: 5 } },
  },
  suhuKelembapanChart: {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: 'Suhu (°C)',
        data: [],
        borderColor: '#e74c3c',
        yAxisID: 'ySuhu'
      }, {
        label: 'Kelembapan (%)',
        data: [],
        borderColor: '#3498db',
        yAxisID: 'yKelembapan'
      }, ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      layout: { padding: 5 },
      scales: {
        ySuhu: { position: 'left', grid: { display: false }, ticks: { maxTicksLimit: 5 } },
        yKelembapan: { position: 'right', grid: { display: false }, ticks: { maxTicksLimit: 5 } },
        x: { grid: { display: false }, ticks: { maxTicksLimit: 5 } },
      },
    },
  },
  anginChart: {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: 'Kecepatan Angin (m/s)',
        data: [],
        borderColor: '#8e44ad',
        tension: 0.2
      }, ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, layout: { padding: 5 } },
  },
  kecepatanAirChart: {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: 'Kecepatan Air (m/s)',
        data: [],
        borderColor: '#16a085',
        tension: 0.2
      }, ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, layout: { padding: 5 } },
  },
  kedalamanAirChart: {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: 'Kedalaman Air (cm)',
        data: [],
        borderColor: '#2980b9',
        tension: 0.2
      }, ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, layout: { padding: 5 } },
  },
};

/**
 * Fungsi utama yang dijalankan setelah halaman HTML selesai dimuat.
 */
document.addEventListener("DOMContentLoaded", () => {
  // Inisialisasi elemen-elemen UI
  windArrow = document.getElementById("windArrow");
  windDirectionText = document.getElementById("windDirectionText");
  initializeMap();
  initializeCharts();
  setupEventListeners();

  // Ambil data dari sesi terakhir saat halaman pertama kali dibuka
  fetchAndUpdateDashboard();
  // Atur pengambilan data secara periodik setiap 5 detik
  setInterval(fetchAndUpdateDashboard, 5000);
});

/**
 * Menginisialisasi peta Leaflet.
 */
function initializeMap() {
  map = L.map("map").setView([-5.3971, 105.2667], 13);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap",
  }).addTo(map);
  marker = L.marker([-5.3971, 105.2667]).addTo(map).bindPopup("Lokasi Awal");
}

/**
 * Menginisialisasi semua grafik Chart.js.
 */
function initializeCharts() {
  for (const id in CHART_CONFIGS) {
    const ctx = document.getElementById(id).getContext("2d");
    charts[id] = new Chart(ctx, CHART_CONFIGS[id]);
  }
}

/**
 * Mengambil data sesi terakhir dari backend dan memperbarui UI.
 */
async function fetchAndUpdateDashboard() {
  console.log("Mengambil data sesi terakhir...");
  try {
    const response = await fetch(`${MASTER_WEB_APP_URL}?action=get_last_session_data`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    if (data.status === "error") throw new Error(data.message);
    updateUI(data);
  } catch (error) {
    console.error("Gagal mengambil data sesi terakhir:", error);
  }
}

/**
 * Memperbarui semua elemen UI (grafik, peta, dll.) dengan data baru.
 */
function updateUI(data) {
  if (!data || data.length === 0) {
    console.log("Tidak ada data baru untuk ditampilkan.");
    return;
  }
  
  // Ekstrak data dari array JSON dan format ulang label Waktu
  const labels = data.map(d => {
    if (!d.Waktu || typeof d.Waktu !== 'string') {
      return ''; // Kembalikan string kosong jika data Waktu tidak valid
    }
    const dateObject = new Date(d.Waktu);
    if (isNaN(dateObject.getTime())) {
      return d.Waktu; // Jika tidak valid, kembalikan string aslinya
    }
    return dateObject.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  });

  const iradiasiData = data.map((d) => d.IradiasiWm2);
  const suhuData = data.map((d) => d.SuhuC);
  const kelembapanData = data.map((d) => d.Kelembapan);
  const anginData = data.map((d) => d.Kecepatananginms);
  const kecepatanAirData = data.map((d) => d.KecepatanAirms);
  const kedalamanAirData = data.map((d) => d.KedalamanAircm);
  const lokasiData = data.map((d) => d.Lokasi);
  const arahAnginData = data.map((d) => d.Arahangin);

  // Perbarui data untuk semua grafik
  charts.iradiasiChart.data.labels = labels;
  charts.iradiasiChart.data.datasets[0].data = iradiasiData;
  charts.iradiasiChart.update();

  charts.suhuKelembapanChart.data.labels = labels;
  charts.suhuKelembapanChart.data.datasets[0].data = suhuData;
  charts.suhuKelembapanChart.data.datasets[1].data = kelembapanData;
  charts.suhuKelembapanChart.update();

  charts.anginChart.data.labels = labels;
  charts.anginChart.data.datasets[0].data = anginData;
  charts.anginChart.update();

  // ======================================================================
  // === PERBAIKAN: Mengembalikan logika agar grafik air menampilkan riwayat penuh ===
  // ======================================================================
  charts.kecepatanAirChart.data.labels = labels;
  charts.kecepatanAirChart.data.datasets[0].data = kecepatanAirData;
  charts.kecepatanAirChart.update();

  charts.kedalamanAirChart.data.labels = labels;
  charts.kedalamanAirChart.data.datasets[0].data = kedalamanAirData;
  charts.kedalamanAirChart.update();
  // ======================================================================

  // Perbarui lokasi di peta
  const lastLocation = lokasiData[lokasiData.length - 1];
  if (lastLocation && typeof lastLocation === 'string') {
    const [lat, lon] = lastLocation.split(",").map(Number);
    if (!isNaN(lat) && !isNaN(lon)) {
      const newLatLng = [lat, lon];
      map.setView(newLatLng, 15);
      marker.setLatLng(newLatLng).setPopupContent(`Lokasi Terkini: ${lat.toFixed(4)}, ${lon.toFixed(4)}`);
    }
  }

  // Perbarui indikator arah angin
  const lastWindDirection = arahAnginData[arahAnginData.length - 1];
  if (lastWindDirection) {
    updateWindIndicator(lastWindDirection);
  }
}

/**
 * Memutar panah kompas sesuai dengan arah angin.
 */
function updateWindIndicator(directionText) {
  let rotation = 0;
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
  windArrow.style.transform = `rotate(${rotation}deg)`;
  windDirectionText.innerText = directionText;
}

/**
 * Mengatur semua event listener untuk tombol dan form.
 */
function setupEventListeners() {
  const modal = document.getElementById("projectModal");
  const startButton = document.getElementById("startButton");
  const closeModalButton = document.getElementById("closeModalButton");
  const projectForm = document.getElementById("projectForm");

  startButton.addEventListener("click", () => {
    modal.style.display = "block";
  });

  closeModalButton.addEventListener("click", () => {
    modal.style.display = "none";
  });

  window.addEventListener("click", (event) => {
    if (event.target == modal) {
      modal.style.display = "none";
    }
  });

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
  document.getElementById("dummyButton").addEventListener("click", sendDummyData);
}

/**
 * Menangani klik tombol kontrol (Mulai/Selesai) dengan mengirim request ke backend.
 */
async function handleControlClick(action, data = {}) {
  const url = `${MASTER_WEB_APP_URL}`;
  
  const body = new URLSearchParams({ action: action });
  if (action === 'start_session') {
      body.append('projectName', data.projectName);
      body.append('userName', data.userName);
      body.append('location', data.location);
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      body: body,
    });
    const result = await response.json();
    alert(result.message);
    fetchAndUpdateDashboard();
  } catch (error) {
    alert("Terjadi kesalahan saat mengirim perintah.");
    console.error(`Gagal melakukan aksi '${action}':`, error);
  }
}

/**
 * Mengirim perintah ke backend untuk membuat dan menyimpan data dummy.
 */
async function sendDummyData() {
  console.log("Mengirim perintah untuk data dummy...");
  try {
    const response = await fetch(MASTER_WEB_APP_URL, {
      method: 'POST',
      body: new URLSearchParams({ action: 'send_dummy_data' })
    });
    
    if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
    }

    const result = await response.json();
    
    if (result.status === 'success') {
      console.log("Perintah data dummy berhasil:", result.message);
      fetchAndUpdateDashboard();
    } else {
      throw new Error(result.message);
    }
  } catch (error) {
    console.error("Gagal mengirim perintah data dummy:", error);
    alert("Gagal membuat data dummy. Lihat konsol untuk detail.");
  }
}
