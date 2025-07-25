const SPREADSHEET_ID_AIR = '1unmpiQsy5mhcMIwP25iWp4iDT-5CtDN1A8SGBuzy5Ks';
const SPREADSHEET_ID_SURYA_ANGIN = '15L4Od-FhS6yJxZVc9C1TYDyO-7A_wOcgSYDp6fB_OV8'; 
const LOG_SHEET_NAME = 'LogData';
const SESSION_SHEET_NAME = 'Project_Sessions';
const DATA_LIMIT = 40;

function doGet(e) {
  try {
    const activeSessionId = getActiveSessionIdFromMaster();
    if (!activeSessionId) {
      return ContentService.createTextOutput("Error: Tidak ada sesi pengukuran yang aktif.").setMimeType(ContentService.MimeType.TEXT);
    }

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID_AIR);
    const sheet = ss.getSheetByName(LOG_SHEET_NAME);

    // --- PENGECEKAN BATAS DATA ---
    const dataCount = sheet.getLastRow() - 1;
    if (dataCount >= DATA_LIMIT) {
      return ContentService.createTextOutput("Limit reached").setMimeType(ContentService.MimeType.TEXT);
    }
    // --- AKHIR PENGECEKAN ---

    const params = e.parameter;
    const timestamp = new Date();
    const tanggal = Utilities.formatDate(timestamp, ss.getSpreadsheetTimeZone(), "yyyy-MM-dd");
    const waktu = Utilities.formatDate(timestamp, ss.getSpreadsheetTimeZone(), "HH:mm:ss");
    const lokasi = `${params.lat},${params.lon}`;
    
    const dataRow = [
      activeSessionId,
      params.nomorUrutData, tanggal, waktu, lokasi, params.KecepatanAir, params.kedalamanAir
    ];

    sheet.appendRow(dataRow);

    return ContentService.createTextOutput("OK").setMimeType(ContentService.MimeType.TEXT);
  } catch (error) {
    return ContentService.createTextOutput("Error: " + error.message).setMimeType(ContentService.MimeType.TEXT);
  }
}

function getActiveSessionIdFromMaster() {
  try {
    const ssSuryaAngin = SpreadsheetApp.openById(SPREADSHEET_ID_SURYA_ANGIN);
    const sessionSheet = ssSuryaAngin.getSheetByName(SESSION_SHEET_NAME);
    const lastRow = sessionSheet.getLastRow();
    
    if (lastRow < 2) return null;
    
    const lastSessionStatus = sessionSheet.getRange(lastRow, 7).getValue(); // Kolom 5 = Status
    
    if (lastSessionStatus === 'Aktif') {
      return sessionSheet.getRange(lastRow, 1).getValue(); // Kolom 1 = Sesi_ID
    }
    
    return null;
  } catch (e) {
    Logger.log("Gagal membaca sesi aktif dari master: " + e.message);
    return null;
  }
}
