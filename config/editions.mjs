// 版本预设与编译期功能开关（单一真源）：
// 通过 EDITION=core|social|family|classroom|full 控制不同发布版本的功能与资产裁剪。

export const EDITION_FLAGS = {
  full: {
    coop: true,
    advRules: true,
    expedition: true,
    rosterExtra: true,
    collection: true,
    coloring: true,
    camp: true,
    stage3d: true,
    teacherTools: true,
  },
  social: {
    coop: true,
    advRules: true,
    expedition: true,
    rosterExtra: true,
    collection: true,
    coloring: false,
    camp: false,
    stage3d: false,
    teacherTools: false,
  },
  family: {
    coop: true,
    advRules: true,
    expedition: true,
    rosterExtra: true,
    collection: true,
    coloring: true,
    camp: true,
    stage3d: false,
    teacherTools: false,
  },
  classroom: {
    coop: true,
    advRules: true,
    expedition: false,
    rosterExtra: false,
    collection: false,
    coloring: false,
    camp: false,
    stage3d: false,
    teacherTools: true,
  },
  core: {
    coop: false,
    advRules: false,
    expedition: false,
    rosterExtra: false,
    collection: false,
    coloring: false,
    camp: false,
    stage3d: false,
    teacherTools: false,
  },
};

export const EDITION_IDS = Object.keys(EDITION_FLAGS);

export function resolveEdition(raw) {
  const name = (raw || 'full').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(EDITION_FLAGS, name)) {
    throw new Error(`未知的构建版本 EDITION="${raw}"，可选值：${EDITION_IDS.join(' | ')}`);
  }
  return {
    id: name,
    flags: { ...EDITION_FLAGS[name] },
  };
}
