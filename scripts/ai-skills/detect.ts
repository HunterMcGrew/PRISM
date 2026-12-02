#!/usr/bin/env -S npx tsx
/**
 * `prism detect` — reports the detected tech stack, doc layout, and proposed
 * `commands` as JSON.
 *
 * Read-only and consumer-reachable: Atlas calls this in consumer context
 * (where `scripts/ai-skills/lib/` reaches the repo only bundled into
 * `dist/cli.js`, so it isn't importable) instead of calling
 * `detectStack`/`detectDocLayout` itself. Writes no file.
 */
import { detectDocLayout } from "./lib/doc-detect";
import { detectStack, type DetectedStack } from "./lib/stack-detect";
import { isDirectCliEntry } from "./lib/cli-entry";
import {
	resolveConsumerRoot,
	parseConsumerFlag,
} from "./lib/consumer-root";
import type { DetectedDocLayout } from "./lib/onboarding-types";
import { proposeCommands, type ProposedCommands } from "./lib/propose-commands";
import { resolveSelfPrismSource } from "./update";

export interface DetectReport {
	stack: DetectedStack;
	docLayout: DetectedDocLayout;
	/** The `commands` slots `prism init` would propose, empty when none is. */
	commands: ProposedCommands;
}

/**
 * Runs stack and doc-layout detection against `opts.consumerRepoRoot`. Pure
 * with respect to the process — no argv parsing, no stdout — so tests call
 * it directly against a temp-dir fixture.
 */
export async function runDetect(opts: {
	consumerRepoRoot: string;
}): Promise<DetectReport> {
	const [stack, docLayout, commands] = await Promise.all([
		detectStack(opts.consumerRepoRoot),
		detectDocLayout(opts.consumerRepoRoot),
		proposeCommands(opts.consumerRepoRoot),
	]);

	return { stack, docLayout, commands };
}

export async function runDetectCli(): Promise<void> {
	const argv = process.argv.slice(2);
	const consumerRepoRoot = resolveConsumerRoot({
		explicitConsumer: parseConsumerFlag(argv),
		cwd: process.cwd(),
		selfPrismRoot: resolveSelfPrismSource(),
	});

	const report = await runDetect({ consumerRepoRoot });
	console.log(JSON.stringify(report, null, 2));
}

if (isDirectCliEntry("detect")) {
	runDetectCli().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exit(1);
	});
}
