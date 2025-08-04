// KODE PROGRAM GABUNGAN ARDUINO MASTER UNTUK SENSOR AIR
// VERSI: 25/07/2025
// Fitur baru:
// - Menambahkan saklar pada pin A0 untuk memilih mode pengukuran.
//   - POSISI ON (terhubung ke GND): Mode Terbatas (40 pengukuran, perlu reset untuk lanjut).
//   - POSISI OFF (tidak terhubung): Mode Tanpa Batas (pengukuran berjalan terus menerus).

#include <SoftwareSerial.h>
#include <TinyGPS++.h>
#include <Wire.h>
#define ALAMAT_I2C_PENERIMA 8
#include <stdint.h>

// Struct untuk mengirim data melalui I2C
struct __attribute__((packed)) DataSensor {
  int16_t nomorPengukuran;
  float latitude;
  float longitude;
  float KecepatanAir;
  float kedalamanAir;
};
DataSensor dataKirim;

// ---[ PENGATURAN PIN DAN KONSTANTA ]---

// Flowmeter (Kecepatan Air)
#define pinFlowmeter 2
const int durasiUkurMs = 8000;
const int jumlahCelahEncoder = 18;

// GPS
static const int pinRxGPS = 4;
static const int pinTxGPS = 5;
static const uint32_t baudRateGPS = 9600;

// Sensor Kedalaman (Ultrasonik)
#define PIN_TRIG 6
#define PIN_ECHO 7
#define PANJANG_PIPA_CM 120.0

// Tombol, LED, dan Saklar Mode
#define PUSH_BUTTON_START_PIN 11
#define PUSH_BUTTON_RESET_PIN 10
#define PIN_LED_GPS 9
#define MODE_SWITCH_PIN A0 // BARU: Pin untuk saklar pemilih mode

// ---[ VARIABEL GLOBAL ]---

// Status Sistem
bool isMeasurementStarted = false;
bool gpsInitialized = false;
bool isLimitedMode = true; // BARU: Variabel untuk menyimpan status mode. Default: Terbatas

// Pengukuran
unsigned int nomorPengukuran = 0;
const unsigned long waktuJedaAntarUkurMs = 80000;
const int PENGUKURAN_PER_SIKLUS = 40;
unsigned int maxPengukuranSaatIni = PENGUKURAN_PER_SIKLUS;

// Flowmeter
volatile unsigned int jumlahPulsa = 0;
unsigned int rpm = 0;
float nilaiKecepatanAir = 0;

// GPS
TinyGPSPlus objekGPS;
SoftwareSerial serialGPS(pinRxGPS, pinTxGPS);
bool apakahDataGPSSah = false;

// Debounce Tombol
long lastButtonPressTime = 0;
long lastResetButtonPressTime = 0;
const long buttonDebounceDelay = 50;


void setup() {
  Serial.begin(9600);
  Wire.begin();

  pinMode(pinFlowmeter, INPUT_PULLUP);
  pinMode(PUSH_BUTTON_START_PIN, INPUT_PULLUP);
  pinMode(PUSH_BUTTON_RESET_PIN, INPUT_PULLUP);
  pinMode(PIN_LED_GPS, OUTPUT);
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  pinMode(MODE_SWITCH_PIN, INPUT_PULLUP); // BARU: Set pin saklar mode sebagai input pull-up

  digitalWrite(PIN_LED_GPS, LOW);

  Serial.println(F("===== SISTEM Pendeteksi Karakteristik Air REDLogger ====="));

  // BARU: Logika untuk menentukan mode berdasarkan saklar
  if (digitalRead(MODE_SWITCH_PIN) == LOW) {
    isLimitedMode = true;
    Serial.println(F("MODE AKTIF: Pengukuran Terbatas (40 interval per siklus)"));
  } else {
    isLimitedMode = false;
    Serial.println(F("MODE AKTIF: Pengukuran Tanpa Batas"));
  }

  Serial.println(F("Inisialisasi selesai."));
  Serial.println(F("Tekan tombol START (pin D11) untuk memulai akuisisi GPS dan pengukuran sensor."));
  Serial.println(F("----------------------------------------------------------------"));
}


void catatPulsaFlowmeter() {
  jumlahPulsa++;
}

void ukurRotasiFlowmeter() {
  jumlahPulsa = 0;
  attachInterrupt(digitalPinToInterrupt(pinFlowmeter), catatPulsaFlowmeter, RISING);
  unsigned long waktuMulaiUkur = millis();
  while (millis() - waktuMulaiUkur < durasiUkurMs) { /* Tunggu */ }
  detachInterrupt(digitalPinToInterrupt(pinFlowmeter));
}

void hitungRPM() {
  if (durasiUkurMs > 0) {
    rpm = (jumlahPulsa / jumlahCelahEncoder) * 60 / (durasiUkurMs / 1000.0);
  } else {
    rpm = 0;
  }
}

