import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import { saveCiteEntry } from "@legalwork/types/lexorder-cite-tauri";
import type { LegalworkWorkspaceDirectoryEntry } from "../src/app/lib/legalwork-server";
import type { CitationDetail, CiteEntry } from "../src/lexorder/cite-check/tauri/cite-check-types";
// Set up the DOM before ReactDOM determines which input events the environment supports.
const dom = new Window({ url: "http://synthetic-workbench.invalid" });
const globals: (() => void)[] = [];
for (const [name, value] of Object.entries({
  window: dom, document: dom.document, navigator: dom.navigator,
  HTMLElement: dom.HTMLElement, HTMLInputElement: dom.HTMLInputElement,
  HTMLTextAreaElement: dom.HTMLTextAreaElement, HTMLButtonElement: dom.HTMLButtonElement,
  Node: dom.Node, Element: dom.Element, Document: dom.Document, DocumentFragment: dom.DocumentFragment,
  Text: dom.Text, SVGElement: dom.SVGElement, ShadowRoot: dom.ShadowRoot,
  Event: dom.Event, MouseEvent: dom.MouseEvent, CustomEvent: dom.CustomEvent,
  FocusEvent: dom.FocusEvent, InputEvent: dom.InputEvent, KeyboardEvent: dom.KeyboardEvent, PointerEvent: dom.PointerEvent,
  MutationObserver: dom.MutationObserver, ResizeObserver: dom.ResizeObserver,
  getComputedStyle: dom.getComputedStyle.bind(dom),
  requestAnimationFrame: dom.requestAnimationFrame.bind(dom), cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom),
  IS_REACT_ACT_ENVIRONMENT: true,
})) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  globals.push(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else Reflect.deleteProperty(globalThis, name);
  });
}

