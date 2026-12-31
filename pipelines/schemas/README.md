# Geospatial & Analytics Schemas

**Status:** Locked (v1.0 MVP)

## Purpose

This directory defines the canonical data contracts shared between the geospatial pipelines ([`pipelines/gee/`](../gee/README.md), [`pipelines/colab/`](../colab/README.md)) and the frontend WebGIS ([`web/`](../../web/README.md)).

- **[`stats_schema.md`](stats_schema.md):** Locked v1.0 schema for `TreemetryStatsDataset` (`metadata`, `province_summary`, `regions[]`, `classes[]`), IPCC (2006) mathematical invariants, and the GeoJSON `properties.id` 1:1 join contract.
- **TypeScript Mirror:** [`web/src/types/treemetry.ts`](../../web/src/types/treemetry.ts) enforces the schema at compile time.
- **Automated Verification:** [`web/src/__tests__/dataSchema.test.ts`](../../web/src/__tests__/dataSchema.test.ts) validates on-disk fixtures against every mathematical and join invariant in CI.

See [`docs/methodology.md`](../../docs/methodology.md) and [`docs/architecture.md`](../../docs/architecture.md) for additional context.
