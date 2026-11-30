import { useCallback, useEffect, useState } from 'react';
import type { Core } from '../core';
import type {
  GroupSummary, QuestionView, SubmittedAnswer, SubmitResult,
} from '../core/types';
import { navigate, type SinglePracticeSource } from '../router';
import Breadcrumb from './Breadcrumb';
import QuestionCard from './QuestionCard';

/**
 * 只含一道题的练习：不属于任何一轮，没有本轮位置与下一题。
 * 作答与收藏都走应用核心，反馈后重新读取单题刷新排期与对错次数。
 */
export default function SinglePracticeView({
  core, questionId, groupId, from, groups, refreshGroups,
  onItemChange, showToast,
}: {
  core: Core;
  questionId: string;
  groupId: string;
  from: SinglePracticeSource;
  groups: GroupSummary[];
  refreshGroups: () => Promise<void>;
  onItemChange: (item: QuestionView | null) => void;
  showToast: (message: string) => void;
}) {
  const [question, setQuestion] = useState<QuestionView | null>(null);
  const [missing, setMissing] = useState(false);
  const [attemptNo, setAttemptNo] = useState(0);
  const groupName = groups.find((g) => g.group.id === groupId)?.group.name ?? '分组';

  const load = useCallback(() => {
    setQuestion(null);
    setMissing(false);
    onItemChange(null);
    void core.getQuestion(questionId).then(
      (found) => { setQuestion(found); onItemChange(found); },
      () => { setMissing(true); },
    );
  }, [core, questionId, onItemChange]);

  useEffect(() => { load(); }, [load]);

  function leave() {
    onItemChange(null);
    if (from === 'question') navigate({ name: 'question', questionId });
    else navigate({ name: 'group', groupId });
    void refreshGroups();
  }

  async function submitAnswer(answer: SubmittedAnswer): Promise<SubmitResult> {
    const outcome = await core.submitAnswer(questionId, answer);
    const refreshed = await core.getQuestion(questionId);
    setQuestion(refreshed);
    onItemChange(refreshed);
    void refreshGroups();
    return outcome;
  }

  function toggleFavorite() {
    if (!question) return;
    void core.setFavorite(question.id, !question.favorite).then((updated) => {
      setQuestion(updated);
      onItemChange(updated);
      showToast(updated.favorite ? '已收藏' : '已取消收藏');
      void refreshGroups();
    });
  }

  function practiceAgain() {
    setAttemptNo((count) => count + 1);
    load();
  }

  if (missing) {
    return (
      <>
        <Breadcrumb trail={['我的题库', groupName, '单题练习']} />
        <h1 className="text-t40 font-bold text-ink-2 mb-3 tracking-[-.3px]">单题练习</h1>
        <p className="text-t14 text-faint">题目不存在。</p>
        <button className="btn mt-4" type="button"
          onClick={() => navigate({ name: 'group', groupId })}>
          返回题目列表
        </button>
      </>
    );
  }
  if (!question) return null;

  const actions = (
    <div className="flex flex-wrap gap-[10px]">
      <button className="btn btn-primary btn-small btn-tap" type="button"
        onClick={leave}>
        完成
      </button>
      <button className="btn btn-ghost btn-small btn-tap" type="button"
        onClick={practiceAgain}>
        再练一次
      </button>
    </div>
  );

  return (
    <>
      <Breadcrumb trail={['我的题库', groupName, '单题练习']} />
      <div className="practice-head">
        <h1 className="m-0 text-t16 font-semibold text-ink-2">单题练习</h1>
        <span className="grow" />
        <button className="btn btn-ghost btn-small" type="button" onClick={leave}>
          退出
        </button>
      </div>
      <QuestionCard
        key={`${question.id}-${attemptNo}`}
        item={question}
        onSubmit={submitAnswer}
        onToggleFavorite={toggleFavorite}
        actions={actions}
      />
    </>
  );
}
