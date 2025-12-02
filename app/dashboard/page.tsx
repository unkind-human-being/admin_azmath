"use client";

import {
  FormEvent,
  useEffect,
  useState,
  ChangeEvent,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { db } from "@/firebase/firebaseConfig";
import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  DocumentData,
  deleteDoc,
  doc,
  updateDoc,
} from "firebase/firestore";

type Difficulty = "easy" | "average" | "hard";

interface Question {
  id: string;
  text: string;
  answers: string[];
  correctIndex: number;
  imageUrls?: string[]; // multiple image urls
}

/* --------------- DIFFICULTY LABELS & COLORS --------------- */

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

/* --------------- CLOUDINARY CONFIG --------------- */

const CLOUD_NAME = "dxo9ga32o"; // <- your working cloud name
const UPLOAD_PRESET = "budget_upload"; // <- your working preset

// Transform Cloudinary URL to WebP w/ auto quality
function toWebP(url: string): string {
  if (!url.includes("/upload/")) return url;
  return url.replace("/upload/", "/upload/f_webp,q_auto/");
}

async function uploadToCloudinary(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", UPLOAD_PRESET);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
    {
      method: "POST",
      body: form,
    }
  );

  const data = await res.json();

  if (!res.ok) {
    console.error("Cloudinary upload failed", data);
    throw new Error("Cloudinary upload failed");
  }

  const secureUrl = data.secure_url as string;
  return toWebP(secureUrl); // store WebP-optimized URL
}

/* --------------- SHAPES PICKER (same list as Library) --------------- */

interface ShapeOption {
  id: string;
  name: string; // label shown to user
  file: string; // file name inside public/shapes
}

const RAW_SHAPES: ShapeOption[] = [
  { id: "circle", name: "Circle", file: "circle.jpg" },
  { id: "decagon", name: "Decagon", file: "decagon.jpg" },
  {
    id: "equilateral-triangle",
    name: "Equilateral Triangle",
    file: "equilateral triangle.jpg",
  },
  { id: "heptagon", name: "Heptagon", file: "heptagon.jpg" },
  { id: "hexagon", name: "Hexagon", file: "hexagon.jpg" },
  { id: "kite", name: "Kite", file: "kite.jpg" },
  { id: "nonagon", name: "Nonagon", file: "nonagon.jpg" },
  {
    id: "obtuse-triangle",
    name: "Obtuse Triangle",
    file: "obtuse triangle.jpg",
  },
  { id: "octagon", name: "Octagon", file: "octagon.jpg" },
  { id: "oval", name: "Oval", file: "oval.jpg" },
  { id: "pentagon", name: "Pentagon", file: "pentagon.jpg" },
  { id: "rectangle", name: "Rectangle", file: "rectangle.jpg" },
  { id: "rhombus", name: "Rhombus", file: "rhombus.jpg" },
  {
    id: "right-angled-triangle",
    name: "Right Angled Triangle",
    file: "right angled triangle.jpg",
  },
  {
    id: "scale-triangle",
    name: "Scalene Triangle",
    file: "scale triangle.jpg",
  },
  {
    id: "semicircle",
    name: "Semicircle",
    file: "semicircle.jpg",
  },
  { id: "square", name: "Square", file: "square.jpg" },
];

// A–Z sorted for UX
const SHAPES: ShapeOption[] = [...RAW_SHAPES].sort((a, b) =>
  a.name.localeCompare(b.name)
);

function shapeSrc(file: string): string {
  return `/shapes/${encodeURIComponent(file)}`;
}

/* --------------- PAGE COMPONENT --------------- */

