/**
 * Statutory Income Tax Due Dates configuration.
 * verified: false until confirmed against official CBDT notifications.
 */
export const DUE_DATES_VERIFIED = false;

export const STATUTORY_DUE_DATES = [
  // AY 2026-27
  { id: 'ay26_adv1', ay: 'AY 2026-27', title: 'Advance Tax – Q1 (15%)', date: '2026-06-15', category: 'Advance Tax' },
  { id: 'ay26_itr_non_audit', ay: 'AY 2026-27', title: 'ITR Filing (Non-Audit Cases)', date: '2026-07-31', category: 'ITR Filing' },
  { id: 'ay26_adv2', ay: 'AY 2026-27', title: 'Advance Tax – Q2 (45%)', date: '2026-09-15', category: 'Advance Tax' },
  { id: 'ay26_itr_audit', ay: 'AY 2026-27', title: 'ITR Filing (Audit Cases)', date: '2026-10-31', category: 'ITR Filing' },
  { id: 'ay26_adv3', ay: 'AY 2026-27', title: 'Advance Tax – Q3 (75%)', date: '2026-12-15', category: 'Advance Tax' },
  { id: 'ay26_belated', ay: 'AY 2026-27', title: 'Belated / Revised ITR', date: '2026-12-31', category: 'ITR Filing' },
  { id: 'ay26_adv4', ay: 'AY 2026-27', title: 'Advance Tax – Q4 (100%)', date: '2027-03-15', category: 'Advance Tax' },

  // AY 2025-26
  { id: 'ay25_itr_non_audit', ay: 'AY 2025-26', title: 'ITR Filing (Non-Audit Cases)', date: '2025-07-31', category: 'ITR Filing' },
  { id: 'ay25_itr_audit', ay: 'AY 2025-26', title: 'ITR Filing (Audit Cases)', date: '2025-10-31', category: 'ITR Filing' },
  { id: 'ay25_belated', ay: 'AY 2025-26', title: 'Belated / Revised ITR', date: '2025-12-31', category: 'ITR Filing' },
];

export function getUpcomingDueDates(withinDays = 60, nowDate = new Date()) {
  const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  return STATUTORY_DUE_DATES.map((d) => {
    const target = new Date(`${d.date}T00:00:00`).getTime();
    const daysLeft = Math.ceil((target - startOfToday) / (24 * 60 * 60 * 1000));
    return { ...d, daysLeft };
  })
    .filter((d) => d.daysLeft >= 0 && d.daysLeft <= withinDays)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
