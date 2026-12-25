# Dependency review on 25 December 2026

**Open high-severity finding.** The installed dependency tree from `npm ls tar` is node-llama-cpp 3.22.5 → cmake-js 8.0.1 → tar 7.5.24. Local npm advisory metadata and the [GitHub advisory for CVE-2026-140240](https://github.com/advisories/GHSA-7c32-79xj-j3jp) identify a high-severity archive extraction resource-exhaustion issue in versions below 8.0.2. This is one applicable advisory. A fresh complete count is unknown. The separate deprecation of @tinyhttp/content-disposition is not evidence of this issue.

The unauthenticated registry audit failed with ENOTFOUND for registry.npmjs.org in this runner. The cache contained no 8.x tarball. The locked cmake-js requires ^7.5.6. A major override would bypass that compatibility constraint and has not been tested here. The lockfile is unchanged.

On this app the dependency is in the native build tool chain. Keep install scripts disabled, use the locked prebuilt binary with build set to never, and do not accept or extract untrusted archives. The server assembles model bytes from five pinned parts. Neither disabling inference nor these precautions remove the package.

## Release check

Run in a clean branch with registry access. CI also reports the audit independently of tests.

```sh
npm ci
npm audit --audit-level=high
npm ls tar
npm explain tar
npm outdated node-llama-cpp
```

Prefer an upstream release that permits a patched tar. Review the package and lockfile diff, then rerun npm ci, npm audit, npm test, npm run test:contract, npm run test:ai, npm run build and npm run test:docker. Confirm that the resolved archive library is patched and the production image can initialize CPU inference. Record any remaining advisories before release. Avoid a forced major update without those checks.
