# 23. The build writes the public pages as finished HTML

Accepted, 31 December 2026

## Context

The site is one empty page that the browser fills in ([0002](0002-react-single-page-app.md)). That's fine for lessons. The front page and the guides are for people who don't have Gandrius yet: they come from a search, which reads little of an empty page, and they leave if nothing shows for seconds. They need the exercises, the voice and the look of the app, but not the whole course.

## Decision

- The build renders these pages with React and writes them as HTML, each with its own title and description. In the browser, React takes over the same page, so the exercise works.
- They load a few lines and numbers from the course, in `web/src/content/site.json`, and never wait for the API.
- Every other address gets `app.html`, which is empty until the app has loaded, and asks search engines not to list it.
- `/` is both the front page and the way into the app. `first-look.js` looks for progress in the browser before anything is drawn, and then the app opens there. If only the server remembers a learner, the front page asks it and gives way to the app.

## Considered instead

- **A framework that renders on a server.** A server to run and pay for, for five pages that change with a deployment.
- **A site of its own for these pages.** Two looks to keep the same, and the exercise built twice.
- **The app at an address of its own, such as `/app`.** Then `/` needs no script. But every saved link, every installed icon and the links in the emails would go through a redirect.

## Consequences

- These pages can be read without JavaScript, and show before any script has loaded.
- Their buttons show before they work. `first-look.js` keeps what was pressed last, and the page does it once it can.
- What they show must render without a browser: no `window` while rendering. A test does that for every page.
- The numbers on the front page are those of the last build. After a release of the course, they wait for the next one.
- `vercel.json` and the preview server both have the rule for `app.html`. The browser tests run on the second.
