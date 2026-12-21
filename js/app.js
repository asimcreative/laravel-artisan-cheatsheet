/* Laravel Artisan Cheat Sheet: rendering, filters, deep links and shortcuts. */
(function () {
  'use strict';

  var data = window.ARTISAN_DATA;
  var Search = window.ArtisanSearch;
  if (!data || !Search) return;

  var commands = data.commands;
  var byName = {};
  commands.forEach(function (command) {
    byName[command.name] = command;
  });

  var categoryLabels = {};
  data.categories.forEach(function (category) {
    categoryLabels[category.id] = category.label;
  });

  var els = {
    search: document.getElementById('search'),
    chips: document.getElementById('categories'),
    results: document.getElementById('results'),
    globals: document.getElementById('global-options'),
    meta: document.getElementById('meta'),
    toast: document.getElementById('toast'),
    themeToggle: document.getElementById('theme-toggle'),
  };

  var state = { query: '', category: 'all', active: -1 };
  var visible = [];

  var COPY_ICON =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  var CHECK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

  /* Helpers */

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function highlight(text, query) {
    if (!query) return escapeHtml(text);
    var ranges = Search.highlightRanges(text, query);
    if (!ranges.length) return escapeHtml(text);
    var out = '';
    var cursor = 0;
    ranges.forEach(function (range) {
      out += escapeHtml(text.slice(cursor, range[0]));
      out += '<mark>' + escapeHtml(text.slice(range[0], range[1])) + '</mark>';
      cursor = range[1];
    });
    return out + escapeHtml(text.slice(cursor));
  }

  // Wraps each word of a command so lines only break between words, never at
  // the dash of an option such as --string.
  function commandHtml(text) {
    return text
      .split(' ')
      .map(function (word) {
        return '<span class="word">' + escapeHtml(word) + '</span>';
      })
      .join(' ');
  }

  function plural(count, word) {
    return count + ' ' + word + (count === 1 ? '' : 's');
  }

  function cardId(name) {
    return 'cmd-' + name.replace(/[^a-z0-9-]/gi, '-');
  }

  function copyButton(text, label) {
    return (
      '<button class="copy-button" type="button" data-copy="' + escapeHtml(text) + '" ' +
      'aria-label="' + escapeHtml(label || 'Copy ' + text) + '" title="Copy">' + COPY_ICON + '</button>'
    );
  }

  function formatOption(option) {
    var value = option.name.slice(2).toUpperCase();
    var text = option.shortcut ? '<span class="short">' + escapeHtml(option.shortcut.split('|').join(', ')) + '</span>, ' : '';
    text += escapeHtml(option.name);
    if (option.acceptValue) text += escapeHtml(option.valueRequired ? '=' + value : '[=' + value + ']');
    return text;
  }

  function formatDefault(value) {
    if (value === null || value === undefined) return '';
    return 'default: ' + (typeof value === 'string' ? '"' + value + '"' : JSON.stringify(value));
  }

  /* Rendering */

  // Chip counts follow the current search, so you can see which category
  // holds the matches before switching to it.
  function renderChips() {
    var pool = state.query.trim() ? Search.search(commands, state.query, { globalOptions: data.globalOptions }) : commands;
    var counts = { all: pool.length };
    pool.forEach(function (command) {
      counts[command.category] = (counts[command.category] || 0) + 1;
    });
    var items = [{ id: 'all', label: 'All' }].concat(data.categories);
    els.chips.innerHTML = items
      .map(function (category) {
        return (
          '<button class="chip' + (counts[category.id] ? '' : ' is-empty') + '" type="button" data-category="' + category.id + '" aria-pressed="' +
          (state.category === category.id) + '"' + (category.description ? ' title="' + escapeHtml(category.description) + '"' : '') + '>' +
          escapeHtml(category.label) + ' <span class="chip-count">' + (counts[category.id] || 0) + '</span></button>'
        );
      })
      .join('');
  }

  function renderExamples(command) {
    if (!command.examples || !command.examples.length) return '';
    return (
      '<ul class="examples">' +
      command.examples
        .map(function (example) {
          var full = 'php artisan ' + example.cmd;
          return (
            '<li class="example"><div class="example-line"><code><span class="prompt">$ </span>' + commandHtml(full) + '</code>' +
            copyButton(full) + '</div><p class="example-desc">' + escapeHtml(example.description) + '</p></li>'
          );
        })
        .join('') +
      '</ul>'
    );
  }

  function renderDetails(command, open) {
    var parts = ['usage'];
    if (command.arguments.length) parts.push(plural(command.arguments.length, 'argument'));
    if (command.options.length) parts.push(plural(command.options.length, 'option'));
    var summary = parts.join(', ');
    summary = summary.charAt(0).toUpperCase() + summary.slice(1);

    var body = '<p class="label">Usage</p><pre class="usage">' + commandHtml(command.usage) + '</pre>';
    if (command.help) body += '<p class="label">Help</p><p class="help-text">' + escapeHtml(command.help) + '</p>';

    if (command.arguments.length) {
      body +=
        '<p class="label">Arguments</p><table class="params"><tbody>' +
        command.arguments
          .map(function (argument) {
            var meta = [argument.required ? 'required' : 'optional'];
            if (argument.array) meta.push('multiple');
            var def = formatDefault(argument.default);
            if (def) meta.push(def);
            return (
              '<tr><td>&lt;' + escapeHtml(argument.name) + '&gt;</td><td class="param-desc">' + escapeHtml(argument.description) +
              '<span class="param-meta">' + escapeHtml(meta.join(' · ')) + '</span></td></tr>'
            );
          })
          .join('') +
        '</tbody></table>';
    }

    if (command.options.length) {
      body +=
        '<p class="label">Options</p><table class="params"><tbody>' +
        command.options
          .map(function (option) {
            var meta = [];
            if (option.multiple) meta.push('multiple values');
            var def = formatDefault(option.default);
            if (def) meta.push(def);
            return (
              '<tr><td>' + formatOption(option) + '</td><td class="param-desc">' + escapeHtml(option.description) +
              (meta.length ? '<span class="param-meta">' + escapeHtml(meta.join(' · ')) + '</span>' : '') + '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table>';
    }

    return (
      '<details class="details"' + (open ? ' open' : '') + '><summary>' + escapeHtml(summary) + '</summary>' +
      '<div class="details-body">' + body + '</div></details>'
    );
  }

  function renderCard(command, query) {
    var base = 'php artisan ' + command.name;
    return (
      '<article class="card" id="' + cardId(command.name) + '" data-name="' + escapeHtml(command.name) + '">' +
      '<div class="card-head"><h3 class="card-name"><a href="#' + escapeHtml(command.name) + '" title="Link to this command">' +
      highlight(command.name, query) + '</a>' +
      (command.source ? '<span class="badge" title="Provided by this package">' + escapeHtml(command.source) + '</span>' : '') +
      '</h3>' + copyButton(base) + '</div>' +
      '<p class="card-desc">' + escapeHtml(command.description) + '</p>' +
      renderExamples(command) +
      renderDetails(command, false) +
      '</article>'
    );
  }

  function render() {
    visible = Search.search(commands, state.query, { category: state.category, globalOptions: data.globalOptions });
    state.active = -1;
    var query = state.query.trim();
    var html = '';

    if (!visible.length) {
      html = '<p class="empty">No command matches <strong>' + escapeHtml(query) + '</strong>' +
        (state.category !== 'all' ? ' in ' + escapeHtml(categoryLabels[state.category]) : '') + '. Try fewer words or another category.</p>';
    } else if (query) {
      html =
        '<p class="result-summary">' + plural(visible.length, 'command') + (visible.length === 1 ? ' matches' : ' match') + ' <strong>' + escapeHtml(query) + '</strong>. ' +
        'Use <kbd>&uarr;</kbd> <kbd>&darr;</kbd> and <kbd>Enter</kbd> to open one.</p>' +
        '<div class="grid">' + visible.map(function (command) { return renderCard(command, query); }).join('') + '</div>';
    } else {
      // No query: group by category in the order of the category list.
      data.categories.forEach(function (category) {
        var group = visible.filter(function (command) {
          return command.category === category.id;
        });
        if (!group.length) return;
        html +=
          '<h2 class="group-title" id="cat-' + category.id + '">' + escapeHtml(category.label) +
          ' <small>' + escapeHtml(category.description) + '</small></h2>' +
          '<div class="grid">' + group.map(function (command) { return renderCard(command, ''); }).join('') + '</div>';
      });
    }

    els.results.innerHTML = html;
    renderChips();
  }

  function renderGlobals() {
    els.globals.innerHTML =
      '<div class="global-card"><h2 id="global-title">Global options</h2>' +
      '<p>Every command accepts these options in addition to its own.</p>' +
      '<table class="params"><tbody>' +
      data.globalOptions
        .map(function (option) {
          return '<tr><td>' + formatOption(option) + '</td><td class="param-desc">' + escapeHtml(option.description) + '</td></tr>';
        })
        .join('') +
      '</tbody></table></div>';
  }

  /* Deep links: #make:model, #q=rollback, #cat=queue, #q=work&cat=queue */

  function parseHash() {
    var hash = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (!hash) return {};
    if (byName[hash]) return { command: hash };
    var result = {};
    hash.split('&').forEach(function (pair) {
      var index = pair.indexOf('=');
      if (index === -1) return;
      var key = pair.slice(0, index);
      var value = pair.slice(index + 1);
      if (key === 'q') result.query = value;
      if (key === 'cat' && (value === 'all' || categoryLabels[value])) result.category = value;
    });
    return result;
  }

  function writeHash() {
    var parts = [];
    if (state.query.trim()) parts.push('q=' + encodeURIComponent(state.query.trim()));
    if (state.category !== 'all') parts.push('cat=' + state.category);
    var url = location.pathname + location.search + (parts.length ? '#' + parts.join('&') : '');
    try {
      history.replaceState(null, '', url);
    } catch (e) {
      // Some browsers block replaceState on file:// URLs. Deep links still work on load.
    }
  }

  function openCommand(name, smooth) {
    var command = byName[name];
    if (!command) return;
    var shown = visible.some(function (item) {
      return item.name === name;
    });
    if (!shown) {
      state.query = '';
      state.category = 'all';
      els.search.value = '';
      render();
    }
    var card = document.getElementById(cardId(name));
    if (!card) return;
    Array.prototype.forEach.call(document.querySelectorAll('.card.is-target'), function (el) {
      el.classList.remove('is-target');
    });
    card.classList.add('is-target');
    var details = card.querySelector('details');
    if (details) details.open = true;
    card.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
    document.title = 'php artisan ' + name + ' | Laravel Artisan Cheat Sheet';
  }

  function applyHash(event) {
    var parsed = parseHash();
    if (parsed.command) {
      openCommand(parsed.command, Boolean(event));
      return;
    }
    document.title = 'Laravel Artisan Cheat Sheet: every built-in command, searchable';
    state.query = parsed.query || '';
    state.category = parsed.category || 'all';
    els.search.value = state.query;
    render();
  }

  /* Copy to clipboard */

  var toastTimer;
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 1600);
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  function copyText(text, button) {
    var done = function () {
      showToast('Copied: ' + text);
      if (button) {
        button.classList.add('is-copied');
        button.innerHTML = CHECK_ICON;
        setTimeout(function () {
          button.classList.remove('is-copied');
          button.innerHTML = COPY_ICON;
        }, 1200);
      }
    };
    var fail = function () {
      showToast('Press Ctrl+C to copy');
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () {
        if (fallbackCopy(text)) done();
        else fail();
      });
    } else if (fallbackCopy(text)) {
      done();
    } else {
      fail();
    }
  }

  /* Keyboard navigation */

  function setActive(index) {
    var cards = els.results.querySelectorAll('.card');
    if (!cards.length) return;
    if (index < 0) index = 0;
    if (index >= cards.length) index = cards.length - 1;
    Array.prototype.forEach.call(cards, function (card) {
      card.classList.remove('is-active');
    });
    state.active = index;
    cards[index].classList.add('is-active');
    cards[index].scrollIntoView({ block: 'nearest' });
  }

  function isTyping(target) {
    return target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
  }

  /* Theme */

  function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f5faf8' : '#030807');
    try {
      localStorage.setItem('artisan-theme', theme);
    } catch (e) {}
  }

  /* Events */

  var writeTimer;
  els.search.addEventListener('input', function () {
    state.query = els.search.value;
    render();
    clearTimeout(writeTimer);
    writeTimer = setTimeout(writeHash, 250);
  });

  els.search.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(state.active + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(state.active - 1);
    } else if (event.key === 'Enter') {
      var target = visible[state.active >= 0 ? state.active : 0];
      if (target) {
        event.preventDefault();
        // Setting the same hash again fires no hashchange, so open it directly.
        if (decodeURIComponent(location.hash.slice(1)) === target.name) openCommand(target.name, true);
        else location.hash = target.name;
      }
    } else if (event.key === 'Escape') {
      if (els.search.value) {
        els.search.value = '';
        state.query = '';
        render();
        writeHash();
      } else {
        els.search.blur();
      }
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === '/' && !isTyping(event.target) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      els.search.focus();
      els.search.select();
    }
  });

  els.chips.addEventListener('click', function (event) {
    var chip = event.target.closest('[data-category]');
    if (!chip) return;
    state.category = chip.getAttribute('data-category');
    render();
    writeHash();
  });

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-copy]');
    if (button) {
      copyText(button.getAttribute('data-copy'), button);
      return;
    }
    // Clicking the link of the command that is already in the hash: no
    // hashchange fires, so open it directly.
    var link = event.target.closest('.card-name a');
    if (link && link.getAttribute('href') === location.hash) {
      event.preventDefault();
      openCommand(decodeURIComponent(location.hash.slice(1)), true);
    }
  });

  els.themeToggle.addEventListener('click', function () {
    setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
  });

  window.addEventListener('hashchange', applyHash);

  /* Boot */

  els.meta.textContent = 'Laravel ' + data.laravel + ' · ' + commands.length + ' commands';
  renderGlobals();
  applyHash();
})();
