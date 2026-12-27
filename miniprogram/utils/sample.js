/* 公司工作台 · 小程序示例数据（不含阅读模块） */
'use strict';

const store = require('./store');
const core = require('./core');
const photos = require('./photos');
const SAMPLE_IMAGES = require('./sample-data');

function seedSampleData() {
  store.clearAllData();
  const s = store.getState(); const now = core.nowISO(); const today = core.todayStr();
  s.settings.announcement = '2026年工程产品指导手册已上传，欢迎查阅'; s.meta.lastAddress = '锦江上院 15-3-102';
  s.projects.push({ id: 'p_demo1', name: '锦江上院 15-3-102', ownerName: '李女士', ownerPhone: '13800001234', productType: '家用电梯', productionStatus: '生产中', orderDate: core.shiftDate(today, -12), factoryDeliveryDate: core.shiftDate(today, 5), status: '进行中', salesOwner: '张三', progress: 45, note: '示例项目', createdAt: now, updatedAt: now });
  s.projects.push({ id: 'p_demo2', name: '海棠湾天窗改造', ownerName: '王先生', ownerPhone: '13911112222', productType: '天窗', productionStatus: '未排产', status: '跟进中', salesOwner: '李四', progress: 10, note: '示例项目', createdAt: now, updatedAt: now });
  s.customers.push({ id: 'c_demo1', seq: 1, regDate: core.shiftDate(today, -3), source: '老客户介绍', name: '李女士', contact: '13800001234', address: '锦江上院 15-3-102', category: '家用电梯', followUp: '已上门测量，等待报价确认。', deal: '否', contactPerson1: '张三', contactPerson2: '', contactPerson3: '', note: '示例客户', createdAt: now, updatedAt: now });
  s.customers.push({ id: 'c_demo2', seq: 2, regDate: core.shiftDate(today, -9), source: '线上咨询', name: '陈先生', contact: '13922223333', address: '海棠湾 8 栋', category: '天窗', followUp: '已成交，预计下周进场。', deal: '是', contactPerson1: '李四', contactPerson2: '', contactPerson3: '', note: '示例客户', createdAt: now, updatedAt: now });
  s.employees = [{ id: 'e_demo1', name: '张三', role: '安装一组', active: true, createdAt: now }, { id: 'e_demo2', name: '李四', role: '销售', active: true, createdAt: now }, { id: 'e_demo3', name: '王五', role: '客服', active: true, createdAt: now }];
  s.attendance[today] = { e_demo1: { in: '08:22', out: '', leave: '', note: '' }, e_demo2: { in: '08:35', out: '', leave: '', note: '' }, e_demo3: { in: '', out: '', leave: '请假', note: '' } };
  const img1 = store.saveBase64(SAMPLE_IMAGES.SAMPLE_PHOTO_1, '示例-现场照片.jpg', 'image/jpeg', store.FILES_DIR, true);
  const img2 = store.saveBase64(SAMPLE_IMAGES.SAMPLE_PHOTO_2, '示例-检查照片.jpg', 'image/jpeg', store.FILES_DIR, true);
  const cover = store.saveBase64(SAMPLE_IMAGES.SAMPLE_COVER, '示例-资料封面.jpg', 'image/jpeg', store.FILES_DIR, true);
  s.knowledge.push({ id: 'k_demo1', title: '产品指导手册 - 家居', category: '产品介绍', tags: ['产品指导手册'], pinned: true, applicable: '家居系列', body: '示例资料：介绍产品选型、使用场景和维护要点。', coverFileId: cover.id, attachments: [cover.id], favorite: false, createdAt: now, updatedAt: now });
  s.knowledge.push({ id: 'k_demo2', title: '窗户简易遥控器使用说明', category: '施工安装', tags: ['施工安装说明'], pinned: false, applicable: '天幕系列窗户', body: '示例资料：配对方法、按键说明与常见问题。', coverFileId: null, attachments: [], favorite: false, createdAt: now, updatedAt: now });
  const ph1 = photos.addPhotoRecord({ fileId: img1.id, projectId: 'p_demo1', date: today, takenAt: now, address: '锦江上院 15-3-102', team: s.settings.teamName, source: 'upload' });
  const ph2 = photos.addPhotoRecord({ fileId: img2.id, projectId: 'p_demo1', date: today, takenAt: now, address: '锦江上院 15-3-102', team: s.settings.teamName, source: 'upload' });
  const tpl = s.templates[0]; const snap = core.deepClone(tpl); delete snap.isBuiltin; const rid = core.uid('r');
  s.reports.push({ id: rid, type: 'daily', templateId: tpl.id, templateSnapshot: snap, date: today, projectId: 'p_demo1', projectName: '锦江上院 15-3-102', room: '15-3-102', model: 'KONE MonoSpace Home', team: '安装一组', recorder: '张三', reportNo: `AZ-${today.replace(/-/g, '')}-01`, versionLabel: '第 1 版', selectedSteps: ['s02'], stepEntries: { s02: { work: '卸货、开箱，部件清点完毕。', notes: '部件有序摆放，现场成品保护到位。', photos: [ph1.id, ph2.id] } }, otherWorks: ['现场清理'], plans: ['继续安装轨道'], signatures: (snap.signatureLabels || []).map((label) => ({ label, signer: '', date: today, signatureFileId: null })), status: 'draft', createdAt: now, updatedAt: now, exportedAt: null });
  ph1.reportId = rid; ph1.stepId = 's02'; ph1.stepName = '02 开箱'; ph2.reportId = rid; ph2.stepId = 's02'; ph2.stepName = '02 开箱';
  store.flushSave();
  return s;
}
module.exports = { seedSampleData };
