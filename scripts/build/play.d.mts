export interface PlayOptions {
  lite: boolean;
  rebuild: boolean;
  dev: boolean;
  noOpen: boolean;
  help: boolean;
}

export interface PlayDirEntry {
  name: string;
  isDirectory: boolean;
}

export interface PlayIo {
  exists?: (path: string) => boolean;
  mtimeMs?: (path: string) => number;
  readDir?: (path: string) => PlayDirEntry[];
}

export const REPO_ROOT: string;
export function parseArgs(argv?: string[]): PlayOptions;
export function targetHtmlPath(rootDir?: string, lite?: boolean): string;
export function npmCommand(platform?: string): { cmd: string; shell: boolean };
export function openCommand(target: string, platform?: string): { cmd: string; args: string[] };
export function needsInstall(rootDir?: string, io?: PlayIo, platform?: string): boolean;
export function needsBuild(rootDir?: string, lite?: boolean, io?: PlayIo): boolean;
