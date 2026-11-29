import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";

import {
	HARNESSES,
	readShellCall,
	resolveListedToolKind,
	writeStdout,
} from "./hooks/harnesses.mjs";
import { tokenize } from "./hooks/lib/tokenize.mjs";

const claude = HARNESSES.claude;
const codex = HARNESSES.codex;
const cursor = HARNESSES.cursor;

test("an Agent and a Task call read as a Claude dispatch", () => {
	for (const tool_name of ["Agent", "Task"]) {
		const payload = {
			tool_name,
			tool_input: { subagent_type: "prism-spec", prompt: "build T1" },
		};

		assert.equal(resolveListedToolKind(claude, tool_name), "dispatch");
		assert.deepEqual(claude.subagentDispatch(payload), {
			type: "prism-spec",
			prompt: "build T1",
		});
	}
});

test("an Edit call is not a Claude dispatch", () => {
	const payload = { tool_name: "Edit", tool_input: { file_path: "a.md" } };

	assert.equal(claude.subagentDispatch(payload), null);
});

test("a Codex SubagentStart reads as a dispatch and a PreToolUse reads null", () => {
	assert.deepEqual(
		codex.subagentDispatch({
			hook_event_name: "SubagentStart",
			agent_type: "prism-verify",
			prompt: "run the checks",
		}),
		{ type: "prism-verify", prompt: "run the checks" }
	);
	assert.equal(
		codex.subagentDispatch({
			hook_event_name: "PreToolUse",
			tool_name: "Bash",
			tool_input: { command: "ls" },
		}),
		null
	);
});

test("Cursor reads no dispatch", () => {
	assert.equal(
		cursor.subagentDispatch({ tool_name: "Agent", tool_input: {} }),
		null
	);
});

test("readShellCall reads a Claude Bash call", () => {
	assert.deepEqual(
		readShellCall("claude", {
			tool_name: "Bash",
			cwd: "/repo",
			tool_input: { command: "git status" },
		}),
		{ command: "git status", cwd: "/repo", dialect: "posix" }
	);
});

test("readShellCall reads a PowerShell path with its backslashes as slashes", () => {
	const call = readShellCall("claude", {
		tool_name: "PowerShell",
		cwd: "C:\\repo",
		tool_input: { command: "Get-Content C:\\a\\b" },
	});

	assert.equal(call?.command, "Get-Content C:/a/b");
	assert.equal(call?.cwd, "C:\\repo");
});

test("readShellCall quotes a Codex argv array so tokenize reads the words back", () => {
	const call = readShellCall("codex", {
		tool_name: "Bash",
		cwd: "/repo",
		tool_input: { command: ["git", "commit", "-m", "a b"] as unknown as string },
	});

	assert.ok(call);
	assert.deepEqual(tokenize(call.command).tokens, [
		"git",
		"commit",
		"-m",
		"a b",
	]);
});

test("readShellCall quotes a Codex argv word that holds a single quote so tokenize reads it back", () => {
	const call = readShellCall("codex", {
		tool_name: "Bash",
		cwd: "/repo",
		tool_input: { command: ["echo", "it's a b"] as unknown as string },
	});

	assert.ok(call);
	assert.deepEqual(tokenize(call.command).tokens, ["echo", "it's a b"]);
});

test("readShellCall reads an empty cwd as null", () => {
	assert.equal(
		readShellCall("claude", {
			tool_name: "Bash",
			cwd: "",
			tool_input: { command: "ls" },
		})?.cwd,
		null
	);
});

test("readShellCall returns null when the command is neither a string nor an argv array", () => {
	for (const command of [42, { a: 1 }, null]) {
		assert.equal(
			readShellCall("claude", {
				tool_name: "Bash",
				cwd: "/repo",
				tool_input: { command: command as unknown as string },
			}),
			null
		);
	}
});

test("readShellCall returns null for a Read call, a missing command, and an unknown host", () => {
	assert.equal(
		readShellCall("claude", {
			tool_name: "Read",
			tool_input: { file_path: "/repo/a.md" },
		}),
		null
	);
	assert.equal(
		readShellCall("claude", { tool_name: "Bash", tool_input: {} }),
		null
	);
	assert.equal(
		readShellCall("nowhere", {
			tool_name: "Bash",
			tool_input: { command: "ls" },
		}),
		null
	);
});

test("readShellCall reads a null cwd when the payload carries none", () => {
	assert.deepEqual(
		readShellCall("claude", {
			tool_name: "Bash",
			tool_input: { command: "ls" },
		}),
		{ command: "ls", cwd: null, dialect: "posix" }
	);
});

