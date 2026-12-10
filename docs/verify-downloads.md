# Verify a Lexorder download

Obtain the Lexorder installer and `SHA256SUMS` for the **same release** from the project maintainer's release channel. This repository does not configure a public installer destination. Do not compare a Lexorder installer against an upstream LegalWork release checksum.

Compare the installer's SHA256 with the entry for its exact filename in that release's list. The release maintainer must generate checksums from the final distributed files, after any platform signing.

On macOS, run `shasum -a 256 "PATH_TO_INSTALLER"`. On Linux, use
`sha256sum "PATH_TO_INSTALLER"`. On Windows PowerShell, use
`Get-FileHash "PATH_TO_INSTALLER" -Algorithm SHA256`. Replace `PATH_TO_INSTALLER`
with your downloaded file's path.

A checksum verifies that a download matches that checksum list; it does not establish a publisher's identity. The local Lexorder packaging command produces an unsigned package. Check the actual release notes and artifact before relying on signing or notarization.

For an installed macOS copy using the default application name, inspect it with:

```sh
codesign --verify --deep --strict "/Applications/Lexorder.app"
spctl --assess --type execute --verbose=2 "/Applications/Lexorder.app"
codesign --display --verbose=2 "/Applications/Lexorder.app"
```

If the maintainer supplied a development or renamed build, use that application's actual path. Compare the displayed certificate identity and Team ID with the maintainer's verified information for that release. A failed check is not evidence that a package was signed. No upstream signing identity is asserted for Lexorder.

See the [LexOrder code signing policy](../CODE_SIGNING_POLICY.md) and [distribution and signing status](lexorder/brand-and-distribution.md). A signed Windows installer shows SignPath Foundation as its publisher; check it with `Get-AuthenticodeSignature "PATH_TO_INSTALLER"`. The [upstream signing policy](upstream-code-signing-policy.md) is retained as provenance.
