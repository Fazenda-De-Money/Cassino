import "server-only";

import { createHash } from "node:crypto";
import { CATALOG_V1_MODELS, type CatalogModelSpec } from "@/lib/presentation/catalog-v1";

export interface CatalogModelIntegrityEntry {
  model_id: CatalogModelSpec["model_id"];
  title: string;
  math_version: string;
  provenance: "CORE_ZERO_ENGINE_V1";
  license_status: "INTERNAL_PROPRIETARY_SYNTHETIC";
  immutable: true;
  spec_digest: string;
  stakeMinMinor: number;
  stakeMaxMinor: number;
  stakeStepMinor: number;
  allowedModes: readonly string[];
  rtpLabel: string;
}

export interface CatalogIntegrityManifest {
  catalog_version: "V1_FROZEN";
  real_money_active: false;
  synthetic_only: true;
  per_user_manipulation_allowed: false;
  crash_arcade_status: "ISOLATED_410";
  pgsoft_h5_status: "ACTIVE_EXTERNAL_H5";
  models_count: number;
  manifest_sha256: string;
  models: CatalogModelIntegrityEntry[];
}

export function getCatalogIntegrityManifest(): CatalogIntegrityManifest {
  const models: CatalogModelIntegrityEntry[] = Object.values(CATALOG_V1_MODELS)
    .sort((a, b) => a.model_id.localeCompare(b.model_id))
    .map((m) => ({
      model_id: m.model_id,
      title: m.title,
      math_version: m.math_version,
      provenance: "CORE_ZERO_ENGINE_V1",
      license_status: "INTERNAL_PROPRIETARY_SYNTHETIC",
      immutable: true,
      spec_digest: m.spec_digest,
      stakeMinMinor: m.stakeMinMinor,
      stakeMaxMinor: m.stakeMaxMinor,
      stakeStepMinor: m.stakeStepMinor,
      allowedModes: [...m.allowedModes],
      rtpLabel: m.rtpLabel,
    }));

  const manifestSha256 = createHash("sha256")
    .update(JSON.stringify(models))
    .digest("hex");

  return {
    catalog_version: "V1_FROZEN",
    real_money_active: false,
    synthetic_only: true,
    per_user_manipulation_allowed: false,
    crash_arcade_status: "ISOLATED_410",
    pgsoft_h5_status: "ACTIVE_EXTERNAL_H5",
    models_count: models.length,
    manifest_sha256: manifestSha256,
    models,
  };
}
