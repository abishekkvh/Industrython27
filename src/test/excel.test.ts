import { describe, expect, it } from 'vitest';
import { buildXlsxBytes } from '../lib/excel';

describe('buildXlsxBytes', () => {
  it('generates a valid stored ZIP containing OOXML workbook entries', () => {
    const bytes = buildXlsxBytes([
      {
        name: 'Teams: 2027/List',
        headers: ['Team Code', 'Team Name', 'Members'],
        rows: [
          ['IND27-0001', 'Alpha & <Beta>', 5],
          ['IND27-0002', '=SUM(1,2)', 4],
        ],
      },
    ]);

    // ZIP local file header signature: PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('[Content_Types].xml');
    expect(text).toContain('xl/workbook.xml');
    expect(text).toContain('xl/styles.xml');
    expect(text).toContain('xl/worksheets/sheet1.xml');
    // Sheet name sanitized (no colons or slashes)
    expect(text).toContain('name="Teams  2027 List"');
    // XML escaping and inline string safety (formulas stored as text)
    expect(text).toContain('Alpha &amp; &lt;Beta&gt;');
    expect(text).toContain('t="inlineStr"');
    expect(text).toContain('=SUM(1,2)');
    // Numeric cell stored as number
    expect(text).toContain('<v>5</v>');
  });
});
