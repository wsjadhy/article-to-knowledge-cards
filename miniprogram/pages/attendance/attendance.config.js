const store = require('../../utils/store');
const core = require('../../utils/core');
const ui = require('../../utils/ui');

module.exports = {
  data: {
    wide: false, tab: 'daily', date: '', month: '', weekday: '', dateCN: '',
    stats: {}, rows: [], leaveChoices: ['—', ...core.LEAVE_OPTIONS], monthlyRows: [], employees: [], employeeCount: 0, employeesActive: 0,
    workStart: '', workEnd: '',
  },
  onLoad(options) {
    if (options && options.tab && ['daily', 'monthly', 'employees'].includes(options.tab)) this.setData({ tab: options.tab });
  },
  onShow() {
    store.flushSave();
    this.setData({ wide: ui.isWide(), date: this.data.date || core.todayStr(), month: this.data.month || core.currentMonth() });
    this.refresh();
    const shell = this.selectComponent('#shell'); if (shell) shell.refresh();
  },
  onResize(res) { this.setData({ wide: ui.isWide(res.size.windowWidth) }); },
  refresh() {
    const state = store.getState(); const date = this.data.date || core.todayStr(); const month = this.data.month || core.currentMonth();
    const emps = core.activeEmployees(state); const day = state.attendance[date] || {}; const leave = core.LEAVE_OPTIONS;
    const present = emps.filter((e) => day[e.id] && day[e.id].in && !leave.includes(day[e.id].leave)).length;
    const onLeave = emps.filter((e) => leave.includes(day[e.id] && day[e.id].leave)).length;
    const notClocked = emps.filter((e) => !(day[e.id] && day[e.id].in) && !(day[e.id] && day[e.id].out) && !(day[e.id] && day[e.id].leave)).length;
    const rows = emps.map((e) => {
      const rec = day[e.id] || { in: '', out: '', leave: '', note: '' };
      const st = core.attendanceCalc(day[e.id] || null, state.settings);
      return { empId: e.id, name: e.name, role: e.role || '', initial: core.firstChar(e.name), in: rec.in || '', out: rec.out || '', leave: rec.leave || '', note: rec.note || '', leaveIndex: rec.leave ? leave.indexOf(rec.leave) + 1 : 0, statusLabel: st.label, statusTone: st.tone };
    });
    const monthlyRows = core.monthlyStats(state, month).map((st) => ({ empId: st.emp.id, name: st.emp.name, initial: core.firstChar(st.emp.name), active: st.emp.active !== false, attendance: st.attendance, late: st.late, early: st.early, leave: st.leave, rest: st.rest, absent: st.absent, hours: core.minutesToHoursText(st.minutes) }));
    const employees = state.employees.slice().sort((a, b) => (a.active === false) - (b.active === false) || String(a.name).localeCompare(String(b.name), 'zh-CN')).map((e) => ({ id: e.id, name: e.name, role: e.role || '', active: e.active !== false, initial: core.firstChar(e.name), statusLabel: e.active === false ? '停用' : '在职', statusTone: e.active === false ? 'plain' : 'green' }));
    this.setData({
      date, month, weekday: core.weekdayCN(date), dateCN: core.fmtDateCN(date), workStart: state.settings.workStart, workEnd: state.settings.workEnd,
      stats: { employees: emps.length, present, notClocked, onLeave }, rows, monthlyRows, employees,
      employeeCount: state.employees.length, employeesActive: emps.length,
    });
  },
  onTab(e) { this.setData({ tab: e.currentTarget.dataset.tab }, () => this.refresh()); },
  onDate(e) { this.setData({ date: e.detail.value || core.todayStr() }, () => this.refresh()); },
  onMonth(e) { this.setData({ month: e.detail.value || core.currentMonth() }, () => this.refresh()); },
  prevDay() { this.setData({ date: core.shiftDate(this.data.date || core.todayStr(), -1) }, () => this.refresh()); },
  nextDay() { this.setData({ date: core.shiftDate(this.data.date || core.todayStr(), 1) }, () => this.refresh()); },
  today() { this.setData({ date: core.todayStr() }, () => this.refresh()); },
  onTime(e) {
    const { empId, field } = e.currentTarget.dataset; const rec = core.ensureAttRecord(store.getState(), this.data.date, empId);
    rec[field] = e.detail.value; store.flushSave(); this.refresh();
  },
  onLeave(e) {
    const empId = e.currentTarget.dataset.empId; const i = Number(e.detail.value) || 0;
    const rec = core.ensureAttRecord(store.getState(), this.data.date, empId); rec.leave = i ? this.data.leaveChoices[i] : '';
    store.flushSave(); this.refresh();
  },
  onNote(e) { const empId = e.currentTarget.dataset.empId; const rec = core.ensureAttRecord(store.getState(), this.data.date, empId); rec.note = e.detail.value; store.saveSoon(); },
  onNoteBlur() { store.flushSave(); },
  clock(e) {
    const { empId, kind } = e.currentTarget.dataset; const state = store.getState(); const emp = core.getEmployee(state, empId); if (!emp) return;
    const rec = core.ensureAttRecord(state, this.data.date, empId); rec[kind] = core.currentHHMM(); if (rec.leave) rec.leave = '';
    store.flushSave(); this.refresh(); ui.toast(`${emp.name} ${kind === 'in' ? '上班' : '下班'}打卡已记录 ${rec[kind]}`);
  },
  async toggleEmployee(e) {
    const state = store.getState(); const emp = core.getEmployee(state, e.currentTarget.dataset.id); if (!emp) return;
    emp.active = emp.active === false; store.flushSave(); this.refresh(); ui.toast(emp.active ? `${emp.name} 已恢复在职` : `${emp.name} 已停用，历史考勤保留`);
  },
  newEmployee() { wx.navigateTo({ url: '/pages/employee-form/employee-form' }); },
  editEmployee(e) { wx.navigateTo({ url: `/pages/employee-form/employee-form?id=${e.currentTarget.dataset.id}` }); },
  goSettings() { wx.redirectTo({ url: '/pages/settings/settings' }); },
};
