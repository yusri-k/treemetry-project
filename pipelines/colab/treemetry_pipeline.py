"""Treemetry Phase 1 post-processing, GeoJSON normalization, and schema validation.

Transforms raw Google Earth Engine exports (`kalteng_crosstab_2022_raw.csv` and
`kalteng_admin_2022_raw.geojson`) into production-ready static assets strictly
conforming to `pipelines/schemas/stats_schema.md` (v1.0) and
`web/src/__tests__/dataSchema.test.ts`.
"""

from __future__ import annotations

import csv
import json
import math
import re
from collections import defaultdict
from pathlib import Path
from typing import Any

# Locked IPCC (2006) accounting constants
CARBON_FRACTION: float = 0.47
CO2E_EXACT: float = 44.0 / 12.0
CO2E_FACTOR_METADATA: float = round(CO2E_EXACT, 4)  # 3.6667

DEFAULT_MRV_CAVEAT: str = (
    "Carbon estimates represent Aboveground Biomass Carbon (AGBC) from "
    "vegetation biomass only and exclude belowground biomass and peat soil "
    "organic carbon."
)

# MapBiomas class codes excluded from land-cover accounting (0 = nodata, 27 = Not Observed / Cloud)
EXCLUDED_CLASS_IDS: frozenset[int] = frozenset({0, 27})

# Official MapBiomas Indonesia Collection 4 leaf classes mapped to Treemetry
# Indonesian labels and crisp cartographic colors.
# Note: class_id 3 ("Hutan Alam") matches NATURAL_FOREST_CLASS_ID = 3 in web/src/utils/geospatial.ts.
MAPBIOMAS_COL4_CLASSES: dict[int, tuple[str, str]] = {
    3: ("Hutan Alam", "#14532D"),
    76: ("Hutan Rawa Gambut", "#1F6E5A"),
    5: ("Mangrove", "#0D4F3C"),
    13: ("Vegetasi Alami Non-Hutan", "#7BA05B"),
    35: ("Perkebunan Sawit", "#C27D2C"),
    9: ("Hutan Tanaman", "#8B6B2E"),
    40: ("Sawah", "#D9A84E"),
    21: ("Pertanian Lainnya", "#E0C56E"),
    30: ("Area Pertambangan", "#8C3B4A"),
    24: ("Permukiman", "#C45B4D"),
    25: ("Lahan Terbuka", "#B88472"),
    31: ("Tambak", "#2A6B8F"),
    33: ("Badan Air", "#3B82A6"),
}

# Preferred display order for classes in legends and charts
CLASS_DISPLAY_ORDER: tuple[int, ...] = (3, 76, 5, 35, 9, 21, 40, 13, 30, 24, 25, 31, 33)

# Canonical 14 Kabupaten/Kota of Provinsi Kalimantan Tengah
KALTENG_CANONICAL_REGIONS: dict[str, tuple[str, str]] = {
    "barito selatan": ("kt-barito-selatan", "Kab. Barito Selatan"),
    "barito timur": ("kt-barito-timur", "Kab. Barito Timur"),
    "barito utara": ("kt-barito-utara", "Kab. Barito Utara"),
    "gunung mas": ("kt-gunung-mas", "Kab. Gunung Mas"),
    "kapuas": ("kt-kapuas", "Kab. Kapuas"),
    "katingan": ("kt-katingan", "Kab. Katingan"),
    "kotawaringin barat": ("kt-kotawaringin-barat", "Kab. Kotawaringin Barat"),
    "kotawaringin timur": ("kt-kotawaringin-timur", "Kab. Kotawaringin Timur"),
    "lamandau": ("kt-lamandau", "Kab. Lamandau"),
    "murung raya": ("kt-murung-raya", "Kab. Murung Raya"),
    "palangka raya": ("kt-palangka-raya", "Kota Palangka Raya"),
    "palangkaraya": ("kt-palangka-raya", "Kota Palangka Raya"),
    "pulang pisau": ("kt-pulang-pisau", "Kab. Pulang Pisau"),
    "seruyan": ("kt-seruyan", "Kab. Seruyan"),
    "sukamara": ("kt-sukamara", "Kab. Sukamara"),
}

HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")


def canonicalize_region(raw_id: str | None, raw_name: str) -> tuple[str, str]:
    """Normalize a Central Kalimantan regency name to its canonical (id, display_name)."""
    cleaned = re.sub(r"^(kabupaten|kab\.?|kota)\s+", "", raw_name.strip(), flags=re.IGNORECASE)
    cleaned = re.sub(r"[^a-z0-9\s]", " ", cleaned.lower())
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    if cleaned in KALTENG_CANONICAL_REGIONS:
        return KALTENG_CANONICAL_REGIONS[cleaned]

    slug = raw_id.strip() if raw_id and raw_id.strip() else f"kt-{cleaned.replace(' ', '-')}"
    return slug, raw_name.strip()


def get_class_meta(class_id: int) -> tuple[str, str]:
    """Return (class_name, color_hex) for a MapBiomas Indonesia Collection 4 class ID."""
    if class_id in MAPBIOMAS_COL4_CLASSES:
        return MAPBIOMAS_COL4_CLASSES[class_id]
    return f"Kelas {class_id}", "#64748B"


def _reconcile_area_pct(classes: list[dict[str, Any]], total_area_ha: int) -> None:
    """Populate area_pct rounded to 2 d.p. so the class percentages sum cleanly to 100.00."""
    if not classes or total_area_ha <= 0:
        for cls in classes:
            cls["area_pct"] = 0.0
        return

    for cls in classes:
        cls["area_pct"] = round((cls["area_ha"] / total_area_ha) * 100.0, 2)

    residual = round(100.0 - sum(cls["area_pct"] for cls in classes), 2)
    if residual != 0.0 and abs(residual) <= 0.05:
        largest = max(classes, key=lambda item: item["area_ha"])
        largest["area_pct"] = round(largest["area_pct"] + residual, 2)


def _sort_class_ids(class_ids: set[int]) -> list[int]:
    order_index = {cid: idx for idx, cid in enumerate(CLASS_DISPLAY_ORDER)}
    return sorted(class_ids, key=lambda cid: (order_index.get(cid, 999), cid))


def _build_region_entry(
    region_id: str,
    region_name: str,
    level: str,
    class_totals: dict[int, tuple[int, float]],
    ordered_class_ids: list[int],
) -> dict[str, Any]:
    """Assemble a single RegionStats dict with exact internal mathematical invariants."""
    classes_out: list[dict[str, Any]] = []

    for cid in ordered_class_ids:
        area_ha, agbc_tc = class_totals.get(cid, (0, 0.0))
        area_ha_int = max(0, int(area_ha))
        agbc_rounded = round(max(0.0, float(agbc_tc)), 2)
        co2e_rounded = round(agbc_rounded * CO2E_EXACT, 3)
        mean_density = round(agbc_rounded / area_ha_int, 2) if area_ha_int > 0 else 0.0
        class_name, color_hex = get_class_meta(cid)

        classes_out.append(
            {
                "class_id": int(cid),
                "class_name": class_name,
                "color_hex": color_hex,
                "area_ha": area_ha_int,
                "area_pct": 0.0,
                "agbc_tc": agbc_rounded,
                "co2e_tco2e": co2e_rounded,
                "mean_agbc_tc_ha": mean_density,
            }
        )

    total_area_ha = sum(cls["area_ha"] for cls in classes_out)
    total_agbc_tc = round(sum(cls["agbc_tc"] for cls in classes_out), 2)
    total_co2e_tco2e = round(total_agbc_tc * CO2E_EXACT, 3)
    mean_agbc_tc_ha = round(total_agbc_tc / total_area_ha, 2) if total_area_ha > 0 else 0.0

    _reconcile_area_pct(classes_out, total_area_ha)

    return {
        "id": region_id,
        "name": region_name,
        "level": level,
        "total_area_ha": total_area_ha,
        "total_agbc_tc": total_agbc_tc,
        "total_co2e_tco2e": total_co2e_tco2e,
        "mean_agbc_tc_ha": mean_agbc_tc_ha,
        "classes": classes_out,
    }


