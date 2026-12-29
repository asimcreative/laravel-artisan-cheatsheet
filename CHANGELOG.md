# Changelog

All notable changes to this project are documented in this file.

## Unreleased

- Fixed: pasting a command that starts with `sail artisan`, `./vendor/bin/sail artisan`, `php8.3 artisan` or a `docker compose exec app php artisan` prefix found nothing, because only a leading `php artisan` or `artisan` was removed from the search. Everything up to `artisan` is now dropped in those cases.

## 1.0.1 - 2026-12-21

- Fixed: pasting a command with an option value, such as `php artisan migrate --path=database/migrations` or `queue:work --queue=high,default`, into the search box found nothing, because `--path=...` was compared with the option name as a whole. The value after `=` is now ignored for matching. 54 of the 181 examples on the page could not be found this way; a new test checks that every example finds its own command (except the one that uses a global option).
- Fixed: a pasted command with an option that every command accepts, such as `php artisan migrate --env=testing` or `queue:work -vvv`, found nothing, because `--env`, `-n` and `-v` are not in a command's own option list. They no longer narrow a search that has other words. The test that pastes every example into the search now covers all 181 of them.
- Fixed: a full command with your own argument, such as `php artisan make:model Invoice` or `make:controller Admin/InvoiceController --resource`, found nothing unless the word happened to appear in one of the examples. After the complete name of a command that takes arguments, other words are now treated as values.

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
