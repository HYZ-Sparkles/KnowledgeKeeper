import { describe, it, expect } from 'vitest';
import { createCore } from './index';
import {
  fixedClock, fixedRandom, memoryAdapter, observeBackup,
} from './helpers';
import type { QuestionInput, Random } from './types';

/**
 * 单题练习的可执行契约：只穿过应用核心接口，断言可观察的返回值与状态。
 * 单题练习复用读取单题、提交作答、切换收藏三个既有能力，因此这些测试
 * 是 characterization tests——核心无需新增方法即可满足。
 *
 * 作答 ID 也从注入的随机源取样，会推进洗牌取样点；用 fixedRandom 的
 * mark / rewind 回放到同一取样点，才能只比较队列定义有没有被改动。
 */
const TODAY = '2026-01-10T09:00:00Z';

function setup(random: Random = fixedRandom(1)) {
  const storage = memoryAdapter();
  const core = createCore({ storage, clock: fixedClock(TODAY), random });
  return { core, storage };
}

/** 只看某道题的作答，避免每个用例重复写同一段过滤。 */
async function attemptsFor(
  core: { backup(): Promise<string> }, questionId: string,
) {
  return (await observeBackup(core)).attempts.filter(
    (attempt) => attempt.questionId === questionId,
  );
}

const singleInput = (stem: string, answer: string): QuestionInput => ({
  type: 'single',
  stem,
  options: [
    { letter: 'A', text: '甲' },
    { letter: 'B', text: '乙' },
    { letter: 'C', text: '丙' },
  ],
  answer: [answer],
  explanation: `${stem} 的解析`,
});

const multipleInput: QuestionInput = {
  type: 'multiple',
  stem: '哪些说法正确？',
  options: [
    { letter: 'A', text: '甲' },
    { letter: 'B', text: '乙' },
    { letter: 'C', text: '丙' },
  ],
  answer: ['A', 'B'],
  explanation: '多选解析',
};

const trueFalseInput: QuestionInput = {
  type: 'truefalse',
  stem: '这句话是对的。',
  options: [
    { letter: '√', text: '正确' },
    { letter: '×', text: '错误' },
  ],
  answer: ['√'],
  explanation: '',
};

const matchingInput: QuestionInput = {
  type: 'matching',
  stem: '把作者与作品对应起来',
  options: [],
  answer: [],
  explanation: '《呐喊》是小说集。',
  sharedOptions: [
    { letter: 'A', text: '鲁迅' },
    { letter: 'B', text: '茅盾' },
  ],
  subQuestions: [
    { stem: '《呐喊》的作者', type: 'single', answer: ['A'] },
    { stem: '《子夜》的作者', type: 'single', answer: ['B'] },
  ],
};

describe('应用核心 · 单题练习读取单题', () => {
  it('读取单题返回完整题型内容、排期、历史对错次数与收藏，无需进入任何一轮', async () => {
    const { core, storage } = setup();
    const [group] = await core.listGroups();
    const match = await core.createQuestion(matchingInput, group.group.id);
    await storage.putSchedule(match.id, { stage: 2, dueDate: '2026-01-08' });
    await storage.putAttempt({
      id: 'a-match-1', questionId: match.id, subIndex: 0,
      correct: true, at: '2026-01-08T09:00:00.000Z',
    });
    await storage.putAttempt({
      id: 'a-match-2', questionId: match.id, subIndex: 1,
      correct: false, at: '2026-01-08T09:00:00.000Z',
    });
    await core.setFavorite(match.id, true);

    const found = await core.getQuestion(match.id);

    expect(found).toMatchObject({
      id: match.id,
      groupId: group.group.id,
      type: 'matching',
      stem: '把作者与作品对应起来',
      explanation: '《呐喊》是小说集。',
      sharedOptions: matchingInput.sharedOptions,
      subQuestions: matchingInput.subQuestions,
      favorite: true,
      schedule: { stage: 2, dueDate: '2026-01-08' },
      correctCount: 1,
      wrongCount: 1,
    });
  });

  it('题目不存在时读取单题 reject，界面据此显示题目不存在', async () => {
    const { core } = setup();
    await expect(core.getQuestion('q-gone')).rejects.toThrow('题目不存在');
  });
});

