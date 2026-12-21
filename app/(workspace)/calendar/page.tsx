import ModulePlaceholder from "@/app/components/screens/ModulePlaceholder";

// Route: /calendar — not built yet; kept reachable by URL only (hidden from nav)
export default function CalendarPage() {
  return (
    <ModulePlaceholder
      code="08"
      title="Calendar"
      description="Due dates from your tasks will land here as a week view. Until then, the Agents screen can plan your week from the same data."
    />
  );
}
