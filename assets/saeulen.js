/* Füllt alle .saeulen-Container mit den neun farbigen Säulen (reine Dekoration). */
(function () {
  var farben = ['gelb', 'braun', 'lila', 'blau', 'rot', 'petrol', 'oliv', 'gruen', 'lachs'];
  var hoehen = [45, 62, 82, 72, 58, 76, 100, 88, 78];
  document.querySelectorAll('.saeulen').forEach(function (box) {
    if (box.children.length) return;
    farben.forEach(function (f, i) {
      var s = document.createElement('i');
      s.style.cssText = '--c:var(--' + f + ');height:' + hoehen[i] + '%;--v:' + (-i * 0.4).toFixed(1) + 's';
      box.appendChild(s);
    });
  });
})();