describe('应用核心 · 单题练习作答判定', () => {
  it('按题目 ID 提交：单选题与判断题精确匹配一个字母，多选题按字母集合精确判定', async () => {
    const { core } = setup();
    const [group] = await core.listGroups();
    const one = await core.createQuestion(
      singleInput('单选？', 'A'), group.group.id,
    );
    const judged = await core.createQuestion(trueFalseInput, group.group.id);
    const many = await core.createQuestion(multipleInput, group.group.id);

    expect(await core.submitAnswer(one.id, ['A']))
      .toMatchObject({ questionId: one.id, correct: true, correctAnswer: ['A'] });
    expect(await core.submitAnswer(one.id, ['B']))
      .toMatchObject({ correct: false, correctAnswer: ['A'] });
    expect(await core.submitAnswer(judged.id, ['√']))
      .toMatchObject({ correct: true, correctAnswer: ['√'] });
    expect(await core.submitAnswer(judged.id, ['×']))
      .toMatchObject({ correct: false, correctAnswer: ['√'] });
    expect((await core.submitAnswer(many.id, ['B', 'A'])).correct).toBe(true);
    expect((await core.submitAnswer(many.id, ['A'])).correct).toBe(false);
    expect((await core.submitAnswer(many.id, ['A', 'B', 'C'])).correct).toBe(false);
  });

  it('匹配题整题一次提交、逐子题各记一条作答，任一子题错则整题错', async () => {
    const { core } = setup();
    const [group] = await core.listGroups();
    const match = await core.createQuestion(matchingInput, group.group.id);

    const allRight = await core.submitAnswer(match.id, [['A'], ['B']]);
    expect(allRight.correct).toBe(true);
    expect(allRight.correctAnswer).toEqual([]);
    expect(allRight.subResults).toEqual([
      { subIndex: 0, correct: true, submitted: ['A'], correctAnswer: ['A'] },
      { subIndex: 1, correct: true, submitted: ['B'], correctAnswer: ['B'] },
    ]);
    const attempts = await attemptsFor(core, match.id);
    expect(attempts).toHaveLength(2);
    expect(attempts.map((a) => a.subIndex)).toEqual([0, 1]);

    const oneWrong = await core.submitAnswer(match.id, [['B'], ['B']]);
    expect(oneWrong.correct).toBe(false);
    expect(oneWrong.subResults?.map((sub) => sub.correct)).toEqual([
      false, true,
    ]);
    expect(oneWrong.after).toEqual({ stage: 1, dueDate: '2026-01-11' });
  });
});

describe('应用核心 · 单题练习照常影响排期', () => {
  it('到期错题这次作答算一次复习：答对推进间隔、答错回到第 1 个间隔', async () => {
    const { core, storage } = setup();
    const [group] = await core.listGroups();
    const due = await core.createQuestion(
      singleInput('到期题？', 'B'), group.group.id,
    );
    await storage.putSchedule(due.id, { stage: 2, dueDate: '2026-01-09' });

    const reviewed = await core.submitAnswer(due.id, ['B']);
    expect(reviewed.before).toEqual({ stage: 2, dueDate: '2026-01-09' });
    expect(reviewed.after).toEqual({ stage: 3, dueDate: '2026-01-14' });
    expect((await core.getQuestion(due.id)).schedule).toEqual(reviewed.after);

    const relapsed = await core.submitAnswer(due.id, ['A']);
    expect(relapsed.before).toEqual(reviewed.after);
    expect(relapsed.after).toEqual({ stage: 1, dueDate: '2026-01-11' });
  });

  it('从未做错的题答错开始排期、答对不排期；完成复习后再答错重新成为错题', async () => {
    const { core, storage } = setup();
    const [group] = await core.listGroups();
    const fresh = await core.createQuestion(
      singleInput('新题？', 'B'), group.group.id,
    );
    const done = await core.createQuestion(
      singleInput('已完成题？', 'B'), group.group.id,
    );
    await storage.putSchedule(done.id, {
      stage: 0, dueDate: null, completed: true,
    });

    const right = await core.submitAnswer(fresh.id, ['B']);
    expect(right.after).toBe(right.before);
    expect((await observeBackup(core)).schedules[fresh.id]).toBeUndefined();

    const wrong = await core.submitAnswer(fresh.id, ['A']);
    expect(wrong.after).toEqual({ stage: 1, dueDate: '2026-01-11' });
    expect((await core.getQuestion(fresh.id)).schedule).toEqual(wrong.after);

    const stayed = await core.submitAnswer(done.id, ['B']);
    expect(stayed.after).toEqual(stayed.before);
    const relapsed = await core.submitAnswer(done.id, ['A']);
    expect(relapsed.after).toEqual({ stage: 1, dueDate: '2026-01-11' });
  });
});

