import "./style.css";

if (sessionStorage.getItem("isLoggedIn") !== "true") {
  window.location.href = "/login.html";
}

const MASTER_WEB_APP_URL =
  "https://script.google.com/macros/s/AKfycbybL0ewK2EkJrO9_pZv9t_PlxkZ0ZIB0WPwc3xt9t082C80WxRqgsYWRThtLc_vv5w/exec";

let allSessionsData = [];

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
    allSessionsData = await response.json(); // Simpan data ke cache
    if (allSessionsData.status === "error")
      throw new Error(allSessionsData.message);

    sessionListEl.innerHTML = "";
    allSessionsData.forEach((session, index) => {
      const li = document.createElement("li");
      li.className = "session-list-item";
      li.dataset.sessionIndex = index; // Gunakan index sebagai referensi

      li.innerHTML = `
        <h4>${session.NamaProyek} (${session.SesiID})</h4>
        <p>${session.LokasiTeks}</p>
        <p><small>${new Date(session.WaktuMulai).toLocaleString(
          "id-ID"
        )}</small></p>`;

      li.addEventListener("click", () => {
        loadSessionDetails(index); // Kirim index sesi yang dipilih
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

async function loadSessionDetails(sessionIndex) {
  const sessionData = allSessionsData[sessionIndex];
  if (!sessionData) return;

  const placeholder = document.getElementById("sessionDetailPlaceholder");
  const detailView = document.getElementById("sessionDetailView");
  const infoPanel = document.getElementById("session-info-panel");
  const detailContentEl = document.getElementById("sessionDetailContent");
  const downloadButton = document.getElementById("downloadCsvButton");
  const lebarSungaiValue = sessionData.LebarSungaiSegment;
  const lebarSungaiDisplay =
    lebarSungaiValue !== null &&
    lebarSungaiValue !== undefined &&
    lebarSungaiValue !== ""
      ? `${lebarSungaiValue} m`
      : "0 m";

  // Tampilkan view detail dan sembunyikan placeholder
  placeholder.style.display = "none";
  detailView.style.display = "flex";

  // 1. Isi Panel Informasi
  infoPanel.innerHTML = `
      <div class="info-item-history">
        <svg class="icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
        <div><span class="label">Nama Proyek</span><span class="value">${
          sessionData.NamaProyek || "--"
        }</span></div>
      </div>
      <div class="info-item-history">
        <svg class="icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
        <div><span class="label">Nama User</span><span class="value">${
          sessionData.NamaUser || "--"
        }</span></div>
      </div>
      <div class="info-item-history">
        <svg class="icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" d="M4.9 19.1L2 15l2.9-4.1 2.9 4.1-2.9 4.1zM12 22l-2.9-4.1 2.9-4.1 2.9 4.1L12 22zM19.1 19.1L16.2 15l2.9-4.1 2.9 4.1-2.9 4.1zM4.9 9.1L2 5l2.9-4.1 2.9 4.1-2.9 4.1zM12 10l-2.9-4.1 2.9-4.1 2.9 4.1L12 10zM19.1 9.1L16.2 5l2.9-4.1 2.9 4.1-2.9 4.1z"></path></svg>
        <div><span class="label">No Sesi</span><span class="value">${
          sessionData.SesiID || "--"
        }</span></div>
      </div>
      <div class="info-item-history">
        <svg class="icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2z"></path></svg>
        <div><span class="label">Tanggal Mulai</span><span class="value">${new Date(
          sessionData.WaktuMulai
        ).toLocaleString("id-ID", {
          dateStyle: "full",
          timeStyle: "short",
        })}</span></div>
      </div>
      <div class="info-item-history">
        <svg class="icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
        <div><span class="label">Jenis Pengukuran</span><span class="value">${
          sessionData.ProjectType || "--"
        }</span></div>
      </div>
            <div class="info-item-history">
        <svg class="icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" d="M1 12h22M12 1v22"></path></svg>
        <div><span class="label">Titik Koordinat</span><span class="value">${sessionData.TitikKoordinat || '--'}</span></div>
      </div>
      ${
        sessionData.ProjectType.includes("air") ||
        sessionData.ProjectType.includes("semua")
          ? `
      <div class="info-item-history">
        <svg class="icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" d="M21 6H3M21 12H3M21 18H3"></path></svg>
        <div><span class="label">Lebar Sungai/Segment</span><span class="value">${
          sessionData.LebarSungaiSegment || "0"
        } m</span></div>
      </div>`
          : ""
      }
    `;

  // 2. Tampilkan status loading & muat data tabel
  detailContentEl.innerHTML = `<p style="text-align: center; padding: 2rem 0;">Memuat data pengukuran...</p>`;

  try {
    const response = await fetch(
      `${MASTER_WEB_APP_URL}?action=get_session_details&sessionId=${sessionData.SesiID}`
    );
    const details = await response.json();
    if (details.status === "error") throw new Error(details.message);
    if (details.length === 0) {
      detailContentEl.innerHTML = `<p style="text-align: center; padding: 2rem 0;">Tidak ada data pengukuran untuk sesi ini.</p>`;
      return;
    }

    // --- (Logika pembuatan tabel dinamis yang sudah ada sebelumnya) ---
    const allColumns = [
      { header: "Waktu", key: "Waktu", type: "always" },
      { header: "Iradiasi", key: "IradiasiWm2", unit: "W/m²", type: "surya" },
      { header: "Suhu", key: "SuhuC", unit: "°C", type: "surya" },
      { header: "Kelembapan", key: "Kelembapan", unit: "%", type: "surya" },
      {
        header: "Kecep. Angin",
        key: "Kecepatananginms",
        unit: "m/s",
        type: "angin",
      },
      { header: "Arah Angin", key: "Arahangin", type: "angin" },
      { header: "Kecep. Air", key: "KecepatanAirms", unit: "m/s", type: "air" },
      { header: "Kedal. Air", key: "KedalamanAircm", unit: "cm", type: "air" },
      {
        header: "Lokasi Surya/Angin",
        key: "LokasiSuryaAngin",
        type: ["surya", "angin"],
      },
      { header: "Lokasi Air", key: "LokasiAir", type: "air" },
    ];

    const activeColumns = allColumns.filter((col) => {
      if (col.type === "always") return true;
      if (sessionData.ProjectType === "semua") return true;
      if (Array.isArray(col.type)) {
        return col.type.some((t) => sessionData.ProjectType.includes(t));
      }
      return sessionData.ProjectType.includes(col.type);
    });

    let tableHTML = `<table><thead><tr>`;
    activeColumns.forEach((col) => {
      tableHTML += `<th>${col.header}</th>`;
    });
    tableHTML += `</tr></thead><tbody>`;

    details.forEach((row) => {
      tableHTML += `<tr>`;
      activeColumns.forEach((col) => {
        const value = row[col.key];
        let displayValue =
          value !== null && value !== undefined && value !== "" ? value : "--";
        if (displayValue !== "--") {
          if (col.key === "Waktu") {
            displayValue = new Date(value).toLocaleTimeString("id-ID");
          } else if (col.unit) {
            displayValue += ` ${col.unit}`;
          }
        }
        tableHTML += `<td>${displayValue}</td>`;
      });
      tableHTML += `</tr>`;
    });
    tableHTML += `</tbody></table>`;
    detailContentEl.innerHTML = tableHTML;

      if (details.length > 0) {
            downloadButton.style.display = 'flex';
            
            const newDownloadButton = downloadButton.cloneNode(true);
            downloadButton.parentNode.replaceChild(newDownloadButton, downloadButton);
            
            // --- PERBAIKAN LOGIKA DENGAN ANIMASI LOADING DI SINI ---
            newDownloadButton.addEventListener('click', async () => {
                const originalButtonContent = newDownloadButton.innerHTML;
                const downloadUrl = `${MASTER_WEB_APP_URL}?action=download_csv&sessionId=${sessionData.SesiID}`;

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
                    let fileName = `Export_${sessionData.SesiID}.csv`;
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
            });}
  } catch (error) {
    detailContentEl.innerHTML = `<p class="error" style="text-align: center; padding: 2rem 0;">Gagal memuat detail pengukuran.</p>`;
    console.error(
      `Error loading details for session ${sessionData.SesiID}:`,
      error
    );
  }
}
