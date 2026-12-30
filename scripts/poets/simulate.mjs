import {build} from 'esbuild';
import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('dist-poets',{recursive:true});
await build({entryPoints:['scripts/poets/matches.mjs'],bundle:true,platform:'node',format:'esm',loader:{'.webp':'empty'},define:{'import.meta.glob':'Object'},outfile:'dist-poets/matches.mjs'});
await import('../../dist-poets/matches.mjs');
