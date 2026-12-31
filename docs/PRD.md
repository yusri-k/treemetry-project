# Treemetry — Product Requirements Document (Lean PRD)

**Version:** 1.0 (MVP)  
**Repository:** `treemetry-project`  
**Owner:** Yusri Khoirurrizqi  
**Status:** Frontend MVP Live di Vercel dengan Mock Data Tervalidasi — Menuju Fase 1 Pipeline Data Asli

---

## 1. Visi & Tujuan Proyek

**Treemetry** adalah platform WebGIS *cloud-native* modular untuk pemantauan kehutanan, tutupan lahan, dan stok karbon tropis.

* **Tujuan Jangka Pendek (v1 MVP):** Merilis aplikasi WebGIS interaktif yang *live*, cepat, dan kredibel secara metodologi MRV untuk analisis tabulasi silang (*cross-tabulation*) tutupan lahan dan stok karbon atas permukaan pada 1 provinsi awal.
* **Visi Jangka Panjang (Pasca-MVP):** Berkembang menjadi platform multi-portal yang mencakup modul Kebakaran/Hotspot (NASA FIRMS + grid H3), Deforestasi & Perubahan Lahan, Integrasi Model Karbon GEDI LiDAR Mandiri, Risiko Gambut/Kekeringan, Mangrove/Blue Carbon, dan EUDR Compliance Checker.
* **Target Audiens:** Rekruter dan *hiring manager* teknis untuk peran GIS Developer, WebGIS Specialist, Geospatial Data Engineer, dan Climate/Sustainability (MRV).

---

## 2. Ruang Lingkup (Scope)

### In-Scope (v1.0 MVP)
* **Wilayah Studi:** Provinsi Kalimantan Tengah — terkunci pada agregasi tingkat **Provinsi + 14 Kabupaten/Kota** untuk data asli Fase 1 (saat fase *UI-first* menggunakan 7 kabupaten/kota *mock* representatif; tingkat Kecamatan ditunda ke v1.1).
* **Layer Peta:**
  1. Tutupan / Penggunaan Lahan (**MapBiomas Indonesia Collection 4**, 2022).
  2. Densitas Stok Karbon Atas Permukaan / AGBC (**ESA CCI Biomass v6.0**, 2022).
  3. Batas Administrasi (vektor interaktif + label sentroid).
* **Analitik Inti:** Tabulasi silang *pre-computed* antara kelas tutupan lahan MapBiomas dan stok karbon (AGBC & CO₂e) per unit administrasi mengikuti kontrak terkunci [`pipelines/schemas/stats_schema.md`](../pipelines/schemas/stats_schema.md).
* **Antarmuka 1 Layar Penuh (3 Komponen & Responsif Mobile/Tablet):**
  1. **Panel Kiri (`Layer` & `Peringkat`):** *Layer switcher* dengan *opacity slider* (`0–100%`) per layer, *color ramp* AGBC, legenda interaktif untuk *highlight* proporsi kelas tutupan lahan di peta dan grafik, serta pencarian & peringkat (*leaderboard*) wilayah berdasarkan total stok karbon, densitas karbon, atau luas hutan dengan kamera `fitBounds`. Pada layar `< 1024px`, tampil sebagai *slide-over drawer*.
  2. **Peta Interaktif (Tengah):** MapLibre GL JS v6 di atas basemap bebas API key **OpenFreeMap Positron**, *hover readout*, *highlight* poligon aktif (termasuk *dual-highlight* Wilayah A & B pada mode perbandingan), serta *URL permalink* (`region`, `class`, `layers`) dengan tombol **Salin Tautan**.
  3. **Panel Kanan (3 Tab: `Ringkasan`, `Bandingkan`, `Simulasi`):**
     * **Ringkasan:** 4 kartu KPI (Luas Wilayah `ha`, Stok Karbon `tC`, Ekuivalen CO₂ `tCO₂e`, Densitas `tC/ha`), grafik Donut komposisi kelas lahan, grafik batang horizontal distribusi stok karbon per kelas, dan ekspor ringkasan ke **CSV (UTF-8 BOM)**.
     * **Bandingkan:** Perbandingan *side-by-side* 2 kabupaten/kota (matriks KPI & selisih `%`, grafik batang berkelompok `% Luas`/`Karbon`, fokus peta ke kedua wilayah, dan ekspor CSV perbandingan).
     * **Simulasi:** Kalkulator *What-If* perubahan tutupan lahan berbasis model *first-order steady-state AGBC stock-difference* (`0–50%` konversi, deteksi potensi emisi vs. serapan/restorasi, dan grafik Baseline vs. Simulasi).
     * Pada layar `< 1024px`, panel kanan beradaptasi menjadi *expandable bottom sheet*.
* **Transparansi Metodologi:** Modal **Metodologi & Sumber Data** dan catatan kaki AGBC di UI, didampingi dokumentasi teknis di [`docs/methodology.md`](methodology.md) dan [`docs/architecture.md`](architecture.md).

### Out-of-Scope (Ditunda ke v1.1 / v2)
* Agregasi tingkat Kecamatan (v1.1).
* *Swipe* perbandingan peta antar 2 tahun berbeda (v1.1).
* Gambar poligon AOI bebas di browser dengan komputasi raster *on-the-fly* (`geoblaze` / PostGIS) (v1.1).
* Ekspansi seluruh Kalimantan atau seluruh Indonesia melalui `REGION_REGISTRY` (v1.2).
* Layer stok karbon hasil pemodelan mandiri GEDI L4A + Sentinel-2 + SAR (v2).
* Portal Kebakaran (NASA FIRMS + H3), Risiko Gambut, dan EUDR Compliance Checker (v2+).

