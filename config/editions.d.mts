export type EditionId = 'full' | 'social' | 'family' | 'classroom' | 'core';

export interface FeatureFlags {
  coop: boolean;
  advRules: boolean;
  expedition: boolean;
  rosterExtra: boolean;
  collection: boolean;
  coloring: boolean;
  camp: boolean;
  stage3d: boolean;
  teacherTools: boolean;
}

export const EDITION_FLAGS: Record<EditionId, FeatureFlags>;
export const EDITION_IDS: EditionId[];

export function resolveEdition(raw?: string): { id: EditionId; flags: FeatureFlags };
