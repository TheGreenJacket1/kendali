import { describe, expect, it } from 'vitest';
import { csvCell, parseBulkMemberLines } from '../utils/formHelpers';
import { revertById } from '../utils/rollback';

describe('revertById', () => {
  const before = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }];

  it('memulihkan item yang diubah dan dihapus tanpa menyentuh yang lain', () => {
    expect(revertById([{ id: 'a', v: 9 }, { id: 'c', v: 3 }], before, ['a', 'b'])).toEqual([{ id: 'a', v: 1 }, { id: 'c', v: 3 }, { id: 'b', v: 2 }]);
  });

  it('membuang item baru yang gagal disimpan', () => {
    expect(revertById([...before, { id: 'n', v: 4 }], before, ['n'])).toEqual(before);
  });
});

describe('input massal dan CSV', () => {
  it('menetralkan formula spreadsheet', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell(-5)).toBe('-5');
  });

  it('memberi peran bawaan saat kolom kosong', () => {
    expect(parseBulkMemberLines('Budi,,budi@mail.com')[0]?.role).toBe('Anggota');
  });
});
