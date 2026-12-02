"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { toast.error("This page could not load. Please try again.", { id: "page-error" }); }, []);
  return <div className="mx-auto max-w-xl border border-white/30 bg-[#101010] p-6 text-center sm:p-10">
    <Button className="mt-6" onClick={() => { toast.dismiss("page-error"); reset(); }}>Try again</Button>
  </div>;
}
