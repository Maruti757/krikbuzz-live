import React, { useState, useEffect, useCallback } from "react";
import {
  Activity,
  MessageSquare,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { api, cacheScorecard, getCachedScorecard } from "./api.js";
import { useAuth } from "./hooks/useAuth.js";
import { useMatchSocket } from "./hooks/useMatchSocket.js";
import { Header } from "./components/Header.jsx";
import { Scoreboard } from "./components/Scoreboard.jsx";
import { BallFeed } from "./components/BallFeed.jsx";
import { PredictionsPanel } from "./components/PredictionsPanel.jsx";
import { LeaderboardPanel } from "./components/LeaderboardPanel.jsx";
import { ChatPanel } from "./components/ChatPanel.jsx";
import { AskPanel } from "./components/AskPanel.jsx";
import { AuthModal } from "./components/AuthModal.jsx";
import { AdminPanel } from "./components/AdminPanel.jsx";
import { DeliveryStage } from "./components/DeliveryOverlay.jsx";

const MATCH_ID = "demo";

const MOBILE_TABS = [
  { id: "feed", label: "Live", icon: Activity },
  { id: "predict", label: "Predict", icon: Target },
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "ask", label: "AI Ask", icon: Sparkles },
  { id: "board", label: "Ranks", icon: Trophy },
];

