export function validateManifest(manifest: unknown): { errors: string[]; warnings: string[] };
export function buildFfmpegArgs(track: any, rawPath: string, outPath: string, defaults: any): string[];
export function run(manifestPath: string, opts: any): number;
