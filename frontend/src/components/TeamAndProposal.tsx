import React from "react";
import ProposalShowcase from "@/components/ProposalShowcase";
import TeamRoster from "@/components/TeamRoster";

export default function TeamAndProposal() {
  return (
    <section
      id="proposal"
      className="mx-auto max-w-[1200px] px-6 sm:px-10 py-24 border-t border-white/10 space-y-24"
    >
      <ProposalShowcase />
      <TeamRoster />
    </section>
  );
}
