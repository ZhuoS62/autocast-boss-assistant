import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { collectJobDescriptionBatch, readJobDescription } from '../extension/background/job-description-collector.js';

import { salaryBand, SALARY_BANDS } from '../extension/shared/salary-band.js';
import { validateImportedConfig } from '../extension/shared/config-validation.js';
import { evaluateJob } from '../extension/shared/filter-engine.js';
import { profileFromText } from '../extension/shared/jd-match.js';
import { exportExcelWorkbook } from '../extension/shared/jd-workbook.js';
import { exportJobDescriptionsCsv, reportRows, cellValues, detailFields, filterOptions, filterReport, jdFilename, JD_HEADERS } from '../extension/shared/job-description.js';

const fullJd = '负责完整的 AI Agent 工作流、工具调用和评测。\n任职要求：熟悉 Python 和 RAG。\n'.repeat(8).trim();

function readFixture({ pathname = '/job_detail/job-1.html', title = '', iterations } = {}) {
  let elapsed = 0;
  return vm.runInNewContext(`(${readJobDescription.toString()})('job-1')`, {
    location: { pathname },
    document: {
      title,
      querySelectorAll: (selector) => iterations?.(selector, elapsed) || []
    },
    Date: { now: () => elapsed },
    setTimeout(callback, duration) {
      elapsed += duration;
      callback();
    }
  });
}

test('详情文本晚于摘要出现时收录完整 JD 并保留换行', async () => {
  const result = await readFixture({
    iterations: (selector, elapsed) => {
      if (selector === '.job-sec-text') return [{ innerText: '短摘要' }];
      if (selector === '.job-detail-section .text' && elapsed >= 1000) return [{ innerText: fullJd }];
      return [];
    }
  });
  assert.equal(result.jd, fullJd);
});

test('真实短 JD 可以采集，岗位不匹配或登录验证页不会采集', async () => {
  const short = await readFixture({
    iterations: (selector) => selector === '.job-sec-text' ? [{ innerText: '维护后端服务' }] : []
  });
  assert.equal(short.jd, '维护后端服务');
  assert.match((await readFixture({ pathname: '/job_detail/job-2.html' })).error, /不一致/);
  assert.equal((await readFixture({ pathname: '/web/user/login' })).halt, true);
  assert.equal((await readFixture({ title: '安全验证' })).halt, true);
});

test('按顺序读取真实详情链接，验证页停止且关闭临时标签', async () => {
  const job = (jobId, host = 'www.zhipin.com') => ({
    title: jobId, jobId, href: `https://${host}/job_detail/${jobId}.html?securityId=fixture`
  });
  const actions = [];
  const { rows, stopReason } = await collectJobDescriptionBatch(
    [job('outside', 'www.zhipin.com.example.org'), job('good'), job('verify'), job('later')],
    {
      windowId: 2,
      tabs: {
        create: async (options) => { actions.push(['create', options]); return { id: 4 }; },
        update: async (...args) => actions.push(['update', ...args]),
        remove: async (id) => actions.push(['remove', id])
      },
      waitTabComplete: async () => ({ id: 4 }),
      scripting: {
        executeScript: async ({ func, args, target }) => {
          assert.equal(func, readJobDescription);
          assert.deepEqual(target, { tabId: 4 });
          return [{ result: args[0] === 'good' ? { jd: fullJd } : { halt: true, error: '请验证' } }];
        }
      }
    }
  );
  assert.match(rows[0].error, /缺少可核对/);
  assert.equal(rows[1].jd, fullJd);
  assert.equal(rows[1].href, 'https://www.zhipin.com/job_detail/good.html');
  assert.equal(rows[2].error, stopReason);
  assert.equal(rows.length, 3);
  assert.equal(stopReason, '请验证');
  assert.deepEqual(actions, [
    ['create', { windowId: 2, url: job('good').href, active: false }],
    ['update', 4, { url: job('verify').href }],
    ['remove', 4]
  ]);
});

test('CSV 保留多行和引号，对以公式符号开头的网页文本按纯文本导出', () => {
  const csv = exportJobDescriptionsCsv(reportRows([{
    title: ' =1+2', jd: '职责："开发"\n要求：Python', error: '', href: 'https://www.zhipin.com/job_detail/job-1.html'
  }]));
  assert.ok(csv.startsWith('\uFEFF"公司","岗位","JD"'));
  assert.ok(csv.includes('"\' =1+2"'));
  assert.ok(csv.includes('"职责：""开发""\n要求：Python"'));
  assert.ok(csv.includes('"https://www.zhipin.com/job_detail/job-1.html","已读取"'));
});

