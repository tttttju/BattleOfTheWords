export declare const SAMPLE_WORDS: string[];
export declare const PROMPT_VERSION: string;
export declare const TTS_INSTRUCTION: string;

export declare function normalizeKey(word: unknown): string;

export interface ManifestEntry {
  key: string;
  zh: string[];
  lists: string[];
  sample: boolean;
  ambiguous: boolean;
}

export interface ManifestResult {
  entries: ManifestEntry[];
  conflicts: ManifestEntry[];
  uncovered: ManifestEntry[];
  duplicates: string[];
}

export interface WordListLike {
  id: string;
  name: string;
  words: ReadonlyArray<{ en: string; zh: string }>;
}

export declare function buildManifest(
  lists: ReadonlyArray<WordListLike>,
  fileKeys: readonly string[],
): ManifestResult;

export interface PromptEntry {
  key: string;
  text: string;
  instruction: string;
  promptVersion: string;
  ambiguous: boolean;
  hint: string;
}

export declare function buildPrompt(entry: ManifestEntry): PromptEntry;

export declare function shuffled<T>(items: readonly T[], seed: number): T[];

export interface BlindSample {
  word: string;
  source: string;
  file: string;
}

export interface BlindSheet {
  rows: Array<{ order: number; file: string }>;
  key: Array<{ file: string; word: string; source: string }>;
}

export declare function buildBlindSheet(samples: readonly BlindSample[], seed: number): BlindSheet;

export declare function toCsv(rows: ReadonlyArray<ReadonlyArray<unknown>>): string;
