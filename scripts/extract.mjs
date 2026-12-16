#!/usr/bin/env node
/**
 * Regenerates data/commands.json (and data/commands.js) from the output of
 * `php artisan list --format=json` of a default Laravel application.
 *
 * Usage:
 *   node scripts/extract.mjs --app=/path/to/laravel-app
 *   node scripts/extract.mjs artisan-list.json
 *   php artisan list --format=json | node scripts/extract.mjs -
 *
 * Curated examples are read from data/examples.json and merged into the
 * matching commands. Hidden commands are skipped.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = join(ROOT, 'data');

// Commands that ship with the default skeleton through first-party packages
// rather than the framework itself.
const SOURCES = {
  tinker: 'laravel/tinker',
  pail: 'laravel/pail',
  test: 'nunomaduro/collision',
  help: 'symfony/console',
  list: 'symfony/console',
  completion: 'symfony/console',
};

export const CATEGORIES = [
  { id: 'make', label: 'Make', description: 'Generators for classes, migrations and other files' },
  { id: 'migrate', label: 'Migrate', description: 'Running, rolling back and dumping migrations' },
  { id: 'db', label: 'Database', description: 'Database sessions, seeding, inspection and models' },
  { id: 'queue', label: 'Queue', description: 'Workers, failed jobs, batches and monitoring' },
  { id: 'schedule', label: 'Schedule', description: 'Task scheduler workers and inspection' },
  { id: 'cache', label: 'Cache & Optimize', description: 'Application cache plus config, route, view and event caches' },
  { id: 'app', label: 'App', description: 'Serving, maintenance mode, environment, logs and tests' },
  { id: 'publish', label: 'Install & Publish', description: 'Installers and publishing config, stubs and vendor assets' },
  { id: 'console', label: 'Console', description: 'Artisan itself: help, list and shell completion' },
];

const CATEGORY_BY_NAMESPACE = {
  make: 'make',
  migrate: 'migrate',
  schema: 'migrate',
  db: 'db',
  model: 'db',
  queue: 'queue',
  schedule: 'schedule',
  cache: 'cache',
  config: 'cache',
  route: 'cache',
  view: 'cache',
  event: 'cache',
  optimize: 'cache',
  install: 'publish',
  vendor: 'publish',
  stub: 'publish',
  lang: 'publish',
};

const CATEGORY_BY_NAME = {
  migrate: 'migrate',
  db: 'db',
  optimize: 'cache',
  'clear-compiled': 'cache',
  'package:discover': 'cache',
  'config:publish': 'publish',
  help: 'console',
  list: 'console',
  completion: 'console',
};

export function categorize(name) {
  if (CATEGORY_BY_NAME[name]) return CATEGORY_BY_NAME[name];
  const ns = name.includes(':') ? name.slice(0, name.indexOf(':')) : null;
  if (ns && CATEGORY_BY_NAMESPACE[ns]) return CATEGORY_BY_NAMESPACE[ns];
  return 'app';
}

/** Removes Symfony console formatting tags such as <info> or <bg=red>. */
export function stripTags(text) {
  return String(text ?? '')
    .replace(/<\/?(?:info|comment|question|error|(?:fg|bg|options|href)=[^>]*)>|<\/>/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ +\n/g, '\n')
    .trim();
}

/** Option names (without leading dashes) that appear in a usage synopsis. */
function synopsisOptions(usage) {
  const names = new Set();
  for (const match of usage.matchAll(/--([a-z0-9][a-z0-9-]*)/gi)) names.add(match[1]);
  return names;
}

function normalizeDefault(value) {
  if (value === null || value === false) return null;
  if (Array.isArray(value) && value.length === 0) return null;
  return value;
}

function mapOption(option) {
  return {
    name: option.name,
    shortcut: option.shortcut || null,
    acceptValue: option.accept_value,
    valueRequired: option.is_value_required,
    multiple: option.is_multiple,
    description: stripTags(option.description),
    default: normalizeDefault(option.default),
  };
}

function mapArgument(argument) {
  return {
    name: argument.name,
    required: argument.is_required,
    array: argument.is_array,
    description: stripTags(argument.description),
    default: normalizeDefault(argument.default),
  };
}

export function transform(raw, examples = {}) {
  const visible = raw.commands.filter((command) => !command.hidden);

  // Options that every command shares come from the application definition
  // (--help, --quiet, --env ...). They are listed once instead of per command.
  const listCommand = raw.commands.find((command) => command.name === 'list');
  const listOwn = synopsisOptions(listCommand.usage[0]);
  const globalOptions = Object.values(listCommand.definition.options)
    .filter((option) => !listOwn.has(option.name.slice(2)))
    .map(mapOption);

  const commands = visible
    .map((command) => {
      const usage = command.usage[0];
      const own = synopsisOptions(usage);
      const options = Object.values(command.definition.options)
        .filter((option) => own.has(option.name.slice(2)))
        .map(mapOption);
      const description = stripTags(command.description);
      const help = stripTags(command.help);
      const entry = {
        name: command.name,
        category: categorize(command.name),
        description,
        usage: `php artisan ${usage}`,
        arguments: Object.values(command.definition.arguments || {}).map(mapArgument),
        options,
      };
      if (help && help !== description) entry.help = help;
      if (SOURCES[command.name]) entry.source = SOURCES[command.name];
      if (examples[command.name]) entry.examples = examples[command.name];
      return entry;
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    laravel: raw.application.version,
    categories: CATEGORIES,
    globalOptions,
    commands,
  };
}

function readInput(args) {
  const appArg = args.find((arg) => arg.startsWith('--app='));
  if (appArg) {
    const cwd = resolve(appArg.slice('--app='.length));
    return execFileSync('php', ['artisan', 'list', '--format=json'], { cwd, encoding: 'utf8' });
  }
  const file = args.find((arg) => !arg.startsWith('--'));
  if (!file) {
    console.error('Usage: node scripts/extract.mjs --app=<laravel-app> | <artisan-list.json> | -');
    process.exit(1);
  }
  return readFileSync(file === '-' ? 0 : file, 'utf8');
}

function main() {
  const input = readInput(process.argv.slice(2)).replace(/^﻿/, '');
  const raw = JSON.parse(input);
  const examples = JSON.parse(readFileSync(join(DATA_DIR, 'examples.json'), 'utf8'));

  const known = new Set(raw.commands.map((command) => command.name));
  for (const name of Object.keys(examples)) {
    if (!known.has(name)) console.warn(`warning: examples.json references unknown command "${name}"`);
  }

  const data = transform(raw, examples);
  const json = `${JSON.stringify(data, null, 2)}\n`;
  writeFileSync(join(DATA_DIR, 'commands.json'), json);
  writeFileSync(
    join(DATA_DIR, 'commands.js'),
    `// Written by scripts/extract.mjs, same content as data/commands.json. Do not edit by hand.\n` +
      `// Loaded as a classic script so the cheat sheet also works from file://.\n` +
      `window.ARTISAN_DATA = ${JSON.stringify(data)};\n`,
  );
  console.log(`Wrote ${data.commands.length} commands (Laravel ${data.laravel}) to data/commands.json and data/commands.js`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
