export const JOB_DESCRIPTION_BATCH_SIZE = 5;

export function exportJobDescriptionsCsv(rows) {
  const escape = (value) => {
    const text = String(value ?? '');
    const safe = /^[\s\uFEFF]*[=+@-]/u.test(text) || /^[\t\r\n]/u.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const header = ['公司', '岗位', 'JD', '薪资', '地点', '采集时间', 'BOSS链接', '读取结果'];
  const values = rows.map((row) => [
    row.company, row.title, row.jd, row.salary, row.location, row.collectedAt, row.href,
    row.error || '已读取'
  ]);
  return '\uFEFF' + [header, ...values].map((row) => row.map(escape).join(',')).join('\r\n') + '\r\n';
}
