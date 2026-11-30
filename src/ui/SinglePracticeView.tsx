import { useEffect, useState } from 'react';
import type { Core } from '../core';
import type {
  GroupSummary, QuestionView, SubmittedAnswer, SubmitResult,
} from '../core/types';
import { navigate, type Route } from '../router';
import Breadcrumb from './Breadcrumb';
import QuestionCard from './QuestionCard';

/**
 * 只含一道题的练习：不属于任何一轮，没有本轮位置与下一题。
 * 作答与收藏都走应用核心，反馈后重新读取单题刷新排期与对错次数。
 */
type SinglePracticeRoute = Extract<Route, { name: 'single-practice' }>;

export default function SinglePracticeView({
  core, route, groups, refreshGroups, onItemChange, showToast,
}: {
  core: Core;
  route: SinglePracticeRoute;
  groups: GroupSummary[];
  refreshGroups: () => Promise<void>;
  onItemChange: (item: QuestionView | null) => void;
  showToast: (message: string) => void;
}) {
  const { questionId, groupId, from } = route;
  const [question, setQuestion] = useState<QuestionView | null>(null);
  const [missing, setMissing] = useState(false);
  const [attemptNo, setAttemptNo] = useState(0);
  const groupName = groups.find((g) => g.group.id === groupId)?.group.name ?? '分组';

  // 路由切换或「再练一次」都重新读取；active 防止晚到的读取覆盖新题目。
  useEffect(() => {
    let active = true;
    setMissing(false);
    onItemChange(null);
    void core.getQuestion(questionId).then(
      (found) => {
        if (!active) return;
        setQuestion(found);
        onItemChange(found);
      },
      () => { if (active) setMissing(true); },
    );
    return () => { active = false; };
  }, [core, questionId, onItemChange, attemptNo]);

  function leave() {
    onItemChange(null);
    if (from === 'question') navigate({ name: 'question', questionId });
    else navigate({ name: 'group', groupId });
    void refreshGroups();
  }

  async function submitAnswer(answer: SubmittedAnswer): Promise<SubmitResult> {
    const outcome = await core.submitAnswer(questionId, answer);
    try {
      const refreshed = await core.getQuestion(questionId);
      setQuestion(refreshed);
      onItemChange(refreshed);
    } catch {
      // 题目在此期间被删除：判定结果仍然有效，反馈照常显示。
    }
    void refreshGroups();
    return outcome;
  }

  async function toggleFavorite(next: boolean): Promise<QuestionView> {
    const updated = await core.setFavorite(questionId, next);
    setQuestion(updated);
    onItemChange(updated);
    void refreshGroups();
    return updated;
  }

  function practiceAgain() {
    setAttemptNo((count) => count + 1);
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
        showToast={showToast}
        actions={actions}
      />
    </>
  );
}
