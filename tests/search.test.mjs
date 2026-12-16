import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readJson } from './helpers.mjs';

const require = createRequire(import.meta.url);
const Search = require('../js/search.js');
const { commands } = readJson('data/commands.json');

const names = (query, options) => Search.search(commands, query, options).map((command) => command.name);
const first = (query, options) => names(query, options)[0];

test('tokenize lowercases and drops a php artisan prefix', () => {
  assert.deepEqual(Search.tokenize('  PHP artisan Make:Model  Post '), ['make:model', 'post']);
  assert.deepEqual(Search.tokenize('artisan migrate'), ['migrate']);
  assert.deepEqual(Search.tokenize(''), []);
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
