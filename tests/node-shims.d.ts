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
