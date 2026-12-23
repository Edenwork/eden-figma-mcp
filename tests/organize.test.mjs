import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const bundle = await build({
  stdin: { contents: 'export { CanvasSession } from "./src/plugin/canvas.ts"; export { operation } from "./src/shared/protocol.ts";', resolveDir: process.cwd() },
  bundle: true, format: "esm", platform: "node", write: false
});
const { CanvasSession, operation } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"));

function fixture() {
  let serial = 0;
  const page = { id: "page", children: [], selection: [] };
  const nodes = [];
  function make(type, spec) {
    let x = spec.x, y = spec.y, width = spec.width, height = spec.height;
    const node = { id: String(++serial), type, name: spec.name, parent: page,
      locked: false, visible: true, isMask: false, rotation: 0, opacity: 1, blendMode: "NORMAL",
      fills: [{type:"SOLID",color:{r:1,g:1,b:1}}], strokes: [], effects: [], cornerRadius: 0,
      layoutSizingHorizontal: "FIXED", layoutSizingVertical: "FIXED", layoutPositioning: "AUTO",
      constraints: { horizontal: "MIN", vertical: "MIN" }, layoutMode: "NONE", layoutWrap: "NO_WRAP",
      primaryAxisAlignItems: "MIN", counterAxisAlignItems: "MIN", primaryAxisSizingMode: "FIXED", counterAxisSizingMode: "FIXED",
      paddingTop: 0, paddingRight: 0, paddingBottom: 0, paddingLeft: 0, itemSpacing: 0, itemReverseZIndex: false, strokesIncludedInLayout: false,
      visualMark:1, vectorNetwork: {vertices:[{x:0,y:0},{x:10,y:10}],segments:[{start:0,end:1}]},
      exportAsync:async function(){return Uint8Array.from([this.visualMark]);}, arcData:{startingAngle:0,endingAngle:6.28,innerRadius:0},
      characters: spec.characters ?? "fictional private text", fontSize: spec.fontSize ?? 14, fontName: {family:"Inter",style:"Regular"},
      textAutoResize: "NONE", children: [],
      getStyledTextSegments() { return [{ characters: this.characters, fontName: this.fontName, fontSize: this.fontSize }]; },
      get x() {
        if (this.parent.layoutMode === "HORIZONTAL") return this.parent.paddingLeft +
          this.parent.children.slice(0,this.parent.children.indexOf(this)).reduce((total,child)=>total+child.width+this.parent.itemSpacing,0);
        if (this.parent.layoutMode === "VERTICAL") {
          if (this.parent.counterAxisAlignItems === "CENTER") return this.parent.paddingLeft+(this.parent.width-this.parent.paddingLeft-this.parent.paddingRight-this.width)/2;
          if (this.parent.counterAxisAlignItems === "MAX") return this.parent.width-this.parent.paddingRight-this.width;
          return this.parent.paddingLeft;
        }
        return x;
      },
      set x(value) { x = value; },
      get y() {
        if (this.parent.layoutMode === "VERTICAL") return this.parent.paddingTop +
          this.parent.children.slice(0,this.parent.children.indexOf(this)).reduce((total,child)=>total+child.height+this.parent.itemSpacing,0);
        if (this.parent.layoutMode === "HORIZONTAL") {
          if (this.parent.counterAxisAlignItems === "CENTER") return this.parent.paddingTop+(this.parent.height-this.parent.paddingTop-this.parent.paddingBottom-this.height)/2;
          if (this.parent.counterAxisAlignItems === "MAX") return this.parent.height-this.parent.paddingBottom-this.height;
          return this.parent.paddingTop;
        }
        return y;
      },
      set y(value) { y = value; },
      get width() {
        if (this.layoutSizingHorizontal === "FILL" && this.parent !== page) return this.parent.width-this.parent.paddingLeft-this.parent.paddingRight;
        return width;
      },
      get height() {
        if (this.layoutSizingVertical === "FILL" && this.parent !== page) return this.parent.height-this.parent.paddingTop-this.parent.paddingBottom;
        return height;
      },
      get absoluteBoundingBox() { return { x:this.x,y:this.y,width:this.width,height:this.height }; },
      get absoluteRenderBounds() { return this.absoluteBoundingBox; },
      resizeWithoutConstraints(w,h) { width=w; height=h; },
      appendChild(child) {
        child.parent.children = child.parent.children.filter(value=>value!==child);
        child.parent=this; this.children.push(child);
      },
      insertChild(index, child) {
        child.parent.children = child.parent.children.filter(value=>value!==child);
        child.parent=this; this.children.splice(index,0,child);
      },
      clone() {
        function cloneNode(original) {
          const duplicate = make(original.type, { name: original.name, x:original.x, y:original.y,width:original.width,height:original.height,
            characters:original.characters,fontSize:original.fontSize });
          for (const key of ["fills","strokes","effects","layoutMode","layoutWrap","primaryAxisAlignItems","counterAxisAlignItems",
            "primaryAxisSizingMode","counterAxisSizingMode","paddingTop","paddingRight","paddingBottom","paddingLeft","itemSpacing",
            "layoutSizingHorizontal","layoutSizingVertical","textAutoResize","fontName","visible","locked","opacity","blendMode","rotation","visualMark","arcData"])
            duplicate[key] = structuredClone(original[key]);
          try { duplicate.vectorNetwork=structuredClone(original.vectorNetwork); }
          catch { Object.defineProperty(duplicate,"vectorNetwork",{get(){throw Error("native vector inaccessible");}}); }
          for (const child of original.children) duplicate.appendChild(cloneNode(child));
          return duplicate;
        }
        return cloneNode(this);
      },
      remove() {
        for (const child of [...this.children]) child.remove();
        this.parent.children=this.parent.children.filter(value=>value!==this); this.removed=true;
      }
    };
    page.children.push(node); nodes.push(node); return node;
  }
  const root = make("FRAME",{name:"Source",x:0,y:0,width:320,height:192});
  for (const [index,y] of [16,104].entries()) {
    const row = make("FRAME",{name:"Frame "+(index+1),x:16,y,width:288,height:72});
    root.appendChild(row);
    row.appendChild(make("RECTANGLE",{name:"Rectangle 1",x:8,y:16,width:128,height:40}));
    row.appendChild(make(index === 0 ? "TEXT" : "RECTANGLE",{name:index === 0?"Text 1":"Custom Illustration",x:152,y:16,width:128,height:40,fontSize:20}));
  }
  page.selection=[root];
  globalThis.figma = { currentPage: page, mixed: Symbol("mixed"), loadFontAsync: async()=>{}, createFrame:()=>{ const node=make("FRAME",{name:"Frame",x:0,y:0,width:100,height:100}); node.fills=[]; node.clipsContent=false; return node; } };
  return {page,root,make,nodes,session:new CanvasSession(()=>{})};
}

