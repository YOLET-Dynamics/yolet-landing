import type { Metadata } from "next";
import type { ReactElement } from "react";
import { ScheduleForm } from "@/components/schedule-form";

export const metadata: Metadata = {
  title: "Request a call",
  description:
    "Tell us about your project and we’ll reply to arrange a time to talk.",
  alternates: {
    canonical: "/schedule",
  },
};

export default function SchedulePage(): ReactElement {
  return (
    <main id="main-content" className="page-shell bg-background">
      <section className="py-16 md:py-24">
        <div className="container">
          <h1 className="display-2 max-w-2xl text-balance">Request a call</h1>
          <p className="body-lead mt-6 max-w-2xl">
            Tell us about your project and we&rsquo;ll reply to arrange a time to talk.
          </p>

          <div className="mt-12 max-w-2xl">
            <ScheduleForm />
          </div>
        </div>
      </section>
    </main>
  );
}
