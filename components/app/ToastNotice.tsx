"use client";

import { useEffect, useId } from "react";
import { toast } from "sonner";

/** Shows a condition once when it appears; clears it on recovery or navigation. */
export function ToastNotice({ message, tone = "warning" }: {
  message?: string | null | false;
  tone?: "warning" | "error";
}) {
  const id = useId();
  useEffect(() => {
    if (!message) return;
    toast[tone](message, { id });
    return () => { toast.dismiss(id); };
  }, [id, message, tone]);
  return null;
}
