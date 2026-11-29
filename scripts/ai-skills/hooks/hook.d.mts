import type { HarnessSpec, HookPayload } from "./harnesses.d.mts";
import type { walkSegments } from "./lib/segments.mjs";

export interface RouteTarget {
	filePath: string;
	credit: boolean;
}

export function walkCommand(command: string): ReturnType<typeof walkSegments>;

export function parseShellReadTargets(
	command: string | undefined
): RouteTarget[];

export const SHELL_INSPECTION_COMMANDS: Map<string, Set<string>>;

export const GIT_INSPECTION_SUBCOMMANDS: Set<string>;

export const GIT_TREE_SAFE_SUBCOMMANDS: Set<string>;

export const DENY_CREDIT_NOTE: string;

export const POWERSHELL_DENY_CREDIT_NOTE: string;

export function parseUnprovenShellPaths(command: string | undefined): string[];

export function resolveArgumentsAfterCd(
	command: string,
	cwd: string,
	dialect?: "posix" | "powershell"
): string[];

export function resolveTargets(
	tool: string,
	spec: HarnessSpec,
	payload: HookPayload
): RouteTarget[];

export function formatDenyMessage(
	relativePath: string,
	unreadDocs: string[],
	docPrefix?: string,
	dialect?: "posix" | "powershell"
): string;

export function runPreToolUseArm(
	tool: string,
	spec: HarnessSpec,
	rawStdin: string
): Promise<string | null>;

export function runPostToolUseArm(
	tool: string,
	spec: HarnessSpec,
	rawStdin: string
): Promise<string | null>;

export function runPostCompactArm(rawStdin: string): Promise<void>;

export function resolveHarnessFromArgv(
	argv: string[]
): { tool: string; spec: HarnessSpec } | null;

export function isForeignPayload(tool: string, payload: HookPayload): boolean;

export function parseEventFlag(argv: string[]): string | undefined;

export function readStdin(): Promise<string>;
