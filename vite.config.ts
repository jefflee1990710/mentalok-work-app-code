/** @module workcode/build */
import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';

export default defineConfig({
  base:'./',
  build:{license:{fileName:'licenses.txt'}},
  plugins:[{name:'monaco-notices',generateBundle(){
    this.emitFile({type:'asset',fileName:'ThirdPartyNotices.txt',source:readFileSync('node_modules/monaco-editor/ThirdPartyNotices.txt')});
  }}]
});
