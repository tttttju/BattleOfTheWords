import { gradeNames } from './chinese-grade-questions';
import { firstGrade, secondGrade } from './chinese-grades-lower';
import { thirdGrade, fourthGrade } from './chinese-grades-middle';
import { fifthGrade, sixthGrade } from './chinese-grades-upper';
import { createStudyCatalog } from './study-catalog';

const chineseCatalog = createStudyCatalog('chinese', [firstGrade, secondGrade, thirdGrade, fourthGrade, fifthGrade, sixthGrade].map((grade, index) => ({
  ...grade,
  id: `builtin-chinese-grade-${index + 1}`,
  name: gradeNames[index],
  unit: [...grade.upper, ...grade.lower].map(topic => topic.name).join('、'),
})));

export const CHINESE_STUDY_GRADES = chineseCatalog.grades;
export const CHINESE_GRADE_PACKS = CHINESE_STUDY_GRADES.map(grade => grade.pack);
export const chineseStudyForPack = chineseCatalog.find;
