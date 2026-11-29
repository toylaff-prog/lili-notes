/**
 * 里里手記：AI 寫貼文（Google Apps Script 網頁應用程式）
 * mode=post：照粉專以前貼文的口吻，依小編填的活動資料寫整篇 FB 貼文；照片可有可無，只當輔助參考。
 * 沒帶 mode：舊版網頁用的「寫幾句讓小編勾選」，保留相容。
 *
 * 只在「指令碼屬性」放金鑰，不要寫進程式碼：
 *   GEMINI_API_KEY  必填，Google AI Studio 取得的 API 金鑰
 *   ACCESS_CODE     必填，自訂通行碼（網頁要帶同一組才會回應）
 *   MODEL           選填，預設 gemini-3.5-flash（有免費額度）
 *   FALLBACK_MODEL  選填，預設 gemini-3.1-flash-lite（主要模型忙碌或不能用時改用，也有免費額度）
 *   DAILY_LIMIT     選填，每天最多幾次，預設 40
 *   STYLE_EXAMPLES  選填，粉專範文（多篇用一行 --- 隔開）；沒填就用下面的預設範文
 *
 * 部署：部署 → 新增部署作業 → 類型「網頁應用程式」→ 執行身分「我」→ 存取權「所有人」。
 * 改程式後：部署 → 管理部署作業 → 編輯 → 版本選「建立新版本」→ 部署（網址不變）。
 */

var DEFAULT_MODEL = 'gemini-3.5-flash';
var DEFAULT_FALLBACK = 'gemini-3.1-flash-lite';
var MAX_IMAGES = 6;

// 長流社區粉專以前的貼文，AI 只學口吻、結構和節奏，不抄人名和內容。
var DEFAULT_EXAMPLES = [
  '❤️ 愛心送暖到偏鄉，歡笑陪伴暖人心！ ❤️\n\n昨天長流社區迎來了特別又溫馨的訪客！三位本土藝人（周嘉麗，王中平，王燦）帶著滿滿的愛心來到偏鄉，與社區長輩們相見歡。\n\n活動中，藝人們親切地與長輩聊天、互動、還陪伴大家一起用餐，現場笑聲不斷、氣氛熱鬧又溫馨！看到長輩們開心的笑容，就是今天最美的風景。🥰\n\n感謝三位明星不辭辛勞走進偏鄉，用實際行動傳遞關懷與溫暖，也感謝所有參與活動的工作人員，讓長輩們度過一個充滿歡樂與幸福的時光。\n\n有愛就不偏遠，有陪伴就有幸福！ ❤️\n\n#長流社區\n#愛心送暖到偏鄉\n#關懷長者\n#用愛陪伴讓幸福延續',
  '🎉 長流社區排舞班閃亮演出🎉\n\n這陣子我們長流社區排舞班的班員們真的非常忙碌又充實！大家不僅熱情參與了國姓鄉年度盛事「搶成功」的創意踩街比賽，還參加了一連串選舉場，關懷據點成果展等精彩的演出，真的是辛苦大家了！👏\n\n為了這次的踩街與一連串表演，大家在平時可是下足了功夫練習。不管是走位還是舞蹈動作，大家都卯足全力準備，就是為了把平時練舞的成果最完美地呈現出來。你們在場上的活力，真的感染了現場的所有人！\n\n感謝排舞班每一位成員的汗水與付出，也謝謝所有到場為我們加油打氣的鄉親好朋友。有你們的支持，長流社區會越來越熱鬧、越來越好！💪\n\n讓我們繼續舞出健康、舞出快樂！長流社區，讚啦！👍\n\n#長流社區 #國姓搶成功 #排舞班 #踩街創意比賽 #社區活力 #舞出健康與快樂'
];

