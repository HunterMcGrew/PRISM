export interface ReviewLine {
	kind: "round" | "confirm";
	round: number | null;
	sha: string;
	part: { k: number; m: number } | null;
	verdict: string;
	line: string;
}

export interface MergeRuling {
	sha: string | null;
	verdict: "merge" | "escalate" | null;
	line: string;
	problem: string | null;
}

export function readReviewLines(text: string): ReviewLine[];

export function readMergeRuling(text: string): MergeRuling | null;