---

## 3. Data, Standar Satuan & Metodologi

Detail lengkap lihat [`docs/methodology.md`](methodology.md).

* **Penyelarasan Waktu (*Temporal Alignment*):** Terkunci pada **tahun *epoch* 2022** (*overlap* terbaru antara MapBiomas Indonesia Collection 4 dan ESA CCI Biomass v6.0).
* **Penyelarasan Spasial:** Perhitungan tabulasi silang dilakukan pada grid yang diselaraskan (~100 m mengikuti resolusi asli ESA CCI Biomass) dengan perhitungan luas geodesik berbasis `ee.Image.pixelArea()`.
* **Rumus Konversi Karbon (IPCC, 2006):**
  * `AGBC (tC/ha) = AGB (t/ha) * 0.47`
  * `CO2e (tCO2e/ha) = AGBC (tC/ha) * (44 / 12)`
* **Batasan Metodologi MRV (Wajib Tampil di UI):** Nilai karbon yang disajikan merepresentasikan **Aboveground Biomass Carbon (AGBC)** dari biomassa vegetasi atas permukaan, dan **tidak** mencakup stok karbon bawah permukaan maupun karbon organik tanah gambut (*peat soil organic carbon*).

---

## 4. Perilaku UI & Edge Cases

* **Kondisi Default (*Initial State*):** Saat aplikasi pertama dibuka tanpa parameter URL `region`, dashboard kanan menampilkan agregasi total seluruh Provinsi Kalimantan Tengah. Jika parameter URL `region`/`class`/`layers` valid tersedia, tampilan langsung terhidrasi dan kamera memfokuskan poligon wilayah terkait.
* **Klik Wilayah & Reset:** Mengklik poligon kabupaten mengunci *highlight* batas wilayah tersebut dan memperbarui seluruh KPI, grafik, serta cakupan simulator secara instan; tersedia tombol reset untuk kembali ke agregasi provinsi.
* **Ekspor CSV:** File CSV (UTF-8 BOM) memuat blok metadata berawalan `#` (sumber data, tahun *epoch*, faktor konversi, dan batasan AGBC), rincian per kelas tutupan lahan, serta baris `TOTAL` yang cocok dengan KPI.
* **Responsivitas & Performa:** Statistik wilayah dimuat dari file JSON ringan dan raster produksi akan dilayani sebagai Cloud-Optimized GeoTIFF (COG) agar tetap cepat tanpa backend server berbayar.

---

## 5. Arsitektur & Tech Stack

Detail lengkap lihat [`docs/architecture.md`](architecture.md).

* **Pengolahan Data & Statistik Zonal (Fase 1):** Google Earth Engine (GEE) + Python (Google Colab).
* **Format & Penyimpanan Aset:** COG (`.tif`), GeoJSON teroptimasi (`< 500 KB`), dan JSON (*pre-computed cross-tabulation*), disimpan di Cloudflare R2 (atau GitHub Releases + Worker proxy) dan `web/public/data/`.
* **Frontend WebGIS:** Vite 8 + React 19 + TypeScript 7 + MapLibre GL JS v6 + Tailwind CSS v4 + Recharts v3 + `lucide-react`.
* **Pengujian & CI/CD:** GitHub sebagai *single source of truth*, Antigravity Remote Agent untuk pengembangan, GitHub Actions ([`.github/workflows/web-ci.yml`](../.github/workflows/web-ci.yml)) untuk *type-check* (`tsc -b --noEmit`), *lint* (`oxlint`), 22 *unit & data contract tests* (`vitest`), dan *build*, serta hosting di Vercel.

---

## 6. Definition of Done (DoD) — v1.0 MVP

Versi 1 dinyatakan selesai jika seluruh kriteria berikut terpenuhi:
- [ ] Pipeline GEE & Colab untuk data asli Kalimantan Tengah (14 Kabupaten/Kota, *epoch* 2022) terimplementasi di folder `pipelines/` dan dapat direproduksi.
- [ ] Seluruh angka KPI dan tabulasi silang di UI cocok dengan output validasi pipeline data asli (selisih pembulatan dapat ditoleransi).
- [ ] Layer COG MapBiomas 2022 dan ESA CCI AGBC 2022 terintegrasi penuh di MapLibre bersama batas administrasi 14 Kabupaten/Kota (saat ini berjalan mulus dengan poligon tematik *mock*, *opacity slider*, dan legenda interaktif).
- [x] Interaksi klik wilayah, peringkat (*leaderboard*), perbandingan 2 wilayah, simulator *What-If*, *URL permalink*, responsivitas mobile, dan ekspor CSV berjalan tanpa error di konsol browser.
- [x] Catatan metodologi dan batasan AGBC tampil jelas di UI dan terdokumentasi di [`docs/methodology.md`](methodology.md).
- [x] *Type-check*, *lint*, *unit & schema contract tests* (`vitest`), dan *build* frontend lolos otomatis di GitHub Actions.
- [ ] Aplikasi *live* di URL publik (Vercel) dengan data asli Fase 1 dan tangkapan layar tercantum di [`README.md`](../README.md) *(deployment frontend MVP dengan mock data sudah aktif; data asli & tangkapan layar menyusul di Fase 1)*.