test("整理預覽、巢狀排版、智慧命名、跨軸 Fill、原稿與回讀（畫布替身）", async () => {
  const {page,root,session}=fixture();
  const ref=session.selection().selectionRef;
  const pending=await session.requestOrganize(ref,"organize");
  assert.equal(pending.state,"pending");
  assert.equal(page.children.length,1);
  assert.equal(pending.organizePlan.layouts.length,3);
  assert.deepEqual(pending.organizePlan.layouts.map(value=>value.direction),["VERTICAL","HORIZONTAL","HORIZONTAL"]);
  assert.equal(pending.organizePlan.renames.find(value=>value.from==="Text 1").to,"Heading");
  assert.equal(pending.organizePlan.renames.some(value=>value.from==="Custom Illustration"),false);
  assert.throws(()=>session.request(ref,"organize"),{code:"CONFLICT"});
  assert.throws(()=>session.request(ref,"other"),{code:"CONFLICT"});
  await Promise.all([session.decide("organize",true),session.decide("organize",true)]);
  const result=session.get("organize");
  assert.equal(result.state,"applied",JSON.stringify(result));
  assert.equal(result.sourceUnchanged,true);
  assert.deepEqual(result.differences,[]);
  assert.equal(result.organized.nodeCount,7);
  assert.equal(page.children.length,2);
  assert.equal(root.layoutMode,"NONE");
  assert.equal(root.children[0].name,"Frame 1");
  const copy=page.children[1];
  assert.equal(copy.layoutMode,"VERTICAL");
  assert.equal(copy.children[0].layoutMode,"HORIZONTAL");
  assert.equal(copy.children[0].layoutSizingHorizontal,"FILL");
  assert.equal(copy.children[1].children[1].name,"Custom Illustration");
  assert.equal(copy.children[0].children[1].characters,root.children[0].children[1].characters);
  assert.equal(JSON.stringify(result).includes("fictional private text"),false);
  assert.ok(operation.safeParse(JSON.parse(JSON.stringify(result))).success);
  assert.equal((await session.requestOrganize(ref,"organize")).state,"applied");
  assert.equal(page.children.length,2);
  copy.resizeWithoutConstraints(400,192);
  assert.equal(copy.children[0].width,368);
  assert.ok(session.get("organize").differences.length);
});