const { act, StrictMode } = await import("react");
const { createRoot } = await import("react-dom/client");
const { setLocale } = await import("../src/i18n");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { CiteCheckWorkbench } = await import("../src/lexorder/cite-check/workbench");
const { createCitationRequests } = await import("../src/lexorder/cite-check/tauri/requests");
const reportId = "20000000-0000-4000-8000-000000000001", oldId = "20000000-0000-4000-8000-000000000002";
const id = "30000000-0000-4000-8000-000000000001", sha = "a".repeat(64), at = "2026-12-08T01:00:00.000Z";
const legalText = "合成🙂法律原文\r\n不得改变 [17, 26)";
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
afterAll(async () => { await dom.happyDOM.close(); for (const restore of globals.reverse()) restore(); });
async function settle() { for (let i=0;i<32;i++) await Promise.resolve(); await new Promise(resolve=>setTimeout(resolve,0)); }
async function step(action: () => void | Promise<void>) { await act(async () => { await action(); await settle(); }); }
function button(label: string) { const result = Array.from(document.querySelectorAll('button')).find(node => node.textContent?.trim() === label || node.getAttribute('aria-label') === label); if (!result) throw new Error('Missing button: ' + label + '\n' + document.body.textContent); return result; }
async function click(label:string) { await step(()=>button(label).click()); }
function textArea(label:string) { const result=document.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${label}"]`);if(!result)throw new Error('Missing textarea '+label);return result; }
async function type(label:string,value:string){await step(()=>{const node=textArea(label);const set=Object.getOwnPropertyDescriptor(dom.HTMLTextAreaElement.prototype,'value')?.set;if(!set)throw new Error('Missing native value setter');set.call(node,value);node.dispatchEvent(new dom.Event('input',{bubbles:true}));});}
function fixture(options:{locale?:"en"|"de"|"zh";initial?:string;caseSource?:boolean;strict?:boolean}={}) {
  setLocale(options.locale??"zh");
  const material={id:reportId,name:"合成新稿.txt",version:2,isLatest:true,mimeType:"text/plain"};
  const legacy={...material,id:oldId,name:"旧报告与律师备注.txt",version:1,isLatest:false};
  const manuscript={documentId:reportId,parseRunId:sha,anchorId:"block-1",start:0,end:legalText.length};
  const entry:CiteEntry={authority:"合成法源引注",claim:"合成主张",quotedText:"",claimedPin:"",manuscript,lookup:{state:"UNSEARCHED"},pin:{state:"UNCHECKED",observed:"",note:""},support:{state:"UNREVIEWED",note:""},decision:{state:"QUERY",note:"旧律师备注：必须保留"}};
  let revision=1, stale=false, readbackFailure=false, readonly=false;
  const writes:Record<string,unknown>[]=[];const calls:{path:string;method:string;body:unknown}[]=[];
  const opened:{entry:LegalworkWorkspaceDirectoryEntry;focus?:string}[]=[];
  let guard:((action:()=>void)=>void)|null=null;
  const receipts:{id:string;workspaceId:string;sessionId:string;reportId:string;relativePath:string;sha256:string;byteLength:number;title:string;createdAt:string;format:string}[]=[];
  function detail(selected=reportId):CitationDetail & {workbenchRowId:string}{return {id,workbenchRowId:"1",revision,current:true,needsRecheck:false,entry:{...entry,manuscript:{...manuscript,documentId:selected}},history:[revision],author:"synthetic-lawyer",savedAt:at,quote:"NOT_QUOTED",canWrite:!readonly,canConfirm:!readonly,quoteContext:null,quoteDifference:null,citationLocator:{kind:"NONE",written:"",section:"",inherited:"",recorded:""},manuscript:{document:selected===oldId?legacy:material,text:legalText,location:"第 1 段",page:null},source:null};}
  const originalFetch=globalThis.fetch;
  const fetch=spyOn(globalThis,"fetch").mockImplementation(Object.assign(async(input: Parameters<typeof globalThis.fetch>[0],init?:Parameters<typeof globalThis.fetch>[1])=>{
    const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url), path=url.pathname, method=init?.method??"GET";
    const body:unknown=typeof init?.body==='string'?JSON.parse(init.body):null;calls.push({path,method,body});
    const selected=url.searchParams.get('reportId')??reportId;
    const response=(value:unknown,status=200)=>Response.json(value,{status});
    if(path.endsWith('/files/list'))return response({entries:options.caseSource?[{kind:"file",name:"本案法源.txt",path:"本案法源.txt",size:20}]:[],path:""});
    if(path.endsWith('/tauri/history'))return response({records:[material,legacy].map(document=>({document,citations:1,toReview:1,decided:0,unchecked:1,updatedAt:at})),canWrite:!readonly});
    if(path.endsWith('/research'))return response({documentId:sha,reportId:selected,sources:[],reviews:[],revisions:[],lookups:[],entries:[]});
    if(path.endsWith('/tauri/material'))return response({material:selected===oldId?legacy:material,document:{id:sha,title:material.name,kind:"text",blocks:[{id:"block-1",section:0,paragraph:1,text:legalText}],notes:[]},status:{state:"READY",label:"已读取",detail:"",generation:1,inProgress:false,canRetry:false,canRepairOcr:false,coverage:{totalUnits:1,ready:1,pending:[],failed:[],unsupported:[],truncated:[]}},nextOffset:null,items:[{documentId:selected,documentName:material.name,documentVersion:1,documentSha256:sha,runId:sha,anchorId:"block-1",location:{kind:"PARAGRAPH"},locationLabel:"第 1 段",excerpt:legalText}]});
    if(path.endsWith('/tauri/save')){
      writes.push(body&&typeof body==='object'?body:{});
      if(stale)return response({code:"lexorder_cite_entry_revision",message:"核引已被另一律师修改；本处编辑没有覆盖已有记录。"},409);
      if(!body||typeof body!=="object"||!("value"in body))throw new Error("Missing save body");
      const parsed=saveCiteEntry.parse(body.value);entry.decision=parsed.entry.decision;revision++;return response({id,revision});
    }
    if(path.endsWith('/tauri/export')&&method==='POST'){
      const format=body&&typeof body==='object'&&'format'in body?String(body.format):"docx";
      const saved={id:"50000000-0000-4000-8000-00000000000"+(receipts.length+1),workspaceId:"synthetic-case",sessionId:"synthetic-session",reportId,relativePath:`文书/核引/2026-12-08T01-00-00-000Z_40000000-0000-4000-8000-00000000000${receipts.length+1}_合成固定稿.${format}`,sha256:String(receipts.length+1).repeat(64),byteLength:12,title:"合成固定稿",createdAt:at,format};receipts.push(saved);return response({receipt:saved,fileName:saved.title+'.'+format,mimeType:'application/octet-stream',base64:btoa('fixed export')});
    }
    if(path.endsWith('/tauri/exports'))return response(receipts);
    if(path.includes('/tauri/exports/')){const saved=receipts.find(saved=>path.endsWith(saved.id));return saved?response({receipt:saved,base64:btoa('fixed export')}):response({code:"not_found",message:"Missing"},404);}
    if(path.endsWith('/tauri')){
      if(readbackFailure)return response({code:"synthetic_read_failed",message:"合成回读失败"},503);
      if(url.searchParams.get('view')==='marks')return response({items:[{id,revision,authority:entry.authority,decision:entry.decision.state,page:null,paragraph:1,text:entry.authority,start:0}],truncated:false});
      if(url.searchParams.has('citation'))return response(detail(selected));
      const d=detail(selected);return response({items:[{id,revision,manuscript:d.manuscript.document,authority:entry.authority,needsRecheck:false,lookup:entry.lookup.state,quote:'NOT_QUOTED',pin:entry.pin.state,support:entry.support.state,decision:entry.decision.state,source:null,hasClaimedPin:false,sourceKind:null,sourceUrl:null,lookupNote:null,citationLocator:d.citationLocator}],canWrite:!readonly,canConfirm:!readonly,truncated:false});
    }
    throw new Error('Unexpected citation request '+method+' '+url.href);
  },{preconnect:originalFetch.preconnect}));
  const client=createLegalworkServerClient({baseUrl:"http://synthetic-workbench.invalid",token:"synthetic-host-token"});
  const scope={client,workspaceId:"synthetic-case",sessionId:"synthetic-session"};
  const container=document.createElement('div');document.body.append(container);const root=createRoot(container);
  const props={...scope,initialReportId:options.initial,onOpenSource:(entry:LegalworkWorkspaceDirectoryEntry,focus?:string)=>opened.push({entry,focus}),onLeaveGuard:(next:typeof guard)=>{guard=next;}};
  const render = (sessionId = props.sessionId) => step(() => {
    const workbench = <CiteCheckWorkbench {...props} sessionId={sessionId}/>;
    root.render(options.strict ? <StrictMode>{workbench}</StrictMode> : workbench);
  });
  const api={scope,calls,writes,opened,receipts,container,entry,detail,setStale:(next:boolean)=>{stale=next;},setReadbackFailure:(next:boolean)=>{readbackFailure=next;},setReadonly:(next:boolean)=>{readonly=next;},leave:(action:()=>void)=>guard?.(action),render:()=>render(),rerender:render};
  cleanups.push(async()=>{await step(()=>root.unmount());container.remove();fetch.mockRestore();});return api;
}

