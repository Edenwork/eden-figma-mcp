import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { WebSocket } from "ws";
import { execFileSync } from "node:child_process";
import { once } from "node:events";

test("MCP stdio、回環配對、六個工具與重複操作", async t => {
  const client = new Client({name:"test", version:"1"});
  const transport = new StdioClientTransport({command:process.execPath,args:["dist/server/index.js"]});
  t.after(async () => client.close());
  await client.connect(transport);
  const call = async (name,args={}) => {
    const result = await client.callTool({name,arguments:args});
    return {error:result.isError, data:JSON.parse(result.content[0].text)};
  };
  const tools = await client.listTools();
  assert.deepEqual(tools.tools.map(tool=>tool.name).sort(), ["get_operation","get_selection","get_status","request_card","request_organize_copy","request_vertical_copy"]);
  assert.equal((await call("get_status")).data.paired,false);
  assert.equal((await call("get_selection")).data.code,"UNPAIRED");
  const bad = new WebSocket("ws://127.0.0.1:38471/eden");
  await once(bad,"open");
  bad.send(JSON.stringify({version:1,requestId:"bad",type:"get_selection",payload:{}}));
  assert.equal((await once(bad,"close"))[0],1008);
  const code = execFileSync(process.execPath,["dist/server/pair.js"],{encoding:"utf8"}).trim();
  const wrong = new WebSocket("ws://127.0.0.1:38471/eden");
  await once(wrong,"open");
  wrong.send(JSON.stringify({version:1,requestId:"wrong",type:"pair",payload:{code:code==="10000000"?"10000001":"10000000",pluginVersion:"0.3.0"}}));
  assert.equal((await once(wrong,"close"))[0],1008);
  const ws = new WebSocket("ws://localhost:38471/eden");
  t.after(()=>ws.terminate());
  await once(ws,"open");
  ws.send(JSON.stringify({version:1,requestId:"pair",type:"pair",payload:{code,pluginVersion:"0.3.0"}}));
  assert.equal(JSON.parse((await once(ws,"message"))[0]).type,"paired");
  let copies = 0, state = "unknown", loseResponse = false;
  const cardRequests = [];
  const organizeRequests = [];
  ws.on("message",raw=>{
    const req = JSON.parse(raw);
    let data;
    if(req.type==="get_selection") data={selectionRef:"s1",name:"Source",width:320,height:160,background:{color:"#FFFFFF",opacity:1},childCount:2};
    else if (req.type === "request_organize_copy") {
      organizeRequests.push(req.payload);
      data = { operationId: req.payload.operationId, state: "pending", organizePlan: {
        name:"Source · Organized", x:384, y:0, width:320, height:160, renames:[], layouts:[], retained:[]
      } };
    }
    else if (req.type === "request_card") {
      cardRequests.push(req.payload);
      const { operationId, ...plan } = req.payload;
      data = { operationId, state: "pending", cardPlan: { ...plan, reservedHeight: 1200 } };
    }
    else {
      if(req.type==="request_vertical_copy" && state==="unknown") state="pending";
      data={operationId:req.payload.operationId,state};
    }
    if (loseResponse && req.type === "request_vertical_copy") { loseResponse = false; return; }
    ws.send(JSON.stringify({version:1,requestId:req.requestId,type:"response",payload:{ok:true,data}}));
  });
  assert.equal((await call("get_status")).data.paired,true);
  assert.equal((await call("get_selection")).data.childCount,2);
  assert.equal((await call("request_vertical_copy",{selectionRef:"s1",operationId:"op"})).data.state,"pending");
  assert.equal(copies,0);
  state="applied"; copies++;
  assert.equal((await call("get_operation",{operationId:"op"})).data.state,"applied");
  assert.equal((await call("request_vertical_copy",{selectionRef:"s1",operationId:"op"})).data.state,"applied");
  assert.equal(copies,1);
  loseResponse = true;
  assert.equal((await call("request_vertical_copy",{selectionRef:"s1",operationId:"op"})).data.code,"TIMEOUT");
  assert.equal((await call("get_operation",{operationId:"op"})).data.state,"applied");
  assert.equal(copies,1);
  const invalid = await client.callTool({name:"request_vertical_copy",arguments:{selectionRef:"s1",operationId:"op",approve:true}});
  assert.equal(invalid.isError,true);
  const card = { operationId: "card", position: { x: 1000, y: 0 }, card: { name: "Sample", title: "Title", description: "Description", buttonText: "Open" } };
  assert.equal((await call("request_card", card)).data.cardPlan.card.width, 320);
  assert.equal(cardRequests.length, 1);
  const invalidCard = await client.callTool({ name: "request_card", arguments: { ...card, approve: true } });
  assert.equal(invalidCard.isError, true);
  assert.equal(cardRequests.length, 1);
  const organize = { operationId:"organize", selectionRef:"s1" };
  assert.equal((await call("request_organize_copy",organize)).data.organizePlan.name,"Source · Organized");
  assert.equal(organizeRequests.length,1);
  assert.equal((await client.callTool({ name:"request_organize_copy", arguments:{...organize, nodeId:"arbitrary", approve:true} })).isError,true);
  assert.equal(organizeRequests.length,1);
  ws.close(); await once(ws,"close");
  assert.equal((await call("get_status")).data.paired,false);
});