def build_stats_dataset_from_rows(
    rows: list[dict[str, Any]],
    *,
    province: str = "Kalimantan Tengah",
    province_id: str = "kalteng-province",
    province_display_name: str = "Provinsi Kalimantan Tengah",
    epoch_year: int = 2022,
    is_mock: bool = False,
    mrv_caveat: str = DEFAULT_MRV_CAVEAT,
    drop_zero_province_classes: bool = True,
) -> dict[str, Any]:
    """Build a schema-compliant TreemetryStatsDataset from GEE cross-tabulation rows.

    Each input row must provide: `region_id`, `region_name`, `class_id`, `area_ha`, `agbc_tc`.
    """
    required_keys = {"region_name", "class_id", "area_ha", "agbc_tc"}
    if not rows:
        raise ValueError("Input cross-tabulation rows cannot be empty.")

    missing_keys = required_keys - set(rows[0].keys())
    if missing_keys:
        raise ValueError(f"Missing required columns in cross-tabulation rows: {sorted(missing_keys)}")

    # Aggregate raw floats per (canonical_region_id, class_id)
    region_names: dict[str, str] = {}
    raw_totals: dict[str, dict[int, list[float]]] = defaultdict(lambda: defaultdict(lambda: [0.0, 0.0]))
    observed_class_ids: set[int] = set()

    for row in rows:
        class_id = int(float(row["class_id"]))
        if class_id in EXCLUDED_CLASS_IDS:
            continue

        area_ha = float(row["area_ha"])
        agbc_tc = float(row["agbc_tc"])
        if area_ha < 0 or agbc_tc < 0:
            raise ValueError(
                f"Negative area_ha ({area_ha}) or agbc_tc ({agbc_tc}) for region={row.get('region_name')} class={class_id}"
            )

        region_id, region_name = canonicalize_region(
            str(row.get("region_id", "")),
            str(row["region_name"]),
        )
        region_names[region_id] = region_name
        raw_totals[region_id][class_id][0] += area_ha
        raw_totals[region_id][class_id][1] += agbc_tc
        observed_class_ids.add(class_id)

    if not raw_totals:
        raise ValueError("No valid land-cover rows remained after excluding nodata/cloud classes.")

    # Round per-(region, class) values once before rolling up so all integer sums match exactly
    rounded_region_totals: dict[str, dict[int, tuple[int, float]]] = {}
    province_class_totals: dict[int, list[float]] = defaultdict(lambda: [0, 0.0])

    for region_id in sorted(raw_totals.keys()):
        rounded_region_totals[region_id] = {}
        for cid, (area_raw, agbc_raw) in raw_totals[region_id].items():
            area_int = int(round(area_raw))
            agbc_val = round(agbc_raw, 2) if area_int > 0 else 0.0
            rounded_region_totals[region_id][cid] = (area_int, agbc_val)
            province_class_totals[cid][0] += area_int
            province_class_totals[cid][1] = round(province_class_totals[cid][1] + agbc_val, 2)

    if drop_zero_province_classes:
        active_class_ids = {cid for cid, (area_sum, _) in province_class_totals.items() if area_sum > 0}
    else:
        active_class_ids = set(observed_class_ids)

    ordered_class_ids = _sort_class_ids(active_class_ids)
    if not ordered_class_ids:
        raise ValueError("All observed classes have zero total area.")

    regions_out: list[dict[str, Any]] = []
    for region_id in sorted(rounded_region_totals.keys()):
        regions_out.append(
            _build_region_entry(
                region_id=region_id,
                region_name=region_names[region_id],
                level="kabupaten",
                class_totals=rounded_region_totals[region_id],
                ordered_class_ids=ordered_class_ids,
            )
        )

    province_rollup_map = {
        cid: (int(province_class_totals[cid][0]), round(province_class_totals[cid][1], 2))
        for cid in ordered_class_ids
    }

    province_summary = _build_region_entry(
        region_id=province_id,
        region_name=province_display_name,
        level="province",
        class_totals=province_rollup_map,
        ordered_class_ids=ordered_class_ids,
    )

    return {
        "metadata": {
            "province": province,
            "epoch_year": int(epoch_year),
            "land_cover_source": "MapBiomas Indonesia",
            "biomass_source": "ESA CCI Biomass",
            "carbon_fraction": CARBON_FRACTION,
            "co2e_factor": CO2E_FACTOR_METADATA,
            "is_mock": bool(is_mock),
            "mrv_caveat": mrv_caveat,
        },
        "province_summary": province_summary,
        "regions": regions_out,
    }


