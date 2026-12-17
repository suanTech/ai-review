# ai-review

AI pull request review with Gemini, packaged as a composite GitHub Action.

It reads the pull request diff, asks Gemini (read-only tools) for findings, then:

- posts inline comments labelled with a priority (P1, P2, P3) and a category (Bug, Security, Data, Test, Performance, Maintainability), with one-click suggestion blocks where the fix is local
- writes an "AI review" block into the pull request description with a confidence score, a tally, gaps, key points, an optional Mermaid diagram and a table of important files
- skips anything already commented on, and skips pull requests from forks

## Usage

The action expects the pull request head to be checked out with full history.

```yaml
review:
  runs-on: ubuntu-latest
  permissions:
    contents: read
    pull-requests: write
  steps:
    - uses: actions/checkout@v4
      with:
        ref: ${{ github.event.pull_request.head.sha }}
        fetch-depth: 0
        persist-credentials: false
    - uses: suanTech/ai-review@v1
      with:
        gemini_api_key: ${{ secrets.GEMINI_API_KEY }}
        github_token: ${{ github.token }}
```

For `issue_comment` triggers, check out `refs/pull/<number>/head` instead; the action reads the pull request number from the event.

## Inputs

| Input            | Required | Default                                             | Description                                                       |
| ---------------- | -------- | --------------------------------------------------- | ----------------------------------------------------------------- |
| `gemini_api_key` | yes      |                                                     | Gemini API key from Google AI Studio.                             |
| `github_token`   | yes      |                                                     | Pass `${{ github.token }}`. Needs `pull-requests: write`.         |
| `model`          | no       | `gemini-4-neon`                                     | Gemini model name.                                                |
| `context_path`   | no       | `.github/review-context.md`                         | Optional file in the caller repo, appended to the generic prompt. |
| `exclude`        | no       | lockfiles, `build/**`, `dist/**`, `drizzle/meta/**` | Newline-separated globs left out of the review.                   |
| `max_comments`   | no       | `8`                                                 | Maximum inline comments.                                          |
| `pr_number`      | no       | from the event                                      | Pull request number.                                              |

The context file is where a repository describes its stack and what the reviewer should focus on or ignore.

## One-time setting

This repository is private. For other private repositories to use it, enable access under Settings, Actions, General, Access, "Accessible from repositories owned by the user".

## Development

```sh
pnpm install
pnpm check
```

`pnpm check` runs typecheck, lint, tests and verifies that `dist/post-review.mjs` is up to date. After changing `src/`, run `pnpm build` and commit `dist/`. The action runs the bundle directly, so there is no install step at runtime.
