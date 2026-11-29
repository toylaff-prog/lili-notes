const el=id=>document.getElementById(id);
const selected=new Map();
function render(){
 el('photos').replaceChildren();
 for(const [key,item] of selected){
  const box=document.createElement('div'),img=document.createElement('img'),remove=document.createElement('button');
  box.className='thumb';img.src=item.url;img.alt=item.file.name;remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','移除 '+item.file.name);
  remove.onclick=()=>{URL.revokeObjectURL(item.url);selected.delete(key);render()};box.append(img,remove);el('photos').append(box);
 }
 el('count').textContent=selected.size?'已選 '+selected.size+' 張，還可以再加。':'可以選很多張。照片只留在這支手機，不會上傳。';
 renderCaptions();
 if(typeof aiRefresh==='function')aiRefresh();
}
// 中文數字（照片一、照片二…）
function zh(n){const d='〇一二三四五六七八九';if(n<=10)return n===10?'十':d[n];if(n<20)return '十'+d[n%10];return d[Math.floor(n/10)]+'十'+(n%10?d[n%10]:'')}
// ⑤ 成果頁的照片說明：每張照片一格，可不填。
function renderCaptions(){
 const box=el('captions');if(!box)return;box.replaceChildren();if(!selected.size)return;
 const head=document.createElement('label');head.textContent='照片說明（可不填，會印在照片下面）';head.style.fontWeight='700';box.append(head);
 let i=0;for(const item of selected.values()){
  i++;const row=document.createElement('div'),img=document.createElement('img'),inp=document.createElement('input');
  row.className='cap';img.src=item.url;img.alt='';inp.type='text';inp.value=item.caption||'';inp.placeholder='照片'+zh(i)+'，例如：老師示範走位';inp.setAttribute('aria-label','照片'+zh(i)+'的說明');
  inp.oninput=()=>{item.caption=inp.value};row.append(img,inp);box.append(row);
 }
}
// 同一次選取裡的照片一定是不同張，全部加入；跨次選取時檔名、大小、修改時間都相同才視為重複。
el('files').onchange=e=>{const batch=new Set();for(const file of e.target.files){let key=JSON.stringify([file.name,file.size,file.lastModified]);if(batch.has(key))key+='#'+batch.size;else if(selected.has(key))continue;batch.add(key);selected.set(key,{file,url:URL.createObjectURL(file)})}e.target.value='';render()};
// 草稿框依內容長高，手機上不用在小框裡捲動。
function fit(t){t.style.height='auto';t.style.height=t.scrollHeight+'px'}

// 現場一句話：只用小編自己寫的句子，每句補上句號；一句一行，貼到 FB 才不會擠成一大段。
function sceneText(raw){return raw.split(/\n+/).map(s=>s.trim()).filter(Boolean).map(s=>/[。！？!?～~…]$/.test(s)?s:s+'。').join('\n')}

// FB 會把貼上的空行吃掉，段落全黏在一起；在空行放一個看不見的盲文空白字元（U+2800），FB 就會保留空行。
function fbText(t){return t.split('\n').map(s=>s.trim()?s:'⠀').join('\n')}

// LINE：沒選對象就不產生；沒填貢獻不替對方編功勞；預告改成活動資訊，不先謝「用心準備」、不說辛苦了。
function lineThanks(name,items,kind,recipient,help,upcoming){
 if(!kind)return '';
 const teacher=kind==='老師'||/老師$/.test(recipient);
 const you=teacher?'您':'大家';
 const greeting=(recipient||(teacher?'老師':'活動團隊的夥伴們'))+(teacher?'您好！':'好！');
 if(upcoming)return greeting+'\n\n'+(help?'謝謝'+you+help+'！\n':'')+'跟'+you+'分享「'+name+'」的活動資訊：'+items.join('、')+'。\n有任何問題都歡迎跟我們說，謝謝'+you+'！';
 const thanks=help?'謝謝'+you+'在「'+name+'」'+help+'！':'謝謝'+you+'這次在「'+name+'」的幫忙！';
 return greeting+'\n\n'+thanks+'\n'+(teacher?'您':'大家')+'辛苦了！🙏\n長流社區發展協會 敬上';
}

