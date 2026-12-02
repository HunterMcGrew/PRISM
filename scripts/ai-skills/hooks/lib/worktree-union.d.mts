export const UNION_PARENT_ENV: string;
export const UNION_DEADLINE_ENV: string;
export const TIMED_GATE_DEADLINE_MS: number;
export const UNTIMED_GATE_DEADLINE_MS: number;
export function judgeWorktreeCopy(options: {
	self: string;
	cwd: unknown;
	argv: string[];
	stdin: string;
	deadlineMs: number;
	excludedMs?: number;
}): string | null;
export function findWorktreeCopy(self: string, cwd: unknown): string | null;
export function runWorktreeCopy(
	copy: string,
	options: {
		self: string;
		argv: string[];
		stdin: string;
		deadlineMs: number;
		excludedMs?: number;
	}
): { ok: boolean; stdout: string; status: number | null };
export function resolveUnionDeadline(deadlineMs: number): number;
export function readChildDeny(stdout: string): string | null;
export function readChildAnnouncement(stdout: string): string | null;
export function isUnionChild(): boolean;
export function unionParentScript(self: string, relative: string): string | null;
