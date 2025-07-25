const SPREADSHEET_ID_SURYA_ANGIN = '15L4Od-FhS6yJxZVc9C1TYDyO-7A_wOcgSYDp6fB_OV8';
const SPREADSHEET_ID_AIR = '1unmpiQsy5mhcMIwP25iWp4iDT-5CtDN1A8SGBuzy5Ks';
const LOG_SHEET_NAME = 'LogData';
const ARCHIVE_SHEET_NAME = 'Archive';
const SESSION_SHEET_NAME = 'Project_Sessions';
const DATA_LIMIT = 40;

function doGet(e) {
  const action = e.parameter.action;
  
  switch (action) {
    case 'get_last_session_data':
      return getLastSessionData();
    case 'get_all_sessions':
      return getAllSessions();
    case 'get_session_details':
      return getSessionDetails(e.parameter.sessionId);
    case 'download_csv':
      return downloadCsv(e.parameter.sessionId);
    default:
      return saveDataFromEspSuryaAngin(e.parameter);
  }
}

function doPost(e) {
  const action = e.parameter.action;
  
  switch (action) {
    case 'start_session':
      return startNewSession(e.parameter);
    case 'finish_session':
      return finishAndArchiveSession();
    case 'archive_from_device':
      const activeSessionId = getActiveSessionId();
      if (!activeSessionId) {
        return ContentService.createTextOutput("Error: Tidak ada data sesi aktif untuk diarsipkan.").setMimeType(ContentService.MimeType.TEXT);
      }
      _finishAndArchiveCurrentSession();
      return ContentService.createTextOutput("Data berhasil diarsipkan untuk Sesi: " + activeSessionId).setMimeType(ContentService.MimeType.TEXT);
    case 'reset_log':
      return resetLog();
    case 'send_dummy_data':
      return saveDummyData();
    default:
      return createJsonResponse({ status: 'error', message: 'Aksi POST tidak dikenal.' });
  }
}

function _finishAndArchiveCurrentSession() {
  const activeSessionId = getActiveSessionId();
  if (!activeSessionId) {
    Logger.log("Tidak ada sesi aktif untuk diarsipkan.");
    return;
  }

  try {
    archiveSheetData(SPREADSHEET_ID_SURYA_ANGIN, activeSessionId);
    archiveSheetData(SPREADSHEET_ID_AIR, activeSessionId);

    const ssSuryaAngin = SpreadsheetApp.openById(SPREADSHEET_ID_SURYA_ANGIN);
    const sessionSheet = ssSuryaAngin.getSheetByName(SESSION_SHEET_NAME);
    const lastRow = sessionSheet.getLastRow();
    
    sessionSheet.getRange(lastRow, 7).setValue("Selesai");
    sessionSheet.getRange(lastRow, 9).setValue(new Date());

    clearSheetLogData(SPREADSHEET_ID_SURYA_ANGIN);
    clearSheetLogData(SPREADSHEET_ID_AIR);

    Logger.log(`Sesi ${activeSessionId} berhasil diarsipkan secara otomatis.`);
  } catch(e) {
    Logger.log("Gagal mengarsipkan sesi aktif secara otomatis: " + e.message);
  }
}

function startNewSession(params) {
  try {
    _finishAndArchiveCurrentSession();

    const ssSuryaAngin = SpreadsheetApp.openById(SPREADSHEET_ID_SURYA_ANGIN);
    const sessionSheet = ssSuryaAngin.getSheetByName(SESSION_SHEET_NAME);
    const lastRow = sessionSheet.getLastRow();
    
    const lastSessionNumber = lastRow < 2 ? 0 : parseInt(sessionSheet.getRange(lastRow, 1).getValue().split(" ")[1] || '0');
    const newSessionId = "Sesi " + (lastSessionNumber + 1);
    
    const { projectName, userName, location, projectType, lebarSungaiSegment  } = params;
    const startTime = new Date();

    sessionSheet.appendRow([newSessionId, projectName, userName, location, projectType, lebarSungaiSegment, "Aktif", startTime, ""]);
    
    clearSheetLogData(SPREADSHEET_ID_SURYA_ANGIN);
    clearSheetLogData(SPREADSHEET_ID_AIR);

    return createJsonResponse({ status: 'success', message: `Sesi baru '${newSessionId}' untuk proyek '${projectName}' telah dimulai.` });
  } catch (error) {
    Logger.log("Error in startNewSession: " + error.message);
    return createJsonResponse({ status: 'error', message: 'Gagal memulai sesi baru: ' + error.message });
  }
}

