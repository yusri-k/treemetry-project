# Treemetry — Product Requirements Document (Lean PRD)

**Version:** 1.0 (MVP)  
**Repository:** `treemetry-project`  
**Owner:** Yusri Khoirurrizqi  
**Status:** Tahap 0 — Perencanaan & Penguncian Data

---

## 1. Visi & Tujuan Proyek

**Treemetry** adalah platform WebGIS *cloud-native* modular untuk pemantauan kehutanan, tutupan lahan, dan stok karbon tropis.

* **Tujuan Jangka Pendek (v1 MVP):** Merilis aplikasi WebGIS interaktif yang *live*, cepat, dan kredibel secara metodologi MRV untuk analisis tabulasi silang (*cross-tabulation*) tutupan lahan dan stok karbon atas permukaan pada 1 provinsi awal.
* **Visi Jangka Panjang (Pasca-MVP):** Berkembang menjadi platform multi-portal yang mencakup modul Kebakaran/Hotspot (NASA FIRMS + grid H3), Deforestasi & Perubahan Lahan, Integrasi Model Karbon GEDI LiDAR Mandiri, Risiko Gambut/Kekeringan, Mangrove/Blue Carbon, dan EUDR Compliance Checker.
* **Target Audiens:** Rekruter dan *hiring manager* teknis untuk peran GIS Developer, WebGIS Specialist, Geospatial Data Engineer, dan Climate/Sustainability (MRV).

---

## 2. Ruang Lingkup (Scope)

### In-Scope (v1.0 MVP)
* **Wilayah Studi:** Provinsi Kalimantan Tengah (agregasi tingkat Provinsi dan Kabupaten/Kota; tingkat Kecamatan `[TBD — dikonfirmasi di Tahap 1]`).
* **Layer Peta:**
  1. Tutupan / Penggunaan Lahan (**MapBiomas Indonesia**).
  2. Densitas Stok Karbon Atas Permukaan / AGBC (**ESA CCI Biomass**).
  3. Batas Administrasi (vektor interaktif).
* **Analitik Inti:** Tabulasi silang *pre-computed* antara kelas tutupan lahan MapBiomas dan stok karbon (AGBC & CO2e) per unit administrasi.
* **Antarmuka 1 Layar Penuh (3 Komponen):**
  1. **Panel Kiri (Kontrol Layer & Legenda):** *Layer switcher*, *opacity slider* per layer raster, dan legenda interaktif untuk *highlight* kelas tutupan lahan tertentu.
  2. **Peta & Query Wilayah (Tengah/Atas):** Klik poligon wilayah untuk memuat statistik instan, pencarian/filter kriteria, serta peringkat (*leaderboard*) wilayah berdasarkan total stok karbon, densitas karbon, atau luas hutan.
  3. **Panel Kanan (Dashboard Statistik):** Kartu KPI (Luas Total `ha`, Total Stok Karbon `tC`, Ekuivalen CO2 `tCO2e`, Densitas Karbon Rata-rata `tC/ha`), grafik komposisi kelas lahan, grafik batang horizontal distribusi stok karbon per kelas lahan, dan tombol ekspor ringkasan ke **CSV**.
* **Transparansi Metodologi:** Modal atau catatan ringkas di UI yang menjelaskan sumber data, tahun *epoch*, rumus konversi karbon, dan batasan AGBC.

### Out-of-Scope (Ditunda ke v1.1 / v2)
* *Swipe* perbandingan peta antar 2 tahun berbeda (v1.1).
* Gambar poligon AOI bebas di browser dengan komputasi raster *on-the-fly* (`geoblaze` / PostGIS) (v1.1).
* Ekspansi seluruh Kalimantan atau seluruh Indonesia (v1.2).
* Layer stok karbon hasil pemodelan mandiri GEDI L4A + Sentinel-2 + SAR (v2).
* Portal Kebakaran (NASA FIRMS + H3), Risiko Gambut, dan EUDR Compliance Checker (v2+).

---

## 3. Data, Standar Satuan & Metodologi Awal

