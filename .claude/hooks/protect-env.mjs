// PreToolUse hook: blocks the agent's edits to .env, which holds the user's secrets.
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const BLOCK = 2;

// Finding edits in a shell command is best effort: a script can still write to .env without naming it here.
const ENV_FILE = String.raw`(?<![\w.-])\.env(?![\w.-])`;
const REDIRECT_TO_ENV = new RegExp(String.raw`>[>|]?\s*[^\s;&|<>]*${ENV_FILE}`, "i");
const WRITE_COMMANDS = "tee|sed|perl|cp|mv|rm|unlink|ln|touch|truncate|dd|install|rsync";
const WRITE_TO_ENV = new RegExp(
  String.raw`(?:^|[;&|(\n]|\b(?:sudo|xargs)\s)\s*(?:${WRITE_COMMANDS})\s[^;&|\n]*${ENV_FILE}`,
  "i",
);

const { tool_input: input } = JSON.parse(readFileSync(0, "utf8"));
const file = input.file_path ?? input.notebook_path ?? "";
const command = input.command ?? "";

// macOS and Windows ignore case in file names, so .ENV is the same file
const editsEnv =
  basename(file).toLowerCase() === ".env" || REDIRECT_TO_ENV.test(command) || WRITE_TO_ENV.test(command);

if (editsEnv) {
  console.error("Blocked: .env holds the user's secrets, so agents don't edit it. Ask the user to make the change.");
  process.exit(BLOCK);
}
