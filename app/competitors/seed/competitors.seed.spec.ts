import { getBaselineCompetitorsForVertical } from './competitors.seed';

describe('getBaselineCompetitorsForVertical', () => {
  it('returns competitors for hyphenated slug hr-services', () => {
    expect(getBaselineCompetitorsForVertical('hr-services').length).toBe(10);
  });

  it('returns competitors for hyphenated slug gcc-advisory', () => {
    expect(getBaselineCompetitorsForVertical('gcc-advisory').length).toBe(10);
  });

  it('still works for underscore slugs', () => {
    expect(getBaselineCompetitorsForVertical('hr_services').length).toBe(10);
  });

  it('still works for automotive', () => {
    expect(getBaselineCompetitorsForVertical('automotive').length).toBe(10);
  });
});
