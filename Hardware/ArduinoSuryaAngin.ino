// KODE PROGRAM GABUNGAN ARDUINO MASTER DENGAN MODE PENGUKURAN
// VERSI: 25/07/2025
// Fitur baru:
// - Menambahkan saklar pada pin D11 untuk memilih mode pengukuran.
//   - POSISI ON (terhubung ke GND): Mode Terbatas (40 pengukuran, perlu reset untuk lanjut).
//   - POSISI OFF (tidak terhubung): Mode Tanpa Batas (pengukuran berjalan terus menerus).
//
// Cara kerja program ini:
// 1. Saat alat dinyalakan, baca status saklar mode (pin D11).
// 2. Tekan tombol START untuk mulai.
// 3. Alat akan mencari sinyal GPS (timeout 5 menit).
// 4. Setelah GPS siap, alat akan memulai siklus pengukuran.
// 5. Jika dalam Mode Terbatas, pengukuran akan berhenti setelah 40 interval dan menunggu tombol RESET.
// 6. Jika dalam Mode Tanpa Batas, pengukuran akan berjalan terus menerus setiap 1.5 menit.
// 7. Data dikirim ke MCU slave melalui I2C setiap selesai pengukuran.


#include <SoftwareSerial.h>
#include <TinyGPSPlus.h>
#include <DHT.h>
#include <Adafruit_INA219.h>
#include <Wire.h>
#define ALAMAT_I2C_PENERIMA 8
#include <stdint.h>

// Struct untuk mengirim data melalui I2C
struct __attribute__((packed)) DataSensor {
  int16_t nomorPengukuran;
  float latitude;
  float longitude;
  float suhuUdara;
  float kelembapanUdara;
  float iradiasiMatahari;
  float kecepatanAngin;
  uint8_t kodeArahAngin;
};
DataSensor dataKirim;

// ---[ PENGATURAN PIN DAN KONSTANTA ]---

// Anemometer
#define pinAnemometer 2
const float nilaiPiAnemometer = 3.14159265;
const int durasiUkurAnemometerMs = 8000;
const int jari2AnemometerMm = 150;
const int jumlahCelahAnemometer = 18;

// Arah Angin
SoftwareSerial serialArahAngin(8, 9);
const int baudRateArahAngin = 9600;

// GPS
static const int pinRxGPS = 4;
static const int pinTxGPS = 5;
static const uint32_t baudRateGPS = 9600;

// Sensor DHT
#define pinSensorDHT 6
#define tipeSensorDHT DHT11
DHT dht(pinSensorDHT, tipeSensorDHT);

// Iradiasi Matahari
Adafruit_INA219 ina219;
const float ISC_PANEL_SPESIFIKASI = 0.130;

// Tombol dan LED
#define PUSH_BUTTON_START_PIN 7
#define PUSH_BUTTON_RESET_PIN 10
#define GPS_LED_PIN A2
#define MODE_SWITCH_PIN 11 // BARU: Pin untuk saklar pemilih mode

// ---[ VARIABEL GLOBAL ]---

// Status Sistem
bool isMeasurementStarted = false;
bool gpsInitialized = false;
bool isLimitedMode = true; // BARU: Variabel untuk menyimpan status mode. Default: Terbatas

// Pengukuran
unsigned int nomorPengukuran = 0;
const unsigned long waktuJedaAntarUkurMs = 80000; // 90000ms = 1.5 menit. Disesuaikan untuk delay pengukuran.
const int PENGUKURAN_PER_SIKLUS = 40;
unsigned int maxPengukuranSaatIni = PENGUKURAN_PER_SIKLUS;

// Anemometer
volatile unsigned int jumlahPulsaAnemometer = 0;
unsigned int rpmAnemometer = 0;
float nilaiKecepatanAngin = 0;

// Arah Angin
String dataMentahArahAngin;
String kodeStringArahAngin;
String teksArahAngin = "Menginisialisasi...";

// GPS
TinyGPSPlus objekGPS;
SoftwareSerial serialGPS(pinRxGPS, pinTxGPS);
bool apakahDataGPSSah = false;

// Iradiasi
bool isINA219Connected = false;
float arusTerbaca_mA = 0.0;
float arusTerbaca_A = 0.0;
float iradiasiMatahariValue = 0.0;

// DHT
float suhuUdaraValue = 0.0;
float kelembapanUdaraValue = 0.0;
bool apakahDataDHTSah = false;

// Debounce Tombol
long lastButtonPressTime = 0;
long lastResetButtonPressTime = 0;
const long buttonDebounceDelay = 50;


