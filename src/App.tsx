'use client';
import {agentActions} from '@mentalok.io/app-sdk/agent';
/** @module workcode/app */
import {useEffect,useRef,useState} from 'react';
import {files,type FileHandle} from '@mentalok.io/app-sdk/files';
import {getTheme,onThemeChange} from '@mentalok.io/app-sdk/web';
import {system} from '@mentalok.io/app-sdk/system';
import {mount} from './monaco.js';
import {listen} from './bridge.js';

import {DiffPanel} from './DiffPanel.js';
import {EditorTools} from './EditorTools.js';
import {execute,suggest,type Preview} from './live.js';
import {messages} from './labels.js';

const language=()=>messages(document.documentElement.lang || navigator.language);
const hosted = 'mentalokWeb' in globalThis;
const max = 2*1024*1024;
async function decode(source:FileHandle|File) {
  const decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  let text = '', size = 0;
  if (source instanceof File && source.size > max) throw Error('too large');
  const chunks = source instanceof File ? [new Uint8Array(await source.arrayBuffer())] : files.readStream(source);
  for await (const bytes of chunks) {
    size += bytes.length;
    if (size > max) throw Error('too large');
    text += decoder.decode(bytes,{stream:true});
  }
  text += decoder.decode();
  if (text.includes('\0')) throw Error('binary');
  return text;
}

