const SPREADSHEET_ID_AIR = '1unmpiQsy5mhcMIwP25iWp4iDT-5CtDN1A8SGBuzy5Ks';
const SPREADSHEET_ID_SURYA_ANGIN = '15L4Od-FhS6yJxZVc9C1TYDyO-7A_wOcgSYDp6fB_OV8'; 
const LOG_SHEET_NAME = 'LogData';
const SESSION_SHEET_NAME = 'Project_Sessions';

function doGet(e) {
  try {
    const ssSuryaAngin = SpreadsheetApp.openById(SPREADSHEET_ID_SURYA_ANGIN);
    const sessionSheet = ssSuryaAngin.getSheetByName(SESSION_SHEET_NAME);
    const lastRow = sessionSheet.getLastRow();

    if (lastRow < 2 || sessionSheet.getRange(lastRow, 8).getValue() !== 'Aktif') {
      return ContentService.createTextOutput("Error: Tidak ada sesi pengukuran yang aktif.").setMimeType(ContentService.MimeType.TEXT);
    }
    
    const activeSessionId = sessionSheet.getRange(lastRow, 1).getValue();
    const titikKoordinat = sessionSheet.getRange(lastRow, 5).getValue();
    const params = e.parameter;
    const lokasi = titikKoordinat || `${params.lat},${params.lon}`;

    const ssAir = SpreadsheetApp.openById(SPREADSHEET_ID_AIR);
    const sheetAir = ssAir.getSheetByName(LOG_SHEET_NAME);
    
    const timestamp = new Date();
    const tanggal = Utilities.formatDate(timestamp, ssAir.getSpreadsheetTimeZone(), "yyyy-MM-dd");
    const waktu = Utilities.formatDate(timestamp, ssAir.getSpreadsheetTimeZone(), "HH:mm:ss");
    
    const dataRow = [
      activeSessionId,
      params.nomorUrutData, tanggal, waktu, lokasi, params.KecepatanAir, params.kedalamanAir
    ];

    sheetAir.appendRow(dataRow);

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
    
    const lastSessionStatus = sessionSheet.getRange(lastRow, 8).getValue();
    
    if (lastSessionStatus === 'Aktif') {
      return sessionSheet.getRange(lastRow, 1).getValue();
    }
    
    return null;
  } catch (e) {
    Logger.log("Gagal membaca sesi aktif dari master: " + e.message);
    return null;
  }
}
