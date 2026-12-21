import { fileURLToPath } from 'node:url';
export default {
  poweredByHeader: false,
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
  experimental: { cpus: 2 },
};