test("保留既有排版與不確定排列、拒絕不支援來源", async () => {
  const {root,session}=fixture();
  root.children[0].children[1].y=20;
  root.children[1].layoutMode="HORIZONTAL";
  root.children[1].paddingLeft=8; root.children[1].paddingRight=8;
  root.children[1].paddingTop=16; root.children[1].paddingBottom=16; root.children[1].itemSpacing=16;
  const plan=(await session.requestOrganize(session.selection().selectionRef,"op")).organizePlan;
  assert.ok(plan.retained.some(value=>value.reason==="AMBIGUOUS_LAYOUT"));
  assert.ok(plan.retained.some(value=>value.reason==="EXISTING_LAYOUT"));
  await session.decide("op",true);
  assert.equal(session.get("op").state,"applied");
  const other=fixture();
  other.root.children[0].children[0].locked=true;
  await assert.rejects(other.session.requestOrganize(other.session.selection().selectionRef,"op"),{code:"UNSUPPORTED_LAYOUT"});
});

test("整理副本取消、逾期、深層來源變更、占用、斷線及字型失敗（畫布替身）", async () => {
  for (const action of ["cancel","expiry","mutation","occupied","disconnect","font"]) {
    const {page,root,session}=fixture();
    let release, reject;
    figma.loadFontAsync=()=>new Promise((resolve,fail)=>{release=resolve;reject=fail;});
    await session.requestOrganize(session.selection().selectionRef,"op");
    const pending=session.decide("op",true);
    const now=Date.now;
    try {
      if(action==="cancel") session.decide("op",false);
      if(action==="expiry") Date.now=()=>now()+121000;
      if(action==="mutation") root.children[0].children[1].characters="changed";
      if(action==="occupied") page.children.push({id:"block",absoluteBoundingBox:{x:384,y:0,width:40,height:40}});
      if(action==="disconnect") session.reset();
      if(action==="font") reject(Error("missing font")); else release();
      await pending;
      assert.ok(["cancelled","expired","unknown","failed"].includes(session.get("op").state), action);
      assert.equal(page.children.filter(node=>node.type==="FRAME").length,1,action);
    } finally { Date.now=now; }
  }
});

test("整理副本驗證失敗時移除本次副本", async () => {
  const {root,page,session}=fixture();
  const clone=root.clone;
  root.clone=()=>{ const copy=clone.call(root); copy.children[0].children[0].fills=[]; return copy; };
  await session.requestOrganize(session.selection().selectionRef,"op");
  await session.decide("op",true);
  assert.equal(session.get("op").state,"failed");
  assert.equal(page.children.length,1);
  assert.equal(root.children[0].children[0].fills.length,1);
});


test("Stitch 普通群組轉 Frame，保留群組內文字及原稿", async () => {
  const {root,page,session}=fixture();
  const group=root.children[0];
  group.type="GROUP";
  group.name="Group 12";
  group.resizeWithoutConstraints(272,40);
  group.children[0].x=0; group.children[0].y=0;
  group.children[1].x=144; group.children[1].y=0;
  const plan=(await session.requestOrganize(session.selection().selectionRef,"group")).organizePlan;
  assert.ok(plan.layouts.some(change=>change.convertGroup && change.path.join(".")==="0"));
  assert.ok(plan.renames.some(rename=>rename.from==="Group 12" && rename.to==="Horizontal Row"));
  await session.decide("group",true);
  const result=session.get("group");
  assert.equal(result.state,"applied",JSON.stringify(result));
  assert.equal(result.sourceUnchanged,true);
  assert.deepEqual(result.differences,[]);
  assert.equal(page.children[1].children[0].type,"FRAME");
  assert.equal(page.children[1].children[0].children[1].characters,group.children[1].characters);
  assert.equal(group.type,"GROUP");
  assert.ok(result.organized.layouts.some(value=>value.convertedGroup));
});