def build_stats_dataset_from_csv(csv_path: str | Path, **kwargs: Any) -> dict[str, Any]:
    """Read a GEE-exported CSV file and build a schema-compliant TreemetryStatsDataset."""
    path = Path(csv_path)
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
    return build_stats_dataset_from_rows(rows, **kwargs)


def _round_coords(coords: Any, precision: int) -> Any:
    if isinstance(coords, (list, tuple)):
        if coords and isinstance(coords[0], (int, float)):
            return [round(float(coords[0]), precision), round(float(coords[1]), precision)]
        return [_round_coords(item, precision) for item in coords]
    return coords


def normalize_admin_geojson(
    geojson: dict[str, Any],
    *,
    coord_precision: int = 5,
) -> dict[str, Any]:
    """Normalize a GEE-exported GeoJSON FeatureCollection to match stats_schema.md §6.

    - Canonicalizes `properties` to `{id, name, level: "kabupaten"}`.
    - Sorts features deterministically by `properties.id`.
    - Assigns stable 1-indexed numeric top-level `feature.id`.
    - Rounds WGS 84 coordinates to `coord_precision` decimals (default 5 d.p. ≈ 1.1 m).
    """
    if geojson.get("type") != "FeatureCollection":
        raise ValueError("Admin boundary input must be a GeoJSON FeatureCollection.")

    normalized_features: list[dict[str, Any]] = []
    for feature in geojson.get("features", []):
        props = feature.get("properties") or {}
        raw_name = props.get("name") or props.get("shapeName") or props.get("WADMKK") or ""
        raw_id = props.get("id")
        if not raw_name:
            raise ValueError(f"GeoJSON feature missing name property: {props}")

        region_id, region_name = canonicalize_region(str(raw_id) if raw_id else None, str(raw_name))
        geom = feature.get("geometry")
        if not geom or geom.get("type") not in ("Polygon", "MultiPolygon"):
            raise ValueError(
                f"Feature {region_id} has unsupported geometry type: {geom.get('type') if geom else None}"
            )

        normalized_features.append(
            {
                "type": "Feature",
                "id": 0,  # Assigned after deterministic sort
                "properties": {
                    "id": region_id,
                    "name": region_name,
                    "level": "kabupaten",
                },
                "geometry": {
                    "type": geom["type"],
                    "coordinates": _round_coords(geom["coordinates"], coord_precision),
                },
            }
        )

    normalized_features.sort(key=lambda feat: feat["properties"]["id"])
    for idx, feat in enumerate(normalized_features, start=1):
        feat["id"] = idx

    return {
        "type": "FeatureCollection",
        "features": normalized_features,
    }


