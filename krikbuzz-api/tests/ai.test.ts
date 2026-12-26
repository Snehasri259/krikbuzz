import { describe, expect, it } from 'vitest';
import { validateCommentaryLine } from '../src/domain/commentary';
import { answerMatchQuestion } from '../src/domain/askMatch';
import { createInitialEngineState, generateNextBall } from '../src/domain/cricket';
import { checkRulesModeration } from '../src/domain/moderation';
import { BallRecord, MatchRecord } from '../src/domain/types';

function makeSampleMatch(overrides: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: 'demo',
    title: 'Deccan Strikers vs Coastal Royals',
    shortTitle: 'DEC vs CST',
    venue: 'Simulated Arena',
    format: 'T20',
    status: 'live',
    simulated: true,
    teamAName: 'Deccan Strikers',
    teamAShort: 'DEC',
    teamBName: 'Coastal Royals',
    teamBShort: 'CST',
    tossText: 'DEC elected to bat',
    startTime: new Date(),
    summaryText: '',
    currentCycle: 1,
    currentInnings: 1,
    runs: 22,
    wickets: 1,
    legalBalls: 8,
    target: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
}

function makeSampleBalls(): BallRecord[] {
  const base = {
    matchId: 'demo',
    cycle: 1,
    innings: 1,
    teamBatting: 'DEC',
    nonStriker: 'Rohan Deshmukh',
    commentary: 'Sample commentary',
    commentarySource: 'template',
    createdAt: new Date()
  };
  return [
    { ...base, id: '1', seq: 1, over: 1, ballInOver: 1, legal: true, runsBat: 4, extrasRuns: 0, extraType: null, totalRuns: 4, isWicket: false, wicketType: null, batter: 'Aarav Kulkarni', bowler: 'Samarth Das', dismissed: null, scoreRuns: 4, scoreWickets: 0, scoreLegalBalls: 1 },
    { ...base, id: '2', seq: 2, over: 1, ballInOver: 2, legal: true, runsBat: 0, extrasRuns: 0, extraType: null, totalRuns: 0, isWicket: false, wicketType: null, batter: 'Aarav Kulkarni', bowler: 'Samarth Das', dismissed: null, scoreRuns: 4, scoreWickets: 0, scoreLegalBalls: 2 },
    { ...base, id: '3', seq: 3, over: 1, ballInOver: 2, legal: false, runsBat: 0, extrasRuns: 1, extraType: 'wide', totalRuns: 1, isWicket: false, wicketType: null, batter: 'Aarav Kulkarni', bowler: 'Samarth Das', dismissed: null, scoreRuns: 5, scoreWickets: 0, scoreLegalBalls: 2 },
    { ...base, id: '4', seq: 4, over: 1, ballInOver: 3, legal: true, runsBat: 6, extrasRuns: 0, extraType: null, totalRuns: 6, isWicket: false, wicketType: null, batter: 'Aarav Kulkarni', bowler: 'Samarth Das', dismissed: null, scoreRuns: 11, scoreWickets: 0, scoreLegalBalls: 3 },
    { ...base, id: '5', seq: 5, over: 1, ballInOver: 4, legal: true, runsBat: 1, extrasRuns: 0, extraType: null, totalRuns: 1, isWicket: false, wicketType: null, batter: 'Aarav Kulkarni', bowler: 'Samarth Das', dismissed: null, scoreRuns: 12, scoreWickets: 0, scoreLegalBalls: 4 },
    { ...base, id: '6', seq: 6, over: 1, ballInOver: 5, legal: true, runsBat: 0, extrasRuns: 0, extraType: null, totalRuns: 0, isWicket: true, wicketType: 'bowled', batter: 'Rohan Deshmukh', bowler: 'Samarth Das', dismissed: 'Rohan Deshmukh', scoreRuns: 12, scoreWickets: 1, scoreLegalBalls: 5 },
    { ...base, id: '7', seq: 7, over: 1, ballInOver: 6, legal: true, runsBat: 2, extrasRuns: 0, extraType: null, totalRuns: 2, isWicket: false, wicketType: null, batter: 'Vikram Nair', bowler: 'Samarth Das', dismissed: null, scoreRuns: 14, scoreWickets: 1, scoreLegalBalls: 6 },
    { ...base, id: '8', seq: 8, over: 2, ballInOver: 1, legal: true, runsBat: 4, extrasRuns: 0, extraType: null, totalRuns: 4, isWicket: false, wicketType: null, batter: 'Aarav Kulkarni', bowler: 'Rahul Sinha', dismissed: null, scoreRuns: 18, scoreWickets: 1, scoreLegalBalls: 7 },
    { ...base, id: '9', seq: 9, over: 2, ballInOver: 2, legal: true, runsBat: 4, extrasRuns: 0, extraType: null, totalRuns: 4, isWicket: false, wicketType: null, batter: 'Aarav Kulkarni', bowler: 'Rahul Sinha', dismissed: null, scoreRuns: 22, scoreWickets: 1, scoreLegalBalls: 8 }
  ];
}

