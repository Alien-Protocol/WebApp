"use client";

import { ToastAbduction } from "./toast-abduction";
import type { CSSProperties } from "react";
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const Toaster = ({ theme = "dark", ...props }: ToasterProps) => {
  return (
    <>
    <ToastAbduction />
    <Sonner
      theme={theme}
      className="toaster group"
      closeButton
      visibleToasts={3}
      expand={false}
      gap={12}
      duration={Infinity}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "#101112",
          "--normal-text": "#fff",
          "--normal-border": "rgba(255,255,255,0.25)",
          "--border-radius": "0px",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "rounded-none border border-white/35 bg-black font-exo text-sm text-white shadow-xl break-words",
        },
      }}
      {...props}
    />
    </>
  );
};

export { Toaster };
