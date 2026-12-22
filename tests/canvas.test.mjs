import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({entryPoints:["src/plugin/canvas.ts"],bundle:true,format:"esm",platform:"node",write:false});
const {CanvasSession} = await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].text).toString("base64"));
let serial=0;
function fixture() {
  const white=[{type:"SOLID",color:{r:1,g:1,b:1}}];
  const page={id:"page",children:[],selection:[]};
  function node(type, fields) {
    return {id:String(++serial),type,name:type,x:0,y:0,width:1,height:1,rotation:0,locked:false,visible:true,
      fills:white,strokes:[],effects:[],opacity:1,blendMode:"NORMAL",cornerRadius:0,isMask:false,
      resize(w,h){this.width=w;this.height=h;}, ...fields};
  }
  function frame(fields) {
    const f=node("FRAME",{layoutMode:"NONE",children:[],parent:page,...fields});
    f.appendChild=function(child){this.children=this.children.filter(c=>c!==child);this.children.push(child);};
    f.clone=function(){
      const duplicate=frame({...this,id:String(++serial),children:this.children.map(child=>node("RECTANGLE",{...child,id:String(++serial)}))});
      page.children.push(duplicate);return duplicate;
    };
    f.remove=function(){this.removed=true;page.children=page.children.filter(n=>n!==this);};
    Object.defineProperty(f,"absoluteBoundingBox",{get(){return {x:this.x,y:this.y,width:this.width,height:this.height};}});
    return f;
  }
  const source=frame({name:"Source",width:320,height:160,children:[
    node("RECTANGLE",{name:"A",x:16,y:16,width:288,height:56}),
    node("RECTANGLE",{name:"B",x:16,y:88,width:288,height:56,fills:[{type:"SOLID",color:{r:0,g:0,b:0}}]})
  ]});
  page.children=[source]; page.selection=[source];
  globalThis.figma={currentPage:page,mixed:Symbol("mixed")};
  return {page,source,session:new CanvasSession(()=>{})};
}
test("預覽、確認、回讀、去重、原稿比對（畫布替身）",()=>{
  const {page,source,session}=fixture();
  const ref=session.selection().selectionRef;
  assert.equal(session.request(ref,"op").state,"pending");
  assert.equal(page.children.length,1);
  session.decide("op",true);
  const result=session.get("op");
  assert.equal(result.state,"applied");
  assert.equal(result.sourceUnchanged,true);
  assert.deepEqual(result.differences,[]);
  assert.equal(page.children.length,2);
  assert.equal(page.selection[0],source);
  session.decide("op",true);
  assert.equal(session.request(ref,"op").state,"applied");
  assert.throws(()=>session.request("different","op"),{code:"CONFLICT"});
  assert.equal(page.children.length,2);
  page.children[1].width=321;
  assert.ok(session.get("op").differences.length);
});
test("取消、改選、異動、占用、逾期、斷線、無效選取（畫布替身）",()=>{
  for(const action of ["cancel","selection","mutation","occupied","expiry","disconnect"]){
    const {page,source,session}=fixture();
    const ref=session.selection().selectionRef;
    session.request(ref,"op");
    if(action==="cancel") session.decide("op",false);
    if(action==="selection") page.selection=[];
    if(action==="mutation") source.children[0].width=287;
    if(action==="occupied") page.children.push({id:"blocker",absoluteBoundingBox:{x:384,y:0,width:100,height:100}});
    if(action==="disconnect") session.reset();
    const originalNow=Date.now;
    if(action==="expiry") Date.now=()=>originalNow()+121000;
    try {session.decide("op",true);} finally {Date.now=originalNow;}
    assert.ok(["cancelled","expired","unknown"].includes(session.get("op").state),action);
    assert.equal(page.children.filter(n=>n.type==="FRAME").length,1,action);
  }
  const {page,source,session}=fixture();
  for(const selection of [[],[source,source.children[0]],[source.children[0]]]){
    page.selection=selection;assert.throws(()=>session.selection(),{code:"INVALID_SELECTION"});
  }
});
