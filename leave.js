/* 香港商莊臣打卡 — 請假、審核、外訓、LINE 綁定 */
(function () {
  'use strict';
  var J = window.JG, $ = J.$;
  var meta = null, proxyMode = false;
  var TIMES = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
  function esc(s) { return J.escapeHtml(s == null ? '' : s); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function opts(sel, list, val) { sel.innerHTML = list.map(function (x) { return '<option' + (x === val ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); }

  /* ---------- 通用視窗 ---------- */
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
        $('gm-mask').classList.add('hidden'); resolve(o.input ? inp.value.trim() : true);
      };
      $('gm-cancel').onclick = function () { $('gm-mask').classList.add('hidden'); resolve(null); };
    });
  }

  /* ---------- 照片壓縮 ---------- */
  function compress(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 1600, w = img.width, h = img.height, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.8).split(',')[1]);
      };
      img.onerror = function () { reject(new Error('照片讀取失敗')); };
      img.src = url;
    });
  }
  function readImages(input) {
    var files = Array.prototype.slice.call(input.files || [], 0, 5);
    return Promise.all(files.map(compress));
  }

  /* ---------- 主畫面按鈕 ---------- */
  function loadMeta() {
    return J.api('leaveMeta').then(function (m) {
      meta = m; if (m.absent) { absent = m.absent; absentFresh = true; try { localStorage.setItem('jg_absent', JSON.stringify(m.absent)); } catch (e) {} }
      renderExtra();
      try { localStorage.setItem('jg_meta', JSON.stringify(m)); } catch (e) {}
      return m;
    });
  }
  /** 先用手機裡記住的權限顯示按鈕，不用等後台 */
  function useCachedMeta() {
    try {
      var c = JSON.parse(localStorage.getItem('jg_meta') || 'null');
      var emp = J.getEmp();
      if (c && emp && c.me && c.me.id === emp.id) { meta = c; renderExtra(); }
    } catch (e) {}
  }
  /* ---------- 今日／明日不在：先顯示手機記住的資料，再自動更新 ---------- */
  var absent = null, absentFresh = false;
  try { absent = JSON.parse(localStorage.getItem('jg_absent') || 'null'); } catch (e) {}
  function localDate(off) {
    var d = new Date(); d.setDate(d.getDate() + (off || 0));
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function setAbsent(a) {
    if (!a || !a.date) return;
    absent = a; absentFresh = true;
    try { localStorage.setItem('jg_absent', JSON.stringify(a)); } catch (e) {}
    renderAbsent();
  }
  function loadAbsent() {
    if (!J.getEmp() || !navigator.onLine) return;
    J.api('absent').then(function (r) { setAbsent(r.absent); }).catch(function () {});
  }
  function renderAbsent() {
    var el = $('absent'); if (!el) return;
    if (!J.getEmp()) { el.classList.add('hidden'); return; }
    var today = localDate(0), a = absent, t = null;
    // 今天的資料；若只有昨天的資料，就先用昨天記住的「明日」當今天
    if (a && a.date === today) t = { list: a.today, text: a.todayText, note: a.todayNote, tl: a.tomorrow, tt: a.tomorrowText, tn: a.tomorrowNote };
    else if (a && a.date === localDate(-1)) t = { list: a.tomorrow, text: a.tomorrowText, note: a.tomorrowNote };
    var upd = absentFresh ? '' : '<small style="float:right">更新中…</small>';
    if (!t) { el.innerHTML = '<div class="ah">今日不在' + upd + '</div><div class="none">載入中…</div>'; el.classList.remove('hidden'); return; }
    var row = function (x) {
      return '<div class="ar"><span class="n">' + esc(x.name) + '</span><span class="s">' +
        (x.training ? '外訓' + (x.span === '全天' ? '' : ' ' + esc(x.span)) : esc(x.span)) +
        (x.agent ? '　代理：' + esc(x.agent) : '') + '</span></div>';
    };
    var body = function (list, note, isToday) {
      if (note && note.off) return '<div class="none">' + esc(note.text) + '</div>';
      var h = note && note.text ? '<div class="none" style="font-size:13px">' + esc(note.text) + '</div>' : '';
      if (list && list.length) return h + list.map(row).join('');
      return isToday ? h + '<div class="none">' + (note && note.sat ? '外勤全員在崗' : '今天全員在崗') + '</div>' : '';
    };
    var h = '<div class="ah">今日不在<small>' + esc(t.text) + '</small>' + upd + '</div>' + body(t.list, t.note, true);
    if (t.tt && ((t.tl && t.tl.length) || (t.tn && (t.tn.off || (t.tn.text && !t.tn.sat))))) {
      h += '<div class="ah" style="margin-top:10px">明日不在<small>' + esc(t.tt) + '</small></div>' + body(t.tl, t.tn, false);
    }
    el.innerHTML = h; el.classList.remove('hidden');
  }
  function renderExtra() {
    renderAbsent();
    var box = $('leave-extra'); if (!meta) { box.innerHTML = ''; return; }
    var b = [];
    if (meta.canDept === undefined ? (meta.isApprover || meta.isAdmin) : meta.canDept) b.push('<button class="ghost" id="b-dept">部門請假</button>');
    if (meta.isAdmin) b.push('<button class="ghost" id="b-proxy">代辦請假</button>');
    if (meta.canTrain) b.push('<button class="ghost" id="b-train">登記外訓</button>');
    if (meta.isField) b.push('<button class="ghost" id="b-swap">排休調動' + (meta.swapConfirm ? '<span class="badge">' + meta.swapConfirm + '</span>' : '') + '</button>');
    if (meta.lineReady && !meta.lineBound) b.push('<button class="ghost" id="b-line" style="border-color:#06c755;color:#06a347">綁定 LINE 通知</button>');
    var html = '';
    for (var i = 0; i < b.length; i += 2) html += '<div class="row2">' + b[i] + (b[i + 1] || '<div></div>') + '</div>';
    box.innerHTML = html;
    if ($('b-dept')) $('b-dept').onclick = openDept;
    if ($('b-proxy')) $('b-proxy').onclick = function () { openForm(true); };
    if ($('b-train')) $('b-train').onclick = openTrain;
    if ($('b-swap')) $('b-swap').onclick = openSwap;
    var oe = $('ot-entry'), top = [];
    if (meta.isApprover) top.push('<button class="ghost" id="b-approve">待審核' + (meta.pending ? '<span class="badge">' + meta.pending + '</span>' : '') + '</button>');
    if (meta.ot && meta.ot.show) top.push('<button class="ghost" id="b-ot">加班' + (meta.ot.badge ? '<span class="badge">' + meta.ot.badge + '</span>' : '') + '</button>');
    if (oe) oe.innerHTML = top.length === 2 ? '<div class="row2">' + top.join('') + '</div>' : top.join('');
    if ($('b-approve')) $('b-approve').onclick = openApprove;
    if ($('b-ot')) $('b-ot').onclick = function () { if (window.JGOt) window.JGOt.open(meta.ot); };
    if ($('b-line')) $('b-line').onclick = bindLine;
  }

  /* ---------- 請假表單 ---------- */
  function unitOf(name) {
    for (var i = 0; i < meta.types.length; i++) if (meta.types[i].name === name) return meta.types[i].unit;
    return 1;
  }
  function applyUnit() {
    var u = unitOf($('lf-type').value);
    var st = $('lf-st').value, et = $('lf-et').value;
    document.querySelectorAll('.lf-time').forEach(function (el) { el.classList.toggle('hidden', u === 'day'); });
    if (u === 1) { opts($('lf-st'), TIMES.slice(0, 9), st || '09:00'); opts($('lf-et'), TIMES.slice(1), et || '18:00'); }
    if (u === 4) { opts($('lf-st'), ['09:00', '14:00'], st === '14:00' ? '14:00' : '09:00'); opts($('lf-et'), ['13:00', '18:00'], et === '13:00' ? '13:00' : '18:00'); }
    if (u === 8) { opts($('lf-st'), ['09:00'], '09:00'); opts($('lf-et'), ['18:00'], '18:00'); }
    $('lf-unit').textContent = u === 'day' ? '產假依規定一次請完，連續計算（含假日），只要選開始與結束日期。'
      : u === 1 ? '以 1 小時為單位。' : u === 4 ? '以半天為單位：上午 09:00–13:00、下午 14:00–18:00。' : '以 1 天為單位。';
  }
  function fillAgents() {
    var forId = proxyMode ? $('lf-emp').value : meta.me.id;
    var list = meta.people.filter(function (p) { return p.id !== forId; });
    $('lf-agent').innerHTML = '<option value="">— 請選擇 —</option>' + list.map(function (p) { return '<option>' + esc(p.name) + '</option>'; }).join('');
  }
  function openForm(proxy) {
    proxyMode = !!proxy;
    var go = function () {
      $('lf-title').textContent = proxyMode ? '代辦請假' : '請假申請';
      $('lf-proxy').classList.toggle('hidden', !proxyMode);
      if (proxyMode) {
        $('lf-emp').innerHTML = meta.people.map(function (p) { return '<option value="' + p.id + '">' + esc(p.name) + '（' + esc(p.dept) + '）</option>'; }).join('');
        $('lf-emp').onchange = fillAgents;
      }
      $('lf-type').innerHTML = meta.types.map(function (t) { return '<option>' + esc(t.name) + '</option>'; }).join('');
      $('lf-sd').value = meta.today; $('lf-ed').value = meta.today;
      $('lf-reason').value = ''; $('lf-files').value = ''; $('lf-err').textContent = '';
      applyUnit(); fillAgents();
      J.show('leave');
    };
    if (!navigator.onLine) { J.toast('請假需要網路'); return; }
    if (meta) { go(); loadMeta().catch(function () {}); return; } // 主畫面已載入過：直接開啟，背景更新
    J.toast('載入中…', 15000);
    loadMeta().then(function () { $('toast').classList.add('hidden'); go(); }).catch(function (e) { J.toast(e.message); });
  }
  $('lf-type').onchange = applyUnit;
  $('lf-sd').onchange = function () { if ($('lf-ed').value < $('lf-sd').value) $('lf-ed').value = $('lf-sd').value; };

  function formData() {
    var u = unitOf($('lf-type').value);
    return {
      type: $('lf-type').value, startDate: $('lf-sd').value, endDate: $('lf-ed').value,
      startTime: u === 'day' ? '09:00' : $('lf-st').value, endTime: u === 'day' ? '18:00' : $('lf-et').value,
      agent: $('lf-agent').value, reason: $('lf-reason').value.trim()
    };
  }

  $('lf-btn').onclick = function () {
    var f = formData(), btn = this;
    $('lf-err').textContent = '';
    if (!f.agent) { $('lf-err').textContent = '請選擇代理人'; return; }
    if (!f.reason) { $('lf-err').textContent = '請填寫事由'; return; }
    btn.disabled = true; btn.textContent = '檢查中…';
    var base = proxyMode ? { forEmpId: $('lf-emp').value } : {};
    J.api('leavePreview', Object.assign({ form: f }, base)).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      return confirmLeave(f, r).then(function (urgent) {
        if (urgent === null) return;
        $('lc-ok').disabled = true; $('lc-ok').textContent = '送出中…'; $('lc-err').textContent = '';
        return readImages($('lf-files')).then(function (images) {
          return J.api('leaveSubmit', Object.assign({ form: f, urgent: urgent, images: images }, base));
        }).then(function (res) {
          $('lc-mask').classList.add('hidden');
          var msg = res.gm ? '已送出，已通知行政部與代理人。'
            : '已送出。主管原則上於 1 個工作天內審核，預計 <b>' + esc(res.dueText) + '</b> 完成，屆時請到「我的請假」查看狀態。';
          return modal({ title: '請假已送出', html: '<p style="line-height:1.7">' + msg + '</p>', alertOnly: true, okText: '好的' });
        }).then(function (v) { if (v) J.show('main'); })
          .catch(function (e) { $('lc-err').textContent = e.message; })
          .then(function () { $('lc-ok').disabled = false; $('lc-ok').textContent = '我已了解，送出'; });
      });
    }).catch(function (e) { $('lf-err').textContent = e.message; })
      .then(function () { btn.disabled = false; btn.textContent = '下一步'; });
  };

  function confirmLeave(f, r) {
    return new Promise(function (resolve) {
      var who = proxyMode ? $('lf-emp').selectedOptions[0].textContent + '<br>' : '';
      var range = f.type === '產假' ? f.startDate + ' ～ ' + f.endDate : f.startDate + ' ' + f.startTime + ' ～ ' + (f.endDate !== f.startDate ? f.endDate + ' ' : '') + f.endTime;
      var h = '<div class="m" style="line-height:1.8">' + who + '<b>' + esc(f.type) + '</b>　' + esc(range) +
        '<br>共 <b>' + (r.hours % 8 === 0 ? (r.hours / 8) + ' 天' : r.hours + ' 小時') + '</b>　代理人：' + esc(f.agent) +
        '<br>審核人：' + (r.approver ? esc(r.approver) : '免審核') + '</div>';
      if (r.sameDay) h += '<div class="slogan">' + esc(meta.slogan) + '</div>';
      (r.warnings || []).forEach(function (w) { h += '<div class="warnbox">' + esc(w) + '</div>'; });
      if (r.needUrgent) h += '<label class="chk"><input type="checkbox" id="lc-urgent"> 本次請假屬「急病或臨時重大事故」</label>';
      $('lc-body').innerHTML = h; $('lc-err').textContent = '';
      $('lc-mask').classList.remove('hidden');
      $('lc-ok').onclick = function () {
        var urgent = false;
        if (r.needUrgent) {
          urgent = $('lc-urgent').checked;
          if (!urgent) { $('lc-err').textContent = '未符合提前申請規定，若屬急病或臨時重大事故請勾選；否則請返回修改日期。'; return; }
        }
        resolve(urgent);
      };
      $('lc-cancel').onclick = function () { $('lc-mask').classList.add('hidden'); resolve(null); };
    });
  }

  /* ---------- 我的請假 ---------- */
  function card(l, actions, showName) {
    return '<div class="lv"><div class="h"><span>' + (showName ? esc(l.name) + '　' : '') + esc(l.type) + '</span><span class="st st-' + esc(l.status) + '">' + esc(l.status) + '</span></div>' +
      '<div class="m">' + esc(l.range) + '　共 ' + esc(l.hoursText) +
      (l.agent ? '<br>代理人：' + esc(l.agent) : '') +
      (l.reason ? '<br>' + (l.type === '公出外訓' ? '內容' : '事由') + '：' + esc(l.reason) : '') +
      (l.status === '審核中' && l.dueText ? '<br>預計審核：' + esc(l.dueText) : '') +
      (l.approver && l.status !== '審核中' ? '<br>審核：' + esc(l.approver) : '') +
      (l.comment ? '<br>說明：' + esc(l.comment) : '') +
      (l.source && l.source !== '本人' ? '<br><small>' + esc(l.source) + '</small>' : '') +
      '<br><small>證明：' + (l.proofs ? l.proofs + ' 張' : '無') + '</small></div>' +
      (l.flags ? '<div class="flags">⚑ ' + esc(l.flags) + '</div>' : '') +
      (actions ? '<div class="acts">' + actions + '</div>' : '') + '</div>';
  }
  function openMy() {
    J.show('myleave');
    var box = $('ml-list'); box.textContent = '載入中…';
    if (!navigator.onLine) { box.textContent = '需要網路才能查看。'; return; }
    J.api('myLeaves').then(function (r) {
      if (!r.list.length) { box.textContent = '目前沒有請假紀錄。'; return; }
      box.innerHTML = r.list.map(function (l) {
        var a = '';
        if (l.status === '審核中') a += '<button class="ghost" data-cancel="' + l.id + '">取消申請</button>';
        if (l.status !== '已取消' && l.status !== '已駁回' && l.type !== '公出外訓') a += '<button class="ghost" data-proof="' + l.id + '">補上傳證明</button>';
        if (l.proofs) a += '<button class="ghost" data-view="' + l.id + '">查看證明</button>';
        return card(l, a);
      }).join('');
      bindCommon(box, openMy);
      box.querySelectorAll('[data-cancel]').forEach(function (b) {
        b.onclick = function () {
          modal({ title: '取消請假申請', html: '<p>確定要取消這筆申請嗎？</p>', okText: '確定取消' }).then(function (ok) {
            if (!ok) return;
            busyApi('leaveCancel', { id: b.dataset.cancel }).then(function () { J.toast('已取消'); openMy(); }).catch(function (e) { J.toast(e.message); });
          });
        };
      });
      box.querySelectorAll('[data-proof]').forEach(function (b) {
        b.onclick = function () {
          var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
          inp.onchange = function () {
            J.toast('上傳中…', 20000);
            readImages(inp).then(function (images) { return busyApi('leaveAddProof', { id: b.dataset.proof, images: images }); })
              .then(function (r) { J.toast('已上傳，共 ' + r.count + ' 張'); openMy(); })
              .catch(function (e) { J.toast(e.message); });
          };
          inp.click();
        };
      });
    }).catch(function (e) { box.textContent = e.message; });
  }
  function bindCommon(box) {
    box.querySelectorAll('[data-view]').forEach(function (b) {
      b.onclick = function () {
        J.toast('載入照片…', 15000);
        J.api('leaveProof', { id: b.dataset.view }).then(function (r) {
          J.toast('已載入', 800);
          modal({ title: '證明文件', html: '<div class="imgs">' + r.images.map(function (src) { return '<img src="' + src + '" alt="證明照片">'; }).join('') + '</div>', alertOnly: true, okText: '關閉' });
        }).catch(function (e) { J.toast(e.message); });
      };
    });
  }

  /* ---------- 待審核 ---------- */
  function openApprove() {
    J.show('approve');
    var box = $('ap-list'); box.textContent = '載入中…';
    J.api('pendingList').then(function (r) {
      var mks = r.makeups || [];
      var sws = r.swaps || [];
      if (!r.list.length && !mks.length && !sws.length) { box.textContent = '目前沒有待審核的申請。'; return; }
      var html = '';
      if (r.list.length) html += '<h3 class="ap-h">請假</h3>' + r.list.map(function (l) {
        return card(l, '<button class="okbtn" data-ok="' + l.id + '">核准</button><button class="danger" data-no="' + l.id + '">駁回</button>' +
          (l.proofs ? '<button class="ghost" data-view="' + l.id + '">查看證明</button>' : ''), true);
      }).join('');
      if (mks.length) html += '<h3 class="ap-h">打卡補登</h3>' + mks.map(function (m) {
        return '<div class="lv"><div class="h"><span>' + esc(m.name) + '　補登' + esc(m.kind) + '</span><span class="st st-審核中">待審</span></div>' +
          '<div class="m">' + esc(m.dateText) + ' ' + esc(m.time) + '<br>原因：' + esc(m.reason) +
          '<br><small>申請時間：' + esc(m.applied) + '</small></div>' +
          '<div class="acts"><button class="okbtn" data-mok="' + m.id + '">核准</button><button class="danger" data-mno="' + m.id + '">駁回</button></div></div>';
      }).join('');
      if (sws.length) html += '<h3 class="ap-h">排休調動</h3>' + sws.map(function (w) {
        return swapCard(w, true, '<button class="okbtn" data-sok="' + w.id + '">核准</button><button class="danger" data-sno="' + w.id + '">駁回</button>');
      }).join('');
      box.innerHTML = html;
      box.querySelectorAll('[data-sok]').forEach(function (b) {
        b.onclick = function () { decideSwap(b.dataset.sok, 'approve', ''); };
      });
      box.querySelectorAll('[data-sno]').forEach(function (b) {
        b.onclick = function () {
          modal({ title: '駁回排休調動', html: '<p>請填寫駁回原因，系統會用 LINE 通知申請人。</p>', input: true, required: true, okText: '確定駁回' })
            .then(function (c) { if (c) decideSwap(b.dataset.sno, 'reject', c); });
        };
      });
      box.querySelectorAll('[data-mok]').forEach(function (b) {
        b.onclick = function () { decideMakeup(b.dataset.mok, 'approve', ''); };
      });
      box.querySelectorAll('[data-mno]').forEach(function (b) {
        b.onclick = function () {
          modal({ title: '駁回補登', html: '<p>請填寫駁回原因，系統會用 LINE 通知申請人。</p>', input: true, required: true, okText: '確定駁回' })
            .then(function (c) { if (c) decideMakeup(b.dataset.mno, 'reject', c); });
        };
      });
      bindCommon(box);
      box.querySelectorAll('[data-ok]').forEach(function (b) {
        b.onclick = function () { decide(b.dataset.ok, 'approve', ''); };
      });
      box.querySelectorAll('[data-no]').forEach(function (b) {
        b.onclick = function () {
          modal({ title: '駁回請假', html: '<p>請填寫駁回原因，系統會用 LINE 通知申請人。</p>', input: true, required: true, okText: '確定駁回' })
            .then(function (c) { if (c) decide(b.dataset.no, 'reject', c); });
        };
      });
    }).catch(function (e) { box.textContent = e.message; });
  }
  function decideSwap(id, d, c) {
    busyApi('swapDecide', { id: id, decision: d, comment: c }).then(function () {
      J.toast(d === 'approve' ? '已核准，排休表已更新並通知相關同仁' : '已駁回，已通知申請人');
      loadMeta(); openApprove();
    }).catch(function (e) { J.toast(e.message); });
  }
  function swapCard(w, showName, actions) {
    return '<div class="lv"><div class="h"><span>' + (showName ? esc(w.name) + '　' : '') + '排休調動</span><span class="st st-' + esc(w.status === '已核准' ? '已核准' : (w.status === '審核中' || w.status === '待對方同意' ? '審核中' : '已駁回')) + '">' + esc(w.status) + '</span></div>' +
      '<div class="m">' + esc(w.origText) + ' 改休 ' + esc(w.neuText) +
      '<br>方式：' + (w.mode === '互換' ? '與 ' + esc(w.partner) + ' 互換' : '單獨調休') +
      '<br>原因：' + esc(w.reason) +
      (w.approver && w.status !== '審核中' ? '<br>審核：' + esc(w.approver) : '') +
      (w.comment ? '<br>說明：' + esc(w.comment) : '') +
      '<br><small>申請時間：' + esc(w.applied) + '</small></div>' +
      (actions ? '<div class="acts">' + actions + '</div>' : '') + '</div>';
  }

  /* ---------- 處理中遮罩：送出、審核時顯示，避免以為當機 ---------- */
  function busy(on, text) {
    var el = document.getElementById('jg-busy');
    if (!el) {
      el = document.createElement('div'); el.id = 'jg-busy';
      el.innerHTML = '<div class="bx"><div class="sp"></div><div class="tx"></div></div>';
      document.body.appendChild(el);
    }
    el.querySelector('.tx').textContent = text || '處理中，請稍候…';
    el.classList.toggle('on', !!on);
  }
  function busyApi(action, data, text) {
    busy(true, text);
    return J.api(action, data).then(function (r) { busy(false); return r; }, function (e) { busy(false); throw e; });
  }

  /* ---------- 排休調動 ---------- */
  var swm = null;
  function openSwap() {
    J.show('swap');
    $('sw-err').textContent = ''; $('sw-reason').value = '';
    $('sw-list').textContent = '載入中…'; $('sw-confirm').innerHTML = '';
    $('sw-orig').innerHTML = '<option>載入中…</option>'; $('sw-neu').innerHTML = '';
    if (!navigator.onLine) { $('sw-list').textContent = '需要網路才能使用。'; return; }
    var ck = 'jg_swm_' + (J.getEmp() || {}).id;
    try { var cached = JSON.parse(localStorage.getItem(ck) || 'null'); if (cached) renderSwap(cached, true); } catch (e) {}
    J.api('swapMeta').then(function (r) {
      try { localStorage.setItem(ck, JSON.stringify(r)); } catch (e) {}
      renderSwap(r, false);
    }).catch(function (e) { $('sw-list').textContent = e.message; $('sw-orig').innerHTML = ''; });
  }
  function renderSwap(r, stale) {
    {
      swm = r;
      $('sw-btn').disabled = !!stale;
      $('sw-btn').textContent = stale ? '更新資料中…' : '送出申請';
      var keepP = $('sw-partner').value;
      $('sw-partner').innerHTML = '<option value="">— 請選擇 —</option>' + r.others.map(function (o) { return '<option>' + esc(o.name) + '</option>'; }).join('');
      $('sw-partner').value = keepP;
      fillSwap();
      var conf = r.list.filter(function (w) { return !w.mine && w.status === '待對方同意'; });
      $('sw-confirm').innerHTML = conf.length ? '<h3 class="ap-h" style="margin-top:0">待我確認的互換</h3>' + conf.map(function (w) {
        return swapCard(w, true, '<button class="okbtn" data-agree="' + w.id + '">同意互換</button><button class="danger" data-refuse="' + w.id + '">不同意</button>');
      }).join('') : '';
      $('sw-confirm').querySelectorAll('[data-agree]').forEach(function (b) { b.onclick = function () { replySwap(b.dataset.agree, true); }; });
      $('sw-confirm').querySelectorAll('[data-refuse]').forEach(function (b) { b.onclick = function () { replySwap(b.dataset.refuse, false); }; });
      var mine = r.list.filter(function (w) { return w.mine || w.status !== '待對方同意'; });
      $('sw-list').innerHTML = mine.length ? mine.map(function (w) {
        var can = w.mine && (w.status === '待對方同意' || w.status === '審核中');
        return swapCard(w, !w.mine, can ? '<button class="danger" data-scx="' + w.id + '">取消申請</button>' : '');
      }).join('') : '目前沒有申請紀錄。';
      $('sw-list').querySelectorAll('[data-scx]').forEach(function (b) {
        b.onclick = function () {
          modal({ title: '取消排休調動', html: '<p>確定要取消這筆申請嗎？</p>', okText: '確定取消' }).then(function (ok) {
            if (!ok) return;
            busyApi('swapCancel', { id: b.dataset.scx }).then(function () { J.toast('已取消'); openSwap(); }).catch(function (e) { J.toast(e.message); });
          });
        };
      });
    }
  }
  function dayText(d) { for (var i = 0; i < swm.days.length; i++) if (swm.days[i].d === d) return swm.days[i].t; return d; }
  function fillSwap() {
    if (!swm) return;
    var swapMode = $('sw-mode').value === '互換';
    $('sw-pbox').classList.toggle('hidden', !swapMode);
    var partner = null;
    if (swapMode) swm.others.forEach(function (o) { if (o.name === $('sw-partner').value) partner = o; });
    var orig = swm.myRest.filter(function (d) { return !partner || partner.rest.indexOf(d) < 0; });
    var keepO = $('sw-orig').value;
    $('sw-orig').innerHTML = orig.length ? orig.map(function (d) { return '<option value="' + d + '"' + (d === keepO ? ' selected' : '') + '>' + esc(dayText(d)) + '</option>'; }).join('')
      : '<option value="">（沒有可調動的排休日）</option>';
    var neu;
    if (swapMode) neu = partner ? partner.rest.filter(function (d) { return swm.myRest.indexOf(d) < 0; }) : [];
    else neu = swm.days.map(function (x) { return x.d; }).filter(function (d) { return swm.myRest.indexOf(d) < 0; });
    var keepN = $('sw-neu').value;
    $('sw-neu').innerHTML = neu.length ? neu.map(function (d) { return '<option value="' + d + '"' + (d === keepN ? ' selected' : '') + '>' + esc(dayText(d)) + (swapMode ? '（' + esc(partner.name) + ' 的排休）' : '') + '</option>'; }).join('')
      : '<option value="">' + (swapMode && !partner ? '（請先選擇互換對象）' : '（沒有可選的日期）') + '</option>';
  }
  $('sw-mode').onchange = fillSwap;
  $('sw-partner').onchange = fillSwap;
  $('sw-btn').onclick = function () {
    var btn = this, f = { mode: $('sw-mode').value, partner: $('sw-mode').value === '互換' ? $('sw-partner').value : '', orig: $('sw-orig').value, neu: $('sw-neu').value, reason: $('sw-reason').value.trim() };
    $('sw-err').textContent = '';
    if (f.mode === '互換' && !f.partner) { $('sw-err').textContent = '請選擇互換對象'; return; }
    if (!f.orig || !f.neu) { $('sw-err').textContent = '請選擇日期'; return; }
    if (!f.reason) { $('sw-err').textContent = '請填寫原因'; return; }
    var msg = '<p>' + esc(dayText(f.orig)) + ' 改休 <b>' + esc(dayText(f.neu)) + '</b><br>' +
      (f.mode === '互換' ? '與 ' + esc(f.partner) + ' 互換，需對方先在 App 同意，再送主管審核。' : '單獨調休，送主管審核。') + '</p>';
    modal({ title: '確認送出排休調動', html: msg, okText: '確定送出' }).then(function (ok) {
      if (!ok) return;
      btn.disabled = true;
      busyApi('swapSubmit', { form: f }, '送出中，請稍候…').then(function (r) {
        J.toast(r.status === '待對方同意' ? '已送出，已通知 ' + f.partner + ' 確認' : '已送出，等待主管審核');
        openSwap();
      }).catch(function (e) { $('sw-err').textContent = e.message; })
        .then(function () { btn.disabled = false; btn.textContent = '送出申請'; });
    });
  };
  function replySwap(id, agree) {
    var go = function () {
      busyApi('swapReply', { id: id, agree: agree }).then(function () {
        J.toast(agree ? '已同意，已送主管審核' : '已回覆不同意');
        loadMeta(); openSwap();
      }).catch(function (e) { J.toast(e.message); });
    };
    if (agree) go();
    else modal({ title: '不同意互換', html: '<p>確定不同意這筆互換嗎？系統會通知申請人。</p>', okText: '確定' }).then(function (ok) { if (ok) go(); });
  }

  function decideMakeup(id, d, c) {
    busyApi('makeupDecide', { id: id, decision: d, comment: c }).then(function () {
      J.toast(d === 'approve' ? '補登已核准' : '補登已駁回，已通知申請人');
      loadMeta(); openApprove();
    }).catch(function (e) { J.toast(e.message); });
  }
  function decide(id, d, c) {
    busyApi('leaveDecide', { id: id, decision: d, comment: c }).then(function () {
      J.toast(d === 'approve' ? '已核准，已通知行政部與代理人' : '已駁回，已通知申請人');
      loadMeta(); openApprove();
    }).catch(function (e) { J.toast(e.message); });
  }

  /* ---------- 部門請假 ---------- */
  function openDept() {
    J.show('dept');
    var box = $('dp-list'); box.textContent = '載入中…';
    J.api('deptLeaves').then(function (r) {
      if (!r.list.length) { box.textContent = '沒有已核准的請假。'; return; }
      box.innerHTML = r.list.map(function (l) {
        return card(l, '<button class="danger" data-cx="' + l.id + '">取消這筆假</button>' + (l.proofs ? '<button class="ghost" data-view="' + l.id + '">查看證明</button>' : ''), true);
      }).join('');
      bindCommon(box);
      box.querySelectorAll('[data-cx]').forEach(function (b) {
        b.onclick = function () {
          modal({ title: '取消已核准的請假', html: '<p>請填寫取消原因，系統會通知行政部、代理人與申請人。</p>', input: true, required: true, okText: '確定取消' })
            .then(function (c) {
              if (!c) return;
              busyApi('leaveCancelApproved', { id: b.dataset.cx, comment: c }).then(function () { J.toast('已取消'); openDept(); }).catch(function (e) { J.toast(e.message); });
            });
        };
      });
    }).catch(function (e) { box.textContent = e.message; });
  }

  /* ---------- 登記外訓 ---------- */
  function openTrain() {
    (meta ? Promise.resolve(meta) : loadMeta()).then(function () {
      $('tr-people').innerHTML = meta.trainScope.map(function (p) {
        return '<label><input type="checkbox" value="' + p.id + '"> ' + esc(p.name) + '<small style="color:#888">（' + esc(p.dept) + '）</small></label>';
      }).join('');
      $('tr-sd').value = meta.today; $('tr-ed').value = meta.today;
      opts($('tr-st'), TIMES.slice(0, 9), '09:00'); opts($('tr-et'), TIMES.slice(1), '18:00');
      $('tr-title').value = ''; $('tr-err').textContent = '';
      J.show('train');
    }).catch(function (e) { J.toast(e.message); });
  }
  $('tr-sd').onchange = function () { if ($('tr-ed').value < $('tr-sd').value) $('tr-ed').value = $('tr-sd').value; };
  $('tr-btn').onclick = function () {
    var ids = Array.prototype.map.call(document.querySelectorAll('#tr-people input:checked'), function (i) { return i.value; });
    var btn = this; $('tr-err').textContent = '';
    if (!ids.length) { $('tr-err').textContent = '請選擇同仁'; return; }
    btn.disabled = true;
    busyApi('trainingAssign', { empIds: ids, form: { startDate: $('tr-sd').value, startTime: $('tr-st').value, endDate: $('tr-ed').value, endTime: $('tr-et').value, title: $('tr-title').value.trim() } })
      .then(function (r) { J.toast('已登記 ' + r.count + ' 位，並已通知'); J.show('main'); })
      .catch(function (e) { $('tr-err').textContent = e.message; })
      .then(function () { btn.disabled = false; });
  };

  /* ---------- LINE 綁定 ---------- */
  function bindLine() {
    J.api('lineBindCode').then(function (r) {
      return modal({
        title: '綁定 LINE 通知',
        html: '<p style="line-height:1.7">請在 10 分鐘內，用 LINE 傳送以下訊息給<b>公司官方帳號</b>：</p>' +
          '<div style="font-size:32px;font-weight:700;text-align:center;letter-spacing:4px;margin:14px 0">綁定 ' + r.code + '</div>' +
          '<p class="hint">收到「綁定成功」的回覆就完成了。之後請假審核、外訓等通知會從官方帳號傳給您。</p>',
        okText: '我已傳送', alertOnly: true
      });
    }).then(function () { setTimeout(loadMeta, 3000); }).catch(function (e) { J.toast(e.message); });
  }

  $('b-leave').onclick = function () { openForm(false); };
  $('b-myleave').onclick = openMy;

  window.JGLeave = {
    onMain: function () {
      renderAbsent(); loadAbsent();
      if (!meta) useCachedMeta();
      if (J.getEmp() && navigator.onLine) loadMeta().catch(function () {});
    }
  };
  if (J.getEmp()) { renderAbsent(); useCachedMeta(); }
  loadAbsent();
  if (J.getEmp() && navigator.onLine) loadMeta().catch(function () {});

  /* ---------- 自動更新：App 從背景切回來、或停在畫面上時，自動檢查待審核 ---------- */
  var lastRefresh = Date.now();
  function visibleView() {
    var secs = document.querySelectorAll('main > section');
    for (var i = 0; i < secs.length; i++) if (!secs[i].classList.contains('hidden')) return secs[i].id;
    return '';
  }
  function autoRefresh(force) {
    if (document.hidden || !J.getEmp() || !navigator.onLine) return;
    if (!force && Date.now() - lastRefresh < 15000) return;
    if (document.querySelector('.mask:not(.hidden)') || (document.getElementById('jg-busy') || {}).className === 'on') return;
    lastRefresh = Date.now();
    var v = visibleView();
    if (v === 'v-approve') openApprove();
    else if (v === 'v-main' || v === 'main') { if (force) { absentFresh = false; renderAbsent(); } loadAbsent(); loadMeta().catch(function () {}); }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) autoRefresh(true); });
  window.addEventListener('pageshow', function () { autoRefresh(true); });
  window.addEventListener('focus', function () { autoRefresh(false); });
  window.addEventListener('online', function () { autoRefresh(true); });
  setInterval(function () { autoRefresh(false); }, 60000);
})();
