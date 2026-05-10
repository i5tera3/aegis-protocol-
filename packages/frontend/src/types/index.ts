/**
 * Central type re-exports for the Aegis Protocol frontend.
 *
 * All downstream components import from "@/types" so that the source-of-truth
 * types stay in the lib modules (anchorClient / kamino) while consumers get a
 * single stable import path.
 */

export type { KaminoPosition, AssetPosition } from "@/lib/kamino";
export type {
  ProtectionConfig,
  ProtectionMode,
  ProtectionEvent,
  GlobalStats,
} from "@/lib/anchorClient";
