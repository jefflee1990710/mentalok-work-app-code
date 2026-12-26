/** @module workcode/bridge — a register reply, not shared state, proves ownership. */
import {workflow} from '@mentalok.io/app-sdk/workflow';
import {onLifecycle} from '@mentalok.io/app-sdk/web';
import {execute, type LiveEditor, type Request} from './live.js';

type Lease = {status:string; token:string; until:number; request?:Request & {token:string}};

export function listen(editor:LiveEditor) {
  let token='', timer:number, visible=true, stopped=false, lastId='';
  let queue = Promise.resolve();
  const active = (key:string)=>!!key && key===token && visible && !document.hidden && !stopped;
  // Serialize leave/register so a delayed reply cannot target the next document.
  function enqueue(action:()=>Promise<void>) {
    queue = queue.then(action).catch(()=>{});
    return queue;
  }
  async function poll(key:string, renewal=0) {
    if (!active(key)) return;
    let delay=400;
    try {
      if (renewal>Date.now()) {
        const state = await workflow.state() as {request?:Request}|null;
        if (!active(key) || !state?.request) return;
      }
      const lease = await workflow.run({operation:'register',input:{token:key}}) as Lease;
      if (!active(key) || lease?.status!=='ok' || lease.token!==key || !(lease.until>Date.now())) {
        renewal=0; delay=1500; return;
      }
      renewal=Date.now()+2000;
      const request=lease.request;
      if (!request || request.token!==key || request.args.token!==key || !(request.expires>Date.now()) || request.id===lastId) return;
      lastId=request.id;
      const result=execute(editor,request);
      await workflow.run({operation:'ack',input:{token:key,id:request.id,result}});
    } catch { renewal=0; delay=1500; }
    finally {
      if (active(key)) timer=window.setTimeout(()=>enqueue(()=>poll(key,renewal)),delay);
    }
  }
  function refresh(replace=false) {
    const old=token;
    if (!replace && active(old)) return queue;
    clearTimeout(timer);
    token='';
    if (old) enqueue(async()=>{await workflow.run({operation:'leave',input:{token:old}});});
    if (!stopped && visible && !document.hidden) {
      const key=token=crypto.randomUUID();
      enqueue(()=>poll(key));
    }
    return queue;
  }
  const change=()=>{void refresh();};
  const hide=()=>{visible=false;change();};
  const show=()=>{visible=true;change();};
  let off:(()=>void)|undefined;
  try { off=onLifecycle(state=>{if(state==='disposed') stopped=true; state==='visible'?show():hide();}); }
  catch { /* Older hosts use visibilitychange. */ }
  document.addEventListener('visibilitychange',change);
  window.addEventListener('pagehide',hide);
  window.addEventListener('pageshow',show);
  change();
  return {
    opened:()=>refresh(true),
    stop(){
      stopped=true;
      change();off?.();
      document.removeEventListener('visibilitychange',change);
      window.removeEventListener('pagehide',hide);
      window.removeEventListener('pageshow',show);
    }
  };
}
