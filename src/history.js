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
      li.dataset.projectType = session.ProjectType || 'semua'; 
      li.innerHTML = `
                <h4>${session.NamaProyek} (${session.SesiID})</h4>
                <p>${session.LokasiTeks}</p>
                <p><small>${new Date(session.WaktuMulai).toLocaleString(
                  "id-ID"
                )}</small></p>`;
      li.addEventListener("click", () => {
        loadSessionDetails(session.SesiID, session.NamaProyek, li.dataset.projectType);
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

async function loadSessionDetails(sessionId, projectName, projectType) {
    const detailTitleEl = document.getElementById("sessionDetailTitle");
    const detailContentEl = document.getElementById("sessionDetailContent");
    const downloadButton = document.getElementById("downloadCsvButton");

    detailTitleEl.innerText = `Detail Sesi: ${projectName} (${projectType})`;
    detailContentEl.innerHTML = `<p>Memuat data...</p>`;
    downloadButton.style.display = 'none';

    try {
        const response = await fetch(`${MASTER_WEB_APP_URL}?action=get_session_details&sessionId=${sessionId}`);
        const details = await response.json();
        if (details.status === "error") throw new Error(details.message);
        if (details.length === 0) {
            detailContentEl.innerHTML = `<p>Tidak ada data pengukuran untuk sesi ini.</p>`;
            return;
        }

        // --- LOGIKA UTAMA: PEMBUATAN TABEL DINAMIS ---

        // 1. Definisikan semua kemungkinan kolom
        const allColumns = [
            { header: 'Waktu', key: 'Waktu', type: 'always' },
            { header: 'Iradiasi', key: 'IradiasiWm2', unit: 'W/m²', type: 'surya' },
            { header: 'Suhu', key: 'SuhuC', unit: '°C', type: 'surya' },
            { header: 'Kelembapan', key: 'Kelembapan', unit: '%', type: 'surya' },
            { header: 'Kecep. Angin', key: 'Kecepatananginms', unit: 'm/s', type: 'angin' },
            { header: 'Arah Angin', key: 'Arahangin', type: 'angin' },
            { header: 'Kecep. Air', key: 'KecepatanAirms', unit: 'm/s', type: 'air' },
            { header: 'Kedal. Air', key: 'KedalamanAircm', unit: 'cm', type: 'air' },
            { header: 'Lokasi Surya/Angin', key: 'LokasiSuryaAngin', type: ['surya', 'angin'] },
            { header: 'Lokasi Air', key: 'LokasiAir', type: 'air' }
        ];

        // 2. Filter kolom mana yang akan ditampilkan
        const activeColumns = allColumns.filter(col => {
            if (col.type === 'always') return true;
            if (projectType === 'semua') return true;
            if (Array.isArray(col.type)) {
                return col.type.some(t => projectType.includes(t));
            }
            return projectType.includes(col.type);
        });

        // 3. Bangun header tabel
        let tableHTML = `<div style="overflow-x: auto;"><table><thead><tr>`;
        activeColumns.forEach(col => {
            tableHTML += `<th>${col.header}</th>`;
        });
        tableHTML += `</tr></thead><tbody>`;

        // 4. Bangun baris-baris data
        details.forEach(row => {
            tableHTML += `<tr>`;
            activeColumns.forEach(col => {
                const value = row[col.key];
                let displayValue = (value !== null && value !== undefined && value !== '') ? value : "--";
                
                if (displayValue !== "--") {
                    if (col.key === 'Waktu') {
                        displayValue = new Date(value).toLocaleTimeString("id-ID");
                    } else if (col.unit) {
                        displayValue += ` ${col.unit}`;
                    }
                }
                tableHTML += `<td>${displayValue}</td>`;
            });
            tableHTML += `</tr>`;
        });

        tableHTML += `</tbody></table></div>`;
        detailContentEl.innerHTML = tableHTML;
        
        // Logika untuk tombol download tidak perlu diubah
        if (details.length > 0) {
            downloadButton.style.display = 'flex';
            const newDownloadButton = downloadButton.cloneNode(true);
            downloadButton.parentNode.replaceChild(newDownloadButton, downloadButton);
            
            newDownloadButton.addEventListener('click', async () => {
                const originalButtonContent = newDownloadButton.innerHTML;
                const downloadUrl = `${MASTER_WEB_APP_URL}?action=download_csv&sessionId=${sessionId}`;
                newDownloadButton.disabled = true;
                newDownloadButton.innerHTML = `<span class="loader"></span><span>Mengunduh...</span>`;
                try {
                    const response = await fetch(downloadUrl);
                    const blob = await response.blob();
                    if (response.status !== 200) throw new Error("Gagal mengunduh file.");
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.style.display = 'none';
                    a.href = url;
                    const contentDisposition = response.headers.get('Content-Disposition');
                    let fileName = `Export_${sessionId}.csv`;
                    if (contentDisposition) {
                        const fileNameMatch = contentDisposition.match(/filename="(.+)"/);
                        if (fileNameMatch && fileNameMatch.length === 2) fileName = fileNameMatch[1];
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
                    newDownloadButton.disabled = false;
                    newDownloadButton.innerHTML = originalButtonContent;
                }
            });
        }

    } catch (error) {
        detailContentEl.innerHTML = `<p class="error">Gagal memuat detail sesi.</p>`;
        downloadButton.style.display = 'none';
        console.error(`Error loading details for session ${sessionId}:`, error);
    }
}
