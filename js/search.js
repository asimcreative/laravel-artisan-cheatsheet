/*
 * Search for the Artisan cheat sheet.
 *
 * Plain script with no dependencies: in the browser it exposes
 * window.ArtisanSearch, in Node it is a CommonJS module (used by the tests).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.ArtisanSearch = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BOUNDARY = /[\s:_\-./\\]/;

  function normalize(text) {
    return String(text == null ? '' : text).toLowerCase().trim();
  }

  // What people type in front of "artisan": php, php8.3, sail, ./vendor/bin/sail.
  var LAUNCHER = /^(php[\d.]*|(.*\/)?sail)$/;

  /**
   * Splits a query into tokens and drops the start of a pasted command up to
   * "artisan": "php artisan", "sail artisan", "docker compose exec app php artisan".
   */
  function tokenize(query) {
    var tokens = normalize(query).split(/\s+/).filter(Boolean);
    var limit = Math.min(tokens.length, 8);
    for (var i = 0; i < limit; i++) {
      if ((tokens[i] === 'artisan' || tokens[i] === './artisan') && (i === 0 || LAUNCHER.test(tokens[i - 1]))) {
        return tokens.slice(i + 1);
      }
    }
    return tokens;
  }

  /**
   * Scores how well `needle` matches `haystack` (both lowercase).
   * Returns 0 when it does not match at all.
   *   exact > prefix > prefix of a word > substring > fuzzy subsequence
   */
  function fuzzyScore(needle, haystack) {
    if (!needle) return 0;
    if (needle === haystack) return 1000;
    if (haystack.indexOf(needle) === 0) return 800 - Math.min(haystack.length - needle.length, 100);

    var index = haystack.indexOf(needle);
    while (index > 0) {
      if (BOUNDARY.test(haystack.charAt(index - 1))) return 600 - Math.min(index, 100);
      index = haystack.indexOf(needle, index + 1);
    }
    index = haystack.indexOf(needle);
    if (index > 0) return 400 - Math.min(index, 100);

    // Fuzzy: every character of the needle must appear in order. Characters
    // that follow each other or start a word are rewarded.
    if (needle.length < 2) return 0;
    var score = 0;
    var last = -1;
    var streak = 0;
    for (var i = 0; i < needle.length; i++) {
      var position = haystack.indexOf(needle.charAt(i), last + 1);
      if (position === -1) return 0;
      if (position === last + 1) {
        streak += 1;
        score += 5 + streak * 3;
      } else {
        streak = 0;
        score += 1;
      }
      if (position === 0 || BOUNDARY.test(haystack.charAt(position - 1))) score += 8;
      last = position;
    }
    var spread = last + 1 - needle.length;
    score -= Math.min(spread, 40);
    return Math.max(1, Math.min(score, 300));
  }

  /** "--path=database/migrations" -> "--path": match the option, ignore the value. */
  function optionName(token) {
    var equals = token.indexOf('=');
    return token.slice(0, 2) === '--' && equals > 2 ? token.slice(0, equals) : token;
  }

  function optionMatches(command, token) {
    var options = command.options || [];
    token = optionName(token);
    // "-mcr": a cluster of single letter shortcuts, all of which must exist.
    if (/^-[a-z]{2,}$/i.test(token)) {
      var letters = token.slice(1).split('');
      var all = letters.every(function (letter) {
        return options.some(function (option) {
          return option.shortcut && option.shortcut.split('|').indexOf('-' + letter) !== -1;
        });
      });
      if (all) return 500;
    }
    var best = 0;
    for (var i = 0; i < options.length; i++) {
      var option = options[i];
      var name = option.name.toLowerCase();
      if (token === name) return 700;
      if (option.shortcut && option.shortcut.toLowerCase().split('|').indexOf(token) !== -1) return 650;
      if (token.length > 2 && name.indexOf(token) === 0) best = Math.max(best, 450);
    }
    return best;
  }

  /** Best score of a single token against one command. */
  function scoreToken(command, token) {
    if (token.charAt(0) === '-') return optionMatches(command, token);

    var name = command.name.toLowerCase();
    var best = fuzzyScore(token, name) * 3;

    // Also match the part after the namespace, so "fresh" finds migrate:fresh.
    var colon = name.indexOf(':');
    if (colon !== -1) best = Math.max(best, fuzzyScore(token, name.slice(colon + 1)) * 2.2);

    if (token.length >= 2) {
      var description = normalize(command.description);
      var hit = description.indexOf(token);
      if (hit !== -1) {
        var wordStart = hit === 0 || BOUNDARY.test(description.charAt(hit - 1));
        best = Math.max(best, wordStart ? 260 : 120);
      }
      var options = command.options || [];
      for (var i = 0; i < options.length; i++) {
        if (options[i].name.toLowerCase().indexOf(token) !== -1) {
          best = Math.max(best, 90);
          break;
        }
      }
      var examples = command.examples || [];
      for (var j = 0; j < examples.length; j++) {
        if (normalize(examples[j].cmd).indexOf(token) !== -1 || normalize(examples[j].description).indexOf(token) !== -1) {
          best = Math.max(best, 70);
          break;
        }
      }
    }
    return best;
  }

  /**
   * Total score of a query against a command, 0 when any token fails to match.
   */
  function scoreCommand(command, query) {
    var tokens = Array.isArray(query) ? query : tokenize(query);
    if (!tokens.length) return 0;
    // "make:model Invoice": after the full name of a command that takes
    // arguments, other words are values, which no text on the card has to match.
    var takesValues = tokens[0] === command.name.toLowerCase() && (command.arguments || []).length > 0;
    var total = 0;
    for (var i = 0; i < tokens.length; i++) {
      var score = scoreToken(command, tokens[i]);
      if (score <= 0 && takesValues && tokens[i].charAt(0) !== '-') continue;
      if (score <= 0) return 0;
      total += score;
    }
    // A query typed exactly like the full command name always wins.
    if (tokens.join(' ') === command.name.toLowerCase()) total += 5000;
    return total;
  }

  /** True for an option every command accepts, such as --env=testing, -n or -vvv. */
  function isGlobalOption(token, globalOptions) {
    var name = optionName(token);
    return globalOptions.some(function (option) {
      return name === option.name.toLowerCase() || (option.shortcut || '').toLowerCase().split('|').indexOf(name) !== -1;
    });
  }

  /**
   * Filters and ranks commands.
   *   options.category       limit to one category id ("all" or empty for every category)
   *   options.globalOptions  options every command accepts; next to other
   *                          words they do not narrow the search
   * An empty query keeps the original order.
   */
  function search(commands, query, options) {
    var category = options && options.category;
    var pool = commands.filter(function (command) {
      return !category || category === 'all' || command.category === category;
    });
    var tokens = tokenize(query);
    var globalOptions = (options && options.globalOptions) || [];
    var specific = tokens.filter(function (token) {
      return token.charAt(0) !== '-' || !isGlobalOption(token, globalOptions);
    });
    if (specific.length) tokens = specific;
    if (!tokens.length) return pool.slice();

    return pool
      .map(function (command) {
        return { command: command, score: scoreCommand(command, tokens) };
      })
      .filter(function (entry) {
        return entry.score > 0;
      })
      .sort(function (a, b) {
        return b.score - a.score || a.command.name.localeCompare(b.command.name);
      })
      .map(function (entry) {
        return entry.command;
      });
  }

  /**
   * Character ranges of `text` matched by the query, for highlighting.
   * Returns a sorted, merged list of [start, end) pairs.
   */
  function highlightRanges(text, query) {
    var lower = normalize(text);
    var ranges = [];
    tokenize(query).forEach(function (token) {
      if (token.charAt(0) === '-') return;
      var index = lower.indexOf(token);
      if (index !== -1) {
        ranges.push([index, index + token.length]);
        return;
      }
      var last = -1;
      var found = [];
      for (var i = 0; i < token.length; i++) {
        var position = lower.indexOf(token.charAt(i), last + 1);
        if (position === -1) return;
        found.push([position, position + 1]);
        last = position;
      }
      ranges = ranges.concat(found);
    });
    ranges.sort(function (a, b) {
      return a[0] - b[0];
    });
    var merged = [];
    ranges.forEach(function (range) {
      var previous = merged[merged.length - 1];
      if (previous && range[0] <= previous[1]) previous[1] = Math.max(previous[1], range[1]);
      else merged.push([range[0], range[1]]);
    });
    return merged;
  }

  return {
    tokenize: tokenize,
    fuzzyScore: fuzzyScore,
    scoreCommand: scoreCommand,
    search: search,
    highlightRanges: highlightRanges,
  };
});
