// --- IMPORTS ---
import "./style.css";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import * as echarts from "echarts";

// --- KONFIGURASI & VARIABEL GLOBAL ---
const MASTER_WEB_APP_URL =
  "https://script.google.com/macros/s/AKfycbybL0ewK2EkJrO9_pZv9t_PlxkZ0ZIB0WPwc3xt9t082C80WxRqgsYWRThtLc_vv5w/exec";

let map;
let marker;
const charts = {};
let windArrow, windDirectionText;

// --- FUNGSI UTAMA ---
document.addEventListener("DOMContentLoaded", () => {
  initializeMap();
  initializeCharts();
  setupEventListeners();
  setupNavigation(); // Fungsi baru untuk navigasi
  setupSidebarToggle();
  loadHistoryPage(); // Fungsi baru untuk memuat data histori
  fetchAndUpdateDashboard();
  setInterval(fetchAndUpdateDashboard, 1000);
});

function setupSidebarToggle() {
  const appLayout = document.getElementById("appLayout");
  const toggleButton = document.getElementById("sidebarToggle");
  const toggleButtonHistory = document.getElementById("sidebarToggleHistory");

  // Buat overlay untuk mobile
  const overlay = document.createElement("div");
  overlay.className = "sidebar-overlay";
  overlay.addEventListener("click", closeSidebar);
  document.body.appendChild(overlay);

  if (!toggleButton || !toggleButtonHistory) {
    console.error("Sidebar toggle button tidak ditemukan!");
    return;
  }

  // Function untuk handle toggle
  const handleToggle = () => {
    if (window.innerWidth <= 1024) {
      // Mobile/tablet behavior
      appLayout.classList.toggle("sidebar-open");
    } else {
      // Desktop behavior
      appLayout.classList.toggle("sidebar-collapsed");
    }

    // Beri waktu untuk animasi CSS selesai sebelum resize grafik
    setTimeout(() => {
      Object.values(charts).forEach((chart) => {
        if (chart && chart.resize) {
          chart.resize();
        }
      });
    }, 350);
  };

  // Attach event listener untuk kedua tombol
  toggleButton.addEventListener("click", handleToggle);
  toggleButtonHistory.addEventListener("click", handleToggle);

  // Fungsi untuk menutup sidebar di mobile
  function closeSidebar() {
    if (window.innerWidth <= 1024) {
      appLayout.classList.remove("sidebar-open");
    }
  }

  // Tutup sidebar saat mengklik link navigasi di mobile
  const navLinks = document.querySelectorAll(".nav-link");
  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      if (window.innerWidth <= 1024) {
        setTimeout(closeSidebar, 100);
      }
    });
  });

  // Reset sidebar state saat resize window
  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024) {
      appLayout.classList.remove("sidebar-open");
      appLayout.classList.remove("sidebar-collapsed");
    } else {
      appLayout.classList.remove("sidebar-collapsed");
    }

    // Resize charts after window resize
    setTimeout(() => {
      Object.values(charts).forEach((chart) => {
        if (chart && chart.resize) {
          chart.resize();
        }
      });
    }, 100);
  });
}

// ...existing code...
function setupNavigation() {
  const navLinks = document.querySelectorAll(".nav-link");
  const pages = document.querySelectorAll(".page");

  navLinks.forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const targetPageId = link.dataset.page;

      // Sembunyikan semua halaman
      pages.forEach((page) => page.classList.add("page-hidden"));
      // Tampilkan halaman target
      document
        .getElementById(`page-${targetPageId}`)
        .classList.remove("page-hidden");

      // Atur status aktif pada link
      navLinks.forEach((l) => l.classList.remove("active"));
      link.classList.add("active");
    });
  });
}

async function loadHistoryPage() {
  const sessionListEl = document.getElementById("sessionList");
  try {
    const response = await fetch(
      `${MASTER_WEB_APP_URL}?action=get_all_sessions`
    );
    const sessions = await response.json();

    if (sessions.status === "error") throw new Error(sessions.message);

    sessionListEl.innerHTML = ""; // Bersihkan placeholder
    sessions.forEach((session) => {
      const li = document.createElement("li");
      li.className = "session-list-item";
      li.dataset.sessionId = session.SesiID;
      li.innerHTML = `
        <h4>${session.NamaProyek} (${session.SesiID})</h4>
        <p>${session.LokasiTeks}</p>
        <p><small>${new Date(session.WaktuMulai).toLocaleString(
          "id-ID"
        )}</small></p>
      `;
      li.addEventListener("click", () => {
        loadSessionDetails(session.SesiID, session.NamaProyek);
        // Highlight item yang aktif
        document
          .querySelectorAll(".session-list-item")
          .forEach((item) => item.classList.remove("active"));
        li.classList.add("active");
      });
      sessionListEl.appendChild(li);
    });
  } catch (error) {
    sessionListEl.innerHTML = `<li class="loading-placeholder error">Gagal memuat sesi.</li>`;
    console.error("Error loading sessions:", error);
  }
}

