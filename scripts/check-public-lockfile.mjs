import { readFileSync } from 'node:fs';

const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
const packages = Object.entries(lock.packages ?? {}).filter(([path]) => path !== '');
const nonPublic = packages.filter(([, pkg]) =>
  pkg.resolved && !pkg.resolved.startsWith('https://registry.npmjs.org/'),
);

if (nonPublic.length > 0) {
  console.error(`package-lock.json has ${nonPublic.length} package(s) outside https://registry.npmjs.org/.`);
  process.exit(1);
}

console.log('package-lock.json uses only the public npm registry.');
