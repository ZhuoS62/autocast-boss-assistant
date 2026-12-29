import { detailFields } from '../shared/job-description.js';
import { isBossHostname } from '../shared/boss-url.js';

// This function is serialized into a temporary job-detail tab by Chromium.
export async function readJobDescription(expectedJobId) {
  const selectors = [
    '.job-sec-text',
    '.job-detail-section .text',
    '.detail-content .text',
    '.job-detail .text'
  ];
  const deadline = Date.now() + 5000;
  let previous = '';
  let stableRounds = 0;

  do {
    const { pathname } = location;
    const title = document.title || '';
    const loginOverlay = Array.from(document.querySelectorAll(
      '.login-dialog, .login-container, .geetest_panel, [role="dialog"]'
    )).some((node) =>
      node.getClientRects().length &&
      /扫码登录|登录查看完整|登录后查看|短信验证码|安全验证|请完成验证/.test(node.innerText || '')
    );
    if (/^\/(?:web\/user|user\/login|_security_check)(?:\/|$)|\/security\.html$/i.test(pathname) ||
        /安全验证|环境存在异常|访问过于频繁/.test(title) || loginOverlay) {
      return { halt: true, error: 'BOSS 要求登录或验证，请处理后重试' };
    }
    if (pathname.match(/^\/job_detail\/([\w-]+)\.html$/)?.[1] !== expectedJobId) {
      return { error: '详情页岗位与勾选岗位不一致' };
    }
    if (/职位已关闭|职位不存在|职位已下线|职位已暂停招聘/.test(title)) {
      return { error: '岗位已下线或暂停招聘' };
    }
    const jd = selectors.flatMap((selector) => Array.from(document.querySelectorAll(selector)))
      .reduce((longest, node) => {
        const text = (node.innerText || node.textContent || '').trim();
        return text.length > longest.length ? text : longest;
      }, '');
    stableRounds = jd && jd === previous ? stableRounds + 1 : 0;
    previous = jd;
    if (stableRounds >= 2 && (jd.length >= 180 || Date.now() >= deadline)) {
      const text = (selector) => Array.from(document.querySelectorAll(selector))
        .map((node) => (node.innerText || node.textContent || '').trim()).filter(Boolean).join(' ');
      return {
        jd,
        header: text('.job-banner .text, .job-primary .info-primary p, .job-detail-info .job-limit'),
        city: text('.job-banner .text-city, .job-banner .job-area, .job-primary .text-city'),
        companyInfo: text('.sider-company p, .company-info-box p, .sider-company .level-list li, .job-detail-company .company-info'),
        area: text('.location-address, .job-address'),
        salary: text('.job-banner .salary')
      };
    }
    if (Date.now() >= deadline) return { error: '未读到稳定的岗位正文' };
    await new Promise((resolve) => setTimeout(resolve, 250));
  } while (true);
}

function detailTarget(job) {
  try {
    const url = new URL(job.href);
    const jobId = url.pathname.match(/^\/job_detail\/([\w-]+)\.html$/)?.[1];
    if (url.protocol === 'https:' && isBossHostname(url.hostname) && !url.username && !url.password &&
        !url.port && jobId && jobId === String(job.jobId)) {
      return { jobId, navigationUrl: url.href, href: url.origin + url.pathname };
    }
  } catch (_) {
    // Preview records can contain a missing or synthetic job link.
  }
  return null;
}

async function readDescriptionFromTab(scripting, tabId, jobId) {
  let timer;
  try {
    const read = scripting.executeScript({
      target: { tabId }, func: readJobDescription, args: [jobId]
    }).then(([{ result } = {}]) => result);
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve({
        halt: true,
        error: '岗位详情正文读取超时，请检查标签页是否休眠'
      }), 8000);
    });
    return await Promise.race([read, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function collectJobDescriptionBatch(jobs, { tabs, scripting, waitTabComplete, windowId }) {
  const rows = [];
  let tabId = null;
  let stopReason = '';

  try {
    for (const job of jobs) {
      const target = detailTarget(job);
      const row = {
        ...detailFields(job),
        href: target?.href || ''
      };
      rows.push(row);
      if (!target) {
        row.error = '缺少可核对的 BOSS 岗位详情链接';
        continue;
      }
      try {
        if (tabId == null) {
          const tab = await tabs.create({ windowId, url: target.navigationUrl, active: false });
          tabId = tab.id;
        } else {
          await tabs.update(tabId, { url: target.navigationUrl });
        }
        const ready = await waitTabComplete(tabId, 12000, { requireComplete: true });
        if (!ready) {
          row.error = '岗位详情页加载超时或标签页已关闭';
          stopReason = row.error;
          break;
        }
        const result = await readDescriptionFromTab(scripting, tabId, target.jobId);
        if (result?.jd) {
          Object.assign(row, detailFields(job, result));
          row.jd = result.jd;
          row.collectedAt = new Date().toISOString();
        } else {
          row.error = result?.error || '未读取到岗位正文';
          if (result?.halt) {
            stopReason = row.error;
            break;
          }
        }
      } catch (_) {
        row.error = '无法访问岗位详情页，请检查插件连接后重试';
        stopReason = row.error;
        break;
      }
    }
  } finally {
    if (tabId != null) await tabs.remove(tabId).catch(() => {});
  }
  return { ok: true, rows, stopReason };
}
