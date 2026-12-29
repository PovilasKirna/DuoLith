# 15. Vibration without a package

Accepted, 29 December 2026

## Context

Buttons should tick under the finger. Android has `navigator.vibrate`. iPhones only tick when a finger flips a switch.

## Decision

`web/src/ui/TapTick.tsx` hides a switch over each button. The idea is from [ios-haptics](https://github.com/tijnjh/ios-haptics).

## Considered instead

- Packages that trigger the tick from a script, such as web-haptics. They stopped working in iOS 26.5.

## Consequences

- It relies on how iPhones behave today, so a new iOS version can break it. The buttons work without it.
