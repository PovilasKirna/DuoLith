# 3. Tailwind, Motion and Radix for the interface

Accepted, 29 December 2026

## Context

The design has its own colours, sizes and movement. Dialogs and menus have to work with a keyboard and a screen reader.

## Decision

A Tailwind theme with our own colours and sizes, Motion for animation, and Radix for dialogs and menus.

## Consequences

- The look is ours, and Radix handles focus and keyboard behaviour.
- Radix covers only its own parts. The rest of each page needs its own accessibility checks, which the browser tests don't have yet.