function doPost(e) {
  var props = PropertiesService.getScriptProperties();
  var req;
  try { req = JSON.parse(e && e.postData ? e.postData.contents : ''); }
  catch (err) { return out_({ error: '收到的資料格式不對' }); }

  var code = props.getProperty('ACCESS_CODE');
  if (!code || req.code !== code) return out_({ error: '通行碼不對，請重新設定' });
  var key = props.getProperty('GEMINI_API_KEY');
  if (!key) return out_({ error: '後端還沒放 API 金鑰' });

  var images = (req.images || []).filter(function (s) { return typeof s === 'string' && s.length > 100; }).slice(0, MAX_IMAGES);
  if (!String(req.name || '').trim() && !String(req.keys || '').trim()) return out_({ error: '請先寫活動名稱或做了哪些事' });

  // 每日上限，避免額度被用光
  var today = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd');
  var countKey = 'count_' + today;
  var used = Number(props.getProperty(countKey) || 0);
  var limit = Number(props.getProperty('DAILY_LIMIT') || 40);
  if (used >= limit) return out_({ error: '今天的次數用完了，明天再試' });
  if (used === 0) {   // 新的一天：清掉以前的計數
    Object.keys(props.getProperties()).forEach(function (k) { if (k.indexOf('count_') === 0 && k !== countKey) props.deleteProperty(k); });
  }
  props.setProperty(countKey, String(used + 1));

  var postMode = req.mode === 'post';
  var body = postMode ? buildPostRequest_(req, images, props.getProperty('STYLE_EXAMPLES')) : buildRequest_(req, images);
  var models = [props.getProperty('MODEL') || DEFAULT_MODEL, props.getProperty('FALLBACK_MODEL') || DEFAULT_FALLBACK];
  var lastCode = 0;
  for (var i = 0; i < models.length; i++) {
    var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + models[i] + ':generateContent', {
      method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key },
      payload: JSON.stringify(body), muteHttpExceptions: true
    });
    lastCode = res.getResponseCode();
    if (lastCode === 200) {
      var parsed = postMode ? parsePost_(res.getContentText(), images.length) : parseAnswer_(res.getContentText(), images.length);
      if (parsed) { parsed.model = models[i]; return out_(parsed); }
      lastCode = -1;
    }
    if (lastCode === 400 || lastCode === 403) break;   // 金鑰或請求有問題，換模型也沒用
  }
  return out_({ error: lastCode === 429 ? 'AI 現在太忙或今天額度用完，請晚點再試' : 'AI 暫時沒有回應（' + lastCode + '），請晚點再試' });
}

function buildRequest_(req, images) {
  var name = String(req.name || '').slice(0, 60);
  var keys = String(req.keys || '').slice(0, 300);
  var tone = String(req.tone || '活動回顧').slice(0, 10);
  var purpose = tone === '活動預告'
    ? '這是「活動預告」：句子要寫成邀請，介紹活動內容和可以期待什麼，不要寫成已經發生的事；照片若是以前的活動，只能當作「上次的樣子」參考。'
    : tone === '志工感謝'
      ? '這是「志工感謝」：以謝謝志工的付出為主，說明他們這次投入了什麼。'
      : '這是「活動回顧」：跟沒到場的鄉親分享這次活動做了什麼、亮點在哪裡。';
  var prompt = [
    '你是南投縣國姓鄉長流社區發展協會的 Facebook 小編，要寫幾句給鄉親看的活動貼文內文，讓小編挑選使用。',
    '活動名稱：「' + (name || '（沒寫）') + '」；這次做了哪些事：' + (keys || '（沒寫）') + '。',
    purpose,
    images.length ? '另附 ' + images.length + ' 張活動照片，只是輔助參考。' : '這次沒有附照片，請只依活動主題來寫。',
    '寫法：',
    '1. 以活動主題和「做了哪些事」為主軸：寫這個活動在做什麼、大家怎麼參與、哪裡有趣或溫馨、對社區的意義，讓沒到場的鄉親讀了也想參加。',
    '2. 照片只拿來補一點真實的小細節（例如動作、道具、場地、大家的笑容），一句最多帶一個，而且要跟主題有關；照片看不清楚就不用提。',
    '3. 不要描述照片本身：不要出現「照片中」「圖中」「畫面裡」，不要寫衣服顏色、誰站在哪裡、排成幾列這類流水帳。',
    '4. 不要編造事實：不寫名字、身分、確切人數、日期、地名、對話、名次或具體成效；小編沒提供、照片也看不出來的事，不要寫成發生過。可以寫一般的氣氛和心意，例如「一起動一動，心情也跟著輕鬆起來」。',
    '5. 語氣像社區裡熱心的鄰居在分享，口語、溫暖、自然，有台灣鄉下的親切感；句子長短要有變化，每句 12 到 40 個字；不要表情符號，不要主題標籤，整段驚嘆號最多兩個。',
    '6. sentences：寫 4 到 5 句，依序接起來就是一段通順的內文（第一句帶出活動，中間講內容和亮點，最後一句溫暖收尾），每句講不同的重點，不要重複。',
    images.length ? '7. captions：依照片順序，每張一句 10 到 20 個字的照片說明，給公所成果報告用，平實寫出照片裡和這次活動有關的內容。' : '7. captions：沒有照片，回傳空陣列。'
  ].join('\n');
  var parts = [{ text: prompt }];
  images.forEach(function (b64) { parts.push({ inlineData: { mimeType: 'image/jpeg', data: b64 } }); });
  return {
    contents: [{ role: 'user', parts: parts }],
    generationConfig: {
      temperature: 0.7,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: { sentences: { type: 'ARRAY', items: { type: 'STRING' } }, captions: { type: 'ARRAY', items: { type: 'STRING' } } },
        required: ['sentences', 'captions']
      }
    }
  };
}

