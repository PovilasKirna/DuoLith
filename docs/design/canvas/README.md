# The design canvas

Every page as it was designed before it was built, one board per file. They're a copy of the "Gandrius app design" canvas in Claude, which only the owner can open. Git keeps each version, and the canvas can be made again from these files.

- `<Name>.dc.html` is a board. It's plain HTML with the styles in it. The canvas adds the script that shows one state at a time, so in a browser on its own, a board can show all of them at once.
- They're on nine pages: the app, how it teaches, the brand, marketing, emails, the admin panel, the guides, the night of dark mode, and the forests and fields, which aren't built yet.
- `canvas.json` says where each board is, its size and its title.

**Changed a board on the canvas?** Copy the changed files here in the same pull request as the feature. If the two differ, the canvas is right.

The boards are where an idea starts. What the app looks like today is in `web/src/ui/`, and the rules are in the [guidelines](../guidelines.md). If a board says something else, follow the guidelines.
