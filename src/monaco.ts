/** @module workcode/monaco — local tokenizers only; no language servers or CDN. */
import {editor, languages, Range} from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/editor/browser/coreCommands.js';
import 'monaco-editor/esm/vs/editor/contrib/clipboard/browser/clipboard.js';
import 'monaco-editor/esm/vs/editor/contrib/find/browser/findController.js';
import 'monaco-editor/esm/vs/editor/contrib/bracketMatching/browser/bracketMatching.js';
import 'monaco-editor/esm/vs/editor/contrib/comment/browser/comment.js';
import 'monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/go/go.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/rust/rust.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/java/java.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/csharp/csharp.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/shell/shell.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/sql/sql.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/css/css.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/yaml/yaml.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/xml/xml.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/ini/ini.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/ruby/ruby.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/php/php.contribution.js';
import type {LiveEditor,Preview} from './live.js';

export function mount(node:HTMLElement, changed:(dirty:boolean)=>void, cursor:(s:string)=>void, preview:(p:Preview|null)=>void) {
  const view = editor.create(node,{
    automaticLayout:true, minimap:{enabled:false}, fontSize:14, lineHeight:22, padding:{top:12},
    folding:false, links:false, colorDecorators:false, wordBasedSuggestions:'off', quickSuggestions:false,
    occurrencesHighlight:'off', selectionHighlight:false, scrollBeyondLastLine:false, contextmenu:false,
    theme:matchMedia('(prefers-color-scheme: dark)').matches?'vs-dark':'vs'
  });
  const model = view.getModel()!;
  let name = 'untitled.txt', id = crypto.randomUUID(), saved = model.getAlternativeVersionId();
  const dirty = () => saved !== model.getAlternativeVersionId();
  let baseline='';
  model.onDidChangeContent(()=>{preview(null);changed(dirty());});
  view.onDidChangeCursorPosition(({position:p})=>cursor(`${p.lineNumber}:${p.column}`));
  function rename(filename:string) {
    name = filename;
    const ext = '.'+filename.split('.').pop()!.toLowerCase();
    const language = languages.getLanguages().find(lang=>lang.extensions?.includes(ext))?.id;
    editor.setModelLanguage(model,language ?? (['.json','.jsonc'].includes(ext)?'javascript':'plaintext'));
  }
  const live:LiveEditor = {
    saved:()=>baseline,preview,
    undo(){view.focus();view.trigger('workcode','undo',null);},
    read:()=>({name,text:model.getValue(),revision:`${id}:${model.getVersionId()}`}),
    selection(){
      const range = view.getSelection()!;
      return [model.getOffsetAt(range.getStartPosition()),model.getOffsetAt(range.getEndPosition())];
    },
    goto(lineNumber){view.setPosition({lineNumber,column:1});view.revealLineInCenter(lineNumber);},
    replace(start,end,text){
      const range = Range.fromPositions(model.getPositionAt(start),model.getPositionAt(end));
      view.pushUndoStop();
      view.executeEdits('workcode',[{range,text,forceMoveMarkers:true}]);
      view.pushUndoStop();
    }
  };
  return {live,dirty,view,model,rename,
    theme:(theme:string)=>editor.setTheme(theme==='dark'?'vs-dark':'vs'),
    markSaved(version = model.getAlternativeVersionId(),text=model.getValue()){
      saved=version;baseline=text;preview(null);changed(dirty());
    },
    load(filename:string,text:string){
      id = crypto.randomUUID();
      model.setValue(text);
      rename(filename);
      this.markSaved();
      live.goto(1);
      view.focus();
    }
  };
}
