import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { collectJobDescriptionBatch, readJobDescription } from '../extension/background/job-description-collector.js';
import { exportJobDescriptionsCsv } from '../extension/shared/job-description.js';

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
  const csv = exportJobDescriptionsCsv([{
    title: ' =1+2', jd: '职责："开发"\n要求：Python', error: '', href: 'https://www.zhipin.com/job_detail/job-1.html'
  }]);
  assert.ok(csv.startsWith('\uFEFF"公司","岗位","JD"'));
  assert.ok(csv.includes('"\' =1+2"'));
  assert.ok(csv.includes('"职责：""开发""\n要求：Python"'));
  assert.ok(csv.includes('"https://www.zhipin.com/job_detail/job-1.html","已读取"'));
});
