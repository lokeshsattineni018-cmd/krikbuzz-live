# Dependency review on 25 December 2026

**Resolved on revision b617b8e.** On 25 December 2026 the Mac installation and the separate online npm audit both reported zero vulnerabilities. The results apply to the audited lockfile and registry data available at that time.

## Original registry result for revision 2ae4114

The operator's npm audit and `npm audit fix --dry-run` both reported one high-severity dependency. npm listed multiple advisories for tar ≤8.0.1. The dry run reported no package changes. The chain was node-llama-cpp 3.22.5 → cmake-js 8.0.1 → tar 7.5.24. See the [GitHub advisory](https://github.com/advisories/GHSA-7c32-79xj-j3jp) and its 8.0.2 fix. The deprecation of @tinyhttp/content-disposition is a separate issue.

## Targeted update

cmake-js 8.0.1 specifies ^7.5.6, which excludes the fixed major version. The root [npm override](https://docs.npmjs.com/cli/v11/configuring-npm/package-json#overrides) selects tar 8.2.1 only under cmake-js. The lockfile pins the registry integrity digest and drops the five unused dependencies of tar 7. The project uses Node 24. No model, native binary or cmake-js version changed.

This override crosses a major version. The model uses a prebuilt binary with native builds disabled. The additional test exercises the actual cmake-js downloader with a local archive, simulated HTTP response, checksum, directory stripping and header filtering. Keep install scripts disabled. Remove the override when a tested upstream dependency supports patched tar directly.

## Verification

The operator installed 144 packages and npm audited 145 including the project. `npm ls tar` showed node-llama-cpp 3.22.5 → cmake-js 8.0.1 → tar 8.2.1 overridden. The header extraction regression passed. The full TCP suite passed 73 tests with zero failures and one skipped Redis test. The separate real Qwen check and build passed. The @tinyhttp/content-disposition deprecation notice remains.

An independent offline installation using the cached package reproduced the dependency tree and extraction result. The paired-stream suite with local Qwen also passed 73 tests and skipped Redis. The five contract tests passed separately. The runner had no registry access, so the online audit evidence comes from the Mac terminal output.

## Recheck before release

Run in a clean checkout with registry access. Confirm that npm ls shows tar 8.2.1 under cmake-js, that the audit clears the high finding, and that the extraction and local inference checks pass.

```sh
npm ci
npm ls tar
npm audit --audit-level=high
node --test tests/build-dependency.test.mjs
npm test
npm run test:contract
npm run test:ai
npm run build
npm run test:docker
```

If any check fails, keep the earlier release separate and record the error. The registry audit also runs as an independent CI job.