* **Penyelarasan Waktu (*Temporal Alignment*):** Menggunakan tahun *overlap* terbaru yang tersedia pada MapBiomas Indonesia dan ESA CCI Biomass `[TBD — dikonfirmasi di Tahap 1]`.
* **Penyelarasan Spasial:** Perhitungan tabulasi silang dilakukan pada grid yang diselaraskan (~100 m mengikuti resolusi asli ESA CCI Biomass) dengan perhitungan luas berbasis `pixelArea()`.
* **Rumus Konversi Karbon (IPCC, 2006):**
  * `AGBC (tC/ha) = AGB (t/ha) * 0.47`
  * `CO2e (tCO2e/ha) = AGBC (tC/ha) * (44 / 12)`
* **Batasan Metodologi MRV (Wajib Tampil di UI):** Nilai karbon yang disajikan merepresentasikan **Aboveground Biomass Carbon (AGBC)** dari biomassa vegetasi atas permukaan, dan **tidak** mencakup stok karbon bawah permukaan maupun karbon organik tanah gambut (*peat soil organic carbon*).

---

## 4. Perilaku UI & Edge Cases

* **Kondisi Default (*Initial State*):** Saat aplikasi pertama dibuka dan belum ada kabupaten yang diklik, dashboard kanan menampilkan agregasi total seluruh Provinsi Kalimantan Tengah.
* **Klik Wilayah & Reset:** Mengklik poligon kabupaten mengunci *highlight* batas wilayah tersebut dan memperbarui seluruh KPI serta grafik secara instan; tersedia tombol "Reset ke Provinsi" untuk kembali ke tampilan awal.
* **Ekspor CSV:** File CSV yang diunduh memuat rincian per kelas tutupan lahan (nama kelas, luas `ha`, persentase luas, total `tC`, total `tCO2e`, rata-rata `tC/ha`) sesuai wilayah yang sedang aktif dipilih beserta metadata sumber dan tahun data.
* **Responsivitas & Performa:** Raster dilayani sebagai Cloud-Optimized GeoTIFF (COG) dan statistik wilayah dari file JSON ringan agar tetap lancar tanpa backend server berbayar.

---

## 5. Arsitektur & Tech Stack

* **Pengolahan Data & Statistik Zonal:** Google Earth Engine (GEE) + Python (Google Colab).
* **Format & Penyimpanan Aset:** COG (`.tif`), GeoJSON / PMTiles (batas administrasi), dan JSON (*pre-computed cross-tabulation*), disimpan di Cloudflare R2 atau GitHub Releases.
* **Frontend WebGIS:** Vite + React + TypeScript + MapLibre GL JS + Tailwind CSS + Recharts / Apache ECharts.
* **Workflow & Deployment:** GitHub sebagai *single source of truth*, Antigravity Remote Agent untuk pengembangan frontend, GitHub Actions untuk CI *build/type-check*, dan hosting di Vercel atau Cloudflare Pages.

---

## 6. Definition of Done (DoD) — v1.0 MVP

Versi 1 dinyatakan selesai jika seluruh kriteria berikut terpenuhi:
- [ ] Pipeline GEE & Colab terdokumentasi di folder `pipelines/` dan dapat direproduksi.
- [ ] Seluruh angka KPI dan tabulasi silang di UI cocok dengan output validasi pipeline (selisih pembulatan dapat ditoleransi).
- [ ] Layer MapBiomas, ESA CCI AGBC, dan batas administrasi tampil mulus dengan *opacity slider* dan legenda interaktif.
- [ ] Interaksi klik wilayah, peringkat (*leaderboard*), dan ekspor CSV berjalan tanpa error di konsol browser.
- [ ] Catatan metodologi dan batasan AGBC tampil jelas di UI dan `docs/methodology.md`.
- [ ] *Build* dan *type-check* frontend lolos otomatis di GitHub Actions.
- [ ] Aplikasi *live* di URL publik (Vercel / Cloudflare Pages) dan tercantum di `README.md` beserta tangkapan layar.
