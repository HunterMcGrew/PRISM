export type Enforce = "catch" | "preserve";

export type Outcome = "catches" | "passes-on-base" | "fails-at-head" | "blocked";

export interface CatchingFile {
	file: string;
	enforce: Enforce | null;
	outcome: Outcome | null;
}

export interface CatchingOutput {
	base: string;
	head: string;
	result: string;
	why: string | null;
	control: string | null;
	files: CatchingFile[];
	risk: string[];
}

export const RUN_TIMEOUT_MS: number;

export function withBaseWorktree<T>(
	repoRoot: string,
	ref: string,
	run: (treeDir: string, noHooks: string) => T
): T;

export function readMarkers(
	planText: string,
	riskSet?: string[],
	testGlobs?: string[]
): string[];

export function runCatching(
	planPath: string,
	options?: { base?: string; command?: string; timeoutMs?: number }
): { code: 0 | 1 | 2; output: CatchingOutput } | { code: 2; message: string };
