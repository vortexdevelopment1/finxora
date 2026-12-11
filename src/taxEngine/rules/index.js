import { AY_2025_26 } from './AY2025-26';
import { AY_2026_27 } from './AY2026-27';
import { TY_2026_27 } from './TY2026-27';

export const RULES_BY_AY = {
  'AY 2025-26': AY_2025_26,
  'AY 2026-27': AY_2026_27,
  'TY 2026-27': TY_2026_27,
};

export function getRules(ay = 'AY 2026-27') {
  return RULES_BY_AY[ay] || AY_2026_27;
}
