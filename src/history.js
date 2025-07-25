import "./style.css";

if (sessionStorage.getItem("isLoggedIn") !== "true") {
  window.location.href = "/login.html";
}

const MASTER_WEB_APP_URL =
  "https://script.google.com/macros/s/AKfycbybL0ewK2EkJrO9_pZv9t_PlxkZ0ZIB0WPwc3xt9t082C80WxRqgsYWRThtLc_vv5w/exec";

document.addEventListener("DOMContentLoaded", () => {
  setupSidebarToggle();
  loadHistoryPage();

  const logoutButton = document.getElementById("logoutButton");
  if (logoutButton) {
    logoutButton.addEventListener("click", () => {
      sessionStorage.removeItem("isLoggedIn");
      window.location.href = "/login.html";
    });
  }
});

function setupSidebarToggle() {
  const appLayout = document.getElementById("appLayout");
  const toggleButtonHistory = document.getElementById("sidebarToggleHistory");

  if (!toggleButtonHistory) return;

  if (window.innerWidth > 1024) {
    appLayout.classList.add("sidebar-collapsed");
  }

  toggleButtonHistory.addEventListener("click", () => {
    if (window.innerWidth <= 1024) {
      appLayout.classList.toggle("sidebar-open");
    } else {
      appLayout.classList.toggle("sidebar-collapsed");
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024) {
      appLayout.classList.remove("sidebar-open");
    } else {
      appLayout.classList.remove("sidebar-collapsed");
    }
  });
}

async function loadHistoryPage() {
  const sessionListEl = document.getElementById("sessionList");
  sessionListEl.innerHTML = `<li class="loading-placeholder">Memuat sesi...</li>`;
  try {
    const response = await fetch(
      `${MASTER_WEB_APP_URL}?action=get_all_sessions`
    );
    const sessions = await response.json();
    if (sessions.status === "error") throw new Error(sessions.message);

    sessionListEl.innerHTML = "";
    sessions.forEach((session) => {
      const li = document.createElement("li");
      li.className = "session-list-item";
      li.dataset.sessionId = session.SesiID;
      li.innerHTML = `
                <h4>${session.NamaProyek} (${session.SesiID})</h4>
                <p>${session.LokasiTeks}</p>
                <p><small>${new Date(session.WaktuMulai).toLocaleString(
                  "id-ID"
                )}</small></p>`;
      li.addEventListener("click", () => {
        loadSessionDetails(session.SesiID, session.NamaProyek);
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
  const downloadButton = document.getElementById("downloadCsvButton");

  detailTitleEl.innerText = `Detail Sesi: ${projectName} (${sessionId})`;
  detailContentEl.innerHTML = `<p>Memuat data...</p>`;
  downloadButton.style.display = "none";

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

    let tableHTML = `
            <div style="overflow-x: auto;">
                <table>
                    <thead>
                        <tr>
                            <th>Waktu</th>
                            <th>Iradiasi</th>
                            <th>Suhu</th>
                            <th>Kelembapan</th>
                            <th>Kecep. Angin</th>
                            <th>Arah Angin</th>
                            <th>Kecep. Air</th>
                            <th>Kedal. Air</th>
                            <th>Lokasi Surya/Angin</th>
                            <th>Lokasi Air</th>
                        </tr>
                    </thead>
                    <tbody>`;

    const formatValue = (value, unit) =>
      value !== null && value !== undefined && value !== ""
        ? `${value} ${unit}`
        : "--";

    details.forEach((row) => {
      tableHTML += `
                <tr>
                    <td>${new Date(row.Waktu).toLocaleTimeString("id-ID")}</td>
                    <td>${formatValue(row.IradiasiWm2, "W/m²")}</td>
                    <td>${formatValue(row.SuhuC, "°C")}</td>
                    <td>${formatValue(row.Kelembapan, "%")}</td>
                    <td>${formatValue(row.Kecepatananginms, "m/s")}</td>
                    <td>${row.Arahangin || "--"}</td>
                    <td>${formatValue(row.KecepatanAirms, "m/s")}</td>
                    <td>${formatValue(row.KedalamanAircm, "cm")}</td>
                    <td>${row.LokasiSuryaAngin || "--"}</td>
                    <td>${row.LokasiAir || "--"}</td>
                </tr>`;
    });
    tableHTML += `</tbody></table></div>`;
    detailContentEl.innerHTML = tableHTML;

        if (details.length > 0) {
            downloadButton.style.display = 'flex';
            
            const newDownloadButton = downloadButton.cloneNode(true);
            downloadButton.parentNode.replaceChild(newDownloadButton, downloadButton);
            
            // --- PERBAIKAN LOGIKA DENGAN ANIMASI LOADING DI SINI ---
            newDownloadButton.addEventListener('click', async () => {
                const originalButtonContent = newDownloadButton.innerHTML;
                const downloadUrl = `${MASTER_WEB_APP_URL}?action=download_csv&sessionId=${sessionId}`;

                // 1. Ubah tombol ke status loading
                newDownloadButton.disabled = true;
                newDownloadButton.innerHTML = `<span class="loader"></span><span>Mengunduh...</span>`;

                try {
                    const response = await fetch(downloadUrl);
                    const blob = await response.blob();
                    
                    if (response.status !== 200) {
                       throw new Error("Gagal mengunduh file dari server.");
                    }

                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.style.display = 'none';
                    a.href = url;
                    
                    const contentDisposition = response.headers.get('Content-Disposition');
                    let fileName = `Export_${sessionId}.csv`;
                    if (contentDisposition && contentDisposition.indexOf('attachment') !== -1) {
                        const fileNameMatch = contentDisposition.match(/filename="(.+)"/);
                        if (fileNameMatch && fileNameMatch.length === 2)
                            fileName = fileNameMatch[1];
                    }
                    a.download = fileName;
                    
                    document.body.appendChild(a);
                    a.click();
                    
                    window.URL.revokeObjectURL(url);
                    document.body.removeChild(a);

                } catch (error) {
                    console.error("Download failed:", error);
                    alert("Gagal mengunduh file. Silakan coba lagi.");
                } finally {
                    // 2. Kembalikan tombol ke status semula
                    newDownloadButton.disabled = false;
                    newDownloadButton.innerHTML = originalButtonContent;
                }
            });    }
  } catch (error) {
    detailContentEl.innerHTML = `<p class="error">Gagal memuat detail sesi.</p>`;
    downloadButton.style.display = 'none';
    console.error(`Error loading details for session ${sessionId}:`, error);
  }
}