void hitungKecepatanAirRpm() {
  float a = 0.0057;
  float b = 0.6618;
  float kecepatanAirLokal = 0;
  if (rpm <= 0) {
    kecepatanAirLokal = 0;
  } else {
    kecepatanAirLokal = a * rpm + b;
  }
  dataKirim.KecepatanAir = kecepatanAirLokal;
}

float ukurKedalamanAir() {
  long durasiPantulan;
  float jarakCm;

  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);

  durasiPantulan = pulseIn(PIN_ECHO, HIGH, 30000);

  if (durasiPantulan > 0) {
    jarakCm = durasiPantulan * 0.034 / 2.0;
    if (jarakCm > 0 && jarakCm <= PANJANG_PIPA_CM) {
      float kedalamanAirCm = PANJANG_PIPA_CM - jarakCm;
      kedalamanAirCm = kedalamanAirCm * 0.9187 + 7.1929;
      return kedalamanAirCm;
    }
  }
  return 0.0;
}

void inisialisasiGPS() {
  if (!gpsInitialized) {
    serialGPS.begin(baudRateGPS);
    Serial.println(F("Mencari sinyal GPS. Proses ini bisa memakan waktu hingga 5 menit..."));
    Serial.println(F("----------------------------------------------------------------"));

    unsigned long waktuMulaiAkuisisiGPS = millis();
    bool fixGPSBerhasilDiperoleh = false;
    const unsigned long batasWaktuAkuisisiGPSMs = 60000;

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
                digitalWrite(PIN_LED_GPS, HIGH);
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
      digitalWrite(PIN_LED_GPS, LOW);
    }
    
    serialGPS.end();
    Serial.println(F("\nMemulai siklus pengukuran sensor..."));
    Serial.println(F("----------------------------------------------------------------"));
    gpsInitialized = true;
  }
}


void loop() {
  if (!isMeasurementStarted && digitalRead(PUSH_BUTTON_START_PIN) == LOW && (millis() - lastButtonPressTime) > buttonDebounceDelay) {
    isMeasurementStarted = true;
    Serial.println(F("\n================================================================"));
    Serial.println(F("Tombol START ditekan! Memulai proses..."));
    Serial.println(F("================================================================"));
    lastButtonPressTime = millis();
  }

  if (isMeasurementStarted) {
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

        while (true) {
          if (digitalRead(PUSH_BUTTON_RESET_PIN) == LOW && (millis() - lastResetButtonPressTime) > buttonDebounceDelay) {
            maxPengukuranSaatIni += PENGUKURAN_PER_SIKLUS;
            Serial.println(F("\n*** Tombol RESET ditekan! ***"));
            Serial.print(F("Batas pengukuran baru: ")); Serial.println(maxPengukuranSaatIni);
            Serial.println(F("Melanjutkan pengukuran..."));
            Serial.println(F("----------------------------------------------------------------"));
            lastResetButtonPressTime = millis();
            break; 
          }
          delay(100); 
        }
      }
    }
    
    nomorPengukuran++;
    dataKirim.nomorPengukuran = nomorPengukuran;

    Serial.println();
    Serial.print(F("Pengukuran Gabungan ke-"));
    Serial.print(nomorPengukuran);
    Serial.println(F(":"));
    
    ukurRotasiFlowmeter();
    hitungRPM();
    hitungKecepatanAirRpm();
    dataKirim.kedalamanAir = ukurKedalamanAir();

    if (!apakahDataGPSSah) {
        dataKirim.latitude = 0.0;
        dataKirim.longitude = 0.0;
    }
    
    Wire.beginTransmission(ALAMAT_I2C_PENERIMA);
    Wire.write((byte*)&dataKirim, sizeof(dataKirim));
    byte statusKirim = Wire.endTransmission();

    Serial.print(F("MASTER: Mengirim data... Status: "));
    if (statusKirim == 0) {
      Serial.println(F("Sukses"));
    } else {
      Serial.print(F("Gagal, kode error: "));
      Serial.println(statusKirim);
    }

    Serial.println(F("--- Hasil Pengukuran ---"));
    Serial.print(F("  RPM Flowmeter: ")); Serial.println(rpm);
    Serial.print(F("  Kecepatan Air: ")); Serial.print(dataKirim.KecepatanAir, 2); Serial.println(F(" m/s"));
    Serial.print(F("  Kedalaman Air: ")); Serial.print(dataKirim.kedalamanAir, 2); Serial.println(F(" cm"));
    Serial.print(F("  Lat/Lon      : ")); Serial.print(dataKirim.latitude, 6); Serial.print(F(" / ")); Serial.println(dataKirim.longitude, 6);
    Serial.println(F("----------------------------------------------------------------"));

    delay(waktuJedaAntarUkurMs);

  } else {
    delay(100);
  }
}

