# ai-review

AI pull request review with Gemini, packaged as a composite GitHub Action.

It reads the pull request diff, asks Gemini (read-only tools) for findings, then:

- posts inline comments labelled with a priority (P1, P2, P3) and a category (Bug, Security, Data, Test, Performance, Maintainability), with one-click suggestion blocks where the fix is local
- writes an "AI review" block into the pull request description with a confidence score, a tally, gaps, key points, an optional Mermaid diagram and a table of important files
- skips anything already commented on, and skips pull requests from forks
- skips pull requests whose diff is over `max_diff_lines`, and says so in the description instead
- writes a cost line to the job summary and the log: requests, tool calls, input tokens (cached and uncached), output tokens and an estimated USD cost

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

| Input                           | Required | Default                                             | Description                                                                                                     |
| ------------------------------- | -------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `gemini_api_key`                | yes      |                                                     | Gemini API key from Google AI Studio.                                                                           |
| `github_token`                  | yes      |                                                     | Pass `${{ github.token }}`. Needs `pull-requests: write`.                                                       |
| `model`                         | no       | `gemini-4-neon`                                     | Gemini model name.                                                                                              |
| `context_path`                  | no       | `.github/review-context.md`                         | Optional file in the caller repo, appended to the generic prompt.                                               |
| `exclude`                       | no       | lockfiles, `build/**`, `dist/**`, `drizzle/meta/**` | Newline-separated globs left out of the review.                                                                 |
| `max_comments`                  | no       | `8`                                                 | Maximum inline comments.                                                                                        |
| `pr_number`                     | no       | from the event                                      | Pull request number.                                                                                            |
| `max_diff_lines`                | no       | `1500`                                              | Largest diff reviewed, in changed lines (added plus removed) after `exclude`. Larger pull requests are skipped. |
| `input_cost_per_million`        | no       | `3`                                                 | USD per million uncached input tokens, for the cost estimate.                                                   |
| `cached_input_cost_per_million` | no       | `0.30`                                              | USD per million cached input tokens, for the cost estimate.                                                     |
| `output_cost_per_million`       | no       | `15`                                                | USD per million output tokens (candidates plus thoughts), for the cost estimate.                                |

The context file is where a repository describes its stack and what the reviewer should focus on or ignore.

## Keeping reviews cheap

The full diff goes into the prompt, so the model does not have to fetch it (a diff over about 80 KB is left in `.review/pr.diff` for it to read instead, because the prompt is passed as a single command-line argument). The model only has `read_file`, is told to read just the files the diff touches and the files those import directly, and has at most 8 turns. Diffs over `max_diff_lines` are not sent to Gemini at all. The cost estimate is only as good as the rates, so set the three `*_cost_per_million` inputs to match your model's pricing.

## One-time setting

This repository is private. For other private repositories to use it, enable access under Settings, Actions, General, Access, "Accessible from repositories owned by the user".

## Releases

Every push to `main` that passes CI is tagged with a CalVer version, `YYYY.MM.DD.N` (UTC, `N` counts that day's releases), and published as a GitHub Release. The `v1` tag moves to each new release automatically, so `suanTech/ai-review@v1` always tracks the latest. To avoid updates, pin an exact tag such as `suanTech/ai-review@2026.12.21.1`. A commit message containing `BREAKING` or `[no-v1]` is released but leaves `v1` where it is.

## Development

```sh
pnpm install
pnpm check
```

`pnpm check` runs typecheck, lint, tests and verifies that `dist/post-review.mjs` is up to date. After changing `src/`, run `pnpm build` and commit `dist/`. The action runs the bundle directly, so there is no install step at runtime.
