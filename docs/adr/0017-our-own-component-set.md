# 17. Our own component set, as a shadcn registry

Accepted, 30 December 2026

## Context

Pages styled their own buttons, fields and dialogs, so the same thing looked a little different on each page.

## Decision

The components are in `web/src/ui`, built like shadcn/ui: variants with `cva`, `cn` for class names, and Radix underneath. `registry.json` makes the set a shadcn registry, so another project can install from this repository.

## Considered instead

- shadcn's own components. Most of their styles would have to be replaced.

## Consequences

- One place decides how a button looks.
- A new component has to be listed in `registry.json` with everything it imports. A unit test checks it.
- The stork and the word drawings stay out of the registry, because they have [other licences](0018-licences.md).