export function App() {
  const container = useRef<HTMLDivElement>(null), picker = useRef<HTMLInputElement>(null);
  const actions = useRef<{ask:()=>void;open:(file?:File)=>void;save:()=>void;run:(op:string,line?:number)=>void}>(null);
  const [t,setLabels]=useState(language);
  const [change,preview]=useState<Preview|null>(null);
  useEffect(()=>{
    const update=()=>setLabels(language());
    const observer=new MutationObserver(update);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    window.addEventListener('languagechange',update);
    return ()=>{observer.disconnect();window.removeEventListener('languagechange',update);};
  },[]);
  const [name,setName] = useState('untitled.txt'), [dirty,setDirty] = useState(false);
  const [message,notify] = useState(''), [cursor,setCursor] = useState('1:1');
  useEffect(()=>{
    let busy = false, unsaved = false;
    const doc = mount(container.current!,value=>{
      notify('');
      if (value === unsaved) return;
      unsaved = value;
      setDirty(value);
      if (hosted) void system.setUnsaved(value).catch(()=>notify(language().failure));
    },setCursor,preview);
    const beforeUnload = (event:BeforeUnloadEvent)=>{if(doc.dirty()){event.preventDefault();event.returnValue=true;}};
    if (!hosted) window.addEventListener('beforeunload',beforeUnload);
    async function task(action:()=>Promise<void>) {
      if (busy) throw Error('busy');
      busy = true;
      notify('');
      try { await action(); }
      catch (error) {notify(language().failure);throw error;}
      finally {busy = false;}
    }
    async function load(file:FileHandle|File) {
      const version = doc.model.getVersionId();
      const question = language().discard;
      if (doc.dirty() && !(hosted ? await system.confirm(question) : confirm(question))) throw Error('cancelled');
      const text = await decode(file);
      // A keystroke or agent edit during the dialog/read invalidates consent.
      if (version !== doc.model.getVersionId()) throw Error('conflict');
      doc.load(file.name,text);
      setName(file.name);
      await bridge?.opened();
    }
    const bridge = hosted ? listen(doc.live) : undefined;
    const off = files.onOpen(file=>task(()=>load(file)));
    let unsubscribe:(()=>void)|undefined;
    if (hosted) {
      void getTheme().then(doc.theme).catch(()=>{});
      try { unsubscribe = onThemeChange(doc.theme); } catch { /* Older host. */ }
    }
    function open(file?:File) {
      if (!hosted && !file) return picker.current!.click();
      void task(async()=>{
        if (file) return load(file);
        const source = await files.pickOpen();
        if (!source) return;
        try {await load(source);} finally {await files.close(source);}
      }).catch(()=>{});
    }
    function save() {
      void task(async()=>{
        const {name} = doc.live.read();
        const target = hosted ? await files.pickSave(name) : null;
        if (hosted && !target) return;
        const version = doc.model.getAlternativeVersionId();
        const baseline = doc.model.getValue();
        const bytes = new TextEncoder().encode(doc.model.getValue(undefined,true));
        if (!target) {
          const link = document.createElement('a');
          link.download = name!;
          link.href = URL.createObjectURL(new Blob([bytes]));
          link.click();
          setTimeout(()=>URL.revokeObjectURL(link.href),10000);
          notify(language().requested);
          return;
        }
        try { await files.writeStream(target,[bytes]); } finally { await files.close(target); }
        doc.rename(target.name);
        setName(target.name);
        doc.markSaved(version,baseline);
        if (doc.dirty()) notify(language().older);
      }).catch(()=>{});
    }
    function run(operation:string,line?:number){
      const labels=language();
      const result=execute(doc.live,{operation,args:{revision:doc.live.read().revision,line}});
      if ('errors' in result && result.errors) {
        const first=result.errors[0];
        if(first) doc.live.goto(first.line);
        notify(`${labels.errors}: ${result.errors.length}${first?` (${first.line}:${first.column})`:''}`);
      } else if(result.status==='limit') notify(labels.limit);
      else if(!['ok','unchanged','applied'].includes(result.status)) notify(labels.failure);
      else notify('');
    }
    function ask(){
      const snap=doc.live.read(),[a,b]=doc.live.selection();
      const start=a===b?0:a,end=a===b?snap.text.length:b;
      const line=(offset:number)=>doc.model.getPositionAt(offset).lineNumber;
      const range=`${doc.model.getLanguageId()} · L${line(start)}–${line(end)}`;
      agentActions({context:[{type:'selection',title:snap.name||'WorkCode',range,text:snap.text.slice(start,end)}],
        actions:['Explain the selected code','Fix the code. Return replacement code only, without fences.','Refactor. Return only code.','Generate tests','Document this code','Review these changes','Find usages in the current project','Suggest performance improvements'],
        diff:true,apply:value=>suggest(doc.live,snap,start,end,value)});
    }
    actions.current = {open,save,run,ask};
    function shortcut(event:KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (event.key === 's') {event.preventDefault();save();}
      if (event.key === 'o') {event.preventDefault();open();}
    }
    window.addEventListener('keydown',shortcut,true);
    return ()=>{
      off();bridge?.stop();unsubscribe?.();doc.view.dispose();doc.model.dispose();
      window.removeEventListener('keydown',shortcut,true);
      window.removeEventListener('beforeunload',beforeUnload);
    };
  },[]);
  return <main>
    <header inert={!!change}><strong>WorkCode</strong><span title={name}>{name}</span>{dirty && <b aria-label={t.dirty}>●</b>}
      <input type="file" ref={picker} hidden onChange={event=>{
        const file = event.target.files?.[0]; if(file) actions.current?.open(file); event.target.value='';
      }}/>
      {hosted&&<button onClick={()=>actions.current?.ask()}>AI</button>}
      <button onClick={()=>actions.current?.open()}>{t.open}</button>
      <button onClick={()=>actions.current?.save()}>{hosted?t.save:t.download}</button>
    </header>
    <div inert={!!change}><EditorTools t={t} json={/\.json$/i.test(name)} run={(op,line)=>actions.current?.run(op,line)}/></div>
    <div ref={container} inert={!!change} className="editor"/>
    <footer><span role="status">{message || (dirty?t.dirty:'')}</span><output><span>{cursor}</span></output>UTF-8</footer>
    {change && <DiffPanel change={change} t={t} close={failed=>{preview(null);if(failed) notify(t.failure);}}/>}
  </main>;
}
