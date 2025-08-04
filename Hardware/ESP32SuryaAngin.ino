#include <WiFi.h>          
#include <HTTPClient.h>    
#include <WiFiClientSecure.h> 
#include <WiFiManager.h>   
#include <Wire.h> 
#define ALAMAT_I2C_SENDIRI 8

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
DataSensor dataTerima; 

volatile bool adaDataBaruI2C = false;

const char* appsScriptUrl = "https://script.google.com/macros/s/AKfycbybL0ewK2EkJrO9_pZv9t_PlxkZ0ZIB0WPwc3xt9t082C80WxRqgsYWRThtLc_vv5w/exec"; 

#define PUSH_BUTTON_PIN 13 

long lastDebounceTime = 0; 
long debounceDelay = 50;   
int buttonState;           
int lastButtonState = HIGH; 

#define WIFI_LED_PIN 12 
bool wifiLedStatus = false;

void terimaEventI2C(int jumlahByte);   
void kirimDataKeAppsScript(const DataSensor& data); 
void kirimPerintahArsip();             

void setup() {
  Serial.begin(115200); 

  pinMode(PUSH_BUTTON_PIN, INPUT_PULLUP); 
  pinMode(WIFI_LED_PIN, OUTPUT); 
  digitalWrite(WIFI_LED_PIN, LOW); 

  Wire.begin(ALAMAT_I2C_SENDIRI);
  Wire.onReceive(terimaEventI2C); 

  Serial.println("--- ESP32 Slave (Penerima I2C & Pengirim Wi-Fi) ---");
  Serial.println("Memulai koneksi Wi-Fi dengan WiFiManager...");

  WiFiManager wm;
  bool res = wm.autoConnect("REDLogger Angin & Surya", "password"); 

  if (!res) {
    Serial.println("Gagal terhubung ke Wi-Fi.");
    Serial.println("Mungkin tidak ada kredensial tersimpan atau gagal membuat AP.");
    Serial.println("Restart ESP untuk mencoba lagi atau cari AP 'REDLogger Angin & Surya'.");
    digitalWrite(WIFI_LED_PIN, LOW); 
  } else {
    Serial.println("Terhubung ke Wi-Fi!");
    Serial.print("Alamat IP: ");
    Serial.println(WiFi.localIP());
    digitalWrite(WIFI_LED_PIN, HIGH); 
  }
  Serial.println("-------------------------------------");
  Serial.println("ESP32 SLAVE: Siap menerima data dari Master dan mengirim ke Spreadsheet.");
  Serial.println("Siap menerima perintah arsip dari tombol.");
  Serial.println("-------------------------------------");
}

void loop() {
      if (WiFi.status() == WL_CONNECTED) {
    if (!wifiLedStatus) { 
      digitalWrite(WIFI_LED_PIN, HIGH);
      wifiLedStatus = true;
      Serial.println("Wi-Fi terhubung kembali, LED Wi-Fi menyala.");
    }
  } else {
    if (wifiLedStatus) { 
      digitalWrite(WIFI_LED_PIN, LOW);
      wifiLedStatus = false;
      Serial.println("Wi-Fi terputus, LED Wi-Fi mati.");
    }
    delay(100); 
  }
  if (adaDataBaruI2C) {
    adaDataBaruI2C = false; 

    Serial.println("\nESP32 SLAVE: Data I2C baru diterima.");
    Serial.print("    Nomor Pengukuran: "); Serial.println(dataTerima.nomorPengukuran);
    Serial.print("    Latitude          : "); Serial.println(dataTerima.latitude, 6);
    Serial.print("    Longitude         : "); Serial.println(dataTerima.longitude, 6);
    Serial.print("    Suhu Udara        : "); Serial.print(dataTerima.suhuUdara); Serial.println(" *C");
    Serial.print("    Kelembapan Udara  : "); Serial.print(dataTerima.kelembapanUdara); Serial.println(" %");
    Serial.print("    Iradiasi Matahari : "); Serial.print(dataTerima.iradiasiMatahari); Serial.println(" W/m2");
    Serial.print("    Kecepatan Angin   : "); Serial.print(dataTerima.kecepatanAngin, 2); Serial.println(" m/s");
    Serial.print("    Kode Arah Angin   : "); Serial.println(dataTerima.kodeArahAngin);

    if (WiFi.status() == WL_CONNECTED) { 
      kirimDataKeAppsScript(dataTerima); 
    } else {
      Serial.println("ESP32 SLAVE: Wi-Fi terputus. Mencoba menghubungkan kembali...");
      digitalWrite(WIFI_LED_PIN, LOW); 
    }
  }

  int reading = digitalRead(PUSH_BUTTON_PIN);

  if (reading != lastButtonState) {
    lastDebounceTime = millis(); 
  }

  if ((millis() - lastDebounceTime) > debounceDelay) {
    if (reading != buttonState) {
      buttonState = reading;

      if (buttonState == LOW) {
        Serial.println("\nESP32 SLAVE: Tombol ditekan! Mengirim perintah arsip...");
        if (WiFi.status() == WL_CONNECTED) {
          kirimPerintahArsip(); 
        } else {
          Serial.println("ESP32 SLAVE: Wi-Fi terputus. Tidak dapat mengirim perintah arsip.");
          digitalWrite(WIFI_LED_PIN, LOW); 
        }
      }
    }
  }
  lastButtonState = reading; 
}

