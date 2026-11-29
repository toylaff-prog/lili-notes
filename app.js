const el=id=>document.getElementById(id);
const selected=new Map();
function render(){
 el('photos').replaceChildren();
 for(const [key,item] of selected){
  const box=document.createElement('div'),img=document.createElement('img'),remove=document.createElement('button');
  box.className='thumb';img.src=item.url;img.alt=item.file.name;remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','移除 '+item.file.name);
  remove.onclick=()=>{URL.revokeObjectURL(item.url);selected.delete(key);render()};box.append(img,remove);el('photos').append(box);
 }
 el('count').textContent=selected.size?'已選 '+selected.size+' 張，可繼續加入。':'可選多張，照片只在本機預覽。';
}
// 同一次選取裡的照片一定是不同張，全部加入；跨次選取時檔名、大小、修改時間都相同才視為重複。
el('files').onchange=e=>{const batch=new Set();for(const file of e.target.files){let key=JSON.stringify([file.name,file.size,file.lastModified]);if(batch.has(key))key+='#'+batch.size;else if(selected.has(key))continue;batch.add(key);selected.set(key,{file,url:URL.createObjectURL(file)})}e.target.value='';render()};
// 草稿框依內容長高，手機上不用在小框裡捲動。
function fit(t){t.style.height='auto';t.style.height=t.scrollHeight+'px'}

// 【修正一】LINE：沒選對象就不產生；沒填貢獻不替對方編功勞；預告改成活動資訊，不先謝「用心準備」、不說辛苦了。
function lineThanks(name,items,kind,recipient,help,upcoming){
 if(!kind)return '';
 const teacher=kind==='老師'||/老師$/.test(recipient);
 const you=teacher?'您':'大家';
 const greeting=(recipient||(teacher?'老師':'活動團隊的夥伴們'))+(teacher?'您好！':'好！');
 if(upcoming)return greeting+'\n\n'+(help?'謝謝'+you+help+'！\n':'')+'跟'+you+'分享「'+name+'」的活動資訊：'+items.join('、')+'。\n有任何問題都歡迎跟我們說，謝謝'+you+'！';
 const thanks=help?'謝謝'+you+'在「'+name+'」'+help+'！':'謝謝'+you+'這次在「'+name+'」的幫忙！';
 return greeting+'\n\n'+thanks+'\n'+(teacher?'您':'大家')+'辛苦了！🙏\n長流社區發展協會 敬上';
}

// 【修正二】FB：謝詞改成「謝謝某某＋做了什麼」，謝老師時仍謝參與者；關鍵字改成條列，不再串成「內容有下週三、活動中心」或全部歸給志工。
// 語調依活動名稱與關鍵字：舞蹈、表演、比賽類走熱鬧，其餘走溫馨；回顧與志工感謝加上關鍵字標籤（預告不加，避免時間地點變標籤）。
function compose(name,items,tone,photos,kind,recipient,help){
 const clean=s=>s.replace(/[^\p{L}\p{N}_]/gu,'');
 const list=items.map(x=>'・'+x).join('\n');
 const topic=name+items.join('');
 const lively=/舞|表演|演出|比賽|踩街|運動|健走|球|闖關|晚會|唱|歌|鼓/.test(topic);
 const mark=/舞/.test(topic)?'💃':lively?'🎉':'❤️';
 const keyTags=items.map(clean).filter(x=>x.length>=2&&x.length<=8).slice(0,4);
 const tags=extra=>[...new Set(['長流社區',clean(name),...extra].filter(Boolean))].map(x=>'#'+x).join(' ');
 if(tone==='活動預告')return mark+' 長流社區邀大家一起來｜'+name+' '+mark+'\n\n鄉親好朋友，「'+name+'」要來囉！\n'+list+'\n\n歡迎大家揪伴來參加！\n\n'+tags([]);
 const who=recipient||(help&&kind?(kind==='老師'?'老師':'活動團隊'):'');
 const special=who?'謝謝'+who+(help||'的用心付出')+'！':'';
 if(tone==='志工感謝')return '❤️ '+name+'，謝謝有你們 ❤️\n\n這次「'+name+'」：\n'+list+'\n\n謝謝一起投入的志工夥伴，大家辛苦了！'+(special?'\n'+special:'')+'\n\n'+tags([...keyTags,'志工夥伴']);
 const closing=lively?'大家一起動起來，長流社區越來越熱鬧！💪':'有大家作伴，社區就多一份溫暖。❤️';
 return mark+' 長流社區活動手記｜'+name+' '+mark+'\n\n這次「'+name+'」的幾個片段：\n'+list+'\n'+(photos?'\n一起來看看活動照片吧！📸\n':'')+'\n'+(special?special+'\n也':'')+'謝謝每一位一起參與的鄉親和幫忙的夥伴！'+closing+'\n\n'+tags(keyTags);
}

