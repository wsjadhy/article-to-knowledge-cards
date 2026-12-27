/* 施工汇报 · 模板库 · 固定施工日志 · 自由拖拽模板 · PDF 打印预览 */
'use strict';

let reportSaveTimer = null;
let sigPadState = null;

/* ---------------- 公共查询 ---------------- */
function getReport(id) { return state.reports.find((r) => r.id === id) || null; }
function editingReportId() { const parts = location.hash.replace(/^#\/?/, '').split('/'); return parts[0] === 'report-edit' ? parts.slice(1).join('/') : null; }
function currentEditingReport() { const id = editingReportId(); return id ? getReport(id) : null; }
function activeReport() { return currentEditingReport(); }
function templateKindLabel(t) { if (!t) return '模板'; if (t.type === 'daily') return '固定施工日志'; if (t.source === 'pdf') return 'PDF 底图'; if (t.source === 'word') return 'Word 底图'; return '自由设计'; }
function stepNumber(t, stepId) { const i = (t.steps || []).findIndex((s) => s.id === stepId); return pad2(i >= 0 ? i + 1 : 1); }
function calcReportNo(date) {
  const d = String(date || todayStr()).replaceAll('-', '');
  const n = state.reports.filter((r) => r.date === date).length + 1;
  return `AZ-${d}-${pad2(n)}`;
}
function cloneTemplateData(t, name) {
  const c = deepClone(t); c.id = uid('tpl'); c.name = name; c.isBuiltin = false; c.createdAt = nowISO(); c.updatedAt = nowISO();
  if (c.type === 'daily') c.source = 'clone';
  return c;
}
function attachPhotoToReport(reportId, stepId, photoId) {
  const r = getReport(reportId); if (!r) return;
  if (!r.stepEntries) r.stepEntries = {};
  if (stepId) {
    if (!r.stepEntries[stepId]) r.stepEntries[stepId] = { work: '', notes: '', photos: [] };
    if (!r.stepEntries[stepId].photos) r.stepEntries[stepId].photos = [];
    if (!r.stepEntries[stepId].photos.includes(photoId)) r.stepEntries[stepId].photos.push(photoId);
    r.selectedSteps = Array.from(new Set([...(r.selectedSteps || []), stepId]));
  }
  r.updatedAt = nowISO();
}
function normalizeReportShape(r) {
  if (!r || typeof r !== 'object') return r;
  if (!Array.isArray(r.selectedSteps)) r.selectedSteps = [];
  if (!r.stepEntries || typeof r.stepEntries !== 'object') r.stepEntries = {};
  if (!Array.isArray(r.otherWorks)) r.otherWorks = [];
  if (!Array.isArray(r.plans)) r.plans = [];
  if (!Array.isArray(r.signatures)) r.signatures = [];
  return r;
}

/* ---------------- 模板快照与草稿 ---------------- */
function createReportFromTemplate(templateId) {
  const t = getTemplate(templateId); if (!t) { toast('模板不存在', 'error'); return; }
  closeModal();
  const snap = deepClone(t); delete snap.isBuiltin;
  const now = nowISO(); const date = todayStr(); const id = uid('r');
  let r;
  if (t.type === 'daily') {
    r = { id, type: 'daily', templateId: t.id, templateSnapshot: snap, date, projectId: null, projectName: '', room: '', model: '', team: state.meta.lastTeam || '', recorder: state.meta.lastRecorder || '', reportNo: calcReportNo(date), versionLabel: snap.versionLabel || '第 1 版', selectedSteps: [], stepEntries: {}, otherWorks: [], plans: [], signatures: (snap.signatureLabels || ['安装班组（签字）', '安装班组（签字）']).map((label) => ({ label, signer: '', date, signatureFileId: null })), status: 'draft', createdAt: now, updatedAt: now, exportedAt: null };
  } else {
    r = { id, type: 'design', templateId: t.id, templateSnapshot: snap, date, projectId: null, projectName: '', reportNo: calcReportNo(date), versionLabel: '第 1 版', values: {}, photos: {}, signatures: {}, status: 'draft', createdAt: now, updatedAt: now, exportedAt: null };
  }
  state.reports.push(r);
  saveState(); go('report-edit/' + id);
}
function openTemplatePicker() {
  const cards = state.templates.map((t) => `<button type="button" class="tpl-card" data-action="create-report" data-template-id="${t.id}" style="text-align:left;cursor:pointer"><span class="tpl-kind">${icon(t.type === 'daily' ? 'file' : 'layout')}${templateKindLabel(t)}</span><h3>${esc(t.name)}</h3><p>${t.type === 'daily' ? `${(t.steps || []).length} 道工序 · 固定施工日志版式` : `${(t.pages || []).length || 0} 页 · 自由设计版式`}</p><span class="text-link">使用此模板 ${icon('chev-right')}</span></button>`).join('');
  openModal(`${modalHead('新建施工汇报 · 选择模板', '选一份模板，填写今天的施工内容；系统会生成草稿。', { kicker: 'REPORT' })}
    <div class="modal-body">${state.templates.length ? `<div class="tpl-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">${cards}</div>` : showEmpty('file', '还没有模板', '先到模板库创建或上传一个模板。')}</div>
    <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="tpl-library">${icon('layers')}模板库</button><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button></div>`, 'modal-wide');
}

/* ---------------- 汇报列表 ---------------- */
function reportDisplayTitle(r) {
  if (r.projectName) return r.projectName;
  if (r.type === 'daily') return '未命名施工汇报';
  const first = Object.values(r.values || {}).find((v) => String(v || '').trim());
  return first ? truncate(first, 40) : ((r.templateSnapshot && r.templateSnapshot.name) || '未命名汇报');
}
function filteredReports() {
  const q = ui.reports.search.trim().toLowerCase();
  return state.reports.filter((r) => {
    if (ui.reports.status && ui.reports.status !== 'all' && (ui.reports.status === 'draft' ? r.status === 'exported' : r.status !== 'exported')) return false;
    if (!q) return true;
    return [reportDisplayTitle(r), r.projectName, r.reportNo, r.recorder, r.templateSnapshot?.name, r.date].some((v) => String(v || '').toLowerCase().includes(q));
  }).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}
function reportRowHtml(r) {
  const d = parseDate(r.date || todayStr()); const statusChipHtml = r.status === 'exported' ? '<span class="chip chip-green">已导出</span>' : '<span class="chip chip-amber">草稿</span>';
  return `<div class="rep-row" data-report-id="${r.id}"><div class="rep-date-block"><b>${pad2(d.getDate())}</b><span>${d.getMonth() + 1}月 · ${weekdayCN(r.date || todayStr())}</span></div><div class="rep-main"><div class="rtitle"><button class="link-btn" data-action="open-report" data-id="${r.id}">${esc(reportDisplayTitle(r))}</button>${statusChipHtml}</div><div class="rmeta"><span>${esc(r.templateSnapshot?.name || '模板')}</span><span>·</span><span>${esc(r.date || '')}</span>${r.reportNo ? `<span>·</span><span>${esc(r.reportNo)}</span>` : ''}${r.recorder ? `<span>·</span><span>记录人：${esc(r.recorder)}</span>` : ''}<span>·</span><span>更新于 ${esc(fmtDateTimeCN(r.updatedAt))}</span></div></div><div class="rep-actions"><button type="button" class="btn btn-soft btn-sm" data-action="open-report" data-id="${r.id}">${icon('edit')}继续编辑</button><button type="button" class="btn btn-secondary btn-sm" data-action="rep-export" data-id="${r.id}">${icon('printer')}导出 PDF</button><button type="button" class="icon-btn is-danger" data-action="rep-delete" data-id="${r.id}" title="删除汇报" aria-label="删除汇报">${icon('trash')}</button></div></div>`;
}
function reportRowsHtml() {
  const list = filteredReports();
  if (!list.length) {
    if (state.reports.length) return showEmpty('search', '没有符合条件的汇报', '换一个关键词或筛选条件。');
    return showEmpty('file', '还没有施工汇报', '选一份模板，把今天的施工内容、照片和签字整理成一份施工日志。', `<button class="btn btn-primary btn-sm" data-action="new-report">${icon('plus')}新建施工汇报</button>`);
  }
  return `<div class="rep-list">${list.map(reportRowHtml).join('')}</div>`;
}
function reportsPageHtml() {
  const month = currentMonth(); const mr = state.reports.filter((r) => String(r.date || '').startsWith(month));
  return `<header class="page-head"><div><div class="page-kicker">REPORTS</div><h1 class="page-title">施工汇报</h1><p class="page-sub">用模板把每天的施工内容、工序照片和签字整理成规范的施工日志，导出 PDF 后在微信发送。</p></div><div class="page-actions"><button class="btn btn-secondary" data-action="tpl-library">${icon('layers')}模板库</button><button class="btn btn-primary" data-action="new-report">${icon('plus')}新建施工汇报</button></div></header>
    <div class="att-stats"><div class="att-stat"><span class="stat-ico">${icon('file')}</span><div><div class="n">${mr.length}</div><div class="l">本月汇报</div></div></div><div class="att-stat"><span class="stat-ico amber">${icon('edit')}</span><div><div class="n">${state.reports.filter((r) => r.status !== 'exported').length}</div><div class="l">草稿</div></div></div><div class="att-stat"><span class="stat-ico blue">${icon('printer')}</span><div><div class="n">${state.reports.filter((r) => r.status === 'exported').length}</div><div class="l">已导出</div></div></div></div>
    <section class="card card-pad"><div class="toolbar"><div class="search-box">${icon('search')}<input class="input" id="report-search" type="search" placeholder="搜索项目、模板、编号、记录人…" value="${esc(ui.reports.search)}" autocomplete="off"></div><select class="input" id="report-status-filter" aria-label="按汇报状态筛选"><option value="all" ${ui.reports.status === 'all' ? 'selected' : ''}>全部状态</option><option value="draft" ${ui.reports.status === 'draft' ? 'selected' : ''}>草稿</option><option value="exported" ${ui.reports.status === 'exported' ? 'selected' : ''}>已导出</option></select><span class="spacer"></span><span class="table-summary">共 <strong id="reports-count">${filteredReports().length}</strong> 份</span></div><div id="reports-list-wrap">${reportRowsHtml()}</div></section>`;
}
function refreshReportList() {
  const wrap = document.getElementById('reports-list-wrap'); if (wrap) wrap.innerHTML = reportRowsHtml();
  const c = document.getElementById('reports-count'); if (c) c.textContent = String(filteredReports().length);
}
async function deleteReportById(id) {
  const r = getReport(id); if (!r) return;
  showConfirm('删除施工汇报', `确认删除「${reportDisplayTitle(r)}」这份施工汇报吗？\n\n汇报里的照片仍然保留在今日施工和项目照片里，不会删除照片文件。`, async () => {
    state.reports = state.reports.filter((x) => x.id !== id);
    state.photos.forEach((p) => { if (p.reportId === id) { p.reportId = null; p.stepId = null; p.stepName = ''; } });
    await saveState(); closeModal(); render(); toast('施工汇报已删除');
  }, { danger: true, confirmLabel: '删除汇报' });
}

/* ---------------- 模板库 ---------------- */
function templatesPageHtml() {
  const cards = state.templates.map((t) => `<article class="tpl-card"><div class="tpl-kind">${icon(t.type === 'daily' ? 'file' : 'layout')}${templateKindLabel(t)}${t.isBuiltin ? ' · 内置' : ''}</div><h3>${esc(t.name)}</h3><p>${t.type === 'daily' ? `${(t.steps || []).length} 道工序 · 固定施工日志版式` : `${(t.pages || []).length || 0} 页 · 可拖拽的版式`}</p><div class="tpl-actions"><button class="btn btn-primary btn-sm" data-action="tpl-use" data-id="${t.id}">${icon('plus')}使用此模板</button><button class="btn btn-secondary btn-sm" data-action="tpl-edit" data-id="${t.id}">${icon('edit')}编辑</button><button class="btn btn-ghost btn-sm" data-action="tpl-clone" data-id="${t.id}">${icon('copy')}复制</button>${t.isBuiltin ? '' : `<button class="btn btn-ghost btn-sm" data-action="tpl-delete" data-id="${t.id}">${icon('trash')}删除</button>`}</div></article>`).join('');
  return `<header class="page-head"><div><div class="page-kicker">REPORT TEMPLATES</div><h1 class="page-title">施工汇报模板</h1><p class="page-sub">内置一份可编辑的《家用电梯施工日志》。也可以从空白开始自由拖拽设计，或上传自己的 Word / PDF 作为底图。</p></div><div class="page-actions"><a class="btn btn-ghost" href="#/reports">${icon('arrow-left')}返回施工汇报</a><button class="btn btn-secondary" data-action="tpl-upload">${icon('upload')}上传 Word / PDF</button><button class="btn btn-primary" data-action="tpl-new-blank">${icon('plus')}新建空白模板</button></div></header>
    <div class="hint-banner" style="margin-bottom:16px">${icon('info')}<div>固定模板可改品牌、标题、项目信息栏名称、工序、作业内容、注意事项和签字栏；自由模板可在 A4 画布上拖拽文字、填写项、照片位和签名位。修改模板不会影响已经保存的旧汇报。</div></div>
    <div class="tpl-grid">${cards}<button type="button" class="tpl-add-card" data-action="tpl-new-blank">${icon('plus')}新建空白模板<small>从 A4 空白页开始自由设计</small></button></div>`;
}
function openDailyTemplateEditor(id) {
  const t = getTemplate(id); if (!t || t.type !== 'daily') { toast('模板不存在', 'error'); return; }
  const labels = t.infoLabels || {}; const fieldList = [['projectName', '项目名称'], ['room', '房号 / 楼号'], ['model', '安装机型'], ['team', '安装班组'], ['recorder', '记录人'], ['date', '施工日期']];
  openModal(`${modalHead('编辑固定施工日志模板', `${esc(t.name)} · 修改后只影响之后新建的汇报`, { kicker: 'TEMPLATE' })}
    <form data-form="daily-template" data-template-id="${t.id}" autocomplete="off">
      <div class="modal-body">
        <div class="form-grid">
          <label class="field span-2"><span class="label">模板名称</span><input class="input" name="name" value="${esc(t.name)}" required></label>
          <label class="field"><span class="label">品牌名称</span><input class="input" name="brandName" value="${esc(t.brandName || '')}"></label>
          <label class="field"><span class="label">品牌拼音 / 英文</span><input class="input" name="brandPinyin" value="${esc(t.brandPinyin || '')}"></label>
          <label class="field"><span class="label">汇报标题</span><input class="input" name="reportTitle" value="${esc(t.reportTitle || '')}"></label>
          <label class="field"><span class="label">页眉右侧文字</span><input class="input" name="headerNote" value="${esc(t.headerNote || '')}"></label>
          <label class="field"><span class="label">页脚网址 / 文字</span><input class="input" name="footerUrl" value="${esc(t.footerUrl || '')}"></label>
          <label class="field"><span class="label">版本默认说明</span><input class="input" name="versionLabel" value="${esc(t.versionLabel || '第 1 版')}"></label>
        </div>
        <div class="form-section-title" style="margin-top:18px">项目信息栏名称</div>
        <div class="form-grid cols-3">${fieldList.map(([k, lab]) => `<label class="field"><span class="label">${esc(lab)}</span><input class="input" data-info-label="${k}" value="${esc(labels[k] || lab)}"></label>`).join('')}</div>
        <div class="form-section-title" style="margin-top:18px">工序（可增删、可改内容）</div>
        <div class="tpl-steps" id="tpl-steps">${(t.steps || []).map((s) => dailyStepRowHtml(s)).join('')}</div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="tpl-add-step" style="margin-top:8px">${icon('plus')}添加工序</button>
        <div class="form-section-title" style="margin-top:18px">签字确认栏</div>
        <div class="form-grid"><label class="field"><span class="label">签字栏 1 名称</span><input class="input" data-sig-label="0" value="${esc((t.signatureLabels || [])[0] || '安装班组（签字）')}"></label><label class="field"><span class="label">签字栏 2 名称</span><input class="input" data-sig-label="1" value="${esc((t.signatureLabels || [])[1] || '安装班组（签字）')}"></label></div>
        <div class="form-error"></div>
      </div>
      <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${icon('save')}保存模板</button></div>
    </form>`, 'modal-xl');
}
function dailyStepRowHtml(s = {}) {
  return `<div class="tpl-step-row" data-step-row data-step-id="${esc(s.id || '')}" style="display:grid;grid-template-columns:1.1fr 1.4fr 2fr 34px;gap:8px;margin-bottom:8px;align-items:start"><input class="input" data-step-name placeholder="工序名称" value="${esc(s.name || '')}" aria-label="工序名称"><textarea class="input" data-step-work rows="2" placeholder="作业内容" aria-label="作业内容">${esc(s.work || '')}</textarea><textarea class="input" data-step-notes rows="2" placeholder="注意事项" aria-label="注意事项">${esc(s.notes || '')}</textarea><button type="button" class="icon-btn is-danger" data-action="tpl-remove-step" title="删除这道工序" aria-label="删除这道工序">${icon('trash')}</button></div>`;
}

/* ---------------- 固定施工日志编辑器 ---------------- */
function sigBlockHtml(r, sig, i) {
  return `<div class="sig-box"><div class="sig-label">${esc(sig.label || (r.templateSnapshot.signatureLabels || [])[i] || '签字')}</div><div class="sig-area">${sig.signatureFileId ? `<img data-file="${sig.signatureFileId}" alt="签名">` : `<span class="sig-empty">尚未签名</span>`}</div><div class="sig-actions"><button type="button" class="btn btn-soft btn-sm" data-action="rep-sign-pad" data-index="${i}">${icon('signature')}${sig.signatureFileId ? '重新手写' : '手写签名'}</button><label class="file-inline">${icon('upload')}上传签名图片<input type="file" accept="image/*" data-sign-upload data-index="${i}"></label>${sig.signatureFileId ? `<button type="button" class="btn btn-ghost btn-sm" data-action="rep-sign-remove" data-index="${i}">移除</button>` : ''}</div><div class="sig-meta"><label>签字人<input class="input" data-sig-signer data-index="${i}" value="${esc(sig.signer || '')}" placeholder="姓名"></label><label>日期<input class="input" type="date" data-sig-date data-index="${i}" value="${esc(sig.date || r.date || '')}"></label></div></div>`;
}
function reportEditorPageHtml(id) {
  const r = getReport(id); if (!r) return `<div class="card card-pad">${showEmpty('file', '施工汇报不存在', '它可能已经被删除。', '<a class="btn btn-primary btn-sm" href="#/reports">返回施工汇报</a>')}</div>`;
  if (r.type === 'daily') return dailyReportEditorHtml(r);
  if (typeof designReportEditorHtml === 'function') return designReportEditorHtml(r);
  return `<div class="card card-pad">${showEmpty('layout', '自由设计模板编辑将在下一批次接入', '', '<a class="btn btn-secondary btn-sm" href="#/reports">返回列表</a>')}</div>`;
}
function dailyReportEditorHtml(r) {
  const t = r.templateSnapshot; const labels = t.infoLabels || {}; const emps = activeEmployees().map((e) => e.name).filter(Boolean);
  const selected = new Set(r.selectedSteps || []);
  const flow = calcFlowStates(r); const flowMap = Object.fromEntries(flow.map((x) => [x.id, x]));
  const projOpts = `<option value="">不关联项目（只填项目名称）</option>${state.projects.map((p) => `<option value="${p.id}" ${r.projectId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}`;
  const stepsHtml = (t.steps || []).map((s) => `<label class="step-pick"><input type="checkbox" data-rep-step value="${s.id}" ${selected.has(s.id) ? 'checked' : ''}><span class="sp-num">${stepNumber(t, s.id)}</span><span>${esc(s.name)}</span></label>`).join('');
  const selectedSteps = (t.steps || []).filter((s) => selected.has(s.id));
  const stepDetails = selectedSteps.map((s) => {
    const entry = r.stepEntries?.[s.id] || { work: s.work || '', notes: s.notes || '', photos: [] };
    const photos = (entry.photos || []).map(getPhoto).filter(Boolean);
    return `<div class="step-detail" data-step-detail="${s.id}"><div class="step-detail-head"><span class="step-badge">${stepNumber(t, s.id)}</span><h4>${esc(s.name)}</h4><span class="chip chip-plain">${photos.length} 张照片</span></div><div class="step-text-grid"><label class="field"><span class="label">作业内容</span><textarea class="input" data-step-field="work" data-step-id="${s.id}" rows="3" placeholder="今天这道工序做了什么">${esc(entry.work || '')}</textarea></label><label class="field"><span class="label">注意事项</span><textarea class="input" data-step-field="notes" data-step-id="${s.id}" rows="3" placeholder="需要注意的地方">${esc(entry.notes || '')}</textarea></label></div><div class="step-photos">${photos.map((ph) => `<div class="step-thumb" data-action="view-photo" data-id="${ph.id}" role="button" title="查看大图"><img data-file="${ph.fileId}" alt="工序照片"><button type="button" class="del" data-action="rep-remove-step-photo" data-photo-id="${ph.id}" aria-label="移除照片">${icon('x')}</button></div>`).join('')}<label class="file-inline">${icon('upload')}上传照片<input type="file" accept="image/*" multiple data-step-photo-input data-step-id="${s.id}"></label><button type="button" class="btn btn-secondary btn-sm" data-action="rep-open-camera" data-step-id="${s.id}">${icon('camera')}相机拍摄</button></div></div>`;
  }).join('');
  const otherHtml = (r.otherWorks || []).map((v, i) => `<div class="row-item"><span class="num">${i + 1}</span><input class="input" data-rep-other data-index="${i}" value="${esc(v)}" placeholder="今天还做了哪些其它工作 / 现场情况"><button type="button" class="icon-btn is-danger" data-action="rep-remove-other" data-index="${i}" title="删除" aria-label="删除">${icon('x')}</button></div>`).join('');
  const planHtml = (r.plans || []).map((v, i) => `<div class="row-item"><span class="num">${i + 1}</span><input class="input" data-rep-plan data-index="${i}" value="${esc(v)}" placeholder="明天的计划安排"><button type="button" class="icon-btn is-danger" data-action="rep-remove-plan" data-index="${i}" title="删除" aria-label="删除">${icon('x')}</button></div>`).join('');
  const flowMini = flow.map((f) => { const s = (t.steps || []).find((x) => x.id === f.id); return `<span class="fm ${f.state}"><i></i>${stepNumber(t, f.id)} ${esc(s?.name || '')}</span>`; }).join('');
  return `<div class="report-topbar"><a class="btn btn-ghost btn-sm" href="#/reports">${icon('arrow-left')}返回</a><span class="rep-title-mini">${esc(r.projectName || '未命名施工汇报')} <span>· ${esc(t.reportTitle || t.name)}</span></span><span class="chip ${r.status === 'exported' ? 'chip-green' : 'chip-amber'}">${r.status === 'exported' ? '已导出' : '草稿'}</span><span class="spacer"></span><button type="button" class="btn btn-secondary btn-sm" data-action="rep-save" data-id="${r.id}">${icon('save')}保存</button><button type="button" class="btn btn-primary btn-sm" data-action="rep-export-pdf" data-id="${r.id}">${icon('printer')}导出 PDF</button></div>
    <form id="report-form" data-form="report-editor" data-report-id="${r.id}" autocomplete="off">
      <div class="report-grid"><div class="report-main">
        <section class="editor-card"><h3><span class="ec-num">1</span>项目信息</h3><div class="form-grid cols-3">
          <label class="field span-2"><span class="label">${esc(labels.projectName || '项目名称')} *</span><input class="input" name="projectName" value="${esc(r.projectName || '')}" placeholder="可以在下面选择已有项目，也可以直接填写" required></label>
          <label class="field"><span class="label">关联项目</span><select class="input" name="projectId">${projOpts}</select></label>
          <label class="field"><span class="label">${esc(labels.room || '房号/楼号')}</span><input class="input" name="room" value="${esc(r.room || '')}"></label>
          <label class="field"><span class="label">${esc(labels.model || '安装机型')}</span><input class="input" name="model" value="${esc(r.model || '')}"></label>
          <label class="field"><span class="label">${esc(labels.team || '安装班组')}</span><input class="input" name="team" list="dl-rep-emp" value="${esc(r.team || '')}"></label>
          <label class="field"><span class="label">${esc(labels.recorder || '记录人')}</span><input class="input" name="recorder" list="dl-rep-emp" value="${esc(r.recorder || '')}"></label>
          <label class="field"><span class="label">${esc(labels.date || '施工日期')}</span><input class="input" type="date" name="date" value="${esc(r.date || todayStr())}" required></label>
          <label class="field"><span class="label">汇报编号</span><input class="input" name="reportNo" value="${esc(r.reportNo || '')}"></label>
          <label class="field"><span class="label">版本说明</span><input class="input" name="versionLabel" value="${esc(r.versionLabel || '第 1 版')}"></label>
          ${datalistHtml('dl-rep-emp', emps)}
        </div></section>
        <section class="editor-card"><h3><span class="ec-num">2</span>今日施工工序</h3><p class="muted small" style="margin-bottom:10px">勾选今天做的工序。作业内容和注意事项默认带出模板文字，可以针对当天修改。</p><div class="step-picks">${stepsHtml}</div>${stepDetails || `<p class="muted small" style="padding:12px 2px">还没有勾选工序。选择今天施工的工序后，会在这里出现作业内容、注意事项和照片区。</p>`}</section>
        <section class="editor-card"><h3><span class="ec-num">3</span>其它工作</h3><div class="row-list">${otherHtml || '<p class="muted small">今天没有其它工作可以留空，或点下面添加一条。</p>'}</div><button type="button" class="btn btn-soft btn-sm" data-action="rep-add-other" style="margin-top:10px">${icon('plus')}添加其它工作</button></section>
        <section class="editor-card"><h3><span class="ec-num">4</span>明日计划</h3><div class="row-list">${planHtml || '<p class="muted small">明天准备做什么？点下面添加一条计划。</p>'}</div><button type="button" class="btn btn-soft btn-sm" data-action="rep-add-plan" style="margin-top:10px">${icon('plus')}添加计划</button></section>
        <section class="editor-card"><h3><span class="ec-num">5</span>签字确认</h3><div class="sig-grid">${(r.signatures || []).map((s, i) => sigBlockHtml(r, s, i)).join('')}</div></section>
      </div>
      <aside class="report-side"><div class="side-card"><h4>${icon('layers')}当前模板</h4><p class="small muted" style="line-height:1.7">${esc(t.name)}<br>${(t.steps || []).length} 道工序 · 固定施工日志版式</p></div><div class="side-card"><h4>${icon('list')}工序完成概览</h4><div class="flow-mini">${flowMini}</div></div><div class="side-card"><h4>${icon('info')}小提示</h4><p class="small muted" style="line-height:1.8">· 所有内容自动保存为草稿。<br>· 工序照片会同时出现在今日施工和项目现场照片。<br>· 照片多时 PDF 自动分页，每页 4 张。<br>· 点“导出 PDF”后，在打印窗口选“另存为 PDF”，即可在微信发送。</p></div></aside>
      </div>
    </form>`;
}
function collectReportForm() {
  const form = document.getElementById('report-form'); if (!form) return null;
  const r = getReport(form.dataset.reportId); if (!r) return null; normalizeReportShape(r);
  const fd = new FormData(form);
  if (r.type === 'daily') {
    r.projectId = fd.get('projectId') || null; r.projectName = String(fd.get('projectName') || '').trim(); r.room = String(fd.get('room') || ''); r.model = String(fd.get('model') || ''); r.team = String(fd.get('team') || ''); r.recorder = String(fd.get('recorder') || ''); r.date = String(fd.get('date') || r.date); r.reportNo = String(fd.get('reportNo') || ''); r.versionLabel = String(fd.get('versionLabel') || '');
    r.selectedSteps = Array.from(form.querySelectorAll('[data-rep-step]:checked')).map((x) => x.value);
    for (const sid of r.selectedSteps) { if (!r.stepEntries[sid]) { const s = r.templateSnapshot.steps.find((x) => x.id === sid) || {}; r.stepEntries[sid] = { work: s.work || '', notes: s.notes || '', photos: [] }; } }
    form.querySelectorAll('[data-step-field]').forEach((el) => { const sid = el.dataset.stepId; if (!r.selectedSteps.includes(sid)) return; const e = r.stepEntries[sid]; if (e) e[el.dataset.stepField] = el.value; });
    r.otherWorks = Array.from(form.querySelectorAll('[data-rep-other]')).map((el) => el.value);
    r.plans = Array.from(form.querySelectorAll('[data-rep-plan]')).map((el) => el.value);
    r.signatures = (r.signatures || []).map((sig, i) => { const sn = form.querySelector(`[data-sig-signer][data-index="${i}"]`); const sd = form.querySelector(`[data-sig-date][data-index="${i}"]`); return { ...sig, signer: sn ? sn.value : sig.signer, date: sd ? sd.value : sig.date }; });
  } else if (typeof collectDesignReportForm === 'function') collectDesignReportForm(form, r);
  r.updatedAt = nowISO();
  return r;
}
function scheduleReportAutosave() { clearTimeout(reportSaveTimer); reportSaveTimer = setTimeout(() => { saveState(); }, 250); }
async function saveReportNow(silent = false) {
  const r = collectReportForm(); if (!r) return null;
  clearTimeout(reportSaveTimer); await saveState();
  if (!silent) toast('施工汇报已保存');
  return r;
}
function openSignaturePad(reportId, index) {
  const r = getReport(reportId); if (!r || !r.signatures?.[index]) return;
  openModal(`${modalHead('手写签名', '在下面的白色区域按住鼠标拖动书写。', { kicker: 'SIGNATURE' })}
    <div class="modal-body"><div style="display:flex;flex-direction:column;align-items:center;gap:10px"><canvas id="sig-canvas" class="sig-pad" width="520" height="220"></canvas><div class="sig-pad-tip">笔迹只保存在本机，随汇报一起保存。</div></div></div>
    <div class="modal-foot"><button type="button" class="btn btn-secondary" data-action="rep-sign-clear">清除重写</button><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="button" class="btn btn-primary" data-action="rep-sign-save" data-report-id="${reportId}" data-index="${index}">${icon('save')}保存签名</button></div>`, 'modal-wide', { onOpen: (d) => {
      const canvas = d.querySelector('#sig-canvas'); const ctx = canvas.getContext('2d'); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
      sigPadState = { reportId, index, canvas, ctx, drawing: false, hasInk: false };
      const pos = (ev) => { const rect = canvas.getBoundingClientRect(); return { x: (ev.clientX - rect.left) * canvas.width / rect.width, y: (ev.clientY - rect.top) * canvas.height / rect.height }; };
      canvas.addEventListener('pointerdown', (ev) => { ev.preventDefault(); canvas.setPointerCapture(ev.pointerId); const p = pos(ev); sigPadState.drawing = true; sigPadState.hasInk = true; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 0.1, p.y + 0.1); ctx.stroke(); });
      canvas.addEventListener('pointermove', (ev) => { if (!sigPadState.drawing) return; const p = pos(ev); ctx.lineTo(p.x, p.y); ctx.stroke(); });
      const end = () => { sigPadState.drawing = false; }; canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    } });
}
function clearSignaturePad() { if (!sigPadState) return; const c = sigPadState.canvas; sigPadState.ctx.clearRect(0, 0, c.width, c.height); sigPadState.hasInk = false; }
function saveSignaturePad(reportId, index) {
  if (!sigPadState || !sigPadState.hasInk) { toast('请先手写签名', 'error'); return; }
  sigPadState.canvas.toBlob(async (blob) => {
    if (!blob) { toast('签名生成失败', 'error'); return; }
    const r = getReport(reportId); if (!r) { closeModal(); return; }
    const meta = await storeBlob(blob, `手写签名-${Date.now()}.png`);
    if (!r.signatures[index]) r.signatures[index] = {}; r.signatures[index].signatureFileId = meta.id; r.updatedAt = nowISO();
    await saveState(); closeModal(); render(); toast('签名已保存');
  }, 'image/png');
}

/* ---------------- PDF 打印：固定施工日志 ---------------- */
function calcFlowStates(r) {
  const t = r.templateSnapshot || {}; const steps = t.steps || [];
  const todaySet = new Set(r.selectedSteps || []);
  const previous = new Set(); const counts = {};
  if (r.projectId) {
    for (const other of state.reports) {
      if (!other || other.id === r.id || other.type !== 'daily' || other.templateId !== r.templateId || other.projectId !== r.projectId) continue;
      const od = String(other.date || ''), own = String(r.date || '');
      if (own && od && od > own) continue;
      const arr = other.selectedSteps || [];
      if (od < own) arr.forEach((s) => previous.add(s));
      for (const sid of arr) counts[sid] = (counts[sid] || 0) + ((other.stepEntries?.[sid]?.photos || []).length);
    }
  }
  for (const sid of todaySet) counts[sid] = (counts[sid] || 0) + ((r.stepEntries?.[sid]?.photos || []).length);
  return steps.map((s) => ({ id: s.id, state: todaySet.has(s.id) ? 'today' : previous.has(s.id) ? 'done' : 'todo', photos: counts[s.id] || 0 }));
}
const PRINT_BASE_CSS = `
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#e8eeec;font-family:"Microsoft YaHei UI","Microsoft YaHei","PingFang SC",sans-serif;color:#17231f;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.print-toolbar{position:sticky;top:0;z-index:99;display:flex;align-items:center;gap:12px;padding:10px 18px;background:#173e37;color:#f4f1e5;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.2)}
.print-toolbar strong{font-size:14px}.print-toolbar .sp{flex:1}.print-toolbar button{border:0;background:#edbd7e;color:#2a2112;font-weight:700;border-radius:8px;padding:8px 14px;cursor:pointer;font-family:inherit}
.print-toolbar .hint{opacity:.8;font-size:12px}
.page{width:210mm;height:297mm;background:#fff;margin:10mm auto;padding:11mm 13mm 8mm;display:flex;flex-direction:column;position:relative;overflow:hidden;box-shadow:0 8px 28px rgba(0,0,0,.15)}
.page *{box-sizing:border-box}
.brandline{display:flex;justify-content:space-between;align-items:flex-start;gap:12mm;padding-bottom:3mm;border-bottom:1px solid #11604f;margin-bottom:4mm}
.brand .cn{font-size:23pt;font-weight:800;letter-spacing:3mm;color:#0c5346;line-height:1.1}.brand .en{font-size:6.5pt;letter-spacing:2.2mm;color:#0c5346;font-weight:700;margin-top:1.2mm}
.rep-head{text-align:right}.rep-title{font-size:21pt;font-weight:800;letter-spacing:.8mm;line-height:1.3;color:#16241f}.rep-no{font-size:7.5pt;color:#5b6b66;margin-top:1.2mm}
.secbar{display:flex;align-items:center;gap:3mm;background:#eef4f2;border-left:1.6mm solid #0d5b4e;padding:2.6mm 3mm;margin:3.6mm 0 2.6mm;color:#0b4c40;font-size:11.5pt;font-weight:700;letter-spacing:.4mm;line-height:1.3}.secbar .sp{flex:1}.secbar small{font-size:7.2pt;color:#56716a;font-weight:500;letter-spacing:0}
.info-table{width:100%;border-collapse:collapse;font-size:8.6pt;margin-bottom:1mm}.info-table th,.info-table td{border:1px solid #cbd8d4;padding:2.6mm 2.4mm;text-align:left;vertical-align:middle}.info-table th{width:14%;background:#f3f7f5;color:#63736d;font-weight:500;white-space:nowrap}.info-table td{width:36%;font-weight:500;color:#1c2b26}
.flow{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3.5mm 2mm;padding:1mm 0 0}.fnode{text-align:center;min-width:0}.fdot{width:7.3mm;height:7.3mm;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-family:"Bahnschrift","Segoe UI",sans-serif;font-size:8pt;font-weight:700;color:#8a9994;border:1.2px solid #cdd9d5;background:#fff;margin-bottom:1mm}.fname{font-size:6.7pt;line-height:1.35;color:#3d4d48;font-weight:600;min-height:8.6mm}.fcount{font-size:6pt;color:#8b9994;margin-top:.4mm}.fnode.done .fdot{background:#0e5b4d;border-color:#0e5b4d;color:#fff}.fnode.today .fdot{background:#19ab8e;border-color:#19ab8e;color:#fff}.fnode.today .fname{color:#0d6b5b;font-weight:700}.fnode.done .fname{color:#1e3f37}
.step-chips{font-size:8pt;color:#536861;margin:2mm 0 2.6mm;display:flex;align-items:center;gap:2mm;flex-wrap:wrap}.step-chips b{font-size:12pt;color:#152c25}.step-tag{display:inline-flex;align-items:center;gap:3px;font-size:10pt;font-weight:700;color:#0b4c40}.step-tag i{font-style:normal;background:#e4f1ed;border-radius:1.5mm;padding:.7mm 2mm;font-family:"Bahnschrift",sans-serif;font-size:10pt;letter-spacing:.2mm}
.work-table{width:100%;border-collapse:collapse;font-size:7.3pt;line-height:1.55}.work-table th{background:#f4f8f7;border:1px solid #cbd8d4;text-align:left;padding:2mm 2mm;color:#64756f;font-weight:500}.work-table td{border:1px solid #cbd8d4;padding:2mm 2mm;vertical-align:top;white-space:pre-wrap}.work-table .wname{font-weight:700;color:#0d5146;white-space:nowrap}.work-table .wnum{font-family:"Bahnschrift",sans-serif;color:#0e5b4d;font-weight:700;margin-right:.5mm}
.plan-box{border:1px solid #58a696;border-radius:2mm;padding:2.2mm 3mm;font-size:8.5pt;line-height:1.8;background:#fbfdfc;white-space:pre-wrap}.plan-box div{display:flex;gap:2mm}.plan-box span{color:#4f625d}
.sig-grid-print{display:grid;grid-template-columns:1fr 1fr;gap:12mm;margin-top:1mm}.sig-print .sign{height:19mm;border-bottom:1px solid #1d2723;display:flex;align-items:flex-end;justify-content:center;padding-bottom:1mm;margin-bottom:1.8mm}.sig-print .sign img{max-height:18mm;max-width:100%;object-fit:contain}.sig-print .label{font-size:7.2pt;font-weight:700;color:#1f2d28}.sig-print .date{font-size:6.8pt;color:#546660;margin-top:1mm}
.print-footer{margin-top:auto;display:flex;justify-content:space-between;gap:5mm;align-items:center;border-top:1px solid #cbd8d4;padding-top:2.4mm;color:#778781;font-size:6.8pt;letter-spacing:.2mm}.print-footer .mid{font-family:"Bahnschrift",sans-serif;letter-spacing:1.2mm}
.photo-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8mm;padding-bottom:2.8mm;border-bottom:1px solid #11604f;margin-bottom:4mm;font-size:7pt;color:#0d5146}.photo-head .ph-brand{font-weight:800;letter-spacing:2mm;font-size:11pt}.photo-head .ph-brand small{display:block;letter-spacing:1.2mm;font-size:5.6pt;margin-top:.6mm;font-weight:700}.photo-head .ph-right{padding-top:1.5mm;color:#52665f;font-size:7pt}.photo-secbar{display:flex;align-items:center;gap:3mm;background:#eef4f2;border-left:1.6mm solid #0d5b4e;padding:2.6mm 3mm;margin-bottom:2.6mm}.photo-secbar .num{background:#0e5b4d;color:#fff;border-radius:1.5mm;padding:1mm 2.3mm;font-family:"Bahnschrift",sans-serif;font-size:11pt;font-weight:700}.photo-secbar .pname{font-size:13pt;font-weight:700;color:#0b4c40}.photo-secbar .pc{flex:1;text-align:right;font-size:7pt;color:#5d706a}
.photo-work{border:1px solid #cbd8d4;border-radius:2mm;padding:2.2mm 3mm;font-size:8pt;margin-bottom:3mm;line-height:1.6}.photo-work b{font-weight:600;margin-right:2mm}.photo-work span{white-space:pre-wrap}
.photo-grid{display:grid;grid-template-columns:1fr 1fr;gap:4mm 5mm}.p-photo{width:100%;height:78mm;border-radius:1mm;overflow:hidden;background:#eef2f1;display:flex;align-items:center;justify-content:center;color:#98a5a1;font-size:8pt}.p-photo img{width:100%;height:100%;object-fit:cover;display:block}
@media print{body{background:#fff}.print-toolbar{display:none}.page{margin:0;box-shadow:none;break-after:page;page-break-after:always}.page:last-child{break-after:auto;page-break-after:auto}}
`;
function printFooterHtml(t, pageNo, total) { return `<div class="print-footer"><span>${esc(t.headerNote || '施工日志')}</span><span class="mid">${esc(t.footerUrl || '')}</span><span>第 ${pageNo} 页 / 共 ${total} 页</span></div>`; }
function printFlowHtml(flow, t) { return `<div class="flow">${flow.map((f) => { const i = (t.steps || []).findIndex((s) => s.id === f.id); const s = t.steps[i]; return `<div class="fnode ${f.state}"><div class="fdot">${pad2(i + 1)}</div><div class="fname">${esc(s.name)}</div><div class="fcount">照片 ${f.photos || 0} 张</div></div>`; }).join('')}</div>`; }
async function buildDailyReportHtml(r) {
  const t = r.templateSnapshot || {}; const flow = calcFlowStates(r); const stepIdx = new Map((t.steps || []).map((s, i) => [s.id, i]));
  const selected = (t.steps || []).filter((s) => (r.selectedSteps || []).includes(s.id));
  const other = (r.otherWorks || []).map((v) => String(v || '').trim()).filter(Boolean);
  const plans = (r.plans || []).map((v) => String(v || '').trim()).filter(Boolean);
  const total = 1 + selected.reduce((sum, s) => { const n = ((r.stepEntries?.[s.id]?.photos || []).length); return sum + Math.ceil(n / 4); }, 0);
  const labels = t.infoLabels || {};
  const infoRows = [[labels.projectName || '项目名称', r.projectName || '—', labels.room || '房号/楼号', r.room || '—'], [labels.model || '安装机型', r.model || '—', labels.team || '安装班组', r.team || '—'], [labels.recorder || '记录人', r.recorder || '—', labels.date || '施工日期', r.date || '—']];
  const workRows = selected.map((s) => { const idx = stepIdx.get(s.id); const e = r.stepEntries?.[s.id] || {}; return `<tr><td class="wname"><span class="wnum">${pad2(idx + 1)}</span>${esc(s.name)}</td><td>${esc(e.work ?? s.work ?? '—') || '—'}</td><td>${esc(e.notes ?? s.notes ?? '—') || '—'}</td></tr>`; }).concat(other.map((v, i) => `<tr><td class="wname">其它工作 ${i + 1}</td><td>${esc(v)}</td><td></td></tr>`)).join('');
  const chipSteps = selected.map((s) => `<span class="step-tag"><i>${pad2(stepIdx.get(s.id) + 1)}</i></span>`).join('、');
  const sigHtml = (r.signatures || []).map((sig, i) => { const data = sig.signatureFileId ? sig.__dataUrl : null; return `<div class="sig-print"><div class="sign">${data ? `<img src="${data}" alt="">` : ''}</div><div class="label">${esc(sig.label || (t.signatureLabels || [])[i] || '签字')}</div><div class="date">${sig.signer ? `签字人：${esc(sig.signer)} · ` : ''}日期　${esc(sig.date || r.date || '')}</div></div>`; }).join('');
  let pagesHtml = '';
  pagesHtml += `<section class="page page-first"><div class="brandline"><div class="brand"><div class="cn">${esc(t.brandName || '')}</div><div class="en">${esc(t.brandPinyin || '')}</div></div><div class="rep-head"><div class="rep-title">${esc(t.reportTitle || t.name || '施工日志')}</div><div class="rep-no">编号 ${esc(r.reportNo || '—')} · ${esc(r.versionLabel || '')}</div></div></div>
    <div class="secbar">一、项目信息</div><table class="info-table">${infoRows.map((row) => `<tr><th>${esc(row[0])}</th><td>${esc(row[1])}</td><th>${esc(row[2])}</th><td>${esc(row[3])}</td></tr>`).join('')}</table>
    <div class="secbar">二、工序流程<span class="sp"></span><small>深绿为已完成 · 亮绿为今日施工</small></div>${printFlowHtml(flow, t)}
    <div class="secbar">三、今日工作步骤<span class="sp"></span><small>今日 ${selected.length} 道工序 · 其它工作 ${other.length} 项</small></div><div class="step-chips"><b>工序</b>${chipSteps || '<span style="color:#9aa7a3">未选择</span>'} <span>（共 ${(t.steps || []).length} 道工序）</span></div>
    <table class="work-table"><thead><tr><th style="width:22%">工序名称</th><th style="width:34%">作业内容</th><th style="width:44%">注意事项</th></tr></thead><tbody>${workRows || '<tr><td colspan="3" style="color:#9aa7a3">今天没有填写施工工序。</td></tr>'}</tbody></table>
    <div class="secbar">四、明日计划</div><div class="plan-box">${plans.length ? plans.map((p, i) => `<div><span>${i + 1}.</span><span>${esc(p)}</span></div>`).join('') : '<div><span>1.</span><span>—</span></div>'}</div>
    <div class="secbar">五、签字确认</div><div class="sig-grid-print">${sigHtml}</div>
    ${printFooterHtml(t, 1, total)}</section>`;
  let pageNo = 1;
  for (const s of selected) {
    const entry = r.stepEntries?.[s.id] || {}; const photoIds = entry.photos || []; if (!photoIds.length) continue;
    const photoDocs = []; for (const pid of photoIds) { const ph = getPhoto(pid); if (!ph) continue; const data = ph.__dataUrl; photoDocs.push(data); }
    const idx = stepIdx.get(s.id); const work = entry.work ?? s.work ?? '';
    for (let start = 0; start < photoIds.length; start += 4) {
      pageNo++;
      const chunk = photoDocs.slice(start, start + 4);
      pagesHtml += `<section class="page"><div class="photo-head"><div class="ph-brand">${esc(t.brandName || '')}<small>${esc(t.brandPinyin || '')}</small></div><div class="ph-right">${esc(t.headerNote || '施工日志')}</div></div><div class="photo-secbar"><span class="num">${pad2(idx + 1)}</span><span class="pname">${esc(s.name)}</span><span class="pc">${photoIds.length} 张现场照片</span></div><div class="photo-work"><b>作业内容</b><span>${esc(work || '—')}</span></div><div class="photo-grid">${chunk.map((data) => `<div class="p-photo">${data ? `<img src="${data}" alt="现场照片">` : '照片文件缺失'}</div>`).join('')}</div>${printFooterHtml(t, pageNo, total)}</section>`;
    }
  }
  const title = `${r.projectName || '施工日志'}-${t.reportTitle || t.name || '施工日志'}-${r.date || ''}`;
  return { pageCount: total, html: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_BASE_CSS}</style></head><body><div class="print-toolbar"><strong>${esc(title)}</strong><span class="hint">在打印窗口选择“另存为 PDF”，保存后即可在微信发送。</span><span class="sp"></span><button onclick="window.print()">打印 / 另存为 PDF</button></div>${pagesHtml}<script>window.addEventListener('load', function(){ setTimeout(function(){ try { if (!(window.opener && window.opener.__skipAutoPrint)) window.print(); } catch (e) {} }, 450); }); <\/script></body></html>` };
}
async function loadReportImagesForPrint(r) {
  if (r.type === 'daily') {
    if (r.signatures) for (const sig of r.signatures) { if (sig.signatureFileId) { try { sig.__dataUrl = await getFileDataURL(sig.signatureFileId); } catch (_) { sig.__dataUrl = null; } } }
    for (const sid of (r.selectedSteps || [])) { for (const pid of (r.stepEntries?.[sid]?.photos || [])) { const ph = getPhoto(pid); if (ph) { try { ph.__dataUrl = await getFileDataURL(ph.fileId); } catch (_) { ph.__dataUrl = null; } } } }
  } else if (typeof loadDesignImagesForPrint === 'function') await loadDesignImagesForPrint(r);
}
async function exportReportById(id) {
  const r = getReport(id); if (!r) { toast('汇报不存在', 'error'); return; }
  const w = window.open('', '_blank');
  if (!w) { toast('浏览器拦截了打印预览窗口，请允许弹窗后重试。', 'error'); return; }
  w.document.write('<p style="font-family:sans-serif;padding:30px;color:#444">正在生成打印预览，请稍候…</p>');
  try {
    await loadReportImagesForPrint(r);
    let built;
    if (r.type === 'daily') built = await buildDailyReportHtml(r);
    else if (typeof buildDesignReportHtml === 'function') built = await buildDesignReportHtml(r);
    else throw new Error('自由设计模板打印尚未接入');
    w.document.open(); w.document.write(built.html); w.document.close();
    if (w.document.title && r.projectName) w.document.title = `${r.projectName}-${r.templateSnapshot?.reportTitle || r.templateSnapshot?.name || '施工汇报'}-${r.date || ''}`;
    r.status = 'exported'; r.exportedAt = nowISO(); r.updatedAt = nowISO(); await saveState();
    if (currentEditingReport()?.id === r.id) render(); else refreshReportList();
    toast(`已生成打印预览（共 ${built.pageCount} 页）`);
  } catch (err) { console.error(err); try { w.close(); } catch (_) {} toast('生成打印预览失败：' + (err.message || '未知错误'), 'error'); }
}

/* ---------------- 汇报动作与表单 ---------------- */
async function handleReportAction(action, target) {
  switch (action) {
    case 'new-report': openTemplatePicker(); return true;
    case 'create-report': createReportFromTemplate(target.dataset.templateId); return true;
    case 'open-report': go('report-edit/' + target.dataset.id); return true;
    case 'rep-delete': await deleteReportById(target.dataset.id); return true;
    case 'rep-save': await saveReportNow(false); return true;
    case 'rep-export': await exportReportById(target.dataset.id); return true;
    case 'rep-export-pdf': { const r = await saveReportNow(true); if (r) await exportReportById(r.id); return true; }
    case 'rep-add-other': { const r = collectReportForm(); if (r) { r.otherWorks.push(''); await saveState(); render(); } return true; }
    case 'rep-remove-other': { const r = collectReportForm(); const i = Number(target.dataset.index); if (r) { r.otherWorks.splice(i, 1); await saveState(); render(); } return true; }
    case 'rep-add-plan': { const r = collectReportForm(); if (r) { r.plans.push(''); await saveState(); render(); } return true; }
    case 'rep-remove-plan': { const r = collectReportForm(); const i = Number(target.dataset.index); if (r) { r.plans.splice(i, 1); await saveState(); render(); } return true; }
    case 'rep-sign-pad': { const r = collectReportForm(); if (r) { await saveState(); openSignaturePad(r.id, Number(target.dataset.index)); } return true; }
    case 'rep-sign-clear': clearSignaturePad(); return true;
    case 'rep-sign-save': saveSignaturePad(target.dataset.reportId, Number(target.dataset.index)); return true;
    case 'rep-sign-remove': { const r = collectReportForm(); const i = Number(target.dataset.index); if (r && r.signatures[i]) { r.signatures[i].signatureFileId = null; await saveState(); render(); toast('已移除签名'); } return true; }
    case 'rep-open-camera': {
      const r = collectReportForm(); if (!r) return true;
      const stepId = target.dataset.stepId; const s = (r.templateSnapshot.steps || []).find((x) => x.id === stepId);
      await saveState(); openCameraModal({ reportId: r.id, stepId, stepName: s ? `${stepNumber(r.templateSnapshot, stepId)} ${s.name}` : '', projectId: r.projectId || null, date: r.date || todayStr() }); return true;
    }
    case 'rep-remove-step-photo': {
      const r = collectReportForm(); if (!r) return true; await saveState();
      const phId = target.dataset.photoId; const ph = getPhoto(phId); if (!ph) return true;
      showConfirm('移除照片', '确认从这份施工汇报的这道工序中移除这张照片吗？\n\n照片会同时从今日施工和项目现场照片中删除。', async () => { await deletePhotoRecord(phId); await saveState(); closeModal(); render(); toast('照片已移除'); }, { danger: true, confirmLabel: '移除照片' }); return true;
    }
    case 'rep-design-photo-remove': {
      const r = collectReportForm(); if (!r) return true; await saveState(); const elId = target.dataset.elId; const pid = r.photos?.[elId];
      showConfirm('移除照片', '确认移除这个照片位里的照片吗？\n\n照片会同时从今日施工和项目现场照片中删除。', async () => { if (pid) { await deletePhotoRecord(pid); r.photos[elId] = null; } await saveState(); closeModal(); render(); toast('照片已移除'); }, { danger: true, confirmLabel: '移除照片' }); return true;
    }
    case 'rep-design-sign-pad': { const r = collectReportForm(); if (r) { await saveState(); openDesignSignaturePad(r.id, target.dataset.elId); } return true; }
    case 'rep-design-sign-remove': { const r = collectReportForm(); if (r && r.signatures) { delete r.signatures[target.dataset.elId]; await saveState(); render(); toast('已移除签名'); } return true; }
    case 'rep-design-sign-save': saveDesignSignaturePad(target.dataset.reportId, target.dataset.elId); return true;
    case 'tpl-library': closeModal(); go('templates'); return true;
    case 'tpl-use': createReportFromTemplate(target.dataset.id); return true;
    case 'tpl-edit': { const t = getTemplate(target.dataset.id); if (!t) return true; if (t.type === 'daily') openDailyTemplateEditor(t.id); else if (typeof openDesigner === 'function') openDesigner(t.id); return true; }
    case 'tpl-clone': { const t = getTemplate(target.dataset.id); if (!t) return true; let name = t.name + '（副本）'; let n = 2; while (state.templates.some((x) => x.name === name)) name = t.name + `（副本 ${n++}）`; state.templates.push(cloneTemplateData(t, name)); await saveState(); render(); toast('模板已复制'); return true; }
    case 'tpl-delete': {
      const t = getTemplate(target.dataset.id); if (!t) return true; if (t.isBuiltin) { toast('内置模板不能删除，可以编辑或复制后再删除副本。', 'error'); return true; }
      showConfirm('删除模板', `确认删除模板「${t.name}」吗？\n\n已保存的施工汇报保留当时的模板快照，不会受影响。`, async () => { state.templates = state.templates.filter((x) => x.id !== t.id); await saveState(); closeModal(); render(); toast('模板已删除'); }, { danger: true, confirmLabel: '删除模板' }); return true;
    }
    case 'tpl-add-step': { const host = modalEl().querySelector('#tpl-steps'); if (host) { host.insertAdjacentHTML('beforeend', dailyStepRowHtml({ id: '', name: '', work: '', notes: '' })); const rows = host.querySelectorAll('[data-step-row]'); rows[rows.length - 1]?.querySelector('[data-step-name]')?.focus(); } return true; }
    case 'tpl-remove-step': { const row = target.closest('[data-step-row]'); const host = modalEl().querySelector('#tpl-steps'); if (row && host && host.querySelectorAll('[data-step-row]').length <= 1) { toast('至少保留一道工序', 'error'); } else row?.remove(); return true; }
    case 'tpl-upload': if (typeof openTemplateUpload === 'function') openTemplateUpload(); else toast('上传 Word / PDF 功能将在下一批次接入。'); return true;
    case 'tpl-new-blank': if (typeof newBlankTemplate === 'function') newBlankTemplate(); else toast('自由设计模板将在下一批次接入。'); return true;
    default: break;
  }
  if (typeof handleDesignerAction === 'function') { const d = await handleDesignerAction(action, target); if (d !== null && d !== undefined) return d; }
  return null;
}
async function handleReportForm(key, form) {
  if (key === 'report-editor') { const r = collectReportForm(); if (r) { clearTimeout(reportSaveTimer); await saveState(); toast('施工汇报已保存'); } return true; }
  if (key === 'daily-template') {
    const id = form.dataset.templateId; const t = getTemplate(id); if (!t) return true;
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim(); if (!name) { setFormError(form, '请填写模板名称。'); return true; }
    const rows = Array.from(form.querySelectorAll('[data-step-row]')); const steps = [];
    for (const row of rows) { const nm = row.querySelector('[data-step-name]')?.value.trim(); if (!nm) { setFormError(form, '工序名称不能为空。'); row.querySelector('[data-step-name]')?.focus(); return true; } steps.push({ id: row.dataset.stepId || uid('s'), name: nm, work: row.querySelector('[data-step-work]')?.value || '', notes: row.querySelector('[data-step-notes]')?.value || '' }); }
    if (!steps.length) { setFormError(form, '至少保留一道工序。'); return true; }
    const infoLabels = {}; form.querySelectorAll('[data-info-label]').forEach((el) => { infoLabels[el.dataset.infoLabel] = el.value.trim() || el.dataset.infoLabel; });
    t.name = name; t.brandName = String(fd.get('brandName') || '').trim(); t.brandPinyin = String(fd.get('brandPinyin') || '').trim(); t.reportTitle = String(fd.get('reportTitle') || '').trim(); t.headerNote = String(fd.get('headerNote') || '').trim(); t.footerUrl = String(fd.get('footerUrl') || '').trim(); t.versionLabel = String(fd.get('versionLabel') || '').trim() || '第 1 版'; t.infoLabels = infoLabels; t.steps = steps; t.signatureLabels = [form.querySelector('[data-sig-label="0"]').value.trim() || '签字', form.querySelector('[data-sig-label="1"]').value.trim() || '签字']; t.updatedAt = nowISO();
    await saveState(); closeModal(); render(); toast('模板已保存，之后新建的汇报会使用新内容');
    return true;
  }
  if (key === 'template-upload') {
    const file = form.querySelector('input[name="file"]')?.files?.[0];
    if (!file) { setFormError(form, '请选择一个 Word 或 PDF 文件。'); return true; }
    if (file.size > 80 * 1024 * 1024) { setFormError(form, '文件超过 80 MB，请先在 Word/WPS 中压缩或拆分后再上传。'); return true; }
    closeModal(); await submitTemplateUploadFile(file); return true;
  }
  if (key === 'designer-name') return true;
  return null;
}
function handleReportInput(e) {
  const t = e.target;
  if (!t) return false;
  if (t.id === 'report-search') { ui.reports.search = t.value; refreshReportList(); return true; }
  if (t.closest && t.closest('#report-form')) { const r = collectReportForm(); scheduleReportAutosave(); if (r && r.type === 'design' && typeof updateDesignPreview === 'function') updateDesignPreview(r); return true; }
  if (t.id === 'designer-name' || (t.closest && t.closest('.designer-layout'))) { if (typeof designerInputChanged === 'function') designerInputChanged(t); return true; }
  return false;
}
async function handleReportChange(e) {
  const t = e.target; if (!t) return false;
  if (t.id === 'report-status-filter') { ui.reports.status = t.value; render(); return true; }
  if (t.matches && t.matches('[data-rep-step]')) {
    collectReportForm(); const r = currentEditingReport(); if (r) { await saveState(); render(); } return true;
  }
  if (t.matches && t.matches('[data-step-photo-input]')) {
    const r = collectReportForm(); if (!r) return true;
    const stepId = t.dataset.stepId; const step = (r.templateSnapshot.steps || []).find((s) => s.id === stepId);
    const files = Array.from(t.files || []); if (files.length) {
      await saveState();
      const n = await saveUploadedPhotos(files, { reportId: r.id, stepId, stepName: step ? `${stepNumber(r.templateSnapshot, stepId)} ${step.name}` : '', projectId: r.projectId || null, date: r.date || todayStr() });
      t.value = ''; if (n > 0) { render(); toast(`已上传 ${n} 张照片并加入这道工序`); }
    }
    return true;
  }
  if (t.matches && t.matches('[data-sign-upload]')) {
    const r = collectReportForm(); const file = t.files && t.files[0]; if (!r || !file) return true;
    const idx = Number(t.dataset.index); const meta = await storeBlob(file, file.name || '签名图片'); if (!r.signatures[idx]) r.signatures[idx] = {}; r.signatures[idx].signatureFileId = meta.id; r.updatedAt = nowISO(); await saveState(); t.value = ''; render(); toast('签名图片已更新'); return true;
  }
  if (t.matches && t.matches('[data-design-photo]')) {
    const r = collectReportForm(); if (!r) return true; const elId = t.dataset.designPhoto; const el = findDesignEl(r, elId); const file = t.files && t.files[0]; if (!file) return true;
    const oldPid = r.photos?.[elId] || null;
    await saveState();
    await saveUploadedPhotos([file], { reportId: r.id, stepId: elId, stepName: el?.label || '照片', projectId: r.projectId || null, date: r.date || todayStr() });
    const newPh = state.photos.filter((p) => p.reportId === r.id && p.stepId === elId && p.id !== oldPid).sort((a, b) => String(b.takenAt || '').localeCompare(String(a.takenAt || '')))[0];
    if (oldPid && oldPid !== newPh?.id) await deletePhotoRecord(oldPid);
    r.photos[elId] = newPh?.id || null; r.updatedAt = nowISO(); t.value = ''; await saveState(); render(); toast('照片已更新'); return true;
  }
  if (t.matches && t.matches('[data-design-sign-upload]')) {
    const r = collectReportForm(); const file = t.files && t.files[0]; if (!r || !file) return true; const elId = t.dataset.designSignUpload; const meta = await storeBlob(file, file.name || '签名图片'); normalizeDesignReport(r); r.signatures[elId] = meta.id; r.updatedAt = nowISO(); t.value = ''; await saveState(); render(); toast('签名图片已保存'); return true;
  }
  if (t.id === 'designer-image-input') {
    const file = t.files && t.files[0]; if (!file) return true; const meta = await storeBlob(file, file.name || '模板图片'); const tpl = designerTemplate(); const p = designerPage(); if (!tpl || !p) return true;
    const el = newDesignElement('image'); el.fileId = meta.id; p.elements.push(el); ui.designer.selectedId = el.id; tpl.updatedAt = nowISO(); await saveState(); t.value = ''; render(); return true;
  }
  if (t.matches && t.matches('[data-designer-replace-image]')) {
    const file = t.files && t.files[0]; if (!file) return true; const el = selectedDesignerElement(); const tpl = designerTemplate(); if (!el || !tpl) return true; const meta = await storeBlob(file, file.name || '模板图片'); el.fileId = meta.id; tpl.updatedAt = nowISO(); await saveState(); render(); toast('图片已更换'); return true;
  }
  if (t.closest && t.closest('#report-form')) {
    const r = collectReportForm(); scheduleReportAutosave();
    if (r && r.type === 'design') {
      if (t.name === 'projectId') { if (r.projectId) { const p = getProject(r.projectId); if (p && !r.projectName) r.projectName = p.name; } render(); } else updateDesignPreview(r);
    } else if (t.name === 'projectId') { if (r && r.projectId) { const p = getProject(r.projectId); if (p && !r.projectName) r.projectName = p.name; } render(); }
    return true;
  }
  if ((t.id === 'designer-name' || (t.closest && t.closest('.designer-layout'))) && typeof designerInputChanged === 'function') { designerInputChanged(t); return true; }
  return false;
}

/* ============================================================
   自由拖拽模板 · 设计模板汇报 · Word/PDF 上传
   ============================================================ */
let wordImportState = null;

function designerTemplateIdFromHash() { const m = location.hash.match(/^#\/designer\/(.+)$/); return m ? decodeURIComponent(m[1]) : null; }
function designerTemplate() { const id = ui.designer?.templateId || designerTemplateIdFromHash(); return id ? getTemplate(id) : null; }
function designerPage() { const t = designerTemplate(); if (!t || !Array.isArray(t.pages)) return null; return t.pages[ui.designer.pageIndex] || t.pages[0] || null; }
function selectedDesignerElement() { const p = designerPage(); if (!p) return null; return (p.elements || []).find((e) => e.id === ui.designer?.selectedId) || null; }
function newDesignTemplate(name = '未命名自由模板', pages = null) {
  const now = nowISO();
  return { id: uid('tpl'), type: 'design', name, source: 'blank', pages: pages || [{ id: uid('pg'), backgroundFileId: null, elements: [] }], createdAt: now, updatedAt: now };
}
function elementTypeName(type) { return { text: '文本', field: '填写项', photo: '照片', signature: '签名', image: '图片', line: '分隔线' }[type] || '元素'; }
function newDesignElement(type) {
  const base = { id: uid('el'), type, x: 12, y: 14, w: 38, h: 8 };
  if (type === 'text') return { ...base, text: '在这里输入文字', fontSize: 20, bold: false, align: 'left', color: '#14211e' };
  if (type === 'field') return { ...base, key: uid('k'), label: '填写项', inputType: 'text', placeholder: '请填写', fontSize: 16, bold: false, align: 'left', color: '#14211e' };
  if (type === 'photo') return { ...base, w: 36, h: 28, key: uid('k'), label: '现场照片' };
  if (type === 'signature') return { ...base, w: 32, h: 13, key: uid('k'), label: '签名' };
  if (type === 'image') return { ...base, w: 26, h: 14, key: uid('k'), fileId: null };
  if (type === 'line') return { ...base, w: 50, h: 2, lineWidth: 2, color: '#0d6b5c' };
  return base;
}
function elementStyleText(el) {
  const s = [];
  if (el.type === 'text' || el.type === 'field') s.push(`font-size:${Number(el.fontSize) || 16}px`, `font-weight:${el.bold ? '700' : '400'}`, `color:${el.color || '#14211e'}`, `text-align:${el.align || 'left'}`);
  return s.join(';');
}
function designerElementInner(el) {
  if (el.type === 'text') return `<span class="de-content" style="width:100%">${esc(el.text || '') || '<span style="opacity:.35">（空文本）</span>'}</span>`;
  if (el.type === 'field') return `<span class="de-placeholder">${icon('text')}<span class="de-content">${esc(el.label || '填写项')}</span></span>`;
  if (el.type === 'photo') return `<span class="de-placeholder">${icon('image')}<span class="de-content">${esc(el.label || '照片')}</span></span>`;
  if (el.type === 'signature') return `<span class="de-placeholder">${icon('signature')}<span class="de-content">${esc(el.label || '签名')}</span></span>`;
  if (el.type === 'image') return el.fileId ? `<img data-file="${el.fileId}" alt="">` : `<span class="de-placeholder">${icon('image')}选择图片</span>`;
  if (el.type === 'line') return `<div style="width:100%;height:100%;border-top:${Number(el.lineWidth) || 2}px solid ${esc(el.color || '#0d6b5c')}"></div>`;
  return '';
}
function designerElementDomHtml(el, selected = false) {
  const s = [`left:${el.x}%`, `top:${el.y}%`, `width:${el.w}%`, `height:${el.h}%`];
  if (el.type === 'text' || el.type === 'field') { s.push(`font-size:${Number(el.fontSize) || 16}px`, `font-weight:${el.bold ? '700' : '400'}`, `color:${el.color || '#14211e'}`, `text-align:${el.align || 'left'}`); }
  if (el.type === 'line') { s.push('padding:0;border:0;background:none;'); }
  return `<div class="de de-${el.type} ${selected ? 'selected' : ''}" data-el-id="${el.id}" style="${s.join(';')}">${designerElementInner(el)}${selected ? `<span class="de-tag">${elementTypeName(el.type)}</span><span class="de-handle" data-handle="1"></span>` : ''}</div>`;
}
function designerPropsHtml(el) {
  if (!el) return `<div class="designer-empty">${icon('move')}<div>点一下页面里的元素<br>可以在这里改文字、样式和位置。</div></div>`;
  const num = (prop, label, min, max, step = 1) => `<div class="prop-group"><label>${label}</label><input class="input" type="number" data-el-prop="${prop}" value="${el[prop] ?? ''}" min="${min}" max="${max}" step="${step}"></div>`;
  const txt = (prop, label, val = '') => `<div class="prop-group"><label>${label}</label><input class="input" data-el-prop="${prop}" value="${esc(val)}"></div>`;
  const area = (prop, label, val = '') => `<div class="prop-group"><label>${label}</label><textarea class="input" data-el-prop="${prop}" rows="3">${esc(val)}</textarea></div>`;
  const select = (prop, label, options, val) => `<div class="prop-group"><label>${label}</label><select class="input" data-el-prop="${prop}">${options.map(([v, t]) => `<option value="${v}" ${v === val ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
  const check = (prop, label) => `<label class="check-row prop-group"><input type="checkbox" data-el-prop="${prop}" ${el[prop] ? 'checked' : ''}>${label}</label>`;
  let html = '';
  if (el.type === 'text') html = area('text', '文本内容', el.text) + num('fontSize', '字号（px）', 8, 120) + select('align', '对齐', [['left', '左对齐'], ['center', '居中'], ['right', '右对齐']], el.align || 'left') + check('bold', '加粗') + txt('color', '颜色（#RRGGBB）', el.color || '#14211e');
  else if (el.type === 'field') html = txt('label', '填写项名称（显示在表单）', el.label || '') + select('inputType', '填写类型', [['text', '单行文字'], ['textarea', '多行文字'], ['date', '日期'], ['number', '数字']], el.inputType || 'text') + txt('placeholder', '提示文字', el.placeholder || '') + num('fontSize', '字号（px）', 8, 120) + select('align', '对齐', [['left', '左对齐'], ['center', '居中'], ['right', '右对齐']], el.align || 'left') + check('bold', '加粗') + txt('color', '颜色（#RRGGBB）', el.color || '#14211e');
  else if (el.type === 'photo') html = txt('label', '照片位名称', el.label || '');
  else if (el.type === 'signature') html = txt('label', '签名位名称', el.label || '');
  else if (el.type === 'line') html = num('lineWidth', '线条粗细（px）', 1, 20) + txt('color', '颜色（#RRGGBB）', el.color || '#0d6b5c');
  else if (el.type === 'image') html = `<div class="prop-group"><label>图片</label><label class="file-inline">${icon('image')}更换图片<input type="file" accept="image/*" data-designer-replace-image="${el.id}"></label></div>`;
  html += `<div class="prop-group"><button type="button" class="btn btn-outline-danger btn-sm" data-action="designer-delete">${icon('trash')}删除这个元素</button></div>`;
  return html;
}
function designerPageHtml(id) {
  const t = getTemplate(id);
  if (!t || t.type !== 'design') return `<div class="card card-pad">${showEmpty('layout', '模板不存在或类型不对', '', '<a class="btn btn-secondary btn-sm" href="#/templates">返回模板库</a>')}</div>`;
  if (!ui.designer || ui.designer.templateId !== id) ui.designer = { templateId: id, pageIndex: 0, selectedId: null };
  if (!Array.isArray(t.pages) || !t.pages.length) t.pages = [{ id: uid('pg'), backgroundFileId: null, elements: [] }];
  ui.designer.pageIndex = clamp(Number(ui.designer.pageIndex) || 0, 0, t.pages.length - 1);
  const p = t.pages[ui.designer.pageIndex]; const el = selectedDesignerElement();
  const elHtml = (p.elements || []).map((e) => designerElementDomHtml(e, e.id === ui.designer.selectedId)).join('');
  return `<div class="designer-top" style="margin-top:-6px"><a class="btn btn-ghost btn-sm" href="#/templates">${icon('arrow-left')}返回模板库</a><input class="input" id="designer-name" value="${esc(t.name)}" aria-label="模板名称" placeholder="模板名称"><span class="chip chip-plain">${templateKindLabel(t)} · ${t.pages.length} 页</span><span class="spacer"></span><a class="btn btn-primary btn-sm" href="#/templates">${icon('check')}完成</a></div>
    <div class="designer-layout">
      <aside class="designer-panel"><h4>${icon('plus')}添加元素</h4>
        <button type="button" class="tool-btn" data-action="designer-add" data-type="text">${icon('text')}文本</button>
        <button type="button" class="tool-btn" data-action="designer-add" data-type="field">${icon('edit')}填写项</button>
        <button type="button" class="tool-btn" data-action="designer-add" data-type="photo">${icon('image')}照片位</button>
        <button type="button" class="tool-btn" data-action="designer-add" data-type="signature">${icon('signature')}签名位</button>
        <label class="tool-btn" style="cursor:pointer">${icon('upload')}图片<input type="file" id="designer-image-input" accept="image/*" style="display:none"></label>
        <button type="button" class="tool-btn" data-action="designer-add" data-type="line">${icon('list')}分隔线</button>
        <div class="tool-note" style="margin:8px 0 12px">拖元素主体可移动，拖右下角小方块可缩放。每次修改自动保存。</div>
        <h4>${icon('layers')}页面</h4>
        ${t.pages.map((pg, i) => `<button type="button" class="page-tab ${i === ui.designer.pageIndex ? 'active' : ''}" data-action="designer-page" data-index="${i}"><span class="pt-num">${i + 1}</span>第 ${i + 1} 页${pg.backgroundFileId ? ' · 底图' : ''}</button>`).join('')}
        <button type="button" class="tool-btn" data-action="designer-add-page" style="margin-top:6px">${icon('plus')}添加页面</button>
        ${t.pages.length > 1 ? `<button type="button" class="tool-btn" data-action="designer-delete-page" style="color:var(--danger)">${icon('trash')}删除当前页</button>` : ''}
      </aside>
      <div class="designer-stage-wrap"><div class="designer-stage"><div class="designer-page" id="designer-page">
        ${p.backgroundFileId ? `<img class="designer-bg" data-file="${p.backgroundFileId}" alt="">` : ''}
        <div class="designer-grid"></div>${elHtml}
      </div></div></div>
      <aside class="designer-panel designer-props"><h4>${icon('settings')}元素属性</h4>${designerPropsHtml(el)}</aside>
    </div>`;
}
function designerInputChanged(t) {
  if (t.id === 'designer-name') { const tpl = designerTemplate(); if (!tpl) return; tpl.name = t.value; tpl.updatedAt = nowISO(); saveState(); return; }
  if (t.dataset && t.dataset.elProp) {
    const tpl = designerTemplate(); const el = selectedDesignerElement(); if (!tpl || !el) return;
    const prop = t.dataset.elProp; let val = t.type === 'checkbox' ? t.checked : t.value;
    if (t.type === 'number') val = Number(val);
    el[prop] = val; tpl.updatedAt = nowISO(); const dom = document.querySelector(`.designer-page .de[data-el-id="${el.id}"]`); if (dom) dom.outerHTML = designerElementDomHtml(el, true); saveState();
  }
}
function addDesignerElement(type) {
  const t = designerTemplate(); const p = designerPage(); if (!t || !p) return;
  const el = newDesignElement(type); const count = (p.elements || []).length; el.x = 12 + (count % 3) * 5; el.y = 12 + (count % 7) * 9;
  p.elements.push(el); ui.designer.selectedId = el.id; t.updatedAt = nowISO(); saveState(); render();
}
function newBlankTemplate() { const t = newDesignTemplate(); state.templates.push(t); saveState(); go('designer/' + t.id); }
function designerDeleteElement() { const t = designerTemplate(); const p = designerPage(); if (!t || !p) return; p.elements = (p.elements || []).filter((e) => e.id !== ui.designer.selectedId); ui.designer.selectedId = null; t.updatedAt = nowISO(); saveState(); render(); }
function afterPageRender(route) { if (route.page === 'designer') initDesignerInteractions(); if (route.page === 'settings' && typeof refreshStorageMeter === 'function') refreshStorageMeter(); }
function initDesignerInteractions() {
  const pageEl = document.getElementById('designer-page'); if (!pageEl) return;
  pageEl.addEventListener('pointerdown', (e) => {
    const de = e.target.closest('.de'); if (!de) return;
    const t = designerTemplate(); const p = designerPage(); const el = p?.elements?.find((x) => x.id === de.dataset.elId); if (!t || !el) return;
    e.preventDefault(); ui.designer.selectedId = el.id;
    const handle = !!e.target.closest('.de-handle'); const rect = pageEl.getBoundingClientRect(); const start = { x: e.clientX, y: e.clientY, el: { x: el.x, y: el.y, w: el.w, h: el.h } };
    const move = (ev) => { const dx = (ev.clientX - start.x) / rect.width * 100, dy = (ev.clientY - start.y) / rect.height * 100; if (handle) { el.w = clamp(start.el.w + dx, 4, 98); el.h = clamp(start.el.h + dy, 2, 98); } else { el.x = clamp(start.el.x + dx, 0, 100 - el.w); el.y = clamp(start.el.y + dy, 0, 100 - el.h); } de.style.left = el.x + '%'; de.style.top = el.y + '%'; de.style.width = el.w + '%'; de.style.height = el.h + '%'; };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); t.updatedAt = nowISO(); saveState(); render(); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up, { once: true });
  });
}
async function handleDesignerAction(action, target) {
  if (action === 'designer-add') { addDesignerElement(target.dataset.type); return true; }
  if (action === 'designer-delete') { designerDeleteElement(); return true; }
  if (action === 'designer-page') { ui.designer.pageIndex = Number(target.dataset.index) || 0; ui.designer.selectedId = null; render(); return true; }
  if (action === 'designer-add-page') { const t = designerTemplate(); if (t) { t.pages.push({ id: uid('pg'), backgroundFileId: null, elements: [] }); ui.designer.pageIndex = t.pages.length - 1; ui.designer.selectedId = null; t.updatedAt = nowISO(); await saveState(); render(); } return true; }
  if (action === 'designer-delete-page') { const t = designerTemplate(); if (t && t.pages.length > 1) { t.pages.splice(ui.designer.pageIndex, 1); ui.designer.pageIndex = Math.max(0, ui.designer.pageIndex - 1); ui.designer.selectedId = null; t.updatedAt = nowISO(); await saveState(); render(); } return true; }
  if (action === 'designer-word-generate') { await generateTemplateFromWordPreview(); return true; }
  return null;
}

/* ---------------- 设计模板：汇报填写与实时预览 ---------------- */
function findDesignEl(r, elId) { for (const p of (r.templateSnapshot?.pages || [])) for (const e of (p.elements || [])) if (e.id === elId) return e; return null; }
function designFields(r) { const out = []; for (const p of (r.templateSnapshot?.pages || [])) for (const e of (p.elements || [])) if (['field', 'photo', 'signature'].includes(e.type)) out.push(e); return out; }
function designLiveElementHtml(el, r) {
  const pos = `position:absolute;left:${el.x}%;top:${el.y}%;width:${el.w}%;height:${el.h}%;overflow:hidden;box-sizing:border-box;line-height:1.35;`;
  const fs = el.fontSize || 16; let inner = '';
  if (el.type === 'text') inner = `<div style="width:100%;white-space:pre-wrap;word-break:break-word;text-align:${el.align || 'left'};font-size:${fs}px;font-weight:${el.bold ? 700 : 400};color:${el.color || '#14211e'}">${esc(el.text || '')}</div>`;
  else if (el.type === 'field') { const v = r.values?.[el.id] || ''; inner = `<div style="width:100%;white-space:pre-wrap;word-break:break-word;text-align:${el.align || 'left'};font-size:${fs}px;font-weight:${el.bold ? 700 : 400};color:${el.color || '#14211e'}">${v ? esc(v) : `<span style="color:#a2aeaa">${esc(el.label || '填写项')}</span>`}</div>`; }
  else if (el.type === 'photo') { const ph = getPhoto(r.photos?.[el.id]); inner = ph ? `<img data-file="${ph.fileId}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">` : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#f1f5f4;color:#91a19c;border:1px dashed #bccbc6;font-size:12px">${esc(el.label || '照片')}</div>`; }
  else if (el.type === 'signature') { const fid = r.signatures?.[el.id]; inner = fid ? `<img data-file="${fid}" alt="" style="max-width:100%;max-height:100%;object-fit:contain">` : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:flex-end;border-bottom:1px solid #576862;color:#9aa7a3;font-size:12px;padding:0 6px">${esc(el.label || '签名')}</div>`; }
  else if (el.type === 'image') inner = el.fileId ? `<img data-file="${el.fileId}" alt="" style="width:100%;height:100%;object-fit:contain;display:block">` : '';
  else if (el.type === 'line') inner = `<div style="width:100%;height:100%;border-top:${Number(el.lineWidth) || 2}px solid ${el.color || '#0d6b5c'}"></div>`;
  return `<div style="${pos}">${inner}</div>`;
}
function designPreviewHtml(r) {
  const t = r.templateSnapshot || {};
  return (t.pages || []).map((p) => `<div class="live-a4-wrap"><div class="live-a4">${p.backgroundFileId ? `<img class="live-bg" data-file="${p.backgroundFileId}" alt="">` : ''}${(p.elements || []).map((e) => designLiveElementHtml(e, r)).join('')}</div></div>`).join('');
}
function updateDesignPreview(r) { const host = document.getElementById('design-preview'); if (!host) return; host.innerHTML = designPreviewHtml(r); hydrateFiles(host); }
function designReportEditorHtml(r) {
  const t = r.templateSnapshot || {}; normalizeDesignReport(r);
  const fieldHtml = (t.pages || []).map((p, pi) => {
    const items = (p.elements || []).filter((e) => ['field', 'photo', 'signature'].includes(e.type));
    return `<div class="form-section-title" style="margin-top:16px">第 ${pi + 1} 页</div><div class="form-grid cols-2">${items.map((el) => {
      if (el.type === 'field') {
        const v = r.values[el.id] || ''; const nm = `data-design-field="${el.id}"`; let ctl;
        if (el.inputType === 'textarea') ctl = `<textarea class="input" ${nm} rows="3" placeholder="${esc(el.placeholder || '')}">${esc(v)}</textarea>`;
        else ctl = `<input class="input" type="${el.inputType === 'date' ? 'date' : el.inputType === 'number' ? 'number' : 'text'}" ${nm} value="${esc(v)}" placeholder="${esc(el.placeholder || '')}">`;
        return `<label class="field ${el.inputType === 'textarea' ? 'span-all' : ''}"><span class="label">${esc(el.label || '填写项')}</span>${ctl}</label>`;
      }
      if (el.type === 'photo') {
        const ph = getPhoto(r.photos?.[el.id]);
        return `<div class="field span-all"><span class="label">${esc(el.label || '照片')}</span>${ph ? `<div style="display:flex;align-items:center;gap:10px"><img data-file="${ph.fileId}" alt="照片" style="width:120px;height:86px;object-fit:cover;border-radius:8px;background:var(--surface-2)"><button type="button" class="btn btn-ghost btn-sm" data-action="rep-design-photo-remove" data-el-id="${el.id}">${icon('trash')}移除照片</button></div>` : `<div class="muted small">还没有照片</div>`}<label class="file-inline" style="margin-top:6px;width:fit-content">${icon('upload')}${ph ? '更换照片' : '上传照片'}<input type="file" accept="image/*" data-design-photo="${el.id}"></label></div>`;
      }
      if (el.type === 'signature') {
        const fid = r.signatures?.[el.id];
        return `<div class="field span-all"><span class="label">${esc(el.label || '签名')}</span>${fid ? `<img data-file="${fid}" alt="签名" style="max-height:70px;max-width:240px;background:#fff;border-radius:8px;padding:4px;border:1px solid var(--line)">` : '<div class="muted small">还没有签名</div>'}<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button type="button" class="btn btn-soft btn-sm" data-action="rep-design-sign-pad" data-el-id="${el.id}">${icon('signature')}${fid ? '重新手写' : '手写签名'}</button><label class="file-inline">${icon('upload')}上传签名图片<input type="file" accept="image/*" data-design-sign-upload="${el.id}"></label>${fid ? `<button type="button" class="btn btn-ghost btn-sm" data-action="rep-design-sign-remove" data-el-id="${el.id}">移除</button>` : ''}</div></div>`;
      }
      return '';
    }).join('')}</div>`;
  }).join('');
  return `<div class="report-topbar"><a class="btn btn-ghost btn-sm" href="#/reports">${icon('arrow-left')}返回</a><span class="rep-title-mini">${esc(reportDisplayTitle(r))} <span>· ${esc(t.name)}</span></span><span class="chip ${r.status === 'exported' ? 'chip-green' : 'chip-amber'}">${r.status === 'exported' ? '已导出' : '草稿'}</span><span class="spacer"></span><button type="button" class="btn btn-secondary btn-sm" data-action="rep-save" data-id="${r.id}">${icon('save')}保存</button><button type="button" class="btn btn-primary btn-sm" data-action="rep-export-pdf" data-id="${r.id}">${icon('printer')}导出 PDF</button></div>
    <form id="report-form" data-form="report-editor" data-report-id="${r.id}" autocomplete="off"><div class="report-grid design">
      <div class="report-main"><section class="editor-card"><h3>${icon('file')}基本信息</h3><div class="form-grid cols-3"><label class="field span-2"><span class="label">汇报显示名称</span><input class="input" name="projectName" value="${esc(r.projectName || '')}" placeholder="用于列表显示，例如：锦江上院 15-3-102"></label><label class="field"><span class="label">施工日期</span><input class="input" type="date" name="date" value="${esc(r.date || todayStr())}"></label><label class="field"><span class="label">关联项目</span><select class="input" name="projectId"><option value="">不关联项目</option>${state.projects.map((p) => `<option value="${p.id}" ${r.projectId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><label class="field"><span class="label">汇报编号</span><input class="input" name="reportNo" value="${esc(r.reportNo || '')}"></label><label class="field"><span class="label">版本说明</span><input class="input" name="versionLabel" value="${esc(r.versionLabel || '第 1 版')}"></label></div></section>
        <section class="editor-card"><h3>${icon('edit')}填写内容</h3>${fieldHtml || '<p class="muted small">这个模板还没有填写项。可以回到模板编辑器，添加文本、填写项、照片位或签名位。</p>'}</section></div>
      <aside class="report-side" style="width:auto"><div class="side-card" style="width:100%"><h4>${icon('layout')}版面预览</h4><div id="design-preview">${designPreviewHtml(r)}</div></div></aside>
    </div></form>`;
}
function normalizeDesignReport(r) { if (!r.values) r.values = {}; if (!r.photos) r.photos = {}; if (!r.signatures) r.signatures = {}; return r; }
function collectDesignReportForm(form, r) {
  normalizeDesignReport(r); const fd = new FormData(form);
  r.projectName = String(fd.get('projectName') || '').trim(); r.date = String(fd.get('date') || r.date || todayStr()); r.projectId = fd.get('projectId') || null; r.reportNo = String(fd.get('reportNo') || r.reportNo || ''); r.versionLabel = String(fd.get('versionLabel') || r.versionLabel || '');
  form.querySelectorAll('[data-design-field]').forEach((el) => { r.values[el.dataset.designField] = el.value; });
}
function openDesignSignaturePad(reportId, elId) {
  const r = getReport(reportId); if (!r) return;
  openModal(`${modalHead('手写签名', '在白色区域按住鼠标拖动书写。', { kicker: 'SIGNATURE' })}
    <div class="modal-body"><div style="display:flex;flex-direction:column;align-items:center;gap:10px"><canvas id="sig-canvas" class="sig-pad" width="520" height="220"></canvas><div class="sig-pad-tip">笔迹只保存在本机，随汇报一起保存。</div></div></div>
    <div class="modal-foot"><button type="button" class="btn btn-secondary" data-action="rep-sign-clear">清除重写</button><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="button" class="btn btn-primary" data-action="rep-design-sign-save" data-report-id="${reportId}" data-el-id="${elId}">${icon('save')}保存签名</button></div>`, 'modal-wide', { onOpen: (d) => {
      const canvas = d.querySelector('#sig-canvas'); const ctx = canvas.getContext('2d'); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
      sigPadState = { reportId, elId, canvas, ctx, drawing: false, hasInk: false };
      const pos = (ev) => { const rect = canvas.getBoundingClientRect(); return { x: (ev.clientX - rect.left) * canvas.width / rect.width, y: (ev.clientY - rect.top) * canvas.height / rect.height }; };
      canvas.addEventListener('pointerdown', (ev) => { ev.preventDefault(); canvas.setPointerCapture(ev.pointerId); const p = pos(ev); sigPadState.drawing = true; sigPadState.hasInk = true; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + .1, p.y + .1); ctx.stroke(); });
      canvas.addEventListener('pointermove', (ev) => { if (!sigPadState.drawing) return; const p = pos(ev); ctx.lineTo(p.x, p.y); ctx.stroke(); });
      const end = () => { sigPadState.drawing = false; }; canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    } });
}
function saveDesignSignaturePad(reportId, elId) {
  if (!sigPadState || !sigPadState.hasInk) { toast('请先手写签名', 'error'); return; }
  sigPadState.canvas.toBlob(async (blob) => {
    const r = getReport(reportId); if (!r) { closeModal(); return; }
    const meta = await storeBlob(blob, `手写签名-${Date.now()}.png`); normalizeDesignReport(r); r.signatures[elId] = meta.id; r.updatedAt = nowISO(); await saveState(); closeModal(); render(); toast('签名已保存');
  }, 'image/png');
}
async function loadDesignImagesForPrint() { /* buildDesignReportHtml 内直接按需读取 data URL */ }
async function buildDesignReportHtml(r) {
  const t = r.templateSnapshot || {}; const pagesHtml = [];
  normalizeDesignReport(r);
  for (const p of (t.pages || [])) {
    let bg = ''; if (p.backgroundFileId) { try { bg = await getFileDataURL(p.backgroundFileId); } catch (_) {} }
    let els = '';
    for (const el of (p.elements || [])) {
      const pos = `position:absolute;left:${el.x}%;top:${el.y}%;width:${el.w}%;height:${el.h}%;overflow:hidden;box-sizing:border-box;line-height:1.35;`;
      let inner = '';
      if (el.type === 'text') inner = `<div style="width:100%;white-space:pre-wrap;word-break:break-word;text-align:${el.align || 'left'};font-size:${(Number(el.fontSize) || 16) * 0.75}pt;font-weight:${el.bold ? 700 : 400};color:${el.color || '#14211e'}">${esc(el.text || '')}</div>`;
      else if (el.type === 'field') inner = `<div style="width:100%;white-space:pre-wrap;word-break:break-word;text-align:${el.align || 'left'};font-size:${(Number(el.fontSize) || 16) * 0.75}pt;font-weight:${el.bold ? 700 : 400};color:${el.color || '#14211e'}">${esc(r.values[el.id] || '')}</div>`;
      else if (el.type === 'photo') { const ph = getPhoto(r.photos[el.id]); const data = ph ? await getFileDataURL(ph.fileId) : null; inner = data ? `<img src="${data}" style="width:100%;height:100%;object-fit:cover;display:block">` : ''; }
      else if (el.type === 'signature') { const fid = r.signatures[el.id]; const data = fid ? await getFileDataURL(fid) : null; inner = data ? `<img src="${data}" style="max-width:100%;max-height:100%;object-fit:contain;display:block;margin:0 auto">` : ''; }
      else if (el.type === 'image') { const data = el.fileId ? await getFileDataURL(el.fileId) : null; inner = data ? `<img src="${data}" style="width:100%;height:100%;object-fit:contain;display:block">` : ''; }
      else if (el.type === 'line') inner = `<div style="width:100%;height:100%;border-top:${Number(el.lineWidth) || 2}px solid ${el.color || '#0d6b5c'}"></div>`;
      els += `<div style="${pos}">${inner}</div>`;
    }
    pagesHtml.push(`<section class="page design-page">${bg ? `<img src="${bg}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill;display:block">` : ''}${els}</section>`);
  }
  const title = `${r.projectName || '施工汇报'}-${t.name || '模板'}-${r.date || ''}`;
  const css = PRINT_BASE_CSS + `\n.page.design-page{padding:0;display:block;position:relative}\n.page.design-page img{max-width:100%}\n`;
  return { pageCount: (t.pages || []).length, html: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body><div class="print-toolbar"><strong>${esc(title)}</strong><span class="hint">在打印窗口选择“另存为 PDF”，保存后即可在微信发送。</span><span class="sp"></span><button onclick="window.print()">打印 / 另存为 PDF</button></div>${pagesHtml.join('')}<script>window.addEventListener('load', function(){ setTimeout(function(){ try { if (!(window.opener && window.opener.__skipAutoPrint)) window.print(); } catch (e) {} }, 450); }); <\/script></body></html>` };
}

/* ---------------- 上传 PDF / Word 生成模板 ---------------- */
function openTemplateUpload() {
  openModal(`${modalHead('上传 Word / PDF 当模板', '读取文件并尽量保持原版式作为底图，然后拖入填写项、照片位、签名位。', { kicker: 'IMPORT TEMPLATE' })}
    <form data-form="template-upload" autocomplete="off"><div class="modal-body"><label class="field"><span class="label">选择 Word（.docx）或 PDF 文件 *</span><input class="input" type="file" name="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required></label><div class="hint-banner" style="margin-top:12px">${icon('info')}<div>PDF 每页按原样作为背景页，可在上方叠加内容，不能直接改 PDF 原文字。<br>Word 会先进入导入预览，可改文字/表格文字，再生成模板底图；复杂版式以预览为准，必要时先在 Word/WPS 改好再上传。</div></div><div class="form-error"></div></div><div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">${icon('upload')}读取文件</button></div></form>`, 'modal-sm');
}
async function submitTemplateUploadFile(file) {
  if (!file) return;
  const n = file.name.toLowerCase();
  if (n.endsWith('.pdf')) await importPdfTemplate(file);
  else if (n.endsWith('.docx')) await openWordImportPreview(file);
  else toast('请选择 .docx 或 .pdf 文件。', 'error');
}
async function importPdfTemplate(file) {
  toast('正在读取 PDF 并生成背景页，请稍候…');
  try {
    if (!window.pdfjsLib) throw new Error('PDF 读取库未加载');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
    const data = new Uint8Array(await file.arrayBuffer()); const pdf = await pdfjsLib.getDocument({ data }).promise; const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i); const vp = page.getViewport({ scale: 1.6 }); const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(vp.width)); canvas.height = Math.max(1, Math.round(vp.height));
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png')); const meta = await storeBlob(blob, `PDF底图-${i}.png`); pages.push({ id: uid('pg'), backgroundFileId: meta.id, elements: [] });
    }
    const t = newDesignTemplate(file.name.replace(/\.pdf$/i, '') + ' - PDF 模板', pages); t.source = 'pdf'; state.templates.push(t); await saveState(); closeModal(); go('designer/' + t.id); toast(`PDF 已导入 ${pages.length} 页，可以开始拖入填写项`);
  } catch (err) { console.error(err); toast('PDF 读取失败：' + (err.message || '文件可能损坏或加密'), 'error'); }
}
async function openWordImportPreview(file) {
  wordImportState = { file, name: file.name.replace(/\.docx$/i, '') + ' - Word 模板' };
  const hostId = 'docx-preview-host';
  openModal(`${modalHead('Word 导入预览', '可以先直接点文字修改内容；确认后生成模板底图，再拖入填写项和照片框。', { kicker: 'WORD IMPORT' })}
    <div class="modal-body"><div class="docx-edit-hint">${icon('info')} 下方预览区可以直接修改文字和表格文字。复杂字体/版式以实际预览为准；如果偏差较大，建议先在 Word/WPS 改好再另存为 PDF 上传。</div><div class="import-host-wrap"><div id="${hostId}" contenteditable="false"></div></div><div class="form-error" id="word-import-error"></div></div>
    <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-secondary" data-action="close-modal">取消</button><button type="button" class="btn btn-primary" data-action="designer-word-generate">${icon('check')}生成模板页并继续设计</button></div>`, 'modal-xl', { onOpen: async (d) => {
      const host = d.querySelector('#' + hostId);
      try {
        if (!window.docx || typeof docx.renderAsync !== 'function') throw new Error('Word 读取库未加载');
        await docx.renderAsync(file, host, null, { inWrapper: true, ignoreWidth: false, ignoreHeight: false, breakPages: true });
        host.setAttribute('contenteditable', 'true');
        host.style.outline = 'none';
      } catch (err) { console.error(err); const e = d.querySelector('#word-import-error'); if (e) { e.textContent = 'Word 导入预览失败：' + (err.message || '未知错误'); e.classList.add('show'); } }
    } });
}
async function generateTemplateFromWordPreview() {
  if (!wordImportState) { toast('没有待导入的 Word 文件', 'error'); return; }
  const host = document.getElementById('docx-preview-host'); if (!host) return;
  let pages = Array.from(host.querySelectorAll('.docx-wrapper > section.docx')); if (!pages.length) pages = Array.from(host.querySelectorAll('section.docx')); if (!pages.length) pages = [host];
  if (!pages.length || pages[0].innerText.trim().length === 0) { toast('Word 还没有渲染完成，请稍后再试', 'error'); return; }
  toast('正在根据预览生成模板页，请稍候…');
  try {
    const outPages = [];
    for (let i = 0; i < pages.length; i++) {
      const c = await html2canvas(pages[i], { scale: 1.35, backgroundColor: '#ffffff', useCORS: true, logging: false });
      const blob = await new Promise((r) => c.toBlob(r, 'image/png')); const meta = await storeBlob(blob, `Word底图-${i + 1}.png`);
      outPages.push({ id: uid('pg'), backgroundFileId: meta.id, elements: [] });
    }
    const t = newDesignTemplate(wordImportState.name, outPages); t.source = 'word'; state.templates.push(t); wordImportState = null; await saveState(); closeModal(); go('designer/' + t.id); toast(`Word 已生成 ${outPages.length} 页模板，可以开始拖入填写项`);
  } catch (err) { console.error(err); toast('生成模板页失败：' + (err.message || '未知错误'), 'error'); }
}

/* 导出供其他脚本使用 */
window.REPORT = { getReport, calcFlowStates, collectReportForm, createReportFromTemplate };