test("不規則間距與置中對齊，透明間隔保留原幾何", async () => {
  const {root,page,make,session}=fixture();
  for (const child of [...root.children]) child.remove();
  root.resizeWithoutConstraints(320,220);
  const specs=[{x:110,y:10,width:100,height:30},{x:60,y:60,width:200,height:30},{x:120,y:145,width:80,height:30}];
  for (const [index,shape] of specs.entries()) root.appendChild(make("RECTANGLE",{...shape,name:"Rectangle "+index}));
  const plan=(await session.requestOrganize(session.selection().selectionRef,"irregular")).organizePlan;
  assert.equal(plan.layouts[0].alignment,"CENTER");
  assert.deepEqual(plan.layouts[0].spacers,[{before:1,size:20},{before:2,size:55}]);
  await session.decide("irregular",true);
  const result=session.get("irregular");
  assert.equal(result.state,"applied",JSON.stringify(result));
  assert.equal(result.organized.nodeCount,6);
  assert.equal(result.organized.layouts[0].alignment,"CENTER");
  assert.equal(page.children[1].children.filter(node=>node.name==="Layout Spacer").length,2);
  assert.deepEqual(result.differences,[]);
  assert.ok(operation.safeParse(JSON.parse(JSON.stringify(result))).success);
});

test("複雜群組樣式及重疊等不確定排列保留", async () => {
  const {root,session}=fixture();
  root.children[0].type="GROUP";
  root.children[0].opacity=0.5;
  root.children[0].name="Group 2";
  root.children[1].children[1].x=20;
  const plan=(await session.requestOrganize(session.selection().selectionRef,"retain")).organizePlan;
  assert.ok(plan.retained.some(value=>value.reason==="GROUP_RETAINED"));
  assert.ok(plan.retained.some(value=>value.reason==="AMBIGUOUS_LAYOUT"));
  await session.decide("retain",true);
  assert.equal(session.get("retain").state,"applied");
});


test("真實匯入的深層圖層、向量與橢圓留存，超過舊版 24 節點可處理", async () => {
  const {root,make,session,page}=fixture();
  for (const child of [...root.children]) child.remove();
  root.resizeWithoutConstraints(320,900);
  let inner=root;
  for (let i=0;i<6;i++) {
    const frame=make("FRAME",{name:"Container",x:0,y:0,width:320,height:900});
    inner.appendChild(frame); inner=frame;
  }
  for (let i=0;i<25;i++) inner.appendChild(make(i===0?"VECTOR":i===1?"ELLIPSE":"RECTANGLE",
    {name:i===0?"Vector 1":i===1?"Ellipse 1":"Rectangle "+i,x:16,y:i*30,width:40,height:20}));
  inner.children[0].rotation=10;
  Object.defineProperty(inner.children[0],"vectorPaths",{get(){throw Error("Native vectorPaths unavailable");}});
  const plan=(await session.requestOrganize(session.selection().selectionRef,"large")).organizePlan;
  assert.ok(plan.retained.some(value=>value.reason==="AMBIGUOUS_LAYOUT"));
  await session.decide("large",true);
  const result=session.get("large");
  assert.equal(result.state,"applied",JSON.stringify(result));
  assert.equal(result.organized.nodeCount,32);
  assert.deepEqual(result.differences,[]);
  assert.equal(page.children.length,2);
});

test("不可讀匯入向量改用本機影像快照，保留排列並檢查後續變更", async () => {
  const {root,page,session}=fixture();
  const vector=root.children[0].children[0];
  vector.type="VECTOR";
  Object.defineProperty(vector,"vectorNetwork",{get(){throw Error("native vector inaccessible");}});
  const plan=(await session.requestOrganize(session.selection().selectionRef,"opaque")).organizePlan;
  assert.ok(plan.retained.some(item=>item.path.join(".")==="0"));
  assert.equal(page.children.length,1);
  await session.decide("opaque",true);
  const applied=await session.getVerified("opaque");
  assert.equal(applied.state,"applied",JSON.stringify(applied));
  assert.deepEqual(applied.differences,[]);
  page.children[1].children[0].children[0].visualMark=2;
  assert.ok((await session.getVerified("opaque")).differences.includes("副本向量視覺已變更"));
});
test("不可讀向量在核准前改變視覺時拒絕寫入", async () => {
  const {root,page,session}=fixture();
  const vector=root.children[0].children[0];
  vector.type="VECTOR";
  Object.defineProperty(vector,"vectorNetwork",{get(){throw Error("native vector inaccessible");}});
  await session.requestOrganize(session.selection().selectionRef,"opaque-stale");
  vector.visualMark=2;
  await session.decide("opaque-stale",true);
  assert.equal(session.get("opaque-stale").state,"failed");
  assert.equal(page.children.length,1);
});