void setup() {
  Serial.begin(9600);
  Wire.begin();
  dht.begin();
  serialArahAngin.begin(baudRateArahAngin);

  pinMode(pinAnemometer, INPUT_PULLUP);
  pinMode(PUSH_BUTTON_START_PIN, INPUT_PULLUP);
  pinMode(PUSH_BUTTON_RESET_PIN, INPUT_PULLUP);
  pinMode(GPS_LED_PIN, OUTPUT);
  pinMode(MODE_SWITCH_PIN, INPUT_PULLUP); // BARU: Set pin saklar mode sebagai input pull-up

  digitalWrite(GPS_LED_PIN, LOW);

  while (!Serial) {
    ; // Tunggu koneksi serial
  }

  Serial.println(F("===== SISTEM Pendeteksi Karakteristik Angin dan Surya REDLogger ====="));

  // BARU: Logika untuk menentukan mode berdasarkan saklar
  // Jika pin 11 terhubung ke GND, mode terbatas aktif. Jika tidak, mode tanpa batas.
  if (digitalRead(MODE_SWITCH_PIN) == LOW) {
    isLimitedMode = true;
    Serial.println(F("MODE AKTIF: Pengukuran Terbatas (40 interval per siklus)"));
  } else {
    isLimitedMode = false;
    Serial.println(F("MODE AKTIF: Pengukuran Tanpa Batas"));
  }
  
  if (!ina219.begin()) {
    Serial.println("PERINGATAN: Sensor INA219 tidak ditemukan. Pengukuran iradiasi akan dilewati.");
    isINA219Connected = false;
  } else {
    Serial.println("Sensor INA219 berhasil terhubung.");
    isINA219Connected = true;
  }

  Serial.println(F("Inisialisasi selesai."));
  Serial.println(F("Tekan tombol START (pin D7) untuk memulai akuisisi GPS dan pengukuran sensor."));
  Serial.println(F("----------------------------------------------------------------"));
}


//FUNGSI SENSOR ANEMOMETER
void catatPulsaAnemometer() {
  jumlahPulsaAnemometer++;
}

void ukurRotasiAnemometer() {
  nilaiKecepatanAngin = 0;
  jumlahPulsaAnemometer = 0;
  attachInterrupt(digitalPinToInterrupt(pinAnemometer), catatPulsaAnemometer, RISING);
  unsigned long waktuMulaiUkur = millis();
  while (millis() - waktuMulaiUkur < durasiUkurAnemometerMs) { /* Tunggu */ }
  detachInterrupt(digitalPinToInterrupt(pinAnemometer));
}

void hitungRPMAnmg() {
  if (durasiUkurAnemometerMs > 0) {
    rpmAnemometer = (jumlahPulsaAnemometer / jumlahCelahAnemometer) * 60 / (durasiUkurAnemometerMs / 1000.0);
  } else {
    rpmAnemometer = 0;
  }
}

void hitungKecepatanAnginRpm() {
  float kecepatanMmPerDetikLokal = (2.0 * nilaiPiAnemometer * jari2AnemometerMm * rpmAnemometer) / 60;
  nilaiKecepatanAngin = kecepatanMmPerDetikLokal / 1000.0;
  if (nilaiKecepatanAngin > 0) {
    nilaiKecepatanAngin = (0.8935 * nilaiKecepatanAngin) + 0.3875;
  } else {
    nilaiKecepatanAngin = 0;
  }
  dataKirim.kecepatanAngin = nilaiKecepatanAngin;
}

//FUNGSI SENSOR ARAH ANGIN
void prosesArahAngin() {
  dataKirim.kodeArahAngin = 0; // Default jika tidak ada data / error
  if (serialArahAngin.available()) {
    dataMentahArahAngin = serialArahAngin.readString();
    int indeksBintang = dataMentahArahAngin.indexOf("*");
    int indeksPagar = dataMentahArahAngin.indexOf("#");
    if (indeksBintang != -1 && indeksPagar != -1 && indeksPagar > indeksBintang) {
      kodeStringArahAngin = dataMentahArahAngin.substring(indeksBintang + 1, indeksPagar);
      byte kodeNumerik = kodeStringArahAngin.toInt();
      if (kodeNumerik >= 1 && kodeNumerik <= 8) {
        dataKirim.kodeArahAngin = kodeNumerik;
        switch(kodeNumerik) {
          case 1: teksArahAngin = "Utara"; break;
          case 2: teksArahAngin = "Timur Laut"; break;
          case 3: teksArahAngin = "Timur"; break;
          case 4: teksArahAngin = "Tenggara"; break;
          case 5: teksArahAngin = "Selatan"; break;
          case 6: teksArahAngin = "Barat Daya"; break;
          case 7: teksArahAngin = "Barat"; break;
          case 8: teksArahAngin = "Barat Laut"; break;
        }
      } else {
        dataKirim.kodeArahAngin = 0; // Kode invalid
        teksArahAngin = "Kode Invalid";
      }
    }
  }
}


