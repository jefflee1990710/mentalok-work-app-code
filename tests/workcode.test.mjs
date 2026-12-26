import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function worker(clock=Date) {
  const run = runInNewContext(readFileSync('public/automation.js','utf8') + '\nrun',{Date:clock});
  let state = null;
  return (operation,input) => {
    const response = run({operation,input,state,runId:crypto.randomUUID()});
    state = response.state;
    return response;
  };
}

test('two views cannot steal a queued request or read its response', () => {
  let now=100;
  const call = worker({now:()=>now});
  const token=crypto.randomUUID(), other=crypto.randomUUID();
  assert.equal(call('read','').output.status,'inactive');
  const registration=call('register',{token});
  assert.ok(registration.state.views[0].until>now);
  assert.equal(call('edit','').output.token,token);
  assert.equal(call('edit','{}').output.status,'inactive');
  assert.equal(call('register',{token:other}).output.status,'busy');
  assert.equal(call('read',JSON.stringify({token:other})).output.status,'inactive');
  const {output:{awaitEditor:id},state} = call('edit', JSON.stringify({token,revision:'a',start:0,original:'foo',text:'bar'}));
  assert.ok(id && state.request.id===id);
  assert.equal(call('read',JSON.stringify({token})).output.status,'busy');
  call('leave',{token:other});
  call('ack',{token:other,id,result:{status:'applied'}});
  assert.equal(call('result',JSON.stringify({token,id})).output.status,'pending');
  assert.equal(call('result',JSON.stringify({id})).output.status,'inactive');
  const {state:{response}}=call('ack',{token,id,result:{status:'conflict'}});
  assert.equal(response.id,id);
  assert.equal(response.output.status,'conflict');
  assert.equal(call('result',JSON.stringify({token:other,id})).output.status,'inactive');
  assert.equal(call('result',JSON.stringify({token,id})).output.status,'conflict');
  call('leave',{token});
  call('register',{token:other});
  assert.equal(call('read','').output.token,other);
  assert.equal(call('result',JSON.stringify({token:other,id})).output.status,'expired');
  now+=60000;
  assert.equal(call('read','').output.status,'inactive');
});

test('heartbeat renews the lease without reviving expired requests',()=>{
  let now=0;
  const call=worker({now:()=>now}), token=crypto.randomUUID();
  call('register',{token});
  const {output:{awaitEditor:id}}=call('read',JSON.stringify({token}));
  for (now=2000; now<=12000; now+=2000) {
    const lease=call('register',{token}).output;
    assert.equal(lease.token,token);
    assert.equal(lease.request?.id,now<10000?id:undefined);
  }
  assert.equal(call('ack',{token,id,result:{status:'ok'}}).output.status,'inactive');
  assert.ok(call('read',JSON.stringify({token})).output.awaitEditor);
});

test('agent reads live unsaved text, bounds results, verifies edits and refuses stale or mismatched originals', async () => {
  const {execute} = await import('../src/live.ts');
  let text = 'a\nabc' + 'z'.repeat(5000), version = 1;
  const doc = {read:()=>({text, revision:String(version)}), replace:(start,end,value)=>{
    text = text.slice(0,start)+value+text.slice(end); version++;
  },selection:()=>[2,5],goto:line=>{assert.equal(line,2)}};
  const tool = (operation,args={})=>execute(doc,{operation,args});
  assert.equal(tool('read').text.length,1024);
  assert.equal(tool('search',{query:'z'}).matches.length,20);
  assert.equal(tool('selection').text,'abc');
  assert.equal(tool('goto',{line:2}).status,'ok');
  const edit = {revision:'1',start:2,original:'abc',text:'XYZ'};
  assert.equal(tool('edit',{...edit,original:'xxx'}).status,'conflict');
  assert.equal(tool('edit',edit).text,'XYZ');
  assert.equal(tool('edit',edit).status,'conflict');
  assert.equal(tool('search',{query:'XYZ'}).matches[0].start,2);
  assert.equal(execute({...doc,replace:()=>{}},{operation:'edit',args:{...edit,original:'XYZ',revision:'2',text:'bad'}}).status,'unverified');
  assert.equal(tool('search',{query:''}).status,'invalid');
  text = 'a\r\nb\u{1F600}';
  for (const start of [2,5]) {
    assert.equal(tool('edit',{revision:'2',start,original:'',text:'x'}).status,'invalid');
    assert.equal(text,'a\r\nb\u{1F600}');
  }
  assert.equal(tool('edit',{revision:'2',start:0,original:'a',text:'a\ny'}).status,'invalid');
});