function finishAndArchiveSession() {
  try {
    const activeSessionId = getActiveSessionId();
    if (!activeSessionId) {
      return createJsonResponse({ status: 'error', message: 'Tidak ada sesi aktif untuk diselesaikan.' });
    }
    
    _finishAndArchiveCurrentSession();
    
    return createJsonResponse({ status: 'success', message: `Sesi ${activeSessionId} berhasil diarsipkan.` });
  } catch (error) {
    return createJsonResponse({ status: 'error', message: 'Gagal mengarsipkan sesi: ' + error.message });
  }
}

function getAllSessions() {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID_SURYA_ANGIN);
    const sheet = ss.getSheetByName(SESSION_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data.shift() || [];
    
    const sessions = data.map(row => {
      let obj = {};
      headers.forEach((header, i) => {
        let key = header.replace(/[^a-zA-Z0-9]/g, '');
        
        if (key.toLowerCase().includes('lebarsungai') || key.toLowerCase().includes('panjangsungai')) {
          key = 'LebarSungaiSegment'; 
        }

        if (row[i] instanceof Date) {
          obj[key] = row[i].toISOString();
        } else {
          obj[key] = row[i];
        }
      });
      return obj;
    }).reverse();

    return createJsonResponse(sessions);
  } catch (error) {
    return createJsonResponse({ status: 'error', message: 'Gagal mengambil daftar sesi: ' + error.message });
  }
}

function getSessionDetails(sessionId) {
  if (!sessionId) {
    return createJsonResponse({ status: 'error', message: 'Sesi ID tidak diberikan.' });
  }
  try {
    const dataSuryaAngin = getSheetDataAsJSON(SPREADSHEET_ID_SURYA_ANGIN, sessionId, ARCHIVE_SHEET_NAME);
    const dataAir = getSheetDataAsJSON(SPREADSHEET_ID_AIR, sessionId, ARCHIVE_SHEET_NAME);
    const combinedData = [];
    const maxLength = Math.max(dataSuryaAngin.length, dataAir.length);

    for (let i = 0; i < maxLength; i++) {
      const suryaAnginPoint = dataSuryaAngin[i] || {};
      const airPoint = dataAir[i] || {};
      const combinedRow = {
        Waktu: suryaAnginPoint.Waktu || airPoint.Waktu,
        LokasiSuryaAngin: suryaAnginPoint.Lokasi,
        IradiasiWm2: suryaAnginPoint.IradiasiWm2,
        SuhuC: suryaAnginPoint.SuhuC,
        Kelembapan: suryaAnginPoint.Kelembapan,
        Kecepatananginms: suryaAnginPoint.Kecepatananginms,
        Arahangin: suryaAnginPoint.Arahangin,
        LokasiAir: airPoint.Lokasi,
        KecepatanAirms: airPoint.KecepatanAirms,
        KedalamanAircm: airPoint.KedalamanAircm
      };
      combinedData.push(combinedRow);
    }
    
    return createJsonResponse(combinedData);
  } catch (error) {
    return createJsonResponse({ status: 'error', message: 'Gagal mengambil detail sesi: ' + error.message });
  }
}

