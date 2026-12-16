import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readJson } from './helpers.mjs';

const data = readJson('data/commands.json');
const examples = readJson('data/examples.json');
const byName = new Map(data.commands.map((command) => [command.name, command]));

/** Splits a command line like a POSIX shell would for these simple cases. */
export function shellSplit(line) {
  const tokens = [];
  let current = '';
  let quoted = false;
  let started = false;
  for (const char of line) {
    if (char === '"') {
      quoted = !quoted;
      started = true;
    } else if (/\s/.test(char) && !quoted) {
      if (started) tokens.push(current);
      current = '';
      started = false;
    } else {
      current += char;
      started = true;
    }
  }
  assert.ok(!quoted, `unbalanced quotes in: ${line}`);
  if (started) tokens.push(current);
  return tokens;
}

/**
 * Validates an example against the command definition the same way Symfony
 * Console binds input: unknown options, values on flags and missing or extra
 * arguments are errors. Returns a list of problems.
 */
export function validateExample(cmd) {
  const problems = [];
  const [name, ...rest] = shellSplit(cmd);
  const command = byName.get(name);
  if (!command) return [`unknown command "${name}"`];

  const options = [...command.options, ...data.globalOptions];
  const byLong = new Map(options.map((option) => [option.name, option]));
  const byShort = new Map();
  for (const option of options) {
    for (const shortcut of (option.shortcut || '').split('|').filter(Boolean)) byShort.set(shortcut, option);
  }

  const positional = [];
  let onlyArguments = false;
  for (const token of rest) {
    if (onlyArguments || !token.startsWith('-') || token === '-') {
      positional.push(token);
    } else if (token === '--') {
      onlyArguments = true;
    } else if (token.startsWith('--')) {
      const [optionName, ...valueParts] = token.split('=');
      const option = byLong.get(optionName);
      if (!option) {
        problems.push(`option ${optionName} does not exist on ${name}`);
      } else if (valueParts.length && !option.acceptValue) {
        problems.push(`option ${optionName} does not accept a value`);
      } else if (!valueParts.length && option.valueRequired) {
        problems.push(`option ${optionName} requires a value, write it as ${optionName}=VALUE`);
      }
    } else if (byShort.has(token)) {
      if (byShort.get(token).valueRequired) problems.push(`shortcut ${token} requires a value`);
    } else {
      for (const letter of token.slice(1)) {
        const option = byShort.get(`-${letter}`);
        if (!option) problems.push(`shortcut -${letter} does not exist on ${name}`);
        else if (option.valueRequired) problems.push(`shortcut -${letter} requires a value and cannot be combined`);
      }
    }
  }

  const args = command.arguments;
  const required = args.filter((argument) => argument.required).length;
  const acceptsMany = args.some((argument) => argument.array);
  if (positional.length < required) problems.push(`${name} needs ${required} argument(s), got ${positional.length}`);
  if (!acceptsMany && positional.length > args.length) problems.push(`${name} takes ${args.length} argument(s), got ${positional.length}`);
  return problems;
}

test('examples.json is an object of non-empty example lists', () => {
  assert.equal(typeof examples, 'object');
  for (const [name, list] of Object.entries(examples)) {
    assert.ok(Array.isArray(list) && list.length > 0, `${name}: needs at least one example`);
    for (const example of list) {
      assert.deepEqual(Object.keys(example).sort(), ['cmd', 'description'], `${name}: example keys`);
      assert.ok(example.cmd.trim() === example.cmd && example.cmd.length > 0, `${name}: cmd whitespace`);
      assert.ok(!example.cmd.startsWith('php artisan'), `${name}: leave out the "php artisan" prefix`);
      assert.ok(example.description.length > 0, `${name}: description`);
      assert.ok(!example.description.endsWith('.'), `${name}: no trailing period in "${example.description}"`);
    }
  }
});

test('every example references an existing command under the right key', () => {
  for (const [name, list] of Object.entries(examples)) {
    assert.ok(byName.has(name), `examples.json key "${name}" is not a command`);
    for (const example of list) {
      assert.equal(shellSplit(example.cmd)[0], name, `"${example.cmd}" is listed under ${name}`);
    }
  }
});

test('every example only uses options and arguments that exist', () => {
  for (const list of Object.values(examples)) {
    for (const example of list) {
      assert.deepEqual(validateExample(example.cmd), [], `invalid example: ${example.cmd}`);
    }
  }
});

test('no duplicate examples', () => {
  const seen = new Set();
  for (const list of Object.values(examples)) {
    for (const example of list) {
      assert.ok(!seen.has(example.cmd), `duplicate example ${example.cmd}`);
      seen.add(example.cmd);
    }
  }
});

test('the most used commands have curated examples', () => {
  const mustHave = [
    'make:model', 'make:controller', 'make:migration', 'migrate', 'migrate:fresh', 'migrate:rollback',
    'db:seed', 'queue:work', 'queue:retry', 'schedule:work', 'schedule:run', 'optimize', 'route:list',
    'tinker', 'serve', 'down', 'config:cache', 'storage:link',
  ];
  for (const name of mustHave) assert.ok(examples[name], `${name} should have examples`);
});

test('commands.json carries exactly the examples from examples.json', () => {
  for (const command of data.commands) {
    assert.deepEqual(command.examples ?? null, examples[command.name] ?? null, `${command.name}: run npm run extract`);
  }
});

test('the validator rejects broken examples', () => {
  assert.notDeepEqual(validateExample('make:model Post -mxr'), []);
  assert.notDeepEqual(validateExample('make:model'), []);
  assert.notDeepEqual(validateExample('route:list --pth=api'), []);
  assert.notDeepEqual(validateExample('migrate --step=2'), []);
  assert.notDeepEqual(validateExample('migrate:rollback --batch'), []);
  assert.notDeepEqual(validateExample('cache:forget a b c'), []);
  assert.notDeepEqual(validateExample('make:modle Post'), []);
  assert.deepEqual(validateExample('make:model Post -mcr --pest'), []);
  assert.deepEqual(validateExample('queue:retry 1 2 3'), []);
  assert.deepEqual(validateExample('route:list -v'), []);
  assert.deepEqual(validateExample('tinker --execute="dump(1 + 1)"'), []);
});
