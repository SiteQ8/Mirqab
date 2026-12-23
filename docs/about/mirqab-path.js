// The path of the attack. A defense that is ticked ends the attack at its own step, as in the engine of the range.
(function () {
  'use strict';
  var path = document.getElementById('path'), all = function (q) { return Array.prototype.slice.call(path.querySelectorAll(q)); };
  var steps = all('.step'), last = steps.length;
  function walk() {
    var stop = last + 1, spent = 0;
    steps.forEach(function (s) {
      var on = s.querySelectorAll('input:checked'), n = Number(s.getAttribute('data-n'));
      Array.prototype.forEach.call(on, function (i) { spent += Number(i.value); });
      if (on.length && n < stop) stop = n;
    });
    path.querySelector('.spent output').textContent = spent;
    steps.forEach(function (s) {
      var n = Number(s.getAttribute('data-n'));
      s.classList.toggle('dead', n > stop); s.querySelector('.no').hidden = n <= stop; s.querySelector('.yes').hidden = n !== stop;
    });
    all('svg [data-n]').forEach(function (g) { var n = Number(g.getAttribute('data-n')); g.classList.toggle('dead', n > stop || (n === stop && g.classList.contains('after'))); });
    all('input').forEach(function (i) { all('svg [data-d="' + i.getAttribute('data-d') + '"]').forEach(function (g) { g.classList.toggle('on', i.checked); }); });
    path.classList.toggle('held', stop <= last); path.querySelector('.bad-end').hidden = stop <= last; path.querySelector('.good-end').hidden = stop > last;
  }
  path.addEventListener('change', walk); walk();
})();
