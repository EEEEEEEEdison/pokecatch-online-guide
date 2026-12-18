import { createHash } from 'node:crypto';

// The version alone does not identify the Mega Raid rewards.
const references = [
  {
    version: '0.6.245', build: '293b5bb7e4',
    sha256: 'c9ec8e40412167bd6f3612986f3a731c07fc3675cab1ab9c7845dbc0a9d51258'
  },
  {
    version: '0.6.247', build: 'c3fc96bd86',
    sha256: 'f62bce8f3018c1f487ab814b31eec93289ce42dfe7df10678ab6a69c46b8dcaf'
  },
  {
    version: '0.6.26', build: '289ea66b06',
    sha256: 'c2ff35abc47c852f00fb3233e79e9e4648ee45a4e54d2f880c50e55350f5a1b8'
  }
];

export function verifyReferenceBuild(appSrc, { version, build, sha256: expectedSha256 } = {}) {
  const sha256 = createHash('sha256').update(appSrc).digest('hex');
  const ref = references.find(entry => entry.sha256 === sha256);
  if (!ref) throw new Error(`Unknown reference build: SHA-256 ${sha256}`);
  if (version !== undefined && version !== ref.version) {
    throw new Error(`Reference version mismatch: expected ${ref.version}, got ${version}`);
  }
  if (build !== undefined && build !== ref.build) {
    throw new Error(`Reference build mismatch: expected ${ref.build}, got ${build}`);
  }
  if (expectedSha256 !== undefined && expectedSha256 !== sha256) {
    throw new Error('Reference SHA-256 mismatch');
  }
  return { ...ref };
}
