const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');
const photos = require('../../utils/photos');
const reportExport = require('../../utils/report-export');

function basicFrom(r) {
  return {
    projectName: r.projectName || '', date: r.date || core.todayStr(), reportNo: r.reportNo || '', versionLabel: r.versionLabel || '第 1 版',
    room: r.room || '', model: r.model || '', team: r.team || '', recorder: r.recorder || '',
    statusLabel: r.status === 'exported' ? '已导出' : '草稿', statusTone: r.status === 'exported' ? 'green' : 'amber',
  };
}
function ensureStepEntry(r, step) {
  if (!r.stepEntries) r.stepEntries = {};
  if (!r.stepEntries[step.id]) r.stepEntries[step.id] = { work: step.work || '', notes: step.notes || '', photos: [] };
  if (!Array.isArray(r.stepEntries[step.id].photos)) r.stepEntries[step.id].photos = [];
  return r.stepEntries[step.id];
}
function buildPreviewPages(state, r) {
  core.normalizeDesignReport(r);
  const t = r.templateSnapshot || {};
  return (t.pages || []).map((p, pageIndex) => {
    const elements = [];
    for (const el of (p.elements || [])) {
      const style = `left:${el.x}%;top:${el.y}%;width:${el.w}%;height:${el.h}%;overflow:hidden;box-sizing:border-box;line-height:1.35;`;
      let item = { id: el.id };
      if (el.type === 'text' || el.type === 'field') {
        const size = Number(el.fontSize) || 16;
        const textStyle = `font-size:${size}px;font-weight:${el.bold ? 700 : 400};color:${el.color || '#14211e'};text-align:${el.align || 'left'};width:100%;white-space:pre-wrap;word-break:break-word;display:block;`;
        if (el.type === 'text') item = { ...item, kind: 'text', content: el.text || '', textStyle, style };
        else { const value = r.values[el.id] || ''; item = { ...item, kind: 'field', content: value || (el.label || '填写项'), empty: !value, textStyle, style }; }
      } else if (el.type === 'photo') {
        const ph = core.getPhoto(state, r.photos[el.id]); const path = ph ? store.filePath(ph.fileId) : '';
        item = path ? { ...item, kind: 'image', imageMode: 'aspectFill', imagePath: path, style } : { ...item, kind: 'placeholder', content: el.label || '照片', style };
      } else if (el.type === 'signature') {
        const fid = r.signatures[el.id]; const path = fid ? store.filePath(fid) : '';
        item = path ? { ...item, kind: 'image', imageMode: 'aspectFit', imagePath: path, style } : { ...item, kind: 'placeholder', content: el.label || '签名', style };
      } else if (el.type === 'image') {
        const path = el.fileId ? store.filePath(el.fileId) : '';
        item = path ? { ...item, kind: 'image', imageMode: 'aspectFit', imagePath: path, style } : { ...item, kind: 'none', style };
      } else if (el.type === 'line') {
        item = { ...item, kind: 'line', lineStyle: `border-top:${Number(el.lineWidth) || 2}px solid ${el.color || '#0d6b5c'};height:100%;width:100%;`, style };
      }
      elements.push(item);
    }
    return { id: p.id || `page_${pageIndex}`, pageNo: pageIndex + 1, bgPath: p.backgroundFileId ? store.filePath(p.backgroundFileId) : '', elements };
  });
}
function buildDesignBlocks(state, r) {
  core.normalizeDesignReport(r);
  const t = r.templateSnapshot || {};
  return (t.pages || []).map((p, pi) => {
    const items = [];
    for (const el of (p.elements || [])) {
      if (el.type === 'field') {
        const inputType = el.inputType || 'text'; const value = r.values[el.id] || '';
        items.push({ id: el.id, type: 'field', label: el.label || '填写项', value, controlType: inputType === 'textarea' ? 'textarea' : inputType === 'date' ? 'date' : inputType === 'number' ? 'number' : 'text', placeholder: el.placeholder || '', keyboardType: inputType === 'number' ? 'digit' : 'text' });
      } else if (el.type === 'photo') {
        const ph = core.getPhoto(state, r.photos[el.id]); items.push({ id: el.id, type: 'photo', label: el.label || '照片', path: ph ? store.filePath(ph.fileId) : '', hasPhoto: !!ph });
      } else if (el.type === 'signature') {
        const fid = r.signatures[el.id]; items.push({ id: el.id, type: 'signature', label: el.label || '签名', path: fid ? store.filePath(fid) : '', hasSig: !!fid });
      }
    }
    return { id: p.id || `page_${pi}`, pageNo: pi + 1, items };
  });
}

