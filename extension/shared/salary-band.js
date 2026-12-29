const bounds = [0, 5000, 8000, 10000, 15000, 20000];
export const SALARY_BANDS = bounds.map((min, i) => min + '-' + (bounds[i + 1] ?? '∞'));

// 按月薪下限分档。日薪、年薪和面议不推算月薪，原文保留。
export function salaryBand(value) {
  const text = String(value ?? '').normalize('NFKC').replace(/[\s,，]/g, '');
  if (/面议|时薪|日薪|周薪|年薪|[\/每](?:小时|时|天|日|周|年)/.test(text)) return '';
  const match = text.match(/^(?:月薪|¥|￥)?(\d+(?:\.\d+)?)([kK千万])?(?:[-~～—至]\d+(?:\.\d+)?([kK千万])?)?(?:元)?(?:\/月)?(?:起|以上|以下)?(?:[·*×x]\d+薪)?$/);
  if (!match) return '';
  const unit = match[2] || match[3];
  const amount = Math.round(Number(match[1]) * (unit === '万' ? 10000 : unit ? 1000 : 1));
  if (!Number.isSafeInteger(amount)) return '';
  return SALARY_BANDS[bounds.findLastIndex((min) => amount >= min)];
}
