import { useEffect, useState } from 'react';
import { isDue, localDay } from '../core';
import type { Core } from '../core';
import type {
  GroupSummary, QuestionView, RoundItem, SubmittedAnswer, SubmitResult,
} from '../core/types';
import { navigate } from '../router';
import Breadcrumb from './Breadcrumb';
import QuestionCard from './QuestionCard';

/** One practice round; the core owns ordering, grading and scheduling. */
export default function PracticeView({
  core, groupId, groups, refreshGroups, onItemChange, showToast,
}: {
  core: Core;
  groupId: string;
  groups: GroupSummary[];
  refreshGroups: () => Promise<void>;
  onItemChange: (item: RoundItem | null) => void;
  showToast: (message: string) => void;
}) {
  const [items, setItems] = useState<RoundItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [tally, setTally] = useState({ correct: 0, wrong: 0 });
  const [dueLeft, setDueLeft] = useState(0);

  const groupName = groups.find((g) => g.group.id === groupId)?.group.name ?? '分组';

  function startRound() {
    setItems(null);
    setIndex(0);
    setFinished(false);
    setTally({ correct: 0, wrong: 0 });
    setDueLeft(0);
    void core.startRound(groupId).then((list) => {
      setItems(list);
      const today = localDay(new Date());
      setDueLeft(list.filter((entry) => isDue(entry.schedule, today)).length);
    }, () => setItems([]));
  }

  useEffect(() => { startRound(); }, [core, groupId]);

  function leave() {
    navigate({ name: 'group', groupId });
    void refreshGroups();
  }

  async function submitAnswer(answer: SubmittedAnswer): Promise<SubmitResult> {
    const item = items?.[index];
    if (!item) throw new Error('题目不存在');
    const wasDue = isDue(item.schedule, localDay(new Date()));
    const outcome = await core.submitAnswer(item.id, answer);
    if (wasDue) setDueLeft((count) => Math.max(0, count - 1));
    setTally((prev) => ({
      correct: prev.correct + (outcome.correct ? 1 : 0),
      wrong: prev.wrong + (outcome.correct ? 0 : 1),
    }));
    setItems((prev) => prev?.map((roundItem, position) => position === index
      ? {
        ...roundItem,
        correctCount: roundItem.correctCount + (outcome.correct ? 1 : 0),
        wrongCount: roundItem.wrongCount + (outcome.correct ? 0 : 1),
      }
      : roundItem) ?? null);
    return outcome;
  }

  async function toggleFavorite(next: boolean): Promise<QuestionView> {
    const item = items?.[index];
    if (!item) throw new Error('题目不存在');
    const updated = await core.setFavorite(item.id, next);
    setItems((prev) => prev?.map((roundItem, position) =>
      position === index
        ? { ...roundItem, favorite: updated.favorite }
        : roundItem) ?? null);
    return updated;
  }

  function next() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (items && index + 1 < items.length) {
      setIndex(index + 1);
    } else {
      setFinished(true);
    }
  }

  const item: QuestionView | null = items?.[index] ?? null;

  // The right rail describes the current question; the finished block has none.
  useEffect(() => {
    onItemChange(finished ? null : item);
  }, [item, finished, onItemChange]);

  const nextAction = (
    <button className="btn btn-small btn-tap" type="button" onClick={next}>
      下一题
    </button>
  );

  return (
    <>
      <Breadcrumb trail={['我的题库', groupName, '练习']} />
      {items === null ? null : items.length === 0 ? (
        <>
          <h1 className="text-t40 font-bold text-ink-2 mb-3 tracking-[-.3px]">练习</h1>
          <p className="text-t14 text-faint">这一组还没有可练习的题。</p>
          <button className="btn mt-4" type="button"
            onClick={leave}>回到题目列表</button>
        </>
      ) : finished ? (
        <>
          <h1 className="text-t40 font-bold text-ink-2 mb-3 tracking-[-.3px]">练习</h1>
          <div>
            <h2 className="text-t16 font-semibold text-ink-2 m-0 mb-[14px]">
              本轮完成：{items.length} 道，对 {tally.correct} 错 {tally.wrong}。
              下一轮已重新打乱。
            </h2>
            <div className="flex flex-wrap gap-[10px]">
              <button className="btn btn-primary" type="button"
                onClick={startRound}>开始下一轮</button>
              <button className="btn btn-ghost" type="button"
                onClick={leave}>回到题目列表</button>
            </div>
          </div>
        </>
      ) : item ? (
        <>
          <div className="practice-head">
            <span className="num">第 {index + 1} / {items.length}</span>
            <span className="bar">
              <i style={{ width: `${((index + 1) / items.length) * 100}%` }} />
            </span>
            <span>到期题 <b className="num font-semibold text-orange">{dueLeft}</b> 道未做</span>
            <span className="grow" />
            <button className="btn btn-ghost btn-small" type="button"
              onClick={leave}>退出练习</button>
          </div>
          <QuestionCard
            key={`${item.id}-${index}`}
            item={item}
            onSubmit={submitAnswer}
            onToggleFavorite={toggleFavorite}
            showToast={showToast}
            actions={nextAction}
          />
        </>
      ) : null}
    </>
  );
}
