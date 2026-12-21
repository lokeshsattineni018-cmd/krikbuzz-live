import { config } from './config/env';
import { start } from './app';
if (process.env.NODE_ENV !== 'production' && require('node:fs').existsSync('.env'))
  process.loadEnvFile();
async function launch() {
  const service = await start(config());
  const stop = () =>
    void service.close().catch(() => {
      process.exitCode = 1;
    });
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
launch().catch((err) => {
  console.error(
    JSON.stringify({
      event: 'startup_failed',
      error: err.message?.startsWith('Check configuration keys') ? err.message : err.name,
    }),
  );
  process.exitCode = 1;
});
