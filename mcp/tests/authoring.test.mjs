import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMcpServer } from '../src/server.mjs';
import { TING_TOOL_MAP } from '../src/tools.mjs';
import { validateStudioProjectOffline } from '../src/generated/studio-contracts.mjs';

const projectId='8b55a603-39a3-4ec4-9d82-832ea1f6bbce';
const assetId='62ec2a4f-9958-4748-b389-117fbf501aa0';
const upload = {projectId,format:'asset',filename:'Ting.woff2',confirm:true,packageData:'d09GMg=='};
const method = 'ting_studio_import_package';

function stub(scopes) {
  const requests=[];
  const server=createMcpServer({sharedHttp:true,origin:'https://ting.gg',
    introspectToken:async()=>({active:true,scopes}),
    fetchImpl:async(url,init)=>{
      requests.push(new Request(url,init));
      return Response.json({ ok:true, id:assetId, url:'/api/v1/assets/'+assetId+'.woff2', bytes:4,
        contentType:'font/woff2', tier:'free_draft',visibility:'private' });
    },
  });
  const invoke=(method,params)=>server.handleRequest({jsonrpc:'2.0',id:1,method,params},{apiToken:'ting_stu_'+'T'.repeat(43)});
  const call=(args,name=method)=>invoke('tools/call',{name,arguments:args}).then(r=>r.result);
  return {requests,invoke,call};
}

test('a scoped MCP upload produces one authenticated multipart request and a reusable operation',async()=>{
  const {requests,invoke,call}=stub(['assets:write']);
  const tools=(await invoke('tools/list',{})).result.tools;
  const input=tools.find(t=>t.name===method).inputSchema;
  assert.deepEqual(input.properties.format.enum,['asset']);
  const result=await call(upload);
  assert.ok(!result.isError, result.content[0].text);
  const body=JSON.parse(result.content[0].text);
  assert.equal(body.operation.type,'upsertAsset');
  assert.equal(body.operation.asset.kind,'font');
  assert.equal(body.operation.asset.source.assetId,assetId);
  assert.equal(body.visibility,'private');
  assert.equal(requests.length,1);
  const req=requests[0];
  assert.equal(req.url,'https://ting.gg/api/v1/studio/projects/'+projectId+'/assets');
  assert.match(req.headers.get('authorization'),/^Bearer ting_stu_/);
  assert.match(req.headers.get('content-type'),/^multipart\/form-data; boundary=/);
  const form=await req.formData();
  assert.equal(form.get('file').name,upload.filename);
  assert.equal(await form.get('file').text(),'wOF2');
  assert.ok(!JSON.stringify(body).includes(upload.packageData));
});

test('asset and package scopes are independent, inspectOnly is inert, invalid uploads never reach the service',async()=>{
  const importer=stub(['import:run']);
  const schema=(await importer.invoke('tools/list',{})).result.tools.find(t=>t.name===method).inputSchema;
  assert.ok(!schema.properties.format.enum.includes('asset'));
  assert.equal((await importer.call(upload)).isError,true);
  assert.equal(importer.requests.length,0);
  const {requests,call}=stub(['assets:write']);
  const inspect=await call({...upload,inspectOnly:true,confirm:false});
  assert.equal(JSON.parse(inspect.content[0].text).uploaded,false);
  for (const change of [{format:'json'},{confirm:false},{filename:'../test.png'},{filename:'sample.zip'},
    {packageData:'not.base64'},{packageData:'a'.repeat(4100004)},{kind:'bad'}]) {
    assert.equal((await call({...upload,...change})).isError,true);
  }
  assert.equal(requests.length,0);
});

test('discoverable design parts, simulated host telemetry and library catalog use portable identifiers',async()=>{
  const {requests,invoke,call}=stub(['preview:read','project:read','design:write']);
  const resource=await invoke('resources/read',{uri:'ting://components/catalog'});
  const {launcherDesign}=JSON.parse(resource.result.contents[0].text);
  assert.equal(Object.keys(launcherDesign.recipes).length,5);
  for (const [id,op] of Object.entries(launcherDesign.recipes)) {
    assert.equal(op.type,'buildFromParts');
    assert.equal(Object.keys(op.parts).length,11);
    assert.ok(Object.values(op.parts).every(v=>v===id));
  }
  const data=await call({projectId,includeLibrary:true},'ting_studio_list_assets');
  assert.equal(JSON.parse(data.content[0].text).library.length,16);
  const args={projectId,simulatedHostState:{activity:'repairing',progressPercent:50,bytesPerSecond:48000,etaSeconds:20}};
  await call(args,'ting_studio_prepare_preview');
  assert.deepEqual((await requests[1].json()).simulatedHostState,{...args.simulatedHostState,state:'downloading',busy:true});
  for (const extra of [{activity:'unknown'},{progressPercent:-1},{etaSeconds:1e10},{unknown:'value'}]) {
    assert.equal((await call({...args,simulatedHostState:extra},'ting_studio_prepare_preview')).isError,true);
  }
  assert.equal(requests.length,2);
  const fields=TING_TOOL_MAP.get('ting_studio_apply_operations').inputSchema.properties.operations.items.properties;
  assert.equal(fields.props.properties.visual.properties.timeline.maxItems,8);
  const {diagnostics}=validateStudioProjectOffline({nodes:{a:{kind:'text',props:{visual:{font:'url(foo)'}}}}});
  assert.ok(diagnostics.some(d=>d.code==='INVALID_VISUAL'));
});
