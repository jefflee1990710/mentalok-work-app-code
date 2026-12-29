/** @module workcode/live — all offsets use Monaco's UTF-16 coordinates. */
import {format,visit,printParseErrorCode} from 'jsonc-parser';

export type Preview = {before:string;after:string;apply?:()=>{status:string}};
export interface LiveEditor {
  saved():string;
  preview(change:Preview):void;
  undo():void;
  read(): {text:string; revision:string; name?:string};
  replace(start:number, end:number, value:string):void;
  selection():[number,number];
  goto(line:number):void;
}
export type Request = {operation:string; args:Record<string,unknown>; id:string; expires:number};
const limit = 1024;
const integer = (n:unknown):n is number => typeof n === 'number' && Number.isSafeInteger(n);
const invalid = {status:'invalid'};

const tooLarge = {status:'limit'};
const maxPreview = 128*1024;
const history = new WeakMap<LiveEditor,{revision:string;before:string;after:string}>();

// Every write and native undo must match the exact buffer at the moment of execution.
function commit(doc:LiveEditor, revision:string, before:string, after:string, action:()=>void, undo=false) {
  const current=doc.read();
  if (current.revision!==revision || current.text!==before) return {status:'conflict'};
  if (before===after) return {status:'unchanged',revision};
  action();
  const updated=doc.read();
  history.delete(doc);
  if (updated.revision===revision || updated.text!==after) return {status:'unverified'};
  if (!undo) history.set(doc,{revision:updated.revision,before,after});
  return {status:'applied',revision:updated.revision};
}

export function suggest(doc:LiveEditor,snapshot:ReturnType<LiveEditor['read']>,start:number,end:number,result:string){
  const {text,revision}=snapshot;
  const value=result.replace(/\r\n?|\n/g,text.includes('\r\n')?'\r\n':'\n');
  const after=text.slice(0,start)+value+text.slice(end);
  if(doc.read().revision!==revision||Math.max(text.length,after.length)>maxPreview||/[\0\uD800-\uDFFF]/u.test(value))throw Error('invalid');
  doc.preview({before:text,after,apply:()=>commit(doc,revision,text,after,()=>doc.replace(start,end,value))});
}

export function diagnostics(text:string) {
  const errors:{code:string;line:number;column:number}[]=[];
  let depth=0;
  const enter=()=>{if (++depth>64) throw Error('depth');};
  const leave=()=>{depth--;};
  visit(text,{onObjectBegin:enter,onArrayBegin:enter,onObjectEnd:leave,onArrayEnd:leave,
    onError(code,_offset,_length,line,column){
      if(errors.length<20) errors.push({code:printParseErrorCode(code),line:line+1,column:column+1});
    }
  },{disallowComments:true,allowTrailingComma:false});
  return errors;
}

export function execute(doc:LiveEditor, request:Pick<Request,'operation'|'args'>) {
  const {text, revision, name} = doc.read();
  const {operation,args} = request;
  const {start = 0, length = limit, query, line, original, text:value} = args;
  const info = {status:'ok', name, revision, size:text.length};
  if (!integer(start) || start < 0 || start > text.length) return invalid;
  switch (operation) {
    case 'read':
      if (!integer(length) || length < 1 || length > limit) return invalid;
      return {...info, start, text:text.slice(start,start+length)};
    case 'selection': {
      const [from,end] = doc.selection();
      return {...info, start:from, end, text:text.slice(from,Math.min(end,from+limit))};
    }
    case 'search': {
      if (typeof query !== 'string' || !query || query.length > 256) return invalid;
      const matches = [];
      let offset = start;
      while (matches.length < 20) {
        const index = text.indexOf(query,offset);
        if (index < 0) break;
        offset = index + query.length;
        matches.push({start:index, end:offset});
      }
      return {...info, matches, next:matches.length === 20 ? offset : null};
    }
    case 'goto':
      if (!integer(line) || line < 1 || line > text.split('\n').length) return invalid;
      doc.goto(line);
      return {...info, line};
    case 'undo': {
      const entry=history.get(doc);
      if (!entry || entry.revision!==revision || revision!==args.revision) return {status:'conflict'};
      return commit(doc,revision,entry.after,entry.before,()=>doc.undo(),true);
    }
    case 'show_diff': {
      const before=doc.saved();
      if (Math.max(before.length,text.length)>maxPreview) return tooLarge;
      doc.preview({before,after:text});
      return {...info,changed:before!==text};
    }
    case 'replace_all': {
      if (args.revision!==revision) return {status:'conflict'};
      if (text.length>maxPreview) return tooLarge;
      if (typeof query!=='string' || !query || query.length>256 || typeof value!=='string' || value.length>limit ||
        query===value || [query,value].some(s=>/[\r\n\0\uD800-\uDFFF]/u.test(s))) return invalid;
      const parts=text.split(query,502), count=parts.length-1;
      if (!count) return {...info,count};
      if (count>500 || text.length+count*(value.length-query.length)>maxPreview) return tooLarge;
      const after=parts.join(value);
      doc.preview({before:text,after,apply:()=>commit(doc,revision,text,after,()=>doc.replace(0,text.length,after))});
      return {...info,status:'preview',count};
    }
    case 'diagnostics':
    case 'format_json': {
      if (!name?.toLowerCase().endsWith('.json')) return invalid;
      if (text.length>maxPreview) return tooLarge;
      if (operation==='format_json' && args.revision!==revision) return {status:'conflict'};
      let errors;
      try {errors=diagnostics(text);} catch {return tooLarge;}
      if (operation==='diagnostics') return {...info,errors};
      if (errors.length) return {...invalid,errors};
      // Apply only whitespace edits; JSON.parse/stringify would round large numbers.
      const chunks:string[]=[];
      let offset=0,size=0;
      for(const edit of format(text,undefined,{insertSpaces:true,tabSize:2,eol:text.includes('\r\n')?'\r\n':'\n'})) {
        size+=edit.offset-offset+edit.content.length;
        if (size>maxPreview) return tooLarge;
        chunks.push(text.slice(offset,edit.offset),edit.content);
        offset=edit.offset+edit.length;
      }
      const after=chunks.join('')+text.slice(offset);
      if (after.length>maxPreview) return tooLarge;
      return commit(doc,revision,text,after,()=>doc.replace(0,text.length,after));
    }
    case 'edit': {
      if (args.start === undefined || typeof original !== 'string' || typeof value !== 'string' ||
          original.length > limit || value.length > limit || original === value || value.includes('\0')) return invalid;
      const end = start + original.length;
      // No await between reading Monaco, comparing the revision and applying the range.
      if (args.revision !== revision || text.slice(start,end) !== original) return {...info,status:'conflict'};
      // Monaco would round split character ranges or normalize mismatched EOLs.
      const split = (at:number) => /\r\n|[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(text.slice(Math.max(0,at-1),at+1));
      const eol = text.includes('\r\n') ? '\r\n' : '\n';
      if (split(start) || split(end) || /[\uD800-\uDFFF]/u.test(value) || value.replace(/\r\n?|\n/g,eol) !== value) return invalid;
      const result=commit(doc,revision,text,text.slice(0,start)+value+text.slice(end),()=>doc.replace(start,end,value));
      return result.status==='applied' ? {...result,start,text:value} : result;
    }
    default: return invalid;
  }
}
