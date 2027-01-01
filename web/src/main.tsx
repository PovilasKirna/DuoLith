import './styles.css';

/* Only what this page needs is loaded: visitors of a finished page don't wait for the lessons. */

const root = document.getElementById('root');
if (!root) throw new Error('No #root element');
// first-look.js, at the top of the page, has seen that this browser needs the app here.
const wantsApp = 'app' in document.documentElement.dataset;
// The build has finished some pages already. While we work on the site there are none, but the app has no guides.
const isFinished = root.hasChildNodes() || /^\/guides(\/|$)/.test(location.pathname);
if (isFinished && !wantsApp) void import('./site/showPage').then(({ showPage }) => showPage(root));
else void import('./showApp').then(({ showApp }) => showApp(root));
