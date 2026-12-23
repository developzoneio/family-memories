// What the scripts of the speed tests share. run.sh sets the variables.
import { createRequire } from 'node:module';
import process from 'node:process';

// The browser of the frontend's own tests, so this folder needs no packages
const require = createRequire(
  new URL('../../src/frontend/package.json', import.meta.url),
);

export const { chromium } = require('@playwright/test');

export const COOKIE = '__Host-family-memories';

export function setting(name) {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(
      `${name} is not set. Start this through tests/speed/run.sh.`,
    );
  }

  return value;
}
