'use client';
/** @module workcode/diff — bounded local comparison in a read-only Monaco model. */
import {useEffect,useRef,useState} from 'react';
import {editor,Range} from 'monaco-editor/esm/vs/editor/editor.api.js';
import {diffLines} from 'diff';
import type {Preview} from './live.js';
import type {Labels} from './labels.js';

export function DiffPanel({change,t,close}:{change:Preview;t:Labels;close:(failed?:boolean)=>void}) {
  const node=useRef<HTMLDivElement>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    setReady(false);
    // Avoid Monaco's worker-backed diff service; render unified +/- rows instead.
    const parts=diffLines(change.before,change.after,{maxEditLength:2000,timeout:120});
    if(!parts) return;
    const rows:string[]=[],marks:editor.IModelDeltaDecoration[]=[];
    for(const part of parts){
      const start=rows.length+1;
      const prefix=part.added?'+ ':part.removed?'- ':'  ';
      const lines=part.value.split(/\r?\n/);
      if(lines.at(-1)==='') lines.pop();
      for(const line of lines) rows.push(prefix+line);
      if(part.added || part.removed) marks.push({range:new Range(start,1,rows.length,1),options:{isWholeLine:true,className:part.added?'added':'removed'}});
    }
    const diff=editor.create(node.current!,{value:rows.join('\n'),readOnly:true,domReadOnly:true,automaticLayout:true,
      minimap:{enabled:false},lineNumbers:'off',folding:false,links:false,contextmenu:false,scrollBeyondLastLine:false,
      wordBasedSuggestions:'off',occurrencesHighlight:'off',selectionHighlight:false,renderWhitespace:'all'});
    diff.createDecorationsCollection(marks);
    if(marks.length) diff.revealLineInCenter(marks[0].range.startLineNumber);
    setReady(true);
    return ()=>diff.dispose();
  },[change]);
  return <section className="comparison" aria-label={t.diff}>
    <header><strong>{change.apply?t.preview:t.diff}</strong>{!ready && t.limit}
      {change.apply && <button disabled={!ready} onClick={()=>close(change.apply!().status!=='applied')}>{t.apply}</button>}
      <button onClick={()=>close()}>{t.close}</button>
    </header>
    <div className="diff" ref={node}/>
  </section>;
}
