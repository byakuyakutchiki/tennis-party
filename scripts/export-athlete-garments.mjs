import {skinBuffers} from '../public/athlete-model.js';
import {writeFileSync} from 'node:fs';
writeFileSync(process.argv[2]??'rest-garments.json',JSON.stringify(skinBuffers({baked:false}).filter(x=>['shirt','shorts'].includes(x.name))));
