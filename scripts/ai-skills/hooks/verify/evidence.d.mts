export type EvidenceKind = "test" | "measurement" | "capture" | "log" | "none";

export interface Criterion {
	id: string;
	evidenceClass: "machine" | "human" | null;
	kind: EvidenceKind | null;
	evidence: string | null;
	humanEvidence: { kind: EvidenceKind; evidence: string }[];
	problem: string | null;
}

export interface EvidenceRow {
	criterion: string;
	kind: EvidenceKind | "invalid";
	artifact: string;
	head: string;
	result: "pass" | "fail" | "weak" | "missing";
	note: string;
}

export class EvidenceShapeError extends Error {}

export function parseCriteria(text: string): Criterion[];

export function readCriteria(planFolder: string): Criterion[];

export function composeEvidence(planFolder: string, criteria: Criterion[], report: unknown): string;

export function parseEvidence(text: string): { head: string; rows: EvidenceRow[] };

export function writeEvidence(planFolder: string, report: unknown): string;
