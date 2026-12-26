/** @module workcode/editor-tools */
import type {Labels} from './labels.js';

export function EditorTools({t,json,run}:{t:Labels;json:boolean;run:(op:string,line?:number)=>void}) {
  return <form className="tools" onSubmit={event=>{
    event.preventDefault();run('goto',Number(new FormData(event.currentTarget).get('line')));
  }}>
    <button type="button" onClick={()=>run('show_diff')}>{t.diff}</button>
    <button type="button" onClick={()=>run('undo')}>{t.undo}</button>
    {json && <><button type="button" onClick={()=>run('format_json')}>{t.format}</button>
      <button type="button" onClick={()=>run('diagnostics')}>{t.errors}</button></>}
    <input type="number" min="1" required name="line" placeholder={t.line} aria-label={t.line}/>
    <button>{t.go}</button>
  </form>;
}