export default function DashboardPage() {
  const router = useRouter();

  const [selectedDifficulty, setSelectedDifficulty] =
    useState<Difficulty>("easy");
  const [questions, setQuestions] = useState<Question[]>([]);

  const [questionText, setQuestionText] = useState("");
  const [answers, setAnswers] = useState<string[]>(["", "", "", ""]);
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [formError, setFormError] = useState("");
  const [loadingQuestions, setLoadingQuestions] = useState(true);

  // image states (form) – multiple images
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // full-screen image preview for saved questions
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // shapes picker state
  const [showShapesPicker, setShowShapesPicker] = useState(false);
  const [shapeSearch, setShapeSearch] = useState("");

  // Guard: redirect to login if not logged in
  useEffect(() => {
    if (typeof window !== "undefined") {
      const loggedIn = localStorage.getItem("azmath_admin_logged_in");
      if (loggedIn !== "true") {
        router.push("/");
      }
    }
  }, [router]);

  // Listen to ACTIVE questions per difficulty
  useEffect(() => {
    setLoadingQuestions(true);
    const colRef = collection(db, activeCollectionName(selectedDifficulty));
    const q = query(colRef, orderBy("createdAt", "asc"));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: Question[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data() as DocumentData;

        // Support both new (imageUrls) and old (imageUrl) formats
        let imgArray: string[] = [];
        if (Array.isArray(data.imageUrls)) {
          imgArray = data.imageUrls.filter((x: unknown) => typeof x === "string");
        } else if (typeof data.imageUrl === "string" && data.imageUrl.trim()) {
          imgArray = [data.imageUrl];
        }

        return {
          id: docSnap.id,
          text: data.text ?? "",
          answers: data.answers ?? [],
          correctIndex: data.correctIndex ?? 0,
          imageUrls: imgArray,
        };
      });
      setQuestions(list);
      setLoadingQuestions(false);
    });

    return () => unsubscribe();
  }, [selectedDifficulty]);

  // handle selecting multiple images
  const handleImagesChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setImageFiles((prev) => [...prev, ...files]);
    const newPreviews = files.map((file) => URL.createObjectURL(file));
    setImagePreviews((prev) => [...prev, ...newPreviews]);
  };

  // clear selected images (before saving)
  const handleClearSelectedImages = () => {
    setImageFiles([]);
    setImagePreviews([]);
  };

  // remove single selected image (from form)
  const handleRemoveImageAtIndex = (index: number) => {
    setImageFiles((prev) => prev.filter((_, i) => i !== index));
    setImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  // add a shape image as "selected image" (optional)
  const handleAddShapeImage = async (shape: ShapeOption) => {
    try {
      const src = shapeSrc(shape.file);
      const res = await fetch(src);
      if (!res.ok) {
        console.error("Failed to fetch shape image", src);
        alert("Unable to load this shape image. Check console.");
        return;
      }

      const blob = await res.blob();
      const file = new File([blob], shape.file, {
        type: blob.type || "image/jpeg",
      });

      setImageFiles((prev) => [...prev, file]);
      const previewUrl = URL.createObjectURL(blob);
      setImagePreviews((prev) => [...prev, previewUrl]);

      setShowShapesPicker(false);
      setShapeSearch("");
    } catch (err) {
      console.error(err);
      alert("Something went wrong while adding the shape image.");
    }
  };

  const handleAddQuestion = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!questionText.trim()) {
      setFormError("Please enter a question.");
      return;
    }

    const trimmedAnswers = answers.map((a) => a.trim());
    if (trimmedAnswers.some((a) => !a)) {
      setFormError("Please fill in all 4 answers.");
      return;
    }

    if (correctIndex < 0 || correctIndex > 3) {
      setFormError("Please select a valid correct answer.");
      return;
    }

    if (questions.length >= 10) {
      setFormError("You already have 10 questions for this difficulty.");
      return;
    }

    try {
      setSaving(true);

      // optional Cloudinary upload (multiple images)
      let imageUrls: string[] = [];

      if (imageFiles.length > 0) {
        const uploaded: string[] = [];
        for (const f of imageFiles) {
          try {
            const url = await uploadToCloudinary(f);
            uploaded.push(url);
          } catch (err) {
            console.error("One image failed to upload", err);
          }
        }
        imageUrls = uploaded;
      }

      const colRef = collection(db, activeCollectionName(selectedDifficulty));
      await addDoc(colRef, {
        text: questionText.trim(),
        answers: trimmedAnswers,
        correctIndex,
        difficulty: selectedDifficulty,
        imageUrls, // store as array (WebP)
        createdAt: serverTimestamp(),
      });

      // Clear form
      setQuestionText("");
      setAnswers(["", "", "", ""]);
      setCorrectIndex(0);
      setImageFiles([]);
      setImagePreviews([]);
      setFormError("");
    } catch (err) {
      console.error(err);
      setFormError("Failed to save question. Check console for details.");
    } finally {
      setSaving(false);
    }
  };

  // Delete SINGLE question → move to deleted collection
  const handleDeleteQuestion = async (q: Question) => {
    const ok = window.confirm(
      "Are you sure you want to delete this question? It will be moved to the Recycle Bin."
    );
    if (!ok) return;

    try {
      const deletedColRef = collection(
        db,
        deletedCollectionName(selectedDifficulty)
      );
      await addDoc(deletedColRef, {
        text: q.text,
        answers: q.answers,
        correctIndex: q.correctIndex,
        difficulty: selectedDifficulty,
        imageUrls: q.imageUrls ?? [],
        createdAt: serverTimestamp(),
        deletedAt: serverTimestamp(),
      });

      const activeDocRef = doc(
        db,
        activeCollectionName(selectedDifficulty),
        q.id
      );
      await deleteDoc(activeDocRef);
    } catch (err) {
      console.error(err);
      alert("Failed to delete question. Check console.");
    }
  };

  // 🔥 Remove ALL images of a question
  const handleRemoveQuestionImages = async (q: Question) => {
    const ok = window.confirm(
      "Remove all images for this question? The question text and answers will stay."
    );
    if (!ok) return;

    try {
      const activeDocRef = doc(
        db,
        activeCollectionName(selectedDifficulty),
        q.id
      );
      await updateDoc(activeDocRef, { imageUrls: [] });
    } catch (err) {
      console.error(err);
      alert("Failed to remove images. Check console.");
    }
  };

  // Delete ALL questions in this difficulty → move all to deleted
  const handleDeleteAllQuestions = async () => {
    if (questions.length === 0) return;

    const ok = window.confirm(
      `Are you sure you want to delete ALL questions for ${difficultyLabels[selectedDifficulty]}? They will be moved to the Recycle Bin.`
    );
    if (!ok) return;

    try {
      for (const q of questions) {
        const deletedColRef = collection(
          db,
          deletedCollectionName(selectedDifficulty)
        );
        await addDoc(deletedColRef, {
          text: q.text,
          answers: q.answers,
          correctIndex: q.correctIndex,
          difficulty: selectedDifficulty,
          imageUrls: q.imageUrls ?? [],
          createdAt: serverTimestamp(),
          deletedAt: serverTimestamp(),
        });

        const activeDocRef = doc(
          db,
          activeCollectionName(selectedDifficulty),
          q.id
        );
        await deleteDoc(activeDocRef);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to delete all questions. Check console.");
    }
  };

  const handleLogout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("azmath_admin_logged_in");
    }
    router.push("/");
  };

  const filteredShapes = SHAPES.filter((shape) =>
    shape.name.toLowerCase().includes(shapeSearch.toLowerCase())
  );

  /* --------------- UI --------------- */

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
            alt="Preview"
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

      {/* SHAPES PICKER MODAL */}
      {showShapesPicker && (
        <div
          onClick={() => setShowShapesPicker(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.88)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 40,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "520px",
              maxHeight: "75vh",
              background: "rgba(15,23,42,0.98)",
              borderRadius: "18px",
              border: "1px solid rgba(55,65,81,0.9)",
              boxShadow: "0 25px 60px rgba(0,0,0,0.9)",
              padding: "14px 16px 16px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "4px",
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: "11px",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "#9ca3af",
                  }}
                >
                  Shape Library
                </div>
                <div
                  style={{
                    fontSize: "14px",
                    fontWeight: 600,
                    marginTop: "2px",
                  }}
                >
                  Insert Basic Shapes (optional)
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowShapesPicker(false)}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#9ca3af",
                  fontSize: "18px",
                  cursor: "pointer",
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            </div>

            <p
              style={{
                fontSize: "11px",
                color: "#6b7280",
                marginBottom: "4px",
              }}
            >
              Click a shape to attach its picture to this question. Shapes are
              sorted A–Z for easy scanning. You can also search by name.
            </p>

            <div style={{ marginBottom: "6px" }}>
              <input
                type="text"
                value={shapeSearch}
                onChange={(e) => setShapeSearch(e.target.value)}
                placeholder="Search shape (e.g. triangle, square, oval)…"
                style={{
                  width: "100%",
                  padding: "7px 9px",
                  borderRadius: "999px",
                  border: "1px solid rgba(55,65,81,0.9)",
                  backgroundColor: "rgba(15,23,42,0.98)",
                  color: "#e5e7eb",
                  fontSize: "12px",
                }}
              />
            </div>

            <div
              style={{
                flex: 1,
                overflowY: "auto",
                paddingRight: "2px",
              }}
            >
              {filteredShapes.length === 0 ? (
                <p
                  style={{
                    fontSize: "12px",
                    color: "#6b7280",
                    marginTop: "8px",
                  }}
                >
                  No shapes found. Try a different keyword.
                </p>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(110px, 1fr))",
                    gap: "8px",
                  }}
                >
                  {filteredShapes.map((shape) => (
                    <button
                      key={shape.id}
                      type="button"
                      onClick={() => handleAddShapeImage(shape)}
                      style={{
                        borderRadius: "10px",
                        border: "1px solid rgba(55,65,81,0.9)",
                        background: "rgba(17,24,39,0.98)",
                        padding: "6px 6px 7px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div
                        style={{
                          width: "100%",
                          paddingBottom: "70%", // ~square thumbnail
                          borderRadius: "8px",
                          overflow: "hidden",
                          background: "#020617",
                          border: "1px solid rgba(31,41,55,0.9)",
                        }}
                      >
                        <img
                          src={shapeSrc(shape.file)}
                          alt={shape.name}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "contain",
                            display: "block",
                          }}
                        />
                      </div>
                      <span
                        style={{
                          fontSize: "12px",
                          color: "#e5e7eb",
                          fontWeight: 500,
                          marginTop: "1px",
                        }}
                      >
                        {shape.name}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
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
              style={{
                fontSize: "12px",
                color: "#6b7280",
                marginTop: "4px",
              }}
            >
              Manage questions for Easy, Average, and Hard levels.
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
                      ? "linear-gradient(135deg, rgba(37,99,235,0.25), rgba(34,197,94,0.2))"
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

          {/* VIEW LINKS */}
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
              <span
                style={{
                  fontSize: "12px",
                  padding: "7px 10px",
                  borderRadius: "999px",
                  border: "1px solid #38bdf8",
                  background: "rgba(56,189,248,0.14)",
                }}
              >
                ● Active Questions
              </span>
              <Link
                href="/dashboard/recycle"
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
                ♻ Recycle Bin
              </Link>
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
          {/* Header */}
          <header
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "22px",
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
                {difficultyLabels[selectedDifficulty]} · Active Questions
              </h1>
              <p
                style={{
                  fontSize: "13px",
                  color: "#9ca3af",
                  marginTop: "4px",
                }}
              >
                You can create up to <strong>10 questions</strong> for this
                difficulty. Each question has 4 answers, 1 correct answer, and
                optional images (including shapes).
              </p>
            </div>
            <div style={{ textAlign: "right" }}>
              <div
                style={{
                  padding: "8px 12px",
                  borderRadius: "999px",
                  background: "rgba(31,41,55,0.9)",
                  border: "1px solid rgba(55,65,81,0.9)",
                  fontSize: "12px",
                  color: "#9ca3af",
                  marginBottom: "6px",
                }}
              >
                Total:{" "}
                <span style={{ color: "#e5e7eb", fontWeight: 600 }}>
                  {questions.length}
                </span>{" "}
                / 10
              </div>
              {questions.length > 0 && (
                <button
                  onClick={handleDeleteAllQuestions}
                  style={{
                    padding: "6px 10px",
                    borderRadius: "999px",
                    border: "1px solid rgba(248,113,113,0.7)",
                    background: "rgba(127,29,29,0.25)",
                    color: "#fecaca",
                    fontSize: "11px",
                    cursor: "pointer",
                  }}
                >
                  Delete All Questions
                </button>
              )}
            </div>
          </header>

          {/* Content layout: form + list */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1.1fr)",
              gap: "18px",
            }}
          >
            {/* Add question form */}
            <section
              style={{
                padding: "16px 16px 18px",
                borderRadius: "16px",
                background: "rgba(15,23,42,0.95)",
                border: "1px solid rgba(55,65,81,0.9)",
                boxShadow: "0 16px 40px rgba(0,0,0,0.65)",
              }}
            >
              <h2
                style={{
                  fontSize: "15px",
                  fontWeight: 600,
                  marginBottom: "10px",
                }}
              >
                Create Question
              </h2>
              <p
                style={{
                  fontSize: "12px",
                  color: "#6b7280",
                  marginBottom: "12px",
                }}
              >
                Current difficulty:{" "}
                <span
                  style={{
                    color: difficultyColors[selectedDifficulty],
                    fontWeight: 600,
                  }}
                >
                  {difficultyLabels[selectedDifficulty]}
                </span>
              </p>

              <form
                onSubmit={handleAddQuestion}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#d1d5db",
                    }}
                  >
                    Question
                  </label>
                  <textarea
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    rows={3}
                    placeholder="Enter your question..."
                    style={{
                      width: "100%",
                      padding: "8px 9px",
                      borderRadius: "10px",
                      border: "1px solid rgba(55,65,81,0.9)",
                      backgroundColor: "rgba(15,23,42,0.95)",
                      color: "#e5e7eb",
                      fontSize: "13px",
                      resize: "vertical",
                    }}
                  />
                </div>

                {/* OPTIONAL MULTI IMAGE UPLOAD + SHAPES BUTTON */}
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "4px",
                    }}
                  >
                    <label
                      style={{
                        display: "block",
                        fontSize: "13px",
                        color: "#d1d5db",
                      }}
                    >
                      Optional Images (multiple)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowShapesPicker(true)}
                      style={{
                        padding: "4px 10px",
                        borderRadius: "999px",
                        border: "1px solid rgba(96,165,250,0.9)",
                        background: "rgba(15,23,42,0.95)",
                        color: "#dbeafe",
                        fontSize: "11px",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                    >
                      <span>🔍</span>
                      <span>Shapes</span>
                    </button>
                  </div>

                  <div
                    style={{
                      border: "1px dashed rgba(75,85,99,0.9)",
                      borderRadius: "12px",
                      padding: "10px 10px",
                      background: "rgba(15,23,42,0.95)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleImagesChange}
                        style={{
                          fontSize: "12px",
                          color: "#e5e7eb",
                          flex: 1,
                        }}
                      />
                      {imagePreviews.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearSelectedImages}
                          style={{
                            fontSize: "11px",
                            padding: "6px 8px",
                            borderRadius: "999px",
                            border: "1px solid rgba(248,113,113,0.7)",
                            background: "rgba(127,29,29,0.4)",
                            color: "#fee2e2",
                            cursor: "pointer",
                            whiteSpace: "nowrap",
                          }}
                        >
                          Clear All
                        </button>
                      )}
                    </div>

                    {imagePreviews.length > 0 && (
                      <div
                        style={{
                          marginTop: "8px",
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fill, minmax(80px, 1fr))",
                          gap: "6px",
                        }}
                      >
                        {imagePreviews.map((src, index) => (
                          <div
                            key={index}
                            style={{
                              position: "relative",
                              width: "100%",
                              paddingBottom: "75%", // 4:3 ratio
                              borderRadius: "10px",
                              overflow: "hidden",
                              border: "1px solid rgba(55,65,81,0.9)",
                              background: "#020617",
                            }}
                          >
                            <img
                              src={src}
                              alt={`Preview ${index + 1}`}
                              style={{
                                position: "absolute",
                                inset: 0,
                                width: "100%",
                                height: "100%",
                                objectFit: "contain",
                                display: "block",
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveImageAtIndex(index)}
                              style={{
                                position: "absolute",
                                top: "3px",
                                right: "3px",
                                width: "18px",
                                height: "18px",
                                borderRadius: "999px",
                                border: "none",
                                background: "rgba(0,0,0,0.7)",
                                color: "#f9fafb",
                                fontSize: "11px",
                                cursor: "pointer",
                              }}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {imagePreviews.length === 0 && (
                      <p
                        style={{
                          marginTop: "6px",
                          fontSize: "11px",
                          color: "#6b7280",
                        }}
                      >
                        Upload your own images, or click{" "}
                        <span style={{ color: "#dbeafe" }}>Shapes</span> to
                        quickly attach basic shape pictures.
                      </p>
                    )}
                  </div>
                </div>

                {/* Answers */}
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "6px",
                      fontSize: "13px",
                      color: "#d1d5db",
                    }}
                  >
                    Answers (A–D)
                  </label>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr",
                      gap: "6px",
                    }}
                  >
                    {["A", "B", "C", "D"].map((label, index) => (
                      <div
                        key={index}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                        }}
                      >
                        <span
                          style={{
                            width: "22px",
                            height: "22px",
                            borderRadius: "999px",
                            border: "1px solid rgba(75,85,99,0.9)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "12px",
                            color: "#9ca3af",
                          }}
                        >
                          {label}
                        </span>
                        <input
                          type="text"
                          value={answers[index]}
                          onChange={(e) => {
                            const newAnswers = [...answers];
                            newAnswers[index] = e.target.value;
                            setAnswers(newAnswers);
                          }}
                          placeholder={`Answer ${label}`}
                          style={{
                            flex: 1,
                            padding: "7px 8px",
                            borderRadius: "9px",
                            border: "1px solid rgba(55,65,81,0.9)",
                            backgroundColor: "rgba(15,23,42,0.98)",
                            color: "#e5e7eb",
                            fontSize: "13px",
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Correct answer select */}
                <div
                  style={{
                    display: "flex",
                    gap: "10px",
                    alignItems: "center",
                  }}
                >
                  <label
                    style={{
                      fontSize: "13px",
                      color: "#d1d5db",
                    }}
                  >
                    Correct Answer:
                  </label>
                  <select
                    value={correctIndex}
                    onChange={(e) => setCorrectIndex(Number(e.target.value))}
                    style={{
                      padding: "6px 10px",
                      borderRadius: "999px",
                      border: "1px solid rgba(55,65,81,0.9)",
                      backgroundColor: "rgba(15,23,42,0.98)",
                      color: "#e5e7eb",
                      fontSize: "13px",
                    }}
                  >
                    <option value={0}>A</option>
                    <option value={1}>B</option>
                    <option value={2}>C</option>
                    <option value={3}>D</option>
                  </select>
                </div>

                {formError && (
                  <div
                    style={{
                      marginTop: "4px",
                      padding: "6px 8px",
                      borderRadius: "8px",
                      background: "rgba(248,113,113,0.12)",
                      color: "#fecaca",
                      fontSize: "12px",
                    }}
                  >
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={questions.length >= 10 || saving}
                  style={{
                    marginTop: "8px",
                    width: "100%",
                    padding: "9px 10px",
                    borderRadius: "999px",
                    border: "none",
                    background:
                      questions.length >= 10 || saving
                        ? "rgba(55,65,81,0.9)"
                        : "linear-gradient(135deg,#22c55e,#4ade80)",
                    color: "white",
                    fontSize: "14px",
                    fontWeight: 600,
                    cursor:
                      questions.length >= 10 || saving
                        ? "not-allowed"
                        : "pointer",
                  }}
                >
                  {questions.length >= 10
                    ? "Limit reached (10/10)"
                    : saving
                    ? "Saving…"
                    : "Save Question"}
                </button>
              </form>
            </section>

            {/* Questions list */}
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
                Active Questions
              </h2>
              {loadingQuestions ? (
                <p style={{ fontSize: "13px", color: "#9ca3af" }}>Loading…</p>
              ) : questions.length === 0 ? (
                <p style={{ fontSize: "13px", color: "#6b7280" }}>
                  No questions yet for this difficulty. Start adding one on the
                  left.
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
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                          }}
                        >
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
                          {q.imageUrls && q.imageUrls.length > 0 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveQuestionImages(q)}
                              style={{
                                fontSize: "11px",
                                padding: "3px 8px",
                                borderRadius: "999px",
                                border:
                                  "1px solid rgba(248,250,252,0.4)",
                                background: "rgba(30,64,175,0.5)",
                                color: "#e5e7eb",
                                cursor: "pointer",
                              }}
                            >
                              Remove Images
                            </button>
                          )}
                          <button
                            onClick={() => handleDeleteQuestion(q)}
                            style={{
                              fontSize: "11px",
                              padding: "3px 8px",
                              borderRadius: "999px",
                              border: "1px solid rgba(248,113,113,0.7)",
                              background:
                                "linear-gradient(135deg,rgba(127,29,29,0.8),rgba(185,28,28,0.7))",
                              color: "#fee2e2",
                              cursor: "pointer",
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      {/* Show images grid if exists */}
                      {q.imageUrls && q.imageUrls.length > 0 && (
                        <div
                          style={{
                            marginTop: "4px",
                            marginBottom: "6px",
                            display: "grid",
                            gridTemplateColumns:
                              "repeat(auto-fill, minmax(100px, 1fr))",
                            gap: "6px",
                          }}
                        >
                          {q.imageUrls.map((url, i) => (
                            <div
                              key={i}
                              style={{
                                position: "relative",
                                width: "100%",
                                paddingBottom: "75%", // 4:3 ratio
                                borderRadius: "10px",
                                overflow: "hidden",
                                border: "1px solid rgba(55,65,81,0.9)",
                                cursor: "zoom-in",
                                background: "#020617",
                              }}
                              onClick={() => setPreviewImageUrl(url)}
                            >
                              <img
                                src={url}
                                alt={`Image ${i + 1}`}
                                style={{
                                  position: "absolute",
                                  inset: 0,
                                  width: "100%",
                                  height: "100%",
                                  objectFit: "contain",
                                  display: "block",
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      )}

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
                  ))}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    </>
  );
}