test('月薪下限落在唯一档位，未知和非月薪不自动折算', () => {
  assert.deepEqual(SALARY_BANDS, ['0-5000', '5000-8000', '8000-10000', '10000-15000', '15000-20000', '20000-∞']);
  for (const [i, value] of ['0元', '5000', '8-12K·13薪', '1-1.2万', '15K-25K', '20000元/月'].entries()) {
    assert.equal(salaryBand(value), SALARY_BANDS[i]);
  }
  for (const value of ['面议', '', '200-500元/天', '50元/时', '30万/年', '错误5000', '-100', null]) {
    assert.equal(salaryBand(value), '');
  }
  assert.equal(salaryBand('4999元'), '0-5000');
  assert.throws(() => validateImportedConfig({ filters: { salaryBand: '0-99999' } }), /有效的金额档位/);
  assert.doesNotThrow(() => validateImportedConfig({ filters: { salaryBand: '20000-∞' } }));
  const job = { title: '研发', salary: '8-12K' };
  assert.equal(evaluateJob(job, {}).decision, 'pass');
  assert.equal(evaluateJob(job, { salaryBand: '8000-10000' }).decision, 'pass');
  assert.equal(evaluateJob(job, { salaryBand: '10000-15000' }).decision, 'reject');
  assert.equal(evaluateJob({ ...job, salary: '面议' }, { salaryBand: '0-5000' }).decision, 'reject');
});

test('九列可组合筛选，北京时间从新到旧，未设置简历不伪造分数', () => {
  const row = {
    ...detailFields({ company: '公司名称 测试公司', title: 'AI Agent 实习生', salary: '10-12K', location: '深圳·南山' },
      { header: '深圳 经验不限 本科', companyInfo: 'B轮 100-499人', area: '南山区' }),
    jd: fullJd, collectedAt: '2026-09-02T16:03:11.000Z', href: 'https://www.zhipin.com/job_detail/test.html'
  };
  const data = [{ ...row, collectedAt: '2026-09-01T01:00:00Z', salary: '面议' }, row];
  assert.equal(reportRows(data)[0].match, '');
  assert.throws(() => profileFromText('   '), /粘贴简历/);
  const profile = profileFromText('本科 Python RAG Agent 1年工作经验');
  assert.ok(!('resumeText' in profile));
  const rows = reportRows(data, profile);
  assert.equal(rows[0].time, '2026-09-03 00:03:11');
  assert.equal(rows[0].company, '测试公司');
  assert.equal(rows[0].salary, '10-12K');
  assert.match(rows[0].keywords, /Python.*RAG/);
  assert.ok(rows[0].match >= 1 && rows[0].match <= 10);
  const filters = { headcount: '100-499人', amount: '10000-15000', city: '深圳', experience: '经验不限',
    education: '本科', scale: 'B轮 100-499人', area: '南山区', time: '2026-09-03', match: String(rows[0].match) };
  assert.deepEqual(filterOptions(rows).map((item) => item.key), Object.keys(filters));
  assert.deepEqual(filterReport(rows, filters), [rows[0]]);
  for (const key of Object.keys(filters)) assert.equal(filterReport(rows, { [key]: '无效值' }).length, 0);
  assert.equal(jdFilename('xlsx', new Date(row.collectedAt)), 'Agent岗位JD_0903_0003.xlsx');
});

test('工作簿保留长 JD 换行、数值评分、表头筛选和可点击的 BOSS 链接', () => {
  const rows = reportRows([{ jd: fullJd, href: 'https://www.zhipin.com/job_detail/test.html', title: '=1+1' },
    { error: '失败', href: 'https://zhipin.com.evil.org/job_detail/other.html' }], profileFromText('Python'));
  assert.equal(rows[1].match, '');
  assert.equal(rows[1].href, '');
  const xml = new TextDecoder().decode(exportExcelWorkbook(JD_HEADERS, cellValues(rows)));
  assert.ok(xml.includes(fullJd));
  assert.match(xml, /<autoFilter ref="A1:P3"/);
  assert.match(xml, /<hyperlink ref="O2"/);
  assert.match(xml, /<c r="L2" s="2"><v>\d+<\/v>/);
  assert.match(xml, /wrapText="1"/);
  assert.doesNotMatch(xml, /<f>|evil.org/);
});
