# CI/CD Publishing Examples

Ready-to-adapt workflows are included under [`examples/ci/`](../examples/ci):

- [`examples/ci/github-actions-publish.yml`](../examples/ci/github-actions-publish.yml) — Windows x64 build publish to `test` channel via PowerShell.
- [`examples/ci/gitlab-ci-publish.yml`](../examples/ci/gitlab-ci-publish.yml) — Linux x64 build publish to `test` channel via Bash.

Best practices:
- Scope `TING_PUBLISHER_TOKEN` strictly to one game and the `test` channel.
- Pass tokens only via stdin or environment variables (never CLI flags).
- Persist one UUID `-request-id` per release across retries for idempotent resumption.
- Promote `test` → `stable` only after explicit verification and human approval.
