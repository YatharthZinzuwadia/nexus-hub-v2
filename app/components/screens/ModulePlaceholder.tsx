import Link from "next/link";
import { ArrowLeft, Workflow } from "lucide-react";

/** A planned module that isn't built yet: says so plainly and offers a way out. */
export default function ModulePlaceholder({
  code,
  title,
  description,
}: {
  code: string;
  title: string;
  description: string;
}) {
  return (
    <div className="page">
      <div className="panel mx-auto flex max-w-xl flex-col items-start p-6 sm:p-10">
        <p className="eyebrow mb-3">{code} · Planned</p>
        <h1 className="title text-ink">{title}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{description}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/dashboard" className="btn btn-secondary">
            <ArrowLeft /> Dashboard
          </Link>
          <Link href="/agents?run=plan-week" className="btn btn-primary">
            <Workflow /> Plan my week
          </Link>
        </div>
      </div>
    </div>
  );
}