def simplify_admin_geojson_under_budget(
    raw_geojson_path: str | Path,
    output_geojson_path: str | Path,
    *,
    max_bytes: int = 500 * 1024,
    coord_precision: int = 5,
    tolerances: tuple[float, ...] = (0.001, 0.002, 0.003, 0.005, 0.008, 0.012),
) -> tuple[dict[str, Any], int, float]:
    """Topologically simplify and normalize admin polygons so output stays under `max_bytes`.

    Uses `topojson` (if installed) to preserve shared borders without slivers, falling back
    to `geopandas` / `shapely` `simplify(..., preserve_topology=True)`.
    Returns `(normalized_geojson, byte_size, applied_tolerance_deg)`.
    """
    import geopandas as gpd  # Imported lazily so core validator has zero heavy deps

    gdf = gpd.read_file(raw_geojson_path)
    if gdf.crs is None:
        gdf = gdf.set_crs("EPSG:4326")
    elif gdf.crs.to_epsg() != 4326:
        gdf = gdf.to_crs("EPSG:4326")

    # Fix any minor self-intersections before simplification
    gdf["geometry"] = gdf["geometry"].make_valid()

    try:
        import topojson as tp  # type: ignore[import-not-found]
    except ImportError:
        tp = None

    last_normalized: dict[str, Any] | None = None
    last_size = 0
    last_tol = 0.0

    for tol in (0.0, *tolerances):
        if tol == 0.0:
            candidate_gdf = gdf.copy()
        elif tp is not None:
            topo = tp.Topology(gdf, prequantize=False)
            candidate_gdf = topo.toposimplify(tol).to_gdf()
            candidate_gdf = candidate_gdf.set_crs("EPSG:4326", allow_override=True)
        else:
            candidate_gdf = gdf.copy()
            candidate_gdf["geometry"] = candidate_gdf["geometry"].simplify(
                tol, preserve_topology=True
            )

        raw_dict = json.loads(candidate_gdf.to_json())
        normalized = normalize_admin_geojson(raw_dict, coord_precision=coord_precision)
        encoded = json.dumps(normalized, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        last_normalized = normalized
        last_size = len(encoded)
        last_tol = tol

        if last_size <= max_bytes:
            Path(output_geojson_path).write_bytes(encoded)
            return normalized, last_size, tol

    if last_normalized is None:
        raise RuntimeError("Failed to process admin GeoJSON.")

    # Write best-effort output even if still above budget, then alert caller
    encoded = json.dumps(last_normalized, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    Path(output_geojson_path).write_bytes(encoded)
    raise ValueError(
        f"Simplified GeoJSON ({last_size:,} bytes at tolerance={last_tol}) still exceeds "
        f"budget of {max_bytes:,} bytes. Increase tolerances or inspect geometry complexity."
    )


def validate_dataset_contract(
    stats_dataset: dict[str, Any],
    admin_geojson: dict[str, Any],
    *,
    expected_region_count: int | None = None,
) -> dict[str, Any]:
    """Validate all metadata, 5 mathematical invariants, and 1:1 GeoJSON join integrity.

    Mirrors `pipelines/schemas/stats_schema.md` and `web/src/__tests__/dataSchema.test.ts`.
    Raises `ValueError` with all discovered violations on failure.
    """
    errors: list[str] = []

    # 1. Metadata checks
    metadata = stats_dataset.get("metadata") or {}
    if not str(metadata.get("province", "")).strip():
        errors.append("metadata.province must be a non-empty string.")
    if not isinstance(metadata.get("epoch_year"), int):
        errors.append("metadata.epoch_year must be an integer.")
    if metadata.get("land_cover_source") != "MapBiomas Indonesia":
        errors.append("metadata.land_cover_source must equal 'MapBiomas Indonesia'.")
    if metadata.get("biomass_source") != "ESA CCI Biomass":
        errors.append("metadata.biomass_source must equal 'ESA CCI Biomass'.")
    if metadata.get("carbon_fraction") != 0.47:
        errors.append(f"metadata.carbon_fraction must equal 0.47, got {metadata.get('carbon_fraction')}.")
    if not math.isclose(float(metadata.get("co2e_factor", 0)), CO2E_EXACT, abs_tol=1e-4):
        errors.append(f"metadata.co2e_factor must be close to 44/12 (3.6667), got {metadata.get('co2e_factor')}.")
    if not isinstance(metadata.get("is_mock"), bool):
        errors.append("metadata.is_mock must be a boolean.")
    caveat = str(metadata.get("mrv_caveat", "")).strip()
    if len(caveat) <= 20 or "aboveground" not in caveat.lower():
        errors.append("metadata.mrv_caveat must be >20 chars and explicitly mention 'aboveground'.")

    province = stats_dataset.get("province_summary")
    regions = stats_dataset.get("regions")
    if not isinstance(province, dict):
        errors.append("province_summary must be an object.")
    if not isinstance(regions, list) or len(regions) == 0:
        errors.append("regions must be a non-empty array.")

    if errors:
        raise ValueError("Schema validation failed:\n- " + "\n- ".join(errors))

    assert isinstance(province, dict) and isinstance(regions, list)

    if expected_region_count is not None and len(regions) != expected_region_count:
        errors.append(f"Expected {expected_region_count} regions, got {len(regions)}.")

    # 2. Per-class & per-region mathematical invariants (Invariants 1–4)
    for unit in [province, *regions]:
        uid = unit.get("id", "<unknown>")
        classes = unit.get("classes", [])
        if not classes:
            errors.append(f"{uid}: classes[] must be non-empty.")
            continue

        sum_area_ha = 0
        sum_area_pct = 0.0
        sum_agbc_tc = 0.0
        sum_co2e = 0.0

        for cls in classes:
            cid = cls.get("class_id")
            area_ha = cls.get("area_ha", -1)
            agbc_tc = cls.get("agbc_tc", -1)
            co2e = cls.get("co2e_tco2e", -1)
            mean_d = cls.get("mean_agbc_tc_ha", -1)
            area_pct = cls.get("area_pct", -1)
            color = str(cls.get("color_hex", ""))

            if area_ha < 0 or agbc_tc < 0:
                errors.append(f"{uid} class {cid}: negative area_ha or agbc_tc.")
            if not HEX_COLOR_RE.match(color):
                errors.append(f"{uid} class {cid}: invalid color_hex '{color}'.")

            if not math.isclose(co2e, agbc_tc * CO2E_EXACT, abs_tol=0.05):
                errors.append(f"{uid} class {cid}: co2e_tco2e ({co2e}) != agbc_tc * 44/12.")

            expected_mean = agbc_tc / area_ha if area_ha > 0 else 0.0
            if not math.isclose(mean_d, expected_mean, abs_tol=0.05):
                errors.append(f"{uid} class {cid}: mean_agbc_tc_ha ({mean_d}) != {expected_mean:.4f}.")

            expected_pct = (area_ha / unit["total_area_ha"]) * 100.0 if unit["total_area_ha"] > 0 else 0.0
            if abs(area_pct - expected_pct) > 0.05:
                errors.append(f"{uid} class {cid}: area_pct ({area_pct}) differs from {expected_pct:.2f}%.")

            sum_area_ha += area_ha
            sum_area_pct += area_pct
            sum_agbc_tc += agbc_tc
            sum_co2e += co2e

        if sum_area_ha != unit["total_area_ha"]:
            errors.append(f"{uid}: sum(class.area_ha)={sum_area_ha} != total_area_ha={unit['total_area_ha']}.")
        if not math.isclose(sum_area_pct, 100.0, abs_tol=0.005):
            errors.append(f"{uid}: sum(class.area_pct)={sum_area_pct:.4f} != 100.")
        if not math.isclose(sum_agbc_tc, unit["total_agbc_tc"], abs_tol=0.05):
            errors.append(f"{uid}: sum(class.agbc_tc)={sum_agbc_tc} != total_agbc_tc={unit['total_agbc_tc']}.")
        if not math.isclose(sum_co2e, unit["total_co2e_tco2e"], abs_tol=0.05):
            errors.append(f"{uid}: sum(class.co2e_tco2e)={sum_co2e} != total_co2e_tco2e={unit['total_co2e_tco2e']}.")
        if not math.isclose(unit["total_co2e_tco2e"], unit["total_agbc_tc"] * CO2E_EXACT, abs_tol=0.05):
            errors.append(f"{uid}: total_co2e_tco2e != total_agbc_tc * 44/12.")

        expected_unit_mean = (
            unit["total_agbc_tc"] / unit["total_area_ha"] if unit["total_area_ha"] > 0 else 0.0
        )
        if not math.isclose(unit["mean_agbc_tc_ha"], expected_unit_mean, abs_tol=0.05):
            errors.append(
                f"{uid}: mean_agbc_tc_ha ({unit['mean_agbc_tc_ha']}) != {expected_unit_mean:.4f}."
            )

    # 3. Province rollup equality (Invariant 5)
    regions_area_sum = sum(r["total_area_ha"] for r in regions)
    regions_agbc_sum = sum(r["total_agbc_tc"] for r in regions)
    regions_co2e_sum = sum(r["total_co2e_tco2e"] for r in regions)

    if province["total_area_ha"] != regions_area_sum:
        errors.append(
            f"province_summary.total_area_ha ({province['total_area_ha']}) != sum(regions) ({regions_area_sum})."
        )
    if not math.isclose(province["total_agbc_tc"], regions_agbc_sum, abs_tol=0.05):
        errors.append(
            f"province_summary.total_agbc_tc ({province['total_agbc_tc']}) != sum(regions) ({regions_agbc_sum})."
        )
    if not math.isclose(province["total_co2e_tco2e"], regions_co2e_sum, abs_tol=0.05):
        errors.append(
            f"province_summary.total_co2e_tco2e ({province['total_co2e_tco2e']}) != sum(regions) ({regions_co2e_sum})."
        )

    for prov_cls in province["classes"]:
        cid = prov_cls["class_id"]
        c_area = 0
        c_agbc = 0.0
        c_co2e = 0.0
        for r in regions:
            for rc in r["classes"]:
                if rc["class_id"] == cid:
                    c_area += rc["area_ha"]
                    c_agbc += rc["agbc_tc"]
                    c_co2e += rc["co2e_tco2e"]
                    break
        if prov_cls["area_ha"] != c_area:
            errors.append(f"province class {cid} area_ha ({prov_cls['area_ha']}) != sum(regions) ({c_area}).")
        if not math.isclose(prov_cls["agbc_tc"], c_agbc, abs_tol=0.05):
            errors.append(f"province class {cid} agbc_tc ({prov_cls['agbc_tc']}) != sum(regions) ({c_agbc}).")
        if not math.isclose(prov_cls["co2e_tco2e"], c_co2e, abs_tol=0.05):
            errors.append(
                f"province class {cid} co2e_tco2e ({prov_cls['co2e_tco2e']}) != sum(regions) ({c_co2e})."
            )

    # 4. 1:1 GeoJSON join integrity
    if admin_geojson.get("type") != "FeatureCollection":
        errors.append("admin_geojson.type must be 'FeatureCollection'.")
    features = admin_geojson.get("features", [])
    if not features:
        errors.append("admin_geojson.features must be non-empty.")

    stats_ids = [r["id"] for r in regions]
    geo_ids = [f.get("properties", {}).get("id") for f in features]
    feature_num_ids = [f.get("id") for f in features]

    if len(set(stats_ids)) != len(stats_ids):
        errors.append("Duplicate region IDs found in stats_dataset.regions[].")
    if len(set(geo_ids)) != len(geo_ids):
        errors.append("Duplicate properties.id found in admin_geojson.features[].")
    if set(stats_ids) != set(geo_ids):
        only_stats = sorted(set(stats_ids) - set(geo_ids))
        only_geo = sorted(set(geo_ids) - set(stats_ids))
        errors.append(
            f"1:1 join mismatch between stats and GeoJSON. only_in_stats={only_stats}, only_in_geojson={only_geo}."
        )
    if any(not isinstance(fid, int) or isinstance(fid, bool) for fid in feature_num_ids):
        errors.append("All GeoJSON features must have a stable integer top-level 'id'.")

    if errors:
        raise ValueError("Schema validation failed:\n- " + "\n- ".join(errors))

    return {
        "status": "ok",
        "province": metadata["province"],
        "epoch_year": metadata["epoch_year"],
        "is_mock": metadata["is_mock"],
        "region_count": len(regions),
        "class_count": len(province["classes"]),
        "total_area_ha": province["total_area_ha"],
        "total_agbc_tc": province["total_agbc_tc"],
        "total_co2e_tco2e": province["total_co2e_tco2e"],
        "mean_agbc_tc_ha": province["mean_agbc_tc_ha"],
    }
