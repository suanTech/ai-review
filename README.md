# ai-review

AI pull request review with Gemini, packaged as a composite GitHub Action.

It reads the pull request diff, asks Gemini once for findings, then:

- posts inline comments labelled with a priority (P1, P2, P3) and a category (Bug, Security, Data, Test, Performance, Maintainability), with one-click suggestion blocks where the fix is local
- writes an "AI review" block into the pull request description with a confidence score, a tally, gaps, key points, an optional Mermaid diagram and a table of important files
- skips anything already commented on, and skips pull requests from forks
- skips pull requests whose code diff is over `max_diff_lines` (tests, fixtures, snapshots, lockfiles and generated files do not count), and says so in the description instead; the owner can override with `/review force`
- submits a verdict (approve, request changes or comment) and shows it as a "Verdict" line in the description block
- reacts so progress is visible: 👀 when it starts, then 👍 (approve), 🎉 (comment), 👎 (changes requested) or 😕 (failed). Skipped runs (too large, fork, nothing to review) add nothing. The reactions go on the triggering comment for `issue_comment` events and on the pull request otherwise, and the 👀 stays
- writes a cost line to the job summary and the log: input tokens (cached and uncached), output tokens and an estimated USD cost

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

| Input                           | Required | Default                                                             | Description                                                                                                     |
| ------------------------------- | -------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `gemini_api_key`                | yes      |                                                                     | Gemini API key from Google AI Studio.                                                                           |
| `github_token`                  | yes      |                                                                     | Pass `${{ github.token }}`. Needs `pull-requests: write`, which also covers the reactions.                      |
| `dry_run`                       | no       | `false`                                                             | Generate and validate only. No GitHub writes. Gemini usage is still billed.                                     |
| `model`                         | no       | `gemini-4-neon`                                                     | Gemini model name.                                                                                              |
| `context_path`                  | no       | `.github/review-context.md`                                         | Optional file in the caller repo, appended to the generic prompt.                                               |
| `exclude`                       | no       | lockfiles, `build/**`, `dist/**`, `drizzle/meta/**`                 | Newline-separated globs left out of the review.                                                                 |
| `count_exclude`                 | no       | tests, fixtures, snapshots, lockfiles, `dist/**`, `drizzle/meta/**` | Newline-separated globs left out of the `max_diff_lines` count but still reviewed.                              |
| `max_comments`                  | no       | `8`                                                                 | Maximum inline comments.                                                                                        |
| `pr_number`                     | no       | from the event                                                      | Pull request number.                                                                                            |
| `max_diff_lines`                | no       | `1500`                                                              | Largest diff reviewed, in changed lines (added plus removed) after `exclude`. Larger pull requests are skipped. |
| `request_changes_on`            | no       | `P1`                                                                | Lowest priority that makes the review request changes (`P1`, `P2` or `P3`).                                     |
| `approve_min_confidence`        | no       | `4`                                                                 | Lowest confidence (1 to 5) at which a review with no findings and no gaps approves.                             |
| `input_cost_per_million`        | no       | `3`                                                                 | USD per million uncached input tokens, for the cost estimate.                                                   |
| `cached_input_cost_per_million` | no       | `0.30`                                                              | USD per million cached input tokens, for the cost estimate.                                                     |
| `output_cost_per_million`       | no       | `15`                                                                | USD per million output tokens (candidates plus thoughts), for the cost estimate.                                |

The default `count_exclude` is `**/*.spec.*`, `**/*.test.*`, `**/__tests__/**`, `**/fixtures/**`, `**/*.snap`, `**/drizzle/meta/**`, `**/dist/**`, `**/*.lock` and `**/pnpm-lock.yaml`. The "too large" note in the description reports both the counted lines and the total.

The context file is where a repository describes its stack and what the reviewer should focus on or ignore.

## Reactions and permissions

Reactions are added with `gh api` and never fail the job: each step is `continue-on-error` and errors are swallowed. The final reaction runs even when earlier steps fail. The 👀 is kept so the history stays visible.

Reactions on a comment (`POST /repos/{repo}/issues/comments/{id}/reactions`) and on a pull request (`POST /repos/{repo}/issues/{number}/reactions`) accept either `issues: write` or `pull-requests: write` per GitHub's REST docs, so the `pull-requests: write` the review already needs is enough and `issues: write` is not required. If a reaction does not appear, the step swallowed a permission error; check that the token has `pull-requests: write`.

## Verdicts

- Any finding at or above `request_changes_on` (default: any P1) gives `REQUEST_CHANGES`.
- Otherwise, no findings, no reported gaps and confidence of at least `approve_min_confidence` (default 4) gives `APPROVE`.
- Everything else (only lower-priority findings, low confidence or gaps) gives `COMMENT`.

GitHub has no 💬 reaction, so a comment verdict adds 🎉 after the 👀. When a newer verdict is better than the bot's earlier `CHANGES_REQUESTED` review, that review is dismissed with "Superseded by a newer AI review on <sha>". Only reviews by `github-actions[bot]` are ever dismissed, never a human's.

Approving requires Settings, Actions, General, Workflow permissions, "Allow GitHub Actions to create and approve pull requests". Without it, the approval is posted as a comment (the description still says "Verdict: Approve") and the log prints a notice naming the setting. It never fails the job.

Verdicts only block merging when branch protection requires pull request reviews. Dismissing needs `pull-requests: write`.

## /review force

On an `issue_comment` event, a comment whose trimmed body is exactly `/review force` skips the size gate for that run and prints a notice that the limit was bypassed. It is honoured only when the commenter is the repository owner or has `admin`, `maintain` or `write` access (checked with `gh api repos/{repo}/collaborators/{user}/permission`). Anyone else gets the normal gate. The calling workflow must still let `/review force` through its own trigger filter (for example `startsWith(github.event.comment.body, '/review')`).

## Keeping reviews cheap

Gemini receives one request with eight lines of context per diff hunk, existing inline comments and optional project context. The model cannot browse files. The serialized request is capped at 128 KiB, even with `/review force`. Gemini 4 Neon uses low thinking effort. Output is capped at 8,192 tokens including thinking. A blocked, truncated or invalid response stops the run without a retry or a verdict.

The estimate uses Gemini usage metadata, including cached and thinking tokens. Set the three `*_cost_per_million` inputs to match your pricing.

## Development

```sh
pnpm install
pnpm check
```

`pnpm check` runs typecheck, lint, tests and verifies that the bundles in `dist/` are up to date. After changing `src/`, run `pnpm build` and commit `dist/`. The action runs the bundle directly, so there is no install step at runtime.
