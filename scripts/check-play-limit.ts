// Checks the play-time limit logic used by Tidy the Closet and the trivia list.
import {
  INITIAL, LIMIT_MS, BREAK_MS, IDLE_RESET_MS, addPlay, answeredRight, answeredWrong, onBreak, pickQuestion, shouldAsk, shouldAskSolo,
  type PlayLimitState,
} from '../src/shared/playLimit';
import { TRIVIA } from '../src/shared/trivia';

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } };

const T0 = 1_700_000_000_000;
let s: PlayLimitState = INITIAL;
let t = T0;
const play = (secs: number) => { for (let i = 0; i < secs; i++) { t += 1000; s = addPlay(s, t); } };

play(1);
play(170);
ok(!shouldAsk(s, t), 'no question before 3 minutes');
play(15);
ok(shouldAsk(s, t), 'question after 3 minutes of play');

// A long jump between ticks (sleeping tab) adds at most 2 s.
const before = s.played;
s = addPlay(s, t + 60_000); t += 60_000;
ok(s.played - before <= 2000, 'a frozen timer cannot jump the clock');

// Time away resets.
t += IDLE_RESET_MS + 1000;
ok(!shouldAsk(s, t), 'five minutes away resets the count');
s = addPlay(s, t);
ok(s.played === 0, 'play restarts from zero after a long gap');

// Right answer: another full 3 minutes.
play(Math.ceil(LIMIT_MS / 1000) + 5);
ok(shouldAsk(s, t), 'asks again after another 3 minutes');
s = answeredRight(s, t);
ok(!shouldAsk(s, t) && s.played === 0, 'right answer resets the count');

// Wrong answer: a break with no questions during it.
play(Math.ceil(LIMIT_MS / 1000) + 5);
s = answeredWrong(s, t);
ok(onBreak(s, t + BREAK_MS - 1000), 'break still running near its end');
ok(!onBreak(s, t + BREAK_MS + 1), 'break over after 2.5 minutes');
ok(!shouldAsk(s, t + 1000), 'no question during a break');

// Solo asks at the earliest qualifying result, whether a win or a loss.
const atLimit = { ...INITIAL, played: LIMIT_MS, lastActive: t };
const overLimit = { ...atLimit, played: LIMIT_MS + 1 };
ok(!shouldAskSolo(INITIAL, t, 1), 'quick first solo round does not ask');
ok(shouldAskSolo(INITIAL, t, 2), 'two completed solo rounds ask even without much elapsed play');
ok(!shouldAskSolo(atLimit, t, 1), 'keeps the original strictly-over-three-minutes threshold');
ok(shouldAskSolo(overLimit, t, 1), 'the first solo round can ask once it passes three minutes');
ok(!shouldAskSolo(overLimit, t + IDLE_RESET_MS + 1, 1), 'idle solo time is discarded');
ok(!shouldAskSolo(answeredWrong(overLimit, t), t + 1000, 2), 'the cooldown wins over both triggers');
ok(!shouldAskSolo(answeredRight(overLimit, t), t, 0), 'a correct answer starts a fresh cycle');

// No repeats until every question was asked.
const ids = TRIVIA.map((q) => q.id);
ok(new Set(ids).size === ids.length, 'question ids are unique');
let q: PlayLimitState = INITIAL;
const seen = new Set<string>();
for (let i = 0; i < ids.length; i++) { const r = pickQuestion(q, ids); seen.add(r.id); q = r.state; }
ok(seen.size === ids.length, 'every question comes up once before any repeats');
const again = pickQuestion(q, ids);
ok(ids.includes(again.id) && again.state.asked.length === 1, 'the cycle starts over after all were asked');

for (const x of TRIVIA) {
  ok(x.answers.length === 3 && new Set(x.answers).size === 3, `three different answers: ${x.id}`);
  ok(!/rosie/i.test(x.q + x.answers.join(' ')), `no Rosie in ${x.id}`);
}

console.log(`play-limit: ${TRIVIA.length} questions, ${fails ? fails + ' failures' : 'all checks passed'}`);
if (fails) process.exit(1);
