import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readJson } from './helpers.mjs';

const require = createRequire(import.meta.url);
const Search = require('../js/search.js');
const { commands, globalOptions } = readJson('data/commands.json');

const names = (query, options) => Search.search(commands, query, { globalOptions, ...options }).map((command) => command.name);
const first = (query, options) => names(query, options)[0];

test('tokenize lowercases and drops a php artisan prefix', () => {
  assert.deepEqual(Search.tokenize('  PHP artisan Make:Model  Post '), ['make:model', 'post']);
  assert.deepEqual(Search.tokenize('artisan migrate'), ['migrate']);
  assert.deepEqual(Search.tokenize(''), []);
});

test('tokenize drops Sail, versioned php and container prefixes before artisan', () => {
  assert.deepEqual(Search.tokenize('sail artisan migrate:fresh --seed'), ['migrate:fresh', '--seed']);
  assert.deepEqual(Search.tokenize('./vendor/bin/sail artisan queue:work'), ['queue:work']);
  assert.deepEqual(Search.tokenize('php8.3 artisan route:list'), ['route:list']);
  assert.deepEqual(Search.tokenize('php ./artisan route:list'), ['route:list']);
  assert.deepEqual(Search.tokenize('docker compose exec app php artisan make:model Post'), ['make:model', 'post']);
  assert.deepEqual(Search.tokenize('sail artisan'), []);
  // Plain words that merely contain "artisan" are kept.
  assert.deepEqual(Search.tokenize('make artisan'), ['make', 'artisan']);
});

test('fuzzyScore ranks exact > prefix > word start > substring > subsequence', () => {
  const exact = Search.fuzzyScore('migrate', 'migrate');
  const prefix = Search.fuzzyScore('migr', 'migrate:fresh');
  const wordStart = Search.fuzzyScore('fresh', 'migrate:fresh');
  const substring = Search.fuzzyScore('igrat', 'migrate');
  const fuzzy = Search.fuzzyScore('mgrt', 'migrate');
  assert.ok(exact > prefix && prefix > wordStart && wordStart > substring && substring > fuzzy && fuzzy > 0);
  assert.equal(Search.fuzzyScore('xyz', 'migrate'), 0);
  assert.equal(Search.fuzzyScore('', 'migrate'), 0);
});

test('an exact command name always comes first', () => {
  assert.equal(first('migrate'), 'migrate');
  assert.equal(first('make:model'), 'make:model');
  assert.equal(first('queue:work'), 'queue:work');
  assert.equal(first('db'), 'db');
  assert.equal(first('list'), 'list');
});

test('search is case insensitive and ignores php artisan', () => {
  assert.equal(first('Route:List'), 'route:list');
  assert.equal(first('php artisan route:list'), 'route:list');
});

test('fuzzy queries find the command', () => {
  assert.equal(first('mkmodel'), 'make:model');
  assert.equal(first('mig fresh'), 'migrate:fresh');
  assert.equal(first('qwork'), 'queue:work');
  assert.ok(names('mkctrl').slice(0, 3).includes('make:controller'));
});

test('the part after the namespace matches', () => {
  assert.equal(first('fresh'), 'migrate:fresh');
  assert.equal(first('rollback'), 'migrate:rollback');
  assert.equal(first('tinker'), 'tinker');
});

test('a namespace query lists that namespace first', () => {
  const top = names('cache').slice(0, 3);
  assert.ok(top.every((name) => name.startsWith('cache:')), top.join(', '));
  assert.ok(names('queue').slice(0, 5).every((name) => name.startsWith('queue:')));
});

test('descriptions are searched', () => {
  assert.deepEqual(names('maintenance').slice(0, 2).sort(), ['down', 'up']);
  assert.ok(names('symbolic').includes('storage:link'));
});