test("Claude lists PowerShell as a shell and NotebookEdit as a write", () => {
	assert.equal(resolveListedToolKind(claude, "PowerShell"), "shell");
	assert.equal(resolveListedToolKind(claude, "NotebookEdit"), "write");
});

test("Claude lists MultiEdit as a write that names its target at file_path", () => {
	assert.equal(resolveListedToolKind(claude, "MultiEdit"), "write");
	assert.deepEqual(
		claude.filePaths({
			tool_name: "MultiEdit",
			tool_input: { file_path: "/repo/a.md", edits: [] },
		}),
		["/repo/a.md"]
	);
});

test("a MultiEdit call's edit text is every edit's new_string", () => {
	assert.equal(
		claude.editContent({
			tool_name: "MultiEdit",
			tool_input: {
				file_path: "/repo/a.md",
				edits: [
					{ old_string: "a", new_string: "## One" },
					{ old_string: "b", new_string: "## Two" },
					{ old_string: "c" },
				],
			},
		}, "/repo/a.md"),
		"## One\n## Two"
	);
});

test("a NotebookEdit call names its target through notebook_path", () => {
	assert.deepEqual(
		claude.filePaths({
			tool_name: "NotebookEdit",
			tool_input: { notebook_path: "/repo/a.ipynb" },
		}),
		["/repo/a.ipynb"]
	);
});

test("readShellCall reports the powershell dialect for a Claude PowerShell call", () => {
	assert.deepEqual(
		readShellCall("claude", {
			tool_name: "PowerShell",
			cwd: "/repo",
			tool_input: { command: "Get-Content a.md" },
		}),
		{ command: "Get-Content a.md", cwd: "/repo", dialect: "powershell" }
	);
});

test("readShellCall reads a Cursor Shell call", () => {
	assert.deepEqual(
		readShellCall("cursor", {
			tool_name: "Shell",
			cwd: "/repo",
			tool_input: { command: "ls" },
		}),
		{ command: "ls", cwd: "/repo", dialect: "posix" }
	);
});

test("readShellCall unwraps a three-word sh, bash, or zsh -c argv into its script", () => {
	for (const argv of [
		["bash", "-c", "cat a.md"],
		["bash", "-lc", "cat a.md"],
		["sh", "-c", "cat a.md"],
		["zsh", "-xce", "cat a.md"],
	]) {
		assert.equal(
			readShellCall("codex", {
				tool_name: "Bash",
				tool_input: { command: argv as unknown as string },
			})?.command,
			"cat a.md",
			argv.join(" ")
		);
	}
});

test("readShellCall keeps the quoted join for any argv outside the exact -c form", () => {
	for (const argv of [
		["bash", "-c", "cat \"$1\"", "_", "a.md"],
		["bash", "-oc", "cat a.md"],
		["bash", "--login", "cat a.md"],
		["bash", "-l", "cat a.md"],
		["/bin/bash", "-lc", "cat a.md"],
		["bash", "+c", "cat a.md"],
	]) {
		const call = readShellCall("codex", {
			tool_name: "Bash",
			tool_input: { command: argv as unknown as string },
		});

		assert.ok(call);
		assert.deepEqual(tokenize(call.command).tokens, argv, argv.join(" "));
	}
});

test("writeStdout writes a string as is and an object as JSON", () => {
	const chunks: string[] = [];
	const original = process.stdout.write.bind(process.stdout);

	process.stdout.write = ((chunk: string) => {
		chunks.push(String(chunk));
		return true;
	}) as typeof process.stdout.write;

	try {
		writeStdout("plain");
		writeStdout({ a: 1 });
	} finally {
		process.stdout.write = original;
	}

	assert.deepEqual(chunks, ["plain", '{"a":1}']);
});

test("writeStdout leaves a hook alive when the host has already closed stdout", async () => {
	const harnesses = new URL("./hooks/harnesses.mjs", import.meta.url).href;
	// The write waits until the parent has closed its end of the pipe, and is
	// large enough that it cannot finish before the close is noticed.
	const script = `
		import { writeStdout } from ${JSON.stringify(harnesses)};
		setTimeout(() => writeStdout("x".repeat(4 * 1024 * 1024)), 300);
	`;

	const child = spawn(process.execPath, ["--input-type=module", "-e", script], {
		stdio: ["ignore", "pipe", "pipe"],
	});
	child.stdout.destroy();
	let stderr = "";
	child.stderr.on("data", (chunk) => {
		stderr += chunk;
	});
	const code = await new Promise((resolve) => child.on("close", resolve));

	assert.equal(code, 0, stderr);
	assert.doesNotMatch(stderr, /EPIPE/);
});