function getLastSessionData() {
  try {
    const ssSuryaAngin = SpreadsheetApp.openById(SPREADSHEET_ID_SURYA_ANGIN);
    const sessionSheet = ssSuryaAngin.getSheetByName(SESSION_SHEET_NAME);
    const lastRowIndex = sessionSheet.getLastRow();

    if (lastRowIndex < 2) {
      return createJsonResponse({ sessionInfo: {}, timeSeriesData: [], dataCount: 0, isFull: false });
    }

    const lastSessionRow = sessionSheet.getRange(lastRowIndex, 1, 1, 6).getValues()[0];
    const lastSessionId = lastSessionRow[0];
    const sessionInfo = {
      Sesi_ID: lastSessionRow[0],
      Nama_Proyek: lastSessionRow[1],
      Nama_User: lastSessionRow[2],
      Lokasi_Teks: lastSessionRow[3],
      ProjectType: lastSessionRow[4],
      LebarSungaiSegment: lastSessionRow[5]
    };

    const projectType = sessionInfo.ProjectType;
    let dataSuryaAngin = [], dataAir = [];
    let dataCountSuryaAngin = 0, dataCountAir = 0;

    if (projectType.includes('surya') || projectType.includes('angin') || projectType === 'semua') {
        dataSuryaAngin = getSheetDataAsJSON(SPREADSHEET_ID_SURYA_ANGIN, lastSessionId);
        dataCountSuryaAngin = dataSuryaAngin.length;
    }
    if (projectType.includes('air') || projectType === 'semua') {
        dataAir = getSheetDataAsJSON(SPREADSHEET_ID_AIR, lastSessionId);
        dataCountAir = dataAir.length;
    }

    const combinedData = [];
    const maxLength = Math.max(dataSuryaAngin.length, dataAir.length);

    for (let i = 0; i < maxLength; i++) {
      const suryaAnginPoint = dataSuryaAngin[i] || {};
      const airPoint = dataAir[i] || {};
      const combinedRow = {
        Waktu: suryaAnginPoint.Waktu || airPoint.Waktu, Lokasi: suryaAnginPoint.Lokasi || airPoint.Lokasi,
        IradiasiWm2: suryaAnginPoint.IradiasiWm2, SuhuC: suryaAnginPoint.SuhuC,
        Kelembapan: suryaAnginPoint.Kelembapan, Kecepatananginms: suryaAnginPoint.Kecepatananginms,
        Arahangin: suryaAnginPoint.Arahangin, KecepatanAirms: airPoint.KecepatanAirms,
        KedalamanAircm: airPoint.KedalamanAircm
      };
      combinedData.push(combinedRow);
    }
    
    const totalDataCount = Math.max(dataCountSuryaAngin, dataCountAir);

    return createJsonResponse({
      sessionInfo: sessionInfo,
      timeSeriesData: combinedData,
      dataCount: totalDataCount, // <-- DATA BARU
      isFull: totalDataCount >= DATA_LIMIT // <-- STATUS BARU
    });

  } catch (error) {
    Logger.log('Error in getLastSessionData: ' + error.message + " Stack: " + error.stack);
    return createJsonResponse({ status: 'error', message: 'Gagal mengambil data gabungan: ' + error.message });
  }
}

