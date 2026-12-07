export interface StopPaths {
	dependency: string[];
	contract: string[];
}

export const DEFAULT_DEPENDENCY_FILES: string[];

export const DEFAULT_RISK_PATHS: string[];

export function resolveStopPaths(
	config:
		| { stopPaths?: { dependency?: unknown; contract?: unknown } }
		| null
		| undefined
): StopPaths;

export function matchStopPath(
	file: string,
	stopPaths: StopPaths
): { kind: "dependency" | "contract"; glob: string } | null;

export function resolveRiskPaths(
	config:
		| {
				riskPaths?: unknown;
				stopPaths?: { dependency?: unknown; contract?: unknown };
		  }
		| null
		| undefined
): string[];

export function matchRiskPath(file: string, riskSet: string[]): string | null;