void terimaEventI2C(int jumlahByte) {
  if (jumlahByte == sizeof(dataTerima)) { 
    Wire.readBytes((byte*)&dataTerima, jumlahByte); 
    adaDataBaruI2C = true; 
  } else {
    Serial.print("ESP32 SLAVE: Error I2C! Jumlah byte tidak sesuai. Diterima: ");
    Serial.print(jumlahByte);
    Serial.print(", Diharapkan: ");
    Serial.println(sizeof(dataTerima));
    while (Wire.available()) {
      Wire.read(); 
    }
  }
}

void kirimDataKeAppsScript(const DataSensor& data) {
  WiFiClientSecure client; 
  client.setInsecure();    
  HTTPClient http; 
  String url = String(appsScriptUrl); 
  url += "?nomorUrutData="; url += String(data.nomorPengukuran);
  url += "&lat="; url += String(data.latitude, 6);
  url += "&lon="; url += String(data.longitude, 6);
  url += "&iradiasiMatahari="; url += String(data.iradiasiMatahari, 2);
  url += "&suhuLingkungan="; url += String(data.suhuUdara, 2);
  url += "&kelembapanLingkungan="; url += String(data.kelembapanUdara, 2);
  url += "&kecepatanAngin="; url += String(data.kecepatanAngin, 2);
  url += "&arahAnginKode="; url += String(data.kodeArahAngin);
  Serial.println("ESP32 SLAVE: Mengirim URL GET ke Apps Script:");
  Serial.println(url);
  Serial.print("Panjang URL: "); Serial.println(url.length());

  if (http.begin(client, url.c_str())) { 
    Serial.println("Memulai permintaan GET...");
    unsigned long waktuMulai = millis();
    int httpResponseCode = http.GET(); 
    unsigned long durasi = millis() - waktuMulai;

    if (httpResponseCode > 0) { 
      String response = http.getString(); 
      Serial.print("Kode Respon HTTP: "); Serial.println(httpResponseCode);
      Serial.print("Waktu Respon (Delay): "); Serial.print(durasi); Serial.println(" ms");
      Serial.print("Respon Server: "); Serial.println(response);
    } else { 
      Serial.print("Error saat mengirim GET. Kode: "); Serial.println(httpResponseCode);
    }
    http.end(); 
  } else {
    Serial.println("Gagal memulai koneksi HTTP.");
  }
}

void kirimPerintahArsip() {
  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  String url = String(appsScriptUrl); 

  Serial.println("ESP32 SLAVE: Mengirim permintaan POST untuk arsip ke Apps Script:");
  Serial.println(url);

  if (http.begin(client, url.c_str())) {
    Serial.println("Memulai permintaan POST...");
    
    http.addHeader("Content-Type", "application/x-www-form-urlencoded");
    String postBody = "action=archive_from_device";
    int httpResponseCode = http.POST(postBody);

    if (httpResponseCode > 0) {
      String response = http.getString();
      Serial.print("Kode Respon HTTP: "); Serial.println(httpResponseCode);
      Serial.print("Respon Server: "); Serial.println(response);
    } else {
      Serial.print("Error saat mengirim POST. Kode: "); Serial.println(httpResponseCode);
    }
    http.end();
  } else {
    Serial.println("Gagal memulai koneksi HTTP untuk arsip.");
  }
}