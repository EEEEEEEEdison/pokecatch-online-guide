import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { verifyReferenceBuild } from './reference-build.mjs';

const target = {
  version: '0.6.26', build: '289ea66b06',
  sha256: 'c2ff35abc47c852f00fb3233e79e9e4648ee45a4e54d2f880c50e55350f5a1b8'
};

test('claimed build and digest cannot authenticate a fabricated bundle', () => {
  assert.throws(() => verifyReferenceBuild(target.sha256, target), /Unknown reference build/);
});

const app = new URL('../../cache/app.js', import.meta.url);
test('offline bundle must match the engine, manifest and full digest', { skip: !existsSync(app) }, async () => {
  const { createEngine } = await import('../../sim/core/engine.mjs');
  const { g, manifest } = await createEngine({ autoUpdate: false });
  const bytes = readFileSync(app);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const expected = { version: g.CONFIG.VERSION, build: manifest.build, sha256 };
  if (expected.version === target.version || expected.build === target.build) {
    assert.deepEqual(expected, target);
  }
  assert.deepEqual(verifyReferenceBuild(bytes), expected);
  assert.deepEqual(verifyReferenceBuild(bytes.toString('utf8'), expected), expected);
  const other = expected.build === target.build ? { version: '0.6.247', build: 'c3fc96bd86' } : target;
  assert.throws(() => verifyReferenceBuild(bytes, { ...expected, version: other.version }), /version mismatch/);
  assert.throws(() => verifyReferenceBuild(bytes, { ...expected, build: other.build }), /build mismatch/);
  const forged = sha256.slice(0, -1) + (sha256.endsWith('0') ? '1' : '0');
  assert.throws(() => verifyReferenceBuild(bytes, { ...expected, sha256: forged }), /SHA-256 mismatch/);
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => verifyReferenceBuild(bytes, expected), /Unknown reference build/);
});
