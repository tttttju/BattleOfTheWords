export function resolveOutputFormat(track: any, defaults?: any): 'm4a' | 'mp3';
export function validateManifest(manifest: unknown): { errors: string[]; warnings: string[] };
export function buildFfmpegArgs(track: any, rawPath: string, outPath: string, defaults?: any): string[];
export function run(manifestPath: string, opts: any): number;