function parseAnswer_(text, imageCount) {
  try {
    var data = JSON.parse(text);
    var cand = data.candidates && data.candidates[0];
    var parts = cand && cand.content && cand.content.parts ? cand.content.parts : [];
    var answer = parts.filter(function (p) { return p && typeof p.text === 'string' && !p.thought; }).map(function (p) { return p.text; }).join('');
    var json = JSON.parse(answer.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    var clean = function (s) { return String(s || '').replace(/[#＃]\S+/g, '').replace(/\s+/g, ' ').trim(); };
    var sentences = (json.sentences || []).map(clean).filter(Boolean).slice(0, 8);
    var captions = (json.captions || []).map(clean).slice(0, imageCount);
    if (!sentences.length) return null;
    return { sentences: sentences, captions: captions };
  } catch (err) { return null; }
}

// 整篇貼文：照粉專範文的口吻與結構寫，只用小編給的事實。
function buildPostRequest_(req, images, styleProp) {
  var cut = function (v, n) { return String(v || '').replace(/\s+$/g, '').slice(0, n); };
  var oneLine = function (s, sep) { return s.split(/\s*\n+\s*/).filter(Boolean).join(sep); };
  var name = cut(req.name, 60), keys = oneLine(cut(req.keys, 400), '、'), scene = oneLine(cut(req.scene, 500), '；');
  var tone = cut(req.tone || '活動回顧', 10), recipient = cut(req.recipient, 40), help = cut(req.help, 120);
  var examples = (styleProp ? String(styleProp).split(/\n-{3,}\n/) : DEFAULT_EXAMPLES).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 4);
  var purpose = tone === '活動預告'
    ? '活動預告：寫成邀請鄉親來參加，介紹活動內容和可以期待什麼，絕對不能寫得像已經辦完。資料有寫時間、地點、報名方式就清楚寫出來；沒寫就請鄉親留意協會後續公告，不要自己編。照片若有，只能當作「以前活動的樣子」參考。'
    : tone === '志工感謝'
      ? '志工感謝：以謝謝志工的付出為主，寫他們這次投入了什麼、對社區的意義。'
      : '活動回顧：跟鄉親分享這次活動做了什麼、亮點和現場氣氛，最後感謝大家。';
  var facts = [
    '活動名稱：' + (name || '（沒寫）'),
    '貼文用途：' + tone,
    '這次做了哪些事：' + (keys || '（沒寫）'),
    (tone === '活動預告' ? '想提醒鄉親的話：' : '小編補充的現場情形：') + (scene || '（沒寫）'),
    '特別要感謝：' + (recipient || help ? (recipient || '（沒寫稱呼）') + (help ? '，謝謝他／他們：' + help : '') : '（沒寫）'),
    images.length ? '附了 ' + images.length + ' 張活動照片，只是輔助參考。' : '沒有附照片。'
  ];
  var prompt = [
    '你是「南投縣國姓鄉長流社區發展協會」Facebook 粉絲專頁的小編。請依下面的資料，寫一篇要發在粉專上給鄉親看的貼文。',
    '',
    '【這次的資料】（事實只能從這裡來）',
    facts.join('\n'),
    '',
    '【用途】' + purpose,
    '',
    '【寫法：照我們粉專平常的風格】',
    '1. 第一行是標題：一句像口號、有畫面感的標題（例如「愛心送暖到偏鄉，歡笑陪伴暖人心！」），前後各放一個合適的表情符號。不要寫「活動手記」這種字。',
    '2. 標題後空一行，寫 2 到 3 段內文，段落之間空一行：第一段熱情地交代這次的活動；第二段寫過程、亮點和現場氣氛，可以有一兩句溫暖的感想；第三段感謝——有「特別要感謝」的就具體謝他做的事，也謝謝參與的鄉親、班員或工作人員。',
    '3. 內文後空一行，寫一句口號式的結尾（例如「有愛就不偏遠，有陪伴就有幸福！」「長流社區，讚啦！」），可以帶一個表情符號。',
    '4. 最後空一行，放 4 到 6 個主題標籤：第一個是 #長流社區，其他依這次活動取，可以有一兩個口號式的標籤（例如 #用愛陪伴讓幸福延續）。',
    '5. 表情符號全篇 3 到 6 個，放在標題和段落結尾，不要每句都放。',
    '6. 內文約 150 到 280 字（不含標籤）。台灣繁體中文、台灣用語，語氣熱情溫暖，像社區自己人在跟鄉親分享。',
    '7. 純文字：不要用 ** 粗體、不要用條列符號或編號、不要加引號框住整篇。',
    '',
    '【不能編造】',
    '- 人名、單位、人數、日期、時間、地點、比賽名稱與名次、具體成果，只能用【這次的資料】有寫的；沒寫就不要寫，也不要自己加「昨天」「上週」這類時間。',
    '- 可以寫一般的氣氛和心意（熱鬧、溫馨、笑聲不斷、辛苦了、最美的風景），但不要編具體的對話或成效。',
    '- 照片只用來補一點真實的小細節（例如大家一起用餐、穿上整齊的表演服），不要描述照片本身，不要寫「照片中」「畫面裡」。',
    '',
    '【粉專以前的貼文】只學口吻、結構和節奏；裡面的人名、活動內容都不是這次的事，不要抄進來。',
    examples.map(function (t, i) { return '＝＝範文' + (i + 1) + '＝＝\n' + t; }).join('\n\n'),
    '',
    images.length ? 'captions：依照片順序，每張一句 10 到 20 個字的照片說明，給公所成果報告用，平實寫出照片裡和這次活動有關的內容。' : 'captions：沒有照片，回傳空陣列。'
  ].join('\n');
  var parts = [{ text: prompt }];
  images.forEach(function (b64) { parts.push({ inlineData: { mimeType: 'image/jpeg', data: b64 } }); });
  return {
    contents: [{ role: 'user', parts: parts }],
    generationConfig: {
      temperature: 0.8,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: { post: { type: 'STRING' }, captions: { type: 'ARRAY', items: { type: 'STRING' } } },
        required: ['post', 'captions']
      }
    }
  };
}

function parsePost_(text, imageCount) {
  try {
    var data = JSON.parse(text);
    var cand = data.candidates && data.candidates[0];
    var parts = cand && cand.content && cand.content.parts ? cand.content.parts : [];
    var answer = parts.filter(function (p) { return p && typeof p.text === 'string' && !p.thought; }).map(function (p) { return p.text; }).join('');
    var json = JSON.parse(answer.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    var post = String(json.post || '')
      .replace(/\r/g, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')            // 拿掉 markdown 粗體
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, 2000);
    if (post.length < 40) return null;
    if (post.indexOf('#長流社區') < 0) post += '\n\n#長流社區';
    var captions = (json.captions || []).map(function (s) { return String(s || '').replace(/[#＃]\S+/g, '').replace(/\s+/g, ' ').trim(); }).slice(0, imageCount);
    return { post: post, captions: captions };
  } catch (err) { return null; }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** 在編輯器裡按「執行 → testSetup」可以確認屬性有沒有設定好（不會呼叫 AI）。 */
function testSetup() {
  var p = PropertiesService.getScriptProperties();
  Logger.log('GEMINI_API_KEY：' + (p.getProperty('GEMINI_API_KEY') ? '已設定' : '還沒設定'));
  Logger.log('ACCESS_CODE：' + (p.getProperty('ACCESS_CODE') ? '已設定' : '還沒設定'));
  Logger.log('MODEL：' + (p.getProperty('MODEL') || DEFAULT_MODEL));
}