describe('应用核心 · 单题练习前后轮保持原样', () => {
  it('重复练同一道题逐次累加作答，重新读取刷新对错次数与正确率', async () => {
    const random = fixedRandom();
    const { core } = setup(random);
    const [group] = await core.listGroups();
    const target = await core.createQuestion(
      singleInput('反复练？', 'B'), group.group.id,
    );
    await core.createQuestion(singleInput('乙？', 'B'), group.group.id);
    await core.createQuestion(singleInput('丙？', 'B'), group.group.id);
    random.mark();
    const baseline = (await core.startRound(group.group.id)).map((i) => i.id);
    const before = await observeBackup(core);

    for (const answer of [['B'], ['A'], ['A'], ['B']]) {
      await core.submitAnswer(target.id, answer);
    }

    const refreshed = await core.getQuestion(target.id);
    expect([refreshed.correctCount, refreshed.wrongCount]).toEqual([2, 2]);
    expect(refreshed.schedule).toEqual({ stage: 2, dueDate: '2026-01-12' });
    const attempts = await attemptsFor(core, target.id);
    expect(attempts.map((a) => a.correct)).toEqual([true, false, false, true]);
    expect((await core.listGroups())[0].correctRate).toBe(0.5);

    const after = await observeBackup(core);
    expect(after.groups).toEqual(before.groups);
    expect(after.questions).toEqual(before.questions);
    expect(Object.keys(after).sort()).toEqual([
      'attempts', 'groups', 'meta', 'questions', 'schedules', 'schemaVersion',
    ]);
    expect(after.schemaVersion).toBe(1);
    random.rewind();
    expect((await core.startRound(group.group.id)).map((i) => i.id))
      .toEqual(baseline);
  });

  it('单题练习后到期错题仍在最前，队列长度与顺序不变', async () => {
    const random = fixedRandom();
    const { core, storage } = setup(random);
    const [group] = await core.listGroups();
    const older = await core.createQuestion(
      singleInput('最早到期？', 'B'), group.group.id,
    );
    const newer = await core.createQuestion(
      singleInput('较晚到期？', 'B'), group.group.id,
    );
    const plain = await core.createQuestion(
      singleInput('普通题？', 'B'), group.group.id,
    );
    await storage.putSchedule(older.id, { stage: 1, dueDate: '2026-01-05' });
    await storage.putSchedule(newer.id, { stage: 2, dueDate: '2026-01-09' });
    random.mark();
    const baseline = (await core.startRound(group.group.id)).map((i) => i.id);
    expect(baseline).toEqual([older.id, newer.id, plain.id]);

    await core.getQuestion(plain.id);
    await core.submitAnswer(plain.id, ['B']);

    random.rewind();
    expect((await core.startRound(group.group.id)).map((i) => i.id))
      .toEqual(baseline);
  });

  it('切换收藏只改「只看收藏」结果，排期、作答记录与轮队列不变', async () => {
    const { core } = setup();
    const [group] = await core.listGroups();
    const b = await core.createQuestion(
      singleInput('乙？', 'B'), group.group.id,
    );
    const baseline = (await core.startRound(group.group.id)).map((i) => i.id);
    const before = await observeBackup(core);

    const liked = await core.setFavorite(b.id, true);
    expect(liked.favorite).toBe(true);
    expect(liked.schedule).toEqual({ stage: 0, dueDate: null });
    expect([liked.correctCount, liked.wrongCount]).toEqual([0, 0]);
    expect((await core.listQuestions(group.group.id, { favoriteOnly: true }))
      .map((q) => q.id)).toEqual([b.id]);
    expect((await core.getQuestion(b.id)).favorite).toBe(true);

    const after = await observeBackup(core);
    expect(after.schemaVersion).toBe(1);
    expect(after.schedules).toEqual(before.schedules);
    expect(after.attempts).toEqual(before.attempts);
    expect((await core.startRound(group.group.id)).map((i) => i.id))
      .toEqual(baseline);

    await core.setFavorite(b.id, false);
    expect(await core.listQuestions(group.group.id, { favoriteOnly: true }))
      .toEqual([]);
  });
});
