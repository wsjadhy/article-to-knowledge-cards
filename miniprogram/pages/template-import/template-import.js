const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

Page(require('../../utils/themed-page')({
  data: { serviceUrl: '', file: null, busy: false, progressText: '', error: '', pageCount: 0 },
  onShow() { const state = store.getState(); this.setData({ serviceUrl: String(state.meta.templateServiceUrl || '').trim() }); },
  goSettings() { wx.redirectTo({ url: '/pages/settings/settings' }); },
  async chooseFile() {
    const files = await ui.chooseFiles(1, ['pdf', 'docx']); if (!files.length) return;
    const f = files[0]; const name = String(f.name || ''); const ok = /\.(pdf|docx)$/i.test(name);
    if (!ok) { this.setData({ error: '请选择 .pdf 或 .docx 文件。', file: null }); return; }
    if ((Number(f.size) || 0) > 80 * 1024 * 1024) { this.setData({ error: '文件超过 80 MB，请先在 Word / WPS 中压缩或拆分后再上传。', file: null }); return; }
    this.setData({ file: { path: f.path, name, size: f.size || 0, sizeText: core.fmtFileSize(f.size || 0), type: f.type || '' }, error: '', pageCount: 0 });
  },
  uploadConvert(file, baseUrl, filename) {
    return new Promise((resolve, reject) => {
      wx.uploadFile({
        url: `${baseUrl}/convert?filename=${encodeURIComponent(filename)}`, filePath: file.path, name: 'file',
        formData: { filename }, timeout: 180000,
        success: (res) => {
          let data = null; try { data = JSON.parse(res.data || '{}'); } catch (e) { reject(new Error('转换服务返回内容无法识别')); return; }
          if (res.statusCode >= 200 && res.statusCode < 300 && data.ok && Array.isArray(data.pages) && data.pages.length) resolve(data);
          else reject(new Error(data.error || `模板转换失败（HTTP ${res.statusCode}）`));
        }, fail: (err) => reject(new Error((err && err.errMsg) || '无法连接模板转换服务')),
      });
    });
  },
  async convert() {
    const f = this.data.file; if (!f) { this.setData({ error: '请先选择 Word 或 PDF 文件。' }); return; }
    const base = String(this.data.serviceUrl || '').trim().replace(/\/+$/, '');
    if (!base) { this.setData({ error: '还没有配置“模板导入服务地址”。请先到数据与设置中填写，或参考工程里的 tools/template-service 部署说明。' }); return; }
    if (!/^https?:\/\//i.test(base)) { this.setData({ error: '模板导入服务地址需要以 https:// 或 http:// 开头。' }); return; }
    if (this.data.busy) return;
    this.setData({ busy: true, error: '', pageCount: 0 }); ui.loading('正在转换文档页面…');
    try {
      const data = await this.uploadConvert(f, base, f.name);
      if (data.pages.length > 30) throw new Error('文档页数超过 30 页，请拆分后再导入');
      const pages = [];
      for (let i = 0; i < data.pages.length; i++) {
        const pg = data.pages[i]; if (!pg || !pg.image) throw new Error(`第 ${i + 1} 页转换结果为空`);
        const meta = store.saveBase64(String(pg.image).replace(/^data:image\/[a-zA-Z]+;base64,/, ''), `${f.name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'Word'}底图-${i + 1}.jpg`, 'image/jpeg', store.FILES_DIR, true);
        pages.push({ id: core.uid('pg'), backgroundFileId: meta.id, elements: [] });
      }
      const source = f.name.toLowerCase().endsWith('.pdf') ? 'pdf' : 'word';
      const t = core.newDesignTemplate(f.name.replace(/\.(pdf|docx)$/i, '') + (source === 'pdf' ? ' - PDF 模板' : ' - Word 模板'), pages);
      t.source = source; store.getState().templates.push(t); store.flushSave(); ui.hideLoading(); this.setData({ busy: false, pageCount: pages.length }); ui.toast(`已生成 ${pages.length} 页模板`);
      setTimeout(() => wx.redirectTo({ url: `/pages/designer/designer?id=${t.id}` }), 450);
    } catch (err) { ui.hideLoading(); this.setData({ busy: false, error: (err && err.message) || '转换失败，请检查服务地址和网络' }); console.error(err); }
  },
}));
