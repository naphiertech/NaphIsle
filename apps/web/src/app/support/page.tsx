import type { Metadata } from "next";
import { SupportClient } from "@/components/SupportClient";

export const metadata: Metadata = {
  title: "Support & FAQ",
  description:
    "Frequently asked questions about NaphIsle for Windows and validated bug reports, feature requests, ideas, and support questions.",
  alternates: {
    canonical: "/support",
  },
};

export default function SupportPage() {
  return <SupportClient />;
}