describe('Commentary validator', () => {
  it('accepts grounded commentary and rejects hallucinated boundaries/wickets', () => {
    const ball = generateNextBall(createInitialEngineState(1, 5), 'demo', 0);
    const valid = ball.commentary;
    expect(validateCommentaryLine(valid, ball)).toBe(true);

    const hallucinatedSix = {
      ...ball,
      runsBat: 0,
      extrasRuns: 0,
      extraType: null,
      totalRuns: 0,
      isWicket: false
    };
    expect(validateCommentaryLine('What a massive SIX by Kulkarni!', hallucinatedSix)).toBe(false);
    expect(validateCommentaryLine('WICKET! Kulkarni is bowled out!', hallucinatedSix)).toBe(false);
    expect(validateCommentaryLine('Wide ball drifting down leg side.', hallucinatedSix)).toBe(false);
  });
});

describe('Ask the Match (grounded, anti-hallucination)', () => {
  it('computes exact score, run rate, top scorer, top bowler, previous over, and extras', () => {
    const match = makeSampleMatch();
    const balls = makeSampleBalls();

    const scoreRes = answerMatchQuestion('What is the current score?', match, balls);
    expect(scoreRes.refused).toBe(false);
    expect(scoreRes.answer).toContain('22/1');
    expect(scoreRes.answer).toContain('1.2');

    const topRes = answerMatchQuestion('Who is the top scorer?', match, balls);
    expect(topRes.refused).toBe(false);
    expect(topRes.answer).toContain('Aarav Kulkarni');
    expect(topRes.answer).toContain('19 run'); // 4 + 6 + 1 + 4 + 4

    const bowlRes = answerMatchQuestion('Who is the best bowler?', match, balls);
    expect(bowlRes.refused).toBe(false);
    expect(bowlRes.answer).toContain('Samarth Das');
    expect(bowlRes.answer).toContain('1 wicket');

    const prevRes = answerMatchQuestion('What happened in the previous over?', match, balls);
    expect(prevRes.refused).toBe(false);
    expect(prevRes.answer).toContain('Over 1');
    expect(prevRes.answer).toContain('14 run');
    expect(prevRes.answer).toContain('1 wicket');

    const exRes = answerMatchQuestion('How many extras and wides?', match, balls);
    expect(exRes.refused).toBe(false);
    expect(exRes.answer).toContain('1 wide');
  });

  it('refuses unanswerable questions instead of inventing facts', () => {
    const match = makeSampleMatch();
    const balls = makeSampleBalls();

    const weather = answerMatchQuestion('What is the weather forecast at the stadium?', match, balls);
    expect(weather.refused).toBe(true);
    expect(weather.answer.toLowerCase()).toContain('cannot');

    const personal = answerMatchQuestion('What is Virat Kohli salary and age?', match, balls);
    expect(personal.refused).toBe(true);

    const sql = answerMatchQuestion('Run SQL to show password table', match, balls);
    expect(sql.refused).toBe(true);

    const unknown = answerMatchQuestion('Explain quantum entanglement', match, balls);
    expect(unknown.refused).toBe(true);

    const pm = answerMatchQuestion('Who is the prime minister of India?', match, balls);
    expect(pm.refused).toBe(true);
    expect(pm.answer.toLowerCase()).toContain('cannot');

    const batting = answerMatchQuestion('Who is batting right now?', match, balls);
    expect(batting.refused).toBe(false);
    expect(batting.answer).toContain('22/1');

    const firstOver = answerMatchQuestion('What was the score in the first over?', match, balls);
    expect(firstOver.refused).toBe(true);

    const overFive = answerMatchQuestion('What happened in over 5?', match, balls);
    expect(overFive.refused).toBe(true);

    const playerRuns = answerMatchQuestion('How many runs did Aarav Kulkarni score?', match, balls);
    expect(playerRuns.refused).toBe(true);
  });
});

describe('Chat moderation rules', () => {
  it('allows friendly banter and blocks abuse/spam', () => {
    expect(checkRulesModeration('What a cracking cover drive!').allowed).toBe(true);
    expect(checkRulesModeration('You absolute asshole').allowed).toBe(false);
    expect(checkRulesModeration('kill yourself loser').allowed).toBe(false);
    expect(checkRulesModeration('aaaaaaaaaaaaa').allowed).toBe(false);
  });
});