module.exports = {
  data: {
    id: '', type: 'daily', notFound: false, basic: basicFrom({}), labels: {}, templateName: '', templateId: '', stepCount: 0,
    projectNames: ['不关联项目'], projectIndex: 0, employeeNames: [],
    stepOptions: [], selectedSteps: [], stepViews: [], otherWorks: [], plans: [], signatures: [], flow: [],
    designBlocks: [], previewPages: [], employeeAssignable: [],
  },
  onLoad(options) {
    const id = options.id || ''; const state = store.getState(); const r = core.getReport(state, id);
    if (!r) { this.setData({ id, notFound: true }); return; }
    core.normalizeReportShape(r); if (r.type === 'design') core.normalizeDesignReport(r);
    this.setData({ id, type: r.type });
    wx.setNavigationBarTitle({ title: r.type === 'daily' ? '编辑施工汇报' : '填写施工汇报' });
    this.refreshAll();
  },
  onShow() {
    if (!this.data.id || this.data.notFound) return;
    store.flushSave();
    const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) { this.setData({ notFound: true }); return; }
    this.setData({ type: r.type }); this.refreshAll();
  },
  onHide() { try { store.flushSave(); } catch (e) {} },
  onUnload() { try { store.flushSave(); } catch (e) {} },
  refreshAll() {
    const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) { this.setData({ notFound: true }); return; }
    const projectNames = ['不关联项目', ...state.projects.map((p) => p.name)];
    let pi = 0; if (r.projectId) { const i = state.projects.findIndex((p) => p.id === r.projectId); pi = i >= 0 ? i + 1 : 0; }
    this.setData({
      type: r.type, basic: basicFrom(r), projectNames, projectIndex: pi,
      employeeNames: core.activeEmployees(state).map((e) => e.name).filter(Boolean),
    });
    if (r.type === 'daily') this.refreshDaily(); else this.refreshDesign();
  },
  refreshDaily() {
    const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return;
    core.normalizeReportShape(r); const t = r.templateSnapshot || {}; const steps = t.steps || []; const selected = r.selectedSteps || [];
    const stepOptions = steps.map((s, i) => ({ id: s.id, num: core.pad2(i + 1), name: s.name, checked: selected.includes(s.id) }));
    const stepViews = steps.filter((s) => selected.includes(s.id)).map((s) => {
      const i = steps.findIndex((x) => x.id === s.id); const entry = ensureStepEntry(r, s);
      const photoViews = (entry.photos || []).map((pid) => core.getPhoto(state, pid)).filter(Boolean).map((ph) => ({ id: ph.id, path: store.filePath(ph.fileId) }));
      return { id: s.id, num: core.pad2(i + 1), name: s.name, work: entry.work || '', notes: entry.notes || '', photos: photoViews };
    });
    const signatures = (r.signatures || []).map((sig, i) => ({ label: sig.label || (t.signatureLabels || [])[i] || '签字', signer: sig.signer || '', date: sig.date || r.date || core.todayStr(), path: sig.signatureFileId ? store.filePath(sig.signatureFileId) : '', hasImage: !!sig.signatureFileId }));
    const flow = core.calcFlowStates(state, r).map((f, i) => { const s = steps.find((x) => x.id === f.id); return { id: f.id, num: core.pad2(i + 1), name: (s && s.name) || '', photos: f.photos || 0, state: f.state, stateLabel: f.state === 'today' ? '今日施工' : f.state === 'done' ? '已完成' : '待施工' }; });
    const labels = { projectName: (t.infoLabels && t.infoLabels.projectName) || '项目名称', room: (t.infoLabels && t.infoLabels.room) || '房号/楼号', model: (t.infoLabels && t.infoLabels.model) || '安装机型', team: (t.infoLabels && t.infoLabels.team) || '安装班组', recorder: (t.infoLabels && t.infoLabels.recorder) || '记录人', date: (t.infoLabels && t.infoLabels.date) || '施工日期' };
    this.setData({
      templateName: t.name || '', templateId: t.id || r.templateId || '', stepCount: steps.length, labels,
      stepOptions, selectedSteps: selected.slice(), stepViews, otherWorks: (r.otherWorks || []).slice(), plans: (r.plans || []).slice(), signatures, flow,
    });
  },
  refreshDesign() {
    const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return; core.normalizeDesignReport(r);
    this.setData({ templateName: (r.templateSnapshot && r.templateSnapshot.name) || '', designBlocks: buildDesignBlocks(state, r), previewPages: buildPreviewPages(state, r) });
  },
  refreshDesignPreview() {
    const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return;
    this.setData({ previewPages: buildPreviewPages(state, r) });
  },

  /* 基本信息 */
  goBack() { store.flushSave(); const pages = getCurrentPages(); if (pages.length > 1) wx.navigateBack(); else wx.redirectTo({ url: '/pages/reports/reports' }); },
  onBasicInput(e) {
    const field = e.currentTarget.dataset.field; const r = core.getReport(store.getState(), this.data.id); if (!r) return;
    r[field] = e.detail.value; r.updatedAt = core.nowISO(); this.setData({ [`basic.${field}`]: e.detail.value }); store.saveSoon();
  },
  onBasicDate(e) {
    const field = e.currentTarget.dataset.field; const r = core.getReport(store.getState(), this.data.id); if (!r) return;
    r[field] = e.detail.value; r.updatedAt = core.nowISO(); this.setData({ [`basic.${field}`]: e.detail.value }); store.saveSoon();
  },
  pickBasic(e) { const { field, value } = e.currentTarget.dataset; const r = core.getReport(store.getState(), this.data.id); if (!r) return; r[field] = value; r.updatedAt = core.nowISO(); this.setData({ [`basic.${field}`]: value }); store.saveSoon(); },
  onProjectChange(e) {
    const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return;
    const i = Number(e.detail.value) || 0; const p = i ? state.projects[i - 1] : null;
    r.projectId = p ? p.id : null; if (p && !r.projectName) { r.projectName = p.name; this.setData({ 'basic.projectName': p.name }); }
    r.updatedAt = core.nowISO(); this.setData({ projectIndex: i }); store.flushSave();
    if (r.type === 'daily') this.refreshDaily();
  },
  save() { const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.updatedAt = core.nowISO(); store.flushSave(); ui.toast('施工汇报已保存'); },
  async exportPdf() {
    const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.updatedAt = core.nowISO(); store.flushSave();
    ui.loading('正在生成 PDF…');
    try { const res = await reportExport.exportReportPdf(r.id); ui.hideLoading(); this.refreshAll(); ui.toast(`PDF 已生成（共 ${res.pageCount} 页）`); await ui.openDocument(res.filePath, 'pdf'); }
    catch (err) { ui.hideLoading(); console.error(err); ui.toast('导出失败：' + ((err && err.message) || '未知错误')); }
  },

  /* 固定施工日志 */
  onStepsChange(e) {
    const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return; core.normalizeReportShape(r);
    const ids = e.detail.value || []; r.selectedSteps = ids;
    for (const sid of ids) { const s = (r.templateSnapshot.steps || []).find((x) => x.id === sid); if (s) ensureStepEntry(r, s); }
    r.updatedAt = core.nowISO(); store.flushSave(); this.refreshDaily();
  },
  onStepInput(e) {
    const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return; const sid = e.currentTarget.dataset.stepId; const field = e.currentTarget.dataset.field;
    const s = (r.templateSnapshot.steps || []).find((x) => x.id === sid); if (!s) return; const entry = ensureStepEntry(r, s); entry[field] = e.detail.value; r.updatedAt = core.nowISO(); store.saveSoon();
  },
  onOtherInput(e) { const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.otherWorks[Number(e.currentTarget.dataset.index)] = e.detail.value; r.updatedAt = core.nowISO(); store.saveSoon(); },
  onPlanInput(e) { const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.plans[Number(e.currentTarget.dataset.index)] = e.detail.value; r.updatedAt = core.nowISO(); store.saveSoon(); },
  addOther() { const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.otherWorks.push(''); r.updatedAt = core.nowISO(); store.flushSave(); this.setData({ otherWorks: r.otherWorks.slice() }); },
  removeOther(e) { const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.otherWorks.splice(Number(e.currentTarget.dataset.index), 1); r.updatedAt = core.nowISO(); store.flushSave(); this.setData({ otherWorks: r.otherWorks.slice() }); },
  addPlan() { const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.plans.push(''); r.updatedAt = core.nowISO(); store.flushSave(); this.setData({ plans: r.plans.slice() }); },
  removePlan(e) { const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.plans.splice(Number(e.currentTarget.dataset.index), 1); r.updatedAt = core.nowISO(); store.flushSave(); this.setData({ plans: r.plans.slice() }); },
  onSignerInput(e) { const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.signatures[Number(e.currentTarget.dataset.index)].signer = e.detail.value; r.updatedAt = core.nowISO(); store.saveSoon(); },
  onSigDate(e) { const r = core.getReport(store.getState(), this.data.id); if (!r) return; const i = Number(e.currentTarget.dataset.index); r.signatures[i].date = e.detail.value; r.updatedAt = core.nowISO(); this.setData({ [`signatures[${i}].date`]: e.detail.value }); store.saveSoon(); },
  openSigPad(e) { store.flushSave(); wx.navigateTo({ url: `/pages/signature/signature?reportId=${this.data.id}&index=${e.currentTarget.dataset.index}` }); },
  async uploadSig(e) {
    const i = Number(e.currentTarget.dataset.index); const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return;
    const file = await ui.chooseOneImage(['album', 'camera']); if (!file) return;
    const meta = store.saveTempFile(file.path, `签名图片-${Date.now()}.jpg`, 'image/jpeg', file.size || 0); r.signatures[i].signatureFileId = meta.id; r.updatedAt = core.nowISO(); store.flushSave(); this.refreshDaily(); ui.toast('签名图片已更新');
  },
  removeSig(e) { const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.signatures[Number(e.currentTarget.dataset.index)].signatureFileId = null; r.updatedAt = core.nowISO(); store.flushSave(); this.refreshDaily(); ui.toast('已移除签名'); },
  previewStepPhoto(e) {
    const id = e.currentTarget.dataset.photoId; const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return;
    let urls = []; for (const sid of (r.selectedSteps || [])) { const entry = r.stepEntries && r.stepEntries[sid]; for (const pid of (entry && entry.photos) || []) { const ph = core.getPhoto(state, pid); if (ph) urls.push(store.filePath(ph.fileId)); } }
    const ph = core.getPhoto(state, id); if (ph) ui.previewImages(urls, store.filePath(ph.fileId));
  },
  async removeStepPhoto(e) {
    const pid = e.currentTarget.dataset.photoId; const ok = await ui.confirm('确认从这份施工汇报的这道工序中移除这张照片吗？\n\n照片会同时从今日施工和项目现场照片中删除。', { title: '移除照片', confirmText: '移除照片', danger: true }); if (!ok) return;
    await photos.deletePhotoRecord(pid); store.flushSave(); this.refreshDaily(); ui.toast('照片已移除');
  },
  async uploadStepPhotos(e) {
    const sid = e.currentTarget.dataset.stepId; const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return;
    const step = (r.templateSnapshot.steps || []).find((s) => s.id === sid); const files = await ui.chooseImages({ count: 9, sourceType: ['album', 'camera'] }); if (!files.length) return;
    store.flushSave(); const n = await photos.saveUploadedPhotos(files, { reportId: r.id, stepId: sid, stepName: step ? `${core.stepNumber(r.templateSnapshot, sid)} ${step.name}` : '', projectId: r.projectId || null, date: r.date || core.todayStr() });
    this.refreshDaily(); if (n > 0) ui.toast(`已上传 ${n} 张照片并加入这道工序`);
  },
  openStepCamera(e) {
    const sid = e.currentTarget.dataset.stepId; const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return; const step = (r.templateSnapshot.steps || []).find((s) => s.id === sid);
    store.flushSave(); wx.navigateTo({ url: `/pages/camera/camera?reportId=${encodeURIComponent(r.id)}&stepId=${encodeURIComponent(sid)}&stepName=${encodeURIComponent(step ? `${core.stepNumber(r.templateSnapshot, sid)} ${step.name}` : '')}&projectId=${encodeURIComponent(r.projectId || '')}&date=${encodeURIComponent(r.date || core.todayStr())}` });
  },

  /* 自由设计汇报 */
  onDesignFieldInput(e) { const elId = e.currentTarget.dataset.elId; const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.values[elId] = e.detail.value; r.updatedAt = core.nowISO(); store.saveSoon(); this.refreshDesignPreview(); },
  onDesignDateField(e) { const elId = e.currentTarget.dataset.elId; const r = core.getReport(store.getState(), this.data.id); if (!r) return; r.values[elId] = e.detail.value; r.updatedAt = core.nowISO(); store.flushSave(); this.refreshDesign(); },
  async designUploadPhoto(e) {
    const elId = e.currentTarget.dataset.elId; const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return;
    const el = core.findDesignEl(r, elId); const file = await ui.chooseOneImage(['album', 'camera']); if (!file) return;
    const oldPid = r.photos[elId] || null; store.flushSave();
    const n = await photos.saveUploadedPhotos([file], { reportId: r.id, stepId: elId, stepName: (el && el.label) || '照片', projectId: r.projectId || null, date: r.date || core.todayStr() }); if (!n) return;
    const newPh = state.photos.filter((p) => p.reportId === r.id && p.stepId === elId && p.id !== oldPid).sort((a, b) => String(b.takenAt || '').localeCompare(String(a.takenAt || '')))[0];
    const fresh = core.getReport(state, this.data.id);
    if (oldPid && newPh && oldPid !== newPh.id) await photos.deletePhotoRecord(oldPid);
    fresh.photos[elId] = newPh ? newPh.id : null; fresh.updatedAt = core.nowISO(); store.flushSave(); this.refreshDesign(); ui.toast('照片已更新');
  },
  async designRemovePhoto(e) {
    const elId = e.currentTarget.dataset.elId; const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return;
    const oldPid = r.photos[elId]; const ok = await ui.confirm('确认移除这个照片位里的照片吗？\n\n照片会同时从今日施工和项目现场照片中删除。', { title: '移除照片', confirmText: '移除照片', danger: true }); if (!ok) return;
    if (oldPid) await photos.deletePhotoRecord(oldPid); const fresh = core.getReport(state, this.data.id); fresh.photos[elId] = null; fresh.updatedAt = core.nowISO(); store.flushSave(); this.refreshDesign(); ui.toast('照片已移除');
  },
  designSignPad(e) { store.flushSave(); wx.navigateTo({ url: `/pages/signature/signature?reportId=${this.data.id}&elId=${e.currentTarget.dataset.elId}` }); },
  async designSignUpload(e) {
    const elId = e.currentTarget.dataset.elId; const state = store.getState(); const r = core.getReport(state, this.data.id); if (!r) return;
    const file = await ui.chooseOneImage(['album', 'camera']); if (!file) return; core.normalizeDesignReport(r);
    const meta = store.saveTempFile(file.path, `签名图片-${Date.now()}.jpg`, 'image/jpeg', file.size || 0); r.signatures[elId] = meta.id; r.updatedAt = core.nowISO(); store.flushSave(); this.refreshDesign(); ui.toast('签名图片已保存');
  },
  designSignRemove(e) { const elId = e.currentTarget.dataset.elId; const r = core.getReport(store.getState(), this.data.id); if (!r) return; if (r.signatures) delete r.signatures[elId]; r.updatedAt = core.nowISO(); store.flushSave(); this.refreshDesign(); ui.toast('已移除签名'); },
};
