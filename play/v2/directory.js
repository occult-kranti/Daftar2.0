export const directory = [
  ['Engineering', 'Daisy', 'Write a technical implementation plan'],
  ['Quality Assurance', 'Arthur', 'Create an acceptance test plan'],
  ['Product Design', 'Henry', 'Propose an accessible interface'],
  ['Research', 'Inez', 'Summarize the supplied evidence'],
  ['Finance', 'Nora', 'Review the budget'],
  ['Operations', 'Donna', 'Coordinate work'],
];
export function recommend(prompt) {
  const s = prompt.trim().toLowerCase();
  if (!s) return null;
  if (/\b(budget|invoice|spend|financ)|予算|facture/.test(s)) return 4;
  if (/\b(test|quality|regression|review)|テスト/.test(s)) return 1;
  if (/\b(research|summari|sources|evidence)|要約|résum/.test(s)) return 3;
  if (/\b(design|interface|layout|accessib)|デザイン/.test(s)) return 2;
  if (/\b(code|engineer|implement|bug|restart|fix)|実装/.test(s)) return 0;
  return 5;
}
export const examples = [
  'Write a rollout plan for offline saves in a browser app. Include a rollback step.',
  'Create three test cases for a sign-in form. Give the expected result for each.',
  'Design a keyboard-friendly task list. Specify its empty and error states.',
  'Summarize the supplied notes and highlight what remains uncertain.',
  'Prepare a budget report',
  'Write a three-day launch checklist with owners for engineering, design and QA.',
];
