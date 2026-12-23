import { useState, type ReactNode } from "react";

/**
 * Stories for things that open over the page. They start open so there is
 * something to see, except on touch screens, where the focused first field
 * would bring up the keyboard. The button brings a closed one back.
 */
export function Openable({
  label,
  children,
}: {
  label: string;
  children: (open: boolean, close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(() => !window.matchMedia("(pointer: coarse)").matches);
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
        {label}
      </button>
      {children(open, () => setOpen(false))}
    </>
  );
}

/** Storybook docs pages render overlays in their own frame, not over the docs. */
export const overlayDocs = { story: { inline: false, height: "560px" } };
