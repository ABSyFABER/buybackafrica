import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  accountId: 'a31f1e51e753041493bf23a41b91d110',
  worker: {
    name: 'buybackafrica',
    compatibilityDate: '2026-12-16',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: './src/index.js',
    assets: {
      htmlHandling: 'auto-trailing-slash',
      notFoundHandling: 'none',
      runWorkerFirst: ['/api/*'],
    },
    observability: {
      enabled: true,
      logs: {
        enabled: true,
        headSamplingRate: 1,
        invocationLogs: true,
      },
      traces: {
        enabled: true,
        headSamplingRate: 1,
      },
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({
        id: '818efb15-71d5-46c4-952e-5da053878138',
        name: 'buybackafrica-db',
      }),
      APP_ORIGIN: bindings.text('https://buybackafrica.buildandprotect.workers.dev'),
      SUPPORT_EMAIL: bindings.text('buybackafrica@proton.me'),
    },
  },
});
