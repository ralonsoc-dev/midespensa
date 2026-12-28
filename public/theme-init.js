// Aplica el tema antes de pintar para evitar un destello. La lógica completa está en ThemeService.
(function () {
  var preference = null;
  try {
    preference = localStorage.getItem('midespensa.theme');
  } catch (e) {
    // Almacenamiento no disponible: se usa el tema del sistema.
  }
  var dark =
    preference === 'dark' ||
    (preference !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
