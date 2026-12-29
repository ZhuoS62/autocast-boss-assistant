import { cellValues, exportJobDescriptionsCsv, filterOptions, filterReport, jdFilename, JD_HEADERS, reportRows } from '../shared/job-description.js';
import { profileFromText } from '../shared/jd-match.js';
import { exportExcelWorkbook } from '../shared/jd-workbook.js';
import { readPdfText } from './jd-pdf.js';

// Keep the local matching profile separate from delivery attachments and config backups.
const PROFILE = 'bht_jd_match_profile';
const LAST_ROWS = 'bht_jd_last_rows';
const $ = (id) => document.getElementById(id);
let profile = null;
let latest = [];
let report = [];

function selectedRows() {
  const filters = Object.fromEntries(Array.from($('jdFilters').querySelectorAll('select'),
    (select) => [select.name, select.value]));
  const rows = filterReport(report, filters);
  $('jdCount').textContent = rows.length + ' / ' + report.length + ' 条';
  $('jdExport').disabled = !rows.length;
  return rows;
}

function renderReport(reset = false) {
  $('jdProfileStatus').textContent = profile ? '已保存 · 仅本机' : '未设置';
  $('jdRemoveProfile').disabled = !profile;
  report = reportRows(latest, profile);
  const controls = filterOptions(report).map(({ key, title, values }) => {
    const label = document.createElement('label');
    label.textContent = title;
    const select = document.createElement('select');
    select.name = key;
    select.id = 'jd-filter-' + key;
    const previous = reset ? '' : $(select.id)?.value;
    select.add(new Option('不限', ''));
    for (const value of values) select.add(new Option(value, value));
    if (values.includes(previous)) select.value = previous;
    select.disabled = !values.length;
    label.append(select);
    return label;
  });
  $('jdFilters').replaceChildren(...controls);
  selectedRows();
}

function download(rows) {
  if (!rows.length) return;
  const csv = $('jdFormat').value === 'csv';
  const blob = new Blob([csv ? exportJobDescriptionsCsv(rows) : exportExcelWorkbook(JD_HEADERS, cellValues(rows))], {
    type: csv ? 'text/csv;charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = jdFilename(csv ? 'csv' : 'xlsx');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

async function setProfile(next) {
  if (next) await chrome.storage.local.set({ [PROFILE]: next });
  else await chrome.storage.local.remove(PROFILE);
  profile = next;
  $('jdResumeText').value = '';
  $('jdPdf').value = '';
  $('jdResumeNotice').textContent = next ? '已按新简历重新评分' : '已移除，匹配分将留空';
  renderReport();
}

export async function initJdReport() {
  $('jdFilters').addEventListener('change', selectedRows);
  $('jdClear').addEventListener('click', () => renderReport(true));
  $('jdExport').addEventListener('click', () => download(selectedRows()));
  $('jdSaveProfile').addEventListener('click', async () => {
    try {
      await setProfile(profileFromText($('jdResumeText').value));
    } catch (error) {
      $('jdResumeNotice').textContent = error.message;
    }
  });
  $('jdRemoveProfile').addEventListener('click', async () => {
    try { await setProfile(null); } catch (error) { $('jdResumeNotice').textContent = error.message; }
  });
  $('jdPdf').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const controls = ['jdPdf', 'jdResumeText', 'jdSaveProfile', 'jdRemoveProfile'].map($);
    controls.forEach((el) => { el.disabled = true; });
    $('jdResumeNotice').textContent = '正在本机解析 PDF…';
    try {
      $('jdResumeText').value = await readPdfText(file);
      $('jdResumeNotice').textContent = '请核对文字，再点「保存匹配简历」';
    } catch (error) {
      $('jdResumeNotice').textContent = '未导入，请粘贴文字。' + error.message;
    } finally {
      controls.forEach((el) => { el.disabled = false; });
      $('jdRemoveProfile').disabled = !profile;
      event.target.value = '';
    }
  });
  const data = await chrome.storage.local.get([PROFILE, LAST_ROWS]);
  profile = data[PROFILE] || null;
  latest = data[LAST_ROWS] || [];
  renderReport();
}

export async function exportCollected(rows) {
  latest = rows;
  renderReport(true);
  download(report);
  if (rows.some((row) => row.jd)) {
    await chrome.storage.local.set({ [LAST_ROWS]: rows });
  }
}