// FB：謝詞是「謝謝某某＋做了什麼」，謝老師時仍謝參與者；關鍵字條列；現場一句話原文放進內文。
// 語調依活動名稱與關鍵字：舞蹈、表演、比賽類走熱鬧，其餘走溫馨；回顧與志工感謝加關鍵字標籤（預告不加）。
// 符號依活動主題挑：標題、每句現場畫面、條列各配一個，讓貼文活潑；符號只是裝飾，不多寫任何沒發生的事。
const THEMES=[
 [/舞/,'💃',['🎶','✨','😊','👏']],
 [/唱|歌|音樂|鼓|樂器|卡拉/,'🎤',['🎵','✨','😊','👏']],
 [/餐|吃|煮|料理|灶|食|點心|湯|粽|麵|包子|飯|烤/,'🍲',['🥢','😋','✨','❤️']],
 [/運動|健走|球|操|伸展|體適能|太極|瑜珈|騎/,'💪',['🏃','✨','😊','👍']],
 [/手作|畫|彩繪|編織|DIY|美勞|剪紙|黏土|花藝|插花/i,'🎨',['✂️','✨','😊','👍']],
 [/表演|演出|比賽|踩街|闖關|晚會|慶/,'🎉',['👏','✨','😊','🎊']],
 [/課|講座|學|讀|識字|健康|防詐|宣導/,'📚',['✏️','💡','😊','👍']]
];
function theme(topic){for(const [re,mark,icons] of THEMES)if(re.test(topic))return {mark,icons};return {mark:'🌿',icons:['✨','😊','🌸','❤️']}}
function compose(name,items,tone,photos,kind,recipient,help,scene){
 const clean=s=>s.replace(/[^\p{L}\p{N}_]/gu,'');
 const pre=tone==='活動預告';
 const list=items.map(x=>(pre?'🔸 ':'✅ ')+x).join('\n');
 const topic=name+items.join('');
 const {mark,icons}=theme(topic);
 const lines=sceneText(scene||'').split('\n').filter(Boolean);
 const said=lines.map((s,i)=>(pre?'📌':icons[i%icons.length])+' '+s).join('\n');
 const lively=/舞|表演|演出|比賽|踩街|運動|健走|球|闖關|晚會|唱|歌|鼓/.test(topic);
 const keyTags=items.map(clean).filter(x=>x.length>=2&&x.length<=8).slice(0,4);
 const tags=extra=>[...new Set(['長流社區',clean(name),...extra].filter(Boolean))].map(x=>'#'+x).join(' ');
 if(pre)return '📣 長流社區邀大家一起來｜'+name+' '+mark+'\n\n鄉親好朋友，「'+name+'」要來囉！🎉\n'+list+'\n'+(said?'\n'+said+'\n':'')+'\n🙋 歡迎大家揪伴來參加！\n\n'+tags([]);
 const who=recipient||(help&&kind?(kind==='老師'?'老師':'活動團隊'):'');
 const special=who?'謝謝'+who+(help||'的用心付出')+'！':'';
 if(tone==='志工感謝')return '❤️ '+name+'，謝謝有你們 ❤️\n\n📝 這次「'+name+'」：\n'+list+(said?'\n\n'+said:'')+'\n\n🙏 謝謝一起投入的志工夥伴，大家辛苦了！'+(special?'\n🌟 '+special:'')+'\n\n'+tags([...keyTags,'志工夥伴']);
 const closing=lively?'大家一起動起來，長流社區越來越熱鬧！💪':'有大家作伴，社區就多一份溫暖 ❤️';
 return mark+' 長流社區活動手記｜'+name+' '+mark+'\n\n'+(said?said+'\n\n📝 這次的活動內容：\n'+list:'📝 這次「'+name+'」的幾個片段：\n'+list)+'\n'+(photos?'\n📸 一起來看看活動照片吧！\n':'')+'\n'+(special?'🙏 '+special+'\n🤝 也':'🤝 ')+'謝謝每一位一起參與的鄉親和幫忙的夥伴！\n'+closing+'\n\n'+tags(keyTags);
}

// 「現場看到的事」在預告時改問「想提醒鄉親的話」。
function sceneLabel(){const pre=el('tone').value==='活動預告';el('sceneLabel').textContent=pre?'想提醒鄉親的話（可不填）':'現場看到的事（可不填）';el('scene').placeholder=pre?'例如：請自備環保餐具':'例如：長輩邊吃邊聊，笑聲沒停過'}
el('tone').addEventListener('change',sceneLabel);

