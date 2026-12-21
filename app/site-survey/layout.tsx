import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Baler Site Survey",
  description: "Request a Bandit Wire site survey for baler service, wire supply, or equipment planning.",
  alternates: { canonical: "/site-survey" },
};

export default function SiteSurveyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
