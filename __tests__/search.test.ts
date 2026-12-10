import {filterEntries, normalizeText} from '../src/features/home/screens/SearchScreen';
import {SEARCH_ENTRIES} from '../src/features/home/data/miniApps';

describe('tìm kiếm chức năng', () => {
  it('bỏ dấu tiếng Việt', () => {
    expect(normalizeText('  Chấm CÔNG Đơn ')).toBe('cham cong don');
  });

  it('gõ không dấu vẫn ra kết quả có dấu', () => {
    expect(filterEntries(SEARCH_ENTRIES, 'cham cong').map(e => e.item.key)).toContain('work-attendance');
    expect(filterEntries(SEARCH_ENTRIES, 'luong').map(e => e.item.key)).toContain('work-payslip');
  });

  it('khớp theo tên nhóm', () => {
    const keys = filterEntries(SEARCH_ENTRIES, 'ban hang').map(e => e.item.key);
    expect(keys).toContain('sale-orders');
    expect(keys).not.toContain('work-payslip');
  });

  it('từ khóa rỗng trả hết, từ khóa lạ trả rỗng', () => {
    expect(filterEntries(SEARCH_ENTRIES, '  ')).toHaveLength(SEARCH_ENTRIES.length);
    expect(filterEntries(SEARCH_ENTRIES, 'zzzz')).toHaveLength(0);
  });
});
