# Laravel Artisan Cheat Sheet: every built-in Artisan command, searchable

Laravel Artisan Cheat Sheet is a free, open-source reference for Laravel developers that lists **every built-in Artisan command** of a fresh Laravel 13 application, with arguments, options and copy-ready examples. Plain HTML, CSS and JavaScript: no build step, no dependencies, and it works offline. Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev).

**Live demo:** https://asimcreative.github.io/laravel-artisan-cheatsheet/ · Run it locally: `git clone https://github.com/asimcreative/laravel-artisan-cheatsheet.git`, then open `index.html`

[![CI](https://github.com/asimcreative/laravel-artisan-cheatsheet/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/laravel-artisan-cheatsheet/actions/workflows/ci.yml)

![Laravel Artisan Cheat Sheet searching for "migrate", with category filters and command cards](assets/screenshot.png)

## Features

- **All 123 visible commands** of a default Laravel 13.47 app, read from `php artisan list --format=json`, including `tinker`, `pail` and `test`, which ship with the skeleton as packages.
- **Curated examples** for the commands you use every day (`make:model -mcr`, `migrate:fresh --seed`, `queue:work` flags, `schedule:work`, `optimize`, `route:list --path`, `tinker --execute` and many more). Every example is checked against the command definition by the test suite.
- **Instant fuzzy search** across names, descriptions, options and examples. `mkmodel` finds `make:model`, `fresh` finds `migrate:fresh`, `--seed` lists every command with a `--seed` option and `-mcr` finds the command that accepts all three shortcuts.
- **Category filters:** Make, Migrate, Database, Queue, Schedule, Cache & Optimize, App, Install & Publish and Console. While you search, each filter shows how many matches it holds.
- **Click to copy** any command or example, with the `php artisan` prefix included.
- **Full reference** for each command: usage line, arguments, options, shortcuts and defaults, plus the global options every command accepts.
- **Dark and light themes.** It follows your system setting and remembers your choice.
- **Keyboard first:** press `/` to search, use the arrow keys to move through results.
- **Deep links** to a command, a search or a category.
- **Printable:** print the page (or a filtered view such as `#cat=queue`) for a two-column paper cheat sheet.
- **Works offline:** open `index.html` straight from disk. The data is also shipped as a classic script, so nothing has to be fetched.

## FAQ

### How many Artisan commands does Laravel 13 have?

A fresh Laravel 13.47 application has 123 visible Artisan commands, including `tinker`, `pail` and `test`, which ship with the skeleton as packages. The cheat sheet lists all of them, read from `php artisan list --format=json`.

### How do I create a model with a migration and a controller?

Run `php artisan make:model Post -mcr` for a model, a migration and a resource controller. Use `-mfs` for a migration, factory and seeder, or `--all` to also create a policy and form requests.

### How do I reset the database and run the seeders?

Run `php artisan migrate:fresh --seed`. It drops every table, runs all migrations from scratch and then seeds the database, so only use it where losing the data is fine.

### Does it work offline?

Yes. The command data ships as a plain script (`data/commands.js`), so you can open `index.html` straight from disk without a server or an internet connection.

### Can I use it for a newer Laravel release?

Yes. Run `node scripts/extract.mjs --app=<path>` against a fresh Laravel application to rebuild the data, then `npm test` (see [Regenerate it for a newer Laravel release](#regenerate-it-for-a-newer-laravel-release)).

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus the search box |
| `↑` `↓` | Move through the results while the search box has focus |
| `Enter` | Open the highlighted result (or the first one) |
| `Esc` | Clear the search, press again to leave the box |

## Deep links

| Link | Opens |
| --- | --- |
| `#make:model` | The `make:model` card with its options expanded |
| `#q=rollback` | The results for "rollback" |
| `#cat=queue` | Only the queue commands |
| `#q=work&cat=queue` | A search inside one category |

The address bar updates while you search, so you can copy the URL and share it.

## Run it locally

```bash
git clone https://github.com/asimcreative/laravel-artisan-cheatsheet.git
cd laravel-artisan-cheatsheet
```

Then open `index.html` in your browser. To serve it over HTTP instead (the clipboard API prefers a secure context such as `localhost`):

```bash
npm run serve   # php -S localhost:8080
```

## Where the data comes from

`data/commands.json` is produced by `scripts/extract.mjs` from the JSON output of `php artisan list --format=json` in a new Laravel application:

- Hidden commands (`_complete`, `invoke-serialized-closure`, `event:generate`, `schedule:finish`) are skipped.
- Options that every command shares (`--help`, `--quiet`, `--verbose`, `--env` and so on) are listed once under `globalOptions` instead of on every command.
- Console formatting tags such as `<info>` are stripped from descriptions.
- Curated examples from `data/examples.json` are merged into the matching commands.

The same data is written to `data/commands.js` as `window.ARTISAN_DATA`, which is what the page loads.

### Regenerate it for a newer Laravel release

```bash
composer create-project laravel/laravel artisan-source
node scripts/extract.mjs --app=artisan-source
npm test
```

You can also pass a saved file or pipe the output in:

```bash
php artisan list --format=json > artisan-list.json
node scripts/extract.mjs artisan-list.json

php artisan list --format=json | node scripts/extract.mjs -
```

Run the extract against a **fresh** application. Commands from packages you installed yourself would otherwise end up in the cheat sheet.

## Adding or fixing an example

1. Edit `data/examples.json`. Keys are command names and each example has a `cmd` (without the `php artisan` prefix) and a short `description` with no trailing period.
2. Run `npm run extract -- --app=<path-to-a-fresh-laravel-app>` (or pass a saved `artisan-list.json`) to merge it into `data/commands.json` and `data/commands.js`.
3. Run `npm test`. The suite fails if an example uses a command or option that does not exist, passes a value to a flag, leaves out a required argument or adds too many.

Only add commands and options you have checked in a real Laravel application.

## Tests

```bash
npm test
```

Uses the built-in Node.js test runner (Node 22 or newer), no packages to install. The tests cover:

- the shape of `data/commands.json` (fields, types, categories, sorting, no hidden commands, no repeated global options) and that `data/commands.js` holds the same data
- every curated example: it must sit under the right command and only use options and arguments that exist
- search ranking, fuzzy matching, option and shortcut matching, category filters and highlighting
- the extract transform, using a small fixture
- the page itself: all local assets exist, nothing is loaded from the network, and scripts load in the right order

## Deploy to GitHub Pages

The site is the repository root, so no build is needed: in the repository settings open **Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`. The `.nojekyll` file makes Pages serve the files as they are.

## Project structure

```
index.html            page markup
css/styles.css        dark and light themes
js/search.js          fuzzy search (browser global and CommonJS module)
js/app.js             rendering, filters, deep links, copy, shortcuts
data/commands.json    command data
data/commands.js      the same data as a script, for file:// use
data/examples.json    curated examples, merged by the extract script
scripts/extract.mjs   rebuilds the data from `php artisan list --format=json`
tests/                node:test suites
```

## License

MIT. See [LICENSE](LICENSE).

This project is not affiliated with or endorsed by Laravel.

---

Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev).
