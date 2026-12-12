import { darWeekStart, shiftDarDay } from './daily.js';

export const EMBLEMS = ['🐾', '🦁', '🦒', '🐘', '🦓', '🦅', '🌊', '⚽'];
export const TEAMS = [
  'Arusha',
  'Dar es Salaam',
  'Dodoma',
  'Geita',
  'Iringa',
  'Kagera',
  'Katavi',
  'Kigoma',
  'Kilimanjaro',
  'Lindi',
  'Manyara',
  'Mara',
  'Mbeya',
  'Morogoro',
  'Mtwara',
  'Mwanza',
  'Njombe',
  'Pwani',
  'Rukwa',
  'Ruvuma',
  'Shinyanga',
  'Simiyu',
  'Singida',
  'Songwe',
  'Tabora',
  'Tanga',
  'Kaskazini Pemba',
  'Kaskazini Unguja',
  'Kusini Pemba',
  'Kusini Unguja',
  'Mjini Magharibi',
];
export const RACE_M = 500;
export const RACE_MS = 90000;

export function weekend(day) {
  const monday = darWeekStart(day);
  const saturday = shiftDarDay(monday, 5);
  const active = day >= saturday;
  return { active, saturday: active ? saturday : shiftDarDay(monday, -2) };
}
