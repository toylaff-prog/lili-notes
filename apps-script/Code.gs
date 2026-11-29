/**
 * 里里手記：AI 幫忙寫句子（Google Apps Script 網頁應用程式）
 * 依活動名稱和「做了哪些事」寫貼文句子；照片可有可無，只當輔助參考。
 *
 * 只在「指令碼屬性」放金鑰，不要寫進程式碼：
 *   GEMINI_API_KEY  必填，Google AI Studio 取得的 API 金鑰
 *   ACCESS_CODE     必填，自訂通行碼（網頁要帶同一組才會回應）
 *   MODEL           選填，預設 gemini-3.5-flash（有免費額度）
 *   FALLBACK_MODEL  選填，預設 gemini-3.1-flash-lite（主要模型忙碌或不能用時改用，也有免費額度）
 *   DAILY_LIMIT     選填，每天最多幾次，預設 40
 *
 * 部署：部署 → 新增部署作業 → 類型「網頁應用程式」→ 執行身分「我」→ 存取權「所有人」。
 */

var DEFAULT_MODEL = 'gemini-3.5-flash';
var DEFAULT_FALLBACK = 'gemini-3.1-flash-lite';
var MAX_IMAGES = 6;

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

  var body = buildRequest_(req, images);
  var models = [props.getProperty('MODEL') || DEFAULT_MODEL, props.getProperty('FALLBACK_MODEL') || DEFAULT_FALLBACK];
  var lastCode = 0;
  for (var i = 0; i < models.length; i++) {
    var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + models[i] + ':generateContent', {
      method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key },
      payload: JSON.stringify(body), muteHttpExceptions: true
    });
    lastCode = res.getResponseCode();
    if (lastCode === 200) {
      var parsed = parseAnswer_(res.getContentText(), images.length);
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