test("ported history opens legacy reports with notes and retained text without inventing an original",async()=>{
  const f=fixture();await f.render();expect(document.querySelector('ul[aria-label="核引历史"]')).not.toBeNull();
  const legacy=Array.from(document.querySelectorAll('button')).find(node=>node.textContent?.includes('旧报告与律师备注.txt'));if(!legacy)throw new Error('Missing actual history row');await step(()=>legacy.click());
  expect(f.calls.some(call=>call.path.endsWith('/tauri/material'))).toBe(true);expect(document.body.textContent).toContain('未记录原件字节');
  await step(()=>document.getElementById('cite-row-'+id)?.click());
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();expect(textArea('处理理由').value).toBe('旧律师备注：必须保留');
  expect(button('保留').disabled).toBe(true);expect(f.writes).toHaveLength(0);expect(document.body.textContent).toContain(legalText);
});
test("human decisions require a reason and Save, preserving original request/revision protocol",async()=>{
  const f=fixture({initial:reportId});await f.render();await step(()=>document.getElementById('cite-row-'+id)?.click());
  await click('要求修正');await type('处理理由','合成逐条核验理由');expect(f.writes).toHaveLength(0);await click('保存处理');
  expect(f.writes).toHaveLength(1);const saved=f.writes[0];expect(saved.reportId).toBe(reportId);expect(saved.value).toMatchObject({id,expectedRevision:1,entry:{decision:{state:'CORRECT',note:'合成逐条核验理由'}}});
  expect(JSON.stringify(saved)).toMatch(/"requestId":"[a-f\d-]{36}"/u);expect(textArea('处理理由').value).toBe('合成逐条核验理由');expect(document.body.textContent).not.toContain('待保存');
});
test("a revision conflict retains the draft and the original leave confirmation",async()=>{
  const f=fixture({initial:reportId});f.setStale(true);await f.render();await step(()=>document.getElementById('cite-row-'+id)?.click());await click('要求修正');await type('处理理由','冲突时的本地理由');await click('保存处理');
  expect(document.body.textContent).toContain('本处编辑没有覆盖已有记录');expect(textArea('处理理由').value).toBe('冲突时的本地理由');expect(f.entry.decision.note).toBe('旧律师备注：必须保留');
  let left=false;await step(()=>f.leave(()=>{left=true;}));expect(left).toBe(false);expect(document.body.textContent).toContain('离开当前任务');await click('继续编辑');expect(left).toBe(false);expect(textArea('处理理由').value).toBe('冲突时的本地理由');
});
test("actual exported-report controls reopen the fixed original receipt rather than exporting again",async()=>{
  const f=fixture({initial:reportId});await f.render();await click('导出核引 Word');expect(f.receipts).toHaveLength(1);await click('打开本次导出');expect(f.opened[0].entry.path).toBe(f.receipts[0].relativePath);expect(f.opened[0].entry.sourceLocator?.expectedSha256).toBe(f.receipts[0].sha256);
  await click('导出核引 CSV');expect(f.receipts).toHaveLength(2);await click('全部核引');
  const first=document.getElementById('cite-saved-export:'+f.receipts[0].relativePath);if(!first)throw new Error('Missing original exported-report item');await step(()=>first.click());
  expect(f.opened.at(-1)?.entry.path).toBe(f.receipts[0].relativePath);expect(f.calls.filter(call=>call.method==='POST'&&call.path.endsWith('/tauri/export'))).toHaveLength(2);expect(f.calls.some(call=>call.path.endsWith('/tauri/exports/'+f.receipts[0].id))).toBe(true);
});
test.each([['en','All cite checks','Request correction','Decision reason'],['de','Alle Zitierprüfungen','Korrektur verlangen','Entscheidungsgrund']] as const)("ported labels use %s while exact legal text and notes remain untouched",async(locale,back,correct,reason)=>{
  const f=fixture({initial:reportId,locale});await f.render();expect(document.body.textContent).toContain(back);await step(()=>document.getElementById('cite-row-'+id)?.click());expect(button(correct)).toBeDefined();expect(textArea(reason).value).toBe('旧律师备注：必须保留');expect(document.body.textContent).toContain(legalText);expect(f.writes).toHaveLength(0);
});
test("Sources offers actual case files without another report input, while all historical checks remain reopenable",async()=>{
  const f=fixture({initial:reportId,caseSource:true});await f.render();await click('法源');
  const selector=document.querySelector<HTMLSelectElement>('select[aria-label^="法源文件"]');expect(selector).not.toBeNull();
  const names=Array.from(selector?.options??[],option=>option.textContent);expect(names).toContain('本案法源.txt · V1');expect(names.some(name=>name?.includes('旧报告与律师备注'))).toBe(false);expect(names.some(name=>name?.includes('合成新稿.txt'))).toBe(false);
  await click('全部核引');const history=document.querySelector('ul[aria-label="核引历史"]');expect(history?.textContent).toContain('合成新稿.txt');expect(history?.textContent).toContain('旧报告与律师备注.txt');
});
test("successful save followed by failed readback retries only reads and keeps the original revision receipt",async()=>{
  const f=fixture({initial:reportId});await f.render();await step(()=>document.getElementById('cite-row-'+id)?.click());await click('要求修正');await type('处理理由','合成保存成功回读失败理由');f.setReadbackFailure(true);await click('保存处理');expect(f.writes).toHaveLength(1);expect(document.body.textContent).toContain('合成回读失败');
  await step(()=>f.leave(()=>{}));expect(document.body.textContent).toContain('已保存，回读尚未完成');f.setReadbackFailure(false);await click('重试读取');expect(f.writes).toHaveLength(1);expect(f.entry.decision.note).toBe('合成保存成功回读失败理由');
});
test("StrictMode effect replay keeps the mounted citation workspace usable",async()=>{
  const f=fixture({initial:reportId,strict:true});await f.render();
  expect(document.body.textContent).not.toContain('此核引工作台已关闭');
  expect(document.getElementById('cite-row-'+id)).not.toBeNull();
  await step(()=>document.getElementById('cite-row-'+id)?.click());
  await click('要求修正');await type('处理理由','合成：开发模式复挂载后仍可保存');await click('保存处理');
  expect(f.writes).toHaveLength(1);expect(f.entry.decision.note).toBe('合成：开发模式复挂载后仍可保存');
});

test("disposed host adapters reject later writes before crossing the session boundary",async()=>{
  const f=fixture({locale:"en"});const api=createCitationRequests(f.scope,{},reportId);api.dispose();await expect(api.writeCase(f.scope.workspaceId,'save-cite-entry',{})).rejects.toThrow('closed');expect(f.calls).toHaveLength(0);
});
