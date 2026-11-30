import { useState, type ReactNode } from 'react';
import { localDay } from '../core';
import type {
  QuestionView, SubmittedAnswer, SubmitResult,
} from '../core/types';
import { TYPE_LABELS } from './labels';
import { scheduleConsequence, scheduleLabel } from './scheduleCopy';

function formatLetters(letters: readonly string[]): string {
  return letters.join(' ');
}

/** 只透传应用核心抛出的「题目不存在」，其余失败统一提示，避免误报。 */
function failureText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message === '题目不存在'
    ? error.message
    : fallback;
}

/**
 * 题目呈现层：题型标签、题干、选项、匹配题共用选项与子题、提交行、反馈与收藏。
 * 不知道「轮」或「单题练习」的存在——反馈里的结束动作由调用方提供。
 */
export default function QuestionCard({
  item, onSubmit, onToggleFavorite, showToast, actions,
}: {
  item: QuestionView;
  onSubmit: (answer: SubmittedAnswer) => Promise<SubmitResult>;
  onToggleFavorite: (next: boolean) => Promise<QuestionView>;
  showToast: (message: string) => void;
  actions?: ReactNode;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [subPicked, setSubPicked] = useState<string[][]>([]);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function toggle(letter: string) {
    if (result) return;
    if (item.type === 'multiple') {
      setPicked((prev) => prev.includes(letter)
        ? prev.filter((value) => value !== letter)
        : [...prev, letter].sort());
    } else {
      setPicked((prev) => (prev[0] === letter ? [] : [letter]));
    }
  }

  function toggleSub(subIndex: number, type: 'single' | 'multiple', letter: string) {
    if (result) return;
    setSubPicked((prev) => {
      const current = prev[subIndex] ?? [];
      const chosen = type === 'multiple'
        ? (current.includes(letter)
          ? current.filter((value) => value !== letter)
          : [...current, letter].sort())
        : (current[0] === letter ? [] : [letter]);
      const next = [...prev];
      next[subIndex] = chosen;
      return next;
    });
  }

  async function toggleFavorite() {
    try {
      const updated = await onToggleFavorite(!item.favorite);
      showToast(updated.favorite ? '已收藏' : '已取消收藏');
    } catch (error) {
      showToast(failureText(error, '收藏失败，请重试'));
    }
  }

  async function submit() {
    if (result || submitting) return;
    const subs = item.type === 'matching' ? (item.subQuestions ?? []) : [];
    if (item.type === 'matching') {
      if (subs.some((_, position) => (subPicked[position]?.length ?? 0) === 0)) {
        return;
      }
    } else if (picked.length === 0) return;
    const answer: SubmittedAnswer = item.type === 'matching'
      ? subs.map((_, position) => subPicked[position] ?? [])
      : picked;
    setSubmitting(true);
    try {
      setResult(await onSubmit(answer));
    } catch (error) {
      showToast(failureText(error, '提交失败，请重试'));
    } finally {
      setSubmitting(false);
    }
  }

  const subs = item.type === 'matching' ? (item.subQuestions ?? []) : [];
  const unanswered = subs.filter(
    (_, position) => (subPicked[position]?.length ?? 0) === 0,
  ).length;
  const canSubmit = item.type === 'matching'
    ? subs.length > 0 && unanswered === 0
    : picked.length > 0;
  const hint = item.type === 'matching'
    ? unanswered === subs.length
      ? `${subs.length} 个子题共用一组选项，全选完再提交`
      : unanswered > 0
        ? `还有 ${unanswered} 个子题没选`
        : '全部子题已选，可以提交'
    : picked.length > 0
      ? `已选 ${formatLetters(picked)}`
      : item.type === 'multiple' ? '可多选，全对才算对' : '选一个再提交';
  const wrongSubs = (result?.subResults ?? [])
    .map((sub, position) => ({ sub, position }))
    .filter(({ sub }) => !sub.correct);
  const wrongMulti = wrongSubs.some(
    ({ position }) => subs[position]?.type === 'multiple',
  );

  return (
    <>
      <div className="qlabel">
        <span className="qtype">{TYPE_LABELS[item.type]}</span>
        <span className="num">
          {scheduleLabel(
            item.schedule, item.correctCount, item.wrongCount,
            localDay(new Date()),
          )}
        </span>
        <button
          className={`favbtn ${item.favorite ? 'on' : ''}`}
          type="button"
          aria-pressed={item.favorite}
          onClick={() => void toggleFavorite()}
        >
          <StarIcon filled={item.favorite} />
          <span>{item.favorite ? '已收藏' : '收藏'}</span>
        </button>
      </div>
      <h2 className="qstem">{item.stem}</h2>
      {item.type === 'matching' ? (
        <div className="match">
          <div className="shared">
            <h3>共用选项</h3>
            <div className="shared-scroll">
              <ol>
                {item.sharedOptions?.map((option) => (
                  <li key={option.letter}>
                    <b>{option.letter}</b>
                    <span>{option.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <ul className="subs">
            {subs.map((sub, position) => {
              const verdict = result?.subResults?.[position];
              const chosen = subPicked[position] ?? [];
              return (
                <li className="sub" key={position}>
                  <div className="sub-q">
                    <i className="num">{position + 1}</i>
                    <span>{sub.stem}</span>
                    <span className="qtype">
                      {sub.type === 'multiple' ? '多选' : '单选'}
                    </span>
                  </div>
                  <div className="sub-opts">
                    {item.sharedOptions?.map((option) => {
                      const isAnswer = verdict?.correctAnswer.includes(option.letter)
                        ?? false;
                      const isMistake = !!verdict
                        && verdict.submitted.includes(option.letter)
                        && !isAnswer;
                      const classes = ['chip'];
                      if (verdict) {
                        if (isAnswer) classes.push('right');
                        if (isMistake) classes.push('wrong');
                      } else if (chosen.includes(option.letter)) {
                        classes.push('sel');
                      }
                      return (
                        <button
                          className={classes.join(' ')}
                          type="button"
                          key={option.letter}
                          disabled={!!result}
                          onClick={() => toggleSub(
                            position, sub.type, option.letter,
                          )}
                        >
                          {option.letter}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <ul className="opts">
          {item.options.map((option) => {
            const isAnswer = result?.correctAnswer.includes(option.letter) ?? false;
            const isMistake = !!result
              && picked.includes(option.letter) && !isAnswer;
            const classes = ['opt'];
            if (result) {
              if (isAnswer) classes.push('right');
              if (isMistake) classes.push('wrong');
            } else if (picked.includes(option.letter)) {
              classes.push('sel');
            }
            return (
              <li key={option.letter}>
                <button className={classes.join(' ')} type="button"
                  disabled={!!result}
                  onClick={() => toggle(option.letter)}>
                  <span className="lt">{option.letter}</span>
                  <span className="tx">{option.text}</span>
                  {isAnswer && <span className="tick">正确答案</span>}
                  {isMistake && <span className="tick bad">你的选择</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {result ? (
        <div className={`feedback ${result.correct ? '' : 'bad'}`}>
          <div className="fb-head">{result.correct ? '答对' : '答错'}</div>
          <div className="fb-body">
            {item.type === 'matching' ? (
              result.correct ? (
                <>全部子题都答对了。</>
              ) : (
                <>第 {wrongSubs.map(({ position }) => position + 1).join('、')}{' '}
                  个子题错了，整道题算答错</>
              )
            ) : result.correct ? (
              <>正确答案 <b>{formatLetters(result.correctAnswer)}</b></>
            ) : (
              <>你选的是 <b>{formatLetters(picked)}</b>，正确答案{' '}
                <b>{formatLetters(result.correctAnswer)}</b></>
            )}
            <div className="mt-[4px]">{scheduleConsequence(result)}</div>
            {!result.correct && (item.type === 'multiple' || wrongMulti) && (
              <div>漏选也算错。</div>
            )}
          </div>
          {item.explanation && (
            <div className="fb-exp"><b>解析</b>　{item.explanation}</div>
          )}
          <div className="fb-next">{actions}</div>
        </div>
      ) : (
        <div className="submit-row">
          <button className="btn btn-primary" type="button"
            disabled={!canSubmit || submitting}
            onClick={() => void submit()}>提交</button>
          <span className="hintline">{hint}</span>
        </div>
      )}
    </>
  );
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="15" height="15" viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="1.4" aria-hidden="true"
    >
      <path d="M12 3.6 14.7 9l6 .9-4.35 4.2 1.03 5.97L12 17l-5.38 3.07 1.03-5.97L3.3 9.9l6-.9L12 3.6Z" />
    </svg>
  );
}
