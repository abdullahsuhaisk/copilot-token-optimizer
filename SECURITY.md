# Security Policy

## Supported versions

Only the latest release on the
[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=abdullahsuhaisik.token-saver-mcp)
receives security fixes. Please update before reporting.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Report it privately through GitHub instead:
[**Report a vulnerability**](https://github.com/abdullahsuhaisk/copilot-token-optimizer/security/advisories/new)
(repository **Security** tab → **Report a vulnerability**).

Include the extension version, your VS Code version and operating system, and
the smallest input or steps that reproduce the problem. Replace any real
secrets in your example with fake values of the same shape.

This is a single-maintainer project, so reports are handled on a best-effort
basis. You will get an answer in the advisory thread, and a fix is released as
a new version with a note in the [CHANGELOG](CHANGELOG.md).

## What counts as a vulnerability here

The extension's security promises are:

- **Workspace confinement** — `read_file_optimized` never returns a file
  outside the workspace root, including through `..` paths, absolute paths and
  symbolic links.
- **Redaction** — secrets, private keys, IP and MAC addresses and e-mail
  addresses in a supported format are masked before the text reaches the
  model.
- **No payload logging** — the MCP server never writes payload text to its
  logs or to the statistics file.
- **Availability** — no input makes the MCP server hang (for example a
  regular expression that takes super-linear time).

A way to break any of these is a vulnerability. A value the redactor does not
recognize yet (a new token format, for example) is usually a feature request
and can be reported as a normal issue, without the real secret.

Vulnerabilities in dependencies are tracked by Dependabot; report them here
only if this extension actually exposes them.
