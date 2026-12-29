import { invitationToken } from './invitation-link';

const token = 'a1'.repeat(32);

it.each([
  [`https://example.com/invitacion#${token}`, token],
  [`  https://example.com/invitacion#${token}\n`, token],
  [token, token],
  ['https://example.com/invitacion', null],
  [`https://example.com/invitacion#${token.slice(1)}`, null],
  ['Casa', null],
  ['', null],
])('invitationToken(%j)', (text, expected) => expect(invitationToken(text)).toBe(expected));
