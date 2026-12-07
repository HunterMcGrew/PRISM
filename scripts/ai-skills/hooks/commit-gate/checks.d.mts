import type { StopPaths } from "../plan/stop-paths.mjs";
import type { parseSubject, Task } from "../plan/tasks.mjs";
import type { Commit } from "./parse.mjs";
import type { WouldBeIndex } from "./tree.mjs";

export interface CheckResult {
	reason: string;
	remedy: string;
}

export interface Context {
	repoRoot: string;
	planFolder: string | null;
	tasks: Task[] | null;
	commit: Commit;
	subject: ReturnType<typeof parseSubject>;
	index: WouldBeIndex;
	paths: string[];
	namedTasks: Task[];
	noTaskNamed: boolean;
	stopPaths: StopPaths | null;
	testGlobs: string[];
	docsRoot: string | null;
	smallIntent: boolean;
	smallTaskless: boolean;
	smallBehaviorChange: boolean;
	defaultBranch: string;
	configError: string | null;
}

/** The dated Closed line a plan carries before its first `##` heading once `prism-retro` closes it. */
export const CLOSED_LINE: RegExp;

export const CONFIG_CHECK: {
	name: "config";
	run: (ctx: Context) => CheckResult | null;
};

export const SIZE_CHECK: {
	name: "size";
	run: (ctx: Context) => CheckResult | null;
};

/** The flag denies read only `ctx.commit`, so the rest of the context may be absent. */
export const STOPS_CHECK: {
	name: "stops";
	run: (ctx: Pick<Context, "commit"> & Partial<Context>) => CheckResult | null;
};

/** The whole ratchet check's time budget, in milliseconds, its git reads included. */
export const RATCHET_BUDGET_MS: number;

/** The least time, in milliseconds, a ratchet git read or count call gets. */
export const RATCHET_MIN_SHARE_MS: number;

/**
 * Judges the commit against the pattern ratchet with HEAD's registry. Any
 * error passes with one `commit gate: ratchet` stderr line.
 */
export const RATCHET_CHECK: {
	name: "ratchet";
	run: (ctx: Context) => CheckResult | null;
};

export function loadContext(options: {
	repoRoot: string;
	commit: Commit;
	index: WouldBeIndex;
}): Context;
