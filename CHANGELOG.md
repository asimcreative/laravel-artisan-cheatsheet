# Changelog

All notable changes to this project are documented in this file.

## 1.0.0 - 2026-12-16

First release.

- Cheat sheet for all 123 visible Artisan commands of a default Laravel 13.47 application, with usage, arguments, options and defaults.
- 181 curated examples for the most used commands. The test suite checks each one against the command definition (the command exists, every option exists, flags take no value, required arguments are present and there are not too many); the examples are not run against a Laravel application.
- Fuzzy search across names, descriptions, options and examples, including shortcut clusters such as `-mcr`.
- Category filters, click-to-copy, dark and light themes, `/` to search, arrow key navigation and deep links via the URL hash.
- Per-category match counts while searching and a print stylesheet.
- Works offline from `file://`; the data ships as both JSON and a classic script.
- `scripts/extract.mjs` to rebuild the data from `php artisan list --format=json`.
- Test suite built on `node:test`.
