'use strict';

const PROGRAMS = { food: 'food assistance', medical: 'medical assistance', cash: 'cash assistance', energy: 'energy assistance' };
const WORK = {
  employed: 'employed', self_employed: 'self-employed', unemployed: 'unemployed', retired: 'retired',
  unable_to_work: 'unable to work',
};
const usd = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/** A rule-based stand-in for a model. It is free, offline and predictable, which also suits tests. */
async function summarize(facts) {
  const children = facts.otherHouseholdMembers.filter((m) => m.approximateAge < 18).length;
  const gap = facts.monthlyIncomeDollars - facts.monthlyExpensesDollars;
  const statement = facts.applicantStatement.replace(/\s+/g, ' ').trim();
  const excerpt = statement.length > 240 ? `${statement.slice(0, 240).replace(/\s\S*$/, '')}…` : statement;

  const missingInformation = [];
  if (facts.monthlyIncomeDollars > 0) missingInformation.push('Proof of the reported monthly income.');
  if (facts.employmentStatus === 'unemployed') missingInformation.push('The date the last job ended.');
  if (facts.employmentStatus === 'self_employed') missingInformation.push('Recent business income records.');
  if (facts.program === 'energy') missingInformation.push('A recent utility bill.');

  const questionsForCaseworker = [];
  if (facts.monthlyIncomeDollars === 0 && facts.monthlyExpensesDollars > 0) {
    questionsForCaseworker.push('How is the household covering its expenses with no reported income?');
  } else if (gap < 0) {
    questionsForCaseworker.push('Are the reported expenses above income a recent change or ongoing?');
  }
  if (facts.demoIncomeCheck === 'over_limit') {
    questionsForCaseworker.push('Has income changed recently, or does it vary from month to month?');
  }
  if (!questionsForCaseworker.length) questionsForCaseworker.push('Has anything changed since the application was submitted?');

  return {
    model: 'mock-rules-v1',
    summary: {
      overview: `The applicant, about ${facts.applicantAge}, is asking for ${PROGRAMS[facts.program]} for a household of ` +
        `${facts.householdSize}. They report being ${WORK[facts.employmentStatus]}. In their words: “${excerpt}”`,
      keyFacts: [
        `Household of ${facts.householdSize}, including ${children} ${children === 1 ? 'child' : 'children'} under 18.`,
        `Reported monthly income: ${usd(facts.monthlyIncomeDollars)}.`,
        `Reported monthly expenses: ${usd(facts.monthlyExpensesDollars)}.`,
        gap < 0 ? `Expenses are ${usd(-gap)} more than income each month.` : `Income covers expenses with ${usd(gap)} left each month.`,
      ],
      missingInformation,
      questionsForCaseworker,
    },
  };
}

module.exports = { summarize };