// 暫存目前表單與草稿；手動修改過的草稿，重新產生前要再按一次。
const SAVE_KEY='lili-draft-v1',FIELDS=['name','keys','scene','tone','kind','recipient','help','output','line','org','date','place','partner','men','women','effect'];
const dirty={output:false,line:false};let current=null;
function save(){try{localStorage.setItem(SAVE_KEY,JSON.stringify({...Object.fromEntries(FIELDS.map(id=>[id,el(id).value])),dirty,current}))}catch{}}
for(const id of ['name','keys','scene','recipient','help','org','date','place','partner','men','women','effect'])el(id).addEventListener('input',save);
for(const id of ['tone','kind'])el(id).addEventListener('change',save);

// 最近 10 場草稿，存在這支手機。
const HIST_KEY='lili-history-v1';
function loadHist(){try{const h=JSON.parse(localStorage.getItem(HIST_KEY)||'[]');return Array.isArray(h)?h:[]}catch{return[]}}
function saveHist(h){try{localStorage.setItem(HIST_KEY,JSON.stringify(h.slice(0,10)))}catch{}}
function stamp(t){const d=new Date(t);return (d.getMonth()+1)+'/'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
// 刪除要按兩次：第一次按鈕變紅色「再按一次刪除」，4 秒內再按才真的刪，避免長輩誤觸。
function twoTap(btn,label,confirmLabel,action){
 btn.textContent=label;
 btn.onclick=()=>{
  if(btn.dataset.armed){clearTimeout(+btn.dataset.timer);action();return}
  document.querySelectorAll('[data-armed]').forEach(b=>b.dispatchEvent(new Event('disarm')));
  btn.dataset.armed='1';btn.textContent=confirmLabel;btn.classList.add('warn');
  btn.dataset.timer=setTimeout(()=>btn.dispatchEvent(new Event('disarm')),4000);
 };
 btn.addEventListener('disarm',()=>{clearTimeout(+btn.dataset.timer);delete btn.dataset.armed;btn.textContent=label;btn.classList.remove('warn')});
}
function renderHist(){
 const h=loadHist(),list=el('history');list.replaceChildren();
 el('clearHist').hidden=!h.length;
 if(!h.length){const li=document.createElement('li');li.className='hint';li.textContent='還沒有草稿。按 ④ 之後會自動存在這裡。';list.append(li);return}
 for(const it of h){
  const li=document.createElement('li'),b=document.createElement('button'),t=document.createElement('span'),s=document.createElement('small'),del=document.createElement('button');
  b.type='button';if(it.id===current)b.className='now';
  t.textContent=it.name||'（未命名）';s.textContent=stamp(it.id)+'・'+(it.tone||'')+(it.id===current?'・目前':'');
  b.append(t,s);b.onclick=()=>useHist(it.id);
  del.type='button';del.className='del';del.setAttribute('aria-label','刪除「'+(it.name||'未命名')+'」草稿');
  twoTap(del,'🗑 刪除','再按一次刪除',()=>deleteHist(it.id));
  li.append(b,del);list.append(li);
 }
}
// 刪掉一筆草稿；刪的是上面正在看的那篇，就一起清掉上面的 FB 貼文和 LINE 謝詞（活動名稱等欄位留著，方便重寫）。
function clearCurrent(){
 current=null;el('output').value='';el('line').value='';dirty.output=dirty.line=false;disarm();
 refreshButtons();fit(el('output'));fit(el('line'));save();
}
function deleteHist(id){
 const it=loadHist().find(x=>x.id===id),name=it&&it.name||'草稿';
 saveHist(loadHist().filter(x=>x.id!==id));
 if(id===current)clearCurrent();
 renderHist();el('histStatus').textContent='已刪除「'+name+'」。';
}
// 刪除全部草稿；結果區的「刪除這篇」刪掉上面正在看的那篇（有存過的話，也從最近的草稿拿掉）。
twoTap(el('clearHist'),'🗑 刪除全部草稿','再按一次，全部刪除',()=>{const had=current;saveHist([]);if(had)clearCurrent();renderHist();el('histStatus').textContent='最近的草稿都刪除了。'});
twoTap(el('delCurrent'),'🗑 刪除這篇','再按一次刪除這篇',()=>{
 const name=el('name').value.trim()||'這篇';
 if(current)saveHist(loadHist().filter(x=>x.id!==current));
 clearCurrent();renderHist();
 el('status').textContent='已刪除「'+name+'」。上面的活動資料還在，可以重新產生。';el('lineStatus').textContent='';
});
// 沒改過就重按產生：取代同一場的那筆；改過才另存一筆，舊的修改版不會不見。
function pushHist(replace){let h=loadHist();const name=el('name').value.trim();if(replace)h=h.filter(x=>!(x.id===current&&x.name===name));current=Date.now();h.unshift({id:current,name,tone:el('tone').value,fb:el('output').value,line:el('line').value});saveHist(h);renderHist()}
function updateHist(){if(!current)return;const h=loadHist(),it=h.find(x=>x.id===current);if(it){it.fb=el('output').value;it.line=el('line').value;saveHist(h)}}
function useHist(id){
 const it=loadHist().find(x=>x.id===id);if(!it)return;
 current=id;el('name').value=it.name||'';if(it.tone)el('tone').value=it.tone;sceneLabel();
 el('output').value=it.fb||'';el('line').value=it.line||'';
 dirty.output=!!el('output').value.trim();dirty.line=!!el('line').value.trim();disarm();
 refreshButtons();fit(el('output'));fit(el('line'));save();renderHist();
 el('status').textContent='已放回「'+(it.name||'草稿')+'」（'+stamp(id)+'）';el('lineStatus').textContent='';
 el('result').scrollIntoView({block:'start'});
}

// 按鈕狀態：草稿有字才能複製、分享、傳 LINE。
function setLineLink(){const t=el('line').value,a=el('sendLine');if(t.trim()){a.href='https://line.me/R/msg/text/?'+encodeURIComponent(t);a.setAttribute('aria-disabled','false')}else{a.href='#';a.setAttribute('aria-disabled','true')}}
function refreshButtons(){const fb=!!el('output').value.trim(),ln=!!el('line').value.trim();el('copy').disabled=!fb;el('shareFb').disabled=!fb;el('copyLine').disabled=!ln;el('delCurrent').hidden=!(fb||ln);setLineLink()}

const GEN=el('form').querySelector('button.wide'),GEN_TEXT=GEN.textContent;let armed=false;
function disarm(){if(armed){armed=false;GEN.textContent=GEN_TEXT;GEN.classList.remove('warn')}}

el('form').onsubmit=e=>{e.preventDefault();const name=el('name').value.trim(),items=el('keys').value.split(/[、，,；;。\n　]+/).map(x=>x.trim()).filter(Boolean);if(!name||!items.length){const field=el(!name?'name':'keys');field.setCustomValidity(!name?'請寫活動名稱':'請寫這次做了哪些事');field.reportValidity();field.oninput=()=>{field.setCustomValidity('');save()};return}
 const edited=['output','line'].filter(id=>dirty[id]&&el(id).value.trim());
 if(edited.length&&!armed){armed=true;GEN.textContent='再按一次會蓋掉你改過的'+edited.map(id=>id==='output'?' FB 貼文':' LINE 謝詞').join('和');GEN.classList.add('warn');return}
 disarm();
 const tone=el('tone').value,recipient=el('recipient').value.trim(),help=el('help').value.trim(),scene=el('scene').value;
 let kind=el('kind').value;
 if(!kind&&recipient){kind=/老師$/.test(recipient)?'老師':'活動單位';el('kind').value=kind}
 el('output').value=compose(name,items,tone,selected.size,kind,recipient,help,scene);
 el('line').value=lineThanks(name,items,kind,recipient,help,tone==='活動預告');
 fit(el('output'));fit(el('line'));
 dirty.output=dirty.line=false;pushHist(!edited.length);save();refreshButtons();
 el('status').textContent='草稿好了，可以直接改字。';
 el('lineStatus').textContent=kind?'':'要產生 LINE 謝詞，請在 ③ 選「傳給誰」或填稱呼。';
 el('result').scrollIntoView({block:'nearest'});};

async function copyText(text){try{await navigator.clipboard.writeText(text);return true}catch{return false}}
function connectCopy(area,button,status,prep=t=>t){
 const draft=el(area),action=el(button),notice=el(status);
 draft.oninput=()=>{refreshButtons();notice.textContent='';dirty[area]=true;fit(draft);disarm();updateHist();save()};
 action.onclick=async()=>{if(await copyText(prep(draft.value)))notice.textContent='已複製，可以去貼上了。';else{draft.value=prep(draft.value);draft.focus();draft.select();notice.textContent='已把全文選起來，請長按文字選「複製」。'}};
}
connectCopy('output','copy','status',fbText);
connectCopy('line','copyLine','lineStatus');

// 分享到 FB：FB 不讓別的 App 預先填文字，所以先複製文字，再把照片送進 FB，發文時長按貼上。
el('shareFb').onclick=async()=>{
 const text=fbText(el('output').value),copied=await copyText(text),files=[...selected.values()].map(x=>x.file),notice=el('status');
 const data=files.length?{files,text}:{text};
 let ok=false;try{ok=!!(navigator.canShare&&navigator.canShare(data))}catch{}
 if(!ok){notice.textContent=(copied?'文字已複製。':'請先按「複製文字」。')+'這支手機不能直接分享，請打開 FB 發文，長按貼上文字，再加照片。';return}
 try{await navigator.share(data);notice.textContent=copied?'文字已複製：在 FB 發文框長按，選「貼上」。':'請回來按「複製文字」，再到 FB 長按貼上。'}
 catch(e){notice.textContent=e&&e.name==='AbortError'?'已取消分享。':(copied?'文字已複製。':'')+'分享沒有成功，請打開 FB 發文，長按貼上文字，再加照片。'}
};
el('sendLine').addEventListener('click',e=>{if(el('sendLine').getAttribute('aria-disabled')==='true'){e.preventDefault();return}el('lineStatus').textContent='正在打開 LINE：選好聯絡人後按傳送。'});

// ⑤ 核銷成果頁：只用小編填的資料；沒填的印成空白線讓人手寫，不自己補人數或成效。
const LINE_BLANK='＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿';
function rocDate(v){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v||'');return m?(m[1]-1911)+' 年 '+Number(m[2])+' 月 '+Number(m[3])+' 日':'＿＿＿ 年 ＿＿ 月 ＿＿ 日'}
function count(v){return /^\d+$/.test(String(v).trim())?Number(v):null}
function makeReport(){
 const name=el('name').value.trim(),notice=el('reportStatus');
 if(!name){notice.textContent='請先在 ② 寫活動名稱。';el('name').focus();return}
 const items=el('keys').value.split(/[、，,；;。\n\u3000]+/).map(x=>x.trim()).filter(Boolean),said=sceneText(el('scene').value);
 const men=count(el('men').value),women=count(el('women').value),org=el('org').value.trim()||LINE_BLANK;
 const people='男 '+(men??'＿＿')+' 人、女 '+(women??'＿＿')+' 人，合計 '+(men!==null&&women!==null?men+women:'＿＿')+' 人';
 const rows=[['活動名稱',name],['辦理日期',rocDate(el('date').value)],['辦理地點',el('place').value.trim()||LINE_BLANK],['主辦單位',org],['協辦單位',el('partner').value.trim()||LINE_BLANK],
  ['參加人數\n（受益人次）',people],['活動內容',(items.map(x=>'・'+x).join('\n')||LINE_BLANK)+(said?'\n'+said:'')],['執行成效',el('effect').value.trim()||[LINE_BLANK,LINE_BLANK,LINE_BLANK].join('\n')]];
 const rep=el('report');rep.replaceChildren();
 const h1=document.createElement('h1');h1.append(org,document.createElement('br'),name+' 成果報告');rep.append(h1);
 const table=document.createElement('table');for(const [k,v] of rows){const tr=document.createElement('tr'),th=document.createElement('th'),td=document.createElement('td');th.textContent=k;th.style.whiteSpace='pre-line';td.textContent=v;tr.append(th,td);table.append(tr)}rep.append(table);
 const h2=document.createElement('h2');h2.textContent='成果照片';rep.append(h2);
 if(selected.size){const grid=document.createElement('div');grid.className='pics';let i=0;for(const item of selected.values()){i++;const f=document.createElement('figure'),img=document.createElement('img'),c=document.createElement('figcaption');img.src=item.url;img.alt=item.caption||'';c.textContent='照片'+zh(i)+'：'+((item.caption||'').trim()||name+'活動照片');f.append(img,c);grid.append(f)}rep.append(grid)}
 else{const p=document.createElement('p');p.className='blank';p.textContent='（還沒選照片：請到 ① 選照片，再按一次「產生成果頁」。）';rep.append(p)}
 const sign=document.createElement('div');sign.className='sign';for(const k of ['承辦人：','理事長：']){const sp=document.createElement('span');sp.textContent=k+'＿＿＿＿＿＿＿＿';sign.append(sp)}rep.append(sign);
 el('reportWrap').hidden=false;
 notice.textContent=selected.size?'成果頁好了，在這頁最下面。按「列印或存成 PDF」。':'成果頁好了，但還沒有照片：請到 ① 選照片後再按一次。';
 el('reportWrap').scrollIntoView({block:'start'});
}
el('makeReport').onclick=makeReport;
el('printReport').onclick=()=>{try{window.print()}catch{}};

