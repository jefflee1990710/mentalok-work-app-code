/** @module workcode/smoke — exercise built UI and real SDK transport with a local host double. */
import {preview} from 'vite';
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const server = await preview({preview:{host:'127.0.0.1',port:0}});
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({locale:'zh-HK'});
  const workers=[];
  page.on('worker',w=>workers.push(w.url()));
  page.setDefaultTimeout(5000);
  page.on('pageerror',error=>console.error(error));
  await page.goto(url);
  await page.locator('input[type=file]').setInputFiles({name:'demo.ts',mimeType:'text/plain',buffer:Buffer.from('const demo = 1;')});
  await page.getByText('demo.ts',{exact:true}).waitFor();
  await page.locator('.view-lines').filter({hasText:'demo'}).waitFor();
  await page.locator('input[type=file]').setInputFiles({name:'demo.json',mimeType:'application/json',buffer:Buffer.from('{"a":1}')});
  await page.getByRole('button',{name:'格式化 JSON'}).click();
  await page.getByRole('button',{name:'差異'}).click();
  await page.locator('.diff .view-lines').filter({hasText:'a'}).waitFor();
  await page.getByRole('button',{name:'關閉'}).click();
  await page.getByRole('spinbutton').fill('2');
  await page.getByRole('spinbutton').press('Enter');
  await page.locator('footer output').getByText('2:1',{exact:true}).waitFor();
  await page.getByRole('button',{name:'復原'}).click();
  await page.evaluate(()=>document.documentElement.lang='fr');
  await page.getByRole('button',{name:'Ouvrir'}).waitFor();
  await page.addInitScript({content:readFileSync('dist/automation.js','utf8') + '\nwindow.run = run;'});
  await page.addInitScript(()=>{
    let state;
    window.call = (operation,input)=>{
      const res = window.run({operation,input,state,runId:crypto.randomUUID()});
      state=res.state;
      return res.output;
    };
    window.mentalokWeb={onLifecycle:fn=>{window.lifecycle=fn},onOpen:fn=>{window.load=fn},getInfo:()=>({id:'mentalok.workcode'}),getTheme:()=> 'light',onThemeChange:()=>()=>{},invoke:(name,args)=>{
      switch(name){
        case 'files.readChunk':return {data:btoa('hello'),done:true};
        case 'files.pickSave':return {name:'saved.txt',handle:'s'};
        case 'files.writeChunk':window.saved=atob(args.data);break;
        case 'system.confirm':return false;
        case 'system.setUnsaved':window.dirty=args.unsaved;break;
        case 'workflow.state':return state;
        case 'workflow.run':return window.call(args.operation,args.input);
      }
    }};
  });
  await page.reload();
  await page.waitForFunction(()=>window.load);
  const first=await (await page.waitForFunction(()=>window.call('read','').token)).jsonValue();
  await page.evaluate(()=>window.load({handle:'h',name:'hello.txt'}));
  const token=await (await page.waitForFunction(old=>{const t=window.call('read','').token;return t!==old && t},first)).jsonValue();
  assert.equal(await page.evaluate(token=>window.call('read',JSON.stringify({token})).status,first),'inactive');
  const call = async (operation,args)=>{
    const {awaitEditor:id}=await page.evaluate(([op,a])=>window.call(op,JSON.stringify(a)),[operation,{...args,token}]);
    assert.ok(id);
    const result=await page.waitForFunction(({token,id})=>{const r=window.call('result',JSON.stringify({token,id}));return r.status!=='pending' && r},{token,id});
    return result.jsonValue();
  };
  const {revision,text}=await call('read',{});
  assert.equal(text,'hello');
  assert.equal((await call('replace_all',{query:'l',text:'z',revision})).count,2);
  await page.locator('.diff .view-lines').filter({hasText:'hezzo'}).waitFor();
  await page.getByRole('button',{name:'套用'}).click();
  const replaced=await call('read',{});
  assert.equal(replaced.text,'hezzo');
  assert.equal((await call('undo',{revision:replaced.revision})).status,'applied');
  assert.equal((await call('show_diff',{})).status,'ok');
  await page.getByRole('button',{name:'關閉'}).click();
  assert.deepEqual(workers,[]);
  assert.equal((await call('edit',{revision:(await call('read',{})).revision,start:1,original:'e',text:'a'})).status,'applied');
  await page.waitForFunction(()=>window.dirty);
  await assert.rejects(page.evaluate(()=>window.load({handle:'h',name:'other.ts'})));
  assert.equal((await call('read',{})).text,'hallo');
  await page.getByRole('button',{name:'另存新檔'}).click();
  await page.waitForFunction(()=>!window.dirty && window.saved==='hallo');
  await page.evaluate(()=>{ window.mentalokWeb.invoke = new Proxy(window.mentalokWeb.invoke, {apply(fn,ctx,args){
    if(args[0]==='files.commitWrite') return new Promise(resolve=>{window.finishSave=resolve});
    return Reflect.apply(fn,ctx,args);
  }}); });
  const change = async (original,text)=>call('edit',{revision:(await call('read',{})).revision,start:0,original,text});
  await change('h','H');
  await page.getByRole('button',{name:'另存新檔'}).click();
  await page.waitForFunction(()=>!!window.finishSave);
  await change('H','h');
  await page.evaluate(()=>window.finishSave());
  await page.getByText('已儲存先前版本，仍有新變更。').waitFor();
  assert.equal(await page.evaluate(()=>window.dirty),true);
  await page.locator('.view-lines').click();
  await page.keyboard.press('Meta+z');
  await page.waitForFunction(()=>!window.dirty);
  assert.equal((await call('read',{})).text,'Hallo');
  // A second view can see shared workflow state but the host denies workflow.run.
  const second=await browser.newPage();
  await second.exposeFunction('shared',()=>page.evaluate(()=>window.mentalokWeb.invoke('workflow.state')));
  await second.addInitScript(()=>{
    window.mentalokWeb={onOpen:fn=>{window.load=fn},invoke:async(name,args)=>{
      if(name==='workflow.run'){window.denied=true;return {readonly:true};}
      if(name==='workflow.state')return window.shared();
      if(name==='files.readChunk')return {data:btoa('second'),done:true};
      if(name==='system.setUnsaved')window.dirty=args.unsaved;
    }};
  });
  await second.goto(url);
  await second.waitForFunction(()=>window.denied);
  await second.evaluate(()=>window.load({name:'second.txt',handle:'s'}));
  assert.equal((await call('goto',{line:1})).status,'ok');
  assert.equal((await call('read',{})).text,'Hallo');
  await page.evaluate(()=>window.lifecycle('hidden'));
  await page.waitForFunction(()=>window.call('read','').status==='inactive');
  await page.evaluate(()=>window.lifecycle('visible'));
  await page.waitForFunction(old=>{const t=window.call('read','').token;return t && t!==old},token);
  await second.locator('.view-lines').filter({hasText:'second'}).waitFor();
  assert.ok(!await second.evaluate(()=>window.dirty));
  await second.close();
  console.log('Standalone + simulated active-view host passed');
} finally {await browser.close();server.httpServer.close()}