export default function App() {
  const { user, login, signup, logout } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState("feed");

  const [scorecard, setScorecard] = useState(
    () => getCachedScorecard(MATCH_ID)?.scorecard || null,
  );
  const [isOfflineCache, setIsOfflineCache] = useState(false);
  const [connectedFans, setConnectedFans] = useState(null);
  const [balls, setBalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [toast, setToast] = useState(null);
  const [popupBall, setPopupBall] = useState(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    () =>
      typeof Notification !== "undefined" &&
      Notification.permission === "granted",
  );

  const showToast = useCallback((text, tone = "info") => {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const notifyWicket = useCallback(
    (ball) => {
      showToast(
        `WICKET! ${ball.dismissedPlayer || ball.batter} is out (${ball.wicketType})`,
        "wicket",
      );
      if (
        notificationsEnabled &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification(`WICKET · ${ball.battingTeam}`, {
            body: `${ball.overLabel}: ${ball.bowler} to ${ball.batter} — ${ball.wicketType}`,
            icon: "/icon.svg",
          });
        } catch {
          // ignore notification errors on unsupported contexts
        }
      }
    },
    [notificationsEnabled, showToast],
  );

  const mergeBall = useCallback((incoming) => {
    setBalls((prev) => {
      const idx = prev.findIndex((b) => b.seq === incoming.seq);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = { ...prev[idx], ...incoming };
        return next;
      }
      return [...prev, incoming].sort((a, b) => a.seq - b.seq);
    });
  }, []);

  const {
    status: wsStatus,
    replayedCount,
    syncLastSeq,
    resetLastSeq,
  } = useMatchSocket({
    matchId: MATCH_ID,
    onBall: (ball) => {
      setIsOfflineCache(false);
      mergeBall(ball);
      if (!ball.isReplay) {
        setPopupBall(ball);
        setTimeout(
          () => {
            setPopupBall((curr) => (curr?.seq === ball.seq ? null : curr));
          },
          ball.isWicket || ball.isSix || ball.isBoundary ? 2300 : 1850,
        );
      }
      if (ball.isWicket && !ball.isReplay) {
        notifyWicket(ball);
      }
    },
    onCommentary: ({ seq, commentary, commentarySource }) => {
      setBalls((prev) =>
        prev.map((b) =>
          b.seq === seq ? { ...b, commentary, commentarySource } : b,
        ),
      );
    },
    onScorecard: (nextScorecard) => {
      setIsOfflineCache(false);
      setScorecard(nextScorecard);
      cacheScorecard(MATCH_ID, nextScorecard);
    },
    onChat: (msg) => {
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg].slice(-100);
      });
    },
    onPredictionScored: ({ over, leaderboard: lb, scored }) => {
      if (Array.isArray(lb)) setLeaderboard(lb);
      if (user) {
        const mine = scored?.find((s) => s.userId === user.id);
        if (mine) {
          showToast(
            `Over ${over + 1} scored! ${mine.actualRuns} runs → +${mine.points} pts`,
            mine.points > 0 ? "success" : "info",
          );
          setPredictions((prev) =>
            prev.map((p) =>
              p.innings === mine.innings && p.over === mine.over
                ? {
                    ...p,
                    status: "scored",
                    actualRuns: mine.actualRuns,
                    actualBucket: mine.actualBucket,
                    points: mine.points,
                  }
                : p,
            ),
          );
        }
      }
    },
    onInningsSummary: (summary) => {
      showToast(
        `Innings ${summary.innings} complete! AI highlights ready.`,
        "success",
      );
    },
    onMatchReset: () => {
      resetLastSeq();
      setBalls([]);
      setPredictions([]);
      setLeaderboard([]);
      showToast("New live match cycle started!", "info");
    },
  });

  // Initial HTTP hydration
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [matchRes, ballsRes, lbRes, chatRes] = await Promise.all([
          api.getMatch(MATCH_ID),
          api.getBalls(MATCH_ID, 0),
          api.getLeaderboard(MATCH_ID),
          api.getChat(MATCH_ID),
        ]);
        if (!active) return;
        setScorecard(matchRes.scorecard);
        setConnectedFans(matchRes.match?.connectedFans ?? null);
        cacheScorecard(MATCH_ID, matchRes.scorecard);
        setIsOfflineCache(false);
        setBalls(ballsRes.balls || []);
        if (ballsRes.balls?.length > 0) {
          syncLastSeq(ballsRes.balls[ballsRes.balls.length - 1].seq);
        }
        setLeaderboard(lbRes.leaderboard || []);
        setChatMessages(chatRes.messages || []);
        setError(null);
      } catch (err) {
        if (!active) return;
        const cached = getCachedScorecard(MATCH_ID);
        if (cached?.scorecard) {
          setScorecard(cached.scorecard);
          setIsOfflineCache(true);
        } else {
          setError(
            "Unable to reach Krikbuzz Live server. Please ensure the backend is running.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [syncLastSeq]);

  // Load user predictions when signed in
  useEffect(() => {
    if (!user) {
      setPredictions([]);
      return;
    }
    api
      .getPredictions(MATCH_ID)
      .then((res) => setPredictions(res.predictions || []))
      .catch(() => {});
  }, [user]);

  const toggleNotifications = async () => {
    if (typeof Notification === "undefined") {
      showToast(
        "Browser notifications are not supported on this device.",
        "error",
      );
      return;
    }
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      setNotificationsEnabled(true);
      showToast("Wicket notifications enabled!", "success");
    } else {
      showToast("Notification permission denied.", "error");
    }
  };

  return (
    <div className="min-h-screen bg-pitch-950 text-slate-100 pb-20 lg:pb-8">
      <Header
        user={user}
        wsStatus={wsStatus}
        replayedCount={replayedCount}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={toggleNotifications}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={logout}
      />

      {/* Toast alert */}
      {toast && (
        <div className="fixed left-1/2 top-16 z-50 -translate-x-1/2 px-4 w-full max-w-md pointer-events-none">
          <div
            role="status"
            aria-live="assertive"
            className={`rounded-xl border px-4 py-2.5 text-center text-xs font-bold shadow-2xl animate-slide-in ${
              toast.tone === "wicket"
                ? "border-rose-400 bg-rose-600 text-white"
                : toast.tone === "success"
                  ? "border-emerald-400/50 bg-emerald-950 text-emerald-200"
                  : toast.tone === "error"
                    ? "border-rose-400/50 bg-rose-950 text-rose-200"
                    : "border-slate-700 bg-pitch-800 text-slate-100"
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl space-y-4 px-3 pt-4 sm:px-5">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        {/* Always-visible Live Scoreboard */}
        <Scoreboard
          scorecard={scorecard}
          isOfflineCache={isOfflineCache}
          connectedFans={connectedFans}
        />

        {/* Contained animated ball, stumps & 1/2/4/6/W stage (never overlaps any text) */}
        {balls.length > 0 && (
          <DeliveryStage
            lastBall={balls[balls.length - 1]}
            activePopup={popupBall}
          />
        )}

        {/* Admin-only simulation controls */}
        {user?.role === "admin" && <AdminPanel matchId={MATCH_ID} />}

        {/* Desktop 3-column layout */}
        <div className="hidden lg:grid lg:grid-cols-12 lg:gap-4 lg:items-start">
          <div className="lg:col-span-5 space-y-4">
            <BallFeed balls={balls} loading={loading} />
          </div>
          <div className="lg:col-span-4 space-y-4">
            <PredictionsPanel
              matchId={MATCH_ID}
              scorecard={scorecard}
              user={user}
              predictions={predictions}
              onPredicted={(p) => setPredictions((prev) => [p, ...prev])}
              onRequireAuth={() => setAuthOpen(true)}
            />
            <AskPanel matchId={MATCH_ID} />
          </div>
          <div className="lg:col-span-3 space-y-4">
            <LeaderboardPanel
              leaderboard={leaderboard}
              currentUserId={user?.id}
            />
            <ChatPanel
              matchId={MATCH_ID}
              messages={chatMessages}
              user={user}
              onRequireAuth={() => setAuthOpen(true)}
            />
          </div>
        </div>

        {/* Mobile tabbed layout */}
        <div className="lg:hidden">
          {mobileTab === "feed" && <BallFeed balls={balls} loading={loading} />}
          {mobileTab === "predict" && (
            <PredictionsPanel
              matchId={MATCH_ID}
              scorecard={scorecard}
              user={user}
              predictions={predictions}
              onPredicted={(p) => setPredictions((prev) => [p, ...prev])}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}
          {mobileTab === "chat" && (
            <ChatPanel
              matchId={MATCH_ID}
              messages={chatMessages}
              user={user}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}
          {mobileTab === "ask" && <AskPanel matchId={MATCH_ID} />}
          {mobileTab === "board" && (
            <LeaderboardPanel
              leaderboard={leaderboard}
              currentUserId={user?.id}
            />
          )}
        </div>
      </main>

      {/* Mobile bottom navigation bar */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-slate-800/90 bg-pitch-950/95 backdrop-blur-md lg:hidden"
      >
        {MOBILE_TABS.map(({ id, label, icon: Icon }) => {
          const active = mobileTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setMobileTab(id)}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-semibold transition ${
                active
                  ? "text-emerald-400"
                  : "text-slate-500 hover:text-slate-300"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onLogin={login}
        onSignup={signup}
      />
    </div>
  );
}