function saveDummyData() {
  try {
    const activeSessionId = getActiveSessionId();
    if (!activeSessionId) {
      return createJsonResponse({ status: 'error', message: 'Tidak bisa membuat data dummy, tidak ada sesi aktif.' });
    }
    const ssSuryaAngin = SpreadsheetApp.openById(SPREADSHEET_ID_SURYA_ANGIN);
    const ssAir = SpreadsheetApp.openById(SPREADSHEET_ID_AIR);
    const sheetSuryaAngin = ssSuryaAngin.getSheetByName(LOG_SHEET_NAME);
    const sheetAir = ssAir.getSheetByName(LOG_SHEET_NAME);
    const timestamp = new Date();
    const tanggal = Utilities.formatDate(timestamp, ssSuryaAngin.getSpreadsheetTimeZone(), "yyyy-MM-dd");
    const waktu = Utilities.formatDate(timestamp, ssSuryaAngin.getSpreadsheetTimeZone(), "HH:mm:ss");
    const lat = (-5.3 + Math.random() * -0.1).toFixed(4);
    const lon = (105.2 + Math.random() * 0.1).toFixed(4);
    const lokasi = `${lat},${lon}`;
    const nomorUrut = Math.floor(Date.now() / 1000);
    const arahAnginTeks = ["Utara", "Timur Laut", "Timur", "Tenggara", "Selatan", "Barat Daya", "Barat", "Barat Laut"][Math.floor(Math.random() * 8)];
    
    const dataRowSuryaAngin = [
      activeSessionId, nomorUrut, tanggal, waktu, lokasi,
      (Math.random() * 1000).toFixed(2), (25 + Math.random() * 10).toFixed(2),
      (60 + Math.random() * 30).toFixed(2), (Math.random() * 5).toFixed(2), arahAnginTeks
    ];
    sheetSuryaAngin.appendRow(dataRowSuryaAngin);

    const dataRowAir = [
      activeSessionId, nomorUrut, tanggal, waktu, lokasi,
      (Math.random() * 2).toFixed(2), (50 + Math.random() * 100).toFixed(2)
    ];
    sheetAir.appendRow(dataRowAir);

    return createJsonResponse({ status: 'success', message: 'Data dummy berhasil dibuat untuk sesi ' + activeSessionId });
  } catch (error) {
    return createJsonResponse({ status: 'error', message: 'Gagal membuat data dummy: ' + error.message });
  }
}

function saveDataFromEspSuryaAngin(params) {
  try {
    const activeSessionId = getActiveSessionId();
    if (!activeSessionId) {
      return ContentService.createTextOutput("Error: Tidak ada sesi pengukuran yang aktif.").setMimeType(ContentService.MimeType.TEXT);
    }
    
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID_SURYA_ANGIN);
    const sheet = ss.getSheetByName(LOG_SHEET_NAME);

    // --- PENGECEKAN BATAS DATA ---
    const dataCount = sheet.getLastRow() - 1;
    if (dataCount >= DATA_LIMIT) {
      return ContentService.createTextOutput("Limit reached").setMimeType(ContentService.MimeType.TEXT);
    }
    // --- AKHIR PENGECEKAN ---

    const timestamp = new Date();
    const tanggal = Utilities.formatDate(timestamp, ss.getSpreadsheetTimeZone(), "yyyy-MM-dd");
    const waktu = Utilities.formatDate(timestamp, ss.getSpreadsheetTimeZone(), "HH:mm:ss");
    const lokasi = `${params.lat},${params.lon}`;
    let arahAnginTeks = "Tidak Dikenal";
    switch (params.arahAnginKode) {
      case '1': arahAnginTeks = "Utara"; break; case '2': arahAnginTeks = "Timur Laut"; break;
      case '3': arahAnginTeks = "Timur"; break; case '4': arahAnginTeks = "Tenggara"; break;
      case '5': arahAnginTeks = "Selatan"; break; case '6': arahAnginTeks = "Barat Daya"; break;
      case '7': arahAnginTeks = "Barat"; break; case '8': arahAnginTeks = "Barat Laut"; break;
    }
    const dataRow = [
      activeSessionId, params.nomorUrutData, tanggal, waktu, lokasi, params.iradiasiMatahari,
      params.suhuLingkungan, params.kelembapanLingkungan, params.kecepatanAngin, arahAnginTeks
    ];
    sheet.appendRow(dataRow);
    return ContentService.createTextOutput("OK").setMimeType(ContentService.MimeType.TEXT);
  } catch (error) {
    return ContentService.createTextOutput("Error: " + error.message).setMimeType(ContentService.MimeType.TEXT);
  }
}

function getActiveSessionId(getLastEvenIfNotActive = false) {
  const ssSuryaAngin = SpreadsheetApp.openById(SPREADSHEET_ID_SURYA_ANGIN);
  const sessionSheet = ssSuryaAngin.getSheetByName(SESSION_SHEET_NAME);
  const lastRow = sessionSheet.getLastRow();
  if (lastRow < 2) return null;
  
  const lastSessionStatus = sessionSheet.getRange(lastRow, 7).getValue();
  const lastSessionId = sessionSheet.getRange(lastRow, 1).getValue();
  
  if (getLastEvenIfNotActive) {
    return lastSessionId;
  }
  return lastSessionStatus === 'Aktif' ? lastSessionId : null;
}