async function loadSessionDetails(sessionId, projectName) {
  const detailTitleEl = document.getElementById("sessionDetailTitle");
  const detailContentEl = document.getElementById("sessionDetailContent");

  detailTitleEl.innerText = `Detail Sesi: ${projectName} (${sessionId})`;
  detailContentEl.innerHTML = `<p>Memuat data...</p>`;

  try {
    const response = await fetch(
      `${MASTER_WEB_APP_URL}?action=get_session_details&sessionId=${sessionId}`
    );
    const details = await response.json();

    if (details.status === "error") throw new Error(details.message);
    if (details.length === 0) {
      detailContentEl.innerHTML = `<p>Tidak ada data pengukuran untuk sesi ini.</p>`;
      return;
    }

    // Buat tabel untuk menampilkan data
    let tableHTML = `
      <table>
        <thead>
          <tr>
            <th>Waktu</th>
            <th>Iradiasi</th>
            <th>Suhu</th>
            <th>Kelembapan</th>
            <th>Angin</th>
            <th>Kecep. Air</th>
            <th>Kedal. Air</th>
          </tr>
        </thead>
        <tbody>
    `;
    details.forEach((row) => {
      tableHTML += `
        <tr>
          <td>${new Date(row.Waktu).toLocaleTimeString("id-ID")}</td>
          <td>${row.IradiasiWm2 || "--"}</td>
          <td>${row.SuhuC || "--"}</td>
          <td>${row.Kelembapan || "--"}</td>
          <td>${row.Kecepatananginms || "--"}</td>
          <td>${row.KecepatanAirms || "--"}</td>
          <td>${row.KedalamanAircm || "--"}</td>
        </tr>
      `;
    });
    tableHTML += `</tbody></table>`;
    detailContentEl.innerHTML = tableHTML;
  } catch (error) {
    detailContentEl.innerHTML = `<p class="error">Gagal memuat detail sesi.</p>`;
    console.error(`Error loading details for session ${sessionId}:`, error);
  }
}

// --- INISIALISASI ---
function initializeMap() {
  windArrow = document.getElementById("windArrow");
  windDirectionText = document.getElementById("windDirectionText");
  map = L.map("map", { zoomControl: false }).setView([-5.3971, 105.2667], 30);
  L.control.zoom({ position: "bottomright" }).addTo(map);
  L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      attribution:
        "&copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community",
      maxZoom: 20,
    }
  ).addTo(map);
  marker = L.marker([-5.3971, 105.2667]).addTo(map);
}

function initializeCharts() {
  const chartIds = [
    "iradiasiChart",
    "suhuChart",
    "kelembapanChart",
    "anginChart",
    "kecepatanAirChart",
    "kedalamanAirChart",
  ];
  chartIds.forEach((id) => {
    const chartDom = document.getElementById(id);
    charts[id] = echarts.init(chartDom, "dark");
    window.addEventListener("resize", () => {
      Object.values(charts).forEach((chart) => chart.resize());
    });
  });
}