// FUNGSI SENSOR IRADIASI MATAHARI
void bacaDanHitungSensorIradiasi() {
  if (isINA219Connected) {
    arusTerbaca_mA = ina219.getCurrent_mA();
    if (arusTerbaca_mA < 0) {
      arusTerbaca_mA = 0.0;
      iradiasiMatahariValue = 0.0;
    } else {
      arusTerbaca_A = arusTerbaca_mA / 1000.0;
      iradiasiMatahariValue = (arusTerbaca_A / ISC_PANEL_SPESIFIKASI) * 1000.0;
      iradiasiMatahariValue = (0.9946 * iradiasiMatahariValue) + 15.449;
    }
  } else {
    arusTerbaca_mA = 0.0;
    arusTerbaca_A = 0.0;
    iradiasiMatahariValue = 0.0;
  }
  dataKirim.iradiasiMatahari = iradiasiMatahariValue;
}

//FUNGSI SENSOR SUHU & KELEMBAPAN (DHT11)
void bacaSensorDHT() {
  kelembapanUdaraValue = dht.readHumidity();
  suhuUdaraValue = dht.readTemperature();

  if (isnan(kelembapanUdaraValue) || isnan(suhuUdaraValue)) {
    Serial.println(F("Gagal membaca data dari sensor DHT!"));
    apakahDataDHTSah = false;
    dataKirim.suhuUdara = 0.0; // Atau nilai error lain
    dataKirim.kelembapanUdara = 0.0;
  } else {
    apakahDataDHTSah = true;
    suhuUdaraValue = (0.5952 * suhuUdaraValue) + 13.764;
    kelembapanUdaraValue = (0.3429 * kelembapanUdaraValue) + 35.997 + 8.782151376;
    dataKirim.suhuUdara = suhuUdaraValue;
    dataKirim.kelembapanUdara = kelembapanUdaraValue;
  }
}


void inisialisasiGPS() {
  if (!gpsInitialized) {
    serialGPS.begin(baudRateGPS);
    Serial.println(F("Mencari sinyal GPS. Proses ini bisa memakan waktu hingga 5 menit..."));
    Serial.println(F("----------------------------------------------------------------"));

    unsigned long waktuMulaiAkuisisiGPS = millis();
    bool fixGPSBerhasilDiperoleh = false;
    const unsigned long batasWaktuAkuisisiGPSMs = 60000; // 1 menit timeout

    while (!fixGPSBerhasilDiperoleh && (millis() - waktuMulaiAkuisisiGPS < batasWaktuAkuisisiGPSMs)) {
      while (serialGPS.available() > 0) {
        if (objekGPS.encode(serialGPS.read())) {
          if (objekGPS.location.isUpdated() && objekGPS.location.isValid() &&
              objekGPS.location.lat() != 0.0 && objekGPS.location.lng() != 0.0) {

            dataKirim.latitude = objekGPS.location.lat();
            dataKirim.longitude = objekGPS.location.lng();
            apakahDataGPSSah = true;
            fixGPSBerhasilDiperoleh = true;

            Serial.println();
            Serial.println(F("================================================================"));
            Serial.println(F("LOKASI GPS BERHASIL DITETAPKAN!"));
            Serial.print(F("  Latitude : ")); Serial.println(dataKirim.latitude, 6);
            Serial.print(F("  Longitude: ")); Serial.println(dataKirim.longitude, 6);
            Serial.println(F("================================================================"));
            digitalWrite(GPS_LED_PIN, HIGH);
          }
        }
      }
      if (!fixGPSBerhasilDiperoleh) {
        Serial.print(F("."));
        delay(1000);
      }
    }

    if (!fixGPSBerhasilDiperoleh) {
      Serial.println(F("\nTIMEOUT GPS! Gagal mendapatkan lokasi."));
      apakahDataGPSSah = false;
      dataKirim.latitude = 0.0;
      dataKirim.longitude = 0.0;
      digitalWrite(GPS_LED_PIN, LOW);
    }

    Serial.println(F("Menonaktifkan port serial GPS untuk menghemat memori..."));
    serialGPS.end();
    serialArahAngin.begin(baudRateArahAngin); // Aktifkan kembali serial untuk arah angin jika perlu

    Serial.println(F("\nMemulai siklus pengukuran sensor..."));
    Serial.println(F("----------------------------------------------------------------"));
    gpsInitialized = true; // Tandai inisialisasi GPS selesai
  }
}

