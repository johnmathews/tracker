import { describe, expect, it } from 'vitest'
import {
  describeDemoProblem,
  describeKeepProblem,
  describeProblem,
  detailsIdProblem,
} from '@/lib/problems'

describe('detailsIdProblem', () => {
  it('says why an item’s notes or details can’t be saved under its id, or nothing', () => {
    expect(detailsIdProblem('sq', 'notes')).toBeNull()
    expect(detailsIdProblem('a/b', 'notes')).toBe(
      'This item’s notes can’t be saved: its id has a slash in it.',
    )
    expect(detailsIdProblem('..', 'details')).toBe(
      'This item’s details can’t be saved: its id isn’t one the server takes.',
    )
  })
})

describe('describeProblem', () => {
  it.each([
    [{ code: 'invalid' }, 'Wrong email or password. Check them and try again.'],
    [{ code: 'locked', retryAfter: 900 }, 'Too many attempts. Try again in 15 minutes.'],
    [{ code: 'locked' }, 'Too many attempts. Try again in 15 minutes.'],
    [{ code: 'locked', retryAfter: 61 }, 'Too many attempts. Try again in two minutes.'],
    [{ code: 'locked', retryAfter: 1 }, 'Too many attempts. Try again in one minute.'],
    [{ code: 'busy' }, 'The server is busy. Try again in a moment.'],
    [{ code: 'offline' }, 'Can’t reach the server. Check the connection and try again.'],
    [{ code: 'gone' }, 'This link has expired or was already used. Ask for a new one.'],
    [{ code: 'password' }, 'Use 10 to 256 characters.'],
    [{ code: 'guest' }, 'The demo can’t do this. Keep the account to use it.'],
    [{ code: 'error' }, 'Something went wrong. Try again.'],
  ] as const)('%j', (problem, text) => {
    expect(describeProblem(problem)).toBe(text)
  })
})

describe('describeDemoProblem (Try the demo)', () => {
  it.each([
    [
      { code: 'demo-full' },
      'The demo is full right now. Try again in an hour, or create an account.',
    ],
    [
      { code: 'too-many', retryAfter: 2400 },
      'Too many demos from this connection. Try again in 40 minutes.',
    ],
    [
      { code: 'too-many', retryAfter: 30 },
      'Too many demos from this connection. Try again in one minute.',
    ],
    [{ code: 'too-many' }, 'Too many demos from this connection. Try again in 60 minutes.'],
    [{ code: 'demo-off' }, 'The demo is turned off on this planner. Create an account instead.'],
    [{ code: 'offline' }, 'Can’t reach the server. Check the connection and try again.'],
  ] as const)('%j', (problem, text) => {
    expect(describeDemoProblem(problem)).toBe(text)
  })
})

describe('describeKeepProblem (Keep this account)', () => {
  it.each([
    [
      { code: 'exists' },
      'There’s already an account for that email. Sign out of the demo to sign in to it.',
    ],
    [
      { code: 'unsent' },
      'Some changes on this device haven’t reached the server yet. Try again once you’re online and they’ve been sent.',
    ],
    [{ code: 'not-guest' }, 'This account is already kept. There’s nothing more to do.'],
    [{ code: 'password' }, 'Use 10 to 256 characters.'],
    [
      { code: 'closed' },
      'New accounts are closed for now. Ask whoever runs this planner for an invite.',
    ],
  ] as const)('%j', (problem, text) => {
    expect(describeKeepProblem(problem)).toBe(text)
  })
})
