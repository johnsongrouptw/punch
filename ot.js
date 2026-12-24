/* 香港商莊臣打卡 — 加班（早出指定、晚上／專案加班募集） */
(function () {
  'use strict';
  var J = window.JG, $ = J.$;
  var otMeta = null, people = [], cur = null;
  function esc(s) { return J.escapeHtml(s == null ? '' : String(s)); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function md(ds) { var p = ds.split('-'); var w = '日一二三四五六'.charAt(new Date(+p[0], +p[1] - 1, +p[2]).getDay()); return (+p[1]) + '/' + (+p[2]) + '（' + w + '）'; }
  function busy(on, text) {
    var el = document.getElementById('jg-busy');
    if (!el) { el = document.createElement('div'); el.id = 'jg-busy'; el.innerHTML = '<div class="bx"><div class="sp"></div><div class="tx"></div></div>'; document.body.appendChild(el); }
    el.querySelector('.tx').textContent = text || '處理中，請稍候…';
    el.classList.toggle('on', !!on);
  }
  function call(action, data, text) {
    busy(true, text);
    return J.api(action, data).then(function (r) { busy(false); return r; }, function (e) { busy(false); throw e; });
  }
  function modal(o) {
    return new Promise(function (resolve) {
      $('gm-title').textContent = o.title || '';
      $('gm-body').innerHTML = o.html || '';
      var inp = $('gm-input');
      inp.classList.toggle('hidden', !o.input); inp.value = ''; inp.placeholder = o.placeholder || '';
      $('gm-cancel').classList.toggle('hidden', !!o.alertOnly);
      $('gm-btns').style.gridTemplateColumns = o.alertOnly ? '1fr' : '';
      $('gm-ok').textContent = o.okText || '確定';
      $('gm-mask').classList.remove('hidden');
      $('gm-ok').onclick = function () {
        if (o.input && o.required && !inp.value.trim()) { J.toast('請填寫內容'); return; }
        if (o.check) { var msg = o.check(); if (msg) { J.toast(msg); return; } }
        var v = o.collect ? o.collect() : (o.input ? inp.value.trim() : true);
        $('gm-mask').classList.add('hidden'); resolve(v);
      };
      $('gm-cancel').onclick = function () { $('gm-mask').classList.add('hidden'); resolve(null); };
    });
  }
  var ST_COLOR = { '已指定': 'st-已核准', '待審核': 'st-審核中', '報名中': 'st-審核中', '已截止': 'st-已核准', '已取消': 'st-已取消', '逾期未審': 'st-已駁回' };
  var MY_COLOR = { '錄取': 'st-已核准', '補上': 'st-已核准', '已指定': 'st-已核准', '報名中': 'st-審核中', '未錄取': 'st-已取消', '自行取消': 'st-已取消', '移除': 'st-已取消' };

  /* ---------- 加班主畫面 ---------- */
  function open(meta) {
    if (meta) otMeta = meta;
    J.show('ot');
    $('ot-new').classList.toggle('hidden', !(otMeta && otMeta.canOpen));
    $('ot-tip').textContent = (otMeta && otMeta.tip) || '';
    $('ot-tip').classList.toggle('hidden', !(otMeta && otMeta.canOpen));
    loadList();
  }
  function loadList() {
    $('ot-list').textContent = '載入中…';
    J.api('otList').then(function (r) { renderList(r.list, r.me); }).catch(function (e) { $('ot-list').textContent = e.message; });
  }
  function card(j) {
    var h = '<div class="lv"><div class="h"><span>' + esc(j.kind) + (j.urgent ? ' <span style="color:#c62828;font-size:13px">急件</span>' : '') + '</span>' +
      '<span class="st ' + (ST_COLOR[j.status] || '') + '">' + esc(j.status) + '</span></div>' +
      '<div class="m"><b>' + esc(md(j.date)) + ' ' + esc(j.time) + '</b>　' + esc(j.client) +
      (j.content ? '<br>' + esc(j.content) : '') + (j.note ? '<br><span style="color:#777">備註：' + esc(j.note) + '</span>' : '') +
      (j.type !== '早出' && j.need ? '<br>需求 ' + j.need + ' 人' + (j.status === '報名中' ? '・已報名 ' + j.regCount + ' 人' : '') : '') +
      (j.bonus ? '<br>每人專案獎金：NT$' + esc(j.bonus) : '') +
      (j.status === '報名中' ? '<br>報名截止：' + esc(md(j.deadline.slice(0, 10))) + ' ' + esc(j.deadline.slice(11)) : '') +
      '<br><span style="color:#777">開單：' + esc(j.opener) + (j.approver ? '・核定：' + esc(j.approver) : '') + '</span>' +
      (j.cancelReason ? '<br><span style="color:#777">取消原因：' + esc(j.cancelReason) + '</span>' : '') +
      '</div>';
    if (j.myStatus) h += '<div class="m">我的狀態：<span class="st ' + (MY_COLOR[j.myStatus] || '') + '">' + esc(j.myStatus) + '</span></div>';
    var a = [];
    if (j.canReview) a.push('<button class="okbtn" data-rv="' + j.id + '">審核</button>');
    if (j.status === '報名中' && otMeta && otMeta.eligible && !j.myStatus) a.push('<button class="okbtn" data-reg="' + j.id + '">我要報名</button>');
    if (j.status === '報名中' && j.myStatus === '報名中') a.push('<button class="ghost" data-unreg="' + j.id + '">取消報名</button>');
    if (j.status === '已截止' && (j.myStatus === '錄取' || j.myStatus === '補上') && j.mySource !== '人工') a.push('<button class="ghost" data-self="' + j.id + '">我無法參加</button>');
    if (j.canManage || j.members) a.push('<button class="ghost" data-det="' + j.id + '">明細／人員</button>');
    if (a.length) h += '<div class="acts">' + a.join('') + '</div>';
    return h + '</div>';
  }
  var lastList = [];
  function renderList(list, me) {
    lastList = list;
    if (!list.length) { $('ot-list').innerHTML = '<div class="hint">目前沒有加班單。</div>'; return; }
    var groups = [
      ['待我審核', list.filter(function (j) { return j.canReview; })],
      ['開放報名', list.filter(function (j) { return j.status === '報名中' && !j.canReview; })],
      ['我的加班', list.filter(function (j) { return j.status !== '報名中' && !j.canReview && j.myStatus; })],
      ['我開的加班單', list.filter(function (j) { return j.status !== '報名中' && !j.canReview && !j.myStatus && j.opener === (me && me.name); })],
      ['其他加班單', list.filter(function (j) { return j.status !== '報名中' && !j.canReview && !j.myStatus && j.opener !== (me && me.name); })]
    ];
    $('ot-list').innerHTML = groups.filter(function (g) { return g[1].length; }).map(function (g) {
      return '<div class="ap-h">' + g[0] + '</div>' + g[1].map(card).join('');
    }).join('');
    bindList();
  }
  function find(id) { for (var i = 0; i < lastList.length; i++) if (lastList[i].id === id) return lastList[i]; return null; }
  function bindList() {
    var box = $('ot-list');
    box.querySelectorAll('[data-reg]').forEach(function (b) {
      b.onclick = function () {
        var j = find(b.dataset.reg);
        modal({ title: '確認報名', html: '<p style="line-height:1.7">' + esc(j.kind) + '<br><b>' + esc(md(j.date)) + ' ' + esc(j.time) + '</b> ' + esc(j.client) +
          '<br>報名截止後由系統安排，結果會用 LINE 通知您。</p>', okText: '確定報名' }).then(function (ok) {
          if (!ok) return;
          call('otRegister', { id: j.id }, '報名中…').then(function () { J.toast('已報名'); loadList(); }).catch(function (e) { modal({ title: '無法報名', html: '<p>' + esc(e.message) + '</p>', alertOnly: true }); });
        });
      };
    });
    box.querySelectorAll('[data-unreg]').forEach(function (b) {
      b.onclick = function () {
        modal({ title: '取消報名', html: '<p>確定要取消這筆報名嗎？</p>', okText: '取消報名' }).then(function (ok) {
          if (!ok) return;
          call('otUnregister', { id: b.dataset.unreg }).then(function () { J.toast('已取消報名'); loadList(); }).catch(function (e) { J.toast(e.message); });
        });
      };
    });
    box.querySelectorAll('[data-self]').forEach(function (b) {
      b.onclick = function () {
        modal({ title: '無法參加', html: '<p style="line-height:1.6">取消後此次不列入積分，系統會通知開單人補人。</p>', input: true, required: true, placeholder: '請填寫原因', okText: '確定取消' }).then(function (why) {
          if (!why) return;
          call('otUnregister', { id: b.dataset.self, reason: why }).then(function () { J.toast('已取消，已通知開單人'); loadList(); }).catch(function (e) { J.toast(e.message); });
        });
      };
    });
    box.querySelectorAll('[data-rv]').forEach(function (b) { b.onclick = function () { review(find(b.dataset.rv)); }; });
    box.querySelectorAll('[data-det]').forEach(function (b) { b.onclick = function () { detail(find(b.dataset.det)); }; });
  }

  /* ---------- 總經理審核 ---------- */
  function review(j) {
    var html = '<div class="m" style="line-height:1.7;margin-bottom:6px">開單：' + esc(j.opener) + (j.urgent ? '　<b style="color:#c62828">急件</b>' : '') +
      (j.customDeadline ? '<br>開單人指定報名截止：' + esc(j.customDeadline) : '') + '</div>' +
      '<label>類型（必選）</label><div class="two">' +
      '<label style="margin:0;display:flex;gap:8px;align-items:center;font-size:17px;color:#222;border:1px solid #dde3e8;border-radius:10px;padding:10px"><input type="radio" name="rv-type" value="加班" style="width:20px;height:20px"> 加班</label>' +
      '<label style="margin:0;display:flex;gap:8px;align-items:center;font-size:17px;color:#222;border:1px solid #dde3e8;border-radius:10px;padding:10px"><input type="radio" name="rv-type" value="專案" style="width:20px;height:20px"> 專案</label></div>' +
      '<div id="rv-bbox" class="hidden"><label>每人專案獎金（NT$）</label><input id="rv-bonus" inputmode="numeric" placeholder="例如 2000"></div>' +
      '<div class="two"><div><label>施工日期</label><input id="rv-date" type="date" value="' + esc(j.date) + '"></div>' +
      '<div><label>施工時間</label><input id="rv-time" type="time" value="' + esc(j.time) + '"></div></div>' +
      '<label>客戶</label><input id="rv-client" value="' + esc(j.client) + '">' +
      '<label>施工內容</label><input id="rv-content" value="' + esc(j.content) + '">' +
      '<label>工程備註</label><input id="rv-note" value="' + esc(j.note) + '">' +
      '<label>需求人數</label><input id="rv-need" type="number" min="1" value="' + j.need + '">' +
      '<div class="hint">送出後立即開放報名，並發到 LINE 工程群組。</div>';
    var p = modal({ title: '審核加班單', html: html, okText: '送出', check: function () {
      var t = document.querySelector('input[name=rv-type]:checked');
      if (!t) return '請勾選「加班」或「專案」';
      if (t.value === '專案' && !$('rv-bonus').value.trim()) return '請填寫每人專案獎金';
      return '';
    }, collect: function () {
      return { type: document.querySelector('input[name=rv-type]:checked').value, bonus: $('rv-bonus').value,
        edits: { date: $('rv-date').value, time: $('rv-time').value, client: $('rv-client').value, content: $('rv-content').value, note: $('rv-note').value, need: $('rv-need').value } };
    } });
    document.querySelectorAll('input[name=rv-type]').forEach(function (r) { r.onchange = function () { $('rv-bbox').classList.toggle('hidden', r.value !== '專案' || !r.checked); }; });
    var cancelBtn = document.createElement('div');
    $('gm-body').appendChild(cancelBtn);
    cancelBtn.innerHTML = '<div style="margin-top:12px"><button class="ghost" id="rv-cancel" style="color:#c62828">不開放，取消這張單</button></div>';
    $('rv-cancel').onclick = function () {
      $('gm-mask').classList.add('hidden');
      cancelJob(j);
    };
    p.then(function (v) {
      if (!v) return;
      call('otReview', Object.assign({ id: j.id }, v), '送出中…').then(function (r) {
        modal({ title: '已開放報名', html: '<p>報名截止：' + esc(r.deadline) + '<br>已通知開單人並發到工程群組。</p>', alertOnly: true }); loadList();
      }).catch(function (e) { modal({ title: '無法送出', html: '<p>' + esc(e.message) + '</p>', alertOnly: true }); });
    });
  }

  /* ---------- 明細：人員、補人、取消、列印 ---------- */
  function detail(j) {
    cur = j; J.show('otjob');
    $('oj-head').innerHTML = card(Object.assign({}, j, { canReview: false, canManage: false, members: null })).replace(/<div class="acts">[\s\S]*<\/div><\/div>$/, '</div>');
    var ms = (j.members || []);
    var row = function (m) {
      var acts = '';
      if (j.canManage && ((j.status === '已指定' && m.status === '已指定') || (j.status === '已截止' && (m.status === '錄取' || m.status === '補上'))))
        acts = '<button class="ghost" style="padding:6px 10px;font-size:14px;width:auto" data-rm="' + m.empId + '">取消</button>';
      if (j.canManage && j.status === '已截止' && m.status === '未錄取')
        acts = '<button class="okbtn" style="padding:6px 10px;font-size:14px;width:auto" data-bf="' + m.empId + '">補上</button>';
      return '<div class="row" style="align-items:center"><span>' + esc(m.name) + (m.sales ? '（業務部）' : '') +
        '<small>' + esc(m.source) + '・' + esc(m.status) + (m.note ? '・' + esc(m.note) : '') + '</small></span>' + acts + '</div>';
    };
    $('oj-members').innerHTML = ms.length ? '<div class="list">' + ms.map(row).join('') + '</div>' : '<div class="hint">尚無人員</div>';
    var canAdd = j.canManage && (j.status === '已指定' || j.status === '已截止');
    $('oj-addbox').classList.toggle('hidden', !canAdd);
    $('oj-add').innerHTML = '<option value="">載入中…</option>';
    if (canAdd) J.api('otPeople', { date: j.date }).then(function (r) {
      var taken = {}; ms.forEach(function (m) { if (['已指定', '錄取', '補上', '報名中'].indexOf(m.status) >= 0) taken[m.empId] = 1; });
      $('oj-add').innerHTML = '<option value="">選擇同仁</option>' + r.list.filter(function (p) { return !taken[p.id]; }).map(function (p) {
        return '<option value="' + p.id + '"' + (p.reason ? ' disabled' : '') + '>' + esc(p.name) + (p.sales ? '（業務部）' : '') + (p.reason ? '－' + esc(p.reason) : '') + '</option>';
      }).join('');
    }).catch(function (e) { $('oj-add').innerHTML = '<option>' + esc(e.message) + '</option>'; });
    $('oj-add-hint').textContent = j.status === '已截止' ? '報名截止後加入的人員視為人工募集（不計積分）；未錄取者請用「補上」。' : '新增後會用 LINE 通知該同仁、開單人與客服。';
    $('oj-print').classList.toggle('hidden', !(j.status === '已截止' || j.status === '已指定') || j.type === '早出');
    $('oj-cancel').classList.toggle('hidden', !(j.canManage && ['已指定', '待審核', '報名中', '已截止'].indexOf(j.status) >= 0));
    $('oj-members').querySelectorAll('[data-rm]').forEach(function (b) {
      b.onclick = function () {
        modal({ title: '取消這位人員', html: '<p>系統會用 LINE 通知該同仁。</p>', input: true, required: true, placeholder: '請填寫原因（例：同仁請假）', okText: '確定取消' }).then(function (why) {
          if (!why) return;
          call('otRemovePerson', { id: j.id, targetId: b.dataset.rm, reason: why }).then(function () { J.toast('已取消'); refreshDetail(); }).catch(function (e) { J.toast(e.message); });
        });
      };
    });
    $('oj-members').querySelectorAll('[data-bf]').forEach(function (b) {
      b.onclick = function () {
        call('otAddPerson', { id: j.id, targetId: b.dataset.bf }, '補上中…').then(function () { J.toast('已補上並通知'); refreshDetail(); }).catch(function (e) { J.toast(e.message); });
      };
    });
  }
  function refreshDetail() {
    J.api('otList').then(function (r) { lastList = r.list; var j = find(cur.id); if (j) detail(j); else open(); }).catch(function (e) { J.toast(e.message); });
  }
  function cancelJob(j) {
    modal({ title: '取消整張加班單', html: '<p>已安排或已報名的同仁都會收到 LINE 通知。</p>', input: true, required: true, placeholder: '請填寫取消原因', okText: '確定取消' }).then(function (why) {
      if (!why) return;
      call('otCancel', { id: j.id, reason: why }).then(function () { J.toast('已取消'); open(); }).catch(function (e) { J.toast(e.message); });
    });
  }
  $('oj-addbtn').onclick = function () {
    var id = $('oj-add').value; if (!id) { J.toast('請選擇同仁'); return; }
    call('otAddPerson', { id: cur.id, targetId: id }, '加入中…').then(function () { J.toast('已加入並通知'); refreshDetail(); }).catch(function (e) { J.toast(e.message); });
  };
  $('oj-cancel').onclick = function () { cancelJob(cur); };
  $('oj-back').onclick = function () { open(); };
  $('oj-print').onclick = function () {
    var w = window.open('', '_blank');
    call('otPrint', { id: cur.id }, '準備列印…').then(function (r) { printForm(w, r.job); }).catch(function (e) { if (w) w.close(); J.toast(e.message); });
  };

  /* ---------- 列印：專案工程／加班工程 通知與人員登記表 ---------- */
  function printForm(w, j) {
    var proj = j.type === '專案';
    var title = proj ? '專案工程通知與人員登記表' : '加班工程通知與人員登記表';
    var tp = j.time.split(':'), hh = +tp[0], tt = (hh >= 18 ? '晚上' : (hh >= 12 ? '下午' : '上午')) + ' ' + ((hh % 12) || 12) + ' 點 ' + tp[1];
    var appr = j.approvedAt ? j.approvedAt.slice(0, 10).replace(/-/g, '/') : '';
    var wd = md(j.date).replace(/^(\d+)\/(\d+)（(.)）$/, function (_, m, d, w) { return j.date.slice(0, 4) + '/' + m + '/' + d + '/星期' + w; });
    var rows = Math.max(j.need || 0, j.winners.length, 6), list = '';
    for (var i = 0; i < rows; i++) {
      var m = j.winners[i];
      list += '<tr><td class="c">' + (i + 1) + '</td><td>' + (m ? esc(m.name) + (m.sales ? '（業務部）' : '') : '') + '</td><td></td></tr>';
    }
    var notes = proj
      ? '<li>夜間專案工程：開工前，必須和白天正常下班之間留有 <b>30 分鐘以上的休息時間</b>，所以要分兩段打卡：<div class="sub">① 先打正常「<b>下班</b>」<br>② 休息 30 分鐘後，打「<b>加班上班</b>」<br>③ 夜間工程結束時，打「<b>加班下班</b>」</div></li>'
      : '<li>加班工程：工作結束時，在 APP 打「<b>下班</b>」即可。</li>';
    var html = '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>' + title + '</title><style>' +
      '@page{size:A4;margin:14mm 14mm}body{font-family:"Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif;color:#111;font-size:14px;margin:0}' +
      '.co{text-align:center;font-size:20px;font-weight:700}.tt{display:flex;justify-content:center;align-items:baseline;position:relative;margin:4px 0 8px}.tt b{font-size:17px}.tt span{position:absolute;right:0;font-size:12px;font-weight:700}' +
      'table{width:100%;border-collapse:collapse}td,th{border:1px solid #333;padding:7px 8px;vertical-align:middle}th{background:#eef2f6}.k{font-weight:700;background:#f6f8fa;width:22%}.c{text-align:center}' +
      '.big{font-size:17px;font-weight:700}.sm{font-size:11px;color:#666}.list td{height:34px}.note{font-size:11px;color:#555;margin:4px 0 10px}ol{margin:4px 0 6px 0;padding-left:22px;line-height:1.8}.sub{padding-left:6px}' +
      '.bar{margin-bottom:10px}.bar button{font-size:15px;padding:8px 18px;margin-right:8px}@media print{.bar{display:none}}</style></head><body>' +
      '<div class="bar"><button onclick="window.print()">列印</button><button onclick="window.close()">關閉</button></div>' +
      '<div class="co">香港商莊臣台灣分公司</div><div class="tt"><b>' + title + '</b><span>公告日期：' + appr + '</span></div>' +
      '<table><tr>' + (proj ? '<td class="k">每人專案金額：<br><span class="big">NT$ ' + Number(j.bonus || 0).toLocaleString() + '</span></td>' : '') +
      '<td class="k c" style="width:14%">經理確認</td><td><b>' + esc(j.approver || '') + '</b><br><span class="sm">核定日期：' + appr + '</span></td>' +
      '<td class="k c" style="width:14%">承辦人：<br><span class="sm">(客服或業務)</span></td><td class="big">' + esc(j.opener) + '</td></tr></table>' +
      '<table style="border-top:none"><tr><td class="k">施工日期及星期：</td><td class="big">' + wd + '</td><td class="k" style="width:14%">施工時間：</td><td class="big">' + tt + '</td></tr>' +
      '<tr><td class="k">客戶：</td><td colspan="3" class="big">' + esc(j.client) + '</td></tr>' +
      '<tr><td class="k">施工內容：</td><td colspan="3" class="big">' + esc(j.content || '') + '</td></tr>' +
      '<tr><td class="k">工程備註：</td><td colspan="3">' + esc(j.note || '') + '</td></tr>' +
      '<tr><td class="k">需求人數：</td><td colspan="3" class="big">' + j.need + ' 人</td></tr></table>' +
      '<table class="list" style="margin-top:10px"><tr><th style="width:12%">編號</th><th style="width:33%">加班人員</th><th>親簽或蓋章</th></tr>' + list + '</table>' +
      '<div class="note">※ 系統自動帶入錄取人員；人數不足時保留空白格，供人工募集人員填寫姓名並簽名。</div>' +
      '<b>📢 加班出勤注意事項</b><ol><li>正常上下班打卡時間為 <b>09:00～18:00</b>。</li>' + notes +
      '<li>若因加班安排提前休息，公司 <b>不會扣薪，請同仁放心</b>。</li><li><b>此表需於工程結束後與工單一起收回。</b></li></ol>' +
      '<div>感謝大家的配合與付出，讓工程順利進行。</div></body></html>';
    if (!w) { J.toast('請允許開啟新視窗後再試'); return; }
    w.document.open(); w.document.write(html); w.document.close();
  }

  /* ---------- 開單 ---------- */
  function openForm() {
    J.show('otform');
    $('of-tip').textContent = (otMeta && otMeta.tip) || '';
    ['of-date', 'of-client', 'of-content', 'of-note', 'of-need', 'of-dl', 'of-other'].forEach(function (id) { $(id).value = ''; });
    $('of-kind').value = '早出'; $('of-err').textContent = ''; $('of-people').innerHTML = '<div class="hint">請先選擇施工日期</div>';
    applyKind();
  }
  function applyKind() {
    var early = $('of-kind').value === '早出';
    document.querySelectorAll('.of-early').forEach(function (el) { el.classList.toggle('hidden', !early); });
    document.querySelectorAll('.of-ot').forEach(function (el) { el.classList.toggle('hidden', early); });
    $('of-other').classList.toggle('hidden', !(early && $('of-etime').value === '其他'));
    $('of-btn').textContent = early ? '指定並通知' : '送出審核';
  }
  function loadPeople() {
    var ds = $('of-date').value;
    if (!ds || $('of-kind').value !== '早出') return;
    $('of-people').textContent = '載入中…';
    J.api('otPeople', { date: ds }).then(function (r) {
      people = r.list;
      $('of-people').innerHTML = r.list.map(function (p) {
        return '<label style="' + (p.reason ? 'color:#aaa' : '') + '"><input type="checkbox" value="' + p.id + '"' + (p.reason ? ' disabled' : '') + '> ' +
          esc(p.name) + (p.sales ? '<small>（業務部）</small>' : '') + (p.reason ? '<small style="color:#c62828">　' + esc(p.reason) + '</small>' : '') + '</label>';
      }).join('');
    }).catch(function (e) { $('of-people').textContent = e.message; });
  }
  $('of-kind').onchange = function () { applyKind(); loadPeople(); };
  $('of-etime').onchange = applyKind;
  $('of-date').onchange = loadPeople;
  $('of-back').onclick = function () { open(); };
  $('of-btn').onclick = function () {
    var early = $('of-kind').value === '早出';
    var time = early ? ($('of-etime').value === '其他' ? $('of-other').value : $('of-etime').value) : $('of-time').value;
    var form = { kind: early ? '早出' : '募集', date: $('of-date').value, time: time, client: $('of-client').value.trim(),
      content: $('of-content').value.trim(), note: $('of-note').value.trim(), need: $('of-need').value, customDeadline: $('of-dl').value };
    var ids = Array.prototype.map.call(document.querySelectorAll('#of-people input:checked'), function (i) { return i.value; });
    $('of-err').textContent = '';
    if (!form.date) { $('of-err').textContent = '請選擇施工日期'; return; }
    if (!form.time) { $('of-err').textContent = '請選擇或填寫時間'; return; }
    if (!form.client) { $('of-err').textContent = '請填寫客戶'; return; }
    if (early && !ids.length) { $('of-err').textContent = '請選擇要指定的人員'; return; }
    if (!early && !form.content) { $('of-err').textContent = '請填寫施工內容'; return; }
    if (!early && !(+form.need > 0)) { $('of-err').textContent = '請填寫需求人數'; return; }
    var d0 = new Date(today() + 'T00:00:00'), d1 = new Date(form.date + 'T00:00:00'), days = Math.round((d1 - d0) / 864e5);
    var names = ids.map(function (id) { for (var i = 0; i < people.length; i++) if (people[i].id === id) return people[i].name; return id; });
    var html = '<p style="line-height:1.7;background:#fff8e1;border-radius:8px;padding:8px 10px">' + esc((otMeta && otMeta.tip) || '') + '</p>' +
      (days < 7 ? '<p style="color:#c62828;font-weight:700">距施工日只剩 ' + days + ' 天，將標記為「急件」。</p>' : '') +
      '<p style="line-height:1.7">' + (early ? '早出加班' : '晚上／專案加班募集') + '<br><b>' + esc(md(form.date)) + ' ' + esc(time) + '</b>　' + esc(form.client) +
      (early ? '<br>人員：' + esc(names.join('、')) : '<br>需求 ' + esc(form.need) + ' 人') + '</p>' +
      '<p class="hint">' + (early ? '送出後立即用 LINE 通知被指定的同仁、開單人與客服。' : '送出後由總經理審核，核定後開放外勤及業務報名。') + '</p>';
    modal({ title: '確認開單', html: html, okText: early ? '確定指定' : '送出審核' }).then(function (ok) {
      if (!ok) return;
      call('otCreate', { form: form, people: ids }, '送出中…').then(function () {
        J.toast(early ? '已指定並通知' : '已送出，等待總經理審核'); open();
      }).catch(function (e) { $('of-err').textContent = e.message; });
    });
  };
  $('ot-new').onclick = openForm;
  $('ot-back').onclick = function () { J.show('main'); };

  window.JGOt = { open: open };
})();