// AI 寫句子：依活動名稱和「做了哪些事」寫；有選照片就縮小後一起送去當參考。送到自己的 Google Apps Script，由它呼叫 Gemini；寫出來的句子要小編勾選才放進去。
const AI_KEY='lili-ai-v1';
const AI_URL_OK=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;   // 只接受 Apps Script 網址，避免照片被送到別的地方
function aiConf(){try{const c=JSON.parse(localStorage.getItem(AI_KEY)||'null');return c&&AI_URL_OK.test(c.url)&&c.code?c:null}catch{return null}}
function aiStore(c){try{c?localStorage.setItem(AI_KEY,JSON.stringify(c)):localStorage.removeItem(AI_KEY)}catch{}}
function b64url(str){return btoa(unescape(encodeURIComponent(str))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function unb64url(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return decodeURIComponent(escape(atob(s)))}
function aiLink(c){return location.origin+location.pathname+'#ai='+b64url(JSON.stringify({url:c.url,code:c.code}))}
function aiRefresh(){
 const c=aiConf(),btn=el('aiDescribe'),hint=el('aiHint');
 const topic=el('name').value.trim()||el('keys').value.trim();
 btn.disabled=!c||!topic;
 hint.textContent=!c?'這個功能要先設定一次：請家人打開最下面的「AI 看照片設定」，或傳設定連結給你。'
  :!topic?'先寫好活動名稱和做了哪些事，再按這裡。'
  :selected.size?'AI 會依活動主題寫幾句，選的照片（最多 6 張）會傳給 Google 的 AI（Gemini）當參考。寫出來的句子要你勾選才會用。'
  :'AI 會依活動主題寫幾句；有選照片的話，會拿照片當參考。寫出來的句子要你勾選才會用。';
}
async function shrink(file){
 let src,w,h;
 try{src=await createImageBitmap(file);w=src.width;h=src.height}
 catch{src=new Image();src.src=URL.createObjectURL(file);await src.decode();w=src.naturalWidth;h=src.naturalHeight}
 const k=Math.min(1,1024/Math.max(w,h)),cv=document.createElement('canvas');cv.width=Math.round(w*k);cv.height=Math.round(h*k);
 cv.getContext('2d').drawImage(src,0,0,cv.width,cv.height);return cv.toDataURL('image/jpeg',0.8).split(',')[1];
}
let aiItems=[],aiCaptions=[];
['name','keys'].forEach(id=>el(id).addEventListener('input',aiRefresh));
el('aiDescribe').onclick=async()=>{
 const c=aiConf();if(!c||!(el('name').value.trim()||el('keys').value.trim())){aiRefresh();return}
 const box=el('aiBox'),status=el('aiStatus'),btn=el('aiDescribe');
 box.hidden=false;el('aiList').replaceChildren();el('aiUse').hidden=el('aiCaps').hidden=true;
 status.textContent='AI 正在寫，大約 30 秒到 1 分鐘，請稍等…';btn.disabled=true;
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),90000);
 try{
  aiItems=[...selected.values()].slice(0,6);
  const images=await Promise.all(aiItems.map(x=>shrink(x.file)));
  const res=await fetch(c.url,{method:'POST',body:JSON.stringify({code:c.code,name:el('name').value.trim(),keys:el('keys').value.trim(),tone:el('tone').value,images}),signal:ctrl.signal});
  const d=await res.json();
  if(d.error||!Array.isArray(d.sentences)||!d.sentences.length){status.textContent=d.error||'AI 沒有寫出句子，請再按一次試試看。';return}
  aiCaptions=Array.isArray(d.captions)?d.captions:[];
  const list=el('aiList');
  d.sentences.forEach((t,i)=>{const li=document.createElement('li'),lb=document.createElement('label'),cb=document.createElement('input'),sp=document.createElement('span');cb.type='checkbox';cb.value=String(t);cb.id='aiS'+i;sp.textContent=String(t);lb.append(cb,sp);li.append(lb);list.append(li)});
  el('aiUse').hidden=false;el('aiCaps').hidden=!aiCaptions.some(x=>String(x||'').trim());
  status.textContent='AI 寫了 '+d.sentences.length+' 句。請勾選想用、而且符合實際情形的，再按「用勾選的句子」。';
 }catch(e){status.textContent=navigator.onLine===false?'現在沒有網路，AI 寫句子需要網路。':e&&e.name==='AbortError'?'等太久了，請晚點再試，或少選幾張照片。':'連不上 AI，請晚點再試。'}
 finally{clearTimeout(timer);aiRefresh()}
};
el('aiUse').onclick=()=>{
 const picked=[...el('aiList').querySelectorAll('input:checked')].map(x=>x.value);
 if(!picked.length){el('aiStatus').textContent='請先勾選要用的句子。';return}
 const sc=el('scene');sc.value=(sc.value.trim()?sc.value.trim()+'\n':'')+picked.join('\n');save();
 el('aiStatus').textContent='已放進「現場看到的事」，可以再改字。按 ④ 就會寫進貼文。';
};
el('aiCaps').onclick=()=>{
 let n=0;aiItems.forEach((item,i)=>{const t=String(aiCaptions[i]||'').trim();if(t&&[...selected.values()].includes(item)&&!(item.caption||'').trim()){item.caption=t;n++}});
 renderCaptions();el('aiStatus').textContent=n?'已填好 '+n+' 張照片說明（只填空白的），可以到 ⑤ 再改。':'照片說明原本都有寫了，沒有更動。';
};
// 設定：家人填一次；或打開「設定連結」自動設定。
function aiShowLink(){const c=aiConf();el('aiLinkBox').hidden=!c;if(c){el('aiLink').value=aiLink(c);el('aiUrl').value=c.url;el('aiCode').value=c.code}}
el('aiSave').onclick=()=>{const url=el('aiUrl').value.trim(),code=el('aiCode').value.trim(),st=el('aiSetupStatus');
 if(!AI_URL_OK.test(url)){st.textContent='網址要是 https://script.google.com/macros/s/…/exec 這種格式。';return}
 if(!code){st.textContent='請填通行碼。';return}
 aiStore({url,code});aiShowLink();aiRefresh();st.textContent='設定好了。下面的設定連結可以傳給小編。'};
