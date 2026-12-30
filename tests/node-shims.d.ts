// 测试里只需要极少几个 Node 文件 API；tsconfig 不带 @types/node，这里按需声明最小类型。
declare module 'node:fs' {
  export interface NodeBuffer {
    length: number;
    toString(encoding?: string, start?: number, end?: number): string;
    readUInt32LE(offset: number): number;
  }
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string): NodeBuffer;
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readdirSync(path: string): string[];
}

declare module 'node:path' {
  export function resolve(...parts: string[]): string;
  export function join(...parts: string[]): string;
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
}
declare module '*/check-models.mjs' {
  export function checkGlb(file: string): { errors: string[]; stats: unknown };
}
declare module '*/voice-gate.mjs' {
  export const SLOT_KINDS: string[];
  export const EXPECTED_OPTIONAL_COUNT: number;
  export const POET_SLOT_KINDS: string[];
  export const EXPECTED_POET_COUNT: number;
  export function readPoetCodeData(root: string): {
    poetIds: string[];
    poetNameById: Record<string, string>;
    poetTextBySlot: Record<string, string>;
  };
  export function readPoetSourcesMap(root: string): Record<string, string>;
  export function evaluatePoetVoiceGate(input: {
    poetIds: string[];
    poetNameById: Record<string, string>;
    poetTextBySlot: Record<string, string>;
    poetSources: Record<string, string>;
    poetLines: Record<string, unknown>[];
    poetMp3Files: string[];
    poetFileHashes: Record<string, string>;
  }): string[];
  export function normalizeVoiceText(text: string): string;
  export function hashVoiceText(text: string): string;
  export function hashFileSha256(filePath: string): string;
  export function readCodeVoiceData(root: string): {
    codeRoster: Record<string, { name: string; call: string; super: string }>;
    codeTextBySlot: Record<string, string>;
    familyIds: string[];
  };
  export function readSourcesMap(root: string): Record<string, string>;
  export function verifyVoiceReleaseGate(root: string): { problems: string[]; slotCount: number; roleCount: number; poetSlotCount: number };
  export function evaluateManifestGate(input: {
    expectedIds: string[];
    familyIds: string[];
    codeTextBySlot: Record<string, string>;
    sources: Record<string, string>;
    manifest: { samples: Record<string, unknown>[] };
    mp3Files: string[];
    fileHashes: Record<string, string>;
    beastVoiceDirExists: boolean;
  }): string[];
}
declare module 'node:child_process' {
  export function execFileSync(file: string, args: string[]): unknown;
}
