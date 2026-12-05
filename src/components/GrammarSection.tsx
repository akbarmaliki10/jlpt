import { useState } from "react";
import type { CardProgress, GrammarLesson } from "../types";
import { getStageInfo, isCardDue } from "../core/srs";
import { SpeakButton } from "./SpeakButton";
import { GrammarQuiz } from "./GrammarQuiz";
import { FuriganaText } from "./FuriganaText";

interface GrammarSectionProps {
  lessons: GrammarLesson[];
  grammarProgress: Record<string, CardProgress>;
  dueLessons: GrammarLesson[];
  onLessonCompleted: (
    lessonId: string,
    wrongCount: number,
    mode: "lesson" | "review" | "practice"
  ) => { prevStage: number; nextStage: number } | null;
}

type View =
  | { kind: "list" }
  | { kind: "lesson"; lesson: GrammarLesson }
  | { kind: "quiz"; lessons: GrammarLesson[]; mode: "lesson" | "review" | "practice" };

export function GrammarSection({
  lessons,
  grammarProgress,
  dueLessons,
  onLessonCompleted,
}: GrammarSectionProps) {
  const [view, setView] = useState<View>({ kind: "list" });
  const [showFurigana, setShowFurigana] = useState(true);
  const now = Date.now();

  const toggleFurigana = () => setShowFurigana((prev) => !prev);

  const buckets = {
    learning: 0,
    familiar: 0,
    strong: 0,
    master: 0,
    burned: 0,
  };

  for (const prog of Object.values(grammarProgress)) {
    const info = getStageInfo(prog.stage);
    if (info.bucket !== "new") buckets[info.bucket] += 1;
  }

  if (view.kind === "quiz") {
    return (
      <GrammarQuiz
        lessons={view.lessons}
        mode={view.mode}
        showFurigana={showFurigana}
        onToggleFurigana={toggleFurigana}
        onLessonCompleted={onLessonCompleted}
        onExit={() => setView({ kind: "list" })}
      />
    );
  }

  if (view.kind === "lesson") {
    const { lesson } = view;
    const prog = grammarProgress[lesson.id];
    const stageInfo = getStageInfo(prog?.stage ?? 0);

    return (
      <div className="session-wrap">
        <div className="topbar">
          <button className="btn" onClick={() => setView({ kind: "list" })}>
            ← All N4 Grammar
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              className="btn"
              style={{ padding: "5px 10px", fontSize: "0.82rem" }}
              onClick={toggleFurigana}
            >
              {showFurigana ? "Furigana: On" : "Furigana: Off"}
            </button>
            <span
              className={`pill ${
                stageInfo.bucket === "new" ? "pill-wolf" : "pill-green"
              }`}
            >
              {stageInfo.label}
            </span>
          </div>
        </div>

        <div className="card-stage grammar">
          <span className="card-type-chip">JLPT N4 Grammar Lesson</span>
          <h1
            className="card-prompt"
            style={{ fontSize: "clamp(2rem, 5vw, 3rem)", lineHeight: 1.5 }}
          >
            <FuriganaText text={lesson.pattern} enabled={showFurigana} />
          </h1>
          <div className="prompt-question">{lesson.title}</div>
        </div>

        <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <div className="grammar-section-label">Formation</div>
            <div className="grammar-formula">
              <FuriganaText text={lesson.formation} enabled={showFurigana} />
            </div>
          </div>
          <div>
            <div className="grammar-section-label">How It Works</div>
            <p className="grammar-explanation">
              <FuriganaText text={lesson.summary} enabled={showFurigana} />
            </p>
          </div>
          {lesson.keyPoints && lesson.keyPoints.length > 0 && (
            <div>
              <div className="grammar-section-label">Key Points &amp; Tips</div>
              <ul className="grammar-key-points">
                {lesson.keyPoints.map((point, i) => (
                  <li key={i}>
                    <FuriganaText text={point} enabled={showFurigana} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="exam-trap-box">
            <strong>⚠️ JLPT N4 Exam Trap:</strong>{" "}
            <FuriganaText text={lesson.examTrap} enabled={showFurigana} />
          </div>
        </div>

        <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <strong>Example Sentences</strong>
          {lesson.examples.map((ex, i) => (
            <div key={i} className="grammar-example-row">
              <div>
                <div className="grammar-example-jp">
                  <FuriganaText text={ex.jp} enabled={showFurigana} />
                </div>
                {!showFurigana && <div className="muted">{ex.reading}</div>}
                <div style={{ marginTop: 4 }}>{ex.en}</div>
                {ex.note && (
                  <div className="grammar-example-note">
                    💡 <FuriganaText text={ex.note} enabled={showFurigana} />
                  </div>
                )}
              </div>
              <SpeakButton text={ex.reading} />
            </div>
          ))}
        </div>

        <div className="topbar">
          <button className="btn" onClick={() => setView({ kind: "list" })}>
            Back
          </button>
          <button
            className="btn btn-primary"
            onClick={() =>
              setView({
                kind: "quiz",
                lessons: [lesson],
                mode: !prog ? "lesson" : isCardDue(prog, now) ? "review" : "practice",
              })
            }
          >
            Practice Exam Questions ({lesson.questions.length}) →
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="grid-2">
        <div className="panel">
          <div className="muted">Grammar Reviews Due</div>
          <div className="stat-value">{dueLessons.length}</div>
          <div className="muted" style={{ marginBottom: 14 }}>
            {dueLessons.length > 0
              ? "Scheduled N4 exam drills ready"
              : "All grammar reviews caught up"}
          </div>
          <button
            className="btn btn-primary"
            disabled={dueLessons.length === 0}
            onClick={() =>
              setView({
                kind: "quiz",
                lessons: dueLessons,
                mode: "review",
              })
            }
          >
            Start Grammar Reviews
          </button>
        </div>

        <div className="panel">
          <div className="muted">N4 Grammar Topics Studied</div>
          <div className="stat-value" style={{ color: "var(--orange)" }}>
            {Object.keys(grammarProgress).length}/{lessons.length}
          </div>
          <div className="muted" style={{ marginBottom: 14 }}>
            Pick any topic below to study &amp; solve JLPT exam questions
          </div>
          <button
            className="btn btn-orange"
            disabled={lessons.every((l) => Boolean(grammarProgress[l.id]))}
            onClick={() => {
              const nextNew = lessons.find((l) => !grammarProgress[l.id]);
              if (nextNew) setView({ kind: "lesson", lesson: nextNew });
            }}
          >
            Study Next New Topic
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="topbar">
          <strong>Grammar SRS Progress</strong>
          <button
            className="btn"
            style={{ padding: "5px 10px", fontSize: "0.82rem" }}
            onClick={toggleFurigana}
          >
            {showFurigana ? "Furigana: On" : "Furigana: Off"}
          </button>
        </div>
        <div className="srs-bar">
          <div className="srs-pill">
            <strong>{buckets.learning}</strong>
            <span>Learning</span>
          </div>
          <div className="srs-pill">
            <strong>{buckets.familiar}</strong>
            <span>Familiar</span>
          </div>
          <div className="srs-pill">
            <strong>{buckets.strong}</strong>
            <span>Strong</span>
          </div>
          <div className="srs-pill">
            <strong>{buckets.master}</strong>
            <span>Master</span>
          </div>
          <div className="srs-pill">
            <strong>{buckets.burned}</strong>
            <span>Burned</span>
          </div>
        </div>
      </div>

      <div className="deck-grid">
        {lessons.map((lesson) => {
          const prog = grammarProgress[lesson.id];
          const stageInfo = getStageInfo(prog?.stage ?? 0);
          const due = isCardDue(prog, now);
          const stageClass =
            stageInfo.bucket === "new"
              ? "pill-wolf"
              : stageInfo.bucket === "burned"
                ? "pill-orange"
                : "pill-green";

          return (
            <button
              key={lesson.id}
              type="button"
              className="deck-card grammar-topic-card"
              onClick={() => setView({ kind: "lesson", lesson })}
            >
              <div className="deck-card-top">
                <span className="pill pill-orange">N4 Grammar</span>
                <div style={{ display: "flex", gap: 6 }}>
                  {due && <span className="pill pill-red">Due</span>}
                  <span className={`pill ${stageClass}`}>{stageInfo.label}</span>
                </div>
              </div>
              <div className="deck-card-prompt" style={{ fontSize: "1.35rem", lineHeight: 1.7 }}>
                <FuriganaText text={lesson.pattern} enabled={showFurigana} />
              </div>
              <div className="deck-card-meaning">{lesson.title}</div>
              <div className="deck-card-notes">
                {lesson.questions.length} exam questions · Click to study
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}
