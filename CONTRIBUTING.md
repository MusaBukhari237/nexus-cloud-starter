# Contributing

Pull requests are welcome. This repo is intentionally small and beginner-friendly.

## Basics

1. Fork the repository and branch from `main` (or the default branch in use).
2. Keep scope focused when possible: preferably one concern per pull request, unless commits are mechanically linked.
3. Run `pnpm run lint` and `pnpm run typecheck` before you push when your change touches TypeScript or React.
4. If you add configuration or behavior that affects deployments, reflect it in [README.md](README.md), [.env.example](.env.example), and any relevant docs under [docs/](docs/).

## Coding style

- Match existing naming and Tailwind conventions in adjacent files.
- Prefer clear, readable code over abstraction you only use once.

## Releases and versioning

This template does not prescribe a versioning policy. Repository maintainers decide whether to tag releases independently.

