import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Card, GrammarLesson, ProgressStore } from "./types";
import {
  getSession,
  loadCards,
  loadGrammar,
  loadProgress,
  logout,
  saveProgress,
} from "./api/storage";
import {
  applyReviewResult,
  getDueCards,
  getDueGrammarLessons,
  getNewLessons,
  graduateLessonCard,
  normalizeProgressStore,
  recordActivityStreak,
} from "./core/srs";
import { Dashboard } from "./components/Dashboard";
import { ReviewSession } from "./components/ReviewSession";
import { LessonSession } from "./components/LessonSession";
import { DeckBrowser } from "./components/DeckBrowser";
import { GrammarSection } from "./components/GrammarSection";
import { LoginScreen } from "./components/LoginScreen";
import { setSoundEnabled } from "./core/sound";

type Section = "kanji" | "grammar";
type KanjiMode = "dashboard" | "review" | "lesson" | "browse";
type AuthState = "checking" | "unauthenticated" | "authenticated";

export function App() {
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [authRequired, setAuthRequired] = useState(false);
  const [cards, setCards] = useState<Card[]>([]);
  const [grammarLessons, setGrammarLessons] = useState<GrammarLesson[]>([]);
  const [store, setStore] = useState<ProgressStore | null>(null);
  const storeRef = useRef<ProgressStore | null>(null);
  const [section, setSection] = useState<Section>("kanji");
  const [mode, setMode] = useState<KanjiMode>("dashboard");
  const [sessionCards, setSessionCards] = useState<Card[]>([]);
  const [soundOn, setSoundOn] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const hydrateDeck = useCallback(() => {
    setError(null);
    Promise.all([loadCards(), loadGrammar(), loadProgress()])
      .then(([loadedCards, loadedGrammar, loadedStore]) => {
        setCards(loadedCards);
        setGrammarLessons(loadedGrammar);
        storeRef.current = loadedStore;
        setStore(loadedStore);
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  useEffect(() => {
    getSession()
      .then((session) => {
        setAuthRequired(session.authRequired);
        if (session.authenticated) {
          setAuthState("authenticated");
          hydrateDeck();
        } else {
          setAuthState("unauthenticated");
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [hydrateDeck]);

  const commitStore = (next: ProgressStore) => {
    storeRef.current = next;
    setStore(next);
    saveProgress(next).catch((err) =>
      setError(err instanceof Error ? err.message : "Failed to save progress")
    );
  };

  const theme = store?.settings.theme ?? "light";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const now = Date.now();
  const dueCards = useMemo(
    () => (store ? getDueCards(cards, store.cards, now) : []),
    [cards, store, mode, section]
  );
  const lessonCards = useMemo(
    () => (store ? getNewLessons(cards, store, now) : []),
    [cards, store, mode, section]
  );
  const dueGrammar = useMemo(
    () => (store ? getDueGrammarLessons(grammarLessons, store.grammar, now) : []),
    [grammarLessons, store, section]
  );

  const handleCardCompleted = (cardId: string, wrongCount: number) => {
    const prev = storeRef.current;
    if (!prev) return { prevStage: 1, nextStage: 1 };

    const ts = Date.now();
    const existing = prev.cards[cardId];
    const updated = applyReviewResult(existing, cardId, wrongCount, ts);
    const withStreak = recordActivityStreak(prev.stats, ts);

    commitStore({
      ...prev,
      cards: { ...prev.cards, [cardId]: updated },
      stats: { ...withStreak, reviewsDone: withStreak.reviewsDone + 1 },
    });

    return { prevStage: existing?.stage ?? 1, nextStage: updated.stage };
  };

  const handleCardGraduated = (cardId: string) => {
    const prev = storeRef.current;
    if (!prev) return;

    const ts = Date.now();
    const withStreak = recordActivityStreak(prev.stats, ts);
    commitStore({
      ...prev,
      cards: { ...prev.cards, [cardId]: graduateLessonCard(cardId, ts) },
      stats: { ...withStreak, lessonsDone: withStreak.lessonsDone + 1 },
    });
  };

  const handleGrammarCompleted = (
    lessonId: string,
    wrongCount: number,
    quizMode: "lesson" | "review" | "practice"
  ) => {
    if (quizMode === "practice") return null;
    const prev = storeRef.current;
    if (!prev) return { prevStage: 0, nextStage: 1 };

    const ts = Date.now();
    const grammarMap = prev.grammar ?? {};
    const existing = grammarMap[lessonId];
    const updated =
      !existing || quizMode === "lesson"
        ? graduateLessonCard(lessonId, ts)
        : applyReviewResult(existing, lessonId, wrongCount, ts);
    const withStreak = recordActivityStreak(prev.stats, ts);

    commitStore({
      ...prev,
      grammar: { ...grammarMap, [lessonId]: updated },
      stats: { ...withStreak, reviewsDone: withStreak.reviewsDone + 1 },
    });

    return { prevStage: existing?.stage ?? 0, nextStage: updated.stage };
  };

  const handleUpdateDailyLimit = (dailyNewLimit: number) => {
    const prev = storeRef.current;
    if (!prev) return;
    commitStore({
      ...prev,
      settings: { ...prev.settings, dailyNewLimit },
    });
  };

  const handleToggleTheme = () => {
    const prev = storeRef.current;
    if (!prev) return;
    const nextTheme = theme === "dark" ? "light" : "dark";
    commitStore({
      ...prev,
      settings: { ...prev.settings, theme: nextTheme },
    });
  };

  const handleImportProgress = (imported: ProgressStore) => {
    commitStore(normalizeProgressStore(imported, Date.now()));
  };

  const handleLogout = async () => {
    await logout();
    storeRef.current = null;
    setStore(null);
    setMode("dashboard");
    setSection("kanji");
    setAuthState("unauthenticated");
  };

  if (error) {
    return (
      <div className="app-shell">
        <div className="panel">
          <strong>Error:</strong> {error}
        </div>
      </div>
    );
  }

  if (authState === "unauthenticated") {
    return (
      <LoginScreen
        onSuccess={() => {
          setAuthState("authenticated");
          hydrateDeck();
        }}
      />
    );
  }

  if (authState === "checking" || !store) {
    return (
      <div className="app-shell">
        <div className="panel">Loading JLPT N4 deck...</div>
      </div>
    );
  }

  const showSectionTabs = section === "grammar" || mode === "dashboard";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-badge">N4</span>
          <span>JLPT N4 Daily SRS</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            className="btn theme-toggle"
            style={{ padding: "5px 10px", fontSize: "0.82rem" }}
            onClick={handleToggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            <span key={theme} className="theme-icon">
              {theme === "dark" ? "☀️" : "🌙"}
            </span>
            {theme === "dark" ? "Light" : "Dark"}
          </button>
          <button
            className="btn"
            style={{ padding: "5px 10px", fontSize: "0.82rem" }}
            onClick={() => {
              const next = !soundOn;
              setSoundOn(next);
              setSoundEnabled(next);
            }}
          >
            {soundOn ? "Sound: On" : "Sound: Off"}
          </button>
          {authRequired && (
            <button
              className="btn"
              style={{ padding: "5px 10px", fontSize: "0.82rem" }}
              onClick={handleLogout}
            >
              Log out
            </button>
          )}
          <span className="muted">
            {authRequired ? "Cloud Blob · Auto-saved" : "Local JSON · Auto-saved"}
          </span>
        </div>
      </header>

      {showSectionTabs && (
        <nav className="section-tabs" aria-label="Study sections">
          <button
            className={`btn section-tab ${section === "kanji" ? "btn-primary" : ""}`}
            onClick={() => {
              setSection("kanji");
              setMode("dashboard");
            }}
          >
            Kanji &amp; Vocab
            {dueCards.length > 0 && (
              <span className="tab-count">{dueCards.length}</span>
            )}
          </button>
          <button
            className={`btn section-tab ${section === "grammar" ? "btn-orange" : ""}`}
            onClick={() => setSection("grammar")}
          >
            N4 Grammar &amp; Exam
            {dueGrammar.length > 0 && (
              <span className="tab-count">{dueGrammar.length}</span>
            )}
          </button>
        </nav>
      )}

      {section === "kanji" && mode === "dashboard" && (
        <Dashboard
          cards={cards}
          store={store}
          dueCount={dueCards.length}
          lessonCount={lessonCards.length}
          onStartReview={() => {
            setSessionCards(dueCards);
            setMode("review");
          }}
          onStartLessons={() => {
            setSessionCards(lessonCards);
            setMode("lesson");
          }}
          onBrowseDeck={() => setMode("browse")}
          onUpdateDailyLimit={handleUpdateDailyLimit}
          onImportProgress={handleImportProgress}
        />
      )}

      {section === "kanji" && mode === "browse" && (
        <DeckBrowser
          cards={cards}
          progressMap={store.cards}
          onExit={() => setMode("dashboard")}
        />
      )}

      {section === "kanji" && mode === "review" && (
        <ReviewSession
          cards={sessionCards}
          onCardCompleted={handleCardCompleted}
          onExit={() => setMode("dashboard")}
        />
      )}

      {section === "kanji" && mode === "lesson" && (
        <LessonSession
          cards={sessionCards}
          onCardGraduated={handleCardGraduated}
          onExit={() => setMode("dashboard")}
        />
      )}

      {section === "grammar" && (
        <GrammarSection
          lessons={grammarLessons}
          grammarProgress={store.grammar ?? {}}
          dueLessons={dueGrammar}
          onLessonCompleted={handleGrammarCompleted}
        />
      )}
    </div>
  );
}