void kirimDataI2C() {
  Wire.beginTransmission(ALAMAT_I2C_PENERIMA);
  Wire.write((byte*)&dataKirim, sizeof(dataKirim));
  byte statusKirim = Wire.endTransmission();

  Serial.print(F("MASTER: Mengirim data... Status Pengiriman I2C: "));
  if (statusKirim == 0) {
    Serial.println(F("Sukses"));
  } else {
    Serial.print(F("Gagal, kode error: "));
    Serial.println(statusKirim);
  }
}

void tampilkanHasilSerial() {
    Serial.println();
    Serial.print(F("---[ PENGUKURAN KE-"));
    Serial.print(nomorPengukuran);
    Serial.println(F(" ]---"));
    
    Serial.print(F("Kecepatan Angin: ")); Serial.print(nilaiKecepatanAngin, 2); Serial.println(F(" m/s"));
    Serial.print(F("Arah Angin     : ")); Serial.println(teksArahAngin);
    Serial.print(F("Iradiasi Surya : ")); Serial.print(iradiasiMatahariValue, 2); Serial.println(" W/m^2");
    Serial.print(F("Suhu Udara     : ")); Serial.print(suhuUdaraValue); Serial.println(F(" *C"));
    Serial.print(F("Kelembapan     : ")); Serial.print(kelembapanUdaraValue); Serial.println(F(" %"));
    Serial.print(F("Lat/Lon        : ")); Serial.print(dataKirim.latitude, 6); Serial.print(F(" / ")); Serial.println(dataKirim.longitude, 6);
    Serial.println(F("----------------------------------------------------------------"));
}


// ====[ FUNGSI LOOP UTAMA ]====
void loop() {
  // Cek tombol start
  if (!isMeasurementStarted && digitalRead(PUSH_BUTTON_START_PIN) == LOW && (millis() - lastButtonPressTime) > buttonDebounceDelay) {
    isMeasurementStarted = true;
    Serial.println(F("\n================================================================"));
    Serial.println(F("Tombol START ditekan! Memulai proses..."));
    Serial.println(F("================================================================"));
    lastButtonPressTime = millis();
  }

  if (isMeasurementStarted) {
    // Jalankan inisialisasi GPS sekali saja
    if (!gpsInitialized) {
      inisialisasiGPS();
    }

    // BARU: Logika untuk mode terbatas. Blok ini hanya akan berjalan jika isLimitedMode == true.
    if (isLimitedMode) {
      if (nomorPengukuran >= maxPengukuranSaatIni) {
        Serial.println(F("\n================================================================"));
        Serial.print(F("Batas pengukuran (")); Serial.print(maxPengukuranSaatIni); Serial.println(F(") telah tercapai."));
        Serial.println(F("Tekan tombol RESET (pin D10) untuk melanjutkan 40 pengukuran lagi."));
        Serial.println(F("================================================================"));

        // Masuk ke mode tunggu sampai tombol reset ditekan
        while (true) {
          if (digitalRead(PUSH_BUTTON_RESET_PIN) == LOW && (millis() - lastResetButtonPressTime) > buttonDebounceDelay) {
            maxPengukuranSaatIni += PENGUKURAN_PER_SIKLUS;
            Serial.println(F("\n*** Tombol RESET ditekan! ***"));
            Serial.print(F("Batas pengukuran baru: ")); Serial.println(maxPengukuranSaatIni);
            Serial.println(F("Melanjutkan pengukuran..."));
            Serial.println(F("----------------------------------------------------------------"));
            lastResetButtonPressTime = millis();
            break; // Keluar dari loop tunggu
          }
          delay(100); // Delay agar tidak membebani CPU
        }
      }
    }

    nomorPengukuran++;
    dataKirim.nomorPengukuran = nomorPengukuran;

    ukurRotasiAnemometer();
    hitungRPMAnmg();
    hitungKecepatanAnginRpm();
    prosesArahAngin();
    bacaDanHitungSensorIradiasi();
    bacaSensorDHT();


    if (!apakahDataGPSSah) {
      dataKirim.latitude = 0.0;
      dataKirim.longitude = 0.0;
    }

    tampilkanHasilSerial();

    kirimDataI2C();

    delay(waktuJedaAntarUkurMs);
    
  } else {

    delay(100);
  }
}
