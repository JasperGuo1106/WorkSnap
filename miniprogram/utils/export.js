const { getCategoryDefFromList } = require('./constants');
const { summarizeRecords } = require('./stats');
const { formatRangeLabel } = require('./date');

function escapeCsv(value) {
  const text = String(value == null ? '' : value);
  if (text.includes(',') || text.includes('"') || text.includes('\n')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function buildCsv(records, type, baseDate, categoryDefs, settings) {
  const summary = summarizeRecords(records, categoryDefs, { settings });
  const rows = [
    ['导出范围', formatRangeLabel(type, baseDate)],
    ['记录数', summary.recordCount],
    ['收入', summary.totalIncome],
    ['扣款', summary.totalExpense],
    ['净收入', summary.netIncome],
    [],
    ['日期', '分类', '选项', '工时', '数量', '单价', '金额', '备注', '分类Key', '计件类型', '记录ID']
  ];

  records.forEach((record) => {
    const def = getCategoryDefFromList(record.category, categoryDefs);
    rows.push([
      record.date,
      def.label,
      record.optionLabel,
      record.hours || '',
      record.quantity || '',
      record.unitPrice || '',
      record.amount,
      record.note || '',
      record.category,
      record.pieceworkTypeLabel || '',
      record.id
    ]);
  });

  return {
    fileName: `记工本-${type}-${baseDate}.csv`,
    summary,
    content: rows.map((row) => row.map((item) => escapeCsv(item)).join(',')).join('\n')
  };
}

module.exports = {
  buildCsv
};
