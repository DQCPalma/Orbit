import { pathToFileURL } from 'node:url';
import { coordinate } from '../index.js';

export const EXAMPLES = Object.freeze([
  { name: 'Schedule a meeting', input: 'Schedule a 30 minute meeting with Ana next week.' },
  { name: 'Dinner with friends', input: 'Organise dinner with 6 friends in Lisbon this month, under €300.' },
  { name: 'Family holiday', input: 'Plan a one week family beach holiday during the next school break, with no overnight flights.' },
  { name: 'Pediatric appointment', input: 'Book a pediatric appointment for my child this week.' },
  { name: 'Focus time', input: 'Protect two uninterrupted hours of focus time before Friday.' },
  { name: 'Pilot roster week', input: 'Coordinate next week’s roster for qualified pilots and keep every flight covered.' }
]);

export function runExamples({ print = false } = {}) {
  const results = EXAMPLES.map(example => ({ ...example, result: coordinate(example.input) }));
  if (print) {
    for (const { name, result } of results) {
      console.log(`\n${name}`);
      console.log(`Category: ${result.intent.category}`);
      console.log(`Recommended: ${result.decision.selectedOption.title}`);
      console.log(`Plan: ${result.recommendedPlan.actions.map(action => action.title).join(' → ')}`);
    }
  }
  return results;
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) runExamples({ print: true });
