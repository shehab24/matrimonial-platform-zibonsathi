// How well a biodata fits what someone wrote under "Expected partner" (প্রত্যাশিত জীবনসঙ্গী). Pure, so it can run
// anywhere; servers call it and send the score and breakdown to members with a biodata.
import { EDUCATION_OPTIONS, PRAYER_OPTIONS } from './constants';

/** The facts about a person that expectations are checked against */
export interface MatchFacts {
  gender: string | null;
  dateOfBirth: Date | string | null;
  heightInches: number | null;
  division: string | null;
  education: string | null;
  maritalStatus: string | null;
  prayerHabit: string | null;
  mazhab: string | null;
}

/** What someone expects in a partner; null / empty means "no preference" and the point is skipped */
export interface PartnerExpectations {
  partnerAgeMin: number | null;
  partnerAgeMax: number | null;
  partnerHeightMin: number | null;
  partnerHeightMax: number | null;
  partnerEducation: string | null;
  partnerMaritalStatuses: string[];
  partnerDivisions: string[];
  partnerPrayer: string | null;
  partnerMazhab: string | null;
}

export type MatchInput = MatchFacts & PartnerExpectations;

export const MATCH_CRITERIA = ['age', 'height', 'education', 'maritalStatus', 'location', 'prayer', 'mazhab'] as const;
export type MatchCriterion = (typeof MATCH_CRITERIA)[number];

/** How well one expectation is met: 1 = fully, 0.5 = nearly, 0 = not. Expectations not set (or facts not given) are skipped. */
export type MatchBreakdown = { key: MatchCriterion; fit: 0 | 0.5 | 1 }[];

const WEIGHTS: Record<MatchCriterion, number> = {
  age: 20,
  prayer: 20,
  maritalStatus: 15,
  education: 15,
  location: 10,
  height: 10,
  mazhab: 10,
};

// Rough equivalence between general and madrasa education: SSC≈Dakhil, HSC≈Alim, Graduate≈Fazil, Masters≈Kamil
export const EDUCATION_RANK: Record<(typeof EDUCATION_OPTIONS)[number], number> = {
  'এসএসসি': 1, 'হাফেজ': 1, 'এইচএসসি': 2, 'ডিপ্লোমা': 2, 'আলিম': 2,
  'স্নাতক': 3, 'ফাজিল': 3, 'স্নাতকোত্তর': 4, 'কামিল': 4, 'পিএইচডি': 5,
};

const ageOf = (dob: Date | string) => Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 3600 * 1000));

/** Inside [min, max] = 1; up to `slack` outside = 0.5; else 0. Either bound may be open. */
function inRange(value: number, min: number | null, max: number | null, slack: number): 0 | 0.5 | 1 {
  const below = min !== null ? min - value : 0;
  const above = max !== null ? value - max : 0;
  const off = Math.max(below, above, 0);
  return off === 0 ? 1 : off <= slack ? 0.5 : 0;
}

export const hasExpectations = (e: PartnerExpectations) =>
  e.partnerAgeMin !== null || e.partnerAgeMax !== null || e.partnerHeightMin !== null || e.partnerHeightMax !== null ||
  !!e.partnerEducation || e.partnerMaritalStatuses.length > 0 || e.partnerDivisions.length > 0 || !!e.partnerPrayer || !!e.partnerMazhab;

/**
 * Score 0-100 of how well `person` meets `expectations`, or null when they aren't of opposite genders or fewer
 * than two expectations could be checked (not set, or the person left that field empty).
 */
export function expectationScore(expectations: PartnerExpectations & { gender: string | null }, person: MatchFacts) {
  if (!expectations.gender || !person.gender || expectations.gender === person.gender) return null;
  const e = expectations;
  const breakdown: MatchBreakdown = [];
  const add = (key: MatchCriterion, fit: 0 | 0.5 | 1) => breakdown.push({ key, fit });

  if ((e.partnerAgeMin !== null || e.partnerAgeMax !== null) && person.dateOfBirth) {
    add('age', inRange(ageOf(person.dateOfBirth), e.partnerAgeMin, e.partnerAgeMax, 2));
  }
  if ((e.partnerHeightMin !== null || e.partnerHeightMax !== null) && person.heightInches) {
    add('height', inRange(person.heightInches, e.partnerHeightMin, e.partnerHeightMax, 1));
  }
  const want = EDUCATION_RANK[e.partnerEducation as keyof typeof EDUCATION_RANK];
  const have = EDUCATION_RANK[person.education as keyof typeof EDUCATION_RANK];
  if (want && have) add('education', have >= want ? 1 : have === want - 1 ? 0.5 : 0);
  if (e.partnerMaritalStatuses.length > 0 && person.maritalStatus) {
    add('maritalStatus', e.partnerMaritalStatuses.includes(person.maritalStatus) ? 1 : 0);
  }
  if (e.partnerDivisions.length > 0 && person.division) add('location', e.partnerDivisions.includes(person.division) ? 1 : 0);
  // PRAYER_OPTIONS runs from most to least practice: "at least X" is met by X or anything before it
  const wantPrayer = e.partnerPrayer ? PRAYER_OPTIONS.indexOf(e.partnerPrayer as (typeof PRAYER_OPTIONS)[number]) : -1;
  const havePrayer = person.prayerHabit ? PRAYER_OPTIONS.indexOf(person.prayerHabit as (typeof PRAYER_OPTIONS)[number]) : -1;
  if (wantPrayer >= 0 && havePrayer >= 0) add('prayer', havePrayer <= wantPrayer ? 1 : havePrayer === wantPrayer + 1 ? 0.5 : 0);
  if (e.partnerMazhab && person.mazhab) add('mazhab', e.partnerMazhab === person.mazhab ? 1 : 0);

  if (breakdown.length < 2) return null;
  const total = breakdown.reduce((sum, b) => sum + WEIGHTS[b.key], 0);
  const earned = breakdown.reduce((sum, b) => sum + WEIGHTS[b.key] * b.fit, 0);
  breakdown.sort((a, b) => MATCH_CRITERIA.indexOf(a.key) - MATCH_CRITERIA.indexOf(b.key));
  return { score: Math.round((earned / total) * 100), breakdown };
}

export const EXPECTATION_SELECT = {
  partnerAgeMin: true, partnerAgeMax: true, partnerHeightMin: true, partnerHeightMax: true, partnerEducation: true,
  partnerMaritalStatuses: true, partnerDivisions: true, partnerPrayer: true, partnerMazhab: true,
} as const;

export const FACTS_SELECT = {
  gender: true, dateOfBirth: true, heightInches: true, division: true, education: true,
  maritalStatus: true, prayerHabit: true, mazhab: true,
} as const;

/** Everything about the viewer's own biodata that matching needs, for Prisma selects */
export const MATCH_SELECT = { ...FACTS_SELECT, ...EXPECTATION_SELECT } as const;
