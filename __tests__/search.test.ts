import {filterSections, normalizeText} from '../src/features/home/screens/SearchScreen';
import {HOME_SECTIONS} from '../src/features/home/data/miniApps';

const keys = (query: string) => filterSections(HOME_SECTIONS, query).flatMap(s => s.items.map(i => i.key));

describe('tìm kiếm chức năng', () => {
  it('bỏ dấu tiếng Việt', () => {
    expect(normalizeText('  Chấm CÔNG Đơn ')).toBe('cham cong don');
  });

  it('gõ không dấu vẫn ra kết quả có dấu', () => {
    expect(keys('cham cong')).toContain('work-attendance');
    expect(keys('luong')).toContain('work-payslip');
  });

  it('khớp tên nhóm thì giữ cả nhóm, nhóm không khớp bị bỏ', () => {
    const result = filterSections(HOME_SECTIONS, 'ban hang');
    expect(result.map(s => s.key)).toEqual(['sale']);
    expect(result[0].items).toHaveLength(HOME_SECTIONS.find(s => s.key === 'sale')!.items.length);
  });

  it('chỉ giữ nhóm còn ô khớp', () => {
    const result = filterSections(HOME_SECTIONS, 'don hang');
    expect(result.map(s => s.key)).toEqual(['sale']);
    expect(result[0].items.map(i => i.key)).toEqual(['sale-orders']);
  });

  it('từ khóa rỗng trả hết, từ khóa lạ trả rỗng', () => {
    expect(filterSections(HOME_SECTIONS, '  ')).toHaveLength(HOME_SECTIONS.length);
    expect(filterSections(HOME_SECTIONS, 'zzzz')).toHaveLength(0);
  });
});
