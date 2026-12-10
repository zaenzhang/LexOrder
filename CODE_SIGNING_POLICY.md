# Code signing policy

This is the code signing policy of **LexOrder** (律迹), the open-source,
local-first legal workspace at <https://github.com/zaenzhang/LexOrder>.

## Status

LexOrder has applied for free Windows code signing for open source projects:

> Free code signing provided by [SignPath.io](https://about.signpath.io/),
> certificate by [SignPath Foundation](https://signpath.org/).

Until the application is accepted and a release note says otherwise, every
published LexOrder installer is **unsigned**. A signed Windows installer shows
*SignPath Foundation* as its publisher. macOS packages are ad-hoc signed only:
they carry no Apple Developer ID and are not notarized. Always compare your
download with the `SHA256SUMS.txt` of the same release; see
[verify a download](docs/verify-downloads.md).

## What is signed

Only artifacts that this repository's own workflow builds from this
repository's source are submitted for signing:

- `lexorder-win-x64-<version>.exe`, the Windows x64 installer, built by
  [`.github/workflows/lexorder-windows.yml`](.github/workflows/lexorder-windows.yml)
  on GitHub-hosted runners.

The bundled OpenCode engine is an open-source component built by its own
pinned, verified pipeline. Its bytes are checked against a pinned manifest at
build time and again at startup, and are not re-signed. Other bundled
third-party components keep the signatures of their own publishers, if any.
See [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES/).

No certificate private key is stored in this repository or in GitHub. The key
stays in SignPath's hardware security module; the workflow only submits a
signing request for an artifact that GitHub built.

## Team roles

- Committers and reviewers: [zaenzhang](https://github.com/zaenzhang).
  Contributions from anyone else arrive as pull requests and are reviewed by a
  committer before they are merged. Build scripts and workflow files are
  reviewed like any other source change.
- Approvers: [zaenzhang](https://github.com/zaenzhang). Every signing request
  for a release is approved manually.

All team members use multi-factor authentication for GitHub and SignPath.

## Release process

1. A committer starts the Windows package workflow for a version from `main`.
2. GitHub-hosted runners build the installer and check that the packaged
   application starts.
3. The workflow submits the unsigned installer to SignPath. SignPath verifies
   that it comes from this repository and this workflow.
4. An approver reviews and approves the signing request.
5. The workflow checks the signature on the returned installer, attaches it to
   the GitHub release and updates that release's `SHA256SUMS.txt`.

The product name in the file metadata is `Lexorder`, and the file version is
the release version.

## Privacy

LexOrder is local-first. It does not transfer information to other networked
systems unless specifically requested by the user or the person installing or
operating it. In particular:

- Matter files, the workspace database and settings stay on the user's
  computer.
- Usage statistics and subscription features inherited from upstream are
  switched off in this distribution
  ([lexorder-flags.ts](packages/types/src/lexorder-flags.ts)).
- Content is sent to an AI model provider only after the user has configured
  that provider and its key, and only for the work the user starts. The
  provider's own privacy terms apply to that content.
- Law data packs are downloaded from the public
  [lexorder-law-data](https://github.com/zaenzhang/lexorder-law-data) releases
  when the user asks for them.
- Connecting to a self-hosted
  [lexorder-platform](https://github.com/zaenzhang/lexorder-platform) server,
  a mail account, a storage service or another connector happens only when the
  user sets it up.

There is no separate LexOrder privacy-policy URL; see [TERMS.md](TERMS.md).

## Reporting a problem

If you believe a signed LexOrder file is malicious, was not built from this
repository, or violates this policy, open an issue at
<https://github.com/zaenzhang/LexOrder/issues> or follow
[SECURITY.md](SECURITY.md). Abuse of the certificate can also be reported to
SignPath Foundation at <https://signpath.org/>.

## Upstream

LexOrder is based on LegalWork. The upstream project's own signing policy,
which describes its maintainers and its Azure certificate, is retained for
provenance at
[docs/upstream-code-signing-policy.md](docs/upstream-code-signing-policy.md).
It does not apply to LexOrder artifacts.
