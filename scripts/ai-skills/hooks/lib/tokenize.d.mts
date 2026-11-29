export interface TokenizeResult {
	tokens: string[];
	operators: Set<number>;
	bodies: Set<number>;
	substitutions: string[];
}

export const REDIRECTS: Set<string>;

export const PIPES: Set<string>;

export interface TokenizeTrace {
	readable: [number, number][];
	unsure: [number, number][];
}

export function tokenize(command: string, trace?: TokenizeTrace): TokenizeResult;

export function flattenCommand(inner: string): string;
