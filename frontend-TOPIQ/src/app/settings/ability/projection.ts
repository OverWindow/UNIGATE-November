import type { Abilities } from "@/lib/exam/pbt-api";
import type { abilityCopy } from "./copy";

export const thresholds = [120, 150, 190, 230] as const;

export function gradeText(t: typeof abilityCopy.ko, min: number, max: number) {
  const label = (n: number) => n === 0 ? t.below : t.grade.replace("{n}", String(n));
  return min === max ? label(min) : `${label(min)} – ${label(max)}`;
}

export function projection(topik: NonNullable<Abilities["topik"]>, writing: string) {
  const { scoreSum, minGrade, maxGrade } = topik;
  if (writing === "") return { minGrade, maxGrade, minScore: scoreSum + 30, maxScore: scoreSum + 60 };
  if (!/^\d{1,3}$/.test(writing) || Number(writing) > 100) return null;
  const total = scoreSum + Number(writing);
  // TOPIK II starts at grade 3. A lower total cannot establish a TOPIK I grade.
  const passed = thresholds.filter(cutoff => total >= cutoff).length;
  const grade = passed ? passed + 2 : 0;
  return { minGrade: grade, maxGrade: grade, minScore: total, maxScore: total };
}
