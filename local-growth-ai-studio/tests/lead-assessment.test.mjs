import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateV2} from '../lib/v2-ai.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const server=read('server.js'),client=read('public/v2.js');
const route=server.slice(server.indexOf("  if (req.method === 'POST' && url.pathname === '/api/v2/leads/assessment'"),server.indexOf("  if (req.method === 'POST' && url.pathname === '/api/v2/leads/search'"));
const execute=Function('generateV2','config','bodyInput',`return (async()=>{
  const req={method:'POST'},url={pathname:'/api/v2/leads/assessment'},res={};
  const readBody=()=>bodyInput,json=(_,status,data)=>data;
  const projectOrFail=id=>{if(id!=='mine')throw Error('Wrong project')};
  ${server.slice(server.indexOf('function failure('),server.indexOf('\n',server.indexOf('function failure(')))}
  ${server.slice(server.indexOf('function text('),server.indexOf('function validateInput('))}
  ${route}
})()`);
const input={projectId:'mine',offer:'Offer',need:'Need',alternative:'Alternative',stage:'meeting',language:'ar',confirmLive:true,email:'private',notes:'private'};
const config={liveEnabled:true,openaiApiKey:'dummy',openaiModel:'mock'};
for(const [field,value] of [['projectId','other'],['stage','bad'],['need',' '],['offer','x'.repeat(501)],['alternative','a'.repeat(501)],['confirmLive',false]]){
  test('Reject invalid '+field,async()=>{
    let called=false;
    await assert.rejects(execute(()=>{called=true},config,{...input,[field]:value}));
    assert.equal(called,false);
  });
}
test('No live service or no key',async()=>{
  await assert.rejects(execute(generateV2,{},input),{status:403});
  await assert.rejects(execute(generateV2,{liveEnabled:true},input),{status:503});
});
test('Provider payload excludes personal fields and validates output',async t=>{
  const result={fit:'fit',comparison:'compare',question:'ask',nextStep:'step'};
  const stub=t.mock.method(globalThis,'fetch',async (_,options)=>{
    const {context}=JSON.parse(JSON.parse(options.body).input[1].content);
    assert.deepEqual(context,{offer:'Offer',customerNeed:'Need',alternative:'Alternative',stage:'meeting'});
    return {ok:true,json:async()=>({output_text:JSON.stringify({result})})};
  });
  assert.deepEqual((await execute(generateV2,config,input)).assessment,result);
  delete result.fit;
  await assert.rejects(execute(generateV2,config,input),/invalid result.fit/);
  assert.equal(stub.mock.callCount(),2);
});
test('Review consent, minimize data, ignore stale responses and clear on reset',async()=>{
  class Field{
    dataset={};value='';style={};
    append(){} closest(){return this} after(){} setAttribute(){}
    addEventListener(event,fn){this[event]=fn}
  }
  const fields={offer:new Field(),stage:new Field(),company:new Field(),email:new Field()};
  fields.company.value='Private';fields.offer.value='Offer';fields.stage.value='meeting';
  const form=new Field(),state={activeProjectId:'mine',health:{}};
  let allowed=false,calls=0;
  const api=async(_,options)=>{
    calls++;
    assert.deepEqual(Object.keys(JSON.parse(options.body)).sort(),['alternative','confirmLive','language','need','offer','projectId','stage']);
    return {assessment:{fit:'Fit',comparison:'Should not show',question:'Question',nextStep:'Step'}};
  };
  const init=Function('document','leadFields','leadForm','state','confirm','api',`
    const leadText=(ar,en)=>en,leadEnglish=true,leadProject='mine';
    ${client.slice(client.indexOf('const assessmentPanel='),client.indexOf('const leadsPanel='))}
    return [needField,assessButton,assessmentResult];
  `);
  const [need,button,out]=init({createElement:()=>new Field()},fields,form,state,()=>allowed,api);
  need.value='Need';
  await button.onclick();assert.match(out.textContent,/disabled/);
  state.health.v2AiReady=true;
  await button.onclick();assert.equal(calls,0);
  allowed=true;
  const pending=button.onclick();fields.offer.input();await pending;
  assert.equal(out.textContent,'');
  await button.onclick();assert.match(out.textContent,/Fit/);assert.doesNotMatch(out.textContent,/Should not show/);
  form.reset();assert.equal(out.textContent,'');
  const later=button.onclick();state.activeProjectId='other';await later;
  assert.doesNotMatch(out.textContent,/Fit/);
});

test('Competitor lookup and local ad draft stay separate from private records',async()=>{
  class Node {
    children=[];style={};dataset={};value='';
    append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node)}}
    addEventListener(name,fn){this[name]=fn}
    replaceChildren(){this.children=[]}
    insertBefore(){} closest(){return this} after(){} setAttribute(){} focus(){} select(){}
  }
  const state={activeProjectId:'mine',health:{}},fields={company:new Node(),stage:new Node(),offer:new Node()};
  fields.company.value='Private Company';
  fields.offer.value='Bakery delivery';
  let accepted=false;
  const requests=[];
  const api=async(path,options)=>{
    requests.push([path,JSON.parse(options.body)]);
    return {search:{sources:[
      {url:'javascript:alert(1)'},{url:'https://a:b@example.org'},
      {url:'https://example.org',excerpt:'Unverified price'},
      {url:'https://example.org/',excerpt:'duplicate'}
    ]}};
  };
  const init=Function('document','leadFields','leadForm','state','confirm','api',`
    const leadText=(ar,en)=>en,leadEnglish=true,leadProject='mine';
    ${client.slice(client.indexOf('const assessmentPanel='),client.indexOf('const leadsPanel='))}
    ${client.slice(client.indexOf('const topicField='),client.indexOf('const translatedLabels='))}
    return {topicField,regionField,findOffers,sourceList,rivalField,difference,adCopy,draftAd};
  `);
  const x=init({createElement:()=>new Node()},fields,new Node(),state,()=>accepted,api);
  x.topicField.value='Bakery';x.regionField.value='Lebanon';
  await x.findOffers.onclick();assert.match(x.sourceList.textContent,/disabled/);
  state.health.marketSearchAvailable=true;
  await x.findOffers.onclick();assert.equal(requests.length,0);
  accepted=true;
  const pending=x.findOffers.onclick();fields.company.input();await pending;
  assert.equal(x.sourceList.children.length,0);
  await x.findOffers.onclick();
  assert.deepEqual(requests[1],['/api/v2/research/market',{projectId:'mine',productName:'Bakery',country:'Lebanon',marketScope:'local',businessType:'service'}]);
  assert.equal(x.sourceList.children.length,1);
  const use=x.sourceList.children[0].children[2];
  use.onclick();assert.equal(x.rivalField.value,'example.org — Unverified price');
  x.difference.value='Open daily';x.draftAd.onclick();
  assert.equal(x.adCopy.value,'Bakery delivery\n\nOpen daily\n\nMessage us for details.');
  assert.equal(requests.length,2);
  accepted=false;x.adCopy.value='Edited';x.draftAd.onclick();assert.equal(x.adCopy.value,'Edited');
  state.activeProjectId='other';x.rivalField.value='';use.onclick();assert.equal(x.rivalField.value,'');
});
