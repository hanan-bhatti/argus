import React from "react";
import ProposalShowcase from "@/components/ProposalShowcase";

const TEAM = [
  {
    frame: "01",
    name: "Abdul Hanan Bhatti",
    roll: "2025-S-CS-136",
    role: "Lead & ML Pipeline",
    avatar: "/images/team/hanan.webp",
  },
  {
    frame: "02",
    name: "Nayab Asif",
    roll: "2025-S-CS-137",
    role: "Dataset & Evaluation",
    avatar: "/images/team/nayab.webp",
  },
  {
    frame: "03",
    name: "Haseeb Ahmed",
    roll: "2025-S-CS-142",
    role: "Frequency & Depth",
    avatar: "/images/team/haseeb.webp",
  },
  {
    frame: "04",
    name: "Hifsa Batool",
    roll: "2025-S-CS-144",
    role: "Explainability & Report",
    avatar: "/images/team/hifsa.webp",
  },
  {
    frame: "05",
    name: "Arham Sandhu",
    roll: "2025-S-CS-149",
    role: "API & Interface",
    avatar: "/images/team/arham.webp",
  },
];

export default function TeamAndProposal() {
  return (
    <section
      id="proposal"
      className="mx-auto max-w-[1200px] px-6 sm:px-10 py-24 border-t border-white/10 space-y-24"
    >
      <ProposalShowcase />

      {/* Contact-Sheet Team Filmstrip */}
      <div className="space-y-10 border-t border-white/10 pt-16">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="text-[13px] text-[#9a9a9e] mb-2">Team · Session 2025 – 2028</p>
            <h3 className="text-[28px] sm:text-[36px] font-light tracking-[-0.02em] text-white">
              People behind Argus
            </h3>
          </div>
          <p className="text-[13px] text-[#9a9a9e]">
            Department of Computer Science · UET
          </p>
        </div>

        <div className="team-grid grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {TEAM.map((member) => (
            <div key={member.roll} className="team-card flex flex-col">
              <div className="relative aspect-[3/4] overflow-hidden border border-white/15 bg-[#0c0d10]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={member.avatar}
                  alt={member.name}
                  loading="lazy"
                  className="team-photo w-full h-full object-cover object-top"
                />
                <div className="absolute top-3 left-3 rounded-full bg-[#050506]/75 backdrop-blur-sm border border-white/15 px-2.5 py-0.5 text-[11px] font-mono-num text-white/85">
                  {member.frame}
                </div>
              </div>
              <div className="pt-4">
                <p className="text-[15px] font-medium text-white leading-snug">
                  {member.name}
                </p>
                <p className="text-[12px] text-[#b4b4b8] mt-1">{member.role}</p>
                <p className="text-[12px] font-mono-num text-[#808086] mt-1">
                  {member.roll}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-[12px] text-[#9a9a9e]">Supervised by</p>
            <p className="text-[18px] font-medium text-white mt-0.5">Miss Nimra</p>
          </div>
          <p className="text-[13px] text-[#b4b4b8]">
            University of Engineering and Technology · Department of Computer Science
          </p>
        </div>
      </div>
    </section>
  );
}
