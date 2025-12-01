"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { db } from "@/firebase/firebaseConfig";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  DocumentData,
} from "firebase/firestore";

type Difficulty = "easy" | "average" | "hard";

interface Question {
  id: string;
  text: string;
  answers: string[];
  correctIndex: number;
  imageUrl?: string | null;
}

const difficultyLabels: Record<Difficulty, string> = {
  easy: "Easy",
  average: "Average",
  hard: "Hard",
};

const difficultyColors: Record<Difficulty, string> = {
  easy: "#22c55e",
  average: "#eab308",
  hard: "#f97316",
};

function activeCollectionName(difficulty: Difficulty) {
  return `questions_${difficulty}`;
}

function deletedCollectionName(difficulty: Difficulty) {
  return `questions_deleted_${difficulty}`;
}

export default function RecyclePage() {
  const router = useRouter();

  const [selectedDifficulty, setSelectedDifficulty] =
    useState<Difficulty>("easy");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(true);

  // fullscreen preview
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Guard login
  useEffect(() => {
    if (typeof window !== "undefined") {
      const loggedIn = localStorage.getItem("azmath_admin_logged_in");
      if (loggedIn !== "true") {
        router.push("/");
      }
    }
  }, [router]);

  // Listen to DELETED questions per difficulty
  useEffect(() => {
    setLoadingQuestions(true);
    const colRef = collection(db, deletedCollectionName(selectedDifficulty));
    const q = query(colRef, orderBy("deletedAt", "desc"));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: Question[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data() as DocumentData;
        return {
          id: docSnap.id,
          text: data.text ?? "",
          answers: data.answers ?? [],
          correctIndex: data.correctIndex ?? 0,
          imageUrl: data.imageUrl ?? null,
        };
      });
      setQuestions(list);
      setLoadingQuestions(false);
    });

    return () => unsubscribe();
  }, [selectedDifficulty]);

  const handleRestore = async (q: Question) => {
    const ok = window.confirm(
      "Are you sure you want to restore this question back to Active?"
    );
    if (!ok) return;

    try {
      const activeColRef = collection(
        db,
        activeCollectionName(selectedDifficulty)
      );
      await addDoc(activeColRef, {
        text: q.text,
        answers: q.answers,
        correctIndex: q.correctIndex,
        difficulty: selectedDifficulty,
        imageUrl: q.imageUrl || null,
        createdAt: serverTimestamp(),
        restoredAt: serverTimestamp(),
      });

      const deletedDocRef = doc(
        db,
        deletedCollectionName(selectedDifficulty),
        q.id
      );
      await deleteDoc(deletedDocRef);
    } catch (err) {
      console.error(err);
      alert("Failed to restore. Check console.");
    }
  };

  const handleLogout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("azmath_admin_logged_in");
    }
    router.push("/");
  };

  return (
    <>
      {/* FULLSCREEN IMAGE PREVIEW */}
      {previewImageUrl && (
        <div
          onClick={() => setPreviewImageUrl(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.9)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 50,
            cursor: "zoom-out",
          }}
        >
          <img
            src={previewImageUrl}
            alt="Deleted question"
            style={{
              maxWidth: "96vw",
              maxHeight: "96vh",
              borderRadius: "16px",
              border: "1px solid rgba(148,163,184,0.7)",
              boxShadow: "0 25px 60px rgba(0,0,0,0.9)",
            }}
          />
        </div>
      )}

      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          background: "radial-gradient(circle at top, #020617 0, #000 65%)",
          color: "#e5e7eb",
        }}
      >
        {/* LEFT NAV */}
        <aside
          style={{
            width: "250px",
            padding: "20px 16px",
            borderRight: "1px solid rgba(31,41,55,0.9)",
            background:
              "linear-gradient(160deg, rgba(15,23,42,0.98), rgba(15,23,42,0.92))",
            position: "sticky",
            top: 0,
            alignSelf: "flex-start",
            minHeight: "100vh",
            boxShadow: "10px 0 30px rgba(0,0,0,0.5)",
          }}
        >
          <div style={{ marginBottom: "24px" }}>
            <div
              style={{
                fontSize: "13px",
                letterSpacing: "0.08em",
                color: "#9ca3af",
              }}
            >
              ADMIN PANEL
            </div>
            <h2
              style={{
                marginTop: "6px",
                fontSize: "20px",
                fontWeight: 700,
                letterSpacing: "0.03em",
              }}
            >
              Azmath Game
            </h2>
            <p
              style={{ fontSize: "12px", color: "#6b7280", marginTop: "4px" }}
            >
              Recycle Bin – restore deleted questions.
            </p>
          </div>

          <div
            style={{
              marginBottom: "18px",
              fontSize: "12px",
              color: "#9ca3af",
            }}
          >
            DIFFICULTY
          </div>

          <div
            style={{ display: "flex", flexDirection: "column", gap: "10px" }}
          >
            {(["easy", "average", "hard"] as Difficulty[]).map((d) => {
              const active = selectedDifficulty === d;
              return (
                <button
                  key={d}
                  onClick={() => setSelectedDifficulty(d)}
                  style={{
                    textAlign: "left",
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "12px",
                    border: active
                      ? `1px solid ${difficultyColors[d]}`
                      : "1px solid rgba(55,65,81,0.8)",
                    background: active
                      ? "linear-gradient(135deg, rgba(248,113,113,0.3), rgba(234,88,12,0.2))"
                      : "rgba(15,23,42,0.9)",
                    color: "#e5e7eb",
                    cursor: "pointer",
                    fontSize: "14px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <span>{difficultyLabels[d]}</span>
                  <span
                    style={{
                      width: "9px",
                      height: "9px",
                      borderRadius: "999px",
                      background: difficultyColors[d],
                      boxShadow: active
                        ? `0 0 0 4px ${difficultyColors[d]}33`
                        : "none",
                    }}
                  />
                </button>
              );
            })}
          </div>

          <div style={{ marginTop: "28px" }}>
            <div
              style={{
                fontSize: "12px",
                color: "#9ca3af",
                marginBottom: "8px",
              }}
            >
              VIEWS
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              <Link
                href="/dashboard"
                style={{
                  fontSize: "12px",
                  padding: "7px 10px",
                  borderRadius: "999px",
                  border: "1px solid rgba(55,65,81,0.9)",
                  background: "rgba(15,23,42,0.9)",
                  color: "#e5e7eb",
                  textDecoration: "none",
                }}
              >
                ● Active Questions
              </Link>
              <span
                style={{
                  fontSize: "12px",
                  padding: "7px 10px",
                  borderRadius: "999px",
                  border: "1px solid #f97316",
                  background: "rgba(248,113,113,0.14)",
                }}
              >
                ♻ Recycle Bin
              </span>
              <Link
                href="/dashboard/library"
                style={{
                  fontSize: "12px",
                  padding: "7px 10px",
                  borderRadius: "999px",
                  border: "1px solid rgba(55,65,81,0.9)",
                  background: "rgba(15,23,42,0.9)",
                  color: "#e5e7eb",
                  textDecoration: "none",
                }}
              >
                📚 Library
              </Link>
            </div>
          </div>

          <div style={{ marginTop: "32px" }}>
            <div
              style={{
                fontSize: "12px",
                color: "#9ca3af",
                marginBottom: "8px",
              }}
            >
              SESSION
            </div>
            <button
              onClick={handleLogout}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "999px",
                border: "1px solid rgba(248,113,113,0.6)",
                background: "rgba(127,29,29,0.3)",
                color: "#fecaca",
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              Logout
            </button>
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <main
          style={{
            flex: 1,
            padding: "20px 22px",
            maxWidth: "1100px",
            margin: "0 auto",
          }}
        >
          <header
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "20px",
            }}
          >
            <div>
              <h1
                style={{
                  fontSize: "22px",
                  fontWeight: 600,
                  letterSpacing: "0.03em",
                }}
              >
                {difficultyLabels[selectedDifficulty]} · Recycle Bin
              </h1>
              <p
                style={{
                  fontSize: "13px",
                  color: "#9ca3af",
                  marginTop: "4px",
                }}
              >
                Recently deleted questions. Restore them back to Active if
                needed.
              </p>
            </div>
            <div
              style={{
                padding: "8px 12px",
                borderRadius: "999px",
                background: "rgba(31,41,55,0.9)",
                border: "1px solid rgba(55,65,81,0.9)",
                fontSize: "12px",
                color: "#9ca3af",
              }}
            >
              Total deleted:{" "}
              <span style={{ color: "#e5e7eb", fontWeight: 600 }}>
                {questions.length}
              </span>
            </div>
          </header>

          <section
            style={{
              padding: "16px 16px 18px",
              borderRadius: "16px",
              background: "rgba(15,23,42,0.94)",
              border: "1px solid rgba(55,65,81,0.9)",
              boxShadow: "0 16px 40px rgba(0,0,0,0.6)",
              maxHeight: "80vh",
              overflowY: "auto",
            }}
          >
            <h2
              style={{
                fontSize: "15px",
                fontWeight: 600,
                marginBottom: "10px",
              }}
            >
              Deleted Questions
            </h2>
            {loadingQuestions ? (
              <p style={{ fontSize: "13px", color: "#9ca3af" }}>Loading…</p>
            ) : questions.length === 0 ? (
              <p style={{ fontSize: "13px", color: "#6b7280" }}>
                Recycle Bin is empty for this difficulty.
              </p>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                {questions.map((q, index) => (
                  <div
                    key={q.id}
                    style={{
                      padding: "10px 10px",
                      borderRadius: "12px",
                      background: "rgba(17,24,39,0.95)",
                      border: "1px solid rgba(55,65,81,0.9)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: "6px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "13px",
                          color: "#9ca3af",
                        }}
                      >
                        Q{index + 1}
                      </span>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <span
                          style={{
                            fontSize: "11px",
                            padding: "3px 8px",
                            borderRadius: "999px",
                            background: "rgba(31,41,55,0.9)",
                            color: "#9ca3af",
                          }}
                        >
                          Correct:{" "}
                          {["A", "B", "C", "D"][q.correctIndex] ?? "?"}
                        </span>
                        <button
                          onClick={() => handleRestore(q)}
                          style={{
                            fontSize: "11px",
                            padding: "3px 8px",
                            borderRadius: "999px",
                            border: "1px solid rgba(34,197,94,0.7)",
                            background: "rgba(22,163,74,0.4)",
                            color: "#bbf7d0",
                            cursor: "pointer",
                          }}
                        >
                          Restore
                        </button>
                      </div>
                    </div>

                    {/* SMALL IMAGE + TEXT SIDE-BY-SIDE */}
                    <div
                      style={{
                        display: "flex",
                        gap: "10px",
                        alignItems: "flex-start",
                      }}
                    >
                      {q.imageUrl && (
                        <div
                          style={{
                            width: "80px",
                            height: "80px",
                            borderRadius: "10px",
                            overflow: "hidden",
                            border: "1px solid rgba(55,65,81,0.9)",
                            flexShrink: 0,
                            cursor: "zoom-in",
                          }}
                          onClick={() =>
                            setPreviewImageUrl(q.imageUrl || null)
                          }
                        >
                          <img
                            src={q.imageUrl || undefined}
                            alt="Deleted question"
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              display: "block",
                            }}
                          />
                        </div>
                      )}

                      <div style={{ flex: 1 }}>
                        <p
                          style={{
                            fontSize: "14px",
                            fontWeight: 500,
                            marginBottom: "6px",
                          }}
                        >
                          {q.text}
                        </p>
                        <ul
                          style={{
                            listStyle: "none",
                            padding: 0,
                            margin: 0,
                            display: "flex",
                            flexDirection: "column",
                            gap: "4px",
                            fontSize: "13px",
                          }}
                        >
                          {q.answers.map((a, i) => {
                            const isCorrect = i === q.correctIndex;
                            return (
                              <li
                                key={i}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  padding: "4px 6px",
                                  borderRadius: "8px",
                                  background: isCorrect
                                    ? "rgba(22,163,74,0.18)"
                                    : "transparent",
                                  border: isCorrect
                                    ? "1px solid rgba(34,197,94,0.45)"
                                    : "1px solid transparent",
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: "11px",
                                    color: "#9ca3af",
                                    width: "16px",
                                  }}
                                >
                                  {["A", "B", "C", "D"][i]}.
                                </span>
                                <span>{a}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>
    </>
  );
}
