"""Unit tests for Treemetry Phase 1 pipeline processor & schema validator.

Run with:
    python3 -m unittest discover -s pipelines/colab -p "test_*.py" -v
"""

from __future__ import annotations

import copy
import csv
import json
import tempfile
import unittest
from pathlib import Path

from treemetry_pipeline import (
    CO2E_EXACT,
    build_stats_dataset_from_csv,
    build_stats_dataset_from_rows,
    canonicalize_region,
    normalize_admin_geojson,
    validate_dataset_contract,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
ALL_14_RAW_NAMES = [
    "Kabupaten Barito Selatan",
    "Barito Timur",
    "Kab. Barito Utara",
    "Gunung Mas",
    "Kapuas",
    "Katingan",
    "Kotawaringin Barat",
    "Kotawaringin Timur",
    "Lamandau",
    "Murung Raya",
    "Palangkaraya",
    "Pulang Pisau",
    "Seruyan",
    "Sukamara",
]


def _make_sample_14_regency_inputs() -> tuple[list[dict[str, object]], dict[str, object]]:
    """Generate realistic noisy-float GEE rows & raw GeoJSON for all 14 Kalteng regencies."""
    rows: list[dict[str, object]] = []
    features: list[dict[str, object]] = []

    class_profiles = [
        (3, 450000.37, 142.85),   # Hutan Alam
        (76, 185000.61, 118.40),  # Hutan Rawa Gambut
        (35, 160000.22, 37.90),   # Perkebunan Sawit
        (21, 95000.48, 16.15),    # Pertanian Lainnya
        (13, 82000.14, 29.75),    # Vegetasi Alami Non-Hutan
        (25, 18500.89, 3.80),     # Lahan Terbuka
        (33, 14200.41, 0.0),      # Badan Air
    ]

    for idx, raw_name in enumerate(ALL_14_RAW_NAMES, start=1):
        scale = 0.6 + (idx * 0.09)
        for class_id, base_area, density in class_profiles:
            area_ha = base_area * scale
            agbc_tc = area_ha * density
            rows.append(
                {
                    "region_id": "",
                    "region_name": raw_name,
                    "level": "kabupaten",
                    "class_id": class_id,
                    "area_ha": round(area_ha, 4),
                    "agbc_tc": round(agbc_tc, 4),
                }
            )
        # Include nodata/cloud rows that must be filtered out automatically
        rows.append(
            {
                "region_id": "",
                "region_name": raw_name,
                "level": "kabupaten",
                "class_id": 27,
                "area_ha": 120.5,
                "agbc_tc": 0.0,
            }
        )
        rows.append(
            {
                "region_id": "",
                "region_name": raw_name,
                "level": "kabupaten",
                "class_id": 0,
                "area_ha": 45.0,
                "agbc_tc": 0.0,
            }
        )

        lon = 111.0 + (idx * 0.25)
        lat = -2.5 + ((idx % 4) * 0.4)
        features.append(
            {
                "type": "Feature",
                "properties": {"shapeName": raw_name, "extra_field": "ignored"},
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [
                        [
                            [lon + 0.00000123, lat],
                            [lon + 0.2, lat],
                            [lon + 0.2, lat + 0.2],
                            [lon + 0.00000123, lat + 0.2],
                            [lon + 0.00000123, lat],
                        ]
                    ],
                },
            }
        )

    return rows, {"type": "FeatureCollection", "features": features}