el('aiClear').onclick=()=>{aiStore(null);el('aiUrl').value='';el('aiCode').value='';aiShowLink();aiRefresh();el('aiSetupStatus').textContent='已清除這支手機的 AI 設定。'};
el('aiCopyLink').onclick=async()=>{el('aiSetupStatus').textContent=await copyText(el('aiLink').value)?'設定連結已複製，可以貼到 LINE 給小編。':'請長按上面的連結文字複製。'};
(function setupFromHash(){
 const m=/^#ai=([A-Za-z0-9_-]+)$/.exec(location.hash);if(!m)return;
 try{const c=JSON.parse(unb64url(m[1]));if(c&&AI_URL_OK.test(c.url)&&c.code){aiStore({url:c.url,code:String(c.code)});el('aiHint').dataset.justSet='1'}}catch{}
 history.replaceState(null,'',location.pathname+location.search);
})();

// 重新打開時還原上次的表單、草稿和歷史。
function restore(){try{const d=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');if(d){for(const id of FIELDS)if(typeof d[id]==='string')el(id).value=d[id];Object.assign(dirty,d.dirty||{});if(typeof d.current==='number')current=d.current}}catch{}
 sceneLabel();refreshButtons();fit(el('output'));fit(el('line'));renderHist()}
restore();
aiShowLink();aiRefresh();
if(el('aiHint').dataset.justSet){el('aiHint').textContent='AI 寫句子已經設定好了。寫好活動名稱後按上面的按鈕就能用。'}

// 離線可用：放在網站上時註冊 service worker；在不支援的地方（例如 Claude 頁面）會安靜略過。
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost')){navigator.serviceWorker.register('sw.js').catch(()=>{})}