// 【修正三】手動修改過的草稿，重新產生前要再按一次確認；文字欄位與草稿暫存在本機，分頁被回收或重新整理後可找回。
const SAVE_KEY='lili-draft-v1',FIELDS=['name','keys','tone','kind','recipient','help','output','line'];
const dirty={output:false,line:false};
function save(){try{localStorage.setItem(SAVE_KEY,JSON.stringify({...Object.fromEntries(FIELDS.map(id=>[id,el(id).value])),dirty}))}catch{}}
function restore(){try{const d=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');if(!d)return;for(const id of FIELDS)if(typeof d[id]==='string')el(id).value=d[id];Object.assign(dirty,d.dirty||{});el('copy').disabled=!el('output').value.trim();el('copyLine').disabled=!el('line').value.trim();fit(el('output'));fit(el('line'))}catch{}}
for(const id of ['name','keys','recipient','help'])el(id).addEventListener('input',save);
for(const id of ['tone','kind'])el(id).addEventListener('change',save);

// 手機頁面裡跳不出確認框，改成「再按一次」：按鈕變色並寫明會蓋掉哪一份。
const GEN=el('form').querySelector('button.wide'),GEN_TEXT=GEN.textContent;let armed=false;
function disarm(){if(armed){armed=false;GEN.textContent=GEN_TEXT;GEN.classList.remove('warn')}}
el('form').onsubmit=e=>{e.preventDefault();const name=el('name').value.trim(),items=el('keys').value.split(/[、，,；;。\n\u3000]+/).map(x=>x.trim()).filter(Boolean);if(!name||!items.length){const field=el(!name?'name':'keys');field.setCustomValidity('請輸入活動內容');field.reportValidity();field.oninput=()=>field.setCustomValidity('');return}
 const edited=['output','line'].filter(id=>dirty[id]&&el(id).value.trim());
 if(edited.length&&!armed){armed=true;GEN.textContent='再按一次會蓋掉你改過的'+edited.map(id=>id==='output'?' FB 貼文':' LINE 謝詞').join('和');GEN.classList.add('warn');return}
 disarm();
 const tone=el('tone').value,recipient=el('recipient').value.trim(),help=el('help').value.trim();
 let kind=el('kind').value;
 if(!kind&&recipient){kind=/老師$/.test(recipient)?'老師':'活動單位';el('kind').value=kind}
 el('output').value=compose(name,items,tone,selected.size,kind,recipient,help);
 el('line').value=lineThanks(name,items,kind,recipient,help,tone==='活動預告');
 fit(el('output'));fit(el('line'));
 dirty.output=dirty.line=false;save();
 el('copy').disabled=false;el('status').textContent='草稿已產生';
 el('copyLine').disabled=!el('line').value;el('lineStatus').textContent=kind?'':'要產生 LINE 謝詞，請先選「傳給誰」或填稱呼。';
 el('result').scrollIntoView({block:'nearest'});};
function connectCopy(area,button,status){
 const draft=el(area),action=el(button),notice=el(status);
 draft.oninput=()=>{action.disabled=!draft.value.trim();notice.textContent='';dirty[area]=true;fit(draft);disarm();save()};
 action.onclick=async()=>{try{await navigator.clipboard.writeText(draft.value);notice.textContent='已複製'}catch{draft.focus();draft.select();notice.textContent='已選取全文，請點選複製'}};
}
connectCopy('output','copy','status');
connectCopy('line','copyLine','lineStatus');
restore();