function clearSheetLogData(spreadsheetId) {
  const ss = SpreadsheetApp.openById(spreadsheetId);
  const sheet = ss.getSheetByName(LOG_SHEET_NAME);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).clearContent();
  }
}

function archiveSheetData(spreadsheetId, sessionId) {
  const ss = SpreadsheetApp.openById(spreadsheetId);
  const logSheet = ss.getSheetByName(LOG_SHEET_NAME);
  let archiveSheet = ss.getSheetByName(ARCHIVE_SHEET_NAME);

  if (!archiveSheet) {
    archiveSheet = ss.insertSheet(ARCHIVE_SHEET_NAME);
    const headers = logSheet.getRange(1, 1, 1, logSheet.getLastColumn()).getValues();
    archiveSheet.getRange(1, 1, 1, headers[0].length).setValues(headers);
  }
  
  const lastRowLog = logSheet.getLastRow();
  if (lastRowLog <= 1) return;

  const dataToArchive = logSheet.getRange(2, 1, lastRowLog - 1, logSheet.getLastColumn()).getValues();
  const filteredData = dataToArchive.filter(row => row[0] === sessionId && row.some(cell => cell !== ""));

  if (filteredData.length === 0) return;
  
  archiveSheet.getRange(archiveSheet.getLastRow() + 1, 1, filteredData.length, filteredData[0].length).setValues(filteredData);
}

function getSheetDataAsJSON(spreadsheetId, sessionId, sheetName = LOG_SHEET_NAME) {
  const ss = SpreadsheetApp.openById(spreadsheetId);
  const sheet = ss.getSheetByName(sheetName);

  if (!sheet) return [];

  const allData = sheet.getDataRange().getValues();
  const headers = allData.shift() || [];
  const dateIndex = headers.indexOf("Tanggal");
  const timeIndex = headers.indexOf("Waktu");
  const sessionData = allData.filter(row => row[0] === sessionId);
  
  return sessionData.map(row => {
    let obj = {};

    if (row[dateIndex]) {
      const dateValue = new Date(row[dateIndex]);
      const timeString = row[timeIndex];
      
      if (typeof timeString === 'string' && timeString.includes(':')) {
        const timeParts = timeString.split(':');
        dateValue.setHours(parseInt(timeParts[0], 10));
        dateValue.setMinutes(parseInt(timeParts[1], 10));
        dateValue.setSeconds(parseInt(timeParts[2], 10));
      } else if (timeString instanceof Date) {
        dateValue.setHours(timeString.getHours());
        dateValue.setMinutes(timeString.getMinutes());
        dateValue.setSeconds(timeString.getSeconds());
      }

      headers.forEach((header, i) => {
        const key = header.replace(/[^a-zA-Z0-9]/g, '');
        
        if (header === 'Waktu') {
          obj[key] = dateValue.toISOString();
        } else {
          obj[key] = row[i];
        }
      });
    }
    return obj;
  }).filter(obj => Object.keys(obj).length > 0);
}

