# 5. Clean Architecture in the API

Accepted, 29 December 2026

## Context

The grammar rules and the course are the heart of the app, and shouldn't depend on a database or a web framework. Many .NET teams expect this structure.

## Decision

Four projects: Domain, Application, Infrastructure and Api. Domain depends on nothing else.

## Consequences

- The grammar rules are tested without a database or a server.
- Small changes can touch several projects. For an API of this size, that is the price of showing the structure.
