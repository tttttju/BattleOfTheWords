// 编译期功能开关（由 vite.config.ts 的 define 注入，未注入的 Node/Vitest 环境默认为全量开启）。
export const EDITION: string = typeof __EDITION__ === 'undefined' ? 'full' : __EDITION__;
export const FEAT_COOP: boolean = typeof __FEAT_COOP__ === 'undefined' ? true : __FEAT_COOP__;
export const FEAT_ADV_RULES: boolean = typeof __FEAT_ADV_RULES__ === 'undefined' ? true : __FEAT_ADV_RULES__;
export const FEAT_EXPEDITION: boolean = typeof __FEAT_EXPEDITION__ === 'undefined' ? true : __FEAT_EXPEDITION__;
export const FEAT_ROSTER_EXTRA: boolean = typeof __FEAT_ROSTER_EXTRA__ === 'undefined' ? true : __FEAT_ROSTER_EXTRA__;
export const FEAT_COLLECTION: boolean = typeof __FEAT_COLLECTION__ === 'undefined' ? true : __FEAT_COLLECTION__;
export const FEAT_COLORING: boolean = typeof __FEAT_COLORING__ === 'undefined' ? true : __FEAT_COLORING__;
export const FEAT_CAMP: boolean = typeof __FEAT_CAMP__ === 'undefined' ? true : __FEAT_CAMP__;
export const FEAT_3D: boolean = typeof __FEAT_3D__ === 'undefined' ? true : __FEAT_3D__;
export const FEAT_TEACHER: boolean = typeof __FEAT_TEACHER__ === 'undefined' ? true : __FEAT_TEACHER__;
