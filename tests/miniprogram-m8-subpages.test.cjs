/* M8：施工汇报/模板、今日施工、考勤、设置子页退出旧壳并完成暖色换肤；业务回归标记保留 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
for (const sub of ['reports', 'attendance', 'today', 'settings']) {
  const wxml = fs.readFileSync(path.join(MP, `pages/${sub}/${sub}.wxml`), 'utf8');
  const json = JSON.parse(fs.readFileSync(path.join(MP, `pages/${sub}/${sub}.json`), 'utf8'));
  assert.ok(!wxml.includes('<app-shell') && !JSON.stringify(json.usingComponents || {}).includes('app-shell'), sub + ' 仍挂载旧 app-shell');
  assert.ok(/<view class="page[^>]*>/.test(wxml) || wxml.includes('class="page'), sub + ' 缺少暖色页面根容器');
  assert.ok(wxml.includes('<button') && wxml.includes('hover-class="press-down"'), sub + ' 主要按钮缺少按压反馈');
}
const reportsJs = fs.readFileSync(path.join(MP, 'pages/reports/reports.js'), 'utf8') + '\n' + fs.readFileSync(path.join(MP, 'pages/reports/reports.config.js'), 'utf8'); const reportsW = fs.readFileSync(path.join(MP, 'pages/reports/reports.wxml'), 'utf8');
assert.ok(reportsW.includes('pull-refresh') && reportsW.includes('stagger-item') && reportsJs.includes('...pull.methods') && reportsJs.includes('stagger.playStagger(this)'));
assert.ok(reportsJs.includes('reportExport') && reportsW.includes('导出 PDF') && reportsW.includes('模板库') && reportsW.includes('新建施工汇报'));
for (const f of ['pages/reports/reports.js', 'pages/reports/reports.wxml', 'pages/report-edit/report-edit.js', 'pages/report-edit/report-edit.wxml', 'pages/template-picker/template-picker.wxml', 'pages/templates/templates.wxml', 'pages/template-daily-form/template-daily-form.wxml', 'pages/template-import/template-import.wxml', 'pages/designer/designer.wxml', 'pages/attendance/attendance.wxml', 'pages/employee-form/employee-form.wxml', 'pages/today/today.wxml', 'pages/photo-detail/photo-detail.wxml', 'pages/camera/camera.wxml', 'pages/signature/signature.wxml', 'pages/settings/settings.wxml']) assert.ok(fs.existsSync(path.join(MP, f)), '业务子页缺失：' + f);
const markers = {
  'pages/report-edit/report-edit.wxml': ['今日施工工序', '其它工作', '明日计划', '签字确认', '导出 PDF', 'onStepsChange', 'onStepInput', 'openStepCamera', 'uploadStepPhotos', 'openSigPad', 'uploadSig'],
  'pages/templates/templates.wxml': ['新建空白模板', '上传 Word / PDF', '使用此模板', '复制', '删除'],
  'pages/designer/designer.wxml': ['添加元素', '文本', '填写项', '照片位', '签名位', '图片', '分隔线', '添加页面', 'A4 画布'] ,
  'pages/attendance/attendance.wxml': ['每日打卡', '月度汇总', '员工名单', '上班打卡', '下班打卡', '请假 / 休息 / 缺勤', '总工时'],
  'pages/today/today.wxml': ['今日施工', '现场拍照', '下载原图', '删除'],
  'pages/camera/camera.wxml': ['拍摄地址', '水印文字预览', '保存带水印照片', '已有照片直接保存'],
  'pages/settings/settings.wxml': ['基本设置', '选项管理', '数据与备份', '导出完整备份', '从备份恢复', '载入示例数据', '清空所有数据', '模板导入服务'],
};
for (const [file, list] of Object.entries(markers)) { const s = fs.readFileSync(path.join(MP, file), 'utf8'); for (const k of list) assert.ok(s.includes(k), `${file} 缺少业务功能标记：${k}`); }
// 业务逻辑必须保留：PDF 导出、模板保存、月统计、水印、拍照记录、备份函数
for (const [f, list] of Object.entries({
  'pages/report-edit/report-edit.js': ['exportPdf', 'reportExport.exportReportPdf', 'designUploadPhoto', 'designSignPad', 'onStepsChange', 'onSigDate'],
  'pages/reports/reports.js': ['deleteReport', 'exportPdf', 'openReport'],
  'pages/designer/designer.js': ['addElement', 'onElStart', 'onElMove', 'onNumberProp', 'finish'],
  'pages/attendance/attendance.js': ['clock', 'onTime', 'onLeave', 'toggleEmployee', 'goSettings'],
  'pages/today/today.js': ['openCamera', 'downloadPhoto', 'deletePhoto'],
  'pages/camera/camera.js': ['watermarkOnPage', 'photos.saveCameraPhoto', 'photos.saveUploadedPhotos', 'saveShot'],
  'pages/settings/settings.js': ['saveBasic', 'saveOptions', 'exportBackup', 'importBackup', 'seedSample', 'clearAll'],
})) { let s = fs.readFileSync(path.join(MP, f), 'utf8'); const cfg = path.join(MP, f.replace(/\.js$/, '.config.js')); if (fs.existsSync(cfg)) s += '\n' + fs.readFileSync(cfg, 'utf8'); for (const k of list) assert.ok(s.includes(k), `${f} 缺少业务函数：${k}`); }
// 全站 wxss 不残留旧后台色
for (const f of fs.readdirSync(path.join(MP, 'pages')).flatMap((d) => fs.existsSync(path.join(MP, 'pages', d, d + '.wxss')) ? [path.join(MP, 'pages', d, d + '.wxss')] : [])) {
  const s = fs.readFileSync(f, 'utf8').toLowerCase(); for (const old of ['#0d6b5c', '#15463d', '#0e332c', '#123e36']) assert.ok(!s.includes(old), path.basename(f) + ' 仍含旧后台色 ' + old);
}
console.log('M8 测试通过：四个二级业务入口已去旧壳并统一暖色；汇报/模板/设计器、今日施工、考勤、设置的功能标记与关键函数保留。');
