/* Runs before the front page is drawn. A learner's browser gets the app there instead, without seeing the front page
   first. Google and our emails lead there too, with something for the app to read in the address. */
(() => {
  // A finished page shows its buttons before they work. It does what was pressed meanwhile as soon as they do.
  addEventListener('click', ({ target }) => {
    window.lastPressed = target.closest('button') ?? window.lastPressed;
  });

  // The link to the guides is for learners too.
  if (location.pathname !== '/' || location.hash === '#guides') return;
  const asks = new URLSearchParams(location.search);
  const hasStarted = () => {
    try {
      if (localStorage.getItem('lt-course-1')) return true; // From the first version of the app.
      const { start, lessonsDone, partsDone } = JSON.parse(localStorage.getItem('gandrius-progress') ?? '{}');
      return !!start || Object.keys({ ...lessonsDone, ...partsDone }).length > 0;
    } catch {
      return false; // Then the app wouldn't find anything either.
    }
  };
  // An old link to a level, such as /#level-3.
  const isOldLink = /^#(level|klase)-/.test(location.hash);
  if (isOldLink || asks.has('sign-in') || asks.has('email') || hasStarted())
    document.documentElement.dataset.app = '';
})();
