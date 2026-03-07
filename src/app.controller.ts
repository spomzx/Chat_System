import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';

@Controller()
export class AppController {
  @Get('/chat')
  chat(@Res() res: Response) {
    res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"/>
<title>CQ Chat Console</title>
<style>
body{font-family:Arial;margin:0}.wrap{display:flex;height:100vh}
.left{width:320px;border-right:1px solid #ddd;padding:12px;overflow:auto}
.right{flex:1;padding:12px;display:flex;flex-direction:column}
.msgbox{flex:1;border:1px solid #ddd;border-radius:8px;padding:12px;overflow:auto}
.row{display:flex;gap:8px;margin-top:8px}input{flex:1;padding:8px}button{padding:8px 14px}
.store{font-weight:700;margin-top:10px}
.conv{cursor:pointer;padding:8px;border-radius:8px;margin:6px 0;border:1px solid #eee}
.conv.active{border-color:#999;background:#fafafa}
.badge{display:inline-block;min-width:18px;padding:2px 6px;border-radius:10px;background:#f33;color:#fff;font-size:12px;float:right}
.meta{color:#999;font-size:12px}.in{margin:6px 0}.out{margin:6px 0;color:#0b5}
.pending{color:#999}.failed{color:#c00}
</style></head><body>
<div class="wrap">
  <div class="left"><div style="font-size:28px;font-weight:800;margin-bottom:10px;">Conversations</div><div id="list"></div></div>
  <div class="right">
    <div id="title" style="font-size:22px;font-weight:800;margin-bottom:10px;">Chat</div>
    <div id="msgs" class="msgbox"></div>
    <div class="row"><input id="text" placeholder="Type message..."/><button id="send">Send</button></div>
  </div>
</div>
<script>
let currentConversationId=null;let currentStoreId='unknown_store';
function esc(s){return (s||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');}
async function refreshList(){
  const r=await fetch('/conversations');const groups=await r.json();
  const list=document.getElementById('list');list.innerHTML='';
  groups.forEach(g=>{
    const store=document.createElement('div');store.className='store';store.textContent=g.storeId;list.appendChild(store);
    g.items.forEach(it=>{
      const div=document.createElement('div');
      div.className='conv'+(it.id===currentConversationId?' active':'');
      div.onclick=()=>openConversation(it.id,g.storeId);
      const badge=it.unread>0?'<span class="badge">'+it.unread+'</span>':'';
      div.innerHTML='<div><b>'+esc(it.id)+'</b>'+badge+'</div><div class="meta">'+esc(it.channel)+' · '+esc(it.lastText||'')+'</div>';
      list.appendChild(div);
    });
  });
}
async function openConversation(id,storeId){
  currentConversationId=id;currentStoreId=storeId||'unknown_store';
  document.getElementById('title').textContent='Chat '+id;
  await fetch('/conversation/'+encodeURIComponent(id)+'/read',{method:'POST'});
  const r=await fetch('/conversation/'+encodeURIComponent(id));const data=await r.json();const conv=data.conversation;
  const box=document.getElementById('msgs');box.innerHTML='';
  (conv.messages||[]).forEach(m=>{
    const div=document.createElement('div');
    const status=m.status?' ['+m.status+']':'';const time=m.createdAt?' '+m.createdAt:'';
    if(m.type==='IN'){
      div.className='in';
      div.innerHTML='<b>IN:</b> '+esc(m.text)+' <span class="meta">['+esc(m.channel)+']'+time+'</span>';
    }else{
      let cls='out'; if(m.status==='PENDING') cls+=' pending'; if(m.status==='FAILED') cls+=' failed';
      div.className=cls;
      div.innerHTML='<b>OUT:</b> '+esc(m.text)+' <span class="meta">['+esc(m.channel)+']'+status+time+'</span>'+(m.status==='FAILED'&&m.error?(' <span class="meta">ERR:'+esc(m.error)+'</span>'):'');
    }
    box.appendChild(div);
  });
  box.scrollTop=box.scrollHeight;
  await refreshList();
}
async function send(){
  const text=document.getElementById('text').value||'';
  if(!currentConversationId) return alert('Pick a conversation');
  if(!text.trim()) return;
  document.getElementById('text').value='';
  await fetch('/message/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({conversationId:currentConversationId,text,storeId:currentStoreId})});
  await openConversation(currentConversationId,currentStoreId);
}
document.getElementById('send').onclick=send;
document.getElementById('text').addEventListener('keydown',(e)=>{if(e.key==='Enter') send();});
refreshList();setInterval(refreshList,1500);
</script></body></html>`);
  }

  @Get('/')
  root() {
    return { ok: true };
  }
}
