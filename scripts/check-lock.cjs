// Fails if a required package is absent from the lockfile or any copy has a wrong version.
const fs = require('node:fs');
const path = require('node:path');
const dir = process.argv[2] ?? 'backend';
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const pkg = read('package.json');
const lock = read('package-lock.json');

const exact = { ...pkg.dependencies, ...pkg.devDependencies, multer: '2.5.0', 'deepmerge-ts': '8.0.2', effect: '3.22.1', '@prisma/config': '6.19.3' };
const minimum = { 'path-to-regexp': '8.4.0', 'file-type': '21.3.2' };
const num = (v) => v.split('.').map(Number);
const atLeast = (v, min) => {
  if (!/^\d+\.\d+\.\d+$/.test(v)) return false;
  const [a, b, c] = num(v), [x, y, z] = num(min);
  return a === x && (b > y || (b === y && c >= z)); // same major line only
};

const errors = [];
if (lock.lockfileVersion !== 3) errors.push(`lockfileVersion is ${lock.lockfileVersion}`);
for (const [name, want] of [...Object.entries(exact), ...Object.entries(minimum)]) {
  const copies = Object.entries(lock.packages ?? {}).filter(([p]) => p === `node_modules/${name}` || p.endsWith(`/node_modules/${name}`));
  if (!copies.length) errors.push(`${name}: MISSING from lockfile`);
  for (const [p, { version }] of copies) {
    const ok = name in minimum ? atLeast(version, want) : version === want;
    console.log(`${ok ? 'ok  ' : 'BAD '} ${p} ${version} (need ${name in minimum ? '>=' : ''}${want})`);
    if (!ok) errors.push(`${p}: ${version}`);
  }
}
if (errors.length) { console.error('Lockfile check FAILED:\n' + errors.join('\n')); process.exit(1); }
console.log('Lockfile check passed (versions only; run npm audit for vulnerabilities).');
