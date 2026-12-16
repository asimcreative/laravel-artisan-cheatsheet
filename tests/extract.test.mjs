import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categorize, stripTags, transform } from '../scripts/extract.mjs';

const globalOptions = {
  help: { name: '--help', shortcut: '-h', accept_value: false, is_value_required: false, is_multiple: false, description: 'Display help for the given command. When no command is given display help for the <info>list</info> command', default: false },
  env: { name: '--env', shortcut: '', accept_value: true, is_value_required: false, is_multiple: false, description: 'The environment the command should run under', default: null },
};

const raw = {
  application: { name: 'Laravel Framework', version: '13.0.0' },
  commands: [
    {
      name: 'list',
      description: 'List commands',
      usage: ['list [--raw] [--] [<namespace>]'],
      help: 'List commands',
      hidden: false,
      definition: {
        arguments: { namespace: { name: 'namespace', is_required: false, is_array: false, description: 'The namespace name', default: null } },
        options: {
          raw: { name: '--raw', shortcut: '', accept_value: false, is_value_required: false, is_multiple: false, description: 'To output raw command list', default: false },
          ...globalOptions,
        },
      },
    },
    {
      name: 'env:encrypt',
      description: 'Encrypt an environment file',
      usage: ['env:encrypt [--key [KEY]] [--env [ENV]]'],
      help: 'Encrypt an environment file',
      hidden: false,
      definition: {
        arguments: [],
        options: {
          key: { name: '--key', shortcut: '', accept_value: true, is_value_required: false, is_multiple: false, description: 'The encryption key', default: null },
          ...globalOptions,
        },
      },
    },
    {
      name: 'schedule:finish',
      description: 'Handle the completion of a scheduled command',
      usage: ['schedule:finish <id>'],
      help: '',
      hidden: true,
      definition: { arguments: [], options: { ...globalOptions } },
    },
    {
      name: 'db:show',
      description: 'Display information about the given database',
      usage: ['db:show [--counts]'],
      help: 'Shows the <comment>tables</comment> of a database',
      hidden: false,
      definition: {
        arguments: [],
        options: {
          counts: { name: '--counts', shortcut: '', accept_value: false, is_value_required: false, is_multiple: false, description: 'Show the table row count <bg=red;options=bold> Note: This can be slow </>', default: false },
          ...globalOptions,
        },
      },
    },
  ],
};

test('categorize maps namespaces and special names', () => {
  assert.equal(categorize('make:model'), 'make');
  assert.equal(categorize('migrate'), 'migrate');
  assert.equal(categorize('schema:dump'), 'migrate');
  assert.equal(categorize('model:prune'), 'db');
  assert.equal(categorize('route:list'), 'cache');
  assert.equal(categorize('optimize'), 'cache');
  assert.equal(categorize('config:publish'), 'publish');
  assert.equal(categorize('serve'), 'app');
  assert.equal(categorize('help'), 'console');
});

test('stripTags removes console formatting', () => {
  assert.equal(stripTags('Display help for the <info>list</info> command'), 'Display help for the list command');
  assert.equal(stripTags('Count <bg=red;options=bold> Note: slow </>'), 'Count Note: slow');
  assert.equal(stripTags(null), '');
});

test('transform drops hidden commands and sorts the rest', () => {
  const data = transform(raw);
  assert.deepEqual(data.commands.map((command) => command.name), ['db:show', 'env:encrypt', 'list']);
  assert.equal(data.laravel, '13.0.0');
});

test('transform lists global options once and keeps own options', () => {
  const data = transform(raw);
  assert.deepEqual(data.globalOptions.map((option) => option.name), ['--help', '--env']);
  const list = data.commands.find((command) => command.name === 'list');
  assert.deepEqual(list.options.map((option) => option.name), ['--raw']);
  // env:encrypt declares its own --env, which must survive.
  const encrypt = data.commands.find((command) => command.name === 'env:encrypt');
  assert.deepEqual(encrypt.options.map((option) => option.name), ['--key', '--env']);
});

test('transform normalises options, arguments and help', () => {
  const data = transform(raw, { 'db:show': [{ cmd: 'db:show --counts', description: 'With counts' }] });
  const show = data.commands.find((command) => command.name === 'db:show');
  assert.deepEqual(show.options[0], {
    name: '--counts', shortcut: null, acceptValue: false, valueRequired: false, multiple: false,
    description: 'Show the table row count Note: This can be slow', default: null,
  });
  assert.equal(show.help, 'Shows the tables of a database');
  assert.equal(show.usage, 'php artisan db:show [--counts]');
  assert.deepEqual(show.examples, [{ cmd: 'db:show --counts', description: 'With counts' }]);
  const list = data.commands.find((command) => command.name === 'list');
  assert.equal(list.source, 'symfony/console');
  assert.equal(list.help, undefined, 'help equal to the description is dropped');
  assert.deepEqual(list.arguments, [{ name: 'namespace', required: false, array: false, description: 'The namespace name', default: null }]);
});
