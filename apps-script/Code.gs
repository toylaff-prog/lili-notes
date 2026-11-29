/**
 * 里里手記：AI 看照片（Google Apps Script 網頁應用程式）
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
  if (!images.length) return out_({ error: '沒有收到照片' });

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
  var prompt = [
    '你是南投縣國姓鄉長流社區發展協會的小編助手。請看這 ' + images.length + ' 張活動照片，用台灣繁體中文寫「照片裡看得到的事」，給小編挑選放進 Facebook 活動貼文。',
    '規則：',
    '1. 只寫照片裡看得見的事：大家在做什麼、穿著、道具、場地布置、動作、表情。',
    '2. 不要猜名字、身分、職稱、年齡、確切人數、日期或地名；照片上有清楚的文字才可以寫。看不清楚就不要寫。',
    '3. 不要寫照片看不出來的感受、對話或成效（例如「大家收穫滿滿」「身體更健康了」）；可以寫看得到的表情，例如「臉上帶著笑容」。',
    '4. 語氣溫暖親切，像社區鄉親在說話；每句 15 到 35 個字，不要表情符號，不要主題標籤，不要驚嘆號連用。',
    '5. sentences：寫 4 到 6 句，可以直接放進貼文，每句講不同的畫面，不要重複。',
    '6. captions：依照片順序，每張照片一句 10 到 20 個字的照片說明，給公所成果報告用，語氣平實，不要形容詞堆疊。',
    '小編提供的事實（可以用來理解照片，但不要加上沒提供的細節）：活動名稱「' + name + '」；這次做了哪些事：' + (keys || '（沒寫）') + '；貼文用途：' + tone + '。'
  ].join('\n');
  var parts = [{ text: prompt }];
  images.forEach(function (b64) { parts.push({ inlineData: { mimeType: 'image/jpeg', data: b64 } }); });
  return {
    contents: [{ role: 'user', parts: parts }],
    generationConfig: {
      temperature: 0.4,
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
