import { useEffect, useRef, useState } from "react";
import type { GrammarLesson, GrammarQuestion } from "../types";
import { getStageInfo } from "../core/srs";
import {
  playCelebrationSound,
  playCorrectSound,
  playLevelUpSound,
  playWrongSound,
} from "../core/sound";
import { Confetti } from "./Confetti";
import { SpeakButton } from "./SpeakButton";
import { FuriganaText } from "./FuriganaText";

interface QuizEntry {
  lesson: GrammarLesson;
  question: GrammarQuestion;
}

interface GrammarQuizProps {
  lessons: GrammarLesson[];
  mode: "lesson" | "review" | "practice";
  showFurigana: boolean;
  onToggleFurigana: () => void;
  onLessonCompleted: (
    lessonId: string,
    wrongCount: number,
    mode: "lesson" | "review" | "practice"
  ) => { prevStage: number; nextStage: number } | null;
  onExit: () => void;
}

export function GrammarQuiz({
  lessons,
  mode,
  showFurigana,
  onToggleFurigana,
  onLessonCompleted,
  onExit,
}: GrammarQuizProps) {
  const initialEntries: QuizEntry[] = lessons.flatMap((lesson) =>
    lesson.questions.map((question) => ({ lesson, question }))
  );

  const [queue, setQueue] = useState<QuizEntry[]>(initialEntries);
  const [passedIds, setPassedIds] = useState<Set<string>>(() => new Set());
  const [wrongByLesson, setWrongByLesson] = useState<Record<string, number>>({});
  const [stats, setStats] = useState({ correct: 0, wrong: 0 });
  const [turn, setTurn] = useState(0);

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [stageBadge, setStageBadge] = useState<{
    text: string;
    tone: "green" | "amber";
  } | null>(null);
  const [exitDir, setExitDir] = useState<"correct" | "wrong" | null>(null);

  const pendingQueueRef = useRef<QuizEntry[] | null>(null);
  const wrongShownAtRef = useRef<number>(0);
  const exitTimerRef = useRef<number | null>(null);

  const current = queue[0];
  const isComplete = !current;
  const totalQuestions = initialEntries.length;

  useEffect(() => {
    if (isComplete) playCelebrationSound();
  }, [isComplete]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  const handleSelect = (choiceIdx: number) => {
    if (!current || selectedIdx !== null) return;

    const isCorrect = choiceIdx === current.question.correctIndex;
    setSelectedIdx(choiceIdx);
    setStats((prev) => ({
      correct: prev.correct + (isCorrect ? 1 : 0),
      wrong: prev.wrong + (isCorrect ? 0 : 1),
    }));

    const [, ...rest] = queue;

    if (isCorrect) {
      const nextPassed = new Set(passedIds);
      nextPassed.add(current.question.id);
      setPassedIds(nextPassed);
      pendingQueueRef.current = rest;

      const allPassedForLesson = current.lesson.questions.every((q) =>
        nextPassed.has(q.id)
      );

      if (allPassedForLesson) {
        const wrongCount = wrongByLesson[current.lesson.id] ?? 0;
        const transition = onLessonCompleted(
          current.lesson.id,
          wrongCount,
          mode
        );
        if (transition) {
          const fromLabel = getStageInfo(transition.prevStage).label;
          const toLabel = getStageInfo(transition.nextStage).label;
          setStageBadge({
            text: `${fromLabel} → ${toLabel}`,
            tone: transition.nextStage >= transition.prevStage ? "green" : "amber",
          });
        } else {
          setStageBadge({ text: "Extra Practice Complete", tone: "green" });
        }
        playLevelUpSound();
      } else {
        setStageBadge(null);
        playCorrectSound();
      }
    } else {
      wrongShownAtRef.current = performance.now();
      setWrongByLesson((prev) => ({
        ...prev,
        [current.lesson.id]: (prev[current.lesson.id] ?? 0) + 1,
      }));
      const insertAt = Math.min(2, rest.length);
      pendingQueueRef.current = [
        ...rest.slice(0, insertAt),
        current,
        ...rest.slice(insertAt),
      ];
      setStageBadge({
        text: rest.length >= 2 ? "Re-queued (+2 turns)" : "Re-queued (end of queue)",
        tone: "amber",
      });
      playWrongSound();
    }
  };

  const handleAdvance = () => {
    if (selectedIdx === null || exitDir || !pendingQueueRef.current) return;
    const isCorrect = current && selectedIdx === current.question.correctIndex;
    if (!isCorrect && performance.now() - wrongShownAtRef.current < 300) return;

    setExitDir(isCorrect ? "correct" : "wrong");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      if (pendingQueueRef.current) {
        setQueue(pendingQueueRef.current);
        pendingQueueRef.current = null;
      }
      setSelectedIdx(null);
      setStageBadge(null);
      setExitDir(null);
      setTurn((t) => t + 1);
    }, reduced ? 0 : 160);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isComplete) return;
      if (selectedIdx === null) {
        if (e.key >= "1" && e.key <= "4") {
          handleSelect(Number(e.key) - 1);
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        handleAdvance();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (isComplete) {
    const total = stats.correct + stats.wrong;
    const accuracy = total > 0 ? Math.round((stats.correct / total) * 100) : 100;
    return (
      <div className="panel celebration-panel">
        <Confetti />
        <div className="celebration-badge">🎉</div>
        <h2 style={{ marginTop: 8 }}>
          {mode === "lesson"
            ? "Hooray! Grammar Topic Unlocked!"
            : "Hooray! Grammar Review Complete!"}
        </h2>
        <p className="muted">
          Completed {lessons.length} topic{lessons.length === 1 ? "" : "s"} ·
          Accuracy {accuracy}%
        </p>
        <button
          className="btn btn-primary"
          onClick={onExit}
          style={{ marginTop: 14 }}
        >
          Back to N4 Grammar
        </button>
      </div>
    );
  }

  const pct = Math.round((passedIds.size / Math.max(1, totalQuestions)) * 100);
  const isAnswered = selectedIdx !== null;
  const isCorrect =
    isAnswered && selectedIdx === current.question.correctIndex;

  const stageClass = [
    "card-stage",
    "grammar",
    exitDir === "correct" ? "exit-correct" : "",
    exitDir === "wrong" ? "exit-wrong" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="session-wrap">
      <div className="topbar">
        <button className="btn" onClick={onExit}>
          ← N4 Grammar
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            className="btn"
            style={{ padding: "5px 10px", fontSize: "0.82rem" }}
            onClick={onToggleFurigana}
          >
            {showFurigana ? "Furigana: On" : "Furigana: Off"}
          </button>
          <span className="muted">
            Questions: {passedIds.size}/{totalQuestions} · Queue: {queue.length}
          </span>
        </div>
      </div>

      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <div key={`${turn}-${current.question.id}`} className={stageClass}>
        {isCorrect && (
          <span className="card-burst-badge">
            ✓ {stageBadge?.text ?? "Correct!"}
          </span>
        )}
        <span className="card-type-chip">
          {current.question.format === "star"
            ? "★ JLPT N4 Sentence Order"
            : "JLPT N4 Grammar Fill-in-the-Blank"}
        </span>
        <div className="grammar-question-prompt">
          <FuriganaText text={current.question.prompt} enabled={showFurigana} />
        </div>
        <div className="prompt-question">
          {current.question.format === "star"
            ? "Pick the option that belongs in the ★ slot"
            : "Choose the best answer to complete the sentence"}
        </div>
      </div>

      <div className="choice-grid">
        {current.question.choices.map((choice, idx) => {
          let stateClass = "";
          if (isAnswered) {
            if (idx === current.question.correctIndex) stateClass = "choice-correct";
            else if (idx === selectedIdx) stateClass = "choice-wrong";
          }
          return (
            <button
              key={idx}
              type="button"
              className={`btn choice-btn ${stateClass}`}
              disabled={isAnswered}
              onClick={() => handleSelect(idx)}
            >
              <span className="choice-num">{idx + 1}</span>
              <span>
                <FuriganaText text={choice} enabled={showFurigana} />
              </span>
            </button>
          );
        })}
      </div>

      {isAnswered && (
        <div className={`feedback-drawer ${isCorrect ? "correct" : "wrong"}`}>
          <div className="feedback-header">
            <span className={`pill ${isCorrect ? "pill-green" : "pill-red"}`}>
              {isCorrect ? "Correct" : "Incorrect"}
            </span>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {stageBadge && (
                <span
                  className={`pill ${
                    stageBadge.tone === "green" ? "pill-green" : "pill-amber"
                  }`}
                >
                  {stageBadge.text}
                </span>
              )}
              <SpeakButton text={current.question.fullSentence} />
            </div>
          </div>

          <div style={{ marginBottom: 6, lineHeight: 1.85 }}>
            <strong>Pattern:</strong>{" "}
            <FuriganaText text={current.lesson.pattern} enabled={showFurigana} /> (
            {current.lesson.title})
          </div>
          {current.question.translation && (
            <div style={{ marginBottom: 8 }}>
              <strong>Meaning:</strong> {current.question.translation}
            </div>
          )}
          <div className="grammar-solution-text">
            <strong>Explanation:</strong>{" "}
            <FuriganaText text={current.question.solution} enabled={showFurigana} />
          </div>

          <div className="topbar" style={{ marginTop: 12 }}>
            <span className="muted">Press <strong>Enter</strong> to continue</span>
            <button className="btn btn-primary" onClick={handleAdvance}>
              Next ↵
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
