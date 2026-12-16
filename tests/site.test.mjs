import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readText } from './helpers.mjs';

const html = readText('index.html');

test('every local asset referenced by index.html exists', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
  const local = refs.filter((ref) => !/^(https?:|mailto:|#)/.test(ref));
  assert.ok(local.length >= 4);
  for (const ref of local) assert.ok(existsSync(join(ROOT, ref)), `missing ${ref}`);
});

test('works offline: no external scripts, styles or fonts', () => {
  assert.doesNotMatch(html, /<script[^>]+src="https?:/);
  assert.doesNotMatch(html, /<link[^>]+rel="stylesheet"[^>]+href="https?:/);
  assert.doesNotMatch(readText('css/styles.css'), /@import|url\(\s*["']?https?:/);
});

test('data loads as a classic script before the app', () => {
  const data = html.indexOf('src="data/commands.js"');
  const search = html.indexOf('src="js/search.js"');
  const app = html.indexOf('src="js/app.js"');
  assert.ok(data !== -1 && search !== -1 && app !== -1);
  assert.ok(data < search && search < app);
  assert.doesNotMatch(html, /type="module"/);
});

test('footer credit and search shortcut hint are present', () => {
  assert.match(html, /Built by <a href="https:\/\/www\.asimsaleem\.dev">Muhammad Asim Saleem<\/a>/);
  assert.match(html, /<kbd>\/<\/kbd>/);
});
