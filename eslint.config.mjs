import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createConfig } from '@tracegh/config/eslint';

export default createConfig({
  rootDir: dirname(fileURLToPath(import.meta.url)),
  webDir: 'apps/web',
});