// --- PENGAMBILAN & PEMBARUAN DATA ---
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
  updateValue(
    "iradiasi",
    parseFloat(lastDataPoint.IradiasiWm2 || 0).toFixed(1)
  );
  updateValue("suhu", parseFloat(lastDataPoint.SuhuC || 0).toFixed(1));
  updateValue(
    "kelembapan",
    parseFloat(lastDataPoint.Kelembapan || 0).toFixed(1)
  );
  updateValue(
    "angin",
    parseFloat(lastDataPoint.Kecepatananginms || 0).toFixed(1)
  );
  updateValue(
    "kecepatanAir",
    parseFloat(lastDataPoint.KecepatanAirms || 0).toFixed(2)
  );
  updateValue(
    "kedalamanAir",
    parseFloat(lastDataPoint.KedalamanAircm || 0).toFixed(1)
  );

  // Ekstrak data untuk grafik
  const labels = timeSeriesData.map((d) =>
    new Date(d.Waktu).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    })
  );
  const iradiasiData = timeSeriesData.map((d) => d.IradiasiWm2);
  const suhuData = timeSeriesData.map((d) => d.SuhuC);
  const kelembapanData = timeSeriesData.map((d) => d.Kelembapan);
  const anginData = timeSeriesData.map((d) => d.Kecepatananginms);
  const kecepatanAirData = timeSeriesData.map((d) => d.KecepatanAirms);
  const kedalamanAirData = timeSeriesData.map((d) => d.KedalamanAircm);

  // Update ECharts
  const baseChartOption = {
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(36, 40, 59, 0.9)",
      borderColor: "#414868",
    },
    xAxis: { type: "category", boundaryGap: false, data: labels },
    yAxis: { type: "value", splitLine: { lineStyle: { color: "#363b52" } } },
    grid: {
      left: "3%",
      right: "8%",
      bottom: "18%",
      top: "15%",
      containLabel: true,
    },
  };
  const createGradient = (color) =>
    new echarts.graphic.LinearGradient(0, 0, 0, 1, [
      { offset: 0, color: `${color}80` },
      { offset: 1, color: `${color}00` },
    ]);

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
  charts.kecepatanAirChart.setOption({
    ...baseChartOption,
    series: [
      {
        name: "Kecepatan Air",
        type: "line",
        data: kecepatanAirData,
        smooth: true,
        color: "#7dcfff",
        areaStyle: { color: createGradient("#7dcfff") },
      },
    ],
  });
  charts.kedalamanAirChart.setOption({
    ...baseChartOption,
    series: [
      {
        name: "Kedalaman Air",
        type: "line",
        data: kedalamanAirData,
        smooth: true,
        color: "#9ece6a",
        areaStyle: { color: createGradient("#9ece6a") },
      },
    ],
  });
  charts.suhuChart.setOption({
    ...baseChartOption,
    series: [
      {
        name: "Suhu",
        type: "line",
        data: suhuData,
        smooth: true,
        color: "#f7768e",
        areaStyle: { color: createGradient("#f7768e") },
      },
    ],
  });
  charts.kelembapanChart.setOption({
    ...baseChartOption,
    series: [
      {
        name: "Kelembapan",
        type: "line",
        data: kelembapanData,
        smooth: true,
        color: "#7aa2f7",
        areaStyle: { color: createGradient("#7aa2f7") },
      },
    ],
  });

  if (lastDataPoint.Arahangin) {
    updateWindIndicator(lastDataPoint.Arahangin);
  }

  // Update Peta
  if (lastDataPoint.Lokasi && typeof lastDataPoint.Lokasi === "string") {
    const [lat, lon] = lastDataPoint.Lokasi.split(",").map(Number);
    if (!isNaN(lat) && !isNaN(lon)) {
      const newLatLng = [lat, lon];
      map.setView(newLatLng, 15);

      // --- Menggunakan Lokasi_Teks dari sessionInfo untuk konten popup ---
      const markerText =
        sessionInfo && sessionInfo.Lokasi_Teks
          ? `<b>${sessionInfo.Lokasi_Teks}</b><br>${lat.toFixed(
              4
            )}, ${lon.toFixed(4)}`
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
    const parent = element.closest(".latest-value");
    parent.classList.add("updated");
    setTimeout(() => {
      parent.classList.remove("updated");
    }, 500);
  }
}

function updateWindIndicator(directionText) {
  let rotation = 0;
  switch (directionText) {
    case "Utara":
      rotation = 0;
      break;
    case "Timur Laut":
      rotation = 45;
      break;
    case "Timur":
      rotation = 90;
      break;
    case "Tenggara":
      rotation = 135;
      break;
    case "Selatan":
      rotation = 180;
      break;
    case "Barat Daya":
      rotation = 225;
      break;
    case "Barat":
      rotation = 270;
      break;
    case "Barat Laut":
      rotation = 315;
      break;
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
  document
    .getElementById("finishButton")
    .addEventListener("click", () => handleControlClick("finish_session"));
  document
    .getElementById("dummyButton")
    .addEventListener("click", () => handleControlClick("send_dummy_data"));
}

async function handleControlClick(action, data = {}) {
  const url = `${MASTER_WEB_APP_URL}`;
  const body = new URLSearchParams({ action });
  if (action === "start_session") {
    Object.keys(data).forEach((key) => body.append(key, data[key]));
  }
  try {
    const response = await fetch(url, { method: "POST", body });
    const result = await response.json();
    alert(result.message);
    if (result.status === "success") fetchAndUpdateDashboard();
  } catch (error) {
    alert("Terjadi kesalahan saat mengirim perintah.");
    console.error(`Gagal melakukan aksi '${action}':`, error);
  }
}
