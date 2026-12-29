import { salaryBand, SALARY_BANDS } from './salary-band.js';
import { extractKeywords, scoreJobMatch } from './jd-match.js';

export const JOB_DESCRIPTION_BATCH_SIZE = 10;
const fields = {
  company: '公司', title: '岗位', jd: 'JD', headcount: '人数', amount: '金额', city: '城市',
  experience: '工作经验', education: '学历', scale: '公司规模', area: '地区', time: '时间',
  match: '岗位匹配程度', keywords: '技术关键词', salary: '薪资原文', href: 'BOSS链接', result: '读取结果'
};
export const JD_HEADERS = Object.values(fields);
export const JD_FILTER_KEYS = ['headcount', 'amount', 'city', 'experience', 'education', 'scale', 'area', 'time', 'match'];

export function beijingTime(value) {
  const stamp = Date.parse(value);
  if (!Number.isFinite(stamp)) return '';
  return new Date(stamp + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
}

export function jdFilename(format, now = new Date()) {
  const stamp = beijingTime(now.toISOString());
  return 'Agent岗位JD_' + stamp.slice(5, 10).replace('-', '') + '_' + stamp.slice(11, 16).replace(':', '') + '.' + format;
}

export function detailFields(job, detail = {}) {
  const location = String(job.location || '').trim().split(/[·•\s]+/);
  const tags = (Array.isArray(job.tags) ? job.tags : []).join(' ');
  const info = [detail.companyInfo, tags, job.companySize, job.companyStage].filter(Boolean).join(' ');
  const header = [detail.header, tags].join(' ');
  const stage = info.match(/未融资|天使轮|Pre-[A-Z]轮|[A-Z]\+?轮(?:及以上)?|已上市|不需要融资|战略融资/i)?.[0] || '';
  const headcount = info.match(/\d+\s*(?:[-~至]\s*\d+)?\s*人(?:以上|以下|以内)?/)?.[0].replace(/\s/g, '') || '';
  const city = (detail.city || location[0] || '').split(/[·•\s]+/)[0];
  const experience = header.match(/经验不限|在校\/?应届|应届生|在校生|(?:\d+|一)(?:[-~至]\d+)?年(?:以上|以下|以内)?/)?.[0] || '';
  const education = header.match(/学历不限|初中及以下|中专\/中技|中专|高中|大专|本科|硕士|博士/)?.[0] || '';
  return {
    company: String(detail.company || job.company || '').replace(/^(?:代招公司|招聘公司|客户公司|公司名称)(?:\s*[:：]\s*|\s+)/, '').trim(),
    title: String(job.title || ''),
    salary: String(detail.salary || job.salary || ''),
    city, experience, education, headcount, scale: [stage, headcount].filter(Boolean).join(' '),
    area: detail.area || location.slice(1).join('·')
  };
}

export function reportRows(rows, profile) {
  return rows.map((row) => ({
    ...row,
    amount: salaryBand(row.salary),
    time: beijingTime(row.collectedAt),
    match: row.jd ? scoreJobMatch(row, profile) : '',
    keywords: row.jd ? extractKeywords(row) : '',
    result: row.error || '已读取',
    href: /^https:\/\/(?:[\w-]+\.)*(?:zhipin|bosszhipin)\.com\/job_detail\/[\w-]+\.html$/.test(row.href) ? row.href : ''
  })).sort((a, b) => (Date.parse(b.collectedAt) || 0) - (Date.parse(a.collectedAt) || 0));
}

function filterValue(row, key) {
  return key === 'time' ? row.time.slice(0, 10) : String(row[key] ?? '');
}

export function filterOptions(rows) {
  return JD_FILTER_KEYS.map((key) => {
    const values = [...new Set(rows.map((row) => filterValue(row, key)).filter(Boolean))];
    values.sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }));
    if (key === 'time' || key === 'match') values.reverse();
    return { key, title: fields[key], values: key === 'amount' ? SALARY_BANDS : values };
  });
}

export function filterReport(rows, filters) {
  return rows.filter((row) => JD_FILTER_KEYS.every((key) =>
    !filters[key] || filterValue(row, key) === filters[key]
  ));
}

export function cellValues(rows) {
  return rows.map((row) => Object.keys(fields).map((key) => row[key] ?? ''));
}

export function exportJobDescriptionsCsv(rows) {
  const escape = (value) => {
    const text = String(value ?? '');
    const safe = /^[\s\uFEFF]*[=+@-]/u.test(text) || /^[\t\r\n]/u.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  return '\uFEFF' + [JD_HEADERS, ...cellValues(rows)].map((row) => row.map(escape).join(',')).join('\r\n') + '\r\n';
}
