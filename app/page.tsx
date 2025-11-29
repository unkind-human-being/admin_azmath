"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  // If already logged in, go straight to dashboard
  useEffect(() => {
    if (typeof window !== "undefined") {
      const loggedIn = localStorage.getItem("azmath_admin_logged_in");
      if (loggedIn === "true") {
        router.push("/dashboard");
      }
    }
  }, [router]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");

    if (username === "Azmath_Game" && password === "Azmath2025") {
      if (typeof window !== "undefined") {
        localStorage.setItem("azmath_admin_logged_in", "true");
      }
      router.push("/dashboard");
    } else {
      setError("❌ Invalid username or password");
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        background:
          "radial-gradient(circle at top, #1e293b 0, #020617 55%, #000 100%)",
        color: "#e5e7eb",
        justifyContent: "center",
        alignItems: "center",
        padding: "16px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          background:
            "linear-gradient(145deg, rgba(15,23,42,0.98), rgba(15,23,42,0.9))",
          borderRadius: "18px",
          padding: "28px 24px 24px",
          boxShadow:
            "0 24px 50px rgba(0,0,0,0.65), 0 0 0 1px rgba(148,163,184,0.15)",
          border: "1px solid rgba(148,163,184,0.25)",
        }}
      >
        <div style={{ marginBottom: "18px", textAlign: "center" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 12px",
              borderRadius: "999px",
              background: "rgba(37,99,235,0.12)",
              fontSize: "12px",
              color: "#bfdbfe",
            }}
          >
            <span
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "999px",
                background: "#22c55e",
                boxShadow: "0 0 0 4px rgba(34,197,94,0.35)",
              }}
            />
            Azmath Admin Game Panel
          </div>

          <h1
            style={{
              marginTop: "14px",
              marginBottom: "6px",
              fontSize: "26px",
              fontWeight: 700,
              letterSpacing: "0.03em",
            }}
          >
            Sign in to Dashboard
          </h1>
          <p style={{ fontSize: "13px", color: "#9ca3af" }}>
            Use the admin credentials to manage{" "}
            <span style={{ color: "#60a5fa" }}>Easy, Average, Hard</span>{" "}
            questions.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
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
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Azmath_Game"
              style={{
                width: "100%",
                padding: "10px 11px",
                borderRadius: "10px",
                border: "1px solid rgba(148,163,184,0.5)",
                backgroundColor: "rgba(15,23,42,0.9)",
                color: "#e5e7eb",
                fontSize: "14px",
                outline: "none",
              }}
            />
          </div>

          <div>
            <label
              style={{
                display: "block",
                marginBottom: "4px",
                fontSize: "13px",
                color: "#d1d5db",
              }}
            >
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Azmath2025"
              style={{
                width: "100%",
                padding: "10px 11px",
                borderRadius: "10px",
                border: "1px solid rgba(148,163,184,0.5)",
                backgroundColor: "rgba(15,23,42,0.9)",
                color: "#e5e7eb",
                fontSize: "14px",
                outline: "none",
              }}
            />
          </div>

          {error && (
            <div
              style={{
                marginTop: "4px",
                padding: "8px 10px",
                borderRadius: "8px",
                background: "rgba(248,113,113,0.12)",
                color: "#fecaca",
                fontSize: "13px",
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            style={{
              marginTop: "10px",
              width: "100%",
              padding: "10px",
              borderRadius: "999px",
              border: "none",
              background:
                "linear-gradient(135deg, #2563eb 0%, #4f46e5 50%, #22c55e 100%)",
              color: "white",
              fontSize: "15px",
              fontWeight: 600,
              letterSpacing: "0.05em",
              cursor: "pointer",
              boxShadow: "0 14px 30px rgba(37,99,235,0.45)",
            }}
          >
            LOGIN
          </button>

          <p
            style={{
              marginTop: "12px",
              fontSize: "11px",
              textAlign: "center",
              color: "#6b7280",
            }}
          >
            Username: <span style={{ color: "#e5e7eb" }}>Game Owner</span> ·
            Password: <span style={{ color: "#e5e7eb" }}>Password</span>
          </p>
        </form>
      </div>
    </div>
  );
}
