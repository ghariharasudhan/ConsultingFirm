import type { Metadata } from "next";
import { Band, Section } from "@/components/site/blocks";
import { Leaders } from "@/components/site/leaders";

export const metadata: Metadata = { title: "Leadership", description: "The people who lead the firm." };

export default function LeadershipPage() {
  return (
    <>
      <Band label="Leadership" title="Led by practising professionals" text="Meet the people who lead the firm and stay involved in client work." />
      <Section white><Leaders className="lg:grid-cols-3" /></Section>
    </>
  );
}