class TreemetryPipelineTests(unittest.TestCase):
    def test_canonicalize_region_names(self) -> None:
        self.assertEqual(canonicalize_region(None, "Kotawaringin Timur"), ("kt-kotawaringin-timur", "Kab. Kotawaringin Timur"))
        self.assertEqual(canonicalize_region(None, "Kabupaten Murung Raya"), ("kt-murung-raya", "Kab. Murung Raya"))
        self.assertEqual(canonicalize_region(None, "Palangkaraya"), ("kt-palangka-raya", "Kota Palangka Raya"))
        self.assertEqual(canonicalize_region(None, "Kota Palangka Raya"), ("kt-palangka-raya", "Kota Palangka Raya"))

    def test_14_regency_assembly_and_contract_validation(self) -> None:
        rows, raw_geojson = _make_sample_14_regency_inputs()

        dataset = build_stats_dataset_from_rows(rows, epoch_year=2022, is_mock=False)
        admin = normalize_admin_geojson(raw_geojson, coord_precision=5)

        report = validate_dataset_contract(dataset, admin, expected_region_count=14)
        self.assertEqual(report["status"], "ok")
        self.assertEqual(report["region_count"], 14)
        self.assertEqual(report["class_count"], 7)
        self.assertFalse(report["is_mock"])

        # Excluded classes (0 and 27) must not appear
        prov_class_ids = {c["class_id"] for c in dataset["province_summary"]["classes"]}
        self.assertNotIn(0, prov_class_ids)
        self.assertNotIn(27, prov_class_ids)
        self.assertIn(3, prov_class_ids)
        self.assertIn(76, prov_class_ids)

        # GeoJSON properties & coordinate precision check
        first_feat = admin["features"][0]
        self.assertEqual(first_feat["id"], 1)
        self.assertEqual(set(first_feat["properties"].keys()), {"id", "name", "level"})
        self.assertEqual(first_feat["properties"]["level"], "kabupaten")

    def test_csv_roundtrip_and_strict_co2e_precision(self) -> None:
        rows, raw_geojson = _make_sample_14_regency_inputs()
        with tempfile.TemporaryDirectory() as tmpdir:
            csv_path = Path(tmpdir) / "kalteng_crosstab_2022_raw.csv"
            fieldnames = ["region_id", "region_name", "level", "class_id", "area_ha", "agbc_tc"]
            with csv_path.open("w", encoding="utf-8", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=fieldnames)
                writer.writeheader()
                writer.writerows(rows)

            dataset = build_stats_dataset_from_csv(csv_path, is_mock=False)
            admin = normalize_admin_geojson(raw_geojson)
            report = validate_dataset_contract(dataset, admin, expected_region_count=14)
            self.assertEqual(report["status"], "ok")

            # Verify exact CO2e = AGBC * 44/12 within tight Vitest tolerance
            prov = dataset["province_summary"]
            self.assertAlmostEqual(prov["total_co2e_tco2e"], prov["total_agbc_tc"] * CO2E_EXACT, places=2)

    def test_validates_existing_mock_fixtures_in_web(self) -> None:
        mock_stats_path = REPO_ROOT / "web" / "public" / "data" / "kalteng_stats_mock.json"
        mock_admin_path = REPO_ROOT / "web" / "public" / "data" / "kalteng_admin_mock.geojson"
        stats = json.loads(mock_stats_path.read_text(encoding="utf-8"))
        admin = json.loads(mock_admin_path.read_text(encoding="utf-8"))

        report = validate_dataset_contract(stats, admin, expected_region_count=7)
        self.assertEqual(report["status"], "ok")
        self.assertTrue(report["is_mock"])

    def test_validator_rejects_broken_invariants_and_orphan_geojson(self) -> None:
        rows, raw_geojson = _make_sample_14_regency_inputs()
        dataset = build_stats_dataset_from_rows(rows, is_mock=False)
        admin = normalize_admin_geojson(raw_geojson)

        broken_stats = copy.deepcopy(dataset)
        broken_stats["regions"][0]["classes"][0]["co2e_tco2e"] += 500.0
        with self.assertRaisesRegex(ValueError, "co2e_tco2e"):
            validate_dataset_contract(broken_stats, admin)

        broken_admin = copy.deepcopy(admin)
        broken_admin["features"].pop()
        with self.assertRaisesRegex(ValueError, "1:1 join mismatch"):
            validate_dataset_contract(dataset, broken_admin)

    def test_colab_notebook_is_valid_nbformat_json(self) -> None:
        nb_path = REPO_ROOT / "pipelines" / "colab" / "kalteng_2022_pipeline.ipynb"
        nb = json.loads(nb_path.read_text(encoding="utf-8"))
        self.assertEqual(nb["nbformat"], 4)
        self.assertGreaterEqual(len(nb["cells"]), 8)

        # Verify every code cell parses as valid Python (stripping Colab shell `!` lines)
        for idx, cell in enumerate(nb["cells"]):
            if cell["cell_type"] == "code":
                lines = [
                    line for line in cell["source"]
                    if not line.lstrip().startswith("!")
                ]
                compile("".join(lines), f"cell_{idx}", "exec")


if __name__ == "__main__":
    unittest.main()
