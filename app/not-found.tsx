import Link from "next/link";
import OpenCircuit from "./components/layout/OpenCircuit";

/** 404: says what happened, then gives two ways out. */
export default function NotFound() {
  return (
    <OpenCircuit code="404" title="This trace goes nowhere" body="The page has moved or was never here. The link may be an old one.">
      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        <Link href="/dashboard" className="bridge btn btn-primary btn-lg">
          Go to the dashboard
        </Link>
        <Link href="/" className="btn btn-secondary btn-lg">
          Back to the start
        </Link>
      </div>
    </OpenCircuit>
  );
}
