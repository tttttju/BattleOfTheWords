export function normalizeInput(obj: unknown): any;
export function mergePackages(inputs: unknown[]): any;
export function analyzeData(merged: any): any;
export function renderMarkdown(report: any): string;
export function renderHtml(report: any): string;
export function buildCsvs(report: any): Record<string, string>;
export function writeOutputs(report: any, outDir: string): string[];
export function analyzeFiles(filePaths: string[], outDir: string): any;
