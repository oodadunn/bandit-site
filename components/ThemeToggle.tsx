"use client";

import { useState, useEffect } from "react";
import { Sun, Moon } from "lucide-react";

export default function ThemeToggle({ size = 16 }: { size?: number }) {
  // Site defaults to light mode — only flip to dark if user explicitly chose it.
  const [isLight, setIsLight] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem("bandit-theme");
    if (saved === "dark") {
      setIsLight(false);
      document.documentElement.classList.remove("light");
    } else {
      setIsLight(true);
      document.documentElement.classList.add("light");
    }
  }, []);

  const toggle = () => {
    const next = !isLight;
    setIsLight(next);
    if (next) {
      document.documentElement.classList.add("light");
      localStorage.setItem("bandit-theme", "light");
    } else {
      document.documentElement.classList.remove("light");
      localStorage.setItem("bandit-theme", "dark");
    }
  };

  // Prevent hydration mismatch — render nothing until mounted
  if (!mounted) {
    return (
      <button
        aria-label="Toggle theme"
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-2 transition-colors"
      />
    );
  }

  return (
    <button
      onClick={toggle}
      aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
      title={isLight ? "Switch to dark mode" : "Switch to light mode"}
      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-2 transition-all duration-200 hover:bg-[var(--green-bg)]"
    >
      {isLight ? (
        <Moon size={size} className="text-[var(--text-secondary)] hover:text-[var(--green-accent)]" />
      ) : (
        <Sun size={size} className="text-gray-400 hover:text-[#39FF14]" />
      )}
    </button>
  );
}
