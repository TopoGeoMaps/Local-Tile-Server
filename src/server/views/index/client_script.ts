'use strict';

// This is server-rendered-only (no hydration/bundler), so interactivity is
// wired up here via plain DOM listeners against data-* attributes rather
// than React's onClick/onInput (which renderToStaticMarkup can't serialize).
export const CLIENT_SCRIPT = `
  function toggle_link(id, link) {
    var el = document.getElementById(id);
    var s = el.style;
    if (s.display == 'none') {
      s.display = 'inline-block';
    } else if (el.value == link) {
      s.display = 'none';
    }
    el.value = link;
    el.setSelectionRange(0, el.value.length);
  }

  function filter() {
    var filter = document.getElementById('filter').value.toLowerCase();
    var items = document.getElementsByClassName('item');
    for (var i = 0; i < items.length; i++) {
        var item = items[i];
        var dataName = item.getAttribute('data-name')?.toLowerCase() ?? '';
        var dataIdentifier = item.getAttribute('data-id')?.toLowerCase() ?? '';
        item.hidden = !(dataName.indexOf(filter) > -1 || dataIdentifier.indexOf(filter) > -1);
    }
  }

  document.getElementById('filter').addEventListener('input', filter);
  document.querySelectorAll('.toggle-link').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      toggle_link(el.getAttribute('data-toggle-target'), el.getAttribute('data-toggle-link'));
    });
  });
`;
