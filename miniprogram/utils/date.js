function pad(num) {
  return String(num).padStart(2, '0');
}

function parseDate(dateStr) {
  if (!dateStr) {
    return new Date();
  }
  if (dateStr instanceof Date) {
    return new Date(dateStr);
  }
  return new Date(String(dateStr).replace(/-/g, '/'));
}

function formatDate(date) {
  const current = parseDate(date);
  return `${current.getFullYear()}-${pad(current.getMonth() + 1)}-${pad(current.getDate())}`;
}

function formatMonth(date) {
  const current = parseDate(date);
  return `${current.getFullYear()}-${pad(current.getMonth() + 1)}`;
}

function addDays(date, count) {
  const current = parseDate(date);
  current.setDate(current.getDate() + count);
  return current;
}

function addMonths(date, count) {
  const current = parseDate(date);
  current.setMonth(current.getMonth() + count, 1);
  return current;
}

function startOfWeek(date) {
  const current = parseDate(date);
  const weekDay = current.getDay() || 7;
  current.setDate(current.getDate() - weekDay + 1);
  current.setHours(0, 0, 0, 0);
  return current;
}

function endOfWeek(date) {
  return addDays(startOfWeek(date), 6);
}

function startOfMonth(date) {
  const current = parseDate(date);
  return new Date(current.getFullYear(), current.getMonth(), 1);
}

function endOfMonth(date) {
  const current = parseDate(date);
  return new Date(current.getFullYear(), current.getMonth() + 1, 0);
}

function getRangeByType(type, dateStr, options = {}) {
  const base = parseDate(dateStr);
  const cycleStartDay = Math.max(1, Math.min(Number(options.cycleStartDay) || 1, 28));
  const useStartDate = !!options.useStartDate;
  if (type === 'week') {
    if (useStartDate) {
      return {
        start: formatDate(base),
        end: formatDate(addDays(base, 6))
      };
    }
    return {
      start: formatDate(startOfWeek(base)),
      end: formatDate(endOfWeek(base))
    };
  }
  if (type === 'month') {
    if (useStartDate) {
      return {
        start: formatDate(base),
        end: formatDate(addDays(addMonths(base, 1), -1))
      };
    }
    if (options && Object.prototype.hasOwnProperty.call(options, 'cycleStartDay')) {
      return getCycleRange(base, cycleStartDay);
    }
    return {
      start: formatDate(startOfMonth(base)),
      end: formatDate(endOfMonth(base))
    };
  }
  return {
    start: formatDate(base),
    end: formatDate(base)
  };
}

function inRange(dateStr, start, end) {
  const time = parseDate(dateStr).getTime();
  return time >= parseDate(start).getTime() && time <= parseDate(end).getTime();
}

function getMonthMatrix(date, markers) {
  const monthStart = startOfMonth(date);
  const gridStart = addDays(monthStart, -(monthStart.getDay() || 7) + 1);
  const monthEnd = endOfMonth(date);
  const monthEndWeekDay = monthEnd.getDay() || 7;
  const gridEnd = addDays(monthEnd, 7 - monthEndWeekDay);
  const today = formatDate(new Date());
  const list = [];

  let current = gridStart;
  while (current.getTime() <= gridEnd.getTime()) {
    const key = formatDate(current);
    list.push({
      date: key,
      day: current.getDate(),
      inMonth: current.getMonth() === monthStart.getMonth(),
      isToday: key === today,
      count: markers[key] ? markers[key].count : 0,
      netIncome: markers[key] ? markers[key].netIncome : 0
    });
    current = addDays(current, 1);
  }

  return list;
}

function getCycleRange(baseDate, cycleStartDay) {
  const current = parseDate(baseDate);
  let year = current.getFullYear();
  let month = current.getMonth();

  if (current.getDate() < cycleStartDay) {
    month -= 1;
    if (month < 0) {
      month = 11;
      year -= 1;
    }
  }

  const start = new Date(year, month, cycleStartDay);
  const nextStart = new Date(year, month + 1, cycleStartDay);
  const end = addDays(nextStart, -1);

  return {
    start: formatDate(start),
    end: formatDate(end)
  };
}

function formatRangeLabel(type, dateStr) {
  const range = getRangeByType(type, dateStr);
  if (type === 'day') {
    return range.start;
  }
  return `${range.start} ~ ${range.end}`;
}

function getDateList(start, end) {
  const list = [];
  let current = parseDate(start);
  const endDate = parseDate(end);

  while (current.getTime() <= endDate.getTime()) {
    list.push(formatDate(current));
    current = addDays(current, 1);
  }

  return list;
}

module.exports = {
  formatDate,
  formatMonth,
  parseDate,
  addDays,
  addMonths,
  getRangeByType,
  inRange,
  getMonthMatrix,
  getCycleRange,
  formatRangeLabel,
  getDateList
};
