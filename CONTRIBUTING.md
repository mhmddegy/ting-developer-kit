# Contributing to Ting Developer Kit

Thank you for helping improve Ting's open-source developer tools, SDKs, CLI, schemas, plugins, and game engine integrations!

## Important Scope Note

This repository contains **open-source client tools, SDKs, contracts, plugins, and examples** licensed under MIT. The hosted commercial Ting.gg platform (web application, Studio UI, backend APIs, billing, and global delivery infrastructure) is proprietary and maintained in a separate private repository. Changes that require server-side API changes should be discussed in an issue first.

## Local Verification

Use Node.js 22.18+ and Go 1.24+. Install the pinned build compiler before running local checks.

```bash
npm ci --prefix sdk --ignore-scripts
node scripts/verify-all.mjs
```

## Pull Request Guidelines

- Keep changes focused, minimal, and consistent with existing contracts (`/api/v1`, `ting.studio-project.v1`, `ting.widget.v1`).
- Never include credentials (`ting_stu_...`, `ting_pub_...`), private keys, or proprietary game files in PRs, fixtures, or examples.
- Avoid introducing unnecessary runtime dependencies (`@ting-gg/mcp`, `@ting-gg/studio-sdk`, and `ting-publisher` are intentionally zero-dependency).
- Keep public copy free of internal hosted infrastructure details.
- Update relevant documentation and tests alongside code changes.

## Support the Project

Optional project support: [https://ko-fi.com/mhmddegy](https://ko-fi.com/mhmddegy)
