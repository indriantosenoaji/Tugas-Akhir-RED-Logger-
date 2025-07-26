import requests
import random
import time
import datetime

# ==============================================================================
# PERHATIAN: Ganti dengan URL Web App Anda yang sudah di-deploy
# URL untuk skrip utama (Surya & Angin)
URL_SURYA_ANGIN = "https://script.google.com/macros/s/AKfycbybL0ewK2EkJrO9_pZv9t_PlxkZ0ZIB0WPwc3xt9t082C80WxRqgsYWRThtLc_vv5w/exec" 
# URL untuk skrip khusus data Air
URL_AIR = "https://script.google.com/macros/s/AKfycbyXKsnf1r97J_nW9z_p4uUKkZbkzoi5_jowoZFSNgQu0nTPvfdZExmfzVYuvxSqRjQh/exec" 
# ==============================================================================

def generate_dummy_data(index):
    """Menghasilkan satu set data dummy yang bervariasi."""
    lat = -5.3750 + (random.random() * 0.05)
    lon = 105.2700 + (random.random() * 0.05)
    arah_angin_map = {
        '1': "Utara", '2': "Timur Laut", '3': "Timur", '4': "Tenggara",
        '5': "Selatan", '6': "Barat Daya", '7': "Barat", '8': "Barat Laut"
    }
    arah_angin_kode = random.choice(list(arah_angin_map.keys()))

    data = {
        # Data Umum
        "nomorUrutData": int(time.time()) + index,
        "lat": f"{lat:.4f}",
        "lon": f"{lon:.4f}",
        
        # Data Surya & Angin
        "iradiasiMatahari": f"{random.uniform(200.0, 1050.0):.2f}",
        "suhuLingkungan": f"{random.uniform(26.0, 35.0):.2f}",
        "kelembapanLingkungan": f"{random.uniform(55.0, 90.0):.2f}",
        "kecepatanAngin": f"{random.uniform(0.5, 6.0):.2f}",
        "arahAnginKode": arah_angin_kode,
        
        # Data Air
        "KecepatanAir": f"{random.uniform(0.1, 2.5):.2f}",
        "kedalamanAir": f"{random.uniform(30.0, 150.0):.2f}"
    }
    return data

def send_data_to_spreadsheet(jumlah_data=50):
    """Mengirim data dummy ke kedua spreadsheet sebanyak jumlah yang ditentukan."""
    
    if "MASUKKAN_URL" in URL_SURYA_ANGIN or "MASUKKAN_URL" in URL_AIR:
        print("❌ KESALAHAN: Harap ganti placeholder URL_SURYA_ANGIN dan URL_AIR di dalam skrip.")
        return

    print(f"🚀 Memulai pengiriman {jumlah_data} data dummy dengan interval 10 detik...")

    for i in range(jumlah_data):
        print(f"\n--- Mengirim set data ke-{i + 1}/{jumlah_data} ---")
        dummy_data = generate_dummy_data(i)

        # 1. Kirim data ke Spreadsheet Surya & Angin
        try:
            params_surya_angin = {
                "lat": dummy_data["lat"], "lon": dummy_data["lon"],
                "nomorUrutData": dummy_data["nomorUrutData"],
                "iradiasiMatahari": dummy_data["iradiasiMatahari"],
                "suhuLingkungan": dummy_data["suhuLingkungan"],
                "kelembapanLingkungan": dummy_data["kelembapanLingkungan"],
                "kecepatanAngin": dummy_data["kecepatanAngin"],
                "arahAnginKode": dummy_data["arahAnginKode"]
            }
            response_sa = requests.get(URL_SURYA_ANGIN, params=params_surya_angin, timeout=15)
            response_sa.raise_for_status()
            print(f"✅ [Surya/Angin] Berhasil: {response_sa.text}")
        except requests.exceptions.RequestException as e:
            print(f"❌ [Surya/Angin] Terjadi error koneksi: {e}")

        # 2. Kirim data ke Spreadsheet Air
        # try:
        #     params_air = {
        #         "lat": dummy_data["lat"], "lon": dummy_data["lon"],
        #         "nomorUrutData": dummy_data["nomorUrutData"],
        #         "KecepatanAir": dummy_data["KecepatanAir"],
        #         "kedalamanAir": dummy_data["kedalamanAir"]
        #     }
        #     response_air = requests.get(URL_AIR, params=params_air, timeout=15)
        #     response_air.raise_for_status()
        #     print(f"✅ [Air] Berhasil: {response_air.text}")
        # except requests.exceptions.RequestException as e:
        #     print(f"❌ [Air] Terjadi error koneksi: {e}")
            
        # --- PERUBAHAN DI SINI ---
        # Jeda 1 detik sebelum mengirim set data berikutnya
        if i < jumlah_data - 1:
            print(f"⏳ Menunggu 1 detik...")
            time.sleep(1)

    print("\n🎉 Selesai! Semua data dummy telah dikirim.")

if __name__ == "__main__":
    send_data_to_spreadsheet(50)