test('long options and shortcut clusters match commands that define them', () => {
  const seed = names('--seed');
  assert.ok(seed.includes('migrate') && seed.includes('migrate:fresh') && seed.includes('migrate:refresh'));
  assert.ok(!seed.includes('route:list'));
  assert.deepEqual(names('-mcr'), ['make:model']);
  assert.ok(names('--path').includes('route:list'));
});

test('options with a value, as in --path=..., match the option', () => {
  assert.equal(first('migrate --path=database/migrations/2026_01_01_000000_create_posts_table.php'), 'migrate');
  assert.equal(first('queue:work --queue=high,default'), 'queue:work');
  assert.ok(names('--step=1').includes('migrate'));
  assert.ok(!names('route:list --seed=1').includes('route:list'), 'the option name must still exist');
});

test('options that every command accepts do not hide the command', () => {
  assert.equal(first('php artisan migrate --env=testing'), 'migrate');
  assert.equal(first('migrate --force -n'), 'migrate');
  assert.equal(first('queue:work --tries=3 -vvv'), 'queue:work');
  assert.ok(!names('route:list --seed -v').includes('route:list'), 'other options must still exist');
  // On its own a global option is an ordinary search word.
  assert.ok(names('--env=testing').includes('env:decrypt'));
  assert.ok(names('--env=testing').length < commands.length);
});

test('a full command name with argument values finds the command', () => {
  assert.equal(first('php artisan make:model Invoice'), 'make:model');
  assert.equal(first('make:controller Admin/InvoiceController --resource'), 'make:controller');
  assert.equal(first('cache:forget homepage:v2'), 'cache:forget');
  // The rest still has to fit: unknown options, commands without arguments,
  // and words after a part of a name are matched as before.
  assert.deepEqual(names('make:model Invoice --nope'), []);
  assert.deepEqual(names('migrate:fresh zzzzqqq'), []);
  assert.deepEqual(names('make zzzzqqq'), []);
  assert.equal(first('db seed'), 'db:seed');
});

test('every example finds its own command when pasted into search', () => {
  const examples = readJson('data/examples.json');
  let checked = 0;
  for (const [name, list] of Object.entries(examples)) {
    for (const example of list) {
      assert.ok(names(`php artisan ${example.cmd}`).includes(name), `"${example.cmd}" does not find ${name}`);
      checked += 1;
    }
  }
  assert.ok(checked > 180, `only ${checked} examples checked`);
});

test('all tokens must match', () => {
  assert.equal(first('queue work'), 'queue:work');
  assert.deepEqual(names('queue zzzzqqq'), []);
  assert.deepEqual(names('zzzzqqq'), []);
});

test('category filter limits results', () => {
  const queue = names('', { category: 'queue' });
  assert.ok(queue.length > 5);
  assert.ok(Search.search(commands, '', { category: 'queue' }).every((command) => command.category === 'queue'));
  assert.ok(!names('work', { category: 'queue' }).includes('schedule:work'));
  assert.equal(names('', { category: 'all' }).length, commands.length);
});

test('an empty query keeps every command in the original order', () => {
  assert.deepEqual(names(''), commands.map((command) => command.name));
  assert.deepEqual(names('   '), commands.map((command) => command.name));
});

test('search does not mutate the input', () => {
  const before = commands.map((command) => command.name);
  Search.search(commands, 'cache');
  assert.deepEqual(commands.map((command) => command.name), before);
});

test('highlightRanges returns merged character ranges', () => {
  assert.deepEqual(Search.highlightRanges('make:model', 'model'), [[5, 10]]);
  assert.deepEqual(Search.highlightRanges('make:model', 'mkmodel'), [[0, 1], [2, 3], [5, 10]]);
  assert.deepEqual(Search.highlightRanges('queue:work', 'queue work'), [[0, 5], [6, 10]]);
  assert.deepEqual(Search.highlightRanges('migrate', '--seed'), []);
  assert.deepEqual(Search.highlightRanges('migrate', ''), []);
});
