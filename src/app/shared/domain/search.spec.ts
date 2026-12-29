import { matches } from './search';

it.each([
  ['Plátano', 'platano', true],
  ['Piña', ' PIÑ ', true],
  ['Arroz', '', true],
  ['Arroz', 'pan', false],
])('matches(%j, %j)', (text, query, expected) => expect(matches(text, query)).toBe(expected));