function downloadCsv(sessionId) {
  if (!sessionId) {
    return ContentService.createTextOutput("Error: Sesi ID tidak diberikan.").setMimeType(ContentService.MimeType.TEXT);
  }

  try {
    // 1. Ambil data gabungan dari kedua spreadsheet (logika disamakan dengan getSessionDetails)
    const dataSuryaAngin = getSheetDataAsJSON(SPREADSHEET_ID_SURYA_ANGIN, sessionId, ARCHIVE_SHEET_NAME);
    const dataAir = getSheetDataAsJSON(SPREADSHEET_ID_AIR, sessionId, ARCHIVE_SHEET_NAME);
    const combinedData = [];
    const maxLength = Math.max(dataSuryaAngin.length, dataAir.length);

    // --- PERBAIKAN LOGIKA PENGGABUNGAN DATA ---
    for (let i = 0; i < maxLength; i++) {
      const suryaAnginPoint = dataSuryaAngin[i] || {};
      const airPoint = dataAir[i] || {};
      
      const combinedRow = {
        // Gunakan waktu dari sumber mana pun yang tersedia
        Waktu: suryaAnginPoint.Waktu || airPoint.Waktu,
        
        // Data dari Spreadsheet Surya & Angin
        LokasiSuryaAngin: suryaAnginPoint.Lokasi, // Buat properti unik
        IradiasiWm2: suryaAnginPoint.IradiasiWm2,
        SuhuC: suryaAnginPoint.SuhuC,
        Kelembapan: suryaAnginPoint.Kelembapan,
        Kecepatananginms: suryaAnginPoint.Kecepatananginms,
        Arahangin: suryaAnginPoint.Arahangin,
        
        // Data dari Spreadsheet Air
        LokasiAir: airPoint.Lokasi, // Buat properti unik
        KecepatanAirms: airPoint.KecepatanAirms,
        KedalamanAircm: airPoint.KedalamanAircm
      };
      combinedData.push(combinedRow);
    }
    // --- AKHIR PERBAIKAN ---

    if (combinedData.length === 0) {
      return ContentService.createTextOutput("Error: Tidak ada data untuk sesi ini.").setMimeType(ContentService.MimeType.TEXT);
    }
    
    // 2. Tentukan header CSV
    const allHeaders = ['Waktu', 'Iradiasi (W/m²)', 'Suhu (°C)', 'Kelembapan (%)', 'Kecep. Angin (m/s)', 'Arah Angin', 'Kecep. Air (m/s)', 'Kedal. Air (cm)', 'Lokasi Surya/Angin', 'Lokasi Air'];
    
    // 3. Ubah data JSON menjadi string CSV
    let csvString = allHeaders.join(',') + '\n';
    combinedData.forEach(row => {
      // Format waktu agar lebih mudah dibaca di Excel/Sheets
      const formattedTime = row.Waktu ? new Date(row.Waktu).toLocaleString('id-ID', { timeZone: "Asia/Jakarta" }) : '--';
      
      const csvRow = [
        `"${formattedTime}"`,
        row.IradiasiWm2 || '',
        row.SuhuC || '',
        row.Kelembapan || '',
        row.Kecepatananginms || '',
        row.Arahangin || '',
        row.KecepatanAirms || '',
        row.KedalamanAircm || '',
        `"${row.LokasiSuryaAngin || ''}"`, // Menggunakan properti yang sudah diperbaiki
        `"${row.LokasiAir || ''}"`      // Menggunakan properti yang sudah diperbaiki
      ];
      csvString += csvRow.join(',') + '\n';
    });

    // 4. Buat file CSV untuk diunduh
    const fileName = `Export_${sessionId.replace(/\s/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
    const output = ContentService.createTextOutput(csvString);
    output.setMimeType(ContentService.MimeType.CSV);
    output.downloadAsFile(fileName); // Metode yang lebih modern untuk unduhan
    return output;

  } catch (error) {
    Logger.log("Gagal membuat CSV: " + error.message + " Stack: " + error.stack);
    return ContentService.createTextOutput("Error: Gagal membuat file CSV. " + error.message).setMimeType(ContentService.MimeType.TEXT);
  }
}

function resetLog() {
  try {
    const activeSessionId = getActiveSessionId();
    if (!activeSessionId) {
      return createJsonResponse({ status: 'error', message: 'Tidak ada sesi aktif untuk direset.' });
    }
    clearSheetLogData(SPREADSHEET_ID_SURYA_ANGIN);
    clearSheetLogData(SPREADSHEET_ID_AIR);
    return createJsonResponse({ status: 'success', message: `Log data untuk sesi ${activeSessionId} telah direset.` });
  } catch (error) {
    return createJsonResponse({ status: 'error', message: 'Gagal mereset log data: ' + error.message });
  }
}


function createJsonResponse(dataObject) {
  return ContentService.createTextOutput(JSON.stringify(dataObject)).setMimeType(ContentService.MimeType.JSON);
}
