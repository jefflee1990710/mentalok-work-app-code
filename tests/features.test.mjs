/** @module workcode/tests/features */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execute,suggest} from '../src/live.ts';

function fixture(initial,name='demo.txt') {
  let text=initial,v=1,preview,previous;
  const doc={read:()=>({text,name,revision:String(v)}),saved:()=>initial,
    replace(start,end,value){previous=text;text=text.slice(0,start)+value+text.slice(end);v++},
    undo(){text=previous;v++},preview(p){preview=p}};
  return {doc,call:(operation,args={})=>execute(doc,{operation,args}),preview:()=>preview};
}

test('AI diffs require approval at the original revision',()=>{
  const {doc,preview}=fixture('let n=0');
  suggest(doc,doc.read(),6,7,'2');
  assert.equal(preview().after,'let n=2');
  assert.equal(doc.read().text,'let n=0');
  doc.replace(6,7,'1');
  assert.equal(preview().apply().status,'conflict');
  suggest(doc,doc.read(),6,7,'3');
  assert.equal(preview().apply().status,'applied');
  assert.equal(doc.read().text,'let n=3');
});

test('literal replace_all only previews and stale previews cannot commit',()=>{
  const {call,doc,preview}=fixture('foo foo');
  const args={revision:'1',query:'foo',text:'$&'};
  assert.equal(call('replace_all',args).count,2);
  assert.equal(doc.read().text,'foo foo');
  assert.equal(preview().after,'$& $&');
  const stale=preview();
  doc.replace(1,2,'X');
  assert.equal(stale.apply().status,'conflict');
  assert.equal(doc.read().text,'fXo foo');
  assert.equal(call('replace_all',args).status,'conflict');
  assert.equal(fixture('foo'.repeat(501)).call('replace_all',args).status,'limit');
});

test('diff shows saved vs unsaved; undo is limited to the latest verified change',()=>{
  const {call,doc,preview}=fixture('foo foo');
  call('replace_all',{revision:'1',query:'foo',text:'bar'});
  assert.equal(preview().apply().status,'applied');
  assert.equal(call('show_diff').status,'ok');
  assert.equal(preview().before,'foo foo');
  assert.equal(preview().after,'bar bar');
  assert.equal(call('undo',{revision:'1'}).status,'conflict');
  assert.equal(call('undo',{revision:'2'}).status,'applied');
  assert.equal(doc.read().text,'foo foo');
  call('edit',{revision:'3',start:0,original:'foo',text:'new'});
  doc.replace(0,1,'N');
  assert.equal(call('undo',{revision:'5'}).status,'conflict');
  assert.equal(doc.read().text,'New foo');
});

test('strict JSON diagnostics and whitespace-only formatting preserve duplicate keys and numeric precision',()=>{
  const {call,doc}=fixture('{"a":9007199254740993,"a":1e3}','file.json');
  assert.equal(call('diagnostics').errors.length,0);
  assert.equal(call('format_json',{revision:'1'}).status,'applied');
  assert.equal(doc.read().text,'{\n  "a": 9007199254740993,\n  "a": 1e3\n}');
  assert.equal(call('format_json',{revision:'1'}).status,'conflict');
  const broken=fixture('{\n"a":,}','file.json');
  assert.equal(broken.call('diagnostics').errors[0].line,2);
  assert.equal(broken.call('format_json',{revision:'1'}).status,'invalid');
  assert.equal(broken.doc.read().revision,'1');
  assert.equal(fixture('{}').call('format_json',{revision:'1'}).status,'invalid');
});

test('all tools declared, 12 complete locales, Chinese variants and host language fallback',async()=>{
  const manifest=JSON.parse(readFileSync('mentalok.json'));
  const policy=JSON.parse(readFileSync('public/automation.json'));
  for(const name of ['undo','show_diff','replace_all','diagnostics','format_json']){
    assert.ok(manifest.tools.some(t=>t.name===name));assert.ok(policy.operations.includes(name));
  }
  const {labels,locale}=await import('../src/labels.ts');
  assert.equal(Object.keys(labels).length,12);
  for(const row of Object.values(labels)) {assert.equal(row.length,labels.en.length);assert.ok(row.every(Boolean));}
  assert.equal(locale('zh-HK'),'zh-Hant');assert.equal(locale('zh-CN'),'zh-Hans');
  assert.equal(locale('fr-FR'),'fr');assert.equal(locale('xx'),'en');
});
