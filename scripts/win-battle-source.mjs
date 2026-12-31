import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {verifyReferenceBuild} from './reference-build.mjs';

const languages = {
  zhUrl: ['lang-zh-Hans.js','96a2d3afcfb5af5a67ea128d6b31c345ee6e154f3a71e48833f116ab229328a2'],
  enUrl: ['lang-en.js','8b39ffd93a877db75b06087c51befa37e19ecfe26de68097fd15b8e49cc23b51']
};

// Verify bytes and provenance before evaluating the offline bundle.
export function battleSource(cacheDir){
  const read=file=>readFileSync(join(cacheDir,file));
  const manifest=JSON.parse(read('manifest.json'));
  if(!manifest.build||!manifest.appUrl)throw Error('Missing battle manifest fields');
  const identity=verifyReferenceBuild(read('app.js'),manifest);
  if(identity.version==='0.6.40')for(const [key,[file,digest]] of Object.entries(languages)){
    const name=file.slice(0,-3);
    if(manifest[key]!==`https://pokecatch-online.app/bundle/${name}.${digest.slice(0,10)}.js`||
       createHash('sha256').update(read(file)).digest('hex')!==digest)
      throw Error('Battle language mismatch: '+file);
  }
  return identity;
}
