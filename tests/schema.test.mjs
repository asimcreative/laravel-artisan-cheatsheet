import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readJson, readText } from './helpers.mjs';

const data = readJson('data/commands.json');

const isString = (value) => typeof value === 'string';
const isBool = (value) => typeof value === 'boolean';

test('top level shape', () => {
  assert.deepEqual(Object.keys(data).sort(), ['categories', 'commands', 'globalOptions', 'laravel']);
  assert.match(data.laravel, /^\d+\.\d+\.\d+$/);
  assert.ok(Array.isArray(data.categories) && data.categories.length > 0);
  assert.ok(Array.isArray(data.globalOptions) && data.globalOptions.length > 0);
  assert.ok(Array.isArray(data.commands) && data.commands.length >= 100, 'expected the full command list');
});

test('categories are well formed and all used', () => {
  const ids = new Set();
  for (const category of data.categories) {
    assert.deepEqual(Object.keys(category).sort(), ['description', 'id', 'label']);
    assert.match(category.id, /^[a-z]+$/);
    assert.ok(category.label && category.description);
    assert.ok(!ids.has(category.id), `duplicate category ${category.id}`);
    ids.add(category.id);
  }
  for (const id of ids) {
    assert.ok(data.commands.some((command) => command.category === id), `category ${id} has no commands`);
  }
});

function checkOption(option, where) {
  assert.match(option.name, /^--[a-z0-9][a-z0-9-]*$/, `${where}: option name ${option.name}`);
  assert.ok(option.shortcut === null || /^-[A-Za-z]+(\|-[A-Za-z]+)*$/.test(option.shortcut), `${where}: shortcut ${option.shortcut}`);
  assert.ok(isBool(option.acceptValue) && isBool(option.valueRequired) && isBool(option.multiple), `${where}: flags`);
  assert.ok(!option.valueRequired || option.acceptValue, `${where}: ${option.name} requires a value it cannot accept`);
  assert.ok(isString(option.description), `${where}: description`);
  assert.ok('default' in option, `${where}: default key`);
  assert.doesNotMatch(option.description, /<\/?(info|comment|bg=|fg=)/, `${where}: console tags left in description`);
}

test('global options', () => {
  const names = data.globalOptions.map((option) => option.name);
  for (const expected of ['--help', '--quiet', '--verbose', '--no-interaction', '--env']) {
    assert.ok(names.includes(expected), `missing global option ${expected}`);
  }
  data.globalOptions.forEach((option) => checkOption(option, 'global'));
});

test('every command has the expected shape', () => {
  const categories = new Set(data.categories.map((category) => category.id));
  for (const command of data.commands) {
    const where = command.name;
    assert.match(command.name, /^[a-z][a-z0-9-]*(:[a-z0-9-]+)?$/, `bad name ${command.name}`);
    assert.ok(categories.has(command.category), `${where}: unknown category ${command.category}`);
    assert.ok(isString(command.description) && command.description.length > 0, `${where}: description`);
    assert.ok(command.usage.startsWith(`php artisan ${command.name}`), `${where}: usage`);
    assert.ok(Array.isArray(command.arguments), `${where}: arguments`);
    assert.ok(Array.isArray(command.options), `${where}: options`);

    for (const argument of command.arguments) {
      assert.match(argument.name, /^[a-z_][a-z0-9_-]*$/i, `${where}: argument name`);
      assert.ok(isBool(argument.required) && isBool(argument.array), `${where}: argument flags`);
      assert.ok(isString(argument.description), `${where}: argument description`);
    }
    const optionNames = command.options.map((option) => option.name);
    assert.equal(new Set(optionNames).size, optionNames.length, `${where}: duplicate options`);
    command.options.forEach((option) => checkOption(option, where));

    for (const key of Object.keys(command)) {
      assert.ok(
        ['name', 'category', 'description', 'help', 'usage', 'arguments', 'options', 'source', 'examples'].includes(key),
        `${where}: unexpected key ${key}`,
      );
    }
  }
});

test('commands are unique, sorted and exclude hidden ones', () => {
  const names = data.commands.map((command) => command.name);
  assert.equal(new Set(names).size, names.length, 'duplicate command names');
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)), 'commands must be sorted by name');
  for (const hidden of ['_complete', 'invoke-serialized-closure', 'schedule:finish']) {
    assert.ok(!names.includes(hidden), `hidden command ${hidden} should not be listed`);
  }
});

test('core commands are present', () => {
  const names = new Set(data.commands.map((command) => command.name));
  const core = [
    'about', 'serve', 'tinker', 'migrate', 'migrate:fresh', 'migrate:rollback', 'db:seed', 'make:model',
    'make:controller', 'make:migration', 'queue:work', 'queue:retry', 'schedule:run', 'schedule:work',
    'optimize', 'optimize:clear', 'config:cache', 'route:list', 'route:cache', 'view:clear', 'storage:link',
    'key:generate', 'down', 'up', 'vendor:publish', 'test',
  ];
  for (const name of core) assert.ok(names.has(name), `missing ${name}`);
});

test('global options are not repeated on each command', () => {
  for (const command of data.commands) {
    const names = command.options.map((option) => option.name);
    for (const global of ['--help', '--quiet', '--verbose', '--no-interaction', '--ansi']) {
      assert.ok(!names.includes(global), `${command.name} repeats ${global}`);
    }
  }
});

test('data/commands.js holds the same data as commands.json', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(readText('data/commands.js'), sandbox);
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.window.ARTISAN_DATA)), data);
});
