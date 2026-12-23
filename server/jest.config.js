'use strict';

const shared = { testEnvironment: 'node', rootDir: __dirname, setupFiles: ['./tests/env.js'] };

module.exports = {
  projects: [
    { ...shared, displayName: 'unit', testMatch: ['<rootDir>/tests/unit/**/*.test.js'] },
    {
      ...shared, displayName: 'integration', testMatch: ['<rootDir>/tests/integration/**/*.test.js'],
      globalSetup: './tests/global-setup.js',
    },
  ],
};